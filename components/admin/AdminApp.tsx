"use client";
import Link from "next/link";
import { useState } from "react";
import type { EventSetting, Guest, TableRow, Waiter, Zone } from "@/db/schema";
import { logout } from "@/lib/admin-actions";
import { btnGhost, btnGold } from "@/lib/admin-ui";
import type { SiteContent } from "@/lib/site-shared";
import { DrinksPanel } from "./DrinksPanel";
import { EventsPanel, type EventDefaults } from "./EventsPanel";
import { InstallButton } from "./InstallButton";
import { SitePanel } from "./SitePanel";
import { GuestsPanel } from "./GuestsPanel";
import { TablesPanel } from "./TablesPanel";

const TABS = [["guests", "Invités"], ["events", "Événements"], ["tables", "Tables & zones"], ["drinks", "Boissons"], ["site", "Site"]] as const;

export function AdminApp({ guests, tables, settings, defaults, site, siteDefaults, zones, waiters }: {
    guests: Guest[]; tables: TableRow[]; settings: EventSetting[]; defaults: Record<string, EventDefaults>; site: SiteContent; siteDefaults: SiteContent; zones: Zone[]; waiters: Waiter[];
}) {
    const [tab, setTab] = useState<(typeof TABS)[number][0]>("guests");
    const active = guests.filter((g) => g.status !== "declined");
    const sum = (list: Guest[]) => list.reduce((a, g) => a + g.seats, 0);
    const stats: [string, string | number][] = [
        ["Invitations", guests.length],
        ["Places attendues", sum(active)],
        ["Places confirmées", sum(guests.filter((g) => g.status === "confirmed"))],
        ["En attente", guests.filter((g) => g.status === "pending").length],
        ["Placés", `${sum(active.filter((g) => g.tableId))}/${sum(active)}`],
        ["Entrés", `${guests.reduce((a, g) => a + g.arrived, 0)}/${sum(active)}`],
    ];

    return (
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
            <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <p className="font-script text-5xl leading-none text-gold-soft">Azaria &amp; Paola</p>
                    <p className="mt-1 text-xs uppercase tracking-[0.4em] text-gold">Gestion des invités</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <InstallButton />
                    <Link href="/admin/scan" className={btnGhost}>Contrôle d&apos;entrée</Link>
                    <Link href="/admin/service" className={btnGhost}>Écrans serveurs</Link>
                    <Link href="/" className={btnGhost}>Voir le site</Link>
                    <form action={logout}><button className={btnGold}>Se déconnecter</button></form>
                </div>
            </header>

            <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                {stats.map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-gold/20 bg-surface p-4">
                        <p className="font-serif text-4xl text-gold-soft">{value}</p>
                        <p className="text-[11px] uppercase tracking-[0.2em] text-cream/60">{label}</p>
                    </div>
                ))}
            </div>

            <div className="mb-6 flex gap-2 overflow-x-auto border-b border-gold/20">
                {TABS.map(([id, label]) => (
                    <button key={id} onClick={() => setTab(id)} className={`-mb-px border-b-2 px-4 py-2 text-sm transition ${tab === id ? "border-gold text-gold-soft" : "border-transparent text-cream/60 hover:text-cream"}`}>
                        {label}
                    </button>
                ))}
            </div>

            {tab === "guests" && <GuestsPanel guests={guests} tables={tables} settings={settings} drinks={site.drinks} />}
            {tab === "events" && <EventsPanel guests={guests} settings={settings} defaults={defaults} />}
            {tab === "tables" && <TablesPanel guests={guests} tables={tables} zones={zones} waiters={waiters} />}
            {tab === "drinks" && <DrinksPanel guests={active} drinks={site.drinks} />}
            {tab === "site" && <SitePanel site={site} defaults={siteDefaults} />}
        </div>
    );
}
