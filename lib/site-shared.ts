// Types and helpers for the editable site content. Safe to import from client components (no database here).

export type Localized = { fr: string; en: string };
export type StoryStep = { id: string; title: Localized; text: Localized };
/** `key` is what is stored on the guest (guests.drink); fr / en are the labels shown. */
export type DrinkOption = { key: string; fr: string; en: string };
export type GalleryImage = { src: string; alt: string };
export type SitePhotos = { bride: string; groom: string; together: string; invitation: string };
export type SiteTexts = { brideBio: Localized; groomBio: Localized; quote: Localized; invitationCaption: Localized };

export type SiteContent = {
    hashtag: string;
    photos: SitePhotos;
    gallery: GalleryImage[];
    story: StoryStep[];
    texts: SiteTexts;
    drinks: DrinkOption[];
};
export type SiteKey = keyof SiteContent;
export const SITE_KEYS = ["hashtag", "photos", "gallery", "story", "texts", "drinks"] as const satisfies readonly SiteKey[];

/** The text in the visitor's language; falls back to the other language when empty. */
export const pick = (l: Localized | undefined, locale: string) => (locale === "en" ? l?.en || l?.fr : l?.fr || l?.en) || "";

/** Label of a stored drink key ("" when none). A drink removed from the list still shows its key. */
export function drinkName(drinks: DrinkOption[], key: string | null | undefined, locale = "fr") {
    if (!key) return "";
    const d = drinks.find((x) => x.key === key);
    return d ? pick(d, locale) : key;
}
