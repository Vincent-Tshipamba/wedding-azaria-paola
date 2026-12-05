import "server-only";
import { createHash } from "node:crypto";
import type { Metadata } from "next";

/** Address used in link previews (absolute URLs): the real domain in production. */
export const siteUrl = () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const OG_SIZE = { width: 1200, height: 630 }; // what WhatsApp, Facebook, X, LinkedIn… show best
export const OG_LOCALE = { fr: "fr_FR", en: "en_US" } as const;

/** The A&P monogram: the only image in previews that anyone can see (the site itself, the staff apps). */
export const monogramImage = (alt: string, kind = "app") => [{ url: `/admin/pwa-icon/512?kind=${kind}`, width: 512, height: 512, alt, type: "image/png" }];

/** Preview image of a personal invitation: /api/og crops the invitation photo to 1200×630 as a light JPEG.
 *  `v` changes when the photo changes, so apps that cache previews by URL pick up a new photo. */
export function invitationImage(token: string, photoSrc: string, alt: string): NonNullable<NonNullable<Metadata["openGraph"]>["images"]> {
    const v = createHash("sha1").update(photoSrc).digest("base64url").slice(0, 10);
    return [{ url: `/api/og?t=${encodeURIComponent(token)}&v=${v}`, ...OG_SIZE, alt, type: "image/jpeg" }];
}

/** Link preview of one of the staff apps (admin, door, waiters): its title, description and its icon. No couple names:
 *  anyone can open these addresses. */
export function appPreview(kind: "admin" | "scan" | "service", title: string, description: string): Metadata {
    const images = monogramImage(title, kind);
    return {
        title,
        description,
        openGraph: { type: "website", locale: "fr_FR", siteName: "A&P", title, description, images },
        twitter: { card: "summary", title, description, images },
    };
}
