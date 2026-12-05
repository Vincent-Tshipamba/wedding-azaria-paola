# Data model

The tables are defined in `db/schema.ts` (Drizzle). `npm run db:push` makes the database match that file. There are no migration files.

## Relations

```mermaid
erDiagram
    zones ||--o{ tables : "groups"
    zones ||--o{ waiters : "served by"
    waiters ||--o{ push_subscriptions : "phones"
    tables ||--o{ guests : "seats"
    guests ||--o{ checkins : "door entries"

    zones {
        int id PK
        text name
    }
    waiters {
        int id PK
        text name
        text phone
        text token UK
        int zone_id FK
    }
    push_subscriptions {
        text endpoint PK
        int waiter_id FK
        text p256dh
        text auth
    }
    tables {
        int id PK
        text name
        int capacity
        int zone_id FK
    }
    guests {
        int id PK
        text token UK
        text name
        int seats
        text companion
        text status
        jsonb events
        int table_id FK
        int arrived
        bool guest_in
        bool companion_in
    }
    checkins {
        text id PK
        int guest_id FK
        int delta
        text who
        timestamptz at
    }
    event_settings {
        text id PK
        timestamptz starts_at
        text venue_fr
        text venue_en
        int capacity
    }
    site_content {
        text key PK
        jsonb value
        timestamptz updated_at
    }
    media {
        text id PK
        text mime
        bytea data
    }
    login_failures {
        int id PK
        text ip
        timestamptz at
    }
```

`event_settings`, `site_content` and `media` aren't linked to the other tables by foreign keys:

- `event_settings.id` and the values in `guests.events` are the ceremony ids from `lib/wedding.ts`.
- `guests.drink` and `companionDrink` are keys from the `drinks` section of `site_content`.
- `site_content.photos` and `gallery` hold image addresses, some of them `/api/media/<id>`.

**On delete:**

| Deleted | Effect |
|---|---|
| a zone | its tables and waiters get `zone_id = null`. The admin refuses while the zone still has tables |
| a waiter | their phones (`push_subscriptions`) are deleted |
| a table | its guests get `table_id = null`. The admin refuses while the table has guests |
| a guest | their `checkins` are deleted |

## Tables

### `guests`: one invitation

An invitation is **one person or one couple**. The invited person is "the guest"; for a couple, the other spouse is "the companion".

| Column | Meaning |
|---|---|
| `token` | 12 random characters (`randomBytes(9).toString("base64url")`). In the invitation URL and the QR code; also the `guest_token` cookie. Never shown in lists |
| `name`, `phone`, `email` | contact |
| `companion` | `none` (single), `wife` (the guest is the husband, coming with his wife), `husband` (the guest is the wife) |
| `seats` | **1 or 2, always derived from `companion`** by `saveGuest` |
| `invitedBy` | `paola` or `azarias`. ⚠ `azarias` is a historical value: the label shows "Azaria" (`INVITER_LABELS`). Renaming it means updating existing rows in both databases |
| `locale` | `fr` / `en`: the language of the invitation message the admin sends |
| `status` | `pending` → `confirmed` / `declined` (by the guest's RSVP, or the admin) |
| `drink`, `companionDrink` | the guest's and the spouse's drink (keys of the drinks list). Required to confirm; `companionDrink` is null for a single guest |
| `events` | JSON array of ceremony ids the guest is invited to |
| `tableId` | their table (null = not seated yet) |
| `notes` | for the admin and the waiters |
| `invitedAt` | when the admin marked the invitation as sent |
| `arrived` | how many of `seats` are inside (0..seats) |
| `guestIn`, `companionIn` | couple only: which spouse is inside |
| `checkedInAt` | time of the last entry; null when nobody is inside |

### `checkins`: the door's log

One row per entry (`delta > 0`) or undo (`delta < 0`). `id` is made on the door phone, so a retried or replayed sync can't count twice.
`who` (`guest` / `companion` / `both`) says which spouse(s) it was about. It is null for a single guest.
The waiter screen reads its "latest arrivals" from here.

### `tables`, `zones`, `waiters`, `push_subscriptions`

- `tables.capacity` is 1–50. `zoneId` is the zone it belongs to; a new table goes to the first zone, which is created if needed.
- A zone has 0..n waiters. A waiter has 0..1 zone (`waiters.zoneId`).
- `waiters.token` is the waiter's personal link. Regenerating it signs their phone out.
- `push_subscriptions`: one row per phone/browser that accepted notifications. The primary key is the push service's `endpoint`.

### `event_settings`: ceremony details edited in the admin

One row per ceremony id, created the first time the admin saves it. Every column can be null, which means "use the default":
`startsAt` falls back to `lib/wedding.ts`, venue and address to `lib/wedding.ts` or `messages/*.json`. `capacity` null means no limit.
FR and EN columns fall back to each other.

### `site_content`: public content edited in the admin

`key` is one of `SITE_KEYS`; `value` is JSON. The shapes are the `SiteContent` type in `lib/site-shared.ts`:

| key | value |
|---|---|
| `hashtag` | `"#AzariaEtPaola"` |
| `photos` | `{ bride, groom, together, invitation }`: image addresses |
| `gallery` | `[{ src, alt }]`, up to 60 |
| `story` | `[{ id, title: {fr,en}, text: {fr,en} }]`, up to 12 |
| `texts` | `{ brideBio, groomBio, quote, invitationCaption }`, each `{fr,en}` |
| `drinks` | `[{ key, fr, en }]`, up to 40. `key` is what guests store; it never changes once saved |

Values are rebuilt and validated by `clean()` in `lib/content-actions.ts` before they are saved. When reading, a stored value is trusted as is.

### `media`: uploaded images

The image bytes (`bytea`), with a random id that is never reused. Uploads are re-encoded (max 2400 px, metadata removed). Served by
`/api/media/<id>` to guests and the admin only, with a private "immutable" cache (browser only). Images no longer used
in `photos` or `gallery`, and older than one hour, are deleted when those sections are saved (`pruneMedia`).

### `login_failures`: password guessing

One row per wrong password at `/admin/login`, with the visitor's address. Ten in 15 minutes from one address block it until the oldest is
15 minutes old (`lib/login-limit.ts`). A successful sign-in clears that address; rows older than a day are deleted.

## Invariants

Rules the code relies on. Keep them true when you change anything.

1. `seats = companion === "none" ? 1 : 2`.
2. `0 ≤ arrived ≤ seats`. Door writes clamp it (`greatest(0, least(seats, arrived + delta))`).
3. For a couple, `guestIn` and `companionIn` say who is inside. When `arrived` drops to 0, both become false.
4. **Declined guests don't count**: not in table capacity, ceremony capacity or the "expected" totals. They can still be let in with
   an explicit "let in anyway".
5. Table capacity and ceremony capacity are checked when a guest is **saved** (`saveGuest`), not at the door.
6. A confirmed guest has a drink; a confirmed couple has two (`submitRsvp`). The admin can save without one.
7. Ceremony ids are fixed: `customary`, `civil`, `talk`, `party`.
8. A saved drink key stays valid even if it was removed from the list (`validDrink` keeps the current value; `drinkName` shows the key).

## Changing the schema

1. Edit `db/schema.ts`.
   ⚠ drizzle-kit 0.31 crashes on **Postgres 17** databases (`reading 'replace'`). New Supabase projects run Postgres 17. If `db:push` crashes,
   write the same change in SQL and run it in the SQL Editor (development, then production at release). The schema file stays the reference.
2. If existing rows need a value, or a column changes type, write the SQL **before** pushing, and run it in development, then in production
   at release (see [How-to](how-to.md#add-a-column-to-a-table)).
3. `npm run db:push` (development). Check the app.
4. New table: add `alter table public.<name> enable row level security;` to `supabase-rls.sql` and run it in **both** Supabase projects.
5. At release, after merging into `master`: `npm run db:push:prod`. It shows every statement and asks before applying.
6. If the scanner's cached guest list (`ScanGuest`) changes shape, make the new fields optional (old phones still have the old shape) or
   change the key `door:roster:v1` → `v2`.
