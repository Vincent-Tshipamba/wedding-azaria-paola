import { photoResponse } from "@/lib/photos";

// A default photo of the couple (folder photos/), for invited guests and the admin only. See lib/photos.ts.
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
    const { path } = await params;
    return photoResponse(req, `/api/photo/${path.map(encodeURIComponent).join("/")}`, "private, max-age=86400");
}
