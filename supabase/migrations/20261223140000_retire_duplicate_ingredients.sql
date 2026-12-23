-- Removes near-duplicate ingredients, keeping one of each.
--
-- DEPLOY ORDER: run after the app deploy, following 20261223130000_lock_rounds.sql
-- (the older app keeps ingredients in memory and could still put a removed one in a round).
--
-- Safe to run twice and on an empty database.

do $$
declare
  -- removed name -> the one that stays
  twins constant jsonb := '{
    "Fennel": "Fennel bulb",
    "Frozen shrimp": "Shrimp",
    "Extra-firm tofu": "Firm tofu",
    "Black beans": "Canned black beans",
    "Black beans (dry)": "Canned black beans"
  }';
  r public.rounds;
  v_old text;
  v_new bigint;
begin
  -- Rounds have no foreign key to ingredients, and the app shows a random one for a
  -- missing id, so swap them in unfinished rounds before deleting.
  for r in
    select * from public.rounds
    where status <> 'done'
      and ingredient_ids && array(select id from public.ingredients where twins ? name)
    for update
  loop
    for i in 1..3 loop
      select name into v_old from public.ingredients
      where id = r.ingredient_ids[i] and twins ? name;
      continue when not found;
      -- The twin, unless it belongs on another reel (dry beans were on the third),
      -- in which case something else unseen from this reel.
      select g.id into v_new
      from public.ingredients g
      where not twins ? g.name
        and case i
          when 1 then g.category = 'produce'
          when 2 then g.category = 'protein'
          else g.category in ('pantry', 'wildcard')
        end
      order by g.name <> twins ->> v_old, g.id = any(r.shown || r.ingredient_ids), random()
      limit 1;
      if v_new is not null then
        r.ingredient_ids[i] := v_new;
        r.shown := r.shown || v_new;
      end if;
    end loop;
    update public.rounds set ingredient_ids = r.ingredient_ids, shown = r.shown
    where id = r.id;
  end loop;

  delete from public.ingredients where twins ? name;
end;
$$;
