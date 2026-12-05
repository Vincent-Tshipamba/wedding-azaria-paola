# Security and privacy

What the app protects, how, and what to check before adding anything. Last full review: December 2026.

## What must stay private

| Data | Who may see it |
|---|---|
| The couple's names, photos, story, bios, dates and places | invited guests (their own ceremonies only) and the admin |
| A guest's name, phone, e-mail, answer, drinks, table | the admin; the guest (their own invitation); door staff (name, table, notes); the waiters of their zone (name, drinks, notes) |
| Invitation tokens (link + QR code) | the guest, the admin, the door phones (offline list) |
| Waiter links | that waiter and the admin |
| Passwords, `AUTH_SECRET`, database URLs, VAPID private key | the server only (environment variables) |

## Who can see what

| Visitor | Sees |
|---|---|
| Anyone (no invitation, no session) | `/fr`, `/en`: a "by invitation only" page with no names, photos or dates, and the developer's contact. Staff pages: login form or "paste your link", with "A&P" only. Link previews: neutral title and the A&P monogram |
| Holder of an invitation link | that invitation (names, invitation photo, their ceremonies), its preview with the invitation photo |
| Recognised guest (`guest_token` cookie) | the whole site with their own ceremonies, and the photos |
| Door staff (`scanner` role) | the scanner: every guest's name, table, zone, notes, status, token. No phone or e-mail |
| Waiter (`waiter` role) | their zone's tables and guests: names, drinks, notes, arrivals |
| Admin | everything |

## Protections in place

### Public site and photos
- **Gate:** `app/[locale]/page.tsx` renders `PrivateWelcome` unless `currentGuest()` or `isAdmin()`. Nothing else is rendered for unknown visitors.
- **Photos are not public files.** Default photos live in `photos/` (not `public/`) and are served by `/api/photo/<path>`. Uploaded photos come
  from `/api/media/<id>`. Both go through `photoResponse()` in `lib/photos.ts`:
  - **Who:** the admin, a recognised guest, or `?t=<valid invitation token>`. The invitation page adds the token, because it's opened before the
    guest has the cookie.
  - **No hint:** a refused photo gets the same 404 as a missing one.
  - **Paths:** only `.jpg`, `.jpeg`, `.png` and `.webp` files under `photos/`, with no `../` escape.
  - **Cache:** `Cache-Control: private`, so the CDN never keeps a copy it could hand to someone else.
- **No shared image optimizer.** `/_next/image` would fetch and cache photos without cookies, so it's replaced by a custom loader
  (`lib/image-loader.ts`) that asks our routes for the size it needs (`?w=`).
- **Texts sent to the browser:** the layout gives the client only the `nav` namespace (`pickMessages`). The invitation page adds its own
  namespaces for its holder. Server components render the rest as HTML for allowed visitors only.
- **No couple data in JavaScript bundles:**
  - `lib/wedding.ts`, `lib/site.ts`, `lib/events.ts`, `lib/auth.ts`, `lib/photos.ts`, `db/index.ts`… start with `import "server-only"`. The build
    fails if a client component imports them.
  - Client code gets ceremony ids from `lib/ceremonies.ts`, and the couple's first names as props.
- **Link previews:**
  - Site and staff apps: neutral title and the monogram.
  - Invitation: `/api/og?t=<token>`, photo only for a valid token.
- **Search engines:** `robots.txt` disallows everything; every response has `X-Robots-Tag: noindex, nofollow`; pages have `robots: noindex`.

### Sign-in and authorisation
- Staff session: `admin_session`, a JWT signed with `AUTH_SECRET` (HS256), `httpOnly`, `secure` in production, `sameSite: lax`.
  Admin and door: 7 days. Waiters: 60 days, revoked by "Nouveau lien" (the link token is checked on every request).
- **Every page, server action and route checks its own access** (`requireAdmin`, `requireStaff`, `resolveWaiter`, `isAdmin`, or the invitation
  token). The proxy does not protect `/admin`.
- **Password guessing:** after 10 wrong passwords from one address in 15 minutes, that address waits (`lib/login-limit.ts`, table
  `login_failures`). Each failure also waits 0.7 s. Passwords are compared in constant time.
- Tokens: invitations 9 random bytes (72 bits), waiter links 12 bytes, uploaded image ids 12 bytes: not guessable.
- Server actions are protected by Next against cross-site calls (Origin check). Login redirects only go to `/admin…` paths.

### Input and data
- Every server action rebuilds its input with types and length limits (`clean()`, `saveGuest`, `syncOps`…). Drizzle parameterises every query;
  the one `ilike` search escapes `%`, `_` and `\`.
- **Uploads** (`/api/media`, admin only): JPEG, PNG or WebP up to 8 MB, then **decoded and re-encoded** with sharp (max 2400 px). This proves the
  file is an image and removes its metadata (GPS position, phone model). Served with `nosniff` and their real type.
- Door operations are idempotent and capped by seats inside a transaction (see [architecture](architecture.md#door-offline)).

### Database
- RLS on, with no policies, on every table (`supabase-rls.sql`). Supabase's public REST API returns nothing; the app connects as the owner.
- Two databases. `db/env-guard.mjs` refuses development tools on production. `.env*` files are git-ignored. Logs mask passwords (`masked()`).

### HTTP headers (`next.config.ts`)

| Header | Value | Why |
|---|---|---|
| `X-Frame-Options` + CSP `frame-ancestors 'none'` | no framing | clickjacking on the admin and the invitations |
| CSP `base-uri 'self'; object-src 'none'; form-action 'self'` | | injection hardening that needs no nonces |
| `Referrer-Policy` | `same-origin` | invitation and waiter URLs contain their token: never sent to other sites |
| `Permissions-Policy` | camera for this site only; no microphone, location, payment, USB | the scanner needs the camera |
| `Strict-Transport-Security` | 2 years | HTTPS only |
| `X-Content-Type-Options` | `nosniff` | |
| `X-Powered-By` | removed | |

## Accepted risks

| Risk | Why it's accepted | Mitigation |
|---|---|---|
| Whoever has an invitation link can answer for that guest and see the photos | the link *is* the invitation; guests have no account | 72-bit tokens; the admin sees and can correct every answer |
| A lost door phone holds the guest list with tokens and notes (`localStorage`) | the door must work offline | no phone or e-mail in that list; sign the scanner out after the wedding; don't put sensitive notes on guests |
| No full Content-Security-Policy | Next's inline scripts need nonces, which force dynamic rendering of every page | no user HTML is ever rendered; React escapes all text |
| Guest and waiter cookies set by a GET link (`/api/visit`, `/admin/service/acces`) | that's how links work | someone could only sign *you* in as *their* guest or waiter; no data gained |
| Development tooling advisories (`npm audit`: esbuild inside drizzle-kit) | dev-only, never deployed | keep drizzle-kit updated when a stable release fixes it |

## Checklist for any change

- [ ] New page, action or route: does it start with the right guard? Would it work for a visitor with no cookie, and should it?
- [ ] Shows the couple's details or photos? Only behind the gate. Photos only through `/api/photo` or `/api/media`, **never** in `public/`.
- [ ] New client component: does it import something with the couple's data? Pass props instead; keep `server-only` on data modules.
- [ ] New messages namespace used by a client component: add it to the `pickMessages` list of the page that needs it, not to the layout.
- [ ] New input: types, length limits, allowed values, rebuilt on the server.
- [ ] New table: add it to `supabase-rls.sql` and run it in both projects.
- [ ] New secret: environment variable, never `NEXT_PUBLIC_`, never committed, different in development and production.
- [ ] Logs and error messages: no tokens, passwords, connection strings or guest data.
- [ ] `npm audit` after dependency changes; read anything that isn't dev-only.

## Before the wedding

- [ ] Long, unique `ADMIN_PASSWORD` and `SCANNER_PASSWORD`; `AUTH_SECRET` of 32+ random characters, different from development and from the passwords.
- [ ] Change the database password if it ever appeared in a log or a chat, and update Vercel and `.env.prod`.
- [ ] `supabase-rls.sql` run in **production** and the check query shows `true` for every table.
- [ ] Open `/fr` in a private window on the production domain: only the "by invitation only" page. Open a photo address without a cookie: 404.
- [ ] Share the site link in WhatsApp: neutral preview. Share an invitation link: the guest's name and the invitation photo.

## After the wedding

- Rotate `ADMIN_PASSWORD`, `SCANNER_PASSWORD` and `AUTH_SECRET` (signs everyone out), and regenerate or delete the waiters' links.
- Clear the scanner phones (sign out, clear site data).
- Decide how long to keep guest phone numbers and e-mails; export what you want to keep, then delete the rest.
