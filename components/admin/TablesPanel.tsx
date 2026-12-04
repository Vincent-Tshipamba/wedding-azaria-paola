"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Copy, Eye, MessageCircle, Pencil, Plus, RefreshCw, Trash2, UserPlus, X } from "lucide-react";
import type { Guest, TableRow, Waiter, Zone } from "@/db/schema";
import { deleteTable, saveTable } from "@/lib/admin-actions";
import { btnGhost, btnGold, field } from "@/lib/admin-ui";
import { assignWaiter, deleteWaiter, deleteZone, regenerateWaiterLink, saveWaiter, saveZone } from "@/lib/zone-actions";

type Res = { ok: true } | { ok: false; error: string };
const Label = ({ text, children }: { text: string; children: React.ReactNode }) => (
    <label className="space-y-1.5 text-xs uppercase tracking-[0.15em] text-gold">{text}{children}</label>
);
const seatsOf = (gs: Guest[]) => gs.filter((g) => g.status !== "declined").reduce((a, g) => a + g.seats, 0);

/** Waiters (one zone each), zones (one or more waiters each) and the tables of each zone. */
export function TablesPanel({ guests, tables, zones, waiters }: { guests: Guest[]; tables: TableRow[]; zones: Zone[]; waiters: Waiter[] }) {
    const orphans = tables.filter((t) => !zones.some((z) => z.id === t.zoneId));
    return (
        <div className="space-y-10">
            <WaitersSection waiters={waiters} zones={zones} />
            <section className="space-y-4">
                <div>
                    <h2 className="font-serif text-3xl text-gold-soft">Zones &amp; tables</h2>
                    <p className="mt-1 max-w-2xl text-sm text-cream/60">
                        Chaque zone regroupe des tables et est confiée à un ou plusieurs serveurs (un serveur ne sert qu&apos;une zone). Quand un invité est scanné à
                        l&apos;entrée, les serveurs de la zone de sa table sont prévenus et voient les boissons choisies. Une nouvelle table va dans la première zone si aucune n&apos;est choisie.
                    </p>
                </div>
                <NewZone />
                <NewTable zones={zones} />
                {zones.map((z) => (
                    <ZoneBlock key={z.id} zone={z} zones={zones} waiters={waiters} tables={tables.filter((t) => t.zoneId === z.id)} guests={guests} />
                ))}
                {orphans.length > 0 && (
                    <div className="rounded-xl border border-dashed border-ember/40 p-4">
                        <h3 className="font-serif text-2xl text-ember">Tables sans zone</h3>
                        <p className="mb-3 text-sm text-cream/60">Aucun serveur n&apos;est prévenu pour ces tables : modifiez-les pour choisir une zone.</p>
                        <TableGrid tables={orphans} zones={zones} guests={guests} />
                    </div>
                )}
                {!tables.length && <p className="text-cream/50">Aucune table. Créez la première ci-dessus, puis assignez les invités depuis leur fiche.</p>}
            </section>
        </div>
    );
}

function useAction() {
    const [error, setError] = useState("");
    const [pending, start] = useTransition();
    const run = (fn: () => Promise<Res>, onOk?: () => void) =>
        start(async () => {
            const r = await fn();
            if (r.ok) { setError(""); onOk?.(); } else setError(r.error);
        });
    return { error, pending, run };
}

/* ───────────── Waiters ───────────── */

const accessUrl = (w: Waiter) => `${process.env.NEXT_PUBLIC_APP_URL || window.location.origin}/admin/service/acces/${w.token}`;

function WaitersSection({ waiters, zones }: { waiters: Waiter[]; zones: Zone[] }) {
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [zoneId, setZoneId] = useState<number | null>(null);
    const { error, pending, run } = useAction();
    return (
        <section className="space-y-4">
            <div>
                <h2 className="font-serif text-3xl text-gold-soft">Serveurs</h2>
                <p className="mt-1 max-w-2xl text-sm text-cream/60">
                    Envoyez à chaque serveur son lien personnel : il ouvre son écran « Service » (tables de sa zone, arrivées, boissons) sans mot de passe.
                    « Nouveau lien » désactive l&apos;ancien (téléphone perdu…).
                </p>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); run(() => saveWaiter({ name, phone, zoneId: zoneId ?? zones[0]?.id ?? null }), () => { setName(""); setPhone(""); }); }} className="flex flex-wrap items-end gap-3">
                <Label text="Nom"><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Mireille" className={`${field} w-48`} /></Label>
                <Label text="Téléphone (WhatsApp)"><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+243…" className={`${field} w-44`} /></Label>
                <Label text="Zone"><ZoneSelect value={zoneId ?? zones[0]?.id ?? null} onChange={setZoneId} zones={zones} /></Label>
                <button disabled={pending} className={btnGold}><UserPlus className="size-4" />Ajouter un serveur</button>
                {error && <p role="alert" className="w-full text-sm text-ember">{error}</p>}
            </form>
            <div className="grid gap-3 md:grid-cols-2">
                {waiters.map((w) => <WaiterCard key={w.id} waiter={w} zones={zones} />)}
            </div>
        </section>
    );
}

function WaiterCard({ waiter, zones }: { waiter: Waiter; zones: Zone[] }) {
    const [edit, setEdit] = useState(false);
    const [name, setName] = useState(waiter.name);
    const [phone, setPhone] = useState(waiter.phone ?? "");
    const [copied, setCopied] = useState(false);
    const { error, pending, run } = useAction();
    const zone = zones.find((z) => z.id === waiter.zoneId);
    const share = () => {
        const url = accessUrl(waiter);
        const text = encodeURIComponent(`Bonjour ${waiter.name}, voici votre accès au service du mariage d'Azaria & Paola : ${url}\nOuvrez-le sur votre téléphone, touchez « Activer les alertes » et gardez-le à portée de main pendant la soirée.`);
        return `https://wa.me/${(waiter.phone ?? "").replace(/\D/g, "")}?text=${text}`;
    };
    return (
        <div className="space-y-3 rounded-xl border border-gold/20 bg-surface p-4">
            {edit ? (
                <div className="flex flex-wrap gap-2">
                    <input value={name} onChange={(e) => setName(e.target.value)} className={`${field} w-40 flex-1`} aria-label="Nom" />
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+243…" className={`${field} w-36`} aria-label="Téléphone" />
                    <button aria-label="Enregistrer" disabled={pending} onClick={() => run(() => saveWaiter({ id: waiter.id, name, phone, zoneId: waiter.zoneId }), () => setEdit(false))} className={btnGold}><Check className="size-4" /></button>
                    <button aria-label="Annuler" onClick={() => setEdit(false)} className={btnGhost}><X className="size-4" /></button>
                </div>
            ) : (
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <p className="font-serif text-2xl text-cream">{waiter.name}</p>
                        <p className="text-sm text-cream/60">{waiter.phone || "Pas de téléphone"} · {zone ? zone.name : <span className="text-ember">aucune zone</span>}</p>
                    </div>
                    <div className="flex gap-1">
                        <button aria-label="Modifier" onClick={() => setEdit(true)} className={btnGhost}><Pencil className="size-4" /></button>
                        <button aria-label="Supprimer" disabled={pending} onClick={() => confirm(`Supprimer ${waiter.name} ? Son lien ne fonctionnera plus.`) && run(() => deleteWaiter(waiter.id))} className={btnGhost}><Trash2 className="size-4" /></button>
                    </div>
                </div>
            )}
            <label className="flex items-center gap-2 text-xs uppercase tracking-[0.15em] text-gold">
                Zone
                <ZoneSelect value={waiter.zoneId} zones={zones} disabled={pending} onChange={(zoneId) => run(() => assignWaiter(waiter.id, zoneId))} />
            </label>
            <div className="flex flex-wrap gap-2">
                <Link href={share()} target="_blank" rel="noreferrer" className={btnGhost}><MessageCircle className="size-4" />WhatsApp</Link>
                <button onClick={async () => { await navigator.clipboard.writeText(accessUrl(waiter)); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className={btnGhost}>
                    {copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? "Copié" : "Copier le lien"}
                </button>
                <Link href={`/admin/service?w=${waiter.id}`} className={btnGhost}><Eye className="size-4" />Voir son écran</Link>
                <button disabled={pending} onClick={() => confirm("Créer un nouveau lien ? L'ancien ne fonctionnera plus.") && run(() => regenerateWaiterLink(waiter.id))} className={btnGhost}><RefreshCw className="size-4" />Nouveau lien</button>
            </div>
            {error && <p role="alert" className="text-sm text-ember">{error}</p>}
        </div>
    );
}

/* ───────────── Zones ───────────── */

const ZoneSelect = ({ value, onChange, zones, disabled }: { value: number | null; onChange: (v: number | null) => void; zones: Zone[]; disabled?: boolean }) => (
    <select value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={`${field} w-48 normal-case tracking-normal`}>
        <option value="">Aucune zone</option>
        {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
    </select>
);

function NewZone() {
    const [name, setName] = useState("");
    const { error, pending, run } = useAction();
    return (
        <form onSubmit={(e) => { e.preventDefault(); run(() => saveZone({ name }), () => setName("")); }} className="flex flex-wrap items-end gap-3">
            <Label text="Nouvelle zone"><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Zone 2 — près de la scène" className={`${field} w-64`} /></Label>
            <button disabled={pending} className={btnGhost}><Plus className="size-4" />Ajouter la zone</button>
            {error && <p role="alert" className="w-full text-sm text-ember">{error}</p>}
        </form>
    );
}

function NewTable({ zones }: { zones: Zone[] }) {
    const [name, setName] = useState("");
    const [capacity, setCapacity] = useState(10);
    const [zoneId, setZoneId] = useState<number | null>(null);
    const { error, pending, run } = useAction();
    return (
        <form onSubmit={(e) => { e.preventDefault(); run(() => saveTable({ name, capacity, zoneId: zoneId ?? zones[0]?.id ?? null }), () => setName("")); }} className="flex flex-wrap items-end gap-3">
            <Label text="Nom de la table"><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Table 1" className={`${field} w-56`} /></Label>
            <Label text="Places"><input type="number" min={1} max={50} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`${field} w-24`} /></Label>
            <Label text="Zone">
                <select value={zoneId ?? zones[0]?.id ?? ""} onChange={(e) => setZoneId(Number(e.target.value) || null)} className={`${field} w-48`}>
                    {!zones.length && <option value="">Zone 1 (créée automatiquement)</option>}
                    {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                </select>
            </Label>
            <button disabled={pending} className={btnGold}><Plus className="size-4" />Ajouter une table</button>
            {error && <p role="alert" className="w-full text-sm text-ember">{error}</p>}
        </form>
    );
}

function ZoneBlock({ zone, zones, waiters, tables, guests }: { zone: Zone; zones: Zone[]; waiters: Waiter[]; tables: TableRow[]; guests: Guest[] }) {
    const [edit, setEdit] = useState(false);
    const [name, setName] = useState(zone.name);
    const { error, pending, run } = useAction();
    const team = waiters.filter((w) => w.zoneId === zone.id);
    const others = waiters.filter((w) => w.zoneId !== zone.id);
    const zoneName = (id: number | null) => zones.find((z) => z.id === id)?.name;
    const zoneGuests = guests.filter((g) => tables.some((t) => t.id === g.tableId));
    const expected = seatsOf(zoneGuests);
    const arrived = zoneGuests.reduce((a, g) => a + g.arrived, 0);
    return (
        <div className="space-y-3 rounded-xl border border-gold/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                {edit ? (
                    <div className="flex gap-2">
                        <input value={name} onChange={(e) => setName(e.target.value)} className={`${field} w-56`} aria-label="Nom de la zone" />
                        <button aria-label="Enregistrer" disabled={pending} onClick={() => run(() => saveZone({ id: zone.id, name }), () => setEdit(false))} className={btnGold}><Check className="size-4" /></button>
                        <button aria-label="Annuler" onClick={() => setEdit(false)} className={btnGhost}><X className="size-4" /></button>
                    </div>
                ) : (
                    <h3 className="font-serif text-2xl text-gold-soft">
                        {zone.name} <span className="text-sm text-cream/50">· {tables.length} table{tables.length > 1 ? "s" : ""} · {arrived}/{expected} présents</span>
                    </h3>
                )}
                <div className="flex flex-wrap items-center gap-2">
                    {others.length > 0 && (
                        <select value="" disabled={pending} onChange={(e) => e.target.value && run(() => assignWaiter(Number(e.target.value), zone.id))} className={`${field} w-56`} aria-label="Ajouter un serveur à la zone">
                            <option value="">+ Ajouter un serveur…</option>
                            {others.map((w) => <option key={w.id} value={w.id}>{w.name}{w.zoneId ? ` (quitte ${zoneName(w.zoneId) ?? "sa zone"})` : ""}</option>)}
                        </select>
                    )}
                    <button aria-label="Renommer la zone" onClick={() => setEdit(true)} className={btnGhost}><Pencil className="size-4" /></button>
                    <button aria-label="Supprimer la zone" disabled={pending || tables.length > 0} title={tables.length ? "Déplacez d'abord ses tables" : "Supprimer la zone"}
                        onClick={() => confirm(`Supprimer ${zone.name} ?`) && run(() => deleteZone(zone.id))} className={btnGhost}><Trash2 className="size-4" /></button>
                </div>
            </div>
            {team.length ? (
                <ul className="flex flex-wrap gap-2">
                    {team.map((w) => (
                        <li key={w.id} className="flex items-center gap-1 rounded-full border border-gold/30 bg-gold/10 py-1 pl-3 pr-1 text-sm text-gold-soft">
                            {w.name}
                            <button aria-label={`Retirer ${w.name} de la zone`} disabled={pending} onClick={() => run(() => assignWaiter(w.id, null))} className="rounded-full p-1 text-cream/60 hover:text-cream"><X className="size-3.5" /></button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-sm text-ember">Aucun serveur : personne ne sera prévenu des arrivées de cette zone.</p>
            )}
            {error && <p role="alert" className="text-sm text-ember">{error}</p>}
            <TableGrid tables={tables} zones={zones} guests={guests} />
        </div>
    );
}

/* ───────────── Tables ───────────── */

function TableGrid({ tables, zones, guests }: { tables: TableRow[]; zones: Zone[]; guests: Guest[] }) {
    if (!tables.length) return <p className="text-sm text-cream/50">Aucune table dans cette zone.</p>;
    return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((t) => <TableCard key={t.id} table={t} zones={zones} guests={guests.filter((g) => g.tableId === t.id)} />)}
        </div>
    );
}

function TableCard({ table, zones, guests }: { table: TableRow; zones: Zone[]; guests: Guest[] }) {
    const [edit, setEdit] = useState(false);
    const [name, setName] = useState(table.name);
    const [capacity, setCapacity] = useState(table.capacity);
    const [zoneId, setZoneId] = useState<number | null>(table.zoneId ?? zones[0]?.id ?? null);
    const { error, pending, run } = useAction();
    const used = seatsOf(guests);
    const arrived = guests.reduce((a, g) => a + g.arrived, 0);
    const pct = Math.min(100, (used / table.capacity) * 100);

    return (
        <div className="rounded-xl border border-gold/20 bg-surface p-5">
            {edit ? (
                <div className="space-y-2">
                    <input value={name} onChange={(e) => setName(e.target.value)} className={field} aria-label="Nom" />
                    <input type="number" min={1} max={50} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={field} aria-label="Places" />
                    <select value={zoneId ?? ""} onChange={(e) => setZoneId(Number(e.target.value) || null)} className={field} aria-label="Zone">
                        {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                    </select>
                    {error && <p className="text-xs text-ember">{error}</p>}
                    <div className="flex gap-2">
                        <button aria-label="Enregistrer" disabled={pending} onClick={() => run(() => saveTable({ id: table.id, name, capacity, zoneId }), () => setEdit(false))} className={btnGold}><Check className="size-4" /></button>
                        <button aria-label="Annuler" onClick={() => setEdit(false)} className={btnGhost}><X className="size-4" /></button>
                    </div>
                </div>
            ) : (
                <>
                    <div className="flex items-start justify-between">
                        <h3 className="font-serif text-2xl text-gold-soft">{table.name}</h3>
                        <div className="flex gap-1">
                            <button aria-label="Modifier la table" onClick={() => setEdit(true)} className={btnGhost}><Pencil className="size-4" /></button>
                            <button aria-label="Supprimer la table" disabled={pending || guests.length > 0} title={guests.length > 0 ? "Réassignez d'abord ses invités à une autre table" : "Supprimer la table"} onClick={() => confirm(`Supprimer ${table.name} ?`) && run(() => deleteTable(table.id))} className={btnGhost}><Trash2 className="size-4" /></button>
                        </div>
                    </div>
                    <p className="mt-2 text-sm text-cream/60">{used} / {table.capacity} places{arrived > 0 && ` · ${arrived} présent${arrived > 1 ? "s" : ""}`}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${pct >= 100 ? "bg-ember" : "bg-gold"}`} style={{ width: `${pct}%` }} /></div>
                    {error && <p role="alert" className="mt-2 text-xs text-ember">{error}</p>}
                    <ul className="mt-4 space-y-1 text-sm text-cream/80">
                        {guests.map((g) => <li key={g.id} className={g.status === "declined" ? "line-through opacity-40" : ""}>{g.name}{g.seats > 1 && <span className="text-cream/40"> +{g.seats - 1}</span>}</li>)}
                    </ul>
                </>
            )}
        </div>
    );
}
