import { Hero } from "@/components/Hero";
import { Navbar } from "@/components/Navbar";
import { Couple, Story, Events, Gallery, Footer, Marquee, Together } from "@/components/Sections";
import { getVisibleEvents, nextEventDate } from "@/lib/events";
import { currentGuest } from "@/lib/guest-session";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const events = await getVisibleEvents(locale); // only the ceremonies this visitor is invited to
  const guest = await currentGuest(); // null = not recognised (or the admin)
  const first = events[0]?.date;
  const last = events[events.length - 1]?.date;
  const next = nextEventDate(events) ?? last;
  return (
    <main>
      <Navbar />
      <Hero
        dates={first && last && next ? { first, last, next } : null}
        guest={guest && { name: guest.name, companion: guest.companion, status: guest.status, invitationHref: `/${locale}/invitation/${guest.token}` }}
      />
      <Marquee date={first} />
      <Couple />
      <Together />
      <Story />
      <Events events={events} />
      <Gallery />
      <Footer />
    </main>
  );
}