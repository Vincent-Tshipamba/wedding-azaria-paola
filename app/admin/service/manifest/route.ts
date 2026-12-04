import { eq } from "drizzle-orm";
import { db } from "@/db";
import { waiters } from "@/db/schema";

// Manifest of the installable "A&P Service" app. With ?t=<waiter token> the app opens on the waiter's personal link,
// so it signs itself in at every launch (on iPhone the home-screen app does not share Safari's cookies).
export async function GET(req: Request) {
    const t = (new URL(req.url).searchParams.get("t") ?? "").slice(0, 64);
    const known = t && (await db.select({ id: waiters.id }).from(waiters).where(eq(waiters.token, t)).limit(1)).length > 0;
    const manifest = {
        id: "/admin/service",
        name: "Azaria & Paola — Service",
        short_name: "A&P Service",
        description: "Les tables de votre zone, les arrivées et les boissons des invités",
        lang: "fr",
        start_url: known ? `/admin/service/acces/${t}` : "/admin/service",
        scope: "/admin/service",
        display: "standalone",
        background_color: "#0a0809",
        theme_color: "#0a0809",
        icons: [
            { src: "/admin/pwa-icon/192?kind=service", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "/admin/pwa-icon/512?kind=service", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/admin/pwa-icon/512?kind=service&maskable=1", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
    };
    return new Response(JSON.stringify(manifest), {
        headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "private, no-store" },
    });
}
