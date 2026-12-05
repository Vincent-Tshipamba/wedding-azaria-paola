import { photoResponse } from "@/lib/photos";

// An image uploaded in the admin, for invited guests and the admin only (see lib/photos.ts).
// Its id changes whenever the image is replaced, so the visitor's browser may keep it forever.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return photoResponse(req, `/api/media/${id}`, "private, max-age=31536000, immutable");
}
