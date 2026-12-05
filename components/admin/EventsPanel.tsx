"use client";
import { useState, useTransition } from "react";
import type { EventSetting, Guest } from "@/db/schema";
import { saveEventSettings } from "@/lib/admin-actions";
import { btnGold, field } from "@/lib/admin-ui";
import { EVENT_LABELS } from "@/lib/config";
import { toLocalInput } from "@/lib/event-time";
import { CEREMONY_IDS } from "@/lib/ceremonies";

export type EventDefaults = { startsAt: string; venueFr: string; venueEn: string; addressFr: string; addressEn: string };

const Label = ({ text, children }: { text: string; children: React.ReactNode }) => (
	<label className="block space-y-1.5 text-xs uppercase tracking-[0.15em] text-gold">{text}{children}</label>
);

export function EventsPanel({ guests, settings, defaults }: { guests: Guest[]; settings: EventSetting[]; defaults: Record<string, EventDefaults> }) {
	return (
		<div>
			<p className="mb-6 max-w-2xl text-sm text-cream/60">
				Modifiez ici la date, l&apos;heure et le lieu de chaque cérémonie, le nombre total d&apos;invités et la tenue. Les changements apparaissent tout de suite sur le site et sur les invitations déjà envoyées. Les heures sont à l&apos;heure de Kinshasa.
				Le total d&apos;invités refuse tout ajout qui le dépasse ; laissez-le vide pour ne pas limiter.
			</p>
			<div className="grid gap-5 lg:grid-cols-2">
				{[...CEREMONY_IDS]
					.sort((a, b) => +new Date(settings.find((s) => s.id === a)?.startsAt ?? defaults[a].startsAt) - +new Date(settings.find((s) => s.id === b)?.startsAt ?? defaults[b].startsAt))
					.map((id) => (
						<EventCard key={id} id={id} setting={settings.find((s) => s.id === id)} def={defaults[id]}
							invited={guests.filter((g) => g.events.includes(id) && g.status !== "declined")} />
					))}
			</div>
		</div>
	);
}

function EventCard({ id, setting, def, invited }: { id: string; setting?: EventSetting; def: EventDefaults; invited: Guest[] }) {
	const [when, setWhen] = useState(toLocalInput(setting?.startsAt ?? def.startsAt));
	const [venueFr, setVenueFr] = useState(setting?.venueFr ?? def.venueFr);
	const [venueEn, setVenueEn] = useState(setting?.venueEn ?? def.venueEn);
	const [addressFr, setAddressFr] = useState(setting?.addressFr ?? def.addressFr);
	const [addressEn, setAddressEn] = useState(setting?.addressEn ?? def.addressEn);
	const [capacity, setCapacity] = useState(setting?.capacity ? String(setting.capacity) : "");
	const [dressFr, setDressFr] = useState(setting?.dressCodeFr ?? "");
	const [dressEn, setDressEn] = useState(setting?.dressCodeEn ?? "");
	const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
	const [pending, start] = useTransition();

	const seats = invited.reduce((a, g) => a + g.seats, 0);
	const cap = Number(capacity) > 0 ? Number(capacity) : null;
	const pct = cap ? Math.min(100, (seats / cap) * 100) : 0;

	const save = () =>
		start(async () => {
			const r = await saveEventSettings({ id, capacity: cap, startsAt: when, venueFr, venueEn, addressFr, addressEn, dressCodeFr: dressFr, dressCodeEn: dressEn });
			setMsg(r.ok ? { ok: true, text: "Enregistré ✓" } : { ok: false, text: r.error });
		});

	return (
		<div className="space-y-3 rounded-xl border border-gold/20 bg-surface p-5">
			<h3 className="font-serif text-2xl text-gold-soft">{EVENT_LABELS[id]}</h3>

			<Label text="Date et heure (Kinshasa)">
				<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={field} />
			</Label>
			<div className="grid gap-3 sm:grid-cols-2">
				<Label text="Lieu (français)"><input value={venueFr} onChange={(e) => setVenueFr(e.target.value)} className={field} /></Label>
				<Label text="Lieu (anglais)"><input value={venueEn} onChange={(e) => setVenueEn(e.target.value)} className={field} /></Label>
				<Label text="Adresse (français)"><textarea rows={2} value={addressFr} onChange={(e) => setAddressFr(e.target.value)} className={field} /></Label>
				<Label text="Adresse (anglais)"><textarea rows={2} value={addressEn} onChange={(e) => setAddressEn(e.target.value)} className={field} /></Label>
			</div>

			<div>
				<p className="text-sm text-cream/70">{invited.length} invitation{invited.length > 1 ? "s" : ""} · {seats} place{seats > 1 ? "s" : ""}{cap ? ` sur ${cap}` : ""}</p>
				{cap && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${pct >= 100 ? "bg-ember" : "bg-gold"}`} style={{ width: `${pct}%` }} /></div>}
			</div>
			<Label text="Nombre total d'invités"><input type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="Pas de limite" className={field} /></Label>
			<div className="grid gap-3 sm:grid-cols-2">
				<Label text="Tenue (français)"><input value={dressFr} onChange={(e) => setDressFr(e.target.value)} placeholder="ex. Tenue de ville, tons clairs" className={field} /></Label>
				<Label text="Tenue (anglais)"><input value={dressEn} onChange={(e) => setDressEn(e.target.value)} placeholder="e.g. Smart attire, light tones" className={field} /></Label>
			</div>

			<div className="flex items-center gap-3">
				<button onClick={save} disabled={pending} className={btnGold}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
				{msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-ember"}`}>{msg.text}</p>}
			</div>
		</div>
	);
}