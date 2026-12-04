import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { guests } from "@/db/schema";
import { GUEST_COOKIE } from "@/lib/guest-session";

// The invitation's "Meet the couple" button points here: it recognises the guest, remembers them
// in a cookie, then sends them to the main site, which then shows only THEIR ceremonies.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const locale = new URL(req.url).searchParams.get("locale") === "en" ? "en" : "fr";
  const [g] = await db.select({ id: guests.id }).from(guests).where(eq(guests.token, token.slice(0, 64))).limit(1);

  const res = NextResponse.redirect(new URL(`/${locale}`, req.url));
  if (g) {
    res.cookies.set(GUEST_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 90 });
  }
  return res;
}