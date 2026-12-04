import { db } from "@/db";
import { eventSettings, type EventSetting } from "@/db/schema";
import { isAdmin } from "@/lib/auth";
import { currentGuest } from "@/lib/guest-session";
import { UNKNOWN_VISITOR_SEES, wedding } from "@/lib/wedding";

export type EventInfo = {
  id: string; date: string; venue: string; address: string; // venue/address: "" = use the translated default in messages
  capacity: number | null; dressCode: string | null;
};

/** The ceremonies in chronological order, in the visitor's language (English falls back to French and vice versa). */
export async function getEvents(locale: string): Promise<EventInfo[]> {
  let rows: EventSetting[] = [];
  try {
    rows = await db.select().from(eventSettings);
  } catch {
    /* database unreachable: fall back to the defaults so the public site never breaks */
  }
  const pick = (fr: string | null | undefined, en: string | null | undefined) => (locale === "en" ? en || fr : fr || en) || "";
  return wedding.events
    .map((e) => {
      const s = rows.find((r) => r.id === e.id);
      return {
        id: e.id,
        date: (s?.startsAt ?? new Date(e.date)).toISOString(),
        venue: pick(s?.venueFr, s?.venueEn) || e.venue,
        address: pick(s?.addressFr, s?.addressEn) || e.address,
        capacity: s?.capacity ?? null,
        dressCode: pick(s?.dressCodeFr, s?.dressCodeEn) || null,
      };
    })
    .sort((a, b) => +new Date(a.date) - +new Date(b.date));
}

/** The ceremonies THIS visitor may see: a recognised guest sees their own, the signed-in admin sees all. */
export async function getVisibleEvents(locale: string): Promise<EventInfo[]> {
  const all = await getEvents(locale);
  const guest = await currentGuest();
  if (guest) return all.filter((e) => guest.events.includes(e.id));
  if (await isAdmin()) return all;
  return UNKNOWN_VISITOR_SEES === "all" ? all : [];
}

/** The next upcoming ceremony's date (for the countdown), or undefined once all are past. */
export function nextEventDate(events: EventInfo[]): string | undefined {
  const now = Date.now();
  return events.find((e) => +new Date(e.date) > now)?.date;
}
