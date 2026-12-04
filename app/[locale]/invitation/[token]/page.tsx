import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { guests, tables } from "@/db/schema";
import { InvitationExperience } from "@/components/invitation/InvitationExperience";
import { getEvents } from "@/lib/events";
import { getSiteContent } from "@/lib/site";
import { pick } from "@/lib/site-shared";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function InvitationPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
    const { locale, token } = await params;
    const [guest] = await db.select().from(guests).where(eq(guests.token, token)).limit(1);
    if (!guest) notFound();
    const [table] = guest.tableId ? await db.select().from(tables).where(eq(tables.id, guest.tableId)) : [];

    const h = await headers();
    const origin = process.env.NEXT_PUBLIC_APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
    const qr = await QRCode.toDataURL(`${origin}/${locale}/invitation/${token}`, { width: 720, margin: 2, errorCorrectionLevel: "M" });

    // Only the ceremonies this guest is invited to, with the dress code in the guest's language.
    const events = (await getEvents(locale))
        .filter((e) => guest.events.includes(e.id))
        .map((e) => ({ id: e.id, date: e.date, venue: e.venue || null, address: e.address || null, dressCode: e.dressCode }));

    const site = await getSiteContent();
    return (
        <InvitationExperience
            data={{ token, qr, name: guest.name, seats: guest.seats, companion: guest.companion, status: guest.status, drink: guest.drink, companionDrink: guest.companionDrink, tableName: table?.name ?? null, events,
                photo: site.photos.invitation, caption: pick(site.texts.invitationCaption, locale), drinks: site.drinks }}
        />
    );
}