import "server-only";
import { timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE = "admin_session";
// scanner = door staff: can only use /admin/scan. waiter = can only use /admin/service (signed in by their personal link).
export type Role = "admin" | "scanner" | "waiter";
export type Session = { role: "admin" | "scanner" } | { role: "waiter"; waiterId: number; waiterToken: string };

function secret() {
  const s = process.env.AUTH_SECRET ?? "";
  if (s.length < 16)
    throw new Error(
      "AUTH_SECRET must be set (16+ characters). See .env.example",
    );
  return new TextEncoder().encode(s);
}

function same(input: string, expected: string) {
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return expected.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

/** Which role does this password unlock? (SCANNER_PASSWORD is optional.) */
export function roleForPassword(input: string): "admin" | "scanner" | null {
  if (same(input, process.env.ADMIN_PASSWORD ?? "")) return "admin";
  if (same(input, process.env.SCANNER_PASSWORD ?? "")) return "scanner";
  return null;
}

export async function createSession(role: "admin" | "scanner", waiter?: never): Promise<void>;
export async function createSession(role: "waiter", waiter: { id: number; token: string }): Promise<void>;
export async function createSession(role: Role, waiter?: { id: number; token: string }) {
  // The waiter's link token is kept in the session: regenerating the link (or deleting the waiter) signs them out.
  const claims = role === "waiter" && waiter ? { role, wid: waiter.id, wt: waiter.token } : { role };
  // waiters often get their link well before the wedding; "Nouveau lien" still signs them out at any time
  const days = role === "waiter" ? 60 : 7;
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(`${days}d`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * days,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.role === "admin" || payload.role === "scanner") return { role: payload.role };
    if (payload.role === "waiter" && typeof payload.wid === "number" && typeof payload.wt === "string")
      return { role: "waiter", waiterId: payload.wid, waiterToken: payload.wt };
    return null;
  } catch {
    return null;
  }
}

export async function getRole(): Promise<Role | null> {
  return (await getSession())?.role ?? null;
}

export async function isAdmin() {
  return (await getRole()) === "admin";
}

/** Admin-only pages and actions. Door staff are sent to the scanner. */
export async function requireAdmin() {
  const role = await getRole();
  if (role === "admin") return;
  redirect(role === "scanner" ? "/admin/scan" : role === "waiter" ? "/admin/service" : "/admin/login?next=/admin");
}

/** Scanner page and actions: admin or door staff. */
export async function requireStaff(): Promise<"admin" | "scanner"> {
  const role = await getRole();
  if (!role) redirect("/admin/login?next=/admin/scan");
  if (role === "waiter") redirect("/admin/service");
  return role;
}
