import { eq } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { guests } from "@/db/schema";
import { OG_SIZE } from "@/lib/og";
import { loadPhoto } from "@/lib/photos";
import { getSiteContent } from "@/lib/site";

// Link-preview image of a personal invitation: the invitation photo (Admin → Site) cropped to 1200×630, as a JPEG of
// about 100 KB (WhatsApp skips large images). /api/og?t=<invitation token>&v=<version>
// Only the holder of an invitation link gets the photo: the public site's preview is the monogram (see lib/og.ts).
// Cached by URL: the URL contains the invitation token, which is the secret anyway.
export async function GET(req: Request) {
    const token = (new URL(req.url).searchParams.get("t") ?? "").slice(0, 64);
    const fallback = () => Response.redirect(new URL("/admin/pwa-icon/1024?kind=app", req.url), 302); // the monogram rather than no image
    if (!token) return fallback();
    const [g] = await db.select({ id: guests.id }).from(guests).where(eq(guests.token, token)).limit(1);
    if (!g) return fallback();

    const { photos } = await getSiteContent();
    const photo = await loadPhoto(photos.invitation || photos.together);
    if (!photo) return fallback();
    try {
        const jpeg = await sharp(photo.data)
            .rotate() // respect the phone's orientation
            .resize({ ...OG_SIZE, fit: "cover", position: sharp.strategy.attention }) // keeps the faces in frame
            .jpeg({ quality: 80, mozjpeg: true })
            .toBuffer();
        return new Response(new Uint8Array(jpeg), {
            headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" },
        });
    } catch {
        return fallback();
    }
}
