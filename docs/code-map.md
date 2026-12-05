# Code map

What each file does, and who uses it. Paths are from the project root.

**Kind** column:
- **S**: server only (may use the database, cookies, Node.js).
- **C**: client component (`"use client"`).
- **A**: server actions (`"use server"`), callable from client components.
- **↔**: shared, safe on both sides.

Server components (S) can render client components inside them: `Hero` and `Sections` do.

## Root

| File | Role |
|---|---|
| `proxy.ts` | next-intl middleware: adds `/fr` or `/en` to public URLs. Skips `/admin`, `/api`, `/_next`, files |
| `next.config.ts` | `cacheComponents: false`, Tailwind loader, next-intl plugin pointing to `i18n/request.ts` |
| `drizzle.config.ts` / `drizzle.prod.config.ts` | `db:push` (development, `.env.local`) / `db:push:prod` (production, `.env.prod` only) |
| `supabase-rls.sql` | turns on Row Level Security for every table (closes Supabase's public REST API) |
| `components.json` | shadcn configuration (+ the Reactbits registry) |
| `CLAUDE.md`, `AGENTS.md` | instructions for AI assistants. `AGENTS.md` is rewritten by `next dev` |
| `brand/` | app avatar PNGs (GitHub, Vercel, WhatsApp) |
| `scripts/check-db.mjs` | `npm run db:check [-- --prod]`: which database, which tables |
| `scripts/seed-dev.mjs` | `npm run db:seed`: sample data in an empty development database, prints the test links |

## `db/`

| File | Kind | Role |
|---|---|---|
| `schema.ts` | ↔ | every table and the row types (`Guest`, `TableRow`, `Zone`, `Waiter`, `EventSetting`). See [Data model](data-model.md) |
| `index.ts` | S | the `db` client (postgres-js, `prepare: false` for the Supabase transaction pooler). One client reused across hot reloads |
| `env-guard.mjs` | S | `prodEnv()`, `isProdUrl()`, `refuseProd()`, `masked()`: keeps development tools off the production database |

## `i18n/`

| File | Role |
|---|---|
| `routing.ts` | locales `en`, `fr`; default `fr`; always prefixed |
| `request.ts` | per request: the language, its messages, the Kinshasa time zone |
| `navigation.ts` | language-aware `Link`, `useRouter`, `usePathname` (public site only) |

## `lib/`

### Data and defaults

| File | Kind | Role | Used by |
|---|---|---|---|
| `wedding.ts` | ↔ | **defaults**: names, photos, gallery, story ids, the four ceremonies (ids, dates, venues); `UNKNOWN_VISITOR_SEES` | events, site, admin page, actions |
| `config.ts` | ↔ | default drinks, statuses, companions, inviters, and their French labels | admin, actions, site |
| `event-time.ts` | ↔ | dates in Kinshasa time: `dayKey`, `dotDate`, `toLocalInput` / `fromLocalInput` (admin date fields), `dateRange` | site, invitation, admin |
| `events.ts` | S | `getEvents(locale)` (defaults + `event_settings`), `getVisibleEvents` (this visitor's ceremonies), `nextEventDate` | site page, invitation |
| `site-shared.ts` | ↔ | `SiteContent` types, `SITE_KEYS`, `pick()`, drinks helpers (`drinkName`, `drinkRoles`, `drinksSummary`) | everywhere |
| `site.ts` | S | `siteDefaults()`, `getSiteContent()` (defaults + `site_content`), `siteVersion()` | pages, actions, push, og |

### Sessions

| File | Kind | Role |
|---|---|---|
| `auth.ts` | S | `admin_session` cookie (JWT): `createSession`, `getSession`, `getRole`, `isAdmin`, `requireAdmin`, `requireStaff`, `roleForPassword` |
| `guest-session.ts` | S | `currentGuest()`: the guest of the `guest_token` cookie (cached per request) |
| `waiter-session.ts` | S | `resolveWaiter(asId?)`: the signed-in waiter (link still valid), or the waiter the admin previews |

### Server actions

| File | Kind | Actions | Guard |
|---|---|---|---|
| `admin-actions.ts` | A | `login`, `logout`, `saveGuest`, `deleteGuest`, `markInvited`, `saveTable`, `deleteTable`, `saveEventSettings`; types `Result`, `GuestInput`, `EventInput` | `requireAdmin` |
| `content-actions.ts` | A | `saveSiteContent(key, value)` (with `clean()` validation), `resetSiteContent(key)`; removes unused images | `requireAdmin` |
| `zone-actions.ts` | A | `saveZone`, `deleteZone`, `saveWaiter`, `assignWaiter`, `deleteWaiter`, `regenerateWaiterLink` | `requireAdmin` |
| `rsvp-action.ts` | A | `submitRsvp(token, attending, drink, companionDrink)` | the invitation token |
| `scan-actions.ts` | A | `getTotals`, `getRoster`, `scanToken`, `confirmEntry`, `undoEntry`, `searchGuests`, `syncOps`; the `record()` transaction; types `ScanGuest`, `ScanResult`, `Op` | `requireStaff` |
| `waiter-actions.ts` | A | `getWaiterBoard(asId?)`, `savePushSubscription`, `sendTestPush`; types `Board`, `BoardGuest`, `Arrival` | `resolveWaiter` |

### Door, push, images, UI helpers

| File | Kind | Role |
|---|---|---|
| `door-shared.ts` | ↔ | couples at the door: `Who`, `isCouple`, `whoCount`, `missing`, `onlyMissing`, `whoLabel`, `whoDrinks` |
| `door-offline.ts` | C side | the phone's copy of the guest list and queue (`localStorage`), and the same door rules as the server: `decideLocal`, `confirmLocal`, `undoLocal`, `searchLocal` |
| `push.ts` | S | VAPID keys read at run time, `pushPublicKey()`, `notifyArrival()`, `testPush()` |
| `og.ts` | S | link previews: `siteUrl()`, `ogPhoto()`, `appPreview()`, `OG_LOCALE` |
| `image-upload.ts` | C side | shrinks a photo in the browser (max 2000 px, JPEG) and posts it to `/api/media` |
| `admin-ui.ts` | ↔ | shared Tailwind classes for the admin: `field`, `btnGold`, `btnGhost` |
| `utils.ts` | ↔ | `cn()` for class names (used by shadcn) |

## `app/`

| Route | File | Role |
|---|---|---|
| `/[locale]` layout | `app/[locale]/layout.tsx` | fonts, next-intl provider, `SplashCursor`, `LiveContent`, link previews, `generateStaticParams` |
| `/fr`, `/en` | `app/[locale]/page.tsx` | home: hero, couple, story, ceremonies, gallery |
| `/fr/invitation/<token>` | `app/[locale]/invitation/[token]/page.tsx` | loads the guest, their table and ceremonies, the QR code; personal link preview |
| `/admin` layout | `app/admin/layout.tsx` | French root layout, service worker, admin manifest and preview |
| `/admin` | `app/admin/page.tsx` | loads everything for `AdminApp` |
| `/admin/login` | `app/admin/login/page.tsx` | password form (`?next=` = where to go after) |
| `/admin/scan` | `app/admin/scan/page.tsx` | door scanner, its manifest and preview |
| `/admin/service` | `app/admin/service/page.tsx` | waiter screen; admin picks a waiter to preview; "paste your link" form |
| `/admin/service/acces/<token>` | `…/acces/[token]/route.ts` | signs this phone in as the waiter, then redirects |
| `/admin/service/acces?lien=` | `…/acces/route.ts` | reads a pasted link and redirects to the route above |
| `/admin/service/manifest` | `…/manifest/route.ts` | per-waiter manifest (`start_url` = their link) |
| `/admin/pwa-icon/<size>` | `…/pwa-icon/[size]/route.tsx` | draws the A&P icons (`kind`, `bare`, `maskable`) |
| `/api/visit/<token>` | `app/api/visit/[token]/route.ts` | sets the `guest_token` cookie, then opens the site |
| `/api/media` (POST), `/api/media/<id>` | `app/api/media/…` | admin image upload; image download |
| `/api/site-version` | `app/api/site-version/route.ts` | content fingerprint for live updates, cached 15 s by the CDN |
| `/api/og?img=` | `app/api/og/route.ts` | site photo cropped to 1200×630 for link previews (sharp) |
| icons | `app/favicon.ico`, `app/icon.png`, `app/apple-icon.png` | static renders of the monogram |

## `components/`

### Public site and invitation

| File | Kind | Role |
|---|---|---|
| `Navbar.tsx` | C | menu, language switch, mobile sheet |
| `Hero.tsx` | S | names, date range, countdown, greeting of the recognised guest |
| `HeroBackground.tsx` (S), `ConfettiBurst.tsx`, `Countdown.tsx` (C) | | hero pieces |
| `Sections.tsx` | S | `Marquee`, `Couple`, `Together`, `Story`, `Events`, `Gallery`, `Footer` |
| `LangSwitch.tsx` | C | FR / EN switch |
| `LiveContent.tsx` | C | polls `/api/site-version` and refreshes the page |
| `invitation/InvitationExperience.tsx` | C | envelope, leaflet, ceremonies, RSVP button, QR pass |
| `invitation/RsvpDialog.tsx` | C | yes / no and drinks, calls `submitRsvp` |
| `BlurText`, `FadeContent`, `SpotlightCard`, `StarBorder`, `SplashCursor`, `DomeGallery`, `StarField` | C | **Reactbits** components, copied in. Change them only for real bugs. `StarField` is currently switched off in the layout |

### Staff apps (French)

| File | Kind | Role |
|---|---|---|
| `admin/AdminApp.tsx` | C | header, stats, the five tabs |
| `admin/GuestsPanel.tsx`, `GuestDialog.tsx`, `QrDialog.tsx` | C | Invités: list, filters, CSV; add / edit; share the invitation |
| `admin/EventsPanel.tsx` | C | Événements |
| `admin/TablesPanel.tsx` | C | Tables & zones: waiters, zones, tables |
| `admin/DrinksPanel.tsx` | C | Boissons: counts and the list |
| `admin/SitePanel.tsx` | C | Site: photos, gallery, story, texts, hashtag |
| `admin/LoginForm.tsx` | C | password form (`login` action) |
| `admin/ScannerApp.tsx` | C | camera + jsQR, results, couples, offline queue and sync |
| `admin/WaiterApp.tsx` | C | waiter board, arrival pop-ups, notification setup |
| `admin/InstallButton.tsx`, `PwaRegister.tsx` | C | "Install the app" button; service worker registration |
| `ui/*` | C | shadcn (`button`, `dialog`, `sheet`), built on Base UI |

## `messages/`, `public/`

- `messages/fr.json`, `messages/en.json`: namespaces `meta`, `nav`, `hero`, `countdown`, `couple`, `story`, `events`, `gallery`, `footer`,
  `together`, `invitation`. **Both files must have the same keys.**
- `public/sw.js`: service worker (caching, offline scanner, push). `public/offline.html`: page shown offline.
- `public/admin.webmanifest`, `public/scan.webmanifest`: manifests of A&P Admin and A&P Entrée.
- `public/couple/`, `public/gallery/`: default photos (replaced from Admin → Site).

## Who depends on what

```mermaid
flowchart TD
    schema[db/schema.ts] --> dbi[db/index.ts]
    wedding[lib/wedding.ts] --> events[lib/events.ts]
    wedding --> site[lib/site.ts]
    config[lib/config.ts] --> site
    shared[lib/site-shared.ts] --> site
    shared --> door[lib/door-shared.ts]
    dbi --> events & site & auth[lib/auth.ts]
    auth --> actions[lib/*-actions.ts]
    site --> actions
    door --> scan[lib/scan-actions.ts] & offline[lib/door-offline.ts] & push[lib/push.ts] & waiter[lib/waiter-actions.ts]
    push --> scan
    scan -. types .-> offline
    actions --> panels[components/admin/*]
    events --> pages[app/*]
    site --> pages
```
