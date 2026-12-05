import "server-only";

// DEFAULT content of the public site: what it shows before anything is saved in the admin.
// The live values come from the database: ceremonies → event_settings (lib/events.ts), photos, gallery, story,
// texts → site_content (lib/site.ts). The ceremony ids are fixed (lib/ceremonies.ts).
// Server only: the couple's details must never end up in the JavaScript sent to browsers.

export const wedding = {
  hashtag: "#AzariaEtPaola",
  city: "Kinshasa", // TODO
  couple: {
    bride: {
      firstName: "Paola",
      lastName: "Odimba",
      bio: "TODO: a few warm lines about Paola.",
      photo: "/api/photo/couple/paola2.jpeg",
    },
    groom: {
      firstName: "Azaria",
      lastName: "Mbiye",
      bio: "TODO: a few warm lines about Azaria.",
      photo: "/api/photo/couple/azaria.jpeg", // files in photos/: private, served by /api/photo (lib/photos.ts)
    },
  },
  story: [
    {
      year: "TODO",
      title: "The first meeting",
      text: "TODO: how it all began.",
    },
    {
      year: "TODO",
      title: "The first 'I love you'",
      text: "TODO: a memory to share.",
    },
    {
      year: "TODO",
      title: "The proposal",
      text: "TODO: the question, the answer.",
    },
  ],
  events: [
    {
      id: "customary",
      date: "2027-01-24T10:00:00+01:00",
      venue: "Résidence de la famille Odimba",
      address: "Avenue des Acacias, Ngaliema, Kinshasa",
    },
    {
      id: "civil",
      date: "2027-01-30T10:00:00+01:00",
      venue: "Maison communale de la Gombe",
      address: "Avenue de la Mission, Gombe, Kinshasa",
    },
    {
      id: "talk",
      date: "2027-01-31T13:00:00+01:00",
      venue: "Salle du Royaume de Tshiela",
      address: "Avenue Tshela, Croisement Rue Kasavubu, Kinshasa",
    },
    {
      id: "party",
      date: "2027-01-31T19:30:00+01:00",
      venue: "Salle de fête Le Prestige",
      address: "Avenue du Commerce, Gombe, Kinshasa",
    },
  ],
  storyIds: ["meeting", "love", "proposal", "forever"],
  couplePhoto: "/api/photo/couple/together.jpeg",
  gallery: [
    {
      src: "/api/photo/gallery/1.jpeg",
      alt: "Azaria and Paola, photo 1",
    },
    {
      src: "/api/photo/gallery/2.jpeg",
      alt: "Azaria and Paola, photo 2",
    },
    {
      src: "/api/photo/gallery/3.jpeg",
      alt: "Azaria and Paola, photo 3",
    },
    {
      src: "/api/photo/gallery/4.jpeg",
      alt: "Azaria and Paola, photo 4",
    },
    {
      src: "/api/photo/gallery/5.jpeg",
      alt: "Azaria and Paola, photo 5",
    },
    {
      src: "/api/photo/gallery/6.jpeg",
      alt: "Azaria and Paola, photo 6",
    },
    {
      src: "/api/photo/gallery/7.jpeg",
      alt: "Azaria and Paola, photo 7",
    },
    {
      src: "/api/photo/gallery/8.jpeg",
      alt: "Azaria and Paola, photo 8",
    },
    {
      src: "/api/photo/gallery/9.jpeg",
      alt: "Azaria and Paola, photo 9",
    },
    {
      src: "/api/photo/gallery/10.jpeg",
      alt: "Azaria and Paola, photo 10",
    },
    {
      src: "/api/photo/gallery/11.jpeg",
      alt: "Azaria and Paola, photo 11",
    },
    {
      src: "/api/photo/gallery/12.jpeg",
      alt: "Azaria and Paola, photo 12",
    },
  ] as { src: string; alt: string }[], // e.g. [{ src: "/api/photo/gallery/1.jpg", alt: "Azaria and Paola, photo 1" }]
};
