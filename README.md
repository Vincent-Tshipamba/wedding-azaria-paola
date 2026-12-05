# Azaria & Paola — Wedding App

Wedding website and guest-management app for Azaria Mbiye & Paola Odimba (Kinshasa, DR Congo).

| Part | Who uses it | Where | Languages |
|---|---|---|---|
| **Public site**: the couple, story, ceremonies, gallery | Invited guests (recognised by their invitation) | `/fr`, `/en` | French / English |
| **Animated invitation**: envelope, leaflet, RSVP, entrance QR code | Each guest, by a private link | `/fr/invitation/<token>` | French / English |
| **Admin**: guests, ceremonies, tables & zones, drinks, site content | The organisers | `/admin` | French |
| **Door scanner** (works offline) | Door staff | `/admin/scan` | French |
| **Waiter screen**: tables, arrivals, drinks, push alerts | Waiters and waitresses | `/admin/service` | French |

The admin, the scanner and the waiter screen are three separate installable apps: **A&P Admin**, **A&P Entrée** and **A&P Service**.

> **Working on the code?** This README covers setup, deployment and features. How the code is organised, the data rules, step-by-step
> recipes for common changes and the reasons behind the design are in **[docs/](docs/README.md)**: [architecture](docs/architecture.md),
> [data model](docs/data-model.md), [code map](docs/code-map.md), [how-to](docs/how-to.md), [decisions](docs/decisions.md), [security](docs/security.md),
> [testing](docs/testing.md).

---

## 1. Tech stack

- **Next.js 16** (App Router, Turbopack), **React 19**, **TypeScript**, ESLint
- **Tailwind CSS 4**, **shadcn/ui**, **Reactbits** components, **motion**
- **next-intl**: French / English, public site and invitations only
- **Supabase Postgres** through **Drizzle ORM** and the `postgres` driver
- **jose** (signed session cookie), **qrcode** / **jsqr** (QR codes), **web-push** (waiter notifications), **canvas-confetti**
- PWA: web manifests and a hand-written service worker (`public/sw.js`)

Design: dark theme only. Night `#0a0809`, crimson `#b3121f`, gold `#d4af37`. Fonts: Great Vibes (names), Cormorant Garamond (headings), Inter (text).

---

## 2. Getting started

Requirements: **Node.js 20.12+**, two **Supabase** projects (development and production, free plan is fine), and HTTPS for the camera,
notifications and app install (`localhost` counts as secure).

```bash
git clone https://github.com/Vincent-Tshipamba/wedding-azaria-paola.git
cd wedding-azaria-paola
git switch dev
npm install
cp .env.example .env.local        # then fill it in: see 3.
npm run db:push                   # creates the tables in the development database
npm run db:seed                   # sample zones, tables, a waiter, single guests and couples (prints the links)
npm run dev                       # http://localhost:3000 → /fr ; admin at /admin
```

Then run **`supabase-rls.sql`** in Supabase → SQL Editor (see 4).

---

## 3. Environment variables

`.env.local` holds the **development** values. Copy `.env.example` and fill it in.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Supabase **Transaction pooler** string (port **6543**), used by the app |
| `DIRECT_URL` | Supabase **Session pooler** string (port **5432**), used by the database scripts (migrations can't go through the transaction pooler) |
| `ADMIN_PASSWORD` | Admin login: long and unique |
| `SCANNER_PASSWORD` | *Optional.* A second password that only opens the door scanner |
| `AUTH_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. Different in development and production |
| `NEXT_PUBLIC_APP_URL` | Public address, e.g. `https://our-wedding.com`. **Built into the app**: invitation links and QR codes use it. Rebuild after changing it |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | *Optional.* Push notifications to the waiters. Generate once with `npx web-push generate-vapid-keys`; subject = `mailto:` + an address. Read when the server starts (a restart is enough). Without them, waiters are only alerted while their screen is open |

The database strings are in Supabase → **Connect**. Use the *pooler* strings: the "Direct connection" (`db.xxx.supabase.co`) is IPv6-only
and fails on many networks, and the project URL (`https://xxx.supabase.co`) is not a database URL. Write special characters of the
password URL-encoded (`@` → `%40`).

---

## 4. Databases: development and production

| Where | Database | Used by |
|---|---|---|
| `.env.local` | **development** | `npm run dev`, `db:push`, `db:seed`, `db:check` |
| `.env.prod` (only `DATABASE_URL` and `DIRECT_URL`) | **production** | only `db:push:prod` and `db:check -- --prod`; Next never reads it |
| Vercel → Settings → Environment Variables | production for **Production**, development for **Preview** | the deployed site |

Every `.env*` file except `.env.example` is git-ignored. Once `.env.prod` exists, `npm run dev`, `db:push` and `db:seed` **refuse to run** if
`.env.local` points to the production database (`db/env-guard.mjs`). To do it on purpose, set `ALLOW_PROD_DB=1`.

| Command | What it does |
|---|---|
| `npm run db:push` | Development: creates / updates the tables from `db/schema.ts` |
| `npm run db:seed` | Development: sample data in an **empty** database, and the links to try it |
| `npm run db:check` | Shows which database is used and its tables (`-- --prod` for production) |
| `npm run db:push:prod` | Production: same schema, asks to confirm every change |

**Row Level Security:** run `supabase-rls.sql` in **each** Supabase project, and again whenever a table is added. It turns RLS on with no
policies, which closes Supabase's public REST API on the guest data; the app is not affected (it connects as the database owner).
Check: `select tablename, rowsecurity from pg_tables where schemaname = 'public';` → `true` everywhere.

After every change to `db/schema.ts`: `npm run db:push`, test, then `npm run db:push:prod` when releasing.

---

## 5. Branches, releases and deployment (Vercel)

| Branch | Role | Vercel | Database |
|---|---|---|---|
| `dev` | everyday work: commit and push here | **Preview** (behind your Vercel login by default) | development |
| `master` | production: only merges from `dev` | **Production** (the real domain) | production |

**Vercel settings**
- Settings → Git: Production Branch = `master`.
- Settings → Environment Variables: production values scoped to **Production**, development values to **Preview**
  (with `NEXT_PUBLIC_APP_URL` = the preview address). `DIRECT_URL` isn't needed there.
- Optional: Settings → Domains → a fixed address for the `dev` branch, e.g. `wedding-azaria-paola-dev.vercel.app`.

**Release**, after testing on the `dev` preview:
```bash
git switch master && git pull && git merge dev && git push   # deploys production
npm run db:push:prod                                          # only if db/schema.ts changed
git switch dev
```

**Before sending the invitations**
1. `NEXT_PUBLIC_APP_URL` is the real domain (rebuild after any change).
2. Long, unique `ADMIN_PASSWORD`, `SCANNER_PASSWORD` and `AUTH_SECRET` in production.
3. `supabase-rls.sql` run in the production project, and the check query of §4 shows `true` for every table, `login_failures` included.
4. **Free Supabase projects pause after about a week without activity**: upgrade, or make sure the site is used.
5. Export the guest CSV regularly (no point-in-time restore on the free plan).
6. Rehearse on real phones: create a guest → open the invitation → confirm → scan the QR online **and** in airplane mode →
   the waiter of that zone is notified (Android, and an iPhone with the app on the home screen).

---

## 6. Features

### 6.1 Public site (`/fr`, `/en`)
- **Private by design.** A guest is recognised by the `guest_token` cookie set when they open the site from their invitation
  (`/api/visit/<token>`, kept 90 days). They see a greeting with their name, their RSVP status, a link back to their invitation, and **only the
  ceremonies they are invited to**. The admin sees everything.
- **Visitors who aren't invited see nothing of the couple**: a "by invitation only" page with no names, photos, dates or places
  (`components/PrivateWelcome.tsx`). The couple's photos are served only to guests and the admin (`/api/photo`, `/api/media`). See
  [docs/security.md](docs/security.md).
- Hero with the names, confetti and a countdown to the next ceremony · the couple (groom and bride photos and bios) · "together" photo and quote ·
  story timeline · ceremonies (date, time, venue, address, dress code) · 3D gallery · French / English switch · splash cursor (desktop).
- Footer (and the "by invitation only" page): the developer's contact for anyone who wants the same system, normal call and WhatsApp
  (`DEVELOPER_CONTACT` in `lib/config.ts`).
- **Live updates:** what the admin saves (Site and Événements tabs) appears on pages already open within about 20–45 s, without a reload.
  Open pages check `/api/site-version` every 20 s while visible; the CDN caches that answer for 15 s, so the cost doesn't grow with the number of visitors.

### 6.2 Invitation (`/<locale>/invitation/<token>`)
1. A sealed envelope opens, the letter rises, then the leaflet **unfolds** (skipped for reduced-motion users).
2. Left page: the invitation photo and caption (editable). Right page: the guest's name and the text, which ends with
   "… with you and your wife / husband" for a couple, then **only their ceremonies** with dress code when set.
3. **RSVP**: yes / no and a **required drink**; for a couple, the **husband's and the wife's drinks are chosen separately**.
   The guest can change the answer. A guest who confirmed without a drink is asked for it.
4. The **entrance QR code** appears once confirmed, with seats, table and a PNG download.
5. "Meet the couple" opens the public site as this guest. An unknown token shows the 404 page.

### 6.3 Admin (`/admin`)
- **Invités**: add, edit, delete, search; filters by status, ceremony, who invited (Azaria / Paola) and single / couple; counts per side;
  CSV export; per-guest **QR dialog** (WhatsApp, e-mail, copy link, PNG; message in the guest's language). An invitation is **one person
  (1 seat) or one couple (2 seats)**.
- **Événements**: per ceremony, date and time, venue and address (FR / EN), total seats (saving a guest beyond it is refused), dress code (FR / EN).
- **Tables & zones**:
  - Waiters: personal link (WhatsApp or copy), "Nouveau lien" to revoke the old one, "Voir son écran".
  - Zones: each has one or more waiters, and each waiter serves one zone.
  - Tables: name, capacity, zone. New tables go to the first zone.
  - A table with guests, or a zone with tables, can't be deleted.
- **Boissons**: people per drink (one drink per person) and the list of drinks guests choose from (FR / EN names).
- **Site**: groom, bride, "together" and invitation photos; gallery (add several, remove, reorder); story steps (FR / EN); bios; quote;
  invitation caption; hashtag. Photos are shrunk in the browser before upload and stored in the database (`media`).
- Stats: invitations, expected and confirmed seats, pending, seated, entered.

### 6.4 Door scanner (`/admin/scan`)
- The camera reads QR codes (about 8 times a second); name search for unreadable codes; live "entered / expected" counter; sound and vibration.
- Single guest → let in at once. **Couple → "Qui entre ?"**: the staff taps **Époux**, **Épouse** or both. Spouses can arrive separately;
  the second is let in at the next scan.
- Already inside → orange with the time. Declined → red, with an explicit "let in anyway". Mistake → "Annuler".
- **Offline:** the scanner keeps a copy of the guest list and queues every entry, then syncs when the network returns. Each entry is counted
  once, never beyond the seats; conflicts are listed by name. To prepare a phone: open `/admin/scan` once online on the production site and
  reload once ("prêt pour le mode hors ligne ✓"). The service worker is off in `npm run dev`.

### 6.5 Waiter screen (`/admin/service`)
- Each waiter opens their **personal link** (no password; the session lasts 60 days, "Nouveau lien" revokes it). Waiters can't open the admin or the scanner.
- Shows their zone and who else serves it, its tables and guests, who has arrived (for a couple, each spouse), **each person's drink**, notes,
  and "Tout le monde est là ✓" per table.
- When the door lets a guest in, every waiter of that zone gets a pop-up with chime and vibration (screen open, refreshed every 5 s) and a
  **push notification** (phone locked). For a spouse arriving alone, it says which one and shows only their drink.
- Notifications need the VAPID keys, HTTPS, "Activer les alertes" on the phone, and on iPhone the app opened from the home screen.
  If they can't be turned on, the screen says why.
- **Install:** "Installer l'app" (Android, desktop) or Share → "Sur l'écran d'accueil" (iPhone). The installed app opens on the waiter's own
  link, so it signs itself in. A "Collez votre lien" box covers the other cases.
- The admin can preview any waiter's screen without signing them in.

### 6.6 Installable apps and icons
- Three apps from the same site, each with its own icon and manifest: A&P Admin (`/admin`), A&P Entrée (`/admin/scan`),
  A&P Service (`/admin/service`, manifest built per waiter).
- Icons are drawn by `app/admin/pwa-icon/[size]/route.tsx` (`?kind=admin|scan|service|app`, `&bare=1` for the circle alone, `&maskable=1`).
- Site icons: `app/favicon.ico` and `app/icon.png` (circle alone), `app/apple-icon.png` (iPhone home screen).
- Avatar for GitHub, Vercel, WhatsApp…: `brand/avatar-1024.png`, `brand/avatar-512.png`.

### 6.7 Link previews (WhatsApp, Facebook, X…)
| Link | Title | Image |
|---|---|---|
| Site `/fr`, `/en` | "Site de mariage privé" / "Private wedding website": no names, since anyone may see the link | the A&P monogram |
| Invitation | "*Name*, vous êtes invité·e au mariage d'Azaria & Paola" (in the guest's language) + description | the invitation photo |
| Waiter link, admin, door | "A&P — …" + what it is for | the app's icon |

- Only an invitation link shows a photo: `/api/og?t=<token>` checks the token, then crops the invitation photo to **1200×630** and
  compresses it to about 100 KB (`lib/og.ts`), so WhatsApp shows it. The image address changes with the photo.
- The tab title of the site shows the couple's names only to a recognised guest or the admin.
- Absolute addresses come from `NEXT_PUBLIC_APP_URL`: it must be the real domain in production.
- Apps cache previews: to check a link, use a link not shared before, or Facebook's Sharing Debugger.

---

## 7. Data model (`db/schema.ts`)

| Table | Content |
|---|---|
| `guests` | name, phone, e-mail, `seats` (1 or 2, from `companion`), `companion` (`none` / `wife` / `husband`), `invitedBy`, `locale`, `status` (`pending` / `confirmed` / `declined`), `drink` and `companionDrink`, `events` (ceremony ids), `tableId`, `notes`, `token` (invitation link and QR), `invitedAt`, `arrived`, `guestIn` / `companionIn` (which spouse is inside), `checkedInAt` |
| `checkins` | one row per door entry or undo, with `who` for a couple (`guest` / `companion` / `both`); its id comes from the scanner, so a replayed sync never counts twice |
| `tables` | name, capacity, `zoneId` |
| `zones` | name |
| `waiters` | name, phone, `zoneId`, `token` (personal link) |
| `push_subscriptions` | the waiters' phones that accepted notifications |
| `event_settings` | per ceremony: `startsAt`, venue and address (FR / EN), `capacity`, dress code (FR / EN); empty = default from `lib/wedding.ts` |
| `site_content` | editable public content, one JSON row per section (`hashtag`, `photos`, `gallery`, `story`, `texts`, `drinks`); missing = default |
| `media` | images uploaded from the admin (re-encoded: metadata such as GPS removed), served by `/api/media/<id>` to guests and the admin only (kept in their browser; unused ones removed after an hour) |
| `login_failures` | failed sign-ins per address, to block password guessing (10 per 15 minutes); cleaned automatically |

Ceremonies (fixed ids): `customary` (24 Jan 2027), `civil`, `talk` (wedding talk at the bride's Kingdom Hall, 16:00), `party`
(*Soirée dansante* / "Evening Dance Party", 31 Jan 2027). Their details are edited in Admin → Événements.

---

## 8. Project structure

```
├── proxy.ts                     next-intl middleware (skips /admin, /api and files)
├── next.config.ts               cacheComponents: false + next-intl plugin
├── drizzle.config.ts            database scripts, development (.env.local)
├── drizzle.prod.config.ts       database scripts, production (.env.prod)
├── supabase-rls.sql             Row Level Security, run in each Supabase project
├── docs/                        developer documentation
├── brand/                       app avatar (PNG)
├── photos/                      the couple's default photos (couple/, gallery/): PRIVATE, served by /api/photo
├── scripts/                     check-db.mjs, seed-dev.mjs
├── db/                          schema.ts, index.ts (connection), env-guard.mjs (keeps dev off production)
├── i18n/                        routing.ts, navigation.ts, request.ts (next-intl)
├── messages/                    fr.json, en.json (public site and invitation texts)
├── app/
│   ├── favicon.ico, icon.png, apple-icon.png, globals.css
│   ├── [locale]/                public site, bilingual: layout.tsx, page.tsx, invitation/[token]/page.tsx
│   ├── admin/                   French only, own root layout, outside next-intl
│   │   ├── page.tsx, login/     admin
│   │   ├── scan/                door scanner
│   │   ├── service/             waiter screen, acces/ (personal links), manifest/
│   │   └── pwa-icon/[size]/     generated icons
│   └── api/
│       ├── visit/[token]/       recognises a guest, then opens the site
│       ├── media/               image upload (admin) and serving
│       ├── site-version/        fingerprint polled for live updates
│       └── og/                  1200×630 link-preview image
├── components/
│   ├── Hero, Navbar, Sections, Countdown, LangSwitch, LiveContent, …   public site
│   ├── BlurText, FadeContent, StarBorder, SplashCursor, SpotlightCard, DomeGallery   Reactbits
│   ├── invitation/              InvitationExperience, RsvpDialog
│   ├── admin/                   AdminApp and its panels, ScannerApp, WaiterApp, InstallButton, PwaRegister, …
│   └── ui/                      shadcn
├── lib/
│   ├── wedding.ts               couple data and default ceremonies
│   ├── config.ts                default drinks, statuses, labels
│   ├── events.ts, event-time.ts ceremonies (defaults + admin values), Kinshasa time
│   ├── site.ts, site-shared.ts  editable site content (server / client-safe)
│   ├── guest-session.ts         the guest recognised by cookie
│   ├── auth.ts                  session cookie, roles admin / scanner / waiter
│   ├── *-actions.ts             server actions: admin, content, zones, rsvp, scan, waiter
│   ├── door-shared.ts, door-offline.ts   couple entries, offline scanner
│   ├── push.ts                  push notifications
│   └── waiter-session.ts, image-upload.ts, admin-ui.ts, utils.ts
└── public/                      sw.js, offline.html, manifests (public files: never put the couple's photos here)
```

---

## 9. Content to fill in

| What | Where |
|---|---|
| Real dates, times, venues, addresses, dress codes, seat totals | Admin → **Événements** |
| Photos, gallery, story, bios, quote, invitation caption, hashtag | Admin → **Site** |
| Drinks list | Admin → **Boissons** |
| Other texts (FR / EN) | `messages/fr.json`, `messages/en.json` |
| Defaults shown before anything is saved in the admin | `lib/wedding.ts`, `lib/config.ts`, `messages/*.json`, photos in `photos/` |

Bios, story, venues (except the Kingdom Hall) and times are **sample content** until replaced.

---

## 10. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Failed query: select … from "guests"` | Wrong connection string (the `https://…supabase.co` URL) or tables missing: use the pooler `postgresql://…` strings, then `npm run db:push`. |
| `db:push` doesn't create tables | `DIRECT_URL` must be the **Session pooler** string (5432). |
| `db:push` crashes: `Cannot read properties of undefined (reading 'replace')` | `DIRECT_URL` is the **transaction pooler** (port 6543): drizzle-kit's parallel queries get each other's answers. The database tools now switch a Supabase pooler URL to 5432 by themselves (`toolsUrl()` in `db/env-guard.mjs`) and print a note; put the **Session pooler** string (5432) in `DIRECT_URL` to silence it. |
| `… points to the PRODUCTION database` | `.env.local` has the production strings: put the development ones there (or `ALLOW_PROD_DB=1` on purpose). |
| `AUTH_SECRET must be set` | `.env.local` missing, or the dev server wasn't restarted. |
| `No intl context found` in the admin | An admin file imports `next-intl` or `@/i18n/navigation`: the admin must not use next-intl. |
| Wrong language / switch doesn't work | Keep `i18n/request.ts` as is, `generateStaticParams` in `app/[locale]/layout.tsx`, and `defaultLocale: "fr"`. |
| `A required root parameter (locale) was not provided` | `generateStaticParams` was removed from `app/[locale]/layout.tsx`: put it back. |
| `uncached or runtime data during prerendering` / `partialPrefetching requires cacheComponents` | Keep `cacheComponents: false` and no `partialPrefetching` in `next.config.ts`. |
| A guest sees the "by invitation only" page, or no ceremony | They didn't come through their invitation (no cookie): open it, then "Meet the couple". |
| Camera doesn't start | Needs HTTPS (or localhost) and the camera allowed. |
| Offline mode / install not available | Production build only; open the scanner once online, then reload once. |
| Waiter notifications don't work | The waiter screen gives the reason. Use "Envoyer une notification test". On iPhone, open the app from the home screen. |

---

## 11. Conventions

- Always the groom first, then the bride: "Azaria & Paola", "A&P", husband and wife.
- No `setRequestLocale`: the language comes from the URL through the proxy header (`i18n/request.ts`).
- The admin, scanner and waiter screen are French only and live outside `[locale]` with their own root layout.
- Dark theme only. `cacheComponents: false`, no `partialPrefetching`.
- Dates are stored as instants and shown in **Kinshasa time** (UTC+1, no daylight saving) through `lib/event-time.ts`.
- The invitation token (12 random characters) is the RSVP's only credential: whoever has the link can answer for that guest.
- Declined guests never count toward table or ceremony totals.
- One drink per person: `drink` (the guest) and `companionDrink` (the spouse). The guest invited "with his wife" is the husband.
- `guests.invitedBy` stores `azarias` (historical value); only the label shows "Azaria".

---

## 12. Known limitations and ideas

- Guests aren't told when a ceremony changes; the invitation just shows the new details.
- The four ceremonies are fixed: they can be edited, not added or removed.
- Offline mode covers the door scanner only.
- Ideas: printable guest and table lists, table cards, a "details changed" notice on invitations.
