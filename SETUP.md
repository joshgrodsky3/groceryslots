# Setup

From a clone to a live site. You need your own GitHub, Supabase and Vercel accounts. Plan on about 20 minutes.

## Before you start (about 2 minutes)

You need Git, Node 22 or newer and pnpm. On macOS:

```bash
brew install node@22
echo 'export PATH="$(brew --prefix node@22)/bin:$PATH"' >> ~/.zshrc   # bash users: ~/.bash_profile
source ~/.zshrc
node --version              # should print v22.x
npm install -g pnpm@10.28.0
```

If you use nvm instead, run `nvm install 22`, then the same `npm install -g pnpm@10.28.0`.

## 1. Run it locally (about 3 minutes)

Fork https://github.com/joshgrodsky3/groceryslots on GitHub (Vercel deploys from your copy), then:

```bash
git clone https://github.com/<your-username>/groceryslots.git
cd groceryslots
pnpm install
pnpm dev
```

Open http://localhost:3000. The page loads before Supabase is set up; spinning and kitchens need the next two sections.

## 2. Create the Supabase project (about 5 minutes)

1. Sign up at supabase.com, click **New project** and pick a region near you. Save the database password in a password manager; you need it in section 3.
2. Open **Authentication > Sign In / Providers** and turn on **Allow anonymous sign-ins**. Cooks sign in with just a name, so kitchens fail without this.
3. Click **Connect** at the top of the dashboard, or open **Project Settings > API Keys**. Copy the **Project URL** and the **publishable key** (older projects call it the anon key).
4. Create your local env file, paste the two values after the `=` signs, then restart `pnpm dev`:

   ```bash
   cp .env.example .env.local
   ```

- Never commit `.env.local`. Git ignores it, so keep it that way.
- Never use the service-role or secret key. Anything in a variable starting with `NEXT_PUBLIC_` reaches every visitor's browser.

## 3. Apply the schema (about 5 minutes)

For a **new** project (to update a running one, see [Updating a live project](#updating-a-live-project)):

1. Link the repo to your project and create the tables. The project ref is the part of the Project URL before `.supabase.co`:

   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

2. Load the ingredients: paste `supabase/seed.sql` into the Supabase **SQL Editor** and click **Run**. **Table Editor > ingredients** should show 240 rows.

## 4. Deploy on Vercel (about 3 minutes)

1. Go to vercel.com, sign in with GitHub, click **Add New > Project** and import your fork.
2. Under **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with the values from `.env.local`. Then click **Deploy**.

From now on, every push to `main` redeploys the site, and every pull request gets its own preview URL.

`.github/workflows/keep-supabase-awake.yml` visits `https://groceryslots.vercel.app`. In your fork, change it to your URL.

## 5. Verify (about 1 minute)

- [ ] The GitHub Actions run for `main` is green
- [ ] The Supabase `ingredients` table has 240 rows
- [ ] On the Vercel URL, you can create a kitchen and pull the lever

## Updating a live project

Order matters when moving to server-run rounds, because the old app writes to the database directly. Do **not** run `db push` for this: it applies every pending file at once. In the **SQL Editor**:

1. Run `supabase/migrations/20261223120000_server_rounds.sql`. The deployed app keeps working.
2. Deploy the new app and wait for it to finish.
3. Run `20261223130000_lock_rounds.sql`, then `20261223140000_retire_duplicate_ingredients.sql`.
4. Reload any tab opened before the deploy.

If you manage migrations with the CLI, record them afterwards:

```bash
npx supabase migration repair --status applied 20261223120000 20261223130000 20261223140000
```

### Changing the ingredients

Edit `supabase/seed.sql`, add a drawing for each new name (`public/sprites/` and `src/lib/spin/sprites.json`), deploy, then run the seed file again in the SQL Editor. It adds new names and updates existing ones, but removes nothing.

## Database tests

These need Docker, plus `psql` for the second script (`brew install libpq`). They run on a local Supabase, never your project:

```bash
npx supabase start
npx supabase db reset                 # all migrations, then the seed
npx supabase test db                  # rules and cheating attempts (pgTAP)
bash supabase/tests/concurrency.sh    # both cooks acting at the same moment
```

## What's in the repo

| Path | Purpose |
|---|---|
| `src/app/` | Pages and server actions |
| `src/components/`, `src/lib/` | The slot machine, the cook-off and their logic |
| `supabase/migrations/` | Tables, policies and the functions that run a round |
| `supabase/seed.sql` | 240 ingredients, 60 per category |
| `supabase/tests/` | Database tests |
| `.github/workflows/` | CI, and the job that keeps Supabase awake |
| `docs/` | Implementation plan |
