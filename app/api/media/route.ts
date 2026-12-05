import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/db";
import { media } from "@/db/schema";
import { isAdmin } from "@/lib/auth";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 8 * 1024 * 1024; // photos are shrunk in the browser first (lib/image-upload.ts), this is only a safety net
const SIDE = 2400;

/** Admin upload of one image. Returns { src: "/api/media/<id>" } to save in the site content.
 *  The image is decoded and re-encoded: that proves it is really an image, and removes its metadata (GPS position, phone model…). */
export async function POST(req: Request) {
    if (!(await isAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    const file = (await req.formData().catch(() => null))?.get("file");
    if (!(file instanceof Blob)) return NextResponse.json({ error: "Aucun fichier reçu" }, { status: 400 });
    if (!TYPES.includes(file.type)) return NextResponse.json({ error: "Format non pris en charge (JPEG, PNG ou WebP)" }, { status: 415 });
    if (file.size > MAX) return NextResponse.json({ error: "Image trop lourde (8 Mo maximum)" }, { status: 413 });

    let data: Buffer;
    let mime: string;
    try {
        const img = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 })
            .rotate() // apply the phone's orientation before the metadata is dropped
            .resize({ width: SIDE, height: SIDE, fit: "inside", withoutEnlargement: true });
        const png = file.type === "image/png"; // keep transparency
        data = await (png ? img.png() : img.jpeg({ quality: 85, mozjpeg: true })).toBuffer();
        mime = png ? "image/png" : "image/jpeg";
    } catch {
        return NextResponse.json({ error: "Ce fichier n'est pas une image lisible" }, { status: 415 });
    }

    const id = randomBytes(12).toString("base64url");
    await db.insert(media).values({ id, mime, data });
    return NextResponse.json({ src: `/api/media/${id}` });
}
