#!/usr/bin/env bash
# What pgTAP cannot do: two cooks on two connections at the same moment.
# Run against a LOCAL database (it creates, then removes, its own cooks and kitchen):
#   bash supabase/tests/concurrency.sh [database-url]
set -euo pipefail
DB=${1:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}
tmp=$(mktemp -d)

q() { psql "$DB" -XqAt -v ON_ERROR_STOP=1 -c "$1"; }
fail() { echo "FAIL: $*" >&2; exit 1; }
check() { [ "$2" = "$3" ] || fail "$1 (got '$2', wanted '$3')"; echo "ok - $1"; }

# as <cook> <sql> [seconds to hold the transaction open]
as() {
  psql "$DB" -XqAt -v ON_ERROR_STOP=1 <<SQL
begin;
select set_config('request.jwt.claims', '{"sub":"$1","role":"authenticated"}', true) \g /dev/null
set local role authenticated;
$2;
select pg_sleep(${3:-0}) \g /dev/null
commit;
SQL
}

# race <ann's sql> <bo's sql>: bo arrives while ann's transaction is still open.
race() {
  as "$ANN" "$1" 2 >"$tmp/ann" 2>"$tmp/ann.err" & local a=$!
  sleep 0.6
  as "$BO" "$2" >"$tmp/bo" 2>"$tmp/bo.err" & local b=$!
  local waited=0
  for _ in $(seq 20); do
    sleep 0.05
    [ "$(q "select count(*) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")" != 0 ] && waited=1 && break
  done
  ANN_OK=0 BO_OK=0
  wait $a && ANN_OK=1
  wait $b && BO_OK=1
  [ $waited = 1 ] || fail "bo never had to wait, so this was not a race: $1"
}
both_ok() { [ $ANN_OK$BO_OK = 11 ] || fail "$(cat "$tmp/ann.err" "$tmp/bo.err")"; }

ANN=$(q "select gen_random_uuid()")
BO=$(q "select gen_random_uuid()")
cleanup() {
  q "delete from public.kitchens where created_by = '$ANN'; delete from auth.users where id in ('$ANN', '$BO')" || true
  rm -rf "$tmp"
}
trap cleanup EXIT
q "insert into auth.users (id) values ('$ANN'), ('$BO')"
as "$ANN" "insert into public.kitchens (name) values ('race')"
KITCHEN=$(q "select id from public.kitchens where created_by = '$ANN'")
as "$BO" "select public.join_kitchen('$(q "select invite_code from public.kitchens where id = '$KITCHEN'")')" >/dev/null

round() { q "select $1 from public.rounds where id = '$ROUND'"; }
new_round() {
  q "update public.rounds set status = 'done', created_at = created_at - interval '1 hour' where kitchen_id = '$KITCHEN'"
  ROUND=$(as "$ANN" "select (public.start_round('$KITCHEN')).id")
}
vote() { echo "select (public.cast_round_vote('$ROUND', '$1', ${2:-2})).status"; }
cooking() {
  new_round
  as "$ANN" "$(vote keep)" >/dev/null
  as "$BO" "$(vote keep)" >/dev/null
}
dish() {
  echo "insert into public.dishes (round_id, cook_id, photo_path) values ('$ROUND', '$1', '$ROUND/$1.jpg')
    on conflict (round_id, cook_id) do update set round_id = excluded.round_id, cook_id = excluded.cook_id, photo_path = excluded.photo_path"
}
score() {
  echo "insert into public.votes (round_id, dish_id, voter_id, taste, creativity, ingredient_use)
    select round_id, id, '$1', 5, 5, 5 from public.dishes where round_id = '$ROUND' and cook_id = '$2'"
}

start="select (public.start_round('$KITCHEN')).id"
race "$start" "$start"
both_ok
check "both pulling at once: same round" "$(cat "$tmp/ann")" "$(cat "$tmp/bo")"
check "both pulling at once: one round" "$(q "select count(*) from public.rounds where kitchen_id = '$KITCHEN'")" 1
ROUND=$(cat "$tmp/ann")

race "$(vote reroll)" "$(vote reroll)"
both_ok
check "both last votes at once: rolled once" "$(round "respins_left || ' ' || votes::text")" "1 {}"

q "update public.rounds set votes = jsonb_build_object('$ANN', 'reroll', '$BO', 'reroll') where id = '$ROUND'"
race "$(vote reroll 1)" "$(vote reroll 1)"
both_ok
check "both retrying a stuck round: rolled once, no stray vote" "$(round "respins_left || ' ' || status || ' ' || votes::text")" "0 cooking {}"

new_round
race "$(vote keep)" "$(vote reroll)"
both_ok
check "keep and re-roll at once: kept" "$(round "status || ' ' || respins_left")" "cooking 2"

cooking
race "$(dish "$ANN")" "$(dish "$BO")"
both_ok
check "both uploading at once: judging" "$(round status)" judging

finish() { echo "select public.finish_judging('$ROUND')"; }
# Scores do not block each other: bo's commits while ann's is still unseen.
as "$ANN" "$(score "$ANN" "$BO")" 1.5 & held=$!
sleep 0.5
as "$BO" "$(score "$BO" "$ANN")" >/dev/null
kill -0 $held 2>/dev/null || fail "ann committed first, so the scores did not overlap"
# Bo's finish arrives before ann's score is committed, so it has to wait for it.
as "$BO" "$(finish)" >/dev/null
wait $held
check "both scoring at once: finished" "$(round status)" "done"

cooking
as "$ANN" "$(dish "$ANN")" >/dev/null
as "$BO" "$(dish "$BO")" >/dev/null
race "$(score "$ANN" "$BO"); $(finish)" "$(score "$BO" "$ANN"); $(finish)"
both_ok
check "scoring and finishing in one breath: finished" "$(round status)" "done"

cooking
race "select (public.clear_table('$ROUND')).status" "$(dish "$BO")"
check "upload racing a clear: refused" "$ANN_OK$BO_OK $(q "select count(*) from public.dishes where round_id = '$ROUND'")" "10 0"

echo "All concurrency checks passed."
