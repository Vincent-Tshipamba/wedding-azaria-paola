# Developer documentation

These pages explain how the app is built and how to change it safely. 

The main [README](../README.md) covers installation, environment variables, databases, deployment, features and troubleshooting.
Read it first. The pages below assume the project already runs on your machine.

| Page | Read it when you want to… |
|---|---|
| [Architecture](architecture.md) | understand how the pieces fit: the five parts of the app, the layers, sign-in, languages, caching, the main flows |
| [Data model](data-model.md) | know what each table holds, how the tables relate, and the rules the data must always respect |
| [Code map](code-map.md) | find which file does what, and which files depend on which |
| [How-to recipes](how-to.md) | make a common change: a new guest field, a new text, a new admin tab, a rule at the door… |
| [Design decisions](decisions.md) | know *why* something is done a certain way before changing it |
| [Security and privacy](security.md) | know who can see what, how it's enforced, and what to check before adding a page, a photo or an input |
| [Testing](testing.md) | check a change by hand before a release (there are no automated tests) |

## Five-minute tour

1. **One Next.js app, five parts.** The public site and the invitations are bilingual (`app/[locale]/`). The admin, the door scanner and the
   waiter screen are French only (`app/admin/`). See [Architecture](architecture.md#1-the-five-parts).
2. **Three layers.** Pages in `app/` read data and render components from `components/`. Changes go through **server actions** in
   `lib/*-actions.ts`, which check the role, validate the input and write with Drizzle (`db/`).
3. **Defaults + database.** Ceremonies and site content have defaults in code (`lib/wedding.ts`, `lib/config.ts`, `messages/*.json`).
   What the admin saves in the database overrides them (`lib/events.ts`, `lib/site.ts`).
4. **No user accounts.** Guests are recognised by their invitation token. Staff sign in with a password (admin, door) or a personal link
   (waiters), stored in a signed cookie (`lib/auth.ts`).
5. **The door works offline.** The scanner keeps the guest list on the phone and queues entries. Each entry has an id, so replaying it never
   counts twice (`lib/scan-actions.ts`, `lib/door-offline.ts`, `lib/door-shared.ts`).

## Rules that are easy to break

The full list, with the reasons, is in [Design decisions](decisions.md). The ones that break the build or the site:

- Don't call `setRequestLocale`, and keep `generateStaticParams` in `app/[locale]/layout.tsx`.
- Never import `next-intl` or `@/i18n/*` from anything under `app/admin/` or `components/admin/`.
- Keep `cacheComponents: false` in `next.config.ts`, and don't turn on `partialPrefetching`.
- Every change to the rules at the door goes in **both** `lib/scan-actions.ts` (server) and `lib/door-offline.ts` (phone, offline).
- Every change to `db/schema.ts` needs `npm run db:push` now and `npm run db:push:prod` at the next release.
  A new table also needs a line in `supabase-rls.sql`, run in both Supabase projects.
- The couple's details and photos are for invited guests only: photos go in `photos/` (never `public/`), and client components never
  import `lib/wedding.ts`. See [Security and privacy](security.md).
- Always the groom first, then the bride: "Azaria & Paola", "A&P".
