import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { waiters } from "@/db/schema";
import { createSession, getRole } from "@/lib/auth";

// A waiter's personal link: signs this phone in as that waiter, then opens their service screen.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    const [w] = await db.select({ id: waiters.id, token: waiters.token }).from(waiters).where(eq(waiters.token, token.slice(0, 64))).limit(1);
    if (!w) return NextResponse.redirect(new URL("/admin/service?lien=invalide", req.url));

    // The admin testing a link on their own phone keeps their admin session and just previews the waiter's screen.
    if ((await getRole()) === "admin") return NextResponse.redirect(new URL(`/admin/service?w=${w.id}`, req.url));

    await createSession("waiter", w);
    return NextResponse.redirect(new URL("/admin/service", req.url));
}
