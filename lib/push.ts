import { eq, inArray } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";
import { db } from "@/db";
import { guests, pushSubscriptions, tables, waiters } from "@/db/schema";
import { getSiteContent } from "@/lib/site";
import { isCouple, whoDrinks, whoLabel, type Who } from "@/lib/door-shared";

function vapid() {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) return null; // push not configured: the waiter screen still alerts while open
    return { subject: process.env.VAPID_SUBJECT || "mailto:admin@example.com", publicKey, privateKey };
}

/** A guest was let in at the door: tell the waiters of their table's zone (on every phone they enabled alerts on). */
export async function notifyArrival(guestId: number, count: number, who: Who | null = null) {
    const keys = vapid();
    if (!keys) return;
    const [row] = await db
        .select({ guest: guests, table: tables.name, zoneId: tables.zoneId })
        .from(guests)
        .innerJoin(tables, eq(tables.id, guests.tableId))
        .where(eq(guests.id, guestId))
        .limit(1);
    if (!row?.zoneId) return; // no table, or a table outside any zone

    // every waiter of that zone, on every phone they enabled alerts on
    const subs = await db
        .select({ endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
        .from(pushSubscriptions)
        .innerJoin(waiters, eq(waiters.id, pushSubscriptions.waiterId))
        .where(eq(waiters.zoneId, row.zoneId));
    if (!subs.length) return;
    const { drinks } = await getSiteContent();
    const g = row.guest;
    const one = isCouple(g) && who && who !== "both"; // one spouse of a couple, arriving alone
    const payload = JSON.stringify({
        title: `${one ? `${whoLabel(g.companion, who)} — ` : ""}${g.name} est arrivé·e — ${row.table}`,
        body: [`${count} personne${count > 1 ? "s" : ""} (${g.arrived}/${g.seats})`, whoDrinks(drinks, g, who) || "Boisson non choisie"].join(" · "),
        tag: `arrival-${g.id}-${g.arrived}`,
        url: "/admin/service",
    });

    const gone: string[] = [];
    await Promise.all(
        subs.map((s) =>
            sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { vapidDetails: keys, TTL: 600, urgency: "high" }).catch((e: unknown) => {
                if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) gone.push(s.endpoint); // phone unsubscribed
            }),
        ),
    );
    if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, gone));
}
