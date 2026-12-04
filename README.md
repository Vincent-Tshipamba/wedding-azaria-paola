# Paola & Azaria — Wedding App

A complete wedding website and guest-management app for one couple (Paola Odimba & Azaria Mbiye).
It is built to become generic later, but today everything is specific to this couple.

| Part | Who uses it | Where |
|---|---|---|
| **Public site** (French / English): couple, story, dates & places, gallery | Anyone with the link | `/fr`, `/en` |
| **Animated invitations**: sealed envelope → unfolding leaflet, RSVP, personal QR code | Each guest, via a private link | `/fr/invitation/<token>`, `/en/invitation/<token>` |
| **Admin** (French only): guests, events, tables, drinks, QR codes | The bride / organizer | `/admin` |
| **Door scanner** (French only, works offline): scan QR codes, check guests in | Door staff | `/admin/scan` |

> **Status:** 
> Test each feature on your machine, and run `npm run build` before deploying.

---

## 1. Tech stack

- **Next.js 16** (App Router, Turbopack), **React**, **TypeScript**, **ESLint**
- **Tailwind CSS 4**, **shadcn/ui** (`sheet`, `dialog`), **Reactbits** components, **motion** (animations)
- **next-intl** — French/English for the public site and invitations only
- **Supabase** (Postgres) through **Drizzle ORM** + `postgres` driver
- **jose** — signed admin session cookie · **qrcode** — QR generation · **jsqr** — QR scanning from the camera
- **canvas-confetti** — celebration effects
- PWA: web manifests + a service worker (no extra library)

Design: dark theme only — black, crimson red and gold. Fonts: Great Vibes (names & titles), Cormorant Garamond (headings, numbers), Inter (body).

---

## 2. Requirements

- Node.js **20.9 or newer**
- A **Supabase** project (the free plan works)
- HTTPS for the camera and the installable apps (your deployed site, or `localhost`)

---

## 3. Installation (from scratch)

```bash
# 1. Create the project
npx create-next-app@latest wedding-app --typescript --tailwind --eslint --app --no-src-dir --import-alias "@/*"
cd wedding-app

# 2. shadcn/ui
npx shadcn@latest init
npx shadcn@latest add sheet dialog

# 3. Reactbits components (they are copied into /components)
npx shadcn@latest add @react-bits/BlurText-TS-TW @react-bits/FadeContent-TS-TW @react-bits/StarBorder-TS-TW \
  @react-bits/SplashCursor-TS-TW @react-bits/SpotlightCard-TS-TW @react-bits/DomeGallery-TS-TW
#   If the "@react-bits/..." form fails, use:
#   npx shadcn@latest add https://reactbits.dev/r/BlurText-TS-TW.json   (same for the others)

# 4. Packages
npm i next-intl motion canvas-confetti @use-gesture/react drizzle-orm postgres jose qrcode jsqr
npm i -D @types/canvas-confetti @types/qrcode drizzle-kit
```

Then copy this project's `app/`, `components/`, `db/`, `i18n/`, `lib/`, `messages/`, `public/`, `proxy.ts`,
`next.config.ts`, `drizzle.config.ts`, `*.sql` and `.env.example` over the generated project, and:

- delete the generated `app/page.tsx` and `app/layout.tsx`;
- **keep** what shadcn / Reactbits created (`components/ui/`, `lib/utils.ts`, `components/BlurText.tsx`, …). If a Reactbits file landed in `components/ui/`, move it to `components/` or fix the import;
- **merge `app/globals.css` by hand**: keep shadcn's variables, and keep from this project the `@theme inline` block (colors, fonts, animations), the `@keyframes`, and the `body` rule (night background, cream text). Remove shadcn's `body { @apply bg-background … }` if it overrides ours;
- remove any other Next config file (`next.config.js/.mjs`) so only `next.config.ts` exists.

---

## 4. Configuration

### 4.1 Environment variables — copy `.env.example` to `.env.local`

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Supabase **Transaction pooler** string (port **6543**) — used by the app |
| `DIRECT_URL` | Supabase **Session pooler** string (port **5432**) — used only by `drizzle-kit` |
| `ADMIN_PASSWORD` | Admin login (long, unique) |
| `SCANNER_PASSWORD` | *Optional.* A second password that only opens `/admin/scan` (for door staff) |
| `AUTH_SECRET` | 16+ random characters. `openssl rand -base64 32` or `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `NEXT_PUBLIC_APP_URL` | Public address, e.g. `https://our-wedding.com`. **Baked in at build time**: QR codes and invitation links use it. Rebuild if you change it |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | *Optional.* Push notifications to the waiters' phones. Generate once with `npx web-push generate-vapid-keys`; subject = `mailto:` + your address. Without them the waiter screen only alerts while it is open. Read at run time: after setting them on the host, a restart is enough |

Get the two database strings in Supabase → **Connect**. Use the *pooler* strings, not the "Direct connection"
(`db.xxx.supabase.co` is IPv6-only and fails on many networks). URL-encode special characters of the password
(`@` → `%40`). The "public URL" (`https://xxxx.supabase.co`) is **not** a database URL.

### 4.2 Database — one for development, one for production

Use **two Supabase projects** (the free plan allows two): e.g. `wedding-dev` and `wedding-prod`.

| File | Database | Read by |
|---|---|---|
| `.env.local` | **development** | `npm run dev`, `npm run db:push`, `npm run db:seed`, `npm run db:check` |
| `.env.prod` | **production** (only `DATABASE_URL` and `DIRECT_URL`) | only `npm run db:push:prod` and `npm run db:check -- --prod`; Next never loads it |
| Vercel → Settings → Environment Variables | production for **Production**, development for **Preview** | the deployed site |

Both files are git-ignored. As soon as `.env.prod` exists, `npm run dev`, `db:push` and `db:seed` **refuse to run** if `.env.local` points to the
production database (`db/env-guard.mjs`; `ALLOW_PROD_DB=1` to do it on purpose).

```bash
npm run db:push            # development: creates / updates the tables from db/schema.ts
npm run db:seed            # development: sample zones, tables, a waiter, singles and couples (+ the links to try them)
npm run db:push:prod       # production: same schema, asks to confirm each change (--strict)
npm run db:check           # which database, and its tables (add -- --prod for production)
```
Then run **`supabase-rls.sql`** in Supabase → SQL Editor, **in each project** (also re-run it whenever a new table is added).
It enables Row Level Security with no policies, which blocks Supabase's public REST API on your guest data.
The app is not affected: it connects with the database role directly.

Check: `select tablename, rowsecurity from pg_tables where schemaname = 'public';` → every table must show `true`.

One-off migration (only if you created guests before the "religious" ceremony was replaced):
`migration-religious-to-talk.sql`.

Every time you edit `db/schema.ts`: `npm run db:push`, test, then `npm run db:push:prod` when you deploy.

### 4.3 `next.config.ts`

```ts
const nextConfig: NextConfig = { cacheComponents: false };
export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);
```
**Cache Components must stay off** (and so must `partialPrefetching`, which depends on it): the app reads
the database, cookies and request headers on almost every page. See *Troubleshooting*.

---

## 5. Run

```bash
npm run dev                 # development
npm run build && npm start  # production (needed to test the service worker / offline mode / install)
```
Open `http://localhost:3000` (redirects to `/fr`), `/en`, `/admin`.

---

## 6. Project structure

```
wedding-app/
├── proxy.ts                       next-intl middleware (excludes /admin, /api, files)
├── next.config.ts                 cacheComponents: false + next-intl plugin
├── brand/avatar-*.png            app avatar (GitHub, Vercel, WhatsApp…), from /admin/pwa-icon/1024?kind=app
├── drizzle.config.ts              drizzle-kit, development database (.env.local)
├── drizzle.prod.config.ts         drizzle-kit, production database (.env.prod)
├── db/env-guard.mjs               refuses the production database in development
├── supabase-rls.sql               run in Supabase after each `drizzle-kit push`
├── migration-religious-to-talk.sql
├── .env.example
├── app/
│   ├── globals.css                theme tokens (red / gold / black), animations
│   ├── [locale]/                  ← public site, bilingual
│   │   ├── layout.tsx             <html>, fonts, next-intl provider, generateStaticParams
│   │   └── (site)/
│   │       ├── layout.tsx         StarField + SplashCursor (public pages only)
│   │       ├── page.tsx           home page (reads the events from the database)
│   │       └── invitation/[token]/{page.tsx, not-found.tsx}
│   └── admin/                     ← French only, own root layout, outside next-intl
│       ├── layout.tsx             <html lang="fr">, manifest, theme color, PWA registration
│       ├── page.tsx               admin dashboard
│       ├── login/page.tsx
│       ├── scan/page.tsx          door scanner
│       └── pwa-icon/[size]/route.tsx   generated app icons
├── components/
│   ├── Navbar, Hero, HeroBackground, Countdown, ConfettiBurst, CursorFx,
│   │   StarField, Sections, LangSwitch, LazyDome
│   ├── invitation/                InvitationExperience.tsx, RsvpDialog.tsx
│   ├── admin/                     AdminApp, GuestsPanel, GuestDialog, TablesPanel, EventsPanel,
│   │                              QrDialog, ScannerApp, LoginForm, InstallButton, PwaRegister
│   ├── ui/                        shadcn (sheet, dialog)
│   └── BlurText, FadeContent, StarBorder, SplashCursor, SpotlightCard, DomeGallery   (Reactbits)
├── db/                            schema.ts (tables), index.ts (connection)
├── i18n/                          routing.ts, navigation.ts, request.ts
├── lib/
│   ├── wedding.ts                 couple data + DEFAULT events (edited later in the admin)
│   ├── events.ts                  getEvents(): defaults overridden by what the admin saved
│   ├── event-time.ts              Kinshasa-time helpers (date ranges, datetime-local)
│   ├── config.ts                  drinks, statuses, labels, "invited by" values
│   ├── auth.ts                    signed session cookie, roles (admin / scanner)
│   ├── admin-actions.ts           server actions: guests, tables, events, login
│   ├── scan-actions.ts            server actions: check-in, undo, roster, offline sync
│   ├── door-offline.ts            offline engine (local roster + queue)
│   ├── rsvp-action.ts             public RSVP action (the invitation token is the credential)
│   └── admin-ui.ts, images.ts, utils.ts
├── messages/                      fr.json, en.json (public site + invitation texts)
└── public/
    ├── gallery/                   your photos
    ├── sw.js                      service worker
    ├── admin.webmanifest, scan.webmanifest, offline.html
```

---

## 7. Data model (`db/schema.ts`)

- **`guests`** — name, phone, email, `seats` (1 for a single guest, 2 for a couple: set from `companion`), `companion` (`none` | `wife` | `husband`), `invitedBy` (`paola` | `azarias`),
  `locale` (language of the invitation), `status` (`pending` | `confirmed` | `declined`), `drink`, `events` (list of ceremony ids),
  `tableId`, `notes`, `token` (random, in the invitation URL / QR), `invitedAt`, `arrived` (seats inside), `guestIn` / `companionIn` (couple: which spouse is inside), `checkedInAt`.
- **`guests.companionDrink`** — for a couple, the spouse's drink (`drink` is the guest's own).
- **`tables`** — name, capacity, `zoneId`.
- **`zones`** — name. New tables go to the first zone. A zone can have several waiters.
- **`waiters`** — name, phone, `zoneId` (the one zone they serve), `token` (personal access link to `/admin/service`; regenerating it signs the old phone out).
- **`push_subscriptions`** — the waiters' phones that accepted notifications.
- **`site_content`** — editable public content, one JSON row per section (`hashtag`, `photos`, `gallery`, `story`, `texts`, `drinks`); a missing row = the default from `lib/wedding.ts` / `messages/*.json`.
- **`media`** — images uploaded from the admin (served by `/api/media/<id>`, cached forever, unused ones deleted after an hour).
- **`event_settings`** — per ceremony: `startsAt`, venue and address (FR/EN), `capacity`, dress code (FR/EN). Empty = default from `lib/wedding.ts`.
- **`checkins`** — one row per door entry/undo (`who`: guest / companion / both for a couple); its id comes from the scanner so a replayed sync never counts twice.

Ceremonies (ids, fixed list): `customary` (24 Jan 2027), `civil` (31 Jan), `talk` — wedding talk at the Kingdom Hall (31 Jan, 16:00),
`party` — *Soirée dansante* / "Evening Dance Party" (31 Jan, 19:30). All defaults are **sample values**: edit them in the admin.

---

## 8. Features

### 8.1 Public site
Hero with animated names, confetti and countdown to the next ceremony · the couple · story timeline · "together" photo ·
ceremonies (date, time, venue, address) · interactive DomeGallery · French/English switch · twinkling stars on the whole page · splash cursor (desktop only).

### 8.2 Invitation (`/<locale>/invitation/<token>`)
1. A sealed black envelope with a wax seal; a touch opens the flap, the folded letter rises, then the leaflet **unfolds**.
2. Left page: the couple's photo and its caption (both editable). Right page: the guest's name, the welcome text ending with
   **"… with you and your wife / husband"** for couples,
   **only the ceremonies the guest is invited to** (date, time, venue, address, **dress code** when set).
3. **Confirm my presence** → small form (yes/no + **drink, required**; for a couple the **husband's and the wife's drinks are chosen separately**)
   with confetti; the answer is saved to the guest record. The guest can change it later. Guests who confirmed without a drink are asked for it.
4. **The entrance QR code appears only after confirmation**, with seats, table and a **download** button (PNG).
5. **Meet the couple** link to the public site. Language switch. Reduced-motion users skip the animation.

Invalid links show a friendly "Invitation not found" page.

### 8.3 Admin (`/admin`, French only)
- **Invités**: add / edit / delete; search; filters by **status, ceremony, who invited (Paola / Azaria / not specified) and single / couple**;
  counts per side; CSV export; per-guest **QR dialog** (WhatsApp, email, copy link, PNG; the message is written in the guest's language).
  "Invité par" is required.
- **Événements**: per ceremony — **date & time, venue, address (FR/EN)**, **total seats** (saving a guest that would exceed it is refused;
  the form shows seats left), **dress code (FR/EN)**. Changes show immediately on the site and on invitations already sent.
- **Tables & zones**: waiters (personal link via WhatsApp / copy, "Nouveau lien" to revoke, "Voir son écran" preview); zones with their waiters (one or more per zone, one zone per waiter);
  tables (name, capacity, zone). A table **cannot be deleted while guests are assigned** to it, a zone while it has tables; assigning beyond capacity is refused. Declined guests do not take seats.
- **Boissons**: people per drink (one drink per person: guest + spouse) and the **list of drinks** guests choose from (FR / EN names).
- **Site**: bride / groom / "together" / invitation photos, 3D gallery (add, remove, reorder), story steps (FR / EN, add / remove / reorder),
  bios, "together" quote, invitation photo caption, hashtag. Photos are shrunk in the browser before upload.
  Changes here and in Événements reach pages that are already open within about 20–45 s, without a reload (`components/LiveContent.tsx`;
  the check is cached 15 s by the CDN, so its cost does not grow with the number of visitors).
- Stats: invitations, expected / confirmed seats, pending, seated, entered.

### 8.4 Door scanner (`/admin/scan`)
Camera reads the QR (≈8 times per second). Rules: single guest → checked in immediately (green); **couple → staff taps who enters: "Époux", "Épouse" or both** (they can arrive separately; the second one is let in at the next scan, and the waiters are told which spouse arrived);
already inside → orange with the time; declined → red, with an explicit "let in anyway"; invalid QR → red; mistaken entry → "Annuler".
Also: manual **name search** (dead phone / unreadable QR), live "entered / expected" counter, last actions, sound + vibration.
A second password (`SCANNER_PASSWORD`) gives door staff access to the scanner only.

**Offline mode:** the scanner keeps a local copy of the guest list and queues every action; it syncs automatically when the network returns
(also a "Synchroniser" button). The server dedupes by action id and never goes beyond the reserved seats; conflicts are reported by name.
To prepare a device: open `/admin/scan` **once online on the production HTTPS site, then reload once** (the page shows "prêt pour le mode hors ligne ✓").
The service worker is **disabled in `npm run dev`**.

### 8.5 Waiters (`/admin/service`, French only)
Each waiter opens their **personal link** (no password). Their screen shows their zone (and who else serves it), its tables and guests: who is there (✓ / partly / not yet),
**each person's drink** (couple: husband's and wife's), notes, and "Tout le monde est là ✓" per table. When the door lets a guest in, every waiter of
that table's zone gets a pop-up with chime and vibration (screen open, refreshed every 5 s) and a **push notification** (phone locked; needs the VAPID keys,
"Activer les alertes" on the phone, and on iPhone the app added to the home screen). Waiters cannot open the admin or the scanner.
If notifications cannot be turned on, the screen says why (not HTTPS, iPhone outside the home-screen app, blocked in the settings, keys missing
on the server, phone without a push service…), and "Envoyer une notification test" checks the whole chain once it is on.
**Install:** "Installer l'app" on the service screen (Android/desktop) or Share → "Sur l'écran d'accueil" (iPhone). The installed app opens on the
waiter's personal link, so it is signed in even where it does not share the browser's cookies (iPhone). A "Collez votre lien" box helps otherwise.

### 8.6 Installable apps (PWA)
Three apps from the same site: **A&P Admin** (`/admin`), **A&P Entrée** (`/admin/scan`) and **A&P Service** (`/admin/service`), each with its own icon.
Android/desktop Chrome or Edge: "Installer l'app" button or the browser menu. iPhone/iPad: Safari → Share → "Add to Home Screen".
Icons are generated by `app/admin/pwa-icon/[size]/route.tsx`; replace them with PNGs in `public/` whenever you like (update the manifests).

---

## 9. Things to fill in / personalise

| What | Where |
|---|---|
| Couple names, city, hashtag, **default** event times/venues | `lib/wedding.ts` |
| **Real dates, times, venues, addresses, dress code, totals** | Admin → **Événements** (no code change) |
| **Photos, gallery, story, bios, quote, invitation caption, hashtag** | Admin → **Site** (no code change) |
| **Drink list** | Admin → **Boissons** |
| Other public texts (FR + EN) | `messages/fr.json`, `messages/en.json` |
| Defaults used before anything is edited in the admin | `lib/wedding.ts`, `messages/*.json`, `lib/config.ts` (`DRINKS`) |
| Colors, fonts | `app/globals.css`, `app/[locale]/layout.tsx` |

Everything marked "sample" (names of venues, bios, story, times) is imaginary and must be replaced.

---

## 10. Deployment checklist (Vercel or similar)

### Branches
| Branch | Role | Vercel | Database |
|---|---|---|---|
| `dev` | everyday work: commit and push here | **Preview** deployments (private by default, behind your Vercel login) | development |
| `master` | production: only receives merges from `dev` | **Production** (the real domain) | production |

Release: test on the `dev` preview, then
```bash
git switch master && git pull && git merge dev && git push   # deploys production
npm run db:push:prod                                          # if db/schema.ts changed (before or right after the push)
git switch dev
```
Vercel → Settings → Git: Production Branch = `master`. Settings → Environment Variables: production values scoped to **Production**,
development values to **Preview** (and `NEXT_PUBLIC_APP_URL` = the preview address). Optional: Settings → Domains → add a fixed address
(e.g. `wedding-azaria-paola-dev.vercel.app`) and assign it to the `dev` branch.


1. Add the same environment variables in the host's settings, **scoped to Production** with the production database's `DATABASE_URL` (Transaction pooler string);
   give **Preview** the development database. `DIRECT_URL` is only needed on your computer.
2. Set **`NEXT_PUBLIC_APP_URL` to the real domain before building**; rebuild if it changes.
3. Use a long unique `ADMIN_PASSWORD` (and `SCANNER_PASSWORD` for the door). Never commit `.env.local` (`.gitignore` must contain `.env*`).
4. `npm run db:push:prod`, then `supabase-rls.sql` in the production project.
5. **Supabase free projects pause after about a week of inactivity** → upgrade or keep it active before sending invitations.
6. Export the guest CSV regularly (no automatic point-in-time restore on the free plan).
7. Rehearse a week before: create a guest → open the invitation on a phone → confirm → scan the QR (online **and** in airplane mode).

---

## 11. Troubleshooting (problems already met on this project)

| Symptom | Cause / fix |
|---|---|
| `Failed query: select … from "guests"` | Wrong connection string (the `https://…supabase.co` URL was used) or tables missing. Use the pooler `postgresql://…` strings, then `npm run db:push`. |
| `drizzle-kit push` doesn't create tables | Use the **Session pooler** string (5432) for `DIRECT_URL`; the transaction pooler can't run migrations; the direct connection is IPv6-only. |
| `AUTH_SECRET must be set` | `.env.local` missing or dev server not restarted. |
| `/fr/invitation/<token>` → 404 | Wrong folder (`app/[locale]/(site)/invitation/[token]/page.tsx`), old copy still present, stale `.next` (delete it), or the token isn't in the database (compare with `select token from guests`). |
| `No intl context found` in the admin | An admin file still imports `next-intl` / `@/i18n/navigation`. The admin must not use next-intl. |
| French shows English / switch doesn't work | The locale must be read from the proxy header: keep `i18n/request.ts` as is, keep `generateStaticParams` in `app/[locale]/layout.tsx`, `defaultLocale: "fr"` in `i18n/routing.ts`. Debug: temporarily show `getLocale()` vs the URL locale. |
| `A required root parameter (locale) was not provided in generateStaticParams` | `generateStaticParams` was removed from `app/[locale]/layout.tsx`. Put it back. |
| Build: `Next.js encountered uncached or runtime data during prerendering` | **Cache Components is enabled.** Set `cacheComponents: false` in `next.config.ts`. |
| `partialPrefetching requires cacheComponents` | Remove `partialPrefetching` from `next.config.ts`. |
| Fonts differ between local and production | Google fonts failed to download in dev (fallback font), still loading on slow networks, or duplicate `--font-*` variables from shadcn's `globals.css`. Test with `npm run build && npm start`. |
| Camera doesn't start | Needs HTTPS (or localhost); allow the camera in the browser. |
| Offline mode / install not available | Production build only; open the scanner once online and reload once. |
| Dialog shows the old "thank you" after reopening | Fixed in `components/invitation/RsvpDialog.tsx` (resets on every open). |

---

## 12. Conventions & decisions

- **No `setRequestLocale`** anywhere. The language comes from the URL via the proxy header (see `i18n/request.ts`).
- The **admin is French only** and lives outside `[locale]` with its own root layout; the public site and invitations are bilingual.
- All dates are stored as real instants and displayed in **Kinshasa time (UTC+1, no DST)** through `lib/event-time.ts`.
- The invitation token (12 random characters) is the only credential of the public RSVP: anyone with the link can answer for that guest.
- Declined guests never count toward table or ceremony totals.
- One drink per person: the guest's (`drink`) and, for a couple, the spouse's (`companionDrink`). In a couple, the guest invited "with his wife" is the husband.
- `guests.invitedBy` stores `azarias` (historical value); only the label shows "Azaria".

---

## 13. Known limitations

- The admin login has only a short delay after a wrong password (no real rate limiting yet).
- The public site is not gated: anyone who knows the address can open it (only invitations are private links).
- Guests are not notified when a ceremony's date/place changes (the invitation just shows the new values).
- The list of four ceremonies is fixed; you can edit them but not add or remove one.
- Offline mode covers the **door scanner only** (not the admin or the invitations). Two devices that scan the same guest during an outage can't both count: the second is reported as a conflict.
- Admin and invitations need the database to be reachable; the public site falls back to default dates if it is not.

---

## 14. Ideas for later

Printable guest / table lists and table cards · "dates changed" notice on invitations · real login rate limiting or Supabase Auth ·
Cache Components for a faster public home page · gating the public site behind an invitation link ·
making the app generic (several couples).