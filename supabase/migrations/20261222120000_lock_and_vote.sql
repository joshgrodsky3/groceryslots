-- One lock per cook per round, and a Keep / Re-roll vote after each roll.
-- Only adds columns and functions, so the previous app version keeps working.

alter table public.rounds
  -- Per reel: who locked it, and how many re-rolls were left when they did.
  add column if not exists locked_by uuid[] not null default array[null, null, null]::uuid[],
  add column if not exists locked_at smallint[] not null default array[null, null, null]::smallint[],
  -- {"<user id>": "keep" | "reroll"} for the roll on screen.
  add column if not exists votes jsonb not null default '{}';

-- The row lock in each function makes two cooks tapping at once take turns.

create or replace function public.set_round_lock(p_round uuid, p_reel int, p_locked boolean)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
  me uuid := (select auth.uid());
  i int;
begin
  select * into r from public.rounds where id = p_round for update;
  if r.id is null or not public.is_kitchen_member(r.kitchen_id) then
    raise exception 'no such round';
  end if;
  if p_reel not between 0 and 2 or p_locked is null then
    raise exception 'bad lock';
  end if;
  -- Too late once the round is settled or you have voted on this roll.
  if r.status <> 'spinning' or r.respins_left <= 0 or r.votes ? me::text then
    return r;
  end if;
  i := p_reel + 1;

  if p_locked then
    if r.locked_by[i] is not null then
      return r;
    end if;
    -- A lock that has been through a re-roll is spent.
    for j in 1..3 loop
      if r.locked_by[j] = me and r.locked_at[j] <> r.respins_left then
        return r;
      end if;
    end loop;
    -- Otherwise your one lock moves here.
    for j in 1..3 loop
      if r.locked_by[j] = me then
        r.locked_by[j] := null;
        r.locked_at[j] := null;
      end if;
    end loop;
    r.locked_by[i] := me;
    r.locked_at[i] := r.respins_left;
  elsif r.locked_by[i] = me and r.locked_at[i] = r.respins_left then
    r.locked_by[i] := null;
    r.locked_at[i] := null;
  end if;

  update public.rounds
  set locked_by = r.locked_by,
      locked_at = r.locked_at,
      locked_reels = array[r.locked_by[1] is not null, r.locked_by[2] is not null, r.locked_by[3] is not null]
  where id = p_round
  returning * into r;
  return r;
end;
$$;

-- Once everyone has voted: all "reroll" waits for apply_reroll, anything else keeps the spin.
create or replace function public.cast_round_vote(p_round uuid, p_vote text)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
  me uuid := (select auth.uid());
begin
  select * into r from public.rounds where id = p_round for update;
  if r.id is null or not public.is_kitchen_member(r.kitchen_id) then
    raise exception 'no such round';
  end if;
  if p_vote is null or p_vote not in ('keep', 'reroll') then
    raise exception 'bad vote';
  end if;
  if r.status <> 'spinning' or r.respins_left <= 0 then
    return r;
  end if;
  -- First vote stands.
  if not r.votes ? me::text then
    r.votes := r.votes || jsonb_build_object(me::text, p_vote);
  end if;

  if not exists (
    select 1 from public.kitchen_members km
    where km.kitchen_id = r.kitchen_id and not r.votes ? km.user_id::text
  ) and exists (select 1 from jsonb_each_text(r.votes) v where v.value = 'keep') then
    r.status := 'cooking';
  end if;

  update public.rounds set votes = r.votes, status = r.status
  where id = p_round
  returning * into r;
  return r;
end;
$$;

-- Applies the ingredients the app picked, only if everyone voted to re-roll.
create or replace function public.apply_reroll(p_round uuid, p_ids bigint[], p_respins int)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
begin
  select * into r from public.rounds where id = p_round for update;
  if r.id is null or not public.is_kitchen_member(r.kitchen_id) then
    raise exception 'no such round';
  end if;
  if r.status <> 'spinning' or r.respins_left <> p_respins or r.respins_left <= 0
    or cardinality(p_ids) <> 3
    or exists (
      select 1 from public.kitchen_members km
      where km.kitchen_id = r.kitchen_id and r.votes ->> km.user_id::text is distinct from 'reroll'
    )
  then
    return r;
  end if;
  for i in 1..3 loop
    if r.locked_by[i] is null then
      r.ingredient_ids[i] := p_ids[i];
    end if;
  end loop;

  update public.rounds
  set ingredient_ids = r.ingredient_ids,
      respins_left = r.respins_left - 1,
      votes = '{}',
      -- The last roll is final: nothing left to vote on.
      status = case when r.respins_left = 1 then 'cooking' else 'spinning' end
  where id = p_round
  returning * into r;
  return r;
end;
$$;

revoke execute on function public.set_round_lock(uuid, int, boolean) from public, anon;
revoke execute on function public.cast_round_vote(uuid, text) from public, anon;
revoke execute on function public.apply_reroll(uuid, bigint[], int) from public, anon;
grant execute on function public.set_round_lock(uuid, int, boolean) to authenticated;
grant execute on function public.cast_round_vote(uuid, text) to authenticated;
grant execute on function public.apply_reroll(uuid, bigint[], int) to authenticated;
