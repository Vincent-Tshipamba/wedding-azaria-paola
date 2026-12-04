"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, CheckCircle2, Circle, CircleDot, GlassWater, WifiOff, X } from "lucide-react";
import { btnGhost, btnGold } from "@/lib/admin-ui";
import { getWaiterBoard, savePushSubscription, sendTestPush, type Arrival, type Board, type BoardGuest } from "@/lib/waiter-actions";
import { cn } from "@/lib/utils";
import { InstallButton } from "./InstallButton";

const POLL_MS = 5000;
const time = (iso: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Kinshasa", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

let audio: AudioContext | undefined;
function chime() {
    try {
        audio ??= new AudioContext();
        const now = audio.currentTime;
        [880, 1320].forEach((f, i) => {
            const o = audio!.createOscillator();
            const g = audio!.createGain();
            o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, now + i * 0.18);
            g.gain.exponentialRampToValueAtTime(0.3, now + i * 0.18 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.35);
            o.connect(g).connect(audio!.destination);
            o.start(now + i * 0.18);
            o.stop(now + i * 0.18 + 0.4);
        });
    } catch { /* no sound available */ }
}

/** System notification while the screen is in the background (the push notifications cover a locked phone). */
async function systemNotify(a: Arrival) {
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.visibilityState === "visible") return;
    const title = `${a.who ? `${a.who} — ` : ""}${a.name} est arrivé·e — ${a.table}`;
    const body = [`${plural(a.count, "personne")}`, a.drinks].filter(Boolean).join(" · ");
    try {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) await reg.showNotification(title, { body, tag: a.id, data: { url: "/admin/service" } });
        else new Notification(title, { body, tag: a.id });
    } catch { /* not allowed on this device */ }
}

function keyBytes(base64url: string) {
    const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;

type PushState =
    | { s: "on" }
    | { s: "denied" | "insecure" | "ios-browser" | "no-api" | "not-configured" }
    | { s: "error"; detail: string };

/** What prevents push notifications on this phone, before even asking (null = nothing). */
function pushBlocker(key: string): PushState | null {
    if (!window.isSecureContext) return { s: "insecure" };
    if (isIos() && !standalone()) return { s: "ios-browser" }; // iPhone: only the app added to the home screen can receive them
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return { s: "no-api" };
    if (!key) return { s: "not-configured" };
    return null;
}

/** Ask for the permission. Must be called straight from the tap, before any await: iPhone and Firefox ignore a later request. */
function askPermission(): Promise<NotificationPermission> {
    if (typeof Notification === "undefined") return Promise.resolve("denied");
    if (Notification.permission !== "default") return Promise.resolve(Notification.permission);
    return new Promise((resolve) => {
        const p = Notification.requestPermission(resolve); // older Safari only supports the callback
        p?.then(resolve, () => resolve("denied"));
    });
}

function timeout<T>(p: Promise<T>, ms: number, what: string) {
    return Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(what)), ms))]);
}

/** Subscribe this phone to push (permission already granted) and save it for the signed-in waiter. */
async function subscribePush(key: string): Promise<PushState> {
    try {
        const reg = await timeout(
            (async () => { if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("/sw.js"); return navigator.serviceWorker.ready; })(),
            15000, "le service worker ne démarre pas",
        );
        const appKey = keyBytes(key);
        let sub = await reg.pushManager.getSubscription();
        if (sub && !sameKey(sub.options.applicationServerKey, appKey)) { await sub.unsubscribe(); sub = null; } // keys changed on the server
        sub ??= await timeout(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey }), 20000, "pas de réponse du service de notifications");
        const saved = await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } });
        return saved.ok ? { s: "on" } : { s: "error", detail: saved.error ?? "enregistrement refusé" };
    } catch (e) {
        const err = e as Error;
        // e.g. AbortError "push service not available": phones without Google services (some Huawei…), or a browser with push disabled
        return { s: "error", detail: `${err?.name && err.name !== "Error" ? `${err.name} : ` : ""}${err?.message || String(e)}` };
    }
}

const PUSH_HELP: Record<Exclude<PushState["s"], "on">, string> = {
    denied: "Notifications bloquées. Android (Chrome) : touchez le cadenas ou ⋮ → Paramètres du site → Notifications → Autoriser, puis réessayez. iPhone : Réglages → Notifications → A&P Service.",
    insecure: "Cette page n'est pas en HTTPS : les notifications et l'installation sont impossibles. Ouvrez le lien du site en https://.",
    "ios-browser": "Sur iPhone, les notifications ne marchent que depuis l'app : touchez Partager → « Sur l'écran d'accueil », ouvrez A&P Service depuis l'écran d'accueil, puis « Activer les alertes ».",
    "no-api": "Ce navigateur ne gère pas les notifications. Ouvrez le lien dans Chrome (Android) ou Safari (iPhone).",
    "not-configured": "Notifications non configurées sur le serveur (clés VAPID manquantes) : prévenez l'organisation.",
    error: "Impossible d'activer les notifications sur ce téléphone.",
};

export function WaiterApp({ initial, asId, pushKey }: { initial: Board; asId?: number; pushKey: string }) {
    const [board, setBoard] = useState(initial);
    const [offline, setOffline] = useState(false);
    const [toasts, setToasts] = useState<Arrival[]>([]);
    const [alerts, setAlerts] = useState(false);
    const [push, setPush] = useState<PushState | null>(null);
    // const [test, setTest] = useState("");
    const seen = useRef(new Set(initial.arrivals.map((a) => a.id)));

    const refresh = useCallback(async () => {
        try {
            const next = await getWaiterBoard(asId);
            if (!next) return location.reload(); // signed out (link regenerated): show the notice
            setOffline(false);
            const fresh = next.arrivals.filter((a) => !seen.current.has(a.id)); // newest first
            fresh.forEach((a) => seen.current.add(a.id));
            if (fresh.length) {
                setToasts((t) => [...fresh, ...t].slice(0, 4));
                chime();
                navigator.vibrate?.([250, 120, 250]);
                fresh.forEach((a) => void systemNotify(a));
            }
            setBoard(next);
        } catch {
            setOffline(true);
        }
    }, [asId]);

    useEffect(() => {
        const id = setInterval(refresh, POLL_MS);
        const onVisible = () => document.visibilityState === "visible" && refresh();
        document.addEventListener("visibilitychange", onVisible);
        return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
    }, [refresh]);

    // Toasts disappear by themselves after 30 s.
    useEffect(() => {
        if (!toasts.length) return;
        const id = setTimeout(() => setToasts((t) => t.slice(0, -1)), 30_000);
        return () => clearTimeout(id);
    }, [toasts]);

    // Permission already given earlier: renew this phone's subscription silently (new link, new keys…).
    useEffect(() => {
        if (asId || pushBlocker(pushKey) || Notification.permission !== "granted") return;
        let live = true;
        void subscribePush(pushKey).then((r) => { if (live) setPush(r); });
        return () => { live = false; };
    }, [asId, pushKey]);

    const enableAlerts = async () => {
        chime(); // a tap is needed before a phone lets the page play sound
        setAlerts(true);
        if (asId) return; // admin preview: never register the admin's phone as the waiter's
        const blocked = pushBlocker(pushKey);
        if (blocked?.s === "insecure" || blocked?.s === "ios-browser" || blocked?.s === "no-api") return setPush(blocked);
        const permission = await askPermission(); // first thing after the tap
        if (permission !== "granted") return setPush({ s: "denied" });
        if (blocked) return setPush(blocked); // keys missing: the permission still lets the page notify while in the background
        setPush(await subscribePush(pushKey));
    };

    // const sendTest = async () => {
    //     setTest("Envoi…");
    //     try {
    //         const r = await sendTestPush();
    //         setTest(r.sent ? `Envoyée à ${r.sent} téléphone${r.sent > 1 ? "s" : ""}. Rien reçu ? Vérifiez que les notifications de l'app ne sont pas coupées dans les réglages du téléphone.`
    //             : r.error ? `Échec : ${r.error}` : "Aucun téléphone enregistré : touchez « Activer les alertes ».");
    //     } catch {
    //         setTest("Échec : pas de connexion.");
    //     }
    // };

    const all = board.zones.flatMap((z) => z.tables.flatMap((t) => t.guests));
    const expected = all.filter((g) => g.status !== "declined").reduce((n, g) => n + g.seats, 0);
    const arrived = all.reduce((n, g) => n + g.arrived, 0);
    const tableCount = board.zones.reduce((n, z) => n + z.tables.length, 0);

    return (
        <div className="mx-auto max-w-3xl px-4 pb-16 pt-6">
            {asId && (
                <p className="mb-4 rounded-lg border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-gold-soft">
                    Aperçu administrateur de l&apos;écran de {board.waiter.name}. <Link href="/admin" className="underline">Retour</Link>
                </p>
            )}
            <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <p className="text-xs uppercase tracking-[0.35em] text-gold">Service</p>
                    <h1 className="font-script text-5xl leading-tight text-gold-soft">{board.waiter.name}</h1>
                    <p className="text-sm text-cream/60">
                        {board.zones.map((z) => z.name).join(" · ") || "Aucune zone assignée"}
                        {board.team.length > 0 && ` · avec ${board.team.join(", ")}`}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {!asId && <InstallButton />}
                    <button onClick={enableAlerts} className={alerts ? btnGhost : btnGold}>
                        {alerts ? <BellRing className="size-4" /> : <Bell className="size-4" />}
                        {alerts ? "Alertes activées" : "Activer les alertes"}
                    </button>
                </div>
            </header>

            {/* {push?.s === "on" && (
                <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-emerald-300">
                    <span>Notifications activées : vous serez prévenu·e même écran verrouillé.</span>
                    <button onClick={sendTest} className="text-xs text-gold underline-offset-4 hover:underline">Envoyer une notification test</button>
                    {test && <p className="w-full text-xs text-cream/70">{test}</p>}
                </div>
            )} */}
            {push && push.s !== "on" && (
                <div role="status" className="mb-4 space-y-1 rounded-lg border border-gold/30 bg-gold/10 px-3 py-2 text-sm text-gold-soft">
                    <p>{PUSH_HELP[push.s]}</p>
                    {push.s === "error" && <p className="text-xs text-cream/60">Détail : {push.detail}</p>}
                    <p className="text-xs text-cream/60">En attendant, gardez cet écran ouvert : chaque arrivée sonne et vibre.</p>
                </div>
            )}
            {offline && <p className="mb-4 flex items-center gap-2 rounded-lg bg-ember/15 px-3 py-2 text-sm text-ember"><WifiOff className="size-4" />Pas de connexion, nouvelle tentative…</p>}

            <div className="mb-6 grid grid-cols-3 gap-3 text-center">
                {[["Présents", `${arrived}/${expected}`], ["Tables", tableCount], ["Invitations", all.length]].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-gold/20 bg-surface p-3">
                        <p className="font-serif text-3xl text-gold-soft">{value}</p>
                        <p className="text-[11px] uppercase tracking-[0.2em] text-cream/60">{label}</p>
                    </div>
                ))}
            </div>

            {/* new arrivals, newest first */}
            <div aria-live="polite" className="fixed inset-x-0 top-3 z-50 mx-auto flex max-w-md flex-col gap-2 px-3">
                {toasts.map((a) => (
                    <div key={a.id} className="animate-in slide-in-from-top-4 rounded-2xl border border-gold bg-night/95 p-4 shadow-[0_10px_40px_rgba(179,18,31,.45)] backdrop-blur">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-xs uppercase tracking-[0.25em] text-gold">Arrivée · {a.table}</p>
                                <p className="font-serif text-2xl text-cream">{a.name}</p>
                                {a.who && <p className="text-sm font-medium text-gold-soft">{a.who} (seul·e pour l&apos;instant)</p>}
                                <p className="text-sm text-cream/70">{plural(a.count, "personne")} · {a.arrived}/{a.seats} présent{a.arrived > 1 ? "s" : ""}</p>
                                {a.drinks && <p className="mt-1 flex items-center gap-1.5 text-sm text-gold-soft"><GlassWater className="size-4 shrink-0" />{a.drinks}</p>}
                            </div>
                            <button aria-label="Fermer" onClick={() => setToasts((t) => t.filter((x) => x.id !== a.id))} className="p-1 text-cream/60"><X className="size-5" /></button>
                        </div>
                    </div>
                ))}
            </div>

            {board.arrivals.length > 0 && (
                <section className="mb-8">
                    <h2 className="mb-2 text-xs uppercase tracking-[0.3em] text-gold">Dernières arrivées</h2>
                    <ul className="divide-y divide-gold/10 rounded-xl border border-gold/20 bg-surface">
                        {board.arrivals.slice(0, 6).map((a) => (
                            <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                                <span className="w-12 shrink-0 tabular-nums text-cream/50">{time(a.at)}</span>
                                <span className="min-w-0 flex-1 truncate text-cream">{a.who && <span className="text-gold-soft">{a.who} · </span>}{a.name} <span className="text-cream/50">· {a.table}</span></span>
                                <span className="shrink-0 text-xs text-gold-soft">+{a.count}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {board.zones.map((z) => (
                <section key={z.id} className="mb-8">
                    <h2 className="mb-3 font-serif text-3xl text-gold-soft">{z.name}</h2>
                    {!z.tables.length && <p className="text-sm text-cream/50">Aucune table dans cette zone.</p>}
                    <div className="grid gap-4 sm:grid-cols-2">
                        {z.tables.map((t) => {
                            const exp = t.guests.filter((g) => g.status !== "declined").reduce((n, g) => n + g.seats, 0);
                            const inside = t.guests.reduce((n, g) => n + g.arrived, 0);
                            const full = exp > 0 && inside >= exp;
                            return (
                                <div key={t.id} className={cn("rounded-xl border bg-surface p-4", full ? "border-emerald-400/50" : "border-gold/20")}>
                                    <div className="mb-3 flex items-baseline justify-between">
                                        <h3 className="font-serif text-2xl text-cream">{t.name}</h3>
                                        <span className={cn("text-sm", full ? "text-emerald-300" : "text-cream/60")}>{full ? "Tout le monde est là ✓" : `${inside}/${exp} présents`}</span>
                                    </div>
                                    <ul className="space-y-2.5">
                                        {t.guests.map((g) => <GuestRow key={g.id} g={g} />)}
                                        {!t.guests.length && <li className="text-sm text-cream/40">Aucun invité placé.</li>}
                                    </ul>
                                </div>
                            );
                        })}
                    </div>
                </section>
            ))}
            {!board.zones.length && <p className="text-center text-cream/60">Aucune zone ne vous est encore assignée. L&apos;organisation vous en attribuera une.</p>}
        </div>
    );
}

function GuestRow({ g }: { g: BoardGuest }) {
    const all = g.arrived >= g.seats;
    const Icon = all ? CheckCircle2 : g.arrived > 0 ? CircleDot : Circle;
    return (
        <li className={cn("flex gap-2.5", g.arrived === 0 && "opacity-70")}>
            <Icon className={cn("mt-0.5 size-5 shrink-0", all ? "text-emerald-300" : g.arrived > 0 ? "text-gold" : "text-cream/30")} />
            <div className="min-w-0 flex-1">
                <p className="text-cream">
                    {g.name}
                    {g.companion !== "none" && <span className="text-cream/50"> · couple</span>}
                    <span className="ml-1.5 text-xs text-cream/50">{g.arrived}/{g.seats}{g.at && g.arrived > 0 ? ` · ${time(g.at)}` : ""}</span>
                </p>
                {g.people.length ? (
                    <ul className="mt-0.5 space-y-0.5 text-sm">
                        {g.people.map((p) => (
                            <li key={p.label} className="flex items-center gap-1.5">
                                {p.inside ? <CheckCircle2 className="size-3.5 shrink-0 text-emerald-300" /> : <Circle className="size-3.5 shrink-0 text-cream/30" />}
                                <span className={p.inside ? "text-cream" : "text-cream/50"}>{p.label}</span>
                                <GlassWater className="ml-1 size-3.5 shrink-0 text-gold-soft" />
                                <span className="text-gold-soft">{p.drink || <span className="text-cream/40">non choisie</span>}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="flex items-center gap-1.5 text-sm text-gold-soft"><GlassWater className="size-3.5 shrink-0" />{g.drinks || <span className="text-cream/40">Boisson non choisie</span>}</p>
                )}
                {g.notes && <p className="mt-0.5 text-xs text-cream/60">{g.notes}</p>}
                {g.status === "declined" && <p className="text-xs text-ember">Avait décliné, entré quand même</p>}
            </div>
        </li>
    );
}
