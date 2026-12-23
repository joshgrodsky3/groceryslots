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

-- Start: the database picks, one per reel, and a second pull gets the same round.
:as_ann
select id as round from public.start_round(:'kitchen') \gset
select is(status || respins_left, 'spinning2', 'a new round has two re-spins') from public.rounds where id = :'round';
select results_eq(
  $$ select case when i.category in ('pantry', 'wildcard') then 'third' else i.category end
     from public.rounds r, unnest(r.ingredient_ids) with ordinality u(id, n)
     join public.ingredients i on i.id = u.id
     where r.status <> 'done' and public.is_kitchen_member(r.kitchen_id) order by n $$,
  $$ values ('produce'), ('protein'), ('third') $$,
  'one ingredient per reel');
:as_bo
select is((public.start_round(:'kitchen')).id, :'round'::uuid, 'the partner gets the same round');

-- Lock and re-roll twice.
:as_ann
select is((public.set_round_lock(:'round', 0, true)).locked_reels[1], true, 'ann locks produce');
select ingredient_ids[1] as kept, ingredient_ids as first from public.rounds where id = :'round' \gset
select is((public.cast_round_vote(:'round', 'reroll', 2)).respins_left, 2::smallint, 'one vote does not roll');
:as_bo
select is((public.cast_round_vote(:'round', 'reroll', 2)).respins_left, 1::smallint, 'the last vote rolls');
select is(ingredient_ids[1], :kept::bigint, 'the locked reel stays') from public.rounds where id = :'round';
select ok(not ingredient_ids[2] = any(:'first'::bigint[]) and not ingredient_ids[3] = any(:'first'::bigint[]),
  'the other reels changed') from public.rounds where id = :'round';
select is(votes, '{}'::jsonb, 'votes reset for the new roll') from public.rounds where id = :'round';
select ingredient_ids as second from public.rounds where id = :'round' \gset
select public.cast_round_vote(:'round', 'reroll', 1) is not null as ok \gset
:as_ann
select is((public.cast_round_vote(:'round', 'reroll', 1)).status, 'cooking', 'the final roll starts cooking');
select ok(not ingredient_ids[2] = any(:'first'::bigint[] || :'second'::bigint[])
  and not ingredient_ids[3] = any(:'first'::bigint[] || :'second'::bigint[]),
  'nothing shown earlier comes back') from public.rounds where id = :'round';

-- Timer: once.
:as_bo
select is((public.start_timer(:'round', 45)).timer_minutes, 45::smallint, 'the timer starts');
select is((public.start_timer(:'round', 30)).timer_minutes, 45::smallint, 'and cannot be restarted');

-- Photos, with a retake.
:as_ann
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('dishes', %L) $$,
  :'round' || '/' || :'ann' || '.jpg'), 'ann uploads');
insert into public.dishes (round_id, cook_id, photo_path)
values (:'round', :'ann', :'round' || '/' || :'ann' || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path;
select pass('ann adds a dish');
insert into public.dishes (round_id, cook_id, photo_path)
values (:'round', :'ann', :'round' || '/' || :'ann' || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path;
select pass('ann retakes it');
select is(status, 'cooking', 'one dish is not enough to judge') from public.rounds where id = :'round';
:as_bo
insert into public.dishes (round_id, cook_id, photo_path)
values (:'round', :'bo', :'round' || '/' || :'bo' || '.jpg')
on conflict (round_id, cook_id) do update
set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path;
select is(status, 'judging', 'judging starts when both dishes are in') from public.rounds where id = :'round';

-- Scores stay blind until both are in.
:as_ann
insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
select round_id, id, :'ann', 7, 8, 9 from public.dishes where round_id = :'round' and cook_id = :'bo';
select public.finish_judging(:'round') is null as ignored \gset
select is(status, 'judging', 'one score does not finish') from public.rounds where id = :'round';
:as_bo
select is_empty($$ select 1 from public.votes $$, 'bo cannot read the score before scoring');
insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
select round_id, id, :'bo', 7, 8, 9 from public.dishes where round_id = :'round' and cook_id = :'ann';
select public.finish_judging(:'round') is null as ignored \gset
select is(status, 'done', 'both scores finish the round') from public.rounds where id = :'round';
select is(count(*), 2::bigint, 'bo sees both scores') from public.votes where round_id = :'round';
:as_ann
select is(count(*), 2::bigint, 'ann sees both scores') from public.votes where round_id = :'round';

-- Next round: a split vote keeps the spin.
reset role;
update public.rounds set created_at = created_at - interval '1 hour' where id = :'round';
:as_ann
select id as next from public.start_round(:'kitchen') \gset
select isnt(:'next'::uuid, :'round'::uuid, 'a finished round makes way for a new one');
select public.cast_round_vote(:'next', 'keep') is not null as ok \gset
:as_bo
select is((public.cast_round_vote(:'next', 'reroll')).status, 'cooking', 'a split vote keeps it');
select is((public.clear_table(:'next')).status, 'done', 'the table can be cleared');
select is(count(*), 2::bigint, 'the last results still show') from public.votes where round_id = :'round';

-- A round left stuck by the old app: both asked to re-roll, nothing happened.
reset role;
update public.rounds set created_at = created_at - interval '1 hour' where id = :'next';
:as_ann
select id as stuck from public.start_round(:'kitchen') \gset
reset role;
update public.rounds set shown = '{}', votes = jsonb_build_object(:'ann', 'reroll', :'bo', 'reroll') where id = :'stuck';
:as_ann
select is((public.cast_round_vote(:'stuck', 'reroll', 2)).respins_left, 1::smallint, 'tapping Re-roll again unsticks it');
:as_bo
select is((public.cast_round_vote(:'stuck', 'reroll', 2)).votes, '{}'::jsonb,
  'a late retry does not vote on the new roll');

-- Repeats only when nothing else is left.
reset role;
select id as lone from public.ingredients where category = 'produce' order by id limit 1 \gset
select is(public.pick_for_reel(1,
  array(select id from public.ingredients where category = 'produce' and id <> :lone), null),
  :lone::bigint, 'the last unseen ingredient is picked');
select isnt(public.pick_for_reel(1, array(select id from public.ingredients), :lone), :lone::bigint,
  'with everything seen, not the one on screen');

select * from finish();
rollback;
