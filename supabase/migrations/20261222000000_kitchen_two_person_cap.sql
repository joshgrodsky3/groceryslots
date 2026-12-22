-- A kitchen holds two cooks. Joining goes through join_kitchen (kitchen_members has no
-- insert policy), so the cap is enforced here. The row lock stops two people who open the
-- same invite link at once from both getting in.
create or replace function public.join_kitchen(code text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_kitchen_id uuid;
  v_user_id uuid := (select auth.uid());
begin
  select k.id into v_kitchen_id
  from public.kitchens k
  where k.invite_code = code
  for update;

  if v_kitchen_id is null then
    raise exception 'invalid invite code';
  end if;

  if exists (
    select 1 from public.kitchen_members km
    where km.kitchen_id = v_kitchen_id and km.user_id = v_user_id
  ) then
    return v_kitchen_id;
  end if;

  if (
    select count(*) from public.kitchen_members km where km.kitchen_id = v_kitchen_id
  ) >= 2 then
    raise exception 'kitchen is full';
  end if;

  insert into public.kitchen_members (kitchen_id, user_id, role)
  values (v_kitchen_id, v_user_id, 'member');

  return v_kitchen_id;
end;
$$;
