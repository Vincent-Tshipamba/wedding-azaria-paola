"use server";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { tables, waiters, zones } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import type { Result } from "@/lib/admin-actions";

const refresh = () => revalidatePath("/admin", "layout"); // admin + the waiters' screens

// ---------- zones ----------
export async function saveZone(input: { id?: number; name: string; waiterId: number | null }): Promise<Result> {
    await requireAdmin();
    const name = String(input.name ?? "").trim().slice(0, 60);
    if (!name) return { ok: false, error: "Le nom de la zone est obligatoire" };
    let waiterId = input.waiterId || null;
    if (waiterId && !(await db.select({ id: waiters.id }).from(waiters).where(eq(waiters.id, waiterId))).length) waiterId = null;
    if (input.id) await db.update(zones).set({ name, waiterId }).where(eq(zones.id, input.id));
    else await db.insert(zones).values({ name, waiterId });
    refresh();
    return { ok: true };
}

export async function deleteZone(id: number): Promise<Result> {
    await requireAdmin();
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(tables).where(eq(tables.zoneId, id));
    if (n > 0) return { ok: false, error: `Cette zone contient ${n} table${n > 1 ? "s" : ""} : déplacez-${n > 1 ? "les" : "la"} d'abord dans une autre zone.` };
    await db.delete(zones).where(eq(zones.id, id));
    refresh();
    return { ok: true };
}

// ---------- waiters ----------
const newToken = () => randomBytes(12).toString("base64url");

export async function saveWaiter(input: { id?: number; name: string; phone: string }): Promise<Result> {
    await requireAdmin();
    const name = String(input.name ?? "").trim().slice(0, 80);
    if (!name) return { ok: false, error: "Le nom est obligatoire" };
    const phone = String(input.phone ?? "").trim().slice(0, 30) || null;
    if (input.id) await db.update(waiters).set({ name, phone }).where(eq(waiters.id, input.id));
    else await db.insert(waiters).values({ name, phone, token: newToken() });
    refresh();
    return { ok: true };
}

/** Their zones become unassigned; their phone is signed out at the next refresh. */
export async function deleteWaiter(id: number): Promise<Result> {
    await requireAdmin();
    await db.delete(waiters).where(eq(waiters.id, id));
    refresh();
    return { ok: true };
}

/** New personal link: the old one stops working (e.g. a lost phone). */
export async function regenerateWaiterLink(id: number): Promise<Result> {
    await requireAdmin();
    await db.update(waiters).set({ token: newToken() }).where(eq(waiters.id, id));
    refresh();
    return { ok: true };
}
