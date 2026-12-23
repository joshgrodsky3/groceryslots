-- Takes away the direct writes that let a cook cheat.
--
-- DEPLOY ORDER: run this only AFTER the app that uses 20261223120000_server_rounds.sql
-- is deployed. The older app writes to rounds directly and stops working once this runs.
-- Tabs opened before the deploy need a reload.
--
-- Safe to run twice.

-- ---------------------------------------------------------------------------
-- table privileges: Supabase grants everything by default; keep only what the app does
-- ---------------------------------------------------------------------------

-- "all" includes truncate, which row level security does not cover.
revoke all on
  public.profiles, public.kitchens, public.kitchen_members, public.ingredients,
  public.rounds, public.dishes, public.votes, public.critiques
from public, anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.ingredients to anon, authenticated;
grant select on
  public.profiles, public.kitchens, public.kitchen_members,
  public.rounds, public.dishes, public.votes, public.critiques
to authenticated;

grant update (display_name, avatar_url) on public.profiles to authenticated;
-- Name only, so nobody can choose or change an invite code.
grant insert (name), update (name) on public.kitchens to authenticated;
grant delete on public.kitchen_members to authenticated;
grant insert, update on public.dishes to authenticated;
grant insert on public.votes to authenticated;

-- ---------------------------------------------------------------------------
-- rounds: read-only for clients; every change goes through a function
-- ---------------------------------------------------------------------------

drop policy if exists rounds_insert_members on public.rounds;
drop policy if exists rounds_update_members on public.rounds;

-- Took its ingredients from the client. cast_round_vote re-rolls now.
drop function if exists public.apply_reroll(uuid, bigint[], int);

-- ---------------------------------------------------------------------------
-- votes: hidden until every cook has scored, whatever the round's status says
-- ---------------------------------------------------------------------------

drop policy if exists votes_select_own_or_done on public.votes;
drop policy if exists votes_select_own_or_scored on public.votes;
create policy votes_select_own_or_scored
  on public.votes for select
  to authenticated
  using (
    (voter_id = (select auth.uid()) and public.is_round_member(round_id))
    or public.is_round_scored(round_id)
  );

-- ---------------------------------------------------------------------------
-- dishes: your own, only while cooking, and they stay where they were put
-- ---------------------------------------------------------------------------

create or replace function public.guard_dish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.rounds;
begin
  -- The SQL editor and service role are not players.
  if (select auth.uid()) is null then
    return new;
  end if;
  -- Reads the latest status, which a policy's snapshot can miss while judging starts.
  select * into r from public.rounds where id = new.round_id for update;
  if r.id is null or not public.is_kitchen_member(r.kitchen_id) then
    return new; -- the insert and update policies refuse these
  end if;
  if tg_op = 'UPDATE' and (
    new.id <> old.id or new.round_id <> old.round_id or new.cook_id <> old.cook_id
  ) then
    raise exception 'a dish cannot be moved' using errcode = '42501';
  end if;
  if r.status <> 'cooking' then
    raise exception 'dishes can only change while cooking' using errcode = '42501';
  end if;
  -- Otherwise a dish could show your partner's photo, or one from an old round.
  if new.photo_path <> new.round_id::text || '/' || new.cook_id::text || '.jpg' then
    raise exception 'bad photo path' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_dish() from public, anon, authenticated;

drop trigger if exists dishes_guard on public.dishes;
create trigger dishes_guard
  before insert or update on public.dishes
  for each row execute function public.guard_dish();

drop policy if exists dishes_insert_own on public.dishes;
create policy dishes_insert_own
  on public.dishes for insert
  to authenticated
  with check (
    cook_id = (select auth.uid())
    and public.is_round_member(round_id)
    and exists (
      select 1 from public.rounds rd
      where rd.id = dishes.round_id and rd.status = 'cooking'
    )
  );

drop policy if exists dishes_update_own on public.dishes;
create policy dishes_update_own
  on public.dishes for update
  to authenticated
  using (cook_id = (select auth.uid()) and public.is_round_member(round_id))
  with check (cook_id = (select auth.uid()) and public.is_round_member(round_id));

-- ---------------------------------------------------------------------------
-- photos: exactly <round id>/<your id>.jpg, so no extra files in subfolders
-- ---------------------------------------------------------------------------

drop policy if exists dish_photos_insert_own on storage.objects;
create policy dish_photos_insert_own
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'dishes'
    and exists (
      select 1 from public.rounds r
      where objects.name = r.id::text || '/' || (select auth.uid())::text || '.jpg'
        and r.status = 'cooking'
        and public.is_kitchen_member(r.kitchen_id)
    )
  );

drop policy if exists dish_photos_update_own on storage.objects;
create policy dish_photos_update_own
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'dishes'
    and exists (
      select 1 from public.rounds r
      where objects.name = r.id::text || '/' || (select auth.uid())::text || '.jpg'
        and r.status = 'cooking'
        and public.is_kitchen_member(r.kitchen_id)
    )
  );

-- ---------------------------------------------------------------------------
-- trigger functions are not for calling
-- ---------------------------------------------------------------------------

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.add_kitchen_owner() from public, anon, authenticated;
revoke execute on function public.protect_kitchen_created_by() from public, anon, authenticated;
