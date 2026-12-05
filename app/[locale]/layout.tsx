import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Cormorant_Garamond, Great_Vibes, Inter } from "next/font/google";
import { routing } from "@/i18n/routing";
import { siteVersion } from "@/lib/site";
import { monogramImage, OG_LOCALE, siteUrl } from "@/lib/og";
import { isAdmin } from "@/lib/auth";
import { currentGuest } from "@/lib/guest-session";
import { pickMessages } from "@/lib/messages";
import { LiveContent } from "@/components/LiveContent";
import "../globals.css";
import SplashCursor from "@/components/SplashCursor";
// import { StarField } from "@/components/StarField";

const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-cormorant" });
const vibes = Great_Vibes({ subsets: ["latin"], weight: "400", variable: "--font-vibes" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  const lang = locale === "en" ? "en" : "fr";
  const url = `${siteUrl()}/${lang}`;
  // The couple's names only for a recognised guest or the admin. Link previews are fetched by WhatsApp, Facebook…
  // without any cookie: they always get the neutral title and the monogram. The invitation page has its own preview.
  const known = !!(await currentGuest()) || (await isAdmin());
  const title = known ? t("title") : t("privateTitle");
  const description = known ? t("description") : t("privateDescription");
  const images = monogramImage(title);
  return {
    metadataBase: new URL(siteUrl()),
    title,
    description,
    robots: { index: false, follow: false }, // private site: never in search engines
    alternates: { canonical: url, languages: { fr: "/fr", en: "/en" } },
    openGraph: {
      type: "website",
      locale: OG_LOCALE[lang],
      alternateLocale: OG_LOCALE[lang === "fr" ? "en" : "fr"],
      url,
      title,
      description,
      images,
    },
    twitter: { card: "summary", title, description, images },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const [messages, version] = await Promise.all([getMessages({ locale }), siteVersion().catch(() => "")]);
  return (
    <html lang={locale} className={`${cormorant.variable} ${vibes.variable} ${inter.variable}`}>
      <body className="antialiased">
        {/* Only the navigation texts go to every browser; pages that need more add their own provider (invitation). */}
        <NextIntlClientProvider locale={locale} messages={pickMessages(messages, ["nav"])}>
          {/* <StarField /> */}
          <SplashCursor />
          {children}
          <LiveContent version={version} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}