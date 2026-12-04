import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { media } from "@/db/schema";
import { isAdmin } from "@/lib/auth";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 8 * 1024 * 1024; // photos are shrunk in the browser first (lib/image-upload.ts), this is only a safety net

/** Admin upload of one image. Returns { src: "/api/media/<id>" } to save in the site content. */
export async function POST(req: Request) {
    if (!(await isAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    const file = (await req.formData().catch(() => null))?.get("file");
    if (!(file instanceof Blob)) return NextResponse.json({ error: "Aucun fichier reçu" }, { status: 400 });
    if (!TYPES.includes(file.type)) return NextResponse.json({ error: "Format non pris en charge (JPEG, PNG ou WebP)" }, { status: 415 });
    if (file.size > MAX) return NextResponse.json({ error: "Image trop lourde (8 Mo maximum)" }, { status: 413 });

    const id = randomBytes(12).toString("base64url");
    await db.insert(media).values({ id, mime: file.type, data: Buffer.from(await file.arrayBuffer()) });
    return NextResponse.json({ src: `/api/media/${id}` });
}
