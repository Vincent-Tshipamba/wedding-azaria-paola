"use server";
import { and, eq, ilike, lt, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/db";
import { checkins, guests, tables, zones } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { hasCompanion, hasGuest, isCouple, onlyMissing, WHO, whoCount, type Who } from "@/lib/door-shared";
import { notifyArrival } from "@/lib/push";
import type { Companion } from "@/lib/site-shared";

export type ScanGuest = {
  token: string;
  name: string;
  seats: number;
  arrived: number;
  status: "pending" | "confirmed" | "declined";
  tableName: string | null;
  zoneName?: string | null; // optional: rosters cached on a device before zones existed don't have it
  notes: string | null;
  at: string | null;
  // couple invitations: who is already inside (optional: rosters cached before this existed don't have them)
  companion?: Companion;
  guestIn?: boolean;
  companionIn?: boolean;
};
export type Totals = { arrived: number; expected: number };
export type ScanResult =
  | { kind: "unknown" }
  | { kind: "ok"; guest: ScanGuest; entered: number; who?: Who | null } // entry validated just now (who: couple member(s))
  | { kind: "already"; guest: ScanGuest } // every reserved seat is already inside
  | { kind: "choose"; guest: ScanGuest } // party: staff picks how many enter
  | { kind: "declined"; guest: ScanGuest }; // guest answered "no": needs a manual decision
/** One door action, created on the device (id = idempotency key). delta > 0: entry, delta < 0: undo.
 *  who: for a couple, which spouse(s) the action is about (the rest of delta are other people of the invitation). */
export type Op = { id: string; token: string; delta: number; at: string; who?: Who | null };

type Row = typeof guests.$inferSelect;

const view = (g: Row, tableName: string | null, zoneName: string | null = null): ScanGuest => ({
  token: g.token,
  name: g.name,
  seats: g.seats,
  arrived: g.arrived,
  status: g.status,
  tableName,
  zoneName,
  notes: g.notes,
  at: g.checkedInAt?.toISOString() ?? null,
  companion: g.companion,
  guestIn: g.guestIn,
  companionIn: g.companionIn,
});
async function viewOf(g: Row) {
  if (!g.tableId) return view(g, null);
  const [t] = await db
    .select({ table: tables.name, zone: zones.name })
    .from(tables)
    .leftJoin(zones, eq(zones.id, tables.zoneId))
    .where(eq(tables.id, g.tableId));
  return view(g, t?.table ?? null, t?.zone ?? null);
}
const byToken = async (token: string) =>
  (
    await db
      .select()
      .from(guests)
      .where(eq(guests.token, String(token).slice(0, 64)))
      .limit(1)
  )[0];

async function totals(): Promise<Totals> {
  const [r] = await db
    .select({
      arrived: sql<number>`coalesce(sum(${guests.arrived}), 0)::int`,
      expected: sql<number>`coalesce(sum(case when ${guests.status} <> 'declined' then ${guests.seats} else 0 end), 0)::int`,
    })
    .from(guests);
  return r;
}

/** Push the arrival to the zone's waiter once the door has its answer (never slows the scanner down). */
function announce(guestId: number, count: number, who: Who | null) {
  after(() => notifyArrival(guestId, count, who).catch(() => { /* push is best effort */ }));
}
const validWho = (w: unknown): Who | null => (WHO as readonly unknown[]).includes(w) ? (w as Who) : null;

type Recorded =
  | { status: "applied"; row: Row }
  | { status: "duplicate" }
  | { status: "full" };

/** Apply one entry/undo exactly once (same op id twice = ignored) and never beyond the reserved seats. */
async function record(
  guestId: number,
  delta: number,
  opId: string,
  at: Date,
  who: Who | null = null,
): Promise<Recorded> {
  return db.transaction(async (tx) => {
    const ins = await tx
      .insert(checkins)
      .values({ id: opId, guestId, delta, at, who })
      .onConflictDoNothing()
      .returning({ id: checkins.id });
    if (!ins.length) return { status: "duplicate" as const };
    const iso = at.toISOString();
    const next = sql`greatest(0, least(${guests.seats}, ${guests.arrived} + ${delta}))`;
    // the spouse(s) named by `who` are now in (entry) or out (undo); nobody left inside = nobody of the couple is in
    const flag = (col: typeof guests.guestIn | typeof guests.companionIn, mine: boolean) =>
      mine ? delta > 0 : delta < 0 ? sql`case when ${next} <= 0 then false else ${col} end` : undefined;
    const rows = await tx
      .update(guests)
      .set({
        arrived: next,
        checkedInAt:
          delta > 0
            ? sql`${iso}::timestamptz`
            : sql`case when ${next} <= 0 then null else ${guests.checkedInAt} end`,
        guestIn: flag(guests.guestIn, hasGuest(who)),
        companionIn: flag(guests.companionIn, hasCompanion(who)),
      })
      .where(
        delta > 0
          ? and(
              eq(guests.id, guestId),
              lt(guests.arrived, guests.seats),
              hasGuest(who) ? eq(guests.guestIn, false) : undefined, // that spouse is already in (other device)
              hasCompanion(who) ? eq(guests.companionIn, false) : undefined,
            )
          : eq(guests.id, guestId),
      )
      .returning();
    if (!rows.length) {
      await tx.delete(checkins).where(eq(checkins.id, opId)); // nothing changed: someone else already filled the seats
      return { status: "full" as const };
    }
    return { status: "applied" as const, row: rows[0] };
  });
}

export async function getTotals(): Promise<Totals> {
  await requireStaff();
  return totals();
}

/** Whole guest list, cached on the scanner device so it keeps working without internet. */
export async function getRoster(): Promise<ScanGuest[]> {
  await requireStaff();
  const [gs, ts] = await Promise.all([
    db.select().from(guests),
    db.select({ id: tables.id, name: tables.name, zone: zones.name }).from(tables).leftJoin(zones, eq(zones.id, tables.zoneId)),
  ]);
  const byId = new Map(ts.map((t) => [t.id, t]));
  return gs.map((g) => {
    const t = g.tableId ? byId.get(g.tableId) : undefined;
    return view(g, t?.name ?? null, t?.zone ?? null);
  });
}

/** A QR code (or a name search result) was read. Single guests are checked in right away. */
export async function scanToken(
  token: string,
  opId: string,
): Promise<{ result: ScanResult; totals: Totals }> {
  await requireStaff();
  const g = await byToken(token);
  if (!g) return { result: { kind: "unknown" }, totals: await totals() };
  if (g.status === "declined")
    return {
      result: { kind: "declined", guest: await viewOf(g) },
      totals: await totals(),
    };
  if (g.arrived >= g.seats)
    return {
      result: { kind: "already", guest: await viewOf(g) },
      totals: await totals(),
    };
  if (g.seats > 1)
    return {
      result: { kind: "choose", guest: await viewOf(g) },
      totals: await totals(),
    };

  const rec = await record(g.id, 1, opId, new Date());
  if (rec.status === "applied") announce(g.id, 1, null);
  revalidatePath("/admin");
  if (rec.status === "full")
    return {
      result: { kind: "already", guest: await viewOf((await byToken(token))!) },
      totals: await totals(),
    };
  const row = rec.status === "applied" ? rec.row : (await byToken(token))!; // duplicate = a retry of an op we already applied
  return {
    result: { kind: "ok", guest: await viewOf(row), entered: 1 },
    totals: await totals(),
  };
}

/** Validate `count` more people for a party (force = also let in a guest who declined).
 *  Couple: `who` says which spouse(s) enter; they are part of `count`. */
export async function confirmEntry(
  token: string,
  count: number,
  force: boolean,
  opId: string,
  who: Who | null = null,
): Promise<{ result: ScanResult; totals: Totals }> {
  await requireStaff();
  const g = await byToken(token);
  if (!g) return { result: { kind: "unknown" }, totals: await totals() };
  if (g.status === "declined" && !force)
    return {
      result: { kind: "declined", guest: await viewOf(g) },
      totals: await totals(),
    };
  const remaining = g.seats - g.arrived;
  const w = isCouple(g) ? validWho(who) : null;
  // nobody left, or the spouse chosen is already inside (let in on another device meanwhile)
  if (remaining <= 0 || (w && (onlyMissing(g, w) !== w || whoCount(w) > remaining)))
    return {
      result: { kind: "already", guest: await viewOf(g) },
      totals: await totals(),
    };

  const n = w ? whoCount(w) : Math.min(Math.max(Math.trunc(count) || 1, 1), remaining); // couple: exactly the spouse(s) named
  const rec = await record(g.id, n, opId, new Date(), w);
  if (rec.status === "applied") announce(g.id, n, w);
  revalidatePath("/admin");
  if (rec.status === "full")
    return {
      result: { kind: "already", guest: await viewOf((await byToken(token))!) },
      totals: await totals(),
    };
  const row = rec.status === "applied" ? rec.row : (await byToken(token))!;
  return {
    result: { kind: "ok", guest: await viewOf(row), entered: n, who: w },
    totals: await totals(),
  };
}

/** Cancel a mistaken entry. */
export async function undoEntry(
  token: string,
  count: number,
  opId: string,
  who: Who | null = null,
): Promise<Totals> {
  await requireStaff();
  const g = await byToken(token);
  if (g) {
    await record(g.id, -Math.max(Math.trunc(count) || 1, 1), opId, new Date(), isCouple(g) ? validWho(who) : null);
    revalidatePath("/admin");
  }
  return totals();
}

/** Manual lookup when a QR code can't be read. */
export async function searchGuests(query: string): Promise<ScanGuest[]> {
  await requireStaff();
  const clean = String(query)
    .trim()
    .replace(/[%_\\]/g, "")
    .slice(0, 60);
  if (clean.length < 2) return [];
  const term = `%${clean}%`;
  const rows = await db
    .select()
    .from(guests)
    .where(
      or(
        ilike(guests.name, term),
        ilike(guests.phone, term),
        ilike(guests.email, term),
      ),
    )
    .limit(8);
  return Promise.all(rows.map(viewOf));
}

/** Replay the actions recorded while the device was offline. Safe to call twice with the same ops. */
export async function syncOps(
  ops: Op[],
): Promise<{ done: string[]; conflicts: string[]; totals: Totals }> {
  await requireStaff();
  const done: string[] = [];
  const conflicts: string[] = [];
  const list = (Array.isArray(ops) ? ops : [])
    .slice(0, 300)
    .sort((a, b) => String(a?.at).localeCompare(String(b?.at)));
  for (const op of list) {
    try {
      if (typeof op?.id !== "string" || op.id.length > 64) continue;
      if (
        typeof op.token !== "string" ||
        !Number.isInteger(op.delta) ||
        op.delta === 0 ||
        Math.abs(op.delta) > 20
      ) {
        done.push(op.id);
        continue;
      }
      const g = await byToken(op.token);
      if (!g) {
        done.push(op.id);
        continue;
      }
      const at = new Date(op.at);
      const who = isCouple(g) ? validWho(op.who) : null;
      const rec = await record(
        g.id,
        op.delta,
        op.id,
        Number.isNaN(+at) ? new Date() : at,
        who,
      );
      if (rec.status === "full") conflicts.push(g.name); // already fully inside (e.g. scanned on another device meanwhile)
      // entries made offline: still worth telling the waiter if they are recent
      if (rec.status === "applied" && op.delta > 0 && Date.now() - +at < 30 * 60 * 1000) announce(g.id, op.delta, who);
      done.push(op.id);
    } catch {
      /* leave it in the queue: it will be retried at the next sync */
    }
  }
  revalidatePath("/admin");
  return { done, conflicts, totals: await totals() };
}
