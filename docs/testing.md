# Testing

There are no automated tests. Every change is checked by hand, with the commands below and the checklist of the areas it touches.

## Every change

```bash
npm run lint      # 0 errors
npm run build     # also type-checks the whole project
```

Then test the screens involved with `npm run dev`, and on the `dev` preview deployment for anything that needs HTTPS or a production build
(camera on a phone, offline mode, install, push).

## Test data

`npm run db:seed` fills an **empty** development database with:
- zones and tables;
- a waiter;
- single guests and couples, in different statuses.

It prints the links to try: invitations, the door scanner, the waiter's personal link.
To start again, empty the tables in the development database (Supabase → Table Editor, or `truncate guests, tables, zones, waiters cascade;`
on **development only**) and run the seed again.

Useful browser setups:
- a private window to be an unknown visitor (no cookies);
- a second browser or profile to be a waiter while the admin is signed in elsewhere;
- DevTools → Network → **Offline** to test the scanner without unplugging anything;
- DevTools → device toolbar for phone sizes.

## Checklists by area

### Public site
- [ ] `/` redirects to `/fr`; the FR / EN switch keeps the page.
- [ ] Private window: only the "by invitation only" page: no names, photos, dates (also check *View source*). The developer's contact is there.
- [ ] Private window: `/api/photo/couple/together.jpeg` → 404; `/api/og` → monogram.
- [ ] Opened from an invitation ("Meet the couple"): greeting with the name, RSVP status, only that guest's ceremonies.
- [ ] Signed-in admin: every ceremony.
- [ ] Change a text in Admin → Site; an open page shows it within ~45 s without reloading.

### Invitation
- [ ] Envelope → leaflet animation; with "reduce motion" turned on in the OS, it's skipped.
- [ ] Single guest: one drink required. Couple: husband's and wife's drinks required separately.
- [ ] Confirm → QR code, seats and table; PNG download. Decline → no QR. Changing the answer works.
- [ ] Unknown token → 404.
- [ ] Link preview: run `curl -s <url> | grep og:` and check the title, description and image; open the image URL.

### Admin
- [ ] Create, edit, delete a guest. Single = 1 seat, couple = 2.
- [ ] A table or ceremony that is full refuses the guest with a clear message. Declined guests don't count.
- [ ] Filters, search, counts per side, CSV opens correctly in Excel (accents).
- [ ] QR dialog: WhatsApp / e-mail / copy, message in the guest's language.
- [ ] Événements: change a date and venue; the invitation and the site show it.
- [ ] Tables & zones: a waiter in a zone, moved to another; a zone with tables can't be deleted; "Nouveau lien" signs the old phone out.
- [ ] Site: upload a photo (large phone photo), reorder the gallery, "Rétablir".

### Door scanner
- [ ] Single guest: scan → green, counter +1. Scan again → orange "already in".
- [ ] Couple: "Qui entre ?" → Épouse → only one seat used. Scan again → only Époux can be chosen.
- [ ] Declined guest → red; "let in anyway" works.
- [ ] "Annuler" right after an entry undoes it (and the couple flags).
- [ ] Name search when the QR code can't be read.
- [ ] **Offline** (production build or preview): open once online and reload once ("prêt pour le mode hors ligne ✓"); go offline; scan several
      guests; back online → the queue empties, counts are right, no double count.
- [ ] Two phones, same couple, one offline: no more than 2 people counted; the conflict shows the name.

### Waiter screen
- [ ] Personal link signs in and shows the zone, the team, the tables, the guests and drinks.
- [ ] A scan at the door shows a pop-up within ~5 s, with the right spouse and drink.
- [ ] "Activer les alertes" (preview deployment, real phone): a door entry gives a notification with the screen locked. On iPhone, from
      the app added to the home screen.
- [ ] Installed app opens already signed in.
- [ ] Admin `/admin/service?w=<id>` previews a waiter without signing them in.

### Sign-in and roles
- [ ] Wrong password: refused, after a short delay. The 11th wrong try within 15 minutes says to wait.
- [ ] `SCANNER_PASSWORD` opens the scanner only; `/admin` sends it back to the scanner.
- [ ] A waiter can't open `/admin` or `/admin/scan`.
- [ ] Signed out: `/admin` and `/admin/scan` go to the login; `/admin/service` asks for the personal link.

## Before the wedding

The full rehearsal list is in the [README](../README.md#5-branches-releases-and-deployment-vercel) ("Before sending the invitations").
Run it on the production domain with real phones, Android and iPhone.
