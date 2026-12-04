import { NextResponse } from "next/server";

// "Collez votre lien" box on the service screen: accepts the whole personal link (or just its code).
export function GET(req: Request) {
    const raw = (new URL(req.url).searchParams.get("lien") ?? "").trim();
    const token = raw.match(/acces\/([A-Za-z0-9_-]{8,64})/)?.[1] ?? raw.match(/^[A-Za-z0-9_-]{8,64}$/)?.[0];
    return NextResponse.redirect(new URL(token ? `/admin/service/acces/${token}` : "/admin/service?lien=invalide", req.url));
}
