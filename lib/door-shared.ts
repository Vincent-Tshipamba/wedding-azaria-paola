// Couple entries at the door, shared by the server (lib/scan-actions.ts), the offline scanner (lib/door-offline.ts)
// and the screens. A couple can arrive together or one after the other: the door says who is entering.
import { drinkName, drinkRoles, drinksSummary, ROLE_LABELS_FR, type Companion, type DrinkOption } from "@/lib/site-shared";

/** Who of the couple is entering: the invited guest, their spouse, or both. */
export type Who = "guest" | "companion" | "both";
export const WHO = ["guest", "companion", "both"] as const satisfies readonly Who[];

type Couple = { companion?: Companion | null; guestIn?: boolean | null; companionIn?: boolean | null };

export const isCouple = (g: Couple) => !!g.companion && g.companion !== "none";
export const whoCount = (w: Who | null | undefined) => (w === "both" ? 2 : w ? 1 : 0);
export const hasGuest = (w: Who | null | undefined) => w === "guest" || w === "both";
export const hasCompanion = (w: Who | null | undefined) => w === "companion" || w === "both";
export const whoOf = (guest: boolean, companion: boolean): Who | null => (guest && companion ? "both" : guest ? "guest" : companion ? "companion" : null);

/** The spouses still outside (null = both are in). */
export const missing = (g: Couple): Who | null => whoOf(!g.guestIn, !g.companionIn);

/** Keep only the spouses who are still outside. */
export const onlyMissing = (g: Couple, w: Who | null | undefined): Who | null => whoOf(hasGuest(w) && !g.guestIn, hasCompanion(w) && !g.companionIn);

/** "Époux" / "Épouse" for one spouse, "Le couple" for both. */
export function whoLabel(companion: Companion | null | undefined, w: Who): string {
    if (w === "both") return "Le couple";
    const r = drinkRoles(companion ?? "none");
    return ROLE_LABELS_FR[(w === "guest" ? r.guest : r.companion) ?? "you"];
}

/** The drink of the spouse who just entered ("Épouse : Fanta"); everyone's when the whole couple (or a single guest) entered. */
export function whoDrinks(drinks: DrinkOption[], g: { companion: Companion; drink: string | null; companionDrink: string | null }, w: Who | null | undefined): string {
    if (!isCouple(g) || !w || w === "both") return drinksSummary(drinks, g);
    return `${whoLabel(g.companion, w)} : ${drinkName(drinks, w === "guest" ? g.drink : g.companionDrink) || "non choisie"}`;
}
