import { siteVersion } from "@/lib/site";

// Polled by open pages of the public site (components/LiveContent.tsx): a changed value = the admin saved something.
// The same for every visitor, so Vercel's CDN keeps it 15 s: however many pages are open, the function (and the database)
// runs at most about 4 times a minute. Browsers don't keep it (max-age=0).
export const dynamic = "force-dynamic";

export async function GET() {
    return Response.json(
        { v: await siteVersion() },
        { headers: { "Cache-Control": "public, max-age=0, must-revalidate", "CDN-Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } },
    );
}
