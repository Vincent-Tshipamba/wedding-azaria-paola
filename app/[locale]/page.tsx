import { Hero } from "@/components/Hero";
import { PrivateWelcome } from "@/components/PrivateWelcome";
import { isAdmin } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { Couple, Story, Events, Gallery, Footer, Marquee, Together } from "@/components/Sections";
import { getVisibleEvents, nextEventDate } from "@/lib/events";
import { currentGuest } from "@/lib/guest-session";
import { getSiteContent } from "@/lib/site";
import { pick } from "@/lib/site-shared";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const guest = await currentGuest(); // null = not recognised (or the admin)
  // The site is private: a visitor who didn't come through an invitation sees no names, photos or dates.
  if (!guest && !(await isAdmin())) return <PrivateWelcome />;
  const events = await getVisibleEvents(locale); // only the ceremonies this visitor is invited to
  const site = await getSiteContent(); // photos, texts, gallery… edited in Admin → Site
  const first = events[0]?.date;
  const last = events[events.length - 1]?.date;
  const next = nextEventDate(events) ?? last;
  return (
    <main>
      <Navbar />
      <Hero
        dates={first && last && next ? { first, last, next } : null}
        guest={guest && { name: guest.name, status: guest.status, invitationHref: `/${locale}/invitation/${guest.token}` }}
      />
      <Marquee date={first} hashtag={site.hashtag} />
      <Couple photos={site.photos} bios={{ bride: pick(site.texts.brideBio, locale), groom: pick(site.texts.groomBio, locale) }} />
      <Together photo={site.photos.together} quote={pick(site.texts.quote, locale)} />
      <Story steps={site.story.map((s) => ({ id: s.id, title: pick(s.title, locale), text: pick(s.text, locale) }))} />
      <Events events={events} />
      <Gallery images={site.gallery} />
      <Footer hashtag={site.hashtag} />
    </main>
  );
}