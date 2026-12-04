import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db";
import { waiters } from "@/db/schema";
import { WaiterApp } from "@/components/admin/WaiterApp";
import { field } from "@/lib/admin-ui";
import { getRole, getSession } from "@/lib/auth";
import { appPreview } from "@/lib/og";
import { pushPublicKey } from "@/lib/push";
import { resolveWaiter } from "@/lib/waiter-session";
import { btnGhost } from "@/lib/admin-ui";
import { getWaiterBoard } from "@/lib/waiter-actions";

// Its own installable app: "A&P Service" (waiters and waitresses). For a signed-in waiter the manifest carries
// their personal link, so the installed app signs itself in when it opens.
export async function generateMetadata(): Promise<Metadata> {
    const w = (await getSession())?.role === "waiter" ? await resolveWaiter() : null;
    return {
        // what the waiter sees in WhatsApp under their personal link
        ...appPreview("service", "Service — Azaria & Paola", "Votre écran de service : les tables de votre zone, les arrivées et les boissons des invités. Ouvrez ce lien sur votre téléphone."),
        manifest: w ? `/admin/service/manifest?t=${w.token}` : "/admin/service/manifest",
        icons: { icon: "/admin/pwa-icon/192?kind=service", apple: "/admin/pwa-icon/180?kind=service" },
        appleWebApp: { capable: true, title: "A&P Service", statusBarStyle: "black" },
    };
}

const Notice = ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <main className="grid min-h-svh place-items-center px-6">
        <div className="w-full max-w-sm space-y-4 rounded-2xl border border-gold/30 bg-surface p-8 text-center">
            <p className="font-script text-5xl text-gold-soft">Azaria &amp; Paola</p>
            <p className="font-serif text-2xl text-cream">{title}</p>
            {children}
        </div>
    </main>
);

// ?w=<id>: the admin previews a waiter's screen. ?lien=invalide: an old or wrong personal link.
export default async function ServicePage({ searchParams }: { searchParams: Promise<{ w?: string; lien?: string }> }) {
    const { w, lien } = await searchParams;
    const role = await getRole();
    const asId = role === "admin" && w ? Number(w) || undefined : undefined;

    if (role === "admin" && !asId) {
        const list = await db.select({ id: waiters.id, name: waiters.name }).from(waiters).orderBy(waiters.name);
        return (
            <Notice title="Voir l'écran d'un serveur">
                <div className="grid gap-2">
                    {list.map((x) => <Link key={x.id} href={`/admin/service?w=${x.id}`} className={btnGhost}>{x.name}</Link>)}
                    {!list.length && <p className="text-sm text-cream/60">Aucun serveur. Ajoutez-en dans Admin → Tables &amp; zones.</p>}
                    <Link href="/admin" className="text-xs text-gold underline-offset-4 hover:underline">Retour à l&apos;administration</Link>
                </div>
            </Notice>
        );
    }

    const board = await getWaiterBoard(asId);
    if (!board)
        return (
            <Notice title={lien === "invalide" ? "Ce lien n'est plus valide" : "Accès réservé au service"}>
                <p className="text-sm text-cream/70">Ouvrez le lien personnel que l&apos;organisation vous a envoyé (par WhatsApp), ou collez-le ici. Demandez-en un nouveau si besoin.</p>
                <form action="/admin/service/acces" method="get" className="space-y-2">
                    <input name="lien" required placeholder="Collez votre lien personnel" className={field} aria-label="Votre lien personnel" />
                    <button className={`${btnGhost} w-full justify-center`}>Ouvrir mon écran</button>
                </form>
            </Notice>
        );
    return <WaiterApp initial={board} asId={asId} pushKey={pushPublicKey()} />;
}
