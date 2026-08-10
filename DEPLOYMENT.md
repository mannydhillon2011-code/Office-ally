# Deploying NetworkNext

The iOS app (see `IOS_APP_STORE.md`) is a thin native shell that loads this
web app over HTTPS — it has no bundled UI of its own. **Deploy this first**;
everything else depends on having a real, working URL.

## 1. Switch the database off local SQLite

SQLite (`prisma/schema.prisma`) is fine for local development but doesn't
work on most serverless hosts (no persistent disk). Point it at a real
Postgres database before deploying — [Vercel Postgres](https://vercel.com/storage/postgres),
[Neon](https://neon.tech), and [Supabase](https://supabase.com) all have free
tiers that work well with Prisma.

```prisma
// prisma/schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

Then:

```bash
npx prisma db push   # creates the tables in your new Postgres database
```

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
   working in this repo).
5. Add a Vercel Cron Job (Project Settings → Cron Jobs) hitting
   `/api/cron/daily-followups` once a day with header
   `Authorization: Bearer <CRON_SECRET>`, or use `vercel.json`:

```json
{
  "crons": [{ "path": "/api/cron/daily-followups", "schedule": "0 8 * * *" }]
}
```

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
