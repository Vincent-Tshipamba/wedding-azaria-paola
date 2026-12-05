import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { guests, media } from "@/db/schema";
import { isAdmin } from "@/lib/auth";
import { currentGuest } from "@/lib/guest-session";

// The couple's photos are PRIVATE: only invited guests and the admin may see them.
// - Default photos live in photos/ (NOT public/, which anyone can download) and are served by /api/photo/<path>.
// - Photos uploaded in the admin live in the `media` table and are served by /api/media/<id>.
// Both routes go through photoResponse(): access check, optional resize (?w=, used by next/image, see lib/image-loader.ts),
// and a cache that stays in the visitor's browser (never on a shared CDN).

const DIR = path.join(process.cwd(), "photos");
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** Addresses saved before the photos left public/ ("/couple/x.jpeg", "/gallery/1.jpeg") → their private address. */
export function normalizePhotoSrc(src: string): string {
    return /^\/(couple|gallery)\//.test(src) ? `/api/photo${src}` : src;
}

/** May this request see the couple's photos? The admin, a recognised guest (cookie), or the holder of an invitation token (`?t=`). */
export async function canSeePhotos(token: string | null): Promise<boolean> {
    if (await currentGuest()) return true;
    if (token && token.length <= 64) {
        const [g] = await db.select({ id: guests.id }).from(guests).where(eq(guests.token, token)).limit(1);
        if (g) return true;
    }
    return isAdmin();
}

/** The bytes of a photo from its site address (/api/photo/… or /api/media/…), or null. Never reads outside photos/. */
export async function loadPhoto(src: string): Promise<{ data: Buffer; mime: string } | null> {
    const clean = normalizePhotoSrc(src.split("?")[0]);
    if (clean.startsWith("/api/media/")) {
        const [row] = await db.select().from(media).where(eq(media.id, clean.slice("/api/media/".length, 60))).limit(1);
        return row ? { data: Buffer.from(row.data), mime: row.mime } : null;
    }
    if (clean.startsWith("/api/photo/")) {
        const file = path.resolve(DIR, decodeURIComponent(clean.slice("/api/photo/".length)));
        const mime = TYPES[path.extname(file).toLowerCase()];
        if (!mime || !file.startsWith(DIR + path.sep)) return null; // other file types, or "../" tricks
        try {
            return { data: await readFile(file), mime };
        } catch {
            return null;
        }
    }
    return null;
}

/** The HTTP answer for a photo: 404 when it isn't there OR the visitor may not see it (no hint that it exists). */
export async function photoResponse(req: Request, src: string, cache: string): Promise<Response> {
    const params = new URL(req.url).searchParams;
    const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
    if (!(await canSeePhotos(params.get("t")))) return notFound();
    const photo = await loadPhoto(src);
    if (!photo) return notFound();

    const { mime } = photo;
    let { data } = photo;
    const w = Math.min(Math.max(parseInt(params.get("w") ?? "", 10) || 0, 0), 2400);
    if (w >= 16) {
        try {
            const q = Math.min(Math.max(parseInt(params.get("q") ?? "", 10) || 75, 40), 90);
            const img = sharp(data).rotate().resize({ width: w, withoutEnlargement: true });
            data = await (mime === "image/png" ? img.png() : mime === "image/webp" ? img.webp({ quality: q }) : img.jpeg({ quality: q, mozjpeg: true })).toBuffer();
        } catch {
            /* not decodable: send the original */
        }
    }
    return new Response(new Uint8Array(data), {
        headers: {
            "Content-Type": mime,
            "Cache-Control": cache, // always "private": a shared cache would hand the photo to anyone
            "X-Content-Type-Options": "nosniff",
        },
    });
}

/** The address of a photo for the holder of invitation `token` (the invitation page is opened before any cookie exists). */
export const withToken = (src: string, token: string) => (src ? `${src}${src.includes("?") ? "&" : "?"}t=${encodeURIComponent(token)}` : src);
