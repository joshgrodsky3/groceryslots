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

:as_ann
select id as round from public.start_round(:'kitchen') \gset

-- Rounds are read-only.
select throws_ok($$ insert into public.rounds (kitchen_id, ingredient_ids) select id, '{1,2,3}' from public.kitchens $$, '42501', null, 'no choosing ingredients');
select throws_ok($$ update public.rounds set ingredient_ids = '{1,2,3}' $$, '42501', null, 'no swapping ingredients');
select throws_ok($$ update public.rounds set respins_left = 2 $$, '42501', null, 'no extra re-spins');
select throws_ok($$ update public.rounds set status = 'done' $$, '42501', null, 'no skipping to the scores');
select throws_ok($$ update public.rounds set status = 'judging' $$, '42501', null, 'no forcing judging');
select throws_ok($$ update public.rounds set started_at = now() $$, '42501', null, 'no restarting the timer');
select throws_ok($$ delete from public.rounds $$, '42501', null, 'no deleting rounds');
select throws_ok($$ truncate public.rounds cascade $$, '42501', null, 'no truncate');
select throws_ok($$ truncate public.votes $$, '42501', null, 'no truncating votes');
select hasnt_function('public', 'apply_reroll', 'apply_reroll is gone');
select throws_ok($$ select public.pick_for_reel(1, '{}', null) $$, '42501', null, 'the picker is internal');

-- Kitchens: only the name.
select throws_ok($$ update public.kitchens set invite_code = 'mine' $$, '42501', null, 'no changing the invite code');
select throws_ok($$ insert into public.kitchens (name, invite_code) values ('x', 'mine') $$, '42501', null, 'no choosing an invite code');
select throws_ok($$ update public.kitchens set created_by = auth.uid() $$, '42501', null, 'no taking ownership');
select lives_ok($$ update public.kitchens set name = 'Renamed' $$, 'renaming works');
select lives_ok($$ insert into public.kitchens (name) values ('Second') $$, 'creating works');
select lives_ok($$ update public.profiles set display_name = 'A', avatar_url = 'x' where id = auth.uid() $$, 'name and avatar work');

-- Too early.
select is((public.start_timer(:'round', 60)).started_at, null, 'no timer before the spin is kept');
select throws_ok(format($$ insert into public.dishes (round_id, cook_id, photo_path)
values (%1$L, auth.uid(), %1$L || '/' || auth.uid() || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path $$, :'round'), '42501', null, 'no dish while spinning');

select public.cast_round_vote(:'round', 'keep') is not null as ok \gset
:as_bo
select public.cast_round_vote(:'round', 'keep') is not null as ok \gset
select throws_ok($$ select public.start_timer((select id from public.rounds), 999) $$, 'bad timer', 'only the offered times');

-- Dishes: your own, your own photo.
:as_ann
select throws_ok(format($$ insert into public.dishes (round_id, cook_id) values (%L, %L) $$, :'round', :'bo'), '42501', null, 'no dish for your partner');
select throws_ok(format($$ insert into public.dishes (round_id, cook_id, photo_path) values (%L, auth.uid(), %L) $$,
  :'round', :'round' || '/' || :'bo' || '.jpg'), '42501', 'bad photo path', 'no borrowing a photo');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('dishes', %L) $$,
  :'round' || '/extra/' || :'ann' || '.jpg'), '42501', null, 'no files in subfolders');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('dishes', %L) $$,
  :'round' || '/' || :'bo' || '.jpg'), '42501', null, 'no uploading as your partner');
insert into storage.objects (bucket_id, name) values ('dishes', :'round' || '/' || :'ann' || '.jpg');
insert into public.dishes (round_id, cook_id, photo_path)
values (:'round', :'ann', :'round' || '/' || :'ann' || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path;
reset role;
insert into public.rounds (kitchen_id, ingredient_ids, status, created_at)
select kitchen_id, ingredient_ids, 'cooking', created_at - interval '1 day' from public.rounds where id = :'round'
returning id as other \gset
:as_ann
select throws_ok(format($$ update public.dishes set round_id = %L $$, :'other'), '42501', 'a dish cannot be moved', 'no moving a dish to another round');
select throws_ok(format($$ update public.dishes set cook_id = %L $$, :'bo'), '42501', 'a dish cannot be moved', 'no handing a dish over');
select throws_ok($$ delete from public.dishes $$, '42501', null, 'no deleting dishes');
select throws_ok($$ insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
select round_id, id, auth.uid(), 7, 8, 9 from public.dishes $$, '42501', null, 'no score before judging');
:as_bo
insert into public.dishes (round_id, cook_id, photo_path)
values (:'round', :'bo', :'round' || '/' || :'bo' || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path;

-- Judging: photos are frozen, scores are blind and final.
:as_ann
select throws_ok($$ update public.dishes set photo_path = null where cook_id = auth.uid() $$, '42501', null, 'no retake while judging');
update storage.objects set updated_at = 'epoch';
select isnt(updated_at, 'epoch'::timestamptz, 'no swapping the photo file while judging') from storage.objects limit 1;
select throws_ok($$ insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
select round_id, id, auth.uid(), 7, 8, 9 from public.dishes where cook_id = auth.uid() $$, '42501', null, 'no scoring your own dish');
insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
select round_id, id, :'ann', 7, 8, 9 from public.dishes where round_id = :'round' and cook_id = :'bo';
select throws_ok($$ update public.votes set taste = 1 $$, '42501', null, 'no changing a score');
select throws_ok($$ delete from public.votes $$, '42501', null, 'no withdrawing a score');

-- Clearing mid-judging reveals nothing.
:as_bo
select is((public.clear_table(:'round')).status, 'done', 'bo clears the table');
select is_empty($$ select 1 from public.votes $$, 'still no sight of the score');
select is(public.is_round_scored(:'round'), false, 'the round does not count as scored');
select throws_ok($$ insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
select round_id, id, auth.uid(), 7, 8, 9 from public.dishes where cook_id <> auth.uid() $$, '42501', null, 'and no scoring after the fact');
select public.finish_judging(:'round') is null as ignored \gset
select is_empty($$ select 1 from public.votes $$, 'nor by finishing it');
select is((public.cast_round_vote(:'round', 'reroll')).status, 'done', 'a cleared round stays cleared');
select is((public.start_timer(:'round', 30)).status, 'done', 'even for the timer');

-- Leaving the kitchen does not make "everyone has scored" come true.
reset role;
update public.rounds set status = 'judging' where id = :'round';
delete from public.kitchen_members where user_id = :'bo';
:as_ann
select public.finish_judging(:'round') is null as ignored \gset
select is(status, 'judging', 'a lone cook cannot finish a half-scored round') from public.rounds where id = :'round';
:as_bo
select is_empty($$ select 1 from public.votes $$, 'and a departed cook sees nothing');

select * from finish();
rollback;
