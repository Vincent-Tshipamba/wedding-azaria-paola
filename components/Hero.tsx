import { useFormatter, useTranslations } from "next-intl";
import { wedding } from "@/lib/wedding";
import { dateRange } from "@/lib/event-time";
import { Countdown } from "./Countdown";
import { HeroBackground } from "./HeroBackground";
import { ConfettiBurst } from "./ConfettiBurst";
import BlurText from "./BlurText";
import FadeContent from "./FadeContent";
import StarBorder from "./StarBorder";

export type HeroGuest = {
    name: string;
    companion: "none" | "wife" | "husband";
    status: "pending" | "confirmed" | "declined";
    invitationHref: string;
};

// dates: first / last ceremony (ISO) the visitor may see, and the next one (countdown). null = visitor not recognised.
// guest: the visitor recognised by the guest_token cookie (null = anonymous or admin).
export function Hero({ dates: range, guest }: { dates: { first: string; last: string; next: string } | null; guest: HeroGuest | null }) {
    const t = useTranslations("hero");
    const f = useFormatter();
    const dates = range ? dateRange((iso, o) => f.dateTime(new Date(iso), o), (v) => t("dates", v), range.first, range.last) : null;
    return (
        <section id="home" className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden px-6 pt-24 text-center">
            <HeroBackground />
            <ConfettiBurst />
            <div className="relative z-10 flex flex-col items-center">
                {guest && (
                    <FadeContent blur duration={900}>
                        <p className="mb-4 font-serif text-lg italic text-cream sm:text-2xl">
                            {t(`greeting.${guest.companion}`, { name: guest.name })}
                        </p>
                    </FadeContent>
                )}
                <FadeContent blur duration={900}>
                    <p className="mb-6 text-xs uppercase tracking-[0.45em] text-gold sm:text-sm">{t("kicker")}</p>
                </FadeContent>
                <BlurText
                    text={`${wedding.couple.bride.firstName} & ${wedding.couple.groom.firstName}`}
                    delay={150}
                    animateBy="words"
                    direction="top"
                    className="justify-center font-script text-7xl leading-[1.3] text-gold-soft sm:text-9xl md:text-[10rem]"
                />
                {range && dates ? (
                    <>
                        <FadeContent blur delay={700} duration={900}>
                            <p className="mt-6 font-serif text-xl italic text-cream sm:text-3xl">{dates} · {wedding.city}</p>
                        </FadeContent>
                        <FadeContent blur delay={1000} duration={900}>
                            <div className="mt-12"><Countdown target={range.next} /></div>
                        </FadeContent>
                        <FadeContent blur delay={1300} duration={900}>
                            <div className="mt-12">
                                <StarBorder as="a" href="#events" color="#d4af37" duration={5}>{t("cta")}</StarBorder>
                            </div>
                        </FadeContent>
                        {guest && (
                            <FadeContent blur delay={1500} duration={900}>
                                <div className="mt-8 flex flex-col items-center gap-2">
                                    <p className={`text-sm ${guest.status === "pending" ? "text-gold" : "text-cream/70"}`}>
                                        {t(`rsvp.${guest.status}`)}
                                    </p>
                                    <a href={guest.invitationHref} className="text-sm uppercase tracking-[0.3em] text-gold-soft underline-offset-8 hover:underline">
                                        {t("myInvitation")}
                                    </a>
                                </div>
                            </FadeContent>
                        )}
                    </>
                ) : (
                    <FadeContent blur delay={700} duration={900}>
                        <p className="mt-8 max-w-md font-serif text-xl italic text-cream/80">{t("privateHint")}</p>
                    </FadeContent>
                )}
            </div>
        </section>
    );
}