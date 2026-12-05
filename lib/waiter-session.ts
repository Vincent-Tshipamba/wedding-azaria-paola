import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { waiters, type Waiter } from "@/db/schema";
import { getSession } from "@/lib/auth";

/** The waiter signed in on this phone, or (for the admin previewing a waiter's screen) the one asked for. */
export async function resolveWaiter(asId?: number): Promise<Waiter | null> {
    const s = await getSession();
    if (s?.role === "waiter") {
        const [w] = await db.select().from(waiters).where(eq(waiters.id, s.waiterId)).limit(1);
        return w && w.token === s.waiterToken ? w : null; // link regenerated or waiter deleted: signed out
    }
    if (s?.role === "admin" && asId) {
        const [w] = await db.select().from(waiters).where(eq(waiters.id, asId)).limit(1);
        return w ?? null;
    }
    return null;
}
