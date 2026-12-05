import "server-only";
import { sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { siteContent } from "@/db/schema";
import { DRINKS, DRINK_LABELS } from "@/lib/config";
import { normalizePhotoSrc } from "@/lib/photos";
import { SITE_KEYS, type Localized, type SiteContent } from "@/lib/site-shared";
import { wedding } from "@/lib/wedding";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

type StoryMsgs = Record<string, { title: string; text: string }>;
const both = (f: string, e: string): Localized => ({ fr: f, en: e });

/** What the site shows before the admin edits anything: lib/wedding.ts and messages/*.json. */
export function siteDefaults(): SiteContent {
    const sf = fr.story.items as StoryMsgs;
    const se = en.story.items as StoryMsgs;
    return {
        hashtag: wedding.hashtag,
        photos: {
            bride: wedding.couple.bride.photo,
            groom: wedding.couple.groom.photo,
            together: wedding.couplePhoto,
            invitation: wedding.couplePhoto,
        },
        gallery: wedding.gallery,
        story: wedding.storyIds.map((id) => ({
            id,
            title: both(sf[id]?.title ?? "", se[id]?.title ?? ""),
            text: both(sf[id]?.text?.trim() ?? "", se[id]?.text?.trim() ?? ""),
        })),
        texts: {
            brideBio: both(fr.couple.bio.paola, en.couple.bio.paola),
            groomBio: both(fr.couple.bio.Azaria, en.couple.bio.Azaria),
            quote: both(fr.together.quote, en.together.quote),
            invitationCaption: both(fr.invitation.photoCaption, en.invitation.photoCaption),
        },
        drinks: DRINKS.map((d) => ({ key: d, fr: DRINK_LABELS[d]?.fr ?? d, en: DRINK_LABELS[d]?.en ?? d })),
    };
}

/** The live site content (defaults + what the admin saved). Cached per request. */
export const getSiteContent = cache(async (): Promise<SiteContent> => {
    const content = siteDefaults();
    try {
        const rows = await db.select().from(siteContent);
        for (const r of rows) {
            if ((SITE_KEYS as readonly string[]).includes(r.key) && r.value != null) {
                (content as Record<string, unknown>)[r.key] = r.value; // validated when saved (lib/content-actions.ts)
            }
        }
        // photo addresses saved before the photos left public/
        content.photos = Object.fromEntries(Object.entries(content.photos).map(([k, v]) => [k, normalizePhotoSrc(v)])) as typeof content.photos;
        content.gallery = content.gallery.map((g) => ({ ...g, src: normalizePhotoSrc(g.src) }));
    } catch {
        /* database unreachable: the defaults keep the public site up */
    }
    return content;
});

/** A fingerprint of everything the admin can change on the public site (Site tab and Événements tab).
 *  Open pages poll it (components/LiveContent.tsx) and refresh themselves when it changes. */
export async function siteVersion(): Promise<string> {
    const rows = await db.execute<{ v: string }>(sql`
        select md5(
            coalesce((select string_agg(key || '@' || updated_at::text, ',' order by key) from site_content), '') || '|' ||
            coalesce((select string_agg(e::text, ',' order by e.id) from event_settings e), '')
        ) as v`);
    return rows[0]?.v ?? "";
}
