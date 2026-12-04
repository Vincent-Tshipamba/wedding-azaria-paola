import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { eventSettings, guests, tables, waiters, zones } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { wedding } from "@/lib/wedding";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";
import { AdminApp } from "@/components/admin/AdminApp";
import { getSiteContent, siteDefaults } from "@/lib/site";

type Msgs = { events: Record<string, unknown> };
const fromMessages = (m: Msgs, id: string, key: "venue" | "address") => {
  const v = (m.events[id] as Record<string, unknown> | undefined)?.[key];
  return typeof v === "string" ? v : "";
};

export default async function AdminPage() {
  await requireAdmin();
  const [guestRows, tableRows, settings, site, zoneRows, waiterRows] = await Promise.all([
    db.select().from(guests).orderBy(desc(guests.createdAt)),
    db.select().from(tables).orderBy(asc(tables.name)),
    db.select().from(eventSettings),
    getSiteContent(),
    db.select().from(zones).orderBy(asc(zones.id)),
    db.select().from(waiters).orderBy(asc(waiters.name)),
  ]);
  // Values shown before the bride edits anything: lib/wedding.ts, or the translated texts (Kingdom Hall).
  const defaults = Object.fromEntries(
    wedding.events.map((e) => [e.id, {
      startsAt: e.date,
      venueFr: e.venue || fromMessages(fr, e.id, "venue"), venueEn: e.venue || fromMessages(en, e.id, "venue"),
      addressFr: e.address || fromMessages(fr, e.id, "address"), addressEn: e.address || fromMessages(en, e.id, "address"),
    }]),
  );
  return <AdminApp guests={guestRows} tables={tableRows} settings={settings} defaults={defaults} site={site} siteDefaults={siteDefaults()} zones={zoneRows} waiters={waiterRows} />;
}