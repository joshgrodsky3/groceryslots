-- The cook-off: private storage for dish photos, and a way to finish judging.
-- Only adds things, so the previous app version keeps working.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dishes', 'dishes', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- Photos live at <round id>/<cook id>.jpg.
create policy dish_photos_select_round_members
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'dishes'
    and exists (
      select 1 from public.rounds r
      where r.id::text = (storage.foldername(objects.name))[1]
        and public.is_kitchen_member(r.kitchen_id)
    )
  );

-- Your own photo only, and no swapping it once both are in.
create policy dish_photos_insert_own
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'dishes'
    and storage.filename(objects.name) = (select auth.uid())::text || '.jpg'
    and exists (
      select 1 from public.rounds r
      where r.id::text = (storage.foldername(objects.name))[1]
        and r.status = 'cooking'
        and public.is_kitchen_member(r.kitchen_id)
    )
  );

create policy dish_photos_update_own
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'dishes'
    and storage.filename(objects.name) = (select auth.uid())::text || '.jpg'
    and exists (
      select 1 from public.rounds r
      where r.id::text = (storage.foldername(objects.name))[1]
        and r.status = 'cooking'
        and public.is_kitchen_member(r.kitchen_id)
    )
  );

-- Scores are hidden from each other until the round is done, so the app cannot
-- count them itself. This closes the round once every cook has scored.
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
  if r.status = 'judging'
    and (select count(*) from public.dishes d where d.round_id = p_round) >= 2
    and not exists (
      select 1
      from public.kitchen_members km
      join public.dishes d on d.round_id = p_round and d.cook_id <> km.user_id
      where km.kitchen_id = r.kitchen_id
        and not exists (
          select 1 from public.votes v
          where v.dish_id = d.id and v.voter_id = km.user_id
        )
    )
  then
    update public.rounds set status = 'done' where id = p_round;
  end if;
end;
$$;

revoke execute on function public.finish_judging(uuid) from public, anon;
grant execute on function public.finish_judging(uuid) to authenticated;
