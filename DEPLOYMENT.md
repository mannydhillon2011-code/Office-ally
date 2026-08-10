# Deploying NetworkNext

The iOS app (see `IOS_APP_STORE.md`) is a thin native shell that loads this
web app over HTTPS — it has no bundled UI of its own. **Deploy this first**;
everything else depends on having a real, working URL.

## 1. Get a Postgres database

`prisma/schema.prisma` is already set to `postgresql` (SQLite doesn't work on
serverless hosts — no persistent disk). The fastest free option:

1. Go to [neon.tech](https://neon.tech), sign up, create a project. No credit
   card required.
2. Copy the connection string it gives you (starts with `postgresql://`).
3. Locally, run once to create the tables:

```bash
DATABASE_URL="<your neon connection string>" npx prisma db push
```

([Vercel Postgres](https://vercel.com/storage/postgres) and
[Supabase](https://supabase.com) work the same way if you'd rather keep
everything under one provider.)

## 2. Deploy to Vercel (recommended — this app is a standard Next.js app)

1. Push this repo to GitHub (already done — this branch/PR).
2. Go to [vercel.com/new](https://vercel.com/new), import the `office-ally`
   repo, and select this branch.
3. Add environment variables (Project Settings → Environment Variables):
   - `DATABASE_URL` — your Postgres connection string
   - `NEXTAUTH_SECRET` — output of `openssl rand -base64 32`
   - `NEXTAUTH_URL` — the URL Vercel gives you, e.g. `https://networknext.vercel.app`
   - `CRON_SECRET` — any random string, used to protect the daily-followups endpoint
4. Deploy. Vercel builds with `npm run build` automatically (already verified
   working in this repo). The daily follow-up job is already wired up via
   `vercel.json` — Vercel calls `/api/cron/daily-followups` every day at
   8am UTC and automatically sends `Authorization: Bearer $CRON_SECRET`, as
   long as you set the `CRON_SECRET` env var in step 3. Nothing further to
   configure.

(Any other Node host — Railway, Fly.io, Render, a VPS with `npm run build && npm start` — works too; Vercel is just the path of least resistance for Next.js.)

## 3. Point the iOS wrapper at the live URL

Once deployed, set `NETWORKNEXT_APP_URL` (or edit `capacitor.config.ts`
directly) to the real URL, then continue with `IOS_APP_STORE.md`.

```bash
NETWORKNEXT_APP_URL=https://networknext.vercel.app npx cap sync ios
```

## 4. Custom domain (optional but recommended before selling)

A `networknext.vercel.app` URL works for testing; for something you charge
customers for, put it on your own domain (Vercel → Project → Domains) —
it also looks less suspicious to Apple's App Review team than a raw
`*.vercel.app` link.
