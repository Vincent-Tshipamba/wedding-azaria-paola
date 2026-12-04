import { createHash } from "node:crypto";
import type { Metadata } from "next";
import type { SitePhotos } from "@/lib/site-shared";

/** Address used in link previews (absolute URLs): the real domain in production. */
export const siteUrl = () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const OG_SIZE = { width: 1200, height: 630 }; // what WhatsApp, Facebook, X, LinkedIn… show best

/** Preview image of a site photo: /api/og crops it to 1200×630 as a light JPEG. `v` changes when the photo changes,
 *  so apps that cache previews by URL pick up a new photo. */
export function ogPhoto(key: keyof SitePhotos, src: string, alt: string): NonNullable<NonNullable<Metadata["openGraph"]>["images"]> {
    const v = createHash("sha1").update(src).digest("base64url").slice(0, 10);
    return [{ url: `/api/og?img=${key}&v=${v}`, ...OG_SIZE, alt, type: "image/jpeg" }];
}

export const OG_LOCALE = { fr: "fr_FR", en: "en_US" } as const;

/** Link preview of one of the staff apps (admin, door, waiters): its title, description and its icon. */
export function appPreview(kind: "admin" | "scan" | "service", title: string, description: string): Metadata {
    const images = [{ url: `/admin/pwa-icon/512?kind=${kind}`, width: 512, height: 512, alt: title, type: "image/png" }];
    return {
        title,
        description,
        openGraph: { type: "website", locale: "fr_FR", siteName: "Azaria & Paola", title, description, images },
        twitter: { card: "summary", title, description, images },
    };
}
