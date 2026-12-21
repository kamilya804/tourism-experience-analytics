import { useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { UserAvatar } from "@/components/dashboard/sidebar";
import { Switch } from "@/components/ui/switch";
import { currentUser } from "@/lib/dashboard-data";
import { placePhotos } from "@/lib/place-photos";
import {
  defaultPreferences,
  destinations,
  resetPreferences,
  setPreferences,
  usePreferences,
  type Destination,
} from "@/lib/preferences";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/parametres")({
  head: () => ({ meta: [{ title: "Paramètres — TourEx" }] }),
  component: Parametres,
});

// Portraits proposés (Unsplash) en plus de l'URL libre.
const avatarChoices = [
  defaultPreferences.avatar,
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=160&h=160&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=160&h=160&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=160&h=160&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=160&h=160&fit=crop&crop=faces",
];

function Row({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t px-5 py-4 first:border-t-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Parametres() {
  const prefs = usePreferences();
  const [name, setName] = useState(prefs.displayName);
  const [avatar, setAvatar] = useState(prefs.avatar);
  const [saved, setSaved] = useState(false);

  const saveProfile = (e: FormEvent) => {
    e.preventDefault();
    const url = avatar.trim();
    setPreferences({ displayName: name.trim() || defaultPreferences.displayName, avatar: /^https?:\/\/|^\//.test(url) ? url : "" });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <AppShell className="bg-[#eef1f5]">
      <main className="mx-auto w-full max-w-3xl p-4 lg:p-6">
        <h1 className="text-2xl font-semibold text-foreground">Paramètres</h1>
        <p className="text-sm text-muted-foreground">
          Réglages enregistrés dans ce navigateur et appliqués à toutes les pages.
        </p>

        {/* Profil */}
        <form onSubmit={saveProfile} className="mt-5 rounded-lg border bg-card shadow-card">
          <h2 className="border-b px-5 py-4 text-[15px] font-semibold text-foreground">Profil affiché</h2>
          <div className="grid gap-5 p-5 sm:grid-cols-[auto_minmax(0,1fr)]">
            <UserAvatar className="size-20 text-xl" ring={false} />
            <div className="grid gap-3">
              <label className="grid gap-1 text-xs text-muted-foreground">
                Nom affiché
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  className="h-9 rounded-md border bg-card px-3 text-sm text-foreground"
                />
              </label>
              <div className="grid gap-1 text-xs text-muted-foreground">
                Photo de profil
                <div className="flex flex-wrap gap-2">
                  {avatarChoices.map((url) => (
                    <button
                      key={url}
                      type="button"
                      aria-label="Choisir cette photo"
                      aria-pressed={avatar === url}
                      onClick={() => setAvatar(url)}
                      className={cn("rounded-full ring-offset-2", avatar === url && "ring-2 ring-primary")}
                    >
                      <img src={url} alt="" referrerPolicy="no-referrer" className="size-10 rounded-full object-cover" />
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={avatar === ""}
                    onClick={() => setAvatar("")}
                    className={cn("flex size-10 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground ring-offset-2", avatar === "" && "ring-2 ring-primary")}
                  >
                    Init.
                  </button>
                </div>
                <input
                  value={avatar}
                  onChange={(e) => setAvatar(e.target.value)}
                  placeholder="ou collez l'adresse d'une image (https://…)"
                  className="mt-1 h-9 rounded-md border bg-card px-3 text-sm text-foreground"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Identifiant visiteur : n° {currentUser.visitorId} (base MongoDB). <Link to="/compte" className="text-primary hover:underline">Voir mon compte</Link>
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 border-t px-5 py-3">
            {saved && (
              <span className="flex items-center gap-1 text-xs text-success">
                <Check className="size-4" /> Enregistré
              </span>
            )}
            <button type="submit" className="rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              Enregistrer le profil
            </button>
          </div>
        </form>

        {/* Voyage */}
        <section className="mt-4 rounded-lg border bg-card shadow-card">
          <h2 className="border-b px-5 py-4 text-[15px] font-semibold text-foreground">Voyage</h2>
          <div className="px-5 py-4">
            <p className="text-sm font-medium text-foreground">Destination préférée</p>
            <p className="text-xs text-muted-foreground">Filtre choisi par défaut dans « Explorer les voyages » du tableau de bord.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {destinations.map((d) => {
                const photo = d === "Toutes" ? placePhotos["Bali"]?.[1] : placePhotos[d]?.[0];
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={prefs.destination === d}
                    onClick={() => setPreferences({ destination: d as Destination })}
                    className={cn(
                      "relative h-20 overflow-hidden rounded-lg border-2 text-left",
                      prefs.destination === d ? "border-primary" : "border-transparent",
                    )}
                  >
                    {photo && <img src={photo.thumb || photo.url} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />}
                    <span className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                    <span className="absolute bottom-2 left-2 text-sm font-semibold text-white">{d}</span>
                    {prefs.destination === d && (
                      <span className="absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-primary text-white">
                        <Check className="size-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Affichage */}
        <section className="mt-4 rounded-lg border bg-card shadow-card">
          <h2 className="border-b px-5 py-4 text-[15px] font-semibold text-foreground">Affichage et notifications</h2>
          <Row title="Défilement automatique des photos" text="La bannière de Bali change de photo toutes les 6 secondes.">
            <Switch checked={prefs.autoplayHero} onCheckedChange={(v) => setPreferences({ autoplayHero: v })} aria-label="Défilement automatique des photos" />
          </Row>
          <Row title="Alertes du tableau de bord" text="Pastille rouge et liste des alertes dans l'en-tête.">
            <Switch checked={prefs.showAlerts} onCheckedChange={(v) => setPreferences({ showAlerts: v })} aria-label="Alertes du tableau de bord" />
          </Row>
          <Row title="Agenda compact" text="Masque les derniers avis et le champ de note du panneau de droite du tableau de bord.">
            <Switch checked={prefs.compactAgenda} onCheckedChange={(v) => setPreferences({ compactAgenda: v })} aria-label="Agenda compact" />
          </Row>
        </section>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => {
              resetPreferences();
              setName(defaultPreferences.displayName);
              setAvatar(defaultPreferences.avatar);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-sm text-foreground hover:bg-accent"
          >
            <RotateCcw className="size-4" /> Rétablir les réglages par défaut
          </button>
        </div>
      </main>
    </AppShell>
  );
}
