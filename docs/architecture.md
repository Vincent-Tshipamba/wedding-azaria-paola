# Architecture

## 1. The five parts

One Next.js 16 app (App Router) serves five parts. They share the database and the server code, but not their layout, language or sign-in.

| Part | URL | Folder | Who | Sign-in | Language |
|---|---|---|---|---|---|
| Public site | `/fr`, `/en` | `app/[locale]/page.tsx` | guests | `guest_token` cookie (optional) | FR / EN (next-intl) |
| Invitation | `/fr/invitation/<token>` | `app/[locale]/invitation/[token]/` | one guest | the token in the URL | FR / EN (next-intl) |
| Admin | `/admin` | `app/admin/page.tsx` | organisers | password → role `admin` | French, no next-intl |
| Door scanner | `/admin/scan` | `app/admin/scan/` | door staff | password → role `scanner` (or `admin`) | French |
| Waiter screen | `/admin/service` | `app/admin/service/` | waiters | personal link → role `waiter` | French |

There are **two root layouts**: `app/[locale]/layout.tsx` (fonts, next-intl provider, live updates, link previews) and `app/admin/layout.tsx`
(fonts, service worker, admin manifest). There is no `app/layout.tsx`. That is how the admin stays completely outside next-intl.

```mermaid
flowchart LR
    subgraph Browser
        G[Guest phone]
        A[Admin]
        D[Door phone<br/>offline-capable]
        W[Waiter phone<br/>push notifications]
    end
    subgraph Vercel["Vercel (Next.js)"]
        P[proxy.ts<br/>language prefix]
        PUB["app/[locale]<br/>site + invitation"]
        ADM["app/admin<br/>admin, scan, service"]
        API["app/api<br/>visit, media, og, site-version"]
        LIB["lib/*-actions.ts<br/>server actions"]
    end
    DB[(Supabase Postgres<br/>via Drizzle)]
    PUSH[Push services<br/>Google, Apple, Mozilla]

    G --> P --> PUB
    G --> API
    A --> ADM
    D --> ADM
    W --> ADM
    PUB --> LIB
    ADM --> LIB
    API --> DB
    LIB --> DB
    LIB -- web-push --> PUSH --> W
```

## 2. Layers

```
app/          routes: pages read data on the server and pass it to components
components/   UI: server components (public site) and client components ("use client": admin panels, scanner, invitation…)
lib/          logic: *-actions.ts are server actions; the other files are helpers (some server-only, some shared)
db/           schema.ts (tables), index.ts (connection), env-guard.mjs (keeps development off production)
messages/     FR / EN texts for the public site and the invitation
i18n/         next-intl configuration
```

**Reading data.** Server components and pages query the database directly (`db.select()…`) or through a helper (`getEvents`, `getSiteContent`,
`currentGuest`). The result goes to client components as props.

**Changing data.** Client components call **server actions** (functions in a `"use server"` file, imported like normal functions). Every
action follows the same pattern:

1. Check the role: `requireAdmin()`, `requireStaff()` or `resolveWaiter()`. The RSVP uses the invitation token instead.
2. Rebuild and validate the input. The browser can send anything, so the TypeScript types are not enough.
3. Write with Drizzle. Use a transaction when two writes must succeed or fail together (door entries).
4. Call `revalidatePath(...)` so the pages show the new data.
5. Return `{ ok: true }` or `{ ok: false, error: "French message for the admin" }` (the `Result` type in `lib/admin-actions.ts`).

**Route handlers** (`app/**/route.ts`) are used only where a server action can't be: redirects that set cookies (`/api/visit`, waiter links),
file upload and download (`/api/media`, `/api/photo`), generated images (`/api/og`, icons), manifests, and the cached version check.

**Shared vs server-only modules.** Some `lib/` files are imported by client components too, so they must not import `@/db` or anything from
Node.js. Server-only files start with `import "server-only"`: the build fails if a client component imports one. That also keeps the couple's
data (`lib/wedding.ts`) out of the JavaScript files sent to browsers.

| Safe in the browser | Server only (`import "server-only"`) |
|---|---|
| `site-shared.ts`, `door-shared.ts`, `ceremonies.ts`, `event-time.ts`, `config.ts`, `admin-ui.ts`, `utils.ts`, `door-offline.ts`, `image-upload.ts`, `image-loader.ts`, `messages.ts` | `wedding.ts`, `site.ts`, `events.ts`, `auth.ts`, `guest-session.ts`, `waiter-session.ts`, `photos.ts`, `login-limit.ts`, `push.ts`, `og.ts`, `db/index.ts` |

Client components may still import **types** from server files (`import type …`) and call **server actions**.

## 3. Sign-in and roles

There are no user accounts. Three mechanisms:

| Who | How | Cookie | Lifetime | Code |
|---|---|---|---|---|
| Admin | `ADMIN_PASSWORD` on `/admin/login` | `admin_session` (signed JWT, `role: "admin"`) | 7 days | `lib/auth.ts` |
| Door staff | `SCANNER_PASSWORD` on `/admin/login` | `admin_session` (`role: "scanner"`) | 7 days | `lib/auth.ts` |
| Waiter | personal link `/admin/service/acces/<token>` | `admin_session` (`role: "waiter"`, waiter id and link token) | 60 days | `app/admin/service/acces/[token]/route.ts` |
| Guest | invitation link; "Meet the couple" goes through `/api/visit/<token>` | `guest_token` (the invitation token) | 90 days | `lib/guest-session.ts` |

- The JWT is signed with `AUTH_SECRET` (HS256, `jose`). Changing the secret signs everyone out.
- A waiter's session holds the token of their link. `resolveWaiter()` compares it with the database at every request, so "Nouveau lien"
  or deleting the waiter signs that phone out at once.
- **Guards:** `requireAdmin()` (admin only), `requireStaff()` (admin or door), `resolveWaiter()` (the signed-in waiter, or the waiter the
  admin previews with `?w=<id>`). Use them at the top of **every** page and action. The proxy does **not** protect `/admin`.
- The invitation token (12 random characters) is the only credential for the RSVP. Anyone with the link can answer for that guest.

**What an unknown visitor gets.** Nothing of the couple: `/fr` renders `PrivateWelcome` (no names, photos or dates) unless the visitor is a
recognised guest or the admin. The couple's photos are served by `/api/photo` and `/api/media` only after the same check, or with a valid
invitation token in `?t=` (the invitation page). Details: [Security and privacy](security.md).

## 4. Languages

- `proxy.ts` runs next-intl's middleware on everything **except** `/api`, `/admin`, `/_next`, `/_vercel` and files. It adds the `/fr` or
  `/en` prefix and passes the language to the page in a header.
- `i18n/request.ts` reads that language and loads `messages/<locale>.json`. Its time zone is Kinshasa, so the server and the browser
  format dates the same way.
- `i18n/navigation.ts` gives language-aware `Link`, `useRouter`, `usePathname`. Use them in the public site only.
- Texts edited in the admin are stored as `{ fr, en }` (the `Localized` type). `pick(value, locale)` shows one language and falls back to the
  other when it's empty.
- The admin, scanner and waiter screen have their French texts written in the components. Shared French labels are in `lib/config.ts`
  (`STATUS_LABELS`, `EVENT_LABELS`, `INVITER_LABELS`) and `lib/site-shared.ts` (`ROLE_LABELS_FR`).

## 5. Content: defaults + database

Most of what the public site shows can be edited in the admin. The code holds the **defaults**; the database holds the **changes**.

```mermaid
flowchart LR
    W[lib/wedding.ts<br/>lib/config.ts<br/>messages/*.json] -->|defaults| M{merge}
    DB1[(site_content)] -->|saved sections| M
    M --> S["getSiteContent()<br/>lib/site.ts"]
    W -->|ceremony ids, default dates| E
    DB2[(event_settings)] --> E["getEvents(locale)<br/>lib/events.ts"]
    S --> Pages[site, invitation, admin, waiters, og image]
    E --> Pages
```

- **Ceremonies** (`getEvents`): the four ids in `lib/wedding.ts` are fixed. For each, a non-empty field in `event_settings` wins over the
  default. `getVisibleEvents` then keeps only the guest's own ceremonies (all for the admin, none for an unknown visitor, who only gets the
  "by invitation only" page anyway).
- **Site content** (`getSiteContent`): one row per section in `site_content` (`hashtag`, `photos`, `gallery`, `story`, `texts`, `drinks`).
  A saved section **replaces** the default section as a whole. "Rétablir" in the admin deletes the row.
- If the database can't be reached, both functions return the defaults, so the public site still shows something.
- Both are wrapped in React `cache()`: one query per request, however many components call them.

## 6. Caching and freshness

- `cacheComponents: false`: pages are rendered on every request (they depend on cookies). Nothing is cached between requests, except where
  the table below says so.
- After a change, actions call `revalidatePath("/admin")` and, for public content, `revalidatePath("/", "layout")`.
- **Pages already open** don't know about the change. Each one has its own way to catch up:

| Screen | How it stays current | Interval | Code |
|---|---|---|---|
| Public site, invitation | polls `/api/site-version`, then `router.refresh()` | 20 s, visible tab only | `components/LiveContent.tsx` |
| Waiter screen | calls `getWaiterBoard()` again | 5 s | `components/admin/WaiterApp.tsx` |
| Door scanner | sends its queue / reloads the guest list | 15 s / 60 s | `components/admin/ScannerApp.tsx` |
| Admin | after each of its own actions (`revalidatePath`) | — | |

| Response | Cache | Why |
|---|---|---|
| `/api/site-version` | CDN 15 s (`CDN-Cache-Control`), browser none | the cost doesn't grow with the number of open pages |
| `/api/photo/<path>` | browser only (`private`), 1 day | private: a shared CDN copy could reach anyone |
| `/api/media/<id>` | browser only (`private`), forever (`immutable`) | private; ids are random and never reused: a new photo gets a new id |
| `/api/og?t=…&v=…` | 1 day (browser), 1 year (CDN) | the URL holds the invitation token, the secret anyway; `v` changes with the photo |
| `/_next/static/*` | service worker, cache first | file names are hashed |
| `/admin/scan` page | service worker, network first, cached copy offline | the door works without internet |

## 7. Main flows

### Invitation → RSVP → door → waiter

```mermaid
sequenceDiagram
    actor Admin
    actor Guest
    actor Door as Door staff
    actor Waiter
    participant App as Next.js
    participant DB as Postgres

    Admin->>App: saveGuest() (Invités tab)
    App->>DB: insert guest + random token
    Admin-->>Guest: link /fr/invitation/<token> (WhatsApp, QrDialog)
    Guest->>App: opens the invitation
    App->>DB: guest by token, their ceremonies
    Guest->>App: submitRsvp(token, yes, drinks)
    App->>DB: status = confirmed, drink, companionDrink
    Note over Guest: QR code of the same link appears
    Door->>App: scanToken(token, opId)
    App->>DB: transaction: insert checkins(opId), update guests.arrived
    App-->>Door: ok / choose (couple) / already / declined
    App-)Waiter: after(): notifyArrival() → web-push to the zone's waiters
    Waiter->>App: getWaiterBoard() every 5 s
```

### Door, offline

```mermaid
sequenceDiagram
    participant UI as ScannerApp
    participant L as localStorage
    participant S as scan-actions (server)
    UI->>S: getRoster() (online, every 60 s)
    S-->>UI: whole guest list
    UI->>L: door:roster:v1
    Note over UI: network lost or server too slow (5 s)
    UI->>UI: decideLocal / confirmLocal (door-offline.ts), same rules
    UI->>L: door:queue:v1 += { id, token, delta, at, who }
    Note over UI: network back (every 15 s or "online" event)
    UI->>S: syncOps(queue)
    S->>S: record() each op: same id twice = ignored, never above seats
    S-->>UI: done ids, conflicts (names), totals
    UI->>L: remove the done ops
```

Rules that keep it correct:

- Every action gets an id on the phone (`uid()`). It becomes the primary key of `checkins`. A retried or replayed action hits
  `onConflictDoNothing` and is counted once.
- `record()` updates `guests.arrived` only if a seat is free (`arrived < seats`, and for a couple, that spouse isn't already in).
  Otherwise it deletes its `checkins` row and reports `full`. Two phones scanning the same guest can't let in more people than invited.
- Online calls have a 5 s timeout (`withFallback`). After that the phone decides alone and queues the action.

### Live updates of the public site

`siteVersion()` is an md5 of every `site_content` key and its `updated_at`, plus every `event_settings` row. The layout puts the current value in
`LiveContent`. The browser polls `/api/site-version`, and when the value differs it calls `router.refresh()`: the server components render again in
place, keeping the scroll position and open dialogs.

### Waiter push notifications

1. On the waiter screen, "Activer les alertes" asks the browser for permission, subscribes with the VAPID public key (`pushKey` prop, read
   on the server at run time) and saves the subscription (`savePushSubscription`).
2. At the door, `scan-actions.ts` calls `announce()`. That runs `notifyArrival()` in `after()`, so the door gets its answer first.
3. `notifyArrival` finds the guest's table → zone → every waiter of that zone → their subscriptions, and sends with `web-push`.
   Subscriptions answered with 404 / 410 are deleted.
4. `public/sw.js` shows the notification and, on tap, focuses or opens `/admin/service`.

On iPhone, push works only in the app added to the home screen. That app doesn't share Safari's cookies, so the waiter manifest
(`app/admin/service/manifest/route.ts`) sets the waiter's personal link as `start_url`: the installed app signs itself in when it opens.

## 8. Installable apps (PWA)

| App | Manifest | Scope | Icon |
|---|---|---|---|
| A&P Admin | `public/admin.webmanifest` | `/admin` | `/admin/pwa-icon/<size>?kind=admin` |
| A&P Entrée | `public/scan.webmanifest` | `/admin/scan` | `?kind=scan` |
| A&P Service | `/admin/service/manifest[?t=<waiter token>]` (built per waiter) | `/admin/service` | `?kind=service` |

- `components/admin/PwaRegister.tsx` registers `public/sw.js`, in **production builds only**. In `npm run dev` there's no service worker:
  no offline mode, no push.
- When you change `sw.js` in a way that affects cached files, change `CACHE` (`"pa-v2"`) so phones drop the old cache.
- Icons are drawn by `app/admin/pwa-icon/[size]/route.tsx` (no image files). The favicon and site icons in `app/` are PNG / ICO renders of the
  same drawing (`&bare=1`).

## 9. Environments

| | Development | Preview | Production |
|---|---|---|---|
| Branch | any, locally | `dev` | `master` |
| Runs | `npm run dev` | Vercel Preview | Vercel Production |
| Database | development (`.env.local`) | development (Vercel env, Preview) | production (Vercel env, Production; `.env.prod` for `db:push:prod`) |
| Service worker, offline, push | no | yes | yes |

`db/env-guard.mjs` compares the Supabase project of `.env.local` with the one of `.env.prod`. If they match, `npm run dev`, `db:push` and `db:seed`
stop with an error. Details and commands: [README §4–5](../README.md#4-databases-development-and-production).
