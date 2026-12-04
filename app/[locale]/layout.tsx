import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Cormorant_Garamond, Great_Vibes, Inter } from "next/font/google";
import { routing } from "@/src/i18n/routing";
import { getSiteContent, siteVersion } from "@/lib/site";
import { OG_LOCALE, ogPhoto, siteUrl } from "@/lib/og";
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
  const { photos } = await getSiteContent();
  const images = ogPhoto("together", photos.together, t("imageAlt"));

  // Link previews (WhatsApp, Facebook, X…): title, description and a 1200×630 photo. The invitation page overrides them.
  return {
    metadataBase: new URL(siteUrl()),
    title: t("title"),
    description: t("description"),
    alternates: { canonical: url, languages: { fr: "/fr", en: "/en" } },
    openGraph: {
      type: "website",
      locale: OG_LOCALE[lang],
      alternateLocale: OG_LOCALE[lang === "fr" ? "en" : "fr"],
      url,
      siteName: "Azaria & Paola",
      title: t("title"),
      description: t("description"),
      images,
    },
    twitter: { card: "summary_large_image", title: t("title"), description: t("description"), images },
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
        <NextIntlClientProvider locale={locale} messages={messages}>
          {/* <StarField /> */}
          <SplashCursor />
          {children}
          <LiveContent version={version} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}