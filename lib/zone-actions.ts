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
export async function saveZone(input: { id?: number; name: string }): Promise<Result> {
    await requireAdmin();
    const name = String(input.name ?? "").trim().slice(0, 60);
    if (!name) return { ok: false, error: "Le nom de la zone est obligatoire" };
    if (input.id) await db.update(zones).set({ name }).where(eq(zones.id, input.id));
    else await db.insert(zones).values({ name });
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

async function existingZone(zoneId: number | null | undefined) {
    if (!zoneId) return null;
    return (await db.select({ id: zones.id }).from(zones).where(eq(zones.id, zoneId))).length ? zoneId : null;
}

export async function saveWaiter(input: { id?: number; name: string; phone: string; zoneId: number | null }): Promise<Result> {
    await requireAdmin();
    const name = String(input.name ?? "").trim().slice(0, 80);
    if (!name) return { ok: false, error: "Le nom est obligatoire" };
    const phone = String(input.phone ?? "").trim().slice(0, 30) || null;
    const zoneId = await existingZone(input.zoneId);
    if (input.id) await db.update(waiters).set({ name, phone, zoneId }).where(eq(waiters.id, input.id));
    else await db.insert(waiters).values({ name, phone, zoneId, token: newToken() });
    refresh();
    return { ok: true };
}

/** Put a waiter in a zone (a waiter serves one zone: this moves them out of their previous one). null = no zone. */
export async function assignWaiter(waiterId: number, zoneId: number | null): Promise<Result> {
    await requireAdmin();
    await db.update(waiters).set({ zoneId: await existingZone(zoneId) }).where(eq(waiters.id, waiterId));
    refresh();
    return { ok: true };
}

/** Their phone is signed out at the next refresh. */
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
