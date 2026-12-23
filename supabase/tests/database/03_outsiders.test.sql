begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Two cooks and a stranger. ":as_ann" and friends switch who is signed in.
\set ann '00000000-0000-4000-8000-00000000000a'
\set bo '00000000-0000-4000-8000-00000000000b'
\set eve '00000000-0000-4000-8000-00000000000e'
\set as_ann 'reset role; do $x$ begin perform set_config(''request.jwt.claims'', ''{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}'', true); end $x$; set local role authenticated;'
\set as_bo 'reset role; do $x$ begin perform set_config(''request.jwt.claims'', ''{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}'', true); end $x$; set local role authenticated;'
\set as_eve 'reset role; do $x$ begin perform set_config(''request.jwt.claims'', ''{"sub":"00000000-0000-4000-8000-00000000000e","role":"authenticated"}'', true); end $x$; set local role authenticated;'
\set as_anon 'reset role; do $x$ begin perform set_config(''request.jwt.claims'', '''', true); end $x$; set local role anon;'
insert into auth.users (id, raw_user_meta_data)
values (:'ann', '{"name":"Ann"}'), (:'bo', '{"name":"Bo"}'), (:'eve', '{"name":"Eve"}');
:as_ann
insert into public.kitchens (name) values ('Test kitchen');
select id as kitchen, invite_code as code from public.kitchens where created_by = :'ann' \gset
:as_bo
select public.join_kitchen(:'code') as joined \gset

-- A round mid-judging with a dish, a score, a photo and a critique to look for.
:as_ann
select id as round from public.start_round(:'kitchen') \gset
select public.cast_round_vote(:'round', 'keep') is not null as ok \gset
:as_bo
select public.cast_round_vote(:'round', 'keep') is not null as ok \gset
insert into storage.objects (bucket_id, name) values ('dishes', :'round' || '/' || :'bo' || '.jpg');
insert into public.dishes (round_id, cook_id, photo_path)
values (:'round', :'bo', :'round' || '/' || :'bo' || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path;
:as_ann
insert into public.dishes (round_id, cook_id, photo_path)
values (:'round', :'ann', :'round' || '/' || :'ann' || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path;
insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
select round_id, id, :'ann', 7, 8, 9 from public.dishes where round_id = :'round' and cook_id = :'bo';
reset role;
insert into public.critiques (dish_id, body) select id, 'nice' from public.dishes where round_id = :'round' limit 1;

-- Someone signed in, but not in the kitchen.
:as_eve
select is_empty($$ select 1 from public.kitchens $$, 'stranger reads no kitchens');
select is_empty($$ select 1 from public.kitchen_members $$, 'stranger reads no kitchen_members');
select is_empty($$ select 1 from public.rounds $$, 'stranger reads no rounds');
select is_empty($$ select 1 from public.dishes $$, 'stranger reads no dishes');
select is_empty($$ select 1 from public.votes $$, 'stranger reads no votes');
select is_empty($$ select 1 from public.critiques $$, 'stranger reads no critiques');
select is(count(*), 1::bigint, 'stranger sees only their own profile') from public.profiles;
select is_empty($$ select 1 from storage.objects $$, 'stranger sees no photos');
select is(public.is_round_scored(:'round'), false, 'stranger learns nothing about scoring');
select throws_ok(format($$ select public.start_round(%L) $$, :'kitchen'), 'P0001', 'no such kitchen', 'stranger: start_round');
select throws_ok(format($$ select public.set_round_lock(%L, 0, true) $$, :'round'), 'P0001', 'no such round', 'stranger: set_round_lock');
select throws_ok(format($$ select public.cast_round_vote(%L, 'keep') $$, :'round'), 'P0001', 'no such round', 'stranger: cast_round_vote');
select throws_ok(format($$ select public.start_timer(%L, 30) $$, :'round'), 'P0001', 'no such round', 'stranger: start_timer');
select throws_ok(format($$ select public.clear_table(%L) $$, :'round'), 'P0001', 'no such round', 'stranger: clear_table');
select throws_ok(format($$ select public.finish_judging(%L) $$, :'round'), 'P0001', 'no such round', 'stranger: finish_judging');
select throws_ok($$ select public.join_kitchen('nope') $$, 'P0001', 'invalid invite code', 'stranger: join_kitchen');
select throws_ok(format($$ insert into public.dishes (round_id, cook_id) values (%L, auth.uid()) $$, :'round'), '42501', null, 'stranger adds no dish');
select throws_ok(format($$ insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
  values (%L, gen_random_uuid(), auth.uid(), 1, 1, 1) $$, :'round'), '42501', null, 'stranger casts no score');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('dishes', %L) $$,
  :'round' || '/' || :'eve' || '.jpg'), '42501', null, 'stranger uploads nothing');
select throws_ok(format($$ insert into public.kitchen_members (kitchen_id, user_id) values (%L, auth.uid()) $$, :'kitchen'), '42501', null, 'stranger cannot add themselves');
update public.kitchens set name = 'taken';
update public.profiles set display_name = 'taken' where id <> auth.uid();
delete from public.kitchen_members;
reset role;
select is(name, 'Test kitchen', 'stranger renamed nothing') from public.kitchens where id = :'kitchen';
select is(count(*), 2::bigint, 'stranger removed nobody') from public.kitchen_members where kitchen_id = :'kitchen';
select is(count(*), 0::bigint, 'stranger renamed nobody') from public.profiles where display_name = 'taken';

-- Not signed in at all. The ingredient list is the one public thing.
:as_anon
select isnt_empty($$ select 1 from public.ingredients $$, 'anyone can read ingredients');
select throws_ok($$ select 1 from public.kitchens $$, '42501', null, 'visitor reads no kitchens');
select throws_ok($$ select 1 from public.kitchen_members $$, '42501', null, 'visitor reads no kitchen_members');
select throws_ok($$ select 1 from public.rounds $$, '42501', null, 'visitor reads no rounds');
select throws_ok($$ select 1 from public.dishes $$, '42501', null, 'visitor reads no dishes');
select throws_ok($$ select 1 from public.votes $$, '42501', null, 'visitor reads no votes');
select throws_ok($$ select 1 from public.critiques $$, '42501', null, 'visitor reads no critiques');
select throws_ok($$ select 1 from public.profiles $$, '42501', null, 'visitor reads no profiles');
select throws_ok($$ delete from public.kitchens $$, '42501', null, 'visitor deletes no kitchens');
select throws_ok($$ delete from public.kitchen_members $$, '42501', null, 'visitor deletes no kitchen_members');
select throws_ok($$ delete from public.rounds $$, '42501', null, 'visitor deletes no rounds');
select throws_ok($$ delete from public.dishes $$, '42501', null, 'visitor deletes no dishes');
select throws_ok($$ delete from public.votes $$, '42501', null, 'visitor deletes no votes');
select throws_ok($$ delete from public.critiques $$, '42501', null, 'visitor deletes no critiques');
select throws_ok($$ delete from public.profiles $$, '42501', null, 'visitor deletes no profiles');
select throws_ok($$ delete from public.ingredients $$, '42501', null, 'visitor deletes no ingredients');
select throws_ok(format($$ select public.start_round(%L) $$, :'kitchen'), '42501', null, 'visitor: start_round');
select throws_ok(format($$ select public.set_round_lock(%L, 0, true) $$, :'round'), '42501', null, 'visitor: set_round_lock');
select throws_ok(format($$ select public.cast_round_vote(%L, 'keep') $$, :'round'), '42501', null, 'visitor: cast_round_vote');
select throws_ok(format($$ select public.start_timer(%L, 30) $$, :'round'), '42501', null, 'visitor: start_timer');
select throws_ok(format($$ select public.clear_table(%L) $$, :'round'), '42501', null, 'visitor: clear_table');
select throws_ok(format($$ select public.finish_judging(%L) $$, :'round'), '42501', null, 'visitor: finish_judging');
select throws_ok($$ select public.join_kitchen('nope') $$, '42501', null, 'visitor: join_kitchen');
select throws_ok(format($$ select public.is_round_scored(%L) $$, :'round'), '42501', null, 'visitor: is_round_scored');
select throws_ok(format($$ select public.is_kitchen_member(%L) $$, :'kitchen'), '42501', null, 'visitor: is_kitchen_member');
select throws_ok(format($$ select public.is_round_member(%L) $$, :'round'), '42501', null, 'visitor: is_round_member');
select throws_ok($$ insert into public.kitchens (name) values ('x') $$, '42501', null, 'visitor creates no kitchen');
select is_empty($$ select 1 from storage.objects $$, 'visitor sees no photos');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('dishes', 'x.jpg') $$, '42501', null, 'visitor uploads nothing');

select * from finish();
rollback;
