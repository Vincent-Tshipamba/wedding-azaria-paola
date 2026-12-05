"use server";
import { and, eq, lt, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { media, siteContent } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import type { Result } from "@/lib/admin-actions";
import { normalizePhotoSrc } from "@/lib/photos";
import { getSiteContent } from "@/lib/site";
import type { DrinkOption, GalleryImage, Localized, SiteContent, SiteKey, StoryStep } from "@/lib/site-shared";

// ---------- validation: server actions accept any JSON, so every value is rebuilt from scratch ----------
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const loc = (v: unknown, max: number): Localized => {
    const o = (v ?? {}) as Record<string, unknown>;
    return { fr: str(o.fr, max), en: str(o.en, max) };
};
/** A photo of the site: a default one (/api/photo/…) or one uploaded in the admin (/api/media/…). */
const src = (v: unknown) => {
    const s = normalizePhotoSrc(str(v, 300));
    return s.startsWith("/") && !s.startsWith("//") && !s.includes("..") ? s : "";
};

type Clean<K extends SiteKey> = { ok: true; value: SiteContent[K] } | { ok: false; error: string };

function clean(key: SiteKey, raw: unknown): Clean<SiteKey> {
    switch (key) {
        case "hashtag": {
            const h = str(raw, 60).replace(/\s+/g, "");
            if (!h) return { ok: false, error: "Le hashtag est vide" };
            return { ok: true, value: h.startsWith("#") ? h : `#${h}` };
        }
        case "photos": {
            const o = (raw ?? {}) as Record<string, unknown>;
            const value = { bride: src(o.bride), groom: src(o.groom), together: src(o.together), invitation: src(o.invitation) };
            return { ok: true, value };
        }
        case "gallery": {
            const list = (Array.isArray(raw) ? raw : []).slice(0, 60);
            const value: GalleryImage[] = list
                .map((g, i) => ({ src: src((g as GalleryImage)?.src), alt: str((g as GalleryImage)?.alt, 200) || `Azaria et Paola, photo ${i + 1}` }))
                .filter((g) => g.src);
            return { ok: true, value };
        }
        case "story": {
            const list = (Array.isArray(raw) ? raw : []).slice(0, 12);
            const value: StoryStep[] = list.map((s, i) => {
                const o = (s ?? {}) as Record<string, unknown>;
                const id = str(o.id, 40).replace(/[^a-zA-Z0-9-]/g, "") || `step-${i + 1}`;
                return { id, title: loc(o.title, 120), text: loc(o.text, 2000) };
            });
            if (value.some((s) => !s.title.fr && !s.title.en)) return { ok: false, error: "Chaque étape doit avoir un titre" };
            if (new Set(value.map((s) => s.id)).size !== value.length) return { ok: false, error: "Deux étapes ont le même identifiant" };
            return { ok: true, value };
        }
        case "texts": {
            const o = (raw ?? {}) as Record<string, unknown>;
            return {
                ok: true,
                value: { brideBio: loc(o.brideBio, 2000), groomBio: loc(o.groomBio, 2000), quote: loc(o.quote, 400), invitationCaption: loc(o.invitationCaption, 300) },
            };
        }
        case "drinks": {
            const list = (Array.isArray(raw) ? raw : []).slice(0, 40);
            const value: DrinkOption[] = [];
            for (const d of list) {
                const o = (d ?? {}) as Record<string, unknown>;
                const frLabel = str(o.fr, 60);
                const enLabel = str(o.en, 60);
                if (!frLabel && !enLabel) continue; // empty line: ignored
                const key = str(o.key, 60) || frLabel || enLabel; // a new drink is stored under its French name
                if (value.some((v) => v.key.toLowerCase() === key.toLowerCase())) return { ok: false, error: `« ${frLabel || key} » figure deux fois dans la liste` };
                value.push({ key, fr: frLabel || enLabel, en: enLabel || frLabel });
            }
            if (!value.length) return { ok: false, error: "La liste des boissons ne peut pas être vide : les invités doivent en choisir une." };
            return { ok: true, value };
        }
    }
}

/** Uploaded images that are no longer used anywhere (kept 1 h so an upload not yet saved is not lost). */
async function pruneMedia() {
    const site = await getSiteContent();
    const used = [...Object.values(site.photos), ...site.gallery.map((g) => g.src)]
        .filter((s) => s.startsWith("/api/media/"))
        .map((s) => s.slice("/api/media/".length));
    const old = lt(media.createdAt, new Date(Date.now() - 60 * 60 * 1000));
    await db.delete(media).where(used.length ? and(old, notInArray(media.id, used)) : old);
}

function refresh() {
    revalidatePath("/admin");
    revalidatePath("/", "layout"); // public site and invitations
}

export async function saveSiteContent<K extends SiteKey>(key: K, raw: SiteContent[K]): Promise<Result> {
    await requireAdmin();
    const c = clean(key, raw);
    if (!c.ok) return c;
    await db
        .insert(siteContent)
        .values({ key, value: c.value, updatedAt: new Date() })
        .onConflictDoUpdate({ target: siteContent.key, set: { value: c.value, updatedAt: new Date() } });
    if (key === "photos" || key === "gallery") await pruneMedia().catch(() => { /* cleanup only */ });
    refresh();
    return { ok: true };
}

/** Back to the default content of one section. */
export async function resetSiteContent(key: SiteKey): Promise<Result> {
    await requireAdmin();
    await db.delete(siteContent).where(eq(siteContent.key, key));
    if (key === "photos" || key === "gallery") await pruneMedia().catch(() => { /* cleanup only */ });
    refresh();
    return { ok: true };
}
