import { useTranslations } from "next-intl";
import { DeveloperContact } from "./DeveloperContact";
import { LangSwitch } from "./LangSwitch";

/** What a visitor who isn't invited sees instead of the site: no names, no photos, no dates. */
export function PrivateWelcome() {
    const t = useTranslations("private");
    return (
        <main className="flex min-h-svh flex-col items-center justify-center px-6 py-16 text-center">
            <div className="fixed right-4 top-4 z-40"><LangSwitch /></div>
            <svg aria-hidden viewBox="0 0 200 120" className="w-36 text-gold-soft sm:w-44" fill="none" stroke="currentColor" strokeWidth="3">
                <circle cx="78" cy="60" r="42" /><circle cx="122" cy="60" r="42" />
            </svg>
            <p className="mt-10 text-xs uppercase tracking-[0.45em] text-gold">{t("kicker")}</p>
            <h1 className="mt-4 font-heading text-4xl font-light text-cream sm:text-6xl">{t("title")}</h1>
            <p className="mx-auto mt-6 max-w-md font-serif text-xl italic text-cream/75">{t("text")}</p>
            <DeveloperContact />
        </main>
    );
}
