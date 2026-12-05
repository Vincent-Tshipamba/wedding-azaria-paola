"use server";
import { randomBytes } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { fromLocalInput } from "@/lib/event-time";
import { eventSettings, guests, tables, zones } from "@/db/schema";
import {
  createSession,
  destroySession,
  requireAdmin,
  roleForPassword,
} from "@/lib/auth";
import { COMPANIONS, EVENT_LABELS, INVITER_LABELS, INVITERS, STATUSES } from "@/lib/config";
import { clearLoginFailures, clientIp, loginWait, recordLoginFailure } from "@/lib/login-limit";
import { getSiteContent } from "@/lib/site";
import { wedding } from "@/lib/wedding";

export type Result = { ok: true } | { ok: false; error: string };
export type GuestInput = {
  id?: number;
  name: string;
  phone: string;
  email: string;
  seats: number;
  companion: (typeof COMPANIONS)[number];
  invitedBy: (typeof INVITERS)[number] | ""; // "" = not chosen yet (rejected on save)
  locale: "fr" | "en";
  status: (typeof STATUSES)[number];
  drink: string;
  companionDrink: string; // couple invitation: the spouse's drink
  tableId: number | null;
  events: string[];
  notes: string;
};

const refresh = () => revalidatePath("/admin");

export async function login(
  _prev: { error?: string } | undefined,
  formData: FormData,
) {
  const ip = await clientIp();
  const wait = await loginWait(ip);
  if (wait > 0) return { error: `Trop de tentatives. Réessayez dans ${wait} minute${wait > 1 ? "s" : ""}.` };
  const role = roleForPassword(String(formData.get("password") ?? "").slice(0, 200));
  if (!role) {
    await recordLoginFailure(ip);
    await new Promise((r) => setTimeout(r, 700)); // slow down guessing
    return { error: "Mot de passe incorrect" };
  }
  await clearLoginFailures(ip);
  await createSession(role);
  // Go back to where the person came from (the installed apps start on their own page); same-site /admin paths only.
  const next = String(formData.get("next") ?? "");
  const safe = next.startsWith("/admin") && !next.startsWith("//") ? next : "";
  redirect(
    role === "admin"
      ? safe || "/admin"
      : safe.startsWith("/admin/scan")
        ? safe
        : "/admin/scan",
  );
}

export async function logout() {
  await destroySession();
  redirect("/admin/login");
}

// ---------- seats used (declined guests don't count) ----------
async function seatsUsed(tableId: number, exceptGuestId?: number) {
  const rows = await db
    .select({ seats: guests.seats })
    .from(guests)
    .where(
      and(
        eq(guests.tableId, tableId),
        ne(guests.status, "declined"),
        exceptGuestId ? ne(guests.id, exceptGuestId) : undefined,
      ),
    );
  return rows.reduce((a, r) => a + r.seats, 0);
}

async function eventSeatsUsed(eventId: string, exceptGuestId?: number) {
  const rows = await db
    .select({ seats: guests.seats })
    .from(guests)
    .where(
      and(
        ne(guests.status, "declined"),
        sql`${guests.events} @> ${JSON.stringify([eventId])}::jsonb`,
        exceptGuestId ? ne(guests.id, exceptGuestId) : undefined,
      ),
    );
  return rows.reduce((a, r) => a + r.seats, 0);
}

// A drink from the list (Admin → Boissons), or the one already saved (still kept if it was removed from the list since).
async function validDrink(drink: string, current: string | null | undefined) {
  if (!drink) return null;
  if (drink === current) return drink;
  const { drinks } = await getSiteContent();
  return drinks.some((d) => d.key === drink) ? drink : null;
}

// ---------- guests ----------
export async function saveGuest(input: GuestInput): Promise<Result> {
  await requireAdmin();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Le nom est obligatoire" };
  const companion = COMPANIONS.includes(input.companion)
    ? input.companion
    : "none";
  const seats = companion === "none" ? 1 : 2; // an invitation is one person or one couple
  const invitedBy = INVITERS.find((i) => i === input.invitedBy);
  if (!invitedBy)
    return {
      ok: false,
      error: `Indiquez qui a invité cette personne : ${INVITER_LABELS.paola} ou ${INVITER_LABELS.azarias}.`,
    };
  const status = STATUSES.includes(input.status) ? input.status : "pending";
  const events = input.events.filter((e) =>
    wedding.events.some((w) => w.id === e),
  );

  if (input.tableId) {
    const [t] = await db
      .select()
      .from(tables)
      .where(eq(tables.id, input.tableId));
    if (!t) return { ok: false, error: "Table introuvable" };
    const used = await seatsUsed(t.id, input.id);
    if (status !== "declined" && used + seats > t.capacity)
      return {
        ok: false,
        error: `${t.name} est complète (${used}/${t.capacity} places occupées)`,
      };
  }

  // Never go beyond the total set for each ceremony (Événements tab)
  if (status !== "declined") {
    const settings = await db.select().from(eventSettings);
    for (const id of events) {
      const cap = settings.find((s) => s.id === id)?.capacity;
      if (!cap) continue;
      const used = await eventSeatsUsed(id, input.id);
      if (used + seats > cap)
        return {
          ok: false,
          error: `Capacité dépassée pour « ${EVENT_LABELS[id]} » : ${used}/${cap} places déjà réservées, il en faudrait ${used + seats}.`,
        };
    }
  }

  const [before] = input.id ? await db.select().from(guests).where(eq(guests.id, input.id)).limit(1) : [];
  const values = {
    name, seats, status, companion, invitedBy, events,
    phone: input.phone.trim() || null,
    email: input.email.trim() || null,
    locale: input.locale === "en" ? ("en" as const) : ("fr" as const),
    drink: await validDrink(input.drink, before?.drink),
    companionDrink: companion === "none" ? null : await validDrink(input.companionDrink, before?.companionDrink),
    tableId: input.tableId || null,
    notes: input.notes.trim() || null,
  };
  if (input.id) await db.update(guests).set(values).where(eq(guests.id, input.id));
  else await db.insert(guests).values({ ...values, token: randomBytes(9).toString("base64url") });
  refresh();
  return { ok: true };
}

export async function deleteGuest(id: number): Promise<Result> {
  await requireAdmin();
  await db.delete(guests).where(eq(guests.id, id));
  refresh();
  return { ok: true };
}

export async function markInvited(id: number): Promise<Result> {
  await requireAdmin();
  await db
    .update(guests)
    .set({ invitedAt: new Date() })
    .where(eq(guests.id, id));
  refresh();
  return { ok: true };
}

// ---------- tables ----------
/** The zone a table goes to when none is chosen: the first one ("Zone 1" is created if there is none yet). */
async function defaultZoneId() {
  const [first] = await db.select({ id: zones.id }).from(zones).orderBy(zones.id).limit(1);
  if (first) return first.id;
  const [created] = await db.insert(zones).values({ name: "Zone 1" }).returning({ id: zones.id });
  return created.id;
}

export async function saveTable(input: {
  id?: number;
  name: string;
  capacity: number;
  zoneId?: number | null;
}): Promise<Result> {
  await requireAdmin();
  let zoneId = input.zoneId ?? null;
  if (zoneId && !(await db.select({ id: zones.id }).from(zones).where(eq(zones.id, zoneId))).length) zoneId = null;
  zoneId ??= await defaultZoneId();
  const name = input.name.trim();
  const capacity = Math.min(Math.max(Math.trunc(input.capacity) || 0, 1), 50);
  if (!name) return { ok: false, error: "Le nom de la table est obligatoire" };
  if (input.id) {
    const used = await seatsUsed(input.id);
    if (capacity < used)
      return {
        ok: false,
        error: `${used} places sont déjà assignées à cette table`,
      };
    await db
      .update(tables)
      .set({ name, capacity, zoneId })
      .where(eq(tables.id, input.id));
  } else {
    await db.insert(tables).values({ name, capacity, zoneId });
  }
  refresh();
  return { ok: true };
}

export async function deleteTable(id: number): Promise<Result> {
  await requireAdmin();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(guests)
    .where(eq(guests.tableId, id));
  if (n > 0) {
    return {
      ok: false,
      error: `Impossible de supprimer cette table : ${n} invité${n > 1 ? "s sont assignés" : " est assigné"} à cette table. Réassignez-${n > 1 ? "les" : "le"} d'abord à une autre table.`,
    };
  }
  await db.delete(tables).where(eq(tables.id, id));
  refresh();
  return { ok: true };
}

export type EventInput = {
  id: string; capacity: number | null; startsAt: string; // startsAt: "YYYY-MM-DDTHH:mm" in Kinshasa time, "" = default
  venueFr: string; venueEn: string; addressFr: string; addressEn: string; dressCodeFr: string; dressCodeEn: string;
};


export async function saveEventSettings(input: EventInput): Promise<Result> {
  await requireAdmin();
  if (!wedding.events.some((e) => e.id === input.id)) return { ok: false, error: "Cérémonie inconnue" };

  const rawDate = input.startsAt.trim();
  const startsAt = rawDate ? fromLocalInput(rawDate) : null;
  if (rawDate && !startsAt) return { ok: false, error: "Date ou heure invalide" };

  const capacity = input.capacity && Number.isFinite(input.capacity) && input.capacity > 0 ? Math.min(Math.trunc(input.capacity), 5000) : null;
  if (capacity !== null) {
    const used = await eventSeatsUsed(input.id);
    if (capacity < used) return { ok: false, error: `${used} places sont déjà réservées pour cette cérémonie : le total ne peut pas être inférieur.` };
  }

  const clean = (s: string, max = 200) => s.trim().slice(0, max) || null;
  const values = {
    capacity, startsAt,
    venueFr: clean(input.venueFr), venueEn: clean(input.venueEn),
    addressFr: clean(input.addressFr, 300), addressEn: clean(input.addressEn, 300),
    dressCodeFr: clean(input.dressCodeFr), dressCodeEn: clean(input.dressCodeEn),
  };
  await db.insert(eventSettings).values({ id: input.id, ...values }).onConflictDoUpdate({ target: eventSettings.id, set: values });
  refresh();
  revalidatePath("/", "layout"); // public site and invitations show the new details right away
  return { ok: true };
}
