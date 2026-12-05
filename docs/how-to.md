# How-to recipes

Step-by-step guides for the usual changes. After any of them, run `npm run lint` and `npm run build`, then check the screens involved
([Testing](testing.md)). Work on `dev`; `master` only gets merges.

- [Change a text of the public site or the invitation](#change-a-text-of-the-public-site-or-the-invitation)
- [Change a default (dates, venues, photos, drinks)](#change-a-default-dates-venues-photos-drinks)
- [Add a column to a table](#add-a-column-to-a-table)
- [Add a field to the guest form](#add-a-field-to-the-guest-form)
- [Add an editable text to the site (Admin → Site)](#add-an-editable-text-to-the-site-admin--site)
- [Add a new section of site content](#add-a-new-section-of-site-content)
- [Write a new server action](#write-a-new-server-action)
- [Add a page to the public site](#add-a-page-to-the-public-site)
- [Add a tab to the admin](#add-a-tab-to-the-admin)
- [Change a rule at the door](#change-a-rule-at-the-door)
- [Change what waiters are told](#change-what-waiters-are-told)
- [Add or remove a ceremony](#add-or-remove-a-ceremony)
- [Add a language](#add-a-language)
- [Change the icons or the link previews](#change-the-icons-or-the-link-previews)
- [Update dependencies](#update-dependencies)
- [Release to production](#release-to-production)
- [Fix data with SQL](#fix-data-with-sql)

---

## Change a text of the public site or the invitation

1. Find the text in `messages/fr.json` and change the **same key** in `messages/en.json`.
2. Components read it with `useTranslations("<namespace>")` (client) or `getTranslations({ locale, namespace })` (server).
3. A new key must exist in **both** files: a missing key shows the key name on the page.

Texts that can be edited in Admin → Site (bios, quote, invitation caption, story) live in the database once saved. The JSON only holds their
defaults: changing it does nothing if that section was already saved.

## Change a default (dates, venues, photos, drinks)

| Default | File | Overridden by |
|---|---|---|
| ceremony dates, venues, addresses | `lib/wedding.ts` → `events`. Leave `venue` / `address` empty there to use the translated ones in `messages/*.json` → `events.<id>.venue` / `address` | Admin → Événements |
| photos, gallery | `lib/wedding.ts` (addresses `/api/photo/…`) + files in `photos/couple/`, `photos/gallery/` (**never** `public/`) | Admin → Site |
| story, bios, quote, caption | `messages/*.json` (`story.items`, `couple.bio`, `together.quote`, `invitation.photoCaption`) | Admin → Site |
| drinks list | `lib/config.ts` → `DRINKS`, `DRINK_LABELS` | Admin → Boissons |
| what a visitor who isn't invited sees | `components/PrivateWelcome.tsx`, messages namespace `private` | — |
| the developer's contact (footer) | `lib/config.ts` → `DEVELOPER_CONTACT`, messages namespace `credit` | — |

## Add a column to a table

Example: `guests.dietNote` (text, optional).

1. `db/schema.ts`: `dietNote: text("diet_note"),`. The `Guest` type picks it up by itself.
2. Optional column, or one with a `.default()`: nothing else is needed. A **required** column without a default on a table that has rows:
   add it as optional first, fill it with SQL, then make it required.
3. `npm run db:push` and check what it says it will do.
4. Use it (next recipe), test, commit.
5. At release: `npm run db:push:prod` **after** the merge into `master`, together with any SQL from step 2, run in production too.

Renaming a column: `db:push` sees a drop plus an add and **loses the data**. Do it in SQL instead
(`alter table guests rename column a to b;`) in both databases, then change the schema.

## Add a field to the guest form

Following the `dietNote` example:

1. `lib/admin-actions.ts`:
   - add `dietNote: string` to `GuestInput`;
   - in `saveGuest`, add `dietNote: input.dietNote.trim().slice(0, 300) || null` to `values`. Validate and limit every new input there.
2. `components/admin/GuestDialog.tsx`: add it to the initial state (`guest?.dietNote ?? ""`) and add a `<Field>`, copying "Notes".
3. Show it where it's useful:
   - CSV export: `components/admin/GuestsPanel.tsx` → the header row and each row in `exportCsv`.
   - Waiters: `BoardGuest` and `view()` in `lib/waiter-actions.ts`, then `GuestRow` in `components/admin/WaiterApp.tsx`.
   - Door: `ScanGuest` and `view()` in `lib/scan-actions.ts` (optional field: phones keep an older copy of the list).

## Add an editable text to the site (Admin → Site)

Example: a "welcome" text, FR / EN.

1. `lib/site-shared.ts`: add `welcome: Localized` to `SiteTexts`.
2. `lib/site.ts` → `siteDefaults()`: `welcome: both(fr.hero.welcome, en.hero.welcome)`, and add `hero.welcome` to both message files.
3. `lib/content-actions.ts` → `clean()`, case `"texts"`: `welcome: loc(o.welcome, 500)`. **Anything missing here is dropped on save.**
4. `components/admin/SitePanel.tsx`: `<Bilingual label="Mot d'accueil" … value={texts.welcome} onChange={set("welcome")} />`.
5. Display it: in `app/[locale]/page.tsx`, `pick(site.texts.welcome, locale)` passed to the component.

Rows saved before this change don't have `welcome`. `pick()` returns `""` for `undefined`, so plan for an empty value, or fall back to the
default: `pick(site.texts.welcome ?? siteDefaults().texts.welcome, locale)`.

Live updates need nothing more: saving updates `site_content.updated_at`, which changes `siteVersion()`.

## Add a new section of site content

For something that isn't a text of an existing section (e.g. "practical info": a list of items).

1. `lib/site-shared.ts`: the type, a field in `SiteContent`, and its key in `SITE_KEYS`.
2. `lib/site.ts` → `siteDefaults()`: its default.
3. `lib/content-actions.ts` → `clean()`: a `case` that rebuilds and limits the value. TypeScript reports the missing case.
4. `components/admin/SitePanel.tsx`: an editor that calls `saveSiteContent("<key>", value)` and `resetSiteContent("<key>")`.
5. Display it on the site. No database change: `site_content` stores any key.

## Write a new server action

Put it in the `lib/*-actions.ts` file of its area. A new file must start with `"use server"`.

```ts
"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import type { Result } from "@/lib/admin-actions";

export async function renameTable(id: number, raw: string): Promise<Result> {
    await requireAdmin();                                  // 1. role, ALWAYS first
    const name = String(raw ?? "").trim().slice(0, 60);    // 2. rebuild the input: the browser can send anything
    if (!name) return { ok: false, error: "Le nom est obligatoire" };
    await db.update(tables).set({ name }).where(eq(tables.id, id));   // 3. write
    revalidatePath("/admin");                              // 4. refresh the pages that show it
    return { ok: true };                                   // 5. French message for the admin when it fails
}
```

- Every exported function of a `"use server"` file can be called from the internet. Never export a helper that doesn't check the role
  (keep helpers unexported, or in a file without `"use server"`).
- Public content changed → also `revalidatePath("/", "layout")`.
- Something slow that the user doesn't need to wait for (a notification…) → `after(() => …)` from `next/server`.

## Add a page to the public site

1. `app/[locale]/<name>/page.tsx`. Read the language from `params` (`const { locale } = await params`). **No `setRequestLocale`.**
2. Texts: a new namespace in both message files; `getTranslations({ locale, namespace })` on the server. A client component that needs a
   namespace: wrap the page in a `NextIntlClientProvider` with `pickMessages(…)` (see the invitation page), rather than adding it to the layout.
3. Showing the couple's details or photos? Gate the page like `app/[locale]/page.tsx` (guest or admin, else `PrivateWelcome` or `notFound()`).
4. Links to it: `Link` from `@/i18n/navigation` (it keeps the language), e.g. in `components/Navbar.tsx`.
5. If it shows guest-specific data, use `currentGuest()` and `getVisibleEvents()`, like `app/[locale]/page.tsx`.

## Add a tab to the admin

1. `components/admin/<Name>Panel.tsx` (`"use client"`, French, classes from `lib/admin-ui.ts`, icons from `lucide-react`).
2. `components/admin/AdminApp.tsx`: add `["<id>", "<Label>"]` to `TABS` and a `{tab === "<id>" && <NamePanel … />}` line.
3. Data: load it in `app/admin/page.tsx` (in the `Promise.all`) and pass it through `AdminApp`'s props.
4. Changes: server actions with `requireAdmin()`.
5. **Never** import `next-intl` or `@/i18n/*` in admin files.

## Change a rule at the door

The door decides in **two places**, which must stay identical:

| Where | Used when |
|---|---|
| `lib/scan-actions.ts` → `scanToken`, `confirmEntry`, `undoEntry`, `record()` | online |
| `lib/door-offline.ts` → `decideLocal`, `confirmLocal`, `undoLocal` | offline, or when the server takes more than 5 s |

Couple logic used by both lives in `lib/door-shared.ts`. Put new shared rules there.

Checklist:
- [ ] Same rule in both files (and in `syncOps` if the queue replay is affected).
- [ ] `record()` stays one transaction, and its `where` still refuses to go above `seats`.
- [ ] A new field in `ScanGuest` is optional (phones hold an older list), or bump `door:roster:v1` → `v2` in `door-offline.ts`.
- [ ] A new field in `Op` is optional: queued ops from before the release must still sync.
- [ ] Test online, in airplane mode, and with two phones scanning the same couple ([Testing](testing.md#door-scanner)).

## Change what waiters are told

- **The push notification**: title and body in `notifyArrival()` (`lib/push.ts`); icon and vibration in `public/sw.js` (`push` event).
- **The pop-up and the board**: `Arrival` / `BoardGuest` in `lib/waiter-actions.ts`, display in `components/admin/WaiterApp.tsx`.
- **Who is notified**: the `where` passed to `sendToWaiters()` (today: every waiter of the guest's table's zone).

Push only works in a production build over HTTPS. Use the `dev` preview deployment and a real phone.

## Add or remove a ceremony

The four ceremonies are **fixed ids** that the data refers to (`guests.events`, `event_settings.id`). Adding one:

1. `lib/wedding.ts` → `events`: `{ id: "<id>", date, venue, address }`.
2. `lib/config.ts` → `EVENT_LABELS`: its French admin label.
3. `messages/fr.json` and `en.json` → `events.<id>`: `title` and `text` (optionally `venue`, `address`), following the existing ones.
4. Check nothing else lists the ids by hand: `grep -rn "customary" app components lib scripts`. Today, only `lib/wedding.ts`,
   `lib/config.ts` and the seed do.
5. `scripts/seed-dev.mjs` → `ALL`, if the sample guests should have it.

Removing one: drop it from `guests.events` with SQL first (`update guests set events = events - '<id>';`, both databases),
then delete its `event_settings` row, then remove it from the files above.

## Add a language

1. `i18n/routing.ts` → `locales`.
2. `messages/<xx>.json` with **every** key of `fr.json`.
3. `proxy.ts` doesn't change.
4. The admin-edited texts are `{ fr, en }` (`Localized`). A third language means changing that type, `pick()`, `clean()` and the
   `Bilingual` editor in the admin, plus the FR / EN columns of `event_settings`. That's a big change; plan it.
5. `guests.locale` (enum `fr`/`en`), `OG_LOCALE` in `lib/og.ts`, the language switch and the admin's invitation messages (`QrDialog`).

## Change the icons or the link previews

- Icons are drawn in `app/admin/pwa-icon/[size]/route.tsx`. The manifests and layouts point to it with `?kind=`.
- The site icons in `app/` are files. After changing the drawing, regenerate them from the running dev server:
  `/admin/pwa-icon/512?kind=app&bare=1` → `app/icon.png`; `/admin/pwa-icon/180?kind=app` → `app/apple-icon.png`;
  sizes 16, 32, 48 and 64 with `&bare=1` → packed into `app/favicon.ico`; 1024 / 512 `?kind=app` → `brand/`.
- Link previews: `generateMetadata` in `app/[locale]/layout.tsx` and in the invitation page; `appPreview()` for the staff apps.
  Titles and descriptions come from the `meta` namespace of the message files. The site and the staff apps use the monogram; only invitations
  get a photo, from `/api/og?t=` (`lib/og.ts`). Never put the couple's names or photos in a preview anyone can see.

## Update dependencies

```bash
npm outdated
npm install <package>@latest          # one at a time, then lint + build + a quick test
```

- **Next.js**: read `node_modules/next/dist/docs/` for the new version (see `AGENTS.md`). ⚠ **Next 17** is announced to turn on
  `cacheComponents` and `partialPrefetching` for every app and remove both options: moving to it is a migration, not an update
  (see [decision D3](decisions.md)). Stay on 16.x until it's planned. Keep `next` and `eslint-config-next` on the
  same version. After a major version, check `proxy.ts`, `cacheComponents` and the `params` / `cookies()` APIs.
- **next-intl**: re-test the language switch, the `/` → `/fr` redirect and an admin page (it must not load next-intl).
- **drizzle-orm / drizzle-kit**: update them together; run `npm run db:push` to check it proposes no change.
- **Reactbits components** were copied into `components/`. They don't update with npm.

## Release to production

```bash
npm run lint && npm run build                                  # on dev
git push                                                       # Vercel builds the dev preview: test there
git switch master && git pull && git merge dev && git push    # Vercel deploys production
npm run db:push:prod                                           # only if db/schema.ts changed (plus its SQL, if any)
git switch dev
```

When the schema changes in a way that old code can't handle (removed or renamed column), apply the database change **after** the new code is
live. When new code needs a new column, apply `db:push:prod` **first**, then merge.

## Fix data with SQL

In Supabase → SQL Editor, for the right project:

- Say which database it's for (development, production, or both), and test in development first.
- Production: export the guest CSV first (no point-in-time restore on the free plan).
- Wrap risky changes: `begin; … select … to check …; commit;` (or `rollback;`).
- Keep the invariants of the [data model](data-model.md#invariants) true: `seats` follows `companion`, `arrived ≤ seats`, couple flags match `arrived`.
