# New Year Goals Wall

One goal for 2027. Said out loud.

Pin the one thing you are actually going to do next year, where everyone can
see it. No hiding, no twelve resolutions by February. Cheer other people on,
then keep the promise.

Built by Daniel Fuster. Second project after
[Open Books Africa](https://open-books-africa.vercel.app).

![New Year Goals Wall](public/og.png)

## What it does

- **Pin one goal.** Name or handle, one goal (3 to 160 characters), one of
  nine categories, optional deadline month. One pin per browser. No editing:
  remove and re-pin if you change your mind (cheers reset).
- **The wall.** Goals sit on slightly tilted pinned index cards. Search,
  category filters with counts, and newest / most cheered sorting appear once
  the wall has 12 or more pins. Below that, low-count mode hides the empty
  chrome and shows an invitation card instead. The wall starts honest: no
  fake goals, no fake cheers.
- **Cheers.** One toggleable cheer per person per pin. No cheering your own.
- **Commitment card.** After pinning, pick from four share styles and share
  or download a 1080x1350 PNG:
  - Editorial Ledger: ivory serif, gold pin
  - Midnight Pine: deep pine, cream, gold rule
  - Bold Poster: vermilion field, oversized type, ghost 2027
  - Minimal Mono: black and white, IBM Plex Mono, Swiss frame
  The style is remembered per browser. Long names and goals shrink to fit,
  never truncate. Native share is used where available, with copy-text and
  download fallbacks. Share text and the card footer carry the site URL.
- **Countdown** to 1 January 2027 in the viewer's local time, with an
  arrived state after midnight.
- **Light and dark.** Warm ivory editorial ledger by default, soft deep-pine
  dark sibling, persisted toggle, gentle crossfade.

## Stack

- Next.js (App Router) + React, plain CSS design system, no UI framework.
- Postgres for pins and cheers via the Neon serverless driver
  (`@neondatabase/serverless`), which works with Neon and Supabase
  connection strings.
- Fonts: Newsreader (display serif), Archivo (sans), IBM Plex Mono, loaded
  from Google Fonts with stable family names so the card canvas renderer can
  use them.

## Run locally

```bash
npm install
npm run dev
```

Without `DATABASE_URL`, local dev uses an in-memory store and the page shows
a dev-mode banner. Pins reset when the server restarts. That fallback is
dev-only: **in production, a missing `DATABASE_URL` fails loudly** with a
setup error instead of silently losing pins.

`ALLOW_MEMORY_STORE=1` forces the memory store in a production build for
local verification only. Never set it on Vercel.

## Database setup (required for launch)

Pins and cheers need durable storage. Either free tier works:

**Neon (recommended):** create a project at neon.tech, copy the pooled
connection string.

**Supabase:** create a project at supabase.com, copy the Postgres connection
string from Project Settings, then Database.

Then set the environment variables (see `.env.example`):

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `OWNER_KEY` | Long random string. Lets Daniel claim the founder pin, pin as Daniel Fuster, and moderate any pin |
| `NEXT_PUBLIC_SITE_URL` | Public URL, used in share text and link previews |

Apply the schema and seed the founder pin:

```bash
cp .env.example .env.local   # fill in real values, never commit this file
set -a; source .env.local; set +a
npm run seed
```

`npm run seed` applies `db/schema.sql` (safe to re-run) and inserts the
founder pin if missing: "Ship my first product", Daniel Fuster, Personal,
no deadline. Edit the wording in `scripts/seed.mjs` before seeding if the
final goal changes. Nothing else is seeded.

### Claiming the founder pin

The seeded pin starts unclaimed. Owner controls are hidden from normal
visitors: nobody sees a claim button, an owner button, or an owner key
prompt. To claim, Daniel first sets his own `OWNER_KEY` value in the
Vercel project environment variables (the value set at launch was saved as
a sensitive variable and cannot be viewed again, so replace it with a long
random phrase saved in a password manager), redeploys production, then
opens the site with the discreet owner route:
`https://new-year-goals-wall.vercel.app/?owner=1`. Only there does
**Claim as mine** appear on the founder pin; entering `OWNER_KEY` rebinds
the pin to his browser identity, so card access, the one-pin rule, and no
self-cheer apply from then on. The name "Daniel Fuster" is reserved:
anonymous visitors cannot pin under it without the owner key.

Owner moderation uses the same route: open `/?owner=1`, tap **Owner sign
in** in the footer, enter `OWNER_KEY`, and a Remove button appears on
every pin (visible on touch and keyboard focus, not hover-only). A browser
that already holds the key keeps owner mode without the query parameter.

## Deploy on Vercel

1. Push this repo to GitHub (see below).
2. Import it in Vercel, or deploy the folder directly. Framework preset:
   Next.js. No build settings to change.
3. Add `DATABASE_URL`, `OWNER_KEY`, and `NEXT_PUBLIC_SITE_URL` (the
   production domain) in Project Settings, then Environment Variables.
4. Deploy, run `npm run seed` against the production database, open the
   site, and claim the founder pin.
5. Check the link preview (Open Graph image at `/og.png`) by pasting the URL
   into a chat or post draft before announcing.

## Push to GitHub

```bash
git init
git add .
git commit -m "New Year Goals Wall: standalone launch version"
git branch -M main
git remote add origin https://github.com/Sabernelstr/new-year-goals-wall.git
git push -u origin main
```

`.env.local` is gitignored. Only `.env.example` is committed, with no real
secrets.

## Trust and limits, honestly

- Identity is an anonymous key in `localStorage`. Clearing storage or using
  another device means a new identity, so one-pin and one-cheer rules are
  social, not cryptographic. That is the right weight for a goals wall, but
  it is worth knowing.
- Rate limits (posting and cheering) are in-memory and per server instance,
  so on Vercel they blunt casual spam rather than stop a determined flood.
- Posts with links are rejected, and a small profanity blocklist is applied.
  There is no report button yet; owner moderation covers launch scale.
- The wall list loads up to 500 goals server-side and shows 200. Fine for
  launch; add pagination if it ever outgrows that.

## Project layout

```
app/            Pages, API routes, components (Wall, CommitmentCard)
lib/            Data layer (Postgres + dev memory store), types, API helpers
db/schema.sql   Postgres schema
scripts/seed.mjs  Schema + founder pin seed, run manually
public/         og.png (1200x630 link preview), favicon.svg
```
