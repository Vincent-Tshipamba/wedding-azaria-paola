import { boolean, customType, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

// A zone of the hall: a group of tables, served by one or more waiters.
export const zones = pgTable("zones", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  name: text("name").notNull(),
});

// Waiters / waitresses: each opens /admin/service with their personal link (token) and serves one zone.
export const waiters = pgTable("waiters", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  name: text("name").notNull(),
  phone: text("phone"),
  token: text("token").notNull().unique(), // personal access link; regenerating it signs the old link out
  zoneId: integer("zone_id").references(() => zones.id, { onDelete: "set null" }), // a zone can have several waiters
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Phones of waiters that accepted push notifications (one row per phone / browser).
export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  waiterId: integer("waiter_id").notNull().references(() => waiters.id, { onDelete: "cascade" }),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tables = pgTable("tables", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  name: text("name").notNull(),
  capacity: integer("capacity").notNull().default(10),
  zoneId: integer("zone_id").references(() => zones.id, { onDelete: "set null" }), // new tables go to the first zone
});

export const guests = pgTable("guests", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  token: text("token").notNull().unique(), // random, goes in the invitation URL / QR code
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  seats: integer("seats").notNull().default(1), // 1 (single) or 2 (couple): always derived from `companion` on save
  locale: text("locale", { enum: ["fr", "en"] }).notNull().default("fr"),
  status: text("status", { enum: ["pending", "confirmed", "declined"] }).notNull().default("pending"),
  companion: text("companion", { enum: ["none", "wife", "husband"] }).notNull().default("none"), // couple invitation: who comes with the guest
  invitedBy: text("invited_by", { enum: ["paola", "azarias"] }), // which of the two spouses invited this guest (null = not specified yet)
  drink: text("drink"), // the guest's drink (a key of the drinks list)
  companionDrink: text("companion_drink"), // couple invitation: the spouse's drink
  events: jsonb("events").$type<string[]>().notNull().$defaultFn(() => []),
  tableId: integer("table_id").references(() => tables.id, { onDelete: "set null" }),
  notes: text("notes"),
  invitedAt: timestamp("invited_at", { withTimezone: true }), // when the invitation was sent
  checkedInAt: timestamp("checked_in_at", { withTimezone: true }), // last entry time (door scanner)
  arrived: integer("arrived").notNull().default(0), // how many of the reserved seats have entered
  guestIn: boolean("guest_in").notNull().default(false), // couple invitation: the invited guest has entered
  companionIn: boolean("companion_in").notNull().default(false), // couple invitation: the spouse has entered
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Per-ceremony settings edited in the admin "Événements" tab.
export const eventSettings = pgTable("event_settings", {
  id: text("id").primaryKey(), // "customary" | "civil" | "talk" | "party"
  startsAt: timestamp("starts_at", { withTimezone: true }), // date + time (null = default from lib/wedding.ts)
  venueFr: text("venue_fr"),
  venueEn: text("venue_en"),
  addressFr: text("address_fr"),
  addressEn: text("address_en"),
  capacity: integer("capacity"), // max seats for this event (null = no limit)
  dressCodeFr: text("dress_code_fr"),
  dressCodeEn: text("dress_code_en"),
});

// One row per door entry/undo. The id comes from the scanner, so a replayed offline sync can't count twice.
export const checkins = pgTable("checkins", {
  id: text("id").primaryKey(),
  guestId: integer("guest_id").notNull().references(() => guests.id, { onDelete: "cascade" }),
  delta: integer("delta").notNull(),
  who: text("who", { enum: ["guest", "companion", "both"] }), // couple: who entered (null = a count of people)
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

// Editable public-site content (Admin → Site). One row per section; a missing row = the default
// from lib/wedding.ts and messages/*.json. Shapes: see SiteContent in lib/site-shared.ts.
export const siteContent = pgTable("site_content", {
  key: text("key").primaryKey(), // "hashtag" | "photos" | "gallery" | "story" | "texts" | "drinks"
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Images uploaded from the admin, served by /api/media/<id> (ids are random and never reused, so they cache forever).
export const media = pgTable("media", {
  id: text("id").primaryKey(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Failed sign-ins (admin / door password), to stop password guessing: lib/login-limit.ts. Rows older than a day are removed.
export const loginFailures = pgTable(
  "login_failures",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    ip: text("ip").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_failures_ip_at_idx").on(t.ip, t.at)],
);

export type Guest = typeof guests.$inferSelect;
export type TableRow = typeof tables.$inferSelect;
export type Zone = typeof zones.$inferSelect;
export type Waiter = typeof waiters.$inferSelect;
export type EventSetting = typeof eventSettings.$inferSelect;