// Shapes, labels and formatting for the tourism dashboard.
// The data itself comes from MongoDB Atlas (database `tourism_analytics`) through the server
// functions in `tourism.functions.ts`; this file stays free of server code so components can
// import it.

export type VisitMode = "Couples" | "Family" | "Friends" | "Solo" | "Business";
export const visitModes: VisitMode[] = ["Couples", "Family", "Friends", "Solo", "Business"];

export const modeLabels: Record<string, string> = {
  Couples: "Couples",
  Family: "Familles",
  Friends: "Amis",
  Solo: "Solo",
  Business: "Affaires",
};

export const continentLabels: Record<string, string> = {
  Asia: "Asie",
  "Australia & Oceania": "Océanie",
  Europe: "Europe",
  America: "Amérique",
  Africa: "Afrique",
};

export type Person = { id: number; city: string | null; country: string };

export type TourEvent = {
  id: string;
  title: string;
  date: string; // yyyy-MM-dd
  start: string; // HH:mm
  end: string;
  attraction: { id: number; name: string; type: string; city: string };
  audience: VisitMode;
  organizer: Person;
  participants: Person[];
  createdAt: string;
};

export type Message = {
  id: string;
  from: Person;
  text: string;
  event: { title: string; date: string } | null;
  sentAt: string;
};

export type Attraction = {
  id: number;
  name: string;
  type: string;
  city: string;
  visits: number;
  avgRating: number;
};

export type Alert = { id: string; level: "warning" | "info"; title: string; text: string };

export type Dashboard = {
  today: string; // yyyy-MM-dd, UTC, decided by the server so SSR and browser agree
  stats: { visitors: number; visits: number; avgRating: number; upcomingEvents: number };
  satisfaction: { year: number; half: 1 | 2; visits: number; satisfied: number }[];
  monthly: { year: number; month: number; visits: number; satisfied: number }[];
  continents: { name: string; visitors: number }[];
  attractions: Attraction[];
  topByMode: { mode: VisitMode; attraction: string; visits: number }[];
  latestVisits: {
    id: number;
    user: Person;
    attraction: string;
    mode: VisitMode;
    rating: number;
    year: number;
    month: number;
  }[];
  events: TourEvent[];
  messages: Message[];
  alerts: Alert[];
};

// Utilisateur connecté (profil de démonstration). Photo : Unsplash.
// Pour mettre votre propre photo, déposez-la dans public/avatars/ et changez "avatar"
// (par exemple "/avatars/moi.jpg").
export const currentUser = {
  name: "Rayan Benali",
  role: "Visiteur",
  // Identifiant du visiteur dans MongoDB (users / visits) : utilisé par Compte, Messagerie et les événements.
  visitorId: 63656,
  initials: "RB",
  avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=160&h=160&fit=crop&crop=faces",
};

const numberFr = new Intl.NumberFormat("fr-FR");
export const fmt = (n: number) => numberFr.format(n);
export const fmtRating = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const monthsShort = ["Janv", "Févr", "Mars", "Avr", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];

// Dates are shown in UTC: the server and the browser can disagree on the local time zone,
// and a different string on each side breaks React hydration.
export const utcDay = (iso: string) => iso.slice(0, 10);
export const fmtTimeUtc = (iso: string) => new Date(iso).toISOString().slice(11, 16);
export const fmtDateUtc = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleDateString("fr-FR", { ...opts, timeZone: "UTC" });
export const parseDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};

export const visitorName = (p: Person) => `Visiteur ${p.id}`;
export const visitorPlace = (p: Person) => [p.city, p.country].filter(Boolean).join(", ");
