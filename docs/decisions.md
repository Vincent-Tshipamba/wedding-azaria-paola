# Design decisions

Why things are the way they are. Read the matching entry before you "simplify" something: most of these fix a real problem that came up.

Each entry: the decision, the reason, and what breaks if it's changed.

---

## Next.js and languages

**D1. No `setRequestLocale`; the language comes from the proxy header.**
`i18n/request.ts` reads `requestLocale`, which the next-intl middleware (`proxy.ts`) sets from the URL.
*If changed:* the language switch and the default language misbehave; pages can render in the wrong language.

**D2. `generateStaticParams` stays in `app/[locale]/layout.tsx`.**
Next 16 needs to know the values of the `locale` root parameter.
*If removed:* "A required root parameter (locale) was not provided".

**D3. `cacheComponents: false`, `partialPrefetching: false`.**
This is Next 16's default, stable rendering model, fine for production. Every page depends on cookies (guest, staff session) and on data the
admin changes live, so it is rendered per request anyway. Cache Components would only add a prerendered shell around content that is
personal everywhere, plus `"use cache"` work, and Partial Prefetching requires it.
*If changed:* build errors about uncached data during prerendering, or `partialPrefetching requires cacheComponents`.
*Later:* Next's docs announce that both will be on for every app in the next major version (17), with the options removed. Upgrading to
Next 17 therefore means migrating to Cache Components (`node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md`).

**D4. The admin, scanner and waiter screen are outside `[locale]` and outside next-intl, with their own root layout.**
They are French only and must work without the middleware (offline scanner, installed apps, simpler URLs). `proxy.ts` excludes `/admin`.
*If an admin file imports next-intl:* "No intl context found".

**D5. `i18n/request.ts` sets the time zone to Africa/Kinshasa.**
Server and browser then format dates the same way (no hydration mismatch), and guests abroad see the local time of the venue.
Dates are stored as instants (`timestamptz`); the admin's date fields are read as Kinshasa time (`fromLocalInput`, UTC+1, no daylight saving).

## Data and content

**D6. Defaults in code, changes in the database (`event_settings`, `site_content`).**
The site works on a fresh database and when the database is unreachable. The admin can edit without a deploy, and "Rétablir" goes back to the default.
*Trade-off:* a saved section hides later changes to its default in code. Edit it in the admin, or reset it.

**D7. Fixed ceremony ids.**
Guests, settings and texts refer to them. Adding one is a code change ([How-to](how-to.md#add-or-remove-a-ceremony)), not an admin feature,
because the four ceremonies are known.

**D8. An invitation is one person or one couple: `seats` follows `companion`.**
It matches how invitations are sent, and it makes the door simpler: "who enters?" for a couple, nothing to choose for a single guest.
The old free "Places" field was removed: it allowed seat counts that matched neither case.

**D9. `invitedBy` stores `azarias`.**
The groom's name was misspelled in early data. Changing the stored value needs an SQL update in both databases. The label (`INVITER_LABELS`) shows "Azaria".

**D10. Images uploaded from the admin are stored in Postgres (`media`), not in Supabase Storage.**
One service, one set of credentials, backed up with the data, and few images (shrunk to 2000 px in the browser). They are served with a
private "immutable" cache, so each visitor's browser reads them from the database about once.
*Limit:* fine for tens of photos, not for hundreds of large files.

**D11. Drinks are stored by key, and labels come from the list.**
Renaming a drink's label doesn't touch the guests. A drink removed from the list still shows its key for guests who chose it.

## Access

**D12. No user accounts: a password for staff, a personal link for waiters, the invitation token for guests.**
There are a few organisers, a few door staff, ~20 waiters, and hundreds of guests on phones. Accounts would get in the way.
*Consequences:* the invitation link is the RSVP credential (12 random characters, unguessable but shareable); waiter links can be revoked
("Nouveau lien"); the admin password must be long and unique.

**D13. Sessions are a signed JWT cookie (`jose`), checked by guards in each page and action, not in the proxy.**
The proxy only handles languages. `requireAdmin` / `requireStaff` / `resolveWaiter` at the top of each entry point keep the rule next to the
code it protects. *If you add a page or action:* add its guard. Nothing else will.

**D14. Row Level Security on, with no policies (`supabase-rls.sql`).**
The app connects as the database owner and isn't affected. Supabase's public REST API, open by default, then returns nothing.
*If a new table is missing from the file:* its rows can be read through that API with the project's public key.

**D15. Development can't use the production database (`db/env-guard.mjs`).**
At first one database served both development and production: any test wrote real data. Now there are two, and the guard compares the Supabase project of
`.env.local` with the one of `.env.prod`. `.env.prod` is read only by `db:push:prod` and `db:check -- --prod`, never by Next.

## Door scanner

**D16. Offline first: local guest list + queue of operations with ids.**
Mobile data at the venue may be weak or saturated, and the queue at the door can't wait. Every action has an id made on the phone and stored as the
primary key of `checkins`, so replays are harmless. The server re-checks capacity in a transaction, so two phones can't let in more people than invited.

**D17. The door rules exist twice (server and phone).**
The phone must decide alone when offline. The shared couple logic is in `lib/door-shared.ts` to limit the duplication. A change goes in both
places ([How-to](how-to.md#change-a-rule-at-the-door)).

**D18. For a couple, the door staff say who enters (Époux / Épouse / both).**
Spouses often arrive separately. Waiters need to know who is there and that person's drink.

## Waiters and push

**D19. A waiter serves one zone; a zone can have several waiters.**
`waiters.zoneId` (not `zones.waiterId`) expresses that directly.

**D20. Notifications are sent with `after()`.**
The door gets its answer without waiting for the push services. Push is best effort; the waiter screen also refreshes every 5 s.

**D21. VAPID keys are read at run time (`process.env[name]`).**
A normal `process.env.NEXT_PUBLIC_…` in client code is copied into the build. Reading the keys on the server at run time means they are
never baked into the files, and changing them needs a restart (on Vercel, a redeploy), not a new build of the code. The public key reaches the browser as a prop.

**D22. Per-waiter manifest whose `start_url` is the personal link.**
On iPhone, the home-screen app doesn't share cookies with Safari, and push only works from it. When it opens on the personal link, it signs itself in.

**D23. The permission request comes first, straight from the tap.**
iOS and Firefox only show the notification prompt during a user gesture. Any `await` before `Notification.requestPermission()` loses the gesture.
That's why it comes before the service-worker and subscription steps in `WaiterApp.tsx`.

## Public site

**D24. Visitors who aren't invited see nothing of the couple.**
The couple asked that only invited guests see their names, photos and story. `/fr` shows a "by invitation only" page unless the visitor is a
recognised guest or the admin; the tab title and link previews are neutral. Guests are also invited to different ceremonies, so a recognised
guest sees only their own.

**D25. Live updates by polling a CDN-cached fingerprint.**
WebSockets or Supabase Realtime would add a service and a cost for a small need. The CDN answers `/api/site-version` for 15 s, so the database
and functions are hit at most ~4 times a minute, whatever the number of visitors. Background tabs don't poll.

**D26. Only invitation links have a photo preview, cropped and compressed on the server (`/api/og?t=`, sharp).**
Previews are fetched by WhatsApp, Facebook… without cookies, so they would show the photo to anyone the site link is sent to. The invitation's
token proves the link is an invitation. WhatsApp ignores large images and crops badly, hence the 1200×630 JPEG. `v` changes with the photo.

**D30. The couple's photos are served by our own routes, never from `public/` or Next's image optimizer.**
Anything in `public/` can be downloaded by anyone who guesses the address, and `/_next/image` caches photos on the CDN without looking at
cookies. `/api/photo` and `/api/media` check access first and cache only in the visitor's browser (`private`). A custom `next/image` loader
asks them for the width needed, so the gallery still loads small images. *Cost:* the server resizes photos (sharp), not the CDN.

**D31. Only the namespaces client components need are sent to the browser.**
`NextIntlClientProvider` serialises its messages into every page. Sending all of them would put the bios, the story and the places in the
HTML of the page shown to visitors who aren't invited. The layout sends `nav` only; the invitation page adds its own.

## Style

**D27. Dark theme only.** Night `#0a0809`, crimson `#b3121f`, gold `#d4af37` (Tailwind tokens in `app/globals.css`).

**D28. Always the groom first, then the bride**: "Azaria & Paola", "A&P", husband and wife, in texts, labels, monograms and file names.

**D29. French in staff screens and error messages; English in code, comments and docs.**
The organisers and staff read French. The code stays readable for any developer.

## Security

**D32. Password guessing is limited per address (`login_failures`), with no global lock.**
Ten wrong passwords in 15 minutes block that address. A global limit would let anyone lock the organisers out on the wedding day by trying
from many addresses. If the table is missing or the database fails, sign-in still works: the limit never blocks the admin by accident.

**D33. Uploaded images are re-encoded on the server.**
The browser's type and the file name prove nothing. Decoding and re-encoding with sharp proves it's an image and drops the metadata, such as
the GPS position phones store in photos.

**D34. Security headers without a full Content-Security-Policy.**
A strict CSP needs nonces for Next's inline scripts, which forces dynamic rendering everywhere. The app renders no user HTML, so the headers
cover what matters without nonces: no framing, no referrer to other sites, camera only for this site, HTTPS only, no indexing.
