"use server";
import { and, desc, eq, gt, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { checkins, guests, pushSubscriptions, tables, waiters, zones } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getSiteContent } from "@/lib/site";
import { isCouple, whoDrinks, whoLabel, type Who } from "@/lib/door-shared";
import { drinkName, drinksSummary, type Companion } from "@/lib/site-shared";
import { testPush } from "@/lib/push";
import { resolveWaiter } from "@/lib/waiter-session";

export type BoardGuest = {
    id: number; name: string; seats: number; arrived: number; status: "pending" | "confirmed" | "declined";
    companion: Companion; drinks: string; notes: string | null; at: string | null;
    /** couple: each spouse, whether they are in, and their drink */
    people: { label: string; inside: boolean; drink: string }[];
};
export type BoardTable = { id: number; name: string; capacity: number; guests: BoardGuest[] };
export type BoardZone = { id: number; name: string; tables: BoardTable[] };
/** One entry validated at the door for a guest of this waiter's zone. */
export type Arrival = {
    id: string; at: string; guestId: number; name: string; count: number; table: string; zone: string; drinks: string; seats: number; arrived: number;
    who: string | null; // couple: "Épouse" / "Époux" when one spouse came alone
};
export type Board = { waiter: { id: number; name: string }; team: string[]; zones: BoardZone[]; arrivals: Arrival[] };

/** Everything the waiter's screen shows: their zone, its tables, guests (with drinks) and the latest arrivals. */
export async function getWaiterBoard(asId?: number): Promise<Board | null> {
    const w = await resolveWaiter(asId);
    if (!w) return null;

    const zs = w.zoneId ? await db.select().from(zones).where(eq(zones.id, w.zoneId)) : [];
    const team = w.zoneId
        ? (await db.select({ name: waiters.name }).from(waiters).where(and(eq(waiters.zoneId, w.zoneId), ne(waiters.id, w.id))).orderBy(waiters.name)).map((x) => x.name)
        : [];
    const ts = zs.length ? await db.select().from(tables).where(inArray(tables.zoneId, zs.map((z) => z.id))).orderBy(tables.name) : [];
    const gs = ts.length ? await db.select().from(guests).where(inArray(guests.tableId, ts.map((t) => t.id))).orderBy(guests.name) : [];
    const { drinks } = await getSiteContent();

    const view = (g: (typeof gs)[number]): BoardGuest => ({
        id: g.id, name: g.name, seats: g.seats, arrived: g.arrived, status: g.status, companion: g.companion,
        drinks: drinksSummary(drinks, g), notes: g.notes, at: g.checkedInAt?.toISOString() ?? null,
        people: isCouple(g)
            ? (["guest", "companion"] as const).map((p) => ({
                label: whoLabel(g.companion, p),
                inside: p === "guest" ? g.guestIn : g.companionIn,
                drink: drinkName(drinks, p === "guest" ? g.drink : g.companionDrink),
            }))
            : [],
    });
    const expected = gs.filter((g) => g.status !== "declined" || g.arrived > 0); // a guest who declined but came anyway still shows

    const recent = expected.length
        ? await db
            .select()
            .from(checkins)
            .where(and(inArray(checkins.guestId, expected.map((g) => g.id)), gt(checkins.delta, 0), gt(checkins.at, new Date(Date.now() - 24 * 3600 * 1000))))
            .orderBy(desc(checkins.at))
            .limit(30)
        : [];

    const tableOf = new Map(ts.map((t) => [t.id, t]));
    const zoneOf = new Map(zs.map((z) => [z.id, z]));
    const arrivals: Arrival[] = recent.flatMap((c) => {
        const g = gs.find((x) => x.id === c.guestId);
        const t = g?.tableId ? tableOf.get(g.tableId) : undefined;
        if (!g || !t) return [];
        return [{
            id: c.id, at: c.at.toISOString(), guestId: g.id, name: g.name, count: c.delta, table: t.name,
            zone: (t.zoneId && zoneOf.get(t.zoneId)?.name) || "", drinks: whoDrinks(drinks, g, c.who), seats: g.seats, arrived: g.arrived,
            who: isCouple(g) && c.who && c.who !== "both" ? whoLabel(g.companion, c.who as Who) : null,
        }];
    });

    return {
        waiter: { id: w.id, name: w.name },
        team,
        zones: zs.map((z) => ({
            id: z.id,
            name: z.name,
            tables: ts
                .filter((t) => t.zoneId === z.id)
                .map((t) => ({ id: t.id, name: t.name, capacity: t.capacity, guests: expected.filter((g) => g.tableId === t.id).map(view) })),
        })),
        arrivals,
    };
}

/** This phone accepted push notifications: remember it for the signed-in waiter (not for the admin's preview). */
export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<{ ok: boolean; error?: string }> {
    const s = await getSession();
    const w = s?.role === "waiter" ? await resolveWaiter() : null;
    if (!w) return { ok: false, error: "Session expirée : rouvrez votre lien personnel." };
    const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint.slice(0, 1000) : "";
    const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh.slice(0, 200) : "";
    const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth.slice(0, 100) : "";
    if (!endpoint.startsWith("https://") || !p256dh || !auth) return { ok: false, error: "Abonnement reçu incomplet." };
    await db
        .insert(pushSubscriptions)
        .values({ endpoint, waiterId: w.id, p256dh, auth })
        .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { waiterId: w.id, p256dh, auth } });
    return { ok: true };
}

/** "Tester": sends a notification to every phone of the signed-in waiter. */
export async function sendTestPush(): Promise<{ sent: number; total: number; error: string | null }> {
    const s = await getSession();
    const w = s?.role === "waiter" ? await resolveWaiter() : null;
    if (!w) return { sent: 0, total: 0, error: "Session expirée : rouvrez votre lien personnel." };
    return testPush(w.id);
}
