import sharp from "sharp";
import { getSiteContent } from "@/lib/site";
import type { SitePhotos } from "@/lib/site-shared";
import { OG_SIZE } from "@/lib/og";

// Link-preview image: a site photo (Admin → Site) cropped to 1200×630, as a JPEG of about 100 KB
// (WhatsApp skips large images). /api/og?img=together|invitation|groom|bride&v=<version>
const KEYS = ["together", "invitation", "groom", "bride"] as const satisfies readonly (keyof SitePhotos)[];

export async function GET(req: Request) {
    const asked = new URL(req.url).searchParams.get("img");
    const key = KEYS.find((k) => k === asked) ?? "together";
    const { photos } = await getSiteContent();
    try {
        // public/ files aren't inside the server function on Vercel: fetch the photo like a browser would
        const res = await fetch(new URL(photos[key] || photos.together, req.url));
        if (!res.ok) throw new Error(`photo ${res.status}`);
        const jpeg = await sharp(Buffer.from(await res.arrayBuffer()))
            .rotate() // respect the phone's orientation
            .resize({ ...OG_SIZE, fit: "cover", position: sharp.strategy.attention }) // keeps the faces in frame
            .jpeg({ quality: 80, mozjpeg: true })
            .toBuffer();
        return new Response(new Uint8Array(jpeg), {
            headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" },
        });
    } catch {
        return Response.redirect(new URL("/admin/pwa-icon/1024?kind=app", req.url), 302); // the monogram rather than no image
    }
}
