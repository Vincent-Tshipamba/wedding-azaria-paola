import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { guests, tables } from "@/db/schema";
import { InvitationExperience } from "@/components/invitation/InvitationExperience";
import { getEvents } from "@/lib/events";
import { getSiteContent } from "@/lib/site";
import { pick } from "@/lib/site-shared";
import { invitationImage, OG_LOCALE } from "@/lib/og";
import { withToken } from "@/lib/photos";
import { pickMessages } from "@/lib/messages";
import { wedding } from "@/lib/wedding";

const guestByToken = cache(async (token: string) => (await db.select().from(guests).where(eq(guests.token, token.slice(0, 64))).limit(1))[0]);

// Link preview of a personal invitation (what the guest sees in WhatsApp before opening it): their name, a short
// description and the invitation photo. Never indexed by search engines.
export async function generateMetadata({ params }: { params: Promise<{ locale: string; token: string }> }): Promise<Metadata> {
    const { locale, token } = await params;
    const lang = locale === "en" ? "en" : "fr";
    const [t, guest, { photos }] = await Promise.all([getTranslations({ locale: lang, namespace: "meta" }), guestByToken(token), getSiteContent()]);
    const robots = { index: false, follow: false };
    if (!guest) return { robots };
    const title = t("invitationTitle", { name: guest.name });
    const description = t("invitationDescription");
    const images = invitationImage(token, photos.invitation, t("imageAlt"));
    return {
        title,
        description,
        robots,
        openGraph: { type: "website", locale: OG_LOCALE[lang], url: `/${lang}/invitation/${token}`, siteName: "Azaria & Paola", title, description, images },
        twitter: { card: "summary_large_image", title, description, images },
    };
}

export default async function InvitationPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
    const { locale, token } = await params;
    const guest = await guestByToken(token);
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
    // Only the texts this page needs go to the browser (the layout sends the bare minimum to everyone).
    const messages = pickMessages(await getMessages({ locale }), ["nav", "hero", "invitation", "events"]);
    return (
        <NextIntlClientProvider locale={locale} messages={messages}>
            <InvitationExperience
                data={{ token, qr, name: guest.name, seats: guest.seats, companion: guest.companion, status: guest.status, drink: guest.drink, companionDrink: guest.companionDrink, tableName: table?.name ?? null, events,
                    // the photo carries the token: this page is opened before the guest has the site's cookie
                    photo: withToken(site.photos.invitation, token), caption: pick(site.texts.invitationCaption, locale), drinks: site.drinks,
                    couple: { groom: wedding.couple.groom.firstName, bride: wedding.couple.bride.firstName }, fallbackDate: wedding.events[0].date }}
            />
        </NextIntlClientProvider>
    );
}