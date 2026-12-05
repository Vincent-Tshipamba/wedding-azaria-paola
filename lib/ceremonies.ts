// The four ceremonies, by fixed id (guests.events and event_settings.id refer to them). Safe in the browser:
// the ids only. Their dates, venues and the couple's details are in lib/wedding.ts (server only).
export const CEREMONY_IDS = ["customary", "civil", "talk", "party"] as const;
export type CeremonyId = (typeof CEREMONY_IDS)[number];
