// Préférences du visiteur, gardées dans le navigateur (localStorage) et partagées par toutes les
// pages : nom et photo affichés, destination préférée, défilement de la bannière, alertes.
import { useSyncExternalStore } from "react";
import { currentUser } from "./dashboard-data";

export const destinations = ["Toutes", "Bali", "Yogyakarta", "Malang"] as const;
export type Destination = (typeof destinations)[number];

export type Preferences = {
  displayName: string;
  avatar: string;
  destination: Destination;
  autoplayHero: boolean;
  showAlerts: boolean;
  compactAgenda: boolean;
};

export const defaultPreferences: Preferences = {
  displayName: currentUser.name,
  avatar: currentUser.avatar,
  destination: "Toutes",
  autoplayHero: true,
  showAlerts: true,
  compactAgenda: false,
};

const KEY = "tourex.preferences.v1";
const EVENT = "tourex:preferences";
let cache: Preferences | null = null;

function read(): Preferences {
  if (typeof window === "undefined") return defaultPreferences;
  if (cache) return cache;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<Preferences>;
    const merged = { ...defaultPreferences, ...raw };
    if (!destinations.includes(merged.destination)) merged.destination = "Toutes";
    if (typeof merged.displayName !== "string" || !merged.displayName.trim()) merged.displayName = defaultPreferences.displayName;
    if (typeof merged.avatar !== "string") merged.avatar = defaultPreferences.avatar;
    cache = merged;
  } catch {
    cache = defaultPreferences;
  }
  return cache;
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function setPreferences(patch: Partial<Preferences>) {
  cache = { ...read(), ...patch };
  window.localStorage.setItem(KEY, JSON.stringify(cache));
  window.dispatchEvent(new Event(EVENT));
}

export function resetPreferences() {
  window.localStorage.removeItem(KEY);
  cache = null;
  window.dispatchEvent(new Event(EVENT));
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, read, () => defaultPreferences);
}

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/** Ouvre la recherche globale (palette de commandes) depuis n'importe quel bouton. */
export const openGlobalSearch = () => window.dispatchEvent(new Event("tourex:search"));

/** Nom à enregistrer comme auteur d'une note (hors rendu React). */
export const readAuthor = () => read().displayName;
