import { eq } from "drizzle-orm";
import { db } from "@/db";
import { media } from "@/db/schema";

// An uploaded image. Its id changes whenever the image is replaced, so browsers and the CDN may keep it forever.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const [row] = await db.select().from(media).where(eq(media.id, id.slice(0, 40))).limit(1);
    if (!row) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(row.data), {
        headers: {
            "Content-Type": row.mime,
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    });
}
