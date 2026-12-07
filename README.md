# Ironlog

I built Ironlog because I wanted to log my workouts without paying $20 for a gym app. I wanted to look up an exercise and its machine, put together my own leg or arm day, and see my progress over time. Ironlog puts those basics in a dark interface designed for the phone I take to the gym.

## What you can do

- Browse 880 exercises and filter by muscle group, equipment, or difficulty. Open any available photo full screen to see the setup.
- Add exercises directly to a workout, adjust weights, reps, and sets, and save your own splits to use again.
- Time your workout and rest breaks. Undo a set if you mark it complete by mistake.
- Review completed sessions, training volume, and personal records. Workouts save in the browser, with optional Supabase sync for finished sessions across devices.

## Run locally

Use Node.js 22 or newer.

```powershell
npm install
npm run dev
```

For testing on an iPhone on the same Wi-Fi network, run `npm run dev -- --host` and open the printed network address in Safari. Run `npm test` for the project checks and `npm run build` to make a production build.

## Connect a Supabase project

1. Apply the migration through the Supabase MCP or the project's SQL Editor. It creates the history table and restricts access to the signed-in owner. [Workout sessions migration](supabase/migrations/20261207000000_workout_sessions.sql)
2. Copy the environment template to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` using the values from the project's **Connect** dialog. Use the publishable key intended for browsers. [Environment template](.env.example)
3. Restart Vite. Open **Settings & backup**, then sign in under **Workout sync**. You can create an account in the app if email signups are enabled. If confirmation links are enabled, add the app's address to **Authentication → URL Configuration**.
4. If the browser already has workouts you want in the account, use **Import device sessions** in the same section. Sign in with that account on each device.

Finished workouts sync with their exercises, sets, and duration. Draft sessions, splits, machine notes, and settings are stored in the current browser. To move existing local splits or a draft to the account's profile on that browser, export a JSON backup before signing in and import it afterward. Queued changes from a signed-in workout retry when the app reconnects.

## Exercise data

The catalog and its 873 static photos come from the public-domain Free Exercise DB. Seven entries have equipment details and instructions with no source photo. [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) · [Upstream license](public/exercise-photos/LICENSE.md)
