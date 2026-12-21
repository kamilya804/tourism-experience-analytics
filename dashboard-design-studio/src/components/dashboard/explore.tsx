import { useEffect, useMemo, useState } from "react";
import { usePreferences } from "@/lib/preferences";
import { Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Compass, MapPin, Star, Users } from "lucide-react";
import { Panel } from "@/components/dashboard/card";
import { modeLabels, type Attraction, type TourEvent } from "@/lib/dashboard-data";
import { photoFor, placePhotos, type PlacePhoto } from "@/lib/place-photos";
import { cn } from "@/lib/utils";

const nb = (n: number) => n.toLocaleString("fr-FR");
const CITIES = ["Toutes", "Bali", "Yogyakarta", "Malang"] as const;
type City = (typeof CITIES)[number];

function Credit({ photo, className }: { photo: PlacePhoto; className?: string }) {
  if (!photo.author) return null;
  return (
    <span className={cn("text-[10px] text-white/80", className)}>
      Photo{" "}
      <a href={photo.author_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
        {photo.author}
      </a>{" "}
      /{" "}
      <a href={photo.photo_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
        Unsplash
      </a>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Bannière : diaporama de photos de Bali avec les chiffres clés et l'accès au guide
// ---------------------------------------------------------------------------
const HERO_SLIDES: { place: string; label: string; index?: number }[] = [
  { place: "Bali", label: "Bali, terre de temples et de rizières" },
  { place: "Tegalalang Rice Terrace", label: "Rizières de Tegalalang" },
  { place: "Tanah Lot Temple", label: "Temple de Tanah Lot" },
  { place: "Uluwatu Temple", label: "Temple d'Uluwatu" },
  { place: "Bali", label: "Bali, entre plages et temples", index: 1 },
  { place: "Sacred Monkey Forest Sanctuary", label: "Forêt des singes d'Ubud" },
];

export function BaliHero({ visits, rating }: { visits: number; rating: number }) {
  const slides = useMemo(
    () =>
      HERO_SLIDES.map((s) => ({ ...s, photo: photoFor(s.place, s.index ?? 0) })).filter(
        (s): s is typeof s & { photo: PlacePhoto } => Boolean(s.photo),
      ),
    [],
  );
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const { autoplayHero } = usePreferences();

  useEffect(() => {
    if (!autoplayHero || paused || slides.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [autoplayHero, paused, slides.length]);

  if (!slides.length) return null;
  const slide = slides[i]!;
  const go = (d: number) => setI((v) => (v + d + slides.length) % slides.length);

  return (
    <section
      className="relative isolate h-64 overflow-hidden rounded-md shadow-card sm:h-72"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carrousel"
      aria-label="Photos de Bali"
    >
      {slides.map((s, k) => (
        <img
          key={`${s.place}-${k}`}
          src={s.photo.url}
          alt={s.photo.alt || s.label}
          referrerPolicy="no-referrer"
          loading={k === 0 ? "eager" : "lazy"}
          className={cn(
            "absolute inset-0 -z-10 size-full object-cover transition-opacity duration-1000",
            k === i ? "opacity-100" : "opacity-0",
          )}
        />
      ))}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/35 to-transparent" />

      <div className="flex h-full flex-col justify-between p-5 text-white sm:p-6">
        <div className="max-w-lg">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/80">Selamat datang en Indonésie</p>
          <h2 className="mt-2 text-2xl font-semibold leading-tight sm:text-3xl">{slide.label}</h2>
          <p className="mt-2 text-sm text-white/85">
            {nb(visits)} visites notées {rating.toFixed(2).replace(".", ",")}/5 en moyenne à Bali, Yogyakarta et Malang.
            Trouvez la prochaine expérience à proposer à vos visiteurs.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/guide"
              className="inline-flex items-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-white/90"
            >
              <Compass className="size-4" /> Demander au guide
            </Link>
            <Link
              to="/guide"
              search={{ onglet: "plan" }}
              className="inline-flex items-center gap-2 rounded-md border border-white/60 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <CalendarDays className="size-4" /> Planifier un voyage
            </Link>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {slides.map((s, k) => (
              <button
                key={k}
                type="button"
                aria-label={`Photo ${k + 1} : ${s.label}`}
                aria-current={k === i}
                onClick={() => setI(k)}
                className={cn("h-1.5 rounded-full bg-white/50 transition-all", k === i ? "w-6 bg-white" : "w-1.5")}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Credit photo={slide.photo} className="hidden sm:inline" />
            <button type="button" aria-label="Photo précédente" onClick={() => go(-1)} className="rounded-full bg-black/30 p-1.5 hover:bg-black/50">
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" aria-label="Photo suivante" onClick={() => go(1)} className="rounded-full bg-black/30 p-1.5 hover:bg-black/50">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Explorateur : événements à venir (un clic ouvre le jour dans l'agenda) et lieux à découvrir
// ---------------------------------------------------------------------------
function EventCard({ event, onSelect }: { event: TourEvent; onSelect?: ((day: string) => void) | undefined }) {
  const photo = photoFor(event.attraction.name) ?? photoFor(event.attraction.city);
  const day = parseISO(event.date);
  return (
    <button
      type="button"
      onClick={() => onSelect?.(event.date)}
      title="Voir ce jour dans l'agenda"
      className="group w-60 shrink-0 snap-start overflow-hidden rounded-md border bg-card text-left shadow-card transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
    >
      <div className="relative h-32 overflow-hidden bg-muted">
        {photo && (
          <img
            src={photo.thumb || photo.url}
            alt={event.attraction.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}
        <div className="absolute left-2 top-2 rounded-md bg-white/95 px-2 py-1 text-center leading-none text-slate-900 shadow">
          <span className="block text-base font-semibold">{format(day, "d")}</span>
          <span className="block text-[10px] uppercase">{format(day, "MMM", { locale: fr })}</span>
        </div>
        <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white">
          {modeLabels[event.audience] ?? event.audience}
        </span>
      </div>
      <div className="grid gap-1.5 p-3">
        <h3 className="line-clamp-1 text-sm font-semibold text-foreground" title={event.title}>
          {event.title}
        </h3>
        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">
            {event.attraction.name} · {event.attraction.city}
          </span>
        </p>
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="size-3" /> {event.start}–{event.end}
          </span>
          <span className="flex items-center gap-1">
            <Users className="size-3" /> {event.participants.length + 1}
          </span>
        </div>
      </div>
    </button>
  );
}

function PlaceCard({ attraction }: { attraction: Attraction }) {
  const photo = photoFor(attraction.name);
  return (
    <Link
      to="/attractions"
      search={{ city: attraction.city }}
      className="group relative block h-36 overflow-hidden rounded-md bg-muted shadow-card"
      title={`Voir les attractions de ${attraction.city}`}
    >
      {photo && (
        <img
          src={photo.thumb || photo.url}
          alt={attraction.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3 text-white">
        <p className="line-clamp-1 text-sm font-semibold">{attraction.name}</p>
        <p className="flex items-center gap-2 text-[11px] text-white/85">
          <span className="flex items-center gap-0.5">
            <Star className="size-3 fill-amber-300 text-amber-300" />
            {attraction.avgRating.toFixed(2).replace(".", ",")}
          </span>
          <span>{nb(attraction.visits)} visites</span>
          <span className="truncate">{attraction.city}</span>
        </p>
      </div>
    </Link>
  );
}

export function TripExplorer({
  events,
  attractions,
  today,
  onSelectDay,
}: {
  events: TourEvent[];
  attractions: Attraction[];
  today: string;
  onSelectDay?: (day: string) => void;
}) {
  const { destination } = usePreferences();
  const [city, setCity] = useState<City>("Toutes");
  // Destination préférée (Paramètres) : filtre par défaut, appliqué une fois côté navigateur.
  useEffect(() => setCity(destination as City), [destination]);
  const inCity = (c: string) => city === "Toutes" || c === city;

  const upcoming = useMemo(
    () =>
      events
        .filter((e) => e.date >= today && inCity(e.attraction.city))
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, today, city],
  );

  const places = useMemo(
    () =>
      attractions
        .filter((a) => inCity(a.city) && placePhotos[a.name])
        .sort((a, b) => b.avgRating - a.avgRating)
        .slice(0, 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attractions, city],
  );

  return (
    <Panel className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-foreground">Explorer les voyages</h2>
          <p className="text-xs text-muted-foreground">Événements à venir et lieux à faire découvrir. Cliquez sur un événement pour l'ouvrir dans l'agenda.</p>
        </div>
        <div role="tablist" aria-label="Destination" className="flex flex-wrap gap-1.5">
          {CITIES.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={city === c}
              onClick={() => setCity(c)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                city === c ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Événements */}
      <section aria-label="Événements à venir" className="grid gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <CalendarDays className="size-4 text-primary" /> Événements à venir
          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-medium text-primary">{upcoming.length}</span>
        </h3>
        {upcoming.length ? (
          <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
            {upcoming.slice(0, 12).map((e) => (
              <EventCard key={e.id} event={e} onSelect={onSelectDay} />
            ))}
          </div>
        ) : (
          <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
            Aucun événement prévu {city === "Toutes" ? "" : `à ${city} `}pour le moment. Créez-en un depuis l'agenda.
          </p>
        )}
      </section>

        {/* Lieux à découvrir */}
        <section aria-label="Lieux à découvrir" className="grid content-start gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Star className="size-4 text-primary" /> Les mieux notés à découvrir
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
            {places.map((a) => (
              <PlaceCard key={a.id} attraction={a} />
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground">Photos : Unsplash. Un clic ouvre le guide.</p>
        </section>
    </Panel>
  );
}
