// Date helpers shared by server and client. Everything is expressed in Kinshasa time (UTC+1, no daylight saving).
export const KINSHASA = "Africa/Kinshasa";

/** "2027-01-31": the calendar day in Kinshasa. */
export const dayKey = (iso: string | Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: KINSHASA, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** "31 · 01 · 2027" */
export const dotDate = (iso: string | Date) => dayKey(iso).split("-").reverse().join(" · ");

/** Value for <input type="datetime-local">, in Kinshasa time. */
export function toLocalInput(iso: string | Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: KINSHASA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

/** The <input type="datetime-local"> value (Kinshasa time) back to a real instant. */
export function fromLocalInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+01:00`);
  return Number.isNaN(+d) ? null : d;
}

/** "31 janvier 2027", "24 & 31 janvier 2027" or "28 janvier 2027 – 4 février 2027". */
export function dateRange(
  fmt: (iso: string, o: { day: "numeric"; month?: "long"; year?: "numeric" }) => string,
  joined: (v: { first: string; second: string }) => string,
  firstIso: string,
  lastIso: string,
) {
  const full = (iso: string) => fmt(iso, { day: "numeric", month: "long", year: "numeric" });
  if (dayKey(firstIso) === dayKey(lastIso)) return full(lastIso);
  if (dayKey(firstIso).slice(0, 7) === dayKey(lastIso).slice(0, 7)) return joined({ first: fmt(firstIso, { day: "numeric" }), second: full(lastIso) });
  return `${full(firstIso)} – ${full(lastIso)}`;
}