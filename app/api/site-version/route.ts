import { siteVersion } from "@/lib/site";

// Polled by open pages of the public site (components/LiveContent.tsx): a changed value = the admin saved something.
export const dynamic = "force-dynamic";

export async function GET() {
    return Response.json({ v: await siteVersion() }, { headers: { "Cache-Control": "no-store" } });
}
