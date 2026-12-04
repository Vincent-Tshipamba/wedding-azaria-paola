"use client";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { Guest } from "@/db/schema";
import { resetSiteContent, saveSiteContent } from "@/lib/content-actions";
import { btnGhost, btnGold, field } from "@/lib/admin-ui";
import { drinkName, type DrinkOption } from "@/lib/site-shared";

/** Drinks tab: how many people chose each drink, and the list guests can choose from. */
export function DrinksPanel({ guests, drinks }: { guests: Guest[]; drinks: DrinkOption[] }) {
    return (
        <div className="grid gap-8 lg:grid-cols-2">
            <DrinkStats guests={guests} drinks={drinks} />
            <DrinkList initial={drinks} />
        </div>
    );
}

function DrinkStats({ guests, drinks }: { guests: Guest[]; drinks: DrinkOption[] }) {
    const counts = new Map<string, number>();
    let unknown = 0;
    for (const g of guests) {
        // one drink per person: the guest's and, for a couple, the spouse's; other seats are "not chosen yet"
        const chosen = [g.drink, g.companion !== "none" ? g.companionDrink : null].filter((d): d is string => !!d);
        for (const d of chosen) counts.set(d, (counts.get(d) ?? 0) + 1);
        unknown += Math.max(0, g.seats - chosen.length);
    }
    const listed = drinks.map((d): [string, number] => [d.fr, counts.get(d.key) ?? 0]);
    const removed = [...counts].filter(([k]) => !drinks.some((d) => d.key === k)).map(([k, n]): [string, number] => [`${drinkName(drinks, k)} (retirée de la liste)`, n]);
    const rows: [string, number][] = [...listed, ...removed, ["Pas encore choisi", unknown]];
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return (
        <div className="space-y-3">
            <h3 className="font-serif text-2xl text-gold-soft">Choix des invités</h3>
            <p className="text-sm text-cream/60">Nombre de personnes par boisson (invités déclinés exclus).</p>
            {rows.map(([name, n]) => (
                <div key={name}>
                    <div className="mb-1 flex justify-between text-sm"><span>{name}</span><span className="text-gold-soft">{n}</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-linear-to-r from-crimson to-gold" style={{ width: `${(n / max) * 100}%` }} /></div>
                </div>
            ))}
        </div>
    );
}

function DrinkList({ initial }: { initial: DrinkOption[] }) {
    const [list, setList] = useState(initial);
    const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const [pending, start] = useTransition();
    const set = (i: number, d: DrinkOption) => setList(list.map((x, j) => (j === i ? d : x)));
    const move = (i: number, d: -1 | 1) => { const next = [...list]; [next[i], next[i + d]] = [next[i + d], next[i]]; setList(next); };
    const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, reload = false) =>
        start(async () => {
            const r = await fn();
            setMsg(r.ok ? { ok: true, text: "Enregistré ✓" } : { ok: false, text: r.error });
            if (r.ok && reload) location.reload();
        });

    return (
        <div className="space-y-3 rounded-xl border border-gold/20 bg-surface p-5">
            <h3 className="font-serif text-2xl text-gold-soft">Boissons proposées</h3>
            <p className="text-sm text-cream/60">
                La liste proposée aux invités quand ils confirment. Le nom anglais peut rester vide (ex. les marques).
                Retirer une boisson ne change pas le choix des invités qui l&apos;ont déjà prise.
            </p>
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-[11px] uppercase tracking-[0.15em] text-gold"><span>Français</span><span>Anglais</span><span /></div>
            {list.map((d, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                    <input value={d.fr} onChange={(e) => set(i, { ...d, fr: e.target.value, en: d.en === d.fr ? e.target.value : d.en })} className={field} aria-label="Nom en français" />
                    <input value={d.en === d.fr ? "" : d.en} placeholder={d.fr} onChange={(e) => set(i, { ...d, en: e.target.value })} className={field} aria-label="Nom en anglais" />
                    <div className="flex">
                        <button type="button" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)} className="p-1.5 text-gold disabled:opacity-30"><ArrowUp className="size-4" /></button>
                        <button type="button" aria-label="Descendre" disabled={i === list.length - 1} onClick={() => move(i, 1)} className="p-1.5 text-gold disabled:opacity-30"><ArrowDown className="size-4" /></button>
                        <button type="button" aria-label="Retirer" onClick={() => setList(list.filter((_, j) => j !== i))} className="p-1.5 text-ember"><Trash2 className="size-4" /></button>
                    </div>
                </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-2">
                <button type="button" onClick={() => setList([...list, { key: "", fr: "", en: "" }])} className={btnGhost}><Plus className="size-4" />Ajouter</button>
                <button type="button" disabled={pending} onClick={() => run(() => saveSiteContent("drinks", list.map((d) => ({ ...d, en: d.en || d.fr }))))} className={btnGold}>{pending ? "Enregistrement…" : "Enregistrer la liste"}</button>
                <button type="button" disabled={pending} onClick={() => confirm("Remettre la liste d'origine ?") && run(() => resetSiteContent("drinks"), true)} className={btnGhost}><RotateCcw className="size-4" />Par défaut</button>
            </div>
            {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-ember"}`}>{msg.text}</p>}
        </div>
    );
}
