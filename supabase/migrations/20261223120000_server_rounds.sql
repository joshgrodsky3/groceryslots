-- The database runs the round: it picks the ingredients and makes every status change.
--
-- DEPLOY ORDER
--   1. Run this file (additive: the app already deployed keeps working).
--   2. Deploy the app.
--   3. Run 20261223130000_lock_rounds.sql, then 20261223140000_retire_duplicate_ingredients.sql.
--
-- Safe to run twice.

-- Every ingredient this round has put on screen, so a re-roll can avoid them.
alter table public.rounds
  add column if not exists shown bigint[] not null default '{}';

-- ---------------------------------------------------------------------------
-- internal: one ingredient for a reel (mirrors REEL_CATEGORIES in the app)
-- ---------------------------------------------------------------------------

create or replace function public.pick_for_reel(p_reel int, p_shown bigint[], p_current bigint)
returns bigint
language sql
volatile
set search_path = ''
as $$
  select i.id
  from public.ingredients i
  where case p_reel
    when 1 then i.category = 'produce'
    when 2 then i.category = 'protein'
    else i.category in ('pantry', 'wildcard')
  end
  -- Unseen first. If everything has been shown, at least not the one on screen.
  order by i.id = any(p_shown), i.id = p_current, random()
  limit 1;
$$;

revoke execute on function public.pick_for_reel(int, bigint[], bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- start_round: returns the unfinished round if the kitchen already has one
-- ---------------------------------------------------------------------------

create or replace function public.start_round(p_kitchen uuid)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
  ids bigint[];
begin
  if not public.is_kitchen_member(p_kitchen) then
    raise exception 'no such kitchen';
  end if;
  -- There may be no round to lock yet, so both cooks pulling at once queue on the kitchen.
  perform 1 from public.kitchens where id = p_kitchen for update;

  select * into r from public.rounds
  where kitchen_id = p_kitchen
  order by created_at desc
  limit 1
  for update;
  if r.id is not null and r.status <> 'done' then
    return r;
  end if;

  ids := array[
    public.pick_for_reel(1, '{}', null),
    public.pick_for_reel(2, '{}', null),
    public.pick_for_reel(3, '{}', null)
  ];
  if array_position(ids, null) is not null then
    raise exception 'no ingredients';
  end if;

  insert into public.rounds (kitchen_id, ingredient_ids, shown, respins_left, created_by)
  values (p_kitchen, ids, ids, 2, (select auth.uid()))
  returning * into r;
  return r;
end;
$$;

-- ---------------------------------------------------------------------------
-- cast_round_vote: the last vote now re-rolls in the same transaction
-- ---------------------------------------------------------------------------

-- p_respins says which roll the vote is for. The old app leaves it out.
drop function if exists public.cast_round_vote(uuid, text);

create or replace function public.cast_round_vote(p_round uuid, p_vote text, p_respins int default null)
returns public.rounds
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
  me uuid := (select auth.uid());
  v_id bigint;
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
  -- Two retries of a stuck re-roll: the second must not vote on the new roll unseen.
  if p_respins <> r.respins_left then
    return r;
  end if;
  -- First vote stands.
  if not r.votes ? me::text then
    r.votes := r.votes || jsonb_build_object(me::text, p_vote);
  end if;

  -- Also reached by repeating a vote, which unsticks a round whose re-roll was lost.
  if not exists (
    select 1 from public.kitchen_members km
    where km.kitchen_id = r.kitchen_id and not r.votes ? km.user_id::text
  ) then
    if exists (
      select 1 from public.kitchen_members km
      where km.kitchen_id = r.kitchen_id and r.votes ->> km.user_id::text = 'keep'
    ) then
      r.status := 'cooking';
    else
      -- Rounds from before this column have only what is on screen.
      r.shown := r.shown || r.ingredient_ids;
      for i in 1..3 loop
        if r.locked_by[i] is null then
          v_id := public.pick_for_reel(i, r.shown, r.ingredient_ids[i]);
          r.ingredient_ids[i] := coalesce(v_id, r.ingredient_ids[i]);
        end if;
      end loop;
      r.shown := r.shown || r.ingredient_ids;
      r.respins_left := r.respins_left - 1;
      r.votes := '{}';
      -- The last roll is final: nothing left to vote on.
      if r.respins_left = 0 then
        r.status := 'cooking';
      end if;
    end if;
  end if;

  update public.rounds
  set ingredient_ids = r.ingredient_ids,
      shown = r.shown,
      respins_left = r.respins_left,
      votes = r.votes,
      status = r.status
  where id = p_round
  returning * into r;
  return r;
end;
$$;

-- ---------------------------------------------------------------------------
-- start_timer: once, and only on a kept round
-- ---------------------------------------------------------------------------

create or replace function public.start_timer(p_round uuid, p_minutes int)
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
  -- TIMER_CHOICES in the app.
  if p_minutes is null or p_minutes not in (30, 45, 60) then
    raise exception 'bad timer';
  end if;
  if r.status = 'cooking' and r.started_at is null then
    update public.rounds set started_at = now(), timer_minutes = p_minutes
    where id = p_round
    returning * into r;
  end if;
  return r;
end;
$$;

-- ---------------------------------------------------------------------------
-- clear_table: ends a round at any stage (scores stay hidden unless all are in)
-- ---------------------------------------------------------------------------

create or replace function public.clear_table(p_round uuid)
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
  update public.rounds set status = 'done' where id = p_round
  returning * into r;
  return r;
end;
$$;

-- ---------------------------------------------------------------------------
-- judging: starts when both dishes are in, ends when every cook has scored
-- ---------------------------------------------------------------------------

-- Goes by who cooked, not who is in the kitchen now, so leaving cannot reveal anything.
create or replace function public.is_round_scored(p_round uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_round_member(p_round)
    and (select count(*) from public.dishes d where d.round_id = p_round) >= 2
    and not exists (
      select 1
      from public.dishes d
      join public.dishes other on other.round_id = d.round_id and other.cook_id <> d.cook_id
      where d.round_id = p_round
        and not exists (
          select 1 from public.votes v
          where v.dish_id = d.id and v.voter_id = other.cook_id
        )
    );
$$;

create or replace function public.finish_judging(p_round uuid)
returns void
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
  if r.status = 'judging' and public.is_round_scored(p_round) then
    update public.rounds set status = 'done' where id = p_round;
  end if;
end;
$$;

-- Lock the round before the dish is written, so two uploads at once take turns
-- and the second one sees the first.
create or replace function public.lock_dish_round()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.rounds where id = new.round_id for update;
  return new;
end;
$$;

create or replace function public.start_judging()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.rounds set status = 'judging'
  where id = new.round_id
    and status = 'cooking'
    and (
      select count(*) from public.dishes d
      where d.round_id = new.round_id and d.photo_path is not null
    ) >= 2;
  return null;
end;
$$;

drop trigger if exists dishes_lock_round on public.dishes;
create trigger dishes_lock_round
  before insert or update on public.dishes
  for each row execute function public.lock_dish_round();

drop trigger if exists dishes_start_judging on public.dishes;
create trigger dishes_start_judging
  after insert or update on public.dishes
  for each row execute function public.start_judging();

-- ---------------------------------------------------------------------------
-- grants
-- ---------------------------------------------------------------------------

revoke execute on function public.start_round(uuid) from public, anon;
revoke execute on function public.cast_round_vote(uuid, text, int) from public, anon;
revoke execute on function public.start_timer(uuid, int) from public, anon;
revoke execute on function public.clear_table(uuid) from public, anon;
revoke execute on function public.is_round_scored(uuid) from public, anon;
revoke execute on function public.lock_dish_round() from public, anon, authenticated;
revoke execute on function public.start_judging() from public, anon, authenticated;

grant execute on function public.start_round(uuid) to authenticated;
grant execute on function public.cast_round_vote(uuid, text, int) to authenticated;
grant execute on function public.start_timer(uuid, int) to authenticated;
grant execute on function public.clear_table(uuid) to authenticated;
grant execute on function public.is_round_scored(uuid) to authenticated;
