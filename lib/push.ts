import "server-only";
import { eq, inArray, type SQL } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";
import { db } from "@/db";
import { guests, pushSubscriptions, tables, waiters } from "@/db/schema";
import { getSiteContent } from "@/lib/site";
import { isCouple, whoDrinks, whoLabel, type Who } from "@/lib/door-shared";

// Read when the server runs (not baked in at build time): setting the keys on the host only needs a restart.
const env = (name: string) => process.env[name] ?? "";

function vapid() {
    const publicKey = env("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
    const privateKey = env("VAPID_PRIVATE_KEY");
    if (!publicKey || !privateKey) return null; // push not configured: the waiter screen still alerts while open
    return { subject: env("VAPID_SUBJECT") || "mailto:admin@example.com", publicKey, privateKey };
}

/** The key the waiters' phones subscribe with ("" = push not configured on the server). */
export const pushPublicKey = () => vapid()?.publicKey ?? "";

type Payload = { title: string; body: string; tag: string; url: string };

/** Send to every phone of the waiters matched by `where`. Returns how many phones got it, and the first error. */
async function sendToWaiters(where: SQL, payload: Payload): Promise<{ sent: number; total: number; error: string | null }> {
    const keys = vapid();
    if (!keys) return { sent: 0, total: 0, error: "Clés VAPID absentes sur le serveur" };
    const subs = await db
        .select({ endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
        .from(pushSubscriptions)
        .innerJoin(waiters, eq(waiters.id, pushSubscriptions.waiterId))
        .where(where);
    const body = JSON.stringify(payload);
    const gone: string[] = [];
    let sent = 0;
    let error: string | null = null;
    await Promise.all(
        subs.map((s) =>
            sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { vapidDetails: keys, TTL: 600, urgency: "high" })
                .then(() => { sent++; })
                .catch((e: unknown) => {
                    if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) gone.push(s.endpoint); // phone unsubscribed
                    else error ??= (e instanceof WebPushError ? `${e.statusCode} ${e.body || e.message}` : String(e)).slice(0, 200);
                }),
        ),
    );
    if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, gone));
    return { sent, total: subs.length, error };
}

/** A guest was let in at the door: tell the waiters of their table's zone (on every phone they enabled alerts on). */
export async function notifyArrival(guestId: number, count: number, who: Who | null = null) {
    if (!vapid()) return;
    const [row] = await db
        .select({ guest: guests, table: tables.name, zoneId: tables.zoneId })
        .from(guests)
        .innerJoin(tables, eq(tables.id, guests.tableId))
        .where(eq(guests.id, guestId))
        .limit(1);
    if (!row?.zoneId) return; // no table, or a table outside any zone

    const { drinks } = await getSiteContent();
    const g = row.guest;
    const one = isCouple(g) && who && who !== "both"; // one spouse of a couple, arriving alone
    await sendToWaiters(eq(waiters.zoneId, row.zoneId), {
        title: `${one ? `${whoLabel(g.companion, who)} — ` : ""}${g.name} est arrivé·e — ${row.table}`,
        body: [`${count} personne${count > 1 ? "s" : ""} (${g.arrived}/${g.seats})`, whoDrinks(drinks, g, who) || "Boisson non choisie"].join(" · "),
        tag: `arrival-${g.id}-${g.arrived}`,
        url: "/admin/service",
    });
}

/** "Tester" on the waiter screen: a notification to every phone of this waiter. */
export function testPush(waiterId: number) {
    return sendToWaiters(eq(waiters.id, waiterId), {
        title: "Test réussi ✓",
        body: "Les arrivées de votre zone s'afficheront ainsi, même écran verrouillé.",
        tag: `test-${Date.now()}`,
        url: "/admin/service",
    });
}
