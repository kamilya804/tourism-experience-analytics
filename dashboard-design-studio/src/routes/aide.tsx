import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, MessageCircle, Search, Sparkles } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { allPages } from "@/components/dashboard/sidebar";
import { openGlobalSearch } from "@/lib/preferences";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/aide")({
  head: () => ({ meta: [{ title: "Aide et support — TourEx" }] }),
  component: Aide,
});

const faq: { q: string; a: string; to?: "/guide" | "/calendrier" | "/messagerie" | "/carte" | "/attractions" | "/parametres" | "/compte" | "/visiteurs"; link?: string }[] = [
  {
    q: "D'où viennent les chiffres affichés ?",
    a: "De la base MongoDB Atlas « tourism_analytics » : 52 930 visites notées par 33 530 visiteurs, sur 30 attractions de Bali, Yogyakarta et Malang. Les pages Visiteurs, Attractions, Carte et Rapports les analysent en direct.",
    to: "/attractions",
    link: "Explorer les attractions",
  },
  {
    q: "Comment fonctionne le Guide Indonésie ?",
    a: "C'est un assistant IA : il cherche les fiches du dataset les plus proches de votre question (base ChromaDB), puis Gemini rédige la réponse en citant ces chiffres. La page « Planifier un voyage » classe d'abord les attractions avec notre modèle (visiteurs similaires, style, risque de déception), puis l'IA en tire un itinéraire jour par jour.",
    to: "/guide",
    link: "Ouvrir le guide",
  },
  {
    q: "Comment créer ou modifier un événement ?",
    a: "Dans le Calendrier, le bouton + ou le crayon d'un événement ouvre le formulaire. Depuis le tableau de bord, la zone « Nouvel événement » fait la même chose. Tout est enregistré dans la collection events.",
    to: "/calendrier",
    link: "Ouvrir le calendrier",
  },
  {
    q: "Où retrouver mes notes ?",
    a: "Les notes laissées depuis le tableau de bord ou le calendrier apparaissent dans « Notes récemment modifiées » et dans le tableau des notes du Calendrier, ainsi que dans Mon compte.",
    to: "/compte",
    link: "Mon compte",
  },
  {
    q: "Comment écrire à un autre visiteur ?",
    a: "Dans la Messagerie, ouvrez une conversation ou tapez son numéro dans la recherche globale (Ctrl + K) puis choisissez « écrire ». Vous pouvez joindre une attraction à un message.",
    to: "/messagerie",
    link: "Ouvrir la messagerie",
  },
  {
    q: "Que signifie la couleur des pays sur la carte ?",
    a: "Elle suit la note ajustée des visiteurs de chaque pays : la moyenne est complétée par 10 visites fictives à la moyenne générale, pour qu'un pays avec très peu d'avis ne soit pas en tête par hasard.",
    to: "/carte",
    link: "Voir la carte",
  },
  {
    q: "Comment changer mon nom, ma photo ou ma destination préférée ?",
    a: "Dans Paramètres. Les réglages sont gardés dans ce navigateur et s'appliquent immédiatement à toutes les pages.",
    to: "/parametres",
    link: "Ouvrir les paramètres",
  },
];

function Aide() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  const q = query.trim().toLowerCase();
  const items = useMemo(() => faq.map((f, i) => ({ ...f, i })).filter((f) => !q || (f.q + f.a).toLowerCase().includes(q)), [q]);

  return (
    <AppShell className="bg-[#eef1f5]">
      <main className="mx-auto w-full max-w-5xl p-4 lg:p-6">
        <section className="rounded-xl bg-[radial-gradient(120%_120%_at_10%_100%,#2f6fd6_0%,transparent_60%),linear-gradient(90deg,#0b2a5b,#1a4fa3)] px-6 py-8 text-white">
          <h1 className="text-2xl font-semibold">Comment pouvons-nous vous aider ?</h1>
          <p className="mt-1 text-sm text-blue-100">Questions fréquentes, guide des pages et contact.</p>
          <label className="mt-5 flex max-w-xl items-center gap-2 rounded-lg bg-white px-3 text-foreground">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher dans l'aide…"
              aria-label="Chercher dans l'aide"
              className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
        </section>

        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section className="rounded-lg border bg-card shadow-card">
            <h2 className="border-b px-5 py-4 text-[15px] font-semibold text-foreground">Questions fréquentes</h2>
            {items.length === 0 && <p className="px-5 py-4 text-sm text-muted-foreground">Aucune réponse pour « {query} ». Essayez l'assistant IA.</p>}
            <ul>
              {items.map((f) => (
                <li key={f.i} className="border-t first:border-t-0">
                  <button
                    type="button"
                    aria-expanded={open === f.i}
                    onClick={() => setOpen(open === f.i ? null : f.i)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-medium text-foreground hover:bg-accent/50"
                  >
                    {f.q}
                    <ChevronDown className={cn("size-4 shrink-0 transition-transform", open === f.i && "rotate-180")} />
                  </button>
                  {(open === f.i || q) && (
                    <div className="px-5 pb-4 text-sm text-muted-foreground">
                      <p>{f.a}</p>
                      {f.to && (
                        <Link to={f.to} className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
                          {f.link} →
                        </Link>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <div className="grid content-start gap-4">
            <section className="rounded-lg border bg-card p-5 shadow-card">
              <h2 className="text-[15px] font-semibold text-foreground">Besoin d'une réponse ?</h2>
              <p className="mt-1 text-xs text-muted-foreground">L'assistant répond sur les attractions, les saisons et les itinéraires.</p>
              <Link to="/guide" className="mt-3 flex items-center justify-center gap-2 rounded-md bg-primary py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                <Sparkles className="size-4" /> Demander à l'assistant IA
              </Link>
              <Link to="/messagerie" className="mt-2 flex items-center justify-center gap-2 rounded-md border border-primary py-2 text-sm font-medium text-primary hover:bg-primary-soft">
                <MessageCircle className="size-4" /> Écrire dans la messagerie
              </Link>
              <button type="button" onClick={openGlobalSearch} className="mt-2 w-full text-center text-xs text-muted-foreground hover:text-primary">
                Astuce : Ctrl + K pour tout rechercher
              </button>
            </section>

            <section className="rounded-lg border bg-card p-5 shadow-card">
              <h2 className="mb-2 text-[15px] font-semibold text-foreground">Guide des pages</h2>
              <ul className="grid gap-1">
                {allPages.map((p) => (
                  <li key={p.label}>
                    <Link to={p.to} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] text-foreground hover:bg-primary-soft">
                      <p.icon className="size-4 text-primary" />
                      <span className="flex-1">{p.label}</span>
                      <span className="text-[11px] text-muted-foreground">{p.hint}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
