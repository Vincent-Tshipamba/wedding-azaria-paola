"use server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { guests } from "@/db/schema";
import { getSiteContent } from "@/lib/site";

// Public action: the unguessable invitation token is the credential.
// Confirming requires a drink for the guest and, for a couple, one for the spouse too.
export async function submitRsvp(token: string, attending: boolean, drink: string, companionDrink: string): Promise<{ ok: boolean; error?: "drink" }> {
  if (typeof token !== "string" || token.length < 8 || token.length > 64) return { ok: false };
  const [g] = await db.select({ companion: guests.companion }).from(guests).where(eq(guests.token, token)).limit(1);
  if (!g) return { ok: false };

  if (!attending) {
    await db.update(guests).set({ status: "declined" }).where(eq(guests.token, token));
    return { ok: true };
  }
  const { drinks } = await getSiteContent();
  const valid = (d: unknown): d is string => typeof d === "string" && drinks.some((x) => x.key === d);
  const couple = g.companion !== "none";
  if (!valid(drink) || (couple && !valid(companionDrink))) return { ok: false, error: "drink" };

  await db
    .update(guests)
    .set({ status: "confirmed", drink, companionDrink: couple ? companionDrink : null })
    .where(eq(guests.token, token));
  return { ok: true };
}
