import { useFormatter, useTranslations } from "next-intl";
import Image from "next/image";
import { wedding } from "@/lib/wedding";
import FadeContent from "./FadeContent";
import SpotlightCard from "./SpotlightCard";
import DomeGallery from "./DomeGallery";
import type { EventInfo } from "@/lib/events";
import { dotDate } from "@/lib/event-time";
import { DeveloperContact } from "./DeveloperContact";

const Title = ({ kicker, children }: { kicker: string; children: React.ReactNode }) => (
    <FadeContent blur duration={900}>
        <div className="mb-16 text-center">
            <p className="mb-3 text-xs uppercase tracking-[0.45em] text-gold">{kicker}</p>
            <h2 className="font-heading text-4xl font-light text-cream sm:text-6xl">{children}</h2>
        </div>
    </FadeContent>
);

export function Marquee({ date, hashtag }: { date?: string; hashtag: string }) {
    const item = `${wedding.couple.groom.firstName} & ${wedding.couple.bride.firstName}  ✦  ${date ? `${dotDate(date)}  ✦  ` : ""}${hashtag}  ✦  `;
    return (
        <div className="overflow-hidden border-y border-gold/20 bg-crimson/20 py-4" aria-hidden>
            <div className="flex w-max animate-marquee whitespace-pre font-serif text-2xl text-gold-soft">
                {[0, 1].map((i) => <span key={i}>{item.repeat(4)}</span>)}
            </div>
        </div>
    );
}

function Portrait({ src, initial }: { src: string; initial: string }) {
    return (
        <div className="mx-auto w-56 rounded-t-full border border-gold/60 p-2 shadow-[0_0_60px_rgba(179,18,31,.35)] sm:w-64">
            {src ? (
                <Image src={src} alt={initial} width={400} height={500} className="aspect-4/5 w-full rounded-t-full object-cover" />
            ) : (
                <div className="grid aspect-4/5 w-full place-items-center rounded-t-full bg-linear-to-b from-crimson to-night font-serif text-7xl text-gold-soft">{initial}</div>
            )}
        </div>
    );
}

// photos / bios: from the editable site content (Admin → Site), bios already in the visitor's language.
export function Couple({ photos, bios }: { photos: { bride: string; groom: string }; bios: { bride: string; groom: string } }) {
    const t = useTranslations("couple");
    const people = [
        { ...wedding.couple.groom, photo: photos.groom, role: t("groom"), bio: bios.groom },
        { ...wedding.couple.bride, photo: photos.bride, role: t("bride"), bio: bios.bride },
    ];
    return (
        <section id="couple" className="mx-auto max-w-6xl px-6 py-32">
            <Title kicker={t("kicker")}>{t("title")}</Title>
            <div className="grid gap-10 md:grid-cols-2">
                {people.map((p, i) => (
                    <FadeContent key={p.firstName} blur delay={i * 200} duration={1000}>
                        <SpotlightCard className="relative overflow-hidden border-gold/20! bg-surface! text-center" spotlightColor="rgba(212,175,55,0.22)">
                            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-6 select-none font-mono text-[7rem] leading-none text-transparent [-webkit-text-stroke:1px_rgba(212,175,55,.18)] sm:text-[9rem]">
                                {p.firstName}
                            </span>
                            <div className="relative pt-16">
                                <Portrait src={p.photo} initial={p.firstName[0]} />
                                <p className="mt-8 text-xs uppercase tracking-[0.4em] text-ember">{p.role}</p>
                                <h3 className="mt-2 font-script text-5xl text-gold-soft">{p.firstName} {p.lastName}</h3>
                                <p className="mx-auto mt-4 max-w-xs text-cream/70 font-sans">{p.bio}</p>
                            </div>
                        </SpotlightCard>
                    </FadeContent>
                ))}
            </div>
        </section>
    );
}

export function Together({ photo, quote }: { photo: string; quote: string }) {
    const t = useTranslations("together");
    const { bride, groom } = wedding.couple;
    return (
        <section id="together" className="mx-auto max-w-6xl px-6 py-32">
            <Title kicker={t("kicker")}>{t("title")}</Title>
            <FadeContent blur duration={1100}>
                <div className="relative mx-auto max-w-4xl">
                    <div aria-hidden className="absolute -inset-10 -z-10 rounded-full bg-crimson/30 blur-3xl" />
                    <div aria-hidden className="absolute inset-0 translate-x-4 translate-y-4 rounded-[2rem] border border-gold/40 sm:translate-x-6 sm:translate-y-6" />
                    <div className="relative aspect-4/5 overflow-hidden rounded-[2rem] border border-gold/50 bg-night sm:aspect-16/10">
                        {photo ? (
                            <Image src={photo} alt={`${groom.firstName} & ${bride.firstName}`} fill sizes="(min-width: 1024px) 896px, 100vw" className="animate-kenburns object-cover" />
                        ) : (
                            <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_40%,rgba(179,18,31,.7),var(--color-night)_75%)]">
                                <svg aria-hidden viewBox="0 0 200 120" className="-translate-y-10 w-48 text-gold-soft sm:w-72" fill="none" stroke="currentColor" strokeWidth="3">
                                    <circle cx="78" cy="60" r="42" /><circle cx="122" cy="60" r="42" />
                                </svg>
                            </div>
                        )}
                        <div className="absolute inset-0 bg-linear-to-t from-night/90 via-night/10 to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 p-6 text-center sm:p-10">
                            <p className="font-script text-4xl text-gold-soft sm:text-6xl">{groom.firstName} &amp; {bride.firstName}</p>
                            <p className="mx-auto mt-2 max-w-xl font-serif text-lg italic text-cream/90 sm:text-2xl">“{quote}”</p>
                        </div>
                    </div>
                </div>
            </FadeContent>
        </section>
    );
}


export function Story({ steps }: { steps: { id: string; title: string; text: string }[] }) {
    const t = useTranslations("story");
    return (
        <section id="story" className="relative overflow-hidden bg-surface px-6 py-32">
            <div aria-hidden className="absolute -right-40 top-20 size-96 rounded-full bg-crimson/20 blur-3xl" />
            <Title kicker={t("kicker")}>{t("title")}</Title>
            <ol className="relative mx-auto max-w-5xl">
                <div aria-hidden className="absolute bottom-0 left-4 top-0 w-px bg-linear-to-b from-transparent via-gold/60 to-transparent md:left-1/2" />
                {steps.map(({ id, title, text }, i) => {
                    const left = i % 2 === 0;
                    return (
                        <li key={id} className={`relative mb-16 pl-12 last:mb-0 md:w-1/2 md:pl-0 ${left ? "md:pr-14" : "md:ml-auto md:pl-14"}`}>
                            <span aria-hidden className={`absolute left-2.5 top-8 size-3 animate-twinkle rounded-full bg-gold shadow-[0_0_18px_var(--color-gold)] ${left ? "md:-right-1.5 md:left-auto" : "md:-left-1.5"}`} />
                            <FadeContent blur delay={i * 120} duration={900}>
                                <div className="rounded-2xl border border-gold/20 bg-night/70 p-8 backdrop-blur">
                                    <span className="font-serif text-6xl leading-none text-crimson/70">{String(i + 1).padStart(2, "0")}</span>
                                    <h3 className="mt-1 font-serif text-3xl text-gold">{title}</h3>
                                    {text && <p className="mt-3 whitespace-pre-line text-cream/70">{text}</p>}
                                </div>
                            </FadeContent>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}

export function Events({ events }: { events: EventInfo[] }) {
    const t = useTranslations("events");
    const f = useFormatter();
    return (
        <section id="events" className="mx-auto max-w-6xl px-6 py-32">
            <Title kicker={t("kicker")}>{t("title")}</Title>
            {events.length === 0 && <p className="mx-auto max-w-md text-center font-serif text-xl italic text-cream/70">{t("private")}</p>}
            <div className="flex flex-wrap justify-center gap-6">
                {events.map((e, i) => {
                    const d = new Date(e.date);
                    return (
                        <FadeContent key={e.id} blur delay={i * 150} duration={900} className="w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(25%-1.125rem)]">
                            <SpotlightCard className="h-full border-gold/20! bg-surface! text-center" spotlightColor="rgba(230,57,70,0.25)">
                                <p className="text-xs uppercase tracking-[0.35em] text-ember">{f.dateTime(d, { weekday: "long" })}</p>
                                <p className="mt-2 font-serif text-8xl leading-none text-gold-soft">{f.dateTime(d, { day: "numeric" })}</p>
                                <p className="font-serif text-2xl uppercase tracking-widest text-cream">{f.dateTime(d, { month: "long", year: "numeric" })}</p>
                                <h3 className="mt-6 font-serif text-3xl text-gold">{t(`${e.id}.title`)}</h3>
                                <p className="mt-1 text-sm text-cream/60">{t("at", { time: f.dateTime(d, { hour: "2-digit", minute: "2-digit" }) })}</p>
                                <p className="mt-4 text-cream/80">{e.venue || (t.has(`${e.id}.venue`) ? t(`${e.id}.venue`) : "")}</p>
                                <p className="text-sm text-cream/50">{e.address || (t.has(`${e.id}.address`) ? t(`${e.id}.address`) : "")}</p>
                                <p className="mt-4 text-sm text-cream/70">{t(`${e.id}.text`)}</p>
                            </SpotlightCard>
                        </FadeContent>
                    );
                })}
            </div>
        </section>
    );
}

export function Gallery({ images }: { images: { src: string; alt: string }[] }) {
    const t = useTranslations("gallery");
    if (!images.length) return null;
    return (
        <section id="gallery" className="bg-night">
            <div className="py-4 px-6 text-center">
                <p className="mb-3 text-xs uppercase tracking-[0.45em] text-gold">{t("kicker")}</p>
                <h2 className="font-script text-4xl font-light text-cream sm:text-6xl">{t("title")}</h2>
                <p className="mt-3 text-sm text-cream/50">{t("hint")}</p>
            </div>
            <div className="dome-scroll-safe h-[75svh] md:h-svh">
                <DomeGallery images={images} fit={0.8} minRadius={600} maxVerticalRotationDeg={0} segments={34} dragDampening={2} grayscale={false} overlayBlurColor="#0a0809" />
            </div>
        </section>
    );
}

export function Footer({ hashtag }: { hashtag: string }) {
    const t = useTranslations("footer");
    return (
        <footer className="border-t border-gold/20 py-16 text-center">
            <p className="font-serif text-4xl text-gold-soft">Azaria &amp; Paola</p>
            <p className="mt-3 tracking-widest text-gold">{hashtag}</p>
            <p className="mt-2 text-sm text-cream/50">{t("thanks")}</p>
            <DeveloperContact />
        </footer>
    );
}