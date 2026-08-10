# NetworkNext

A multi-tenant SaaS for following up with people you meet. Log a contact and
NetworkNext drafts a personalized next-day email automatically, gives you a
one-click LinkedIn search to connect with them yourself, and generates a
booking link so they can grab a meeting on your calendar — all before anything
gets sent, since every email is held for your review and approval first.

## Why it's built this way

- **Emails are drafted automatically, but never sent without approval.**
  Auto-sending unreviewed, templated email at scale is how senders end up on
  spam blocklists and how customers end up embarrassed. Every follow-up sits
  as a `DRAFT` until a human approves it.
- **LinkedIn connections are one click, not automated.** LinkedIn's Terms of
  Service prohibit automated connection requests / scraping from third-party
  apps, and violating it gets accounts restricted. Instead, each contact gets
  a prefilled LinkedIn people-search link — the user makes the connection
  themselves, in one click, exactly as if they'd searched manually.
- **Meetings are booked through your own booking page**, not a third-party
  calendar integration, so there's nothing extra to wire up to sell this.

## Stack

- Next.js 16 (App Router, Turbopack, TypeScript)
- Tailwind CSS v4
- Prisma + SQLite (swap the datasource for Postgres/MySQL in production)
- NextAuth (Credentials provider, JWT sessions) for per-tenant auth
- Nodemailer for outbound email via any SMTP provider (Gmail app password,
  SendGrid, Postmark, etc.)

## Getting started

```bash
npm install
cp .env.example .env      # fill in NEXTAUTH_SECRET at minimum
npx prisma db push        # creates the SQLite database
npm run dev
```

Open http://localhost:3000, create an account, and add the first person you
met — a follow-up draft is generated immediately.

## How the pieces fit together

1. **Add a contact** (`/contacts/new`) — one at a time, or paste a list
   (`Name, Company, Email, Met At` per line). A next-day follow-up draft is
   generated immediately using `lib/followup-template.ts`.
2. **Review & approve** (`/contacts/[id]`) — edit the subject/body inline,
   regenerate if needed, then approve. Approval is required before send.
3. **Find on LinkedIn** — opens a prefilled LinkedIn people-search tab
   (`lib/linkedin.ts`) so the user connects with one click.
4. **Create a booking link** — generates a public `/book/[token]` page built
   from the user's weekly availability (Settings), so the contact can pick an
   open slot without any back-and-forth.
5. **Send** — once approved, sends via the SMTP credentials configured in
   Settings, with the booking link swapped into the `{{BOOKING_LINK}}`
   placeholder.

### Automating the "next day" part

`GET /api/cron/daily-followups` finds contacts met yesterday who don't yet
have a draft and creates one. Point any scheduler at it once a day — Vercel
Cron, GitHub Actions, or a `send_later`/Routine if you're running this via
Claude. Set `CRON_SECRET` and send `Authorization: Bearer <value>` to lock it
down.

```
0 8 * * *  curl -H "Authorization: Bearer $CRON_SECRET" https://yourapp.com/api/cron/daily-followups
```

## Selling this

- Multi-tenant by default — every `User` has isolated contacts, drafts, and
  meetings, so this works as a single deployment serving many customers.
- SMTP is per-user (Settings), so each customer sends from their own address
  and their own sender reputation — not yours.
- The template in `lib/followup-template.ts` is intentionally simple and
  dependency-free so it works out of the box; swap it for a call to an LLM
  (e.g. the Claude API) for richer, more context-aware copy if you want a
  premium tier.

## Deploying

Any Next.js host works (Vercel, Fly, Railway, a VPS). For production, switch
`prisma/schema.prisma`'s datasource to Postgres/MySQL and set `DATABASE_URL`
accordingly, then run `npx prisma db push` (or `migrate deploy` once you
introduce migrations). Full walkthrough: **`DEPLOYMENT.md`**.

## iOS app

`ios/` is a [Capacitor](https://capacitorjs.com) shell that wraps the
deployed web app for the App Store — it has no bundled UI of its own, it
just loads the live URL in a native container (`capacitor.config.ts`).
Building and submitting it requires a Mac with Xcode and your own Apple
Developer account; see **`IOS_APP_STORE.md`** for the full walkthrough,
including why a plain wrapper is a real App Review rejection risk (Guideline
4.2) and what to add before submitting.
