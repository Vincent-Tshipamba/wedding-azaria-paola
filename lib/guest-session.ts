import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { guests } from "@/db/schema";

export const GUEST_COOKIE = "guest_token";

/** The guest who opened the site from their invitation (cookie set by /api/visit/<token>), or null.
 *  Cached per request: the page and getVisibleEvents share one query. */
export const currentGuest = cache(async () => {
  const token = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!token) return null;
  try {
    const [g] = await db
      .select({ id: guests.id, token: guests.token, name: guests.name, events: guests.events, companion: guests.companion, status: guests.status })
      .from(guests)
      .where(eq(guests.token, token.slice(0, 64)))
      .limit(1);
    return g ?? null;
  } catch {
    return null;
  }
});

export type CurrentGuest = NonNullable<Awaited<ReturnType<typeof currentGuest>>>;
