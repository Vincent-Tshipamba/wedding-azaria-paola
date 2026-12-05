# Wedding app — Azaria Mbiye & Paola Odimba  (Kinshasa, DR Congo)

## Name correction (important)
- The groom is **Azaria Mbiye**. Earlier notes and code may say "Azarias" or "Lubobo": both are wrong.
- Fix every user-visible occurrence (lib/wedding.ts, messages/fr.json, messages/en.json, admin labels, CSV headers, metadata).
- `guests.invitedBy` currently stores the value `azarias`. Keep the stored value unless asked otherwise; only change displayed labels.
  (Renaming the value would need an SQL update of existing rows.)
- Order: always the groom first, then the bride ("Azaria & Paola", "A&P", husband and wife), in every text, label, monogram and file.

## Working rules
- Always state file paths relative to the project root.
- Do NOT use `setRequestLocale`. The locale comes from the `x-next-intl-locale` header (see `i18n/request.ts`).
- `generateStaticParams` must stay in `app/[locale]/layout.tsx`.
- Admin (`/admin`) and the door scanner (`/admin/scan`) are FRENCH ONLY and live outside next-intl.
  Only the public site and invitations are bilingual (fr default / en).
- Dark theme only (night #0a0809, crimson #b3121f, gold #d4af37). No light theme.
- `next.config.ts`: `cacheComponents: false`, and no `partialPrefetching`.
- List installs, migrations and SQL separately (e.g. `npm run db:push` then `npm run db:push:prod`, re-run `supabase-rls.sql`
  for new tables in both projects). SQL fixes on data: say whether they are for development, production or both.
- Two databases: development in `.env.local`, production in `.env.prod` (git-ignored, read only by the `:prod` scripts) and on Vercel.
  Never point development tools at production; `db/env-guard.mjs` enforces it.
- After changes, run `npm run lint` and `npm run build` and report results.
- Privacy: visitors who aren't invited must never see the couple's names, photos, story, dates or places (see `docs/security.md`).
  Photos go in `photos/` (never `public/`); client components never import `lib/wedding.ts`; only needed message namespaces go to the client.
- Developer docs live in `docs/` (architecture, data model, code map, how-to, decisions, testing). Read the relevant page before a change,
  and update it in the same commit when the change makes it wrong (new table/column, file, rule, flow or decision).
- Bios, story, venues (except the Kingdom Hall) and times are SAMPLE content until replaced.

## Branches
- `dev` = development (Vercel Preview, development database). Work and commit on `dev`.
- `master` = production (Vercel Production, production database). Only merges from `dev`; never commit on it directly.
- A release that changes `db/schema.ts` also needs `npm run db:push:prod`: say so.

## Stack
Next.js 16 (App Router, Turbopack), React, TypeScript, Tailwind 4, shadcn/ui, Reactbits, motion, next-intl,
Supabase Postgres via Drizzle + postgres-js, jose (JWT cookie auth), qrcode, jsqr, canvas-confetti.

## Context
- The couple are Jehovah's Witnesses: the `talk` event is a wedding talk at the bride's Kingdom Hall.
- Ceremonies (fixed ids): customary (24 Jan 2027), civil, talk (16:00), party (31 Jan 2027). Editable in Admin → Événements.
- Time zone: Africa/Kinshasa (UTC+1, no DST).
- Main site is private: guests are recognised by the `guest_token` cookie set by `/api/visit/<token>`;
  they only see their own ceremonies.
- Editable public content lives in `site_content` (lib/site.ts = defaults + saved values; lib/site-shared.ts = client-safe types/helpers).
  Open pages poll `/api/site-version` every 20 s and `router.refresh()` when it changes (components/LiveContent.tsx).
  Uploaded images: `media` table, served by `/api/media/<id>`. Drinks list is part of it (guests store the drink key).
- Drinks: one per person — `drink` (guest) and `companionDrink` (spouse). Required to confirm the RSVP.
- Zones & waiters: tables → zones; a zone has one or more waiters, a waiter serves one zone (`waiters.zoneId`). Waiters sign in with their personal link (`/admin/service/acces/<token>`, role `waiter`
  in the session JWT) and use `/admin/service`. Door entries push a notification to the zone's waiters (lib/push.ts, VAPID env vars).

## Open items
1. Personalization of the main page — DONE (Hero greeting by name + couple wording, RSVP status, link to own invitation).
   Possible follow-ups: per-guest table / dress code on the main page.
2. Replace sample content (bios, story, venues, couple photo, gallery).
3. Confirm English name of the party ("Evening Dance Party").
4. Wording of the talk description ("la Salle du Royaume de Paola").
5. Pre-wedding tests: full cycle on the HTTPS domain, offline scanning, PWA install on real phones, Supabase pausing,
   waiter push notifications on Android and on an iPhone with the app on the home screen.
6. Confirm the gallery mobile-scroll fix (`dome-scroll-safe`).
