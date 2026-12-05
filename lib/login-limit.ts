import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { loginFailures } from "@/db/schema";

// Stops password guessing on /admin/login: after MAX wrong passwords from one address in WINDOW, that address must wait.
// Per address only (no global lock): someone guessing from many addresses can't lock the organisers out on the wedding day.
// If the table is missing or the database fails, sign-in still works (the check is skipped): it never locks the admin out.
const WINDOW_MS = 15 * 60 * 1000;
const MAX = 10;

/** The visitor's address. On Vercel, x-real-ip / x-forwarded-for are set by Vercel itself (a client can't fake them). */
export async function clientIp(): Promise<string> {
    const h = await headers();
    return (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "local").trim().slice(0, 64);
}

/** Minutes to wait before trying again (0 = may try now). */
export async function loginWait(ip: string): Promise<number> {
    try {
        const since = new Date(Date.now() - WINDOW_MS);
        const [r] = await db
            .select({ n: sql<number>`count(*)::int`, first: sql<Date | null>`min(${loginFailures.at})` })
            .from(loginFailures)
            .where(and(eq(loginFailures.ip, ip), gt(loginFailures.at, since)));
        if (!r || r.n < MAX || !r.first) return 0;
        return Math.max(1, Math.ceil((+new Date(r.first) + WINDOW_MS - Date.now()) / 60000));
    } catch {
        return 0;
    }
}

export async function recordLoginFailure(ip: string) {
    try {
        await db.insert(loginFailures).values({ ip });
        await db.delete(loginFailures).where(lt(loginFailures.at, new Date(Date.now() - 24 * 3600 * 1000)));
    } catch {
        /* best effort */
    }
}

export async function clearLoginFailures(ip: string) {
    try {
        await db.delete(loginFailures).where(eq(loginFailures.ip, ip));
    } catch {
        /* best effort */
    }
}
