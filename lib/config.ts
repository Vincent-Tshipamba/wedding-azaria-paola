export const DRINKS = [
  "Primus",
  "Likofi",
  "Tembo",
  "Turbo King",
  "Mützig",
  "Nkoyi",
  "Wine",
  "Soft drink",
  "Coca",
  "Fanta",
  "Vitalo",
  "Top",
  "Maltina",
  "Energy Malt",
  "Water",
] as const;
export const STATUSES = ["pending", "confirmed", "declined"] as const;

// Admin labels (French only)
export const STATUS_LABELS: Record<(typeof STATUSES)[number], string> = {
  pending: "En attente",
  confirmed: "Confirmé",
  declined: "Décliné",
};

export const EVENT_LABELS: Record<string, string> = {
  customary: "Mariage coutumier",
  civil: "Mariage civil",
  talk: "Discours de mariage",
  party: "Soirée dansante",
};

export const COMPANIONS = ["none", "wife", "husband"] as const;

// DEFAULT drinks list and their labels. The live list is edited in Admin → Boissons (site_content "drinks").
// Brand names stay as they are; generic drinks are translated.
export const DRINK_LABELS: Record<string, { fr: string; en: string }> = {
  Wine: { fr: "Vin", en: "Wine" },
  "Soft drink": { fr: "Boisson gazeuse", en: "Soft drink" },
  Water: { fr: "Eau", en: "Water" },
};

// Who invited the guest (the bride or the groom)
// Stored value stays "azarias" (existing rows); only the label shows the correct name.
export const INVITERS = ["paola", "azarias"] as const;
export const INVITER_LABELS: Record<(typeof INVITERS)[number], string> = { paola: "Paola", azarias: "Azaria" };

// The developer's contact, in the footer of the public site (for guests who would like the same system for their wedding).
export const DEVELOPER_CONTACT = {
  call: { number: "+243826869063", label: "+243 826 869 063" }, // normal calls
  whatsapp: { number: "212784142146", label: "+212 784 142 146" }, // WhatsApp (wa.me link: digits only)
};
