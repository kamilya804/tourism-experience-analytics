// OpenStreetMap of visitor countries, coloured by average rating. Leaflet needs `window`,
// so it is imported in an effect (browser only); the server renders the frame and the panel.
import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { fmt, fmtRating, modeLabels, visitModes } from "@/lib/dashboard-data";
import { locateCity, searchPlaces, topCities, type CityStat, type PlaceHit } from "@/lib/map.functions";
import { bandColors, bandLabel, bandOf, MIN_VISITS, PRIOR, thresholds, type Band, type CountryStat, type MapData, type Scale } from "@/lib/map-model";
import { cn } from "@/lib/utils";

export type MapActions = { setScale: (s: Scale) => void; setYear: (y: number | undefined) => void; setMode: (m: string | undefined) => void };

const bands: Band[] = ["green", "yellow", "red", "gray"];
const bandNames: Record<Band, string> = { green: "Très satisfaits", yellow: "Moyennement satisfaits", red: "Peu satisfaits", gray: "Non classés" };

function popupHtml(c: CountryStat, band: Band) {
  const max = Math.max(...c.stars, 1);
  const bars = c.stars
    .map((n, i) => `<div style="display:flex;align-items:center;gap:6px;font-size:11px"><span style="width:18px">${i + 1}★</span><span style="flex:1;height:6px;background:#eef0f3;border-radius:3px"><span style="display:block;height:6px;width:${(n / max) * 100}%;background:${bandColors[band]};border-radius:3px"></span></span><span style="width:34px;text-align:right">${fmt(n)}</span></div>`)
    .join("");
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
  return `<div style="min-width:200px">
    <strong style="font-size:13px">${esc(c.country)}</strong><div style="font-size:11px;color:#6b7280">${esc(c.continent ?? "")}</div>
    <div style="margin:6px 0;font-size:12px">Note ajustée <b>${fmtRating(c.adjusted)}</b> · brute ${fmtRating(c.avg)}<br/>
    ${fmt(c.visits)} visites · ${fmt(c.visitors)} visiteurs · ${Math.round(c.satisfaction)} % satisfaits</div>${bars}</div>`;
}

export function CountryMap({ data, scale, actions }: { data: MapData; scale: Scale; actions: MapActions }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const markers = useRef(new Map<string, Leaflet.CircleMarker>());
  const [L, setL] = useState<typeof Leaflet | null>(null);
  const [hidden, setHidden] = useState<Set<Band>>(new Set());
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<
    | { kind: "country"; stat: CountryStat | undefined; name: string; cities: { city: string; visits: number; avg: number }[] | null }
    | { kind: "city"; stat: CityStat }
    | null
  >(null);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const cityMarker = useRef<Leaflet.Marker | null>(null);

  const t = useMemo(() => thresholds(scale, data.countries), [scale, data.countries]);
  const classified = useMemo(() => data.countries.map((c) => ({ c, band: bandOf(c, t) })), [data.countries, t]);
  const counts = useMemo(() => Object.fromEntries(bands.map((b) => [b, classified.filter((x) => x.band === b).length])) as Record<Band, number>, [classified]);

  // Create the map once, in the browser.
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const lib = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as unknown as typeof Leaflet);
      const m = lib.map(el.current, { worldCopyJump: true, minZoom: 2 }).setView([15, 40], 2);
      lib
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 8,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        })
        .addTo(m);
      map.current = m;
      layer.current = lib.layerGroup().addTo(m);
      setL(lib);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Redraw the markers whenever data, scale or visible classes change.
  useEffect(() => {
    if (!L || !layer.current) return;
    layer.current.clearLayers();
    markers.current.clear();
    const maxVisits = Math.max(...data.countries.map((c) => c.visits), 1);
    for (const { c, band } of [...classified].reverse()) {
      if (hidden.has(band)) continue;
      const marker = L.circleMarker([c.lat, c.lng], {
        radius: 4 + 22 * Math.sqrt(c.visits / maxVisits),
        color: "#ffffff",
        weight: 1.5,
        fillColor: bandColors[band],
        fillOpacity: band === "gray" ? 0.5 : 0.85,
      })
        .bindPopup(popupHtml(c, band))
        .bindTooltip(`${c.country} · ${fmtRating(c.adjusted)}`, { direction: "top" });
      marker.addTo(layer.current);
      markers.current.set(c.country, marker);
    }
  }, [L, classified, hidden, data.countries]);

  // Debounced search in visitor countries and cities.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      searchPlaces({ data: { q } })
        .then(setHits)
        .catch(() => setHits([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const clearCity = () => {
    cityMarker.current?.remove();
    cityMarker.current = null;
  };

  const focusCountry = (country: string) => {
    clearCity();
    setPlaceError(null);
    const stat = data.countries.find((c) => c.country === country);
    setSelected({ kind: "country", stat, name: country, cities: null });
    const mk = markers.current.get(country);
    if (mk && map.current) {
      map.current.flyTo(mk.getLatLng(), 4, { duration: 0.8 });
      mk.openPopup();
    }
    void topCities({ data: { country } }).then((cities) =>
      setSelected((cur) => (cur?.kind === "country" && cur.name === country ? { ...cur, cities } : cur)),
    );
  };

  const focusCity = async (city: string, country: string) => {
    setPlaceError(null);
    try {
      const stat = await locateCity({ data: { city, country } });
      if (!L || !map.current) return;
      clearCity();
      const band = bandOf({ ...stat, adjusted: (stat.avg * stat.visits + PRIOR * data.globalAvg) / (stat.visits + PRIOR) }, t);
      const icon = L.divIcon({
        className: "",
        html: `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:${bandColors[band]};border:3px solid #1f2937;box-shadow:0 0 0 3px #fff"></span>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      cityMarker.current = L.marker([stat.lat, stat.lng], { icon, zIndexOffset: 1000 })
        .bindPopup(
          `<strong>${stat.city.replace(/[&<>"]/g, "")}</strong> · ${stat.country.replace(/[&<>"]/g, "")}<br/>Note moyenne <b>${fmtRating(stat.avg)}</b><br/>${fmt(stat.visits)} visites · ${fmt(stat.visitors)} visiteurs · ${Math.round(stat.satisfaction)} % satisfaits`,
        )
        .addTo(map.current);
      map.current.flyTo([stat.lat, stat.lng], 7, { duration: 0.8 });
      cityMarker.current.openPopup();
      setSelected({ kind: "city", stat });
    } catch (err) {
      setPlaceError(err instanceof Error ? err.message : "Ville introuvable.");
    }
  };

  const pick = (h: PlaceHit) => {
    setQuery("");
    setHits([]);
    if (h.kind === "country") focusCountry(h.country);
    else void focusCity(h.name, h.country);
  };

  const ranked = classified.filter((x) => x.band !== "gray").sort((a, b) => b.c.adjusted - a.c.adjusted);
  const select = "h-8 rounded-md border bg-card px-2 text-xs";

  return (
    <div className="grid h-screen min-w-0 flex-1 grid-cols-[minmax(0,1fr)_20rem]">
      <div className="relative min-h-0">
        <div ref={el} className="absolute inset-0 z-0 bg-[#aad3df]" role="region" aria-label="Carte des pays des visiteurs" />
        {!L && <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Chargement de la carte…</p>}
      </div>

      <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto border-l bg-card p-4">
        <div>
          <h1 className="text-lg font-semibold text-foreground">Satisfaction par pays</h1>
          <p className="text-[11px] text-muted-foreground">
            Pays d'origine des visiteurs · {fmt(data.countries.reduce((s, c) => s + c.visits, 0))} visites · moyenne {fmtRating(data.globalAvg)}
          </p>
        </div>

        <div className="relative">
          <label className="flex items-center gap-2 rounded-md border bg-card px-2.5">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Aller à un pays ou une ville…"
              aria-label="Rechercher un pays ou une ville"
              className="h-9 min-w-0 flex-1 bg-transparent text-xs outline-none"
            />
            {searching && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
          </label>
          {hits.length > 0 && (
            <ul className="absolute inset-x-0 top-10 z-[1000] max-h-72 overflow-y-auto rounded-md border bg-card p-1 shadow-lg">
              {hits.map((h) => (
                <li key={`${h.kind}-${h.name}-${h.country}`}>
                  <button type="button" onClick={() => pick(h)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-accent">
                    <MapPin className={cn("size-3.5", h.kind === "country" ? "text-primary" : "text-muted-foreground")} />
                    <span className="flex-1 truncate">
                      {h.name}
                      {h.kind === "city" && <span className="text-muted-foreground"> · {h.country}</span>}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{h.kind === "country" ? "pays" : "ville"} · {fmt(h.visits)} v.</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {placeError && <p role="alert" className="rounded-md bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive">{placeError}</p>}

        {selected && (
          <section className="rounded-md border p-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-foreground">{selected.kind === "country" ? selected.name : `${selected.stat.city}, ${selected.stat.country}`}</p>
                <p className="text-[10px] text-muted-foreground">{selected.kind === "country" ? "Pays" : "Ville de visiteurs"}</p>
              </div>
              <button type="button" aria-label="Fermer" onClick={() => { setSelected(null); clearCity(); }} className="rounded p-1 text-muted-foreground hover:bg-accent">
                <X className="size-3.5" />
              </button>
            </div>
            {(() => {
              const st = selected.kind === "country" ? selected.stat : selected.stat;
              if (!st) return <p className="mt-2 text-muted-foreground">Aucune visite pour ces filtres.</p>;
              return (
                <dl className="mt-2 grid grid-cols-3 gap-1.5 text-center">
                  {[
                    ["Note", fmtRating(st.avg)],
                    ["Visites", fmt(st.visits)],
                    ["Satisfaits", `${Math.round(st.satisfaction)} %`],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded bg-surface p-1.5">
                      <dt className="text-[9px] uppercase text-muted-foreground">{k}</dt>
                      <dd className="font-semibold text-foreground">{v}</dd>
                    </div>
                  ))}
                </dl>
              );
            })()}
            {selected.kind === "country" && (
              <div className="mt-2">
                <p className="mb-1 text-[10px] uppercase text-muted-foreground">Villes principales</p>
                {selected.cities === null ? (
                  <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                ) : (
                  <ul>
                    {selected.cities.map((c) => (
                      <li key={c.city}>
                        <button type="button" onClick={() => void focusCity(c.city, selected.name)} className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-accent">
                          <span className="flex-1 truncate">{c.city}</span>
                          <span className="text-[10px] text-muted-foreground">{fmt(c.visits)} v.</span>
                          <span className="w-9 text-right tabular-nums">{fmtRating(c.avg)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        )}

        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Année" className={select} value={data.filters.year ?? ""} onChange={(e) => actions.setYear(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">Toutes les années</option>
            {data.years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
          <select aria-label="Mode de visite" className={select} value={data.filters.mode ?? ""} onChange={(e) => actions.setMode(e.target.value || undefined)}>
            <option value="">Tous les modes</option>
            {visitModes.map((m) => (
              <option key={m} value={m}>
                {modeLabels[m]}
              </option>
            ))}
          </select>
        </div>

        <div role="radiogroup" aria-label="Échelle de couleurs" className="grid grid-cols-2 gap-1 rounded-md bg-surface p-1 text-[11px]">
          {(["relative", "absolute"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={scale === s}
              onClick={() => actions.setScale(s)}
              className={cn("rounded px-2 py-1.5", scale === s ? "bg-card font-medium text-foreground shadow-card" : "text-muted-foreground")}
            >
              {s === "absolute" ? "Échelle fixe (0-2-4-5)" : "Équilibrée (3 tiers)"}
            </button>
          ))}
        </div>

        <ul className="grid gap-1.5" aria-label="Légende">
          {bands.map((b) => (
            <li key={b}>
              <button
                type="button"
                onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(b)) n.delete(b); else n.add(b); return n; })}
                aria-pressed={!hidden.has(b)}
                className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent", hidden.has(b) && "opacity-40")}
              >
                <span className="size-3 rounded-full" style={{ backgroundColor: bandColors[b] }} />
                <span className="flex-1">
                  <span className="font-medium text-foreground">{bandNames[b]}</span>
                  <span className="block text-[10px] text-muted-foreground">{bandLabel(b, t)}</span>
                </span>
                <span className="rounded bg-surface px-1.5 text-[10px]">{counts[b]}</span>
              </button>
            </li>
          ))}
        </ul>

        <p className="rounded-md bg-surface p-2.5 text-[10px] leading-relaxed text-muted-foreground">
          La couleur suit la <b>note ajustée</b> : la moyenne du pays, complétée par {PRIOR} visites fictives à la moyenne
          générale. Un pays avec 1 visite notée 5 ne passe donc pas devant un pays de 2 000 visites. Taille du point : nombre de
          visites. Pays de moins de {MIN_VISITS} visites en gris.
          {scale === "absolute" && counts.red === 0 && " Aucun pays sous 2/5 : l'échelle relative distingue mieux les pays."}
        </p>

        <div className="grid gap-3 text-xs">
          {[
            { title: "Les mieux notés", rows: ranked.slice(0, 5) },
            { title: "Les moins bien notés", rows: ranked.slice(-5).reverse() },
          ].map(({ title, rows }) => (
            <div key={title}>
              <p className="mb-1 font-medium text-foreground">{title}</p>
              <ul>
                {rows.map(({ c, band }) => (
                  <li key={c.country}>
                    <button type="button" onClick={() => focusCountry(c.country)} className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-accent">
                      <span className="size-2 rounded-full" style={{ backgroundColor: bandColors[band] }} />
                      <span className="flex-1 truncate">{c.country}</span>
                      <span className="text-[10px] text-muted-foreground">{fmt(c.visits)} v.</span>
                      <span className="w-9 text-right font-medium tabular-nums">{fmtRating(c.adjusted)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {data.missingCoordinates.length > 0 && (
          <p className="text-[10px] text-muted-foreground">Sans coordonnées : {data.missingCoordinates.join(", ")}.</p>
        )}
      </aside>
    </div>
  );
}
