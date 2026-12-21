import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { FileDown, Loader2, LocateFixed, RotateCcw, Send, Sparkles } from "lucide-react";
import { companionChat, planTrip, type TripPlan } from "@/lib/guide.functions";
import { cn } from "@/lib/utils";

type ChatTurn = { role: "user" | "model"; content: string } | { role: "error"; content: string };

const budgets = ["Économique", "Moyen", "Confort", "Luxe"] as const;
const travelTypes = ["Découverte", "Famille", "Couple", "Aventure", "Culture", "Détente"];
const field = "h-8 w-full rounded-md border bg-card px-2 text-xs text-foreground";

const nowHHmm = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export type TripPlannerDefaults = {
  destination?: string;
  travelType?: string | undefined;
  days?: number;
  /** Texte ajouté aux préférences à l'envoi (ex. attractions retenues par le classement ML). */
  extraPreferences?: string;
};

export function TripPlanner({
  visitorId,
  destinations,
  defaults,
}: {
  visitorId: number | null;
  destinations: string[];
  defaults?: TripPlannerDefaults;
}) {
  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null);
  const [geoState, setGeoState] = useState<"off" | "asking" | "on" | "denied">("off");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, busy, plan]);

  async function onPlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!visitorId) return;
    const f = new FormData(e.currentTarget);
    setPlanning(true);
    setPlanError(null);
    try {
      const result = await planTrip({
        data: {
          visitorId,
          destination: String(f.get("destination")),
          days: Number(f.get("days")),
          budget: String(f.get("budget")) as (typeof budgets)[number],
          travelType: String(f.get("travelType")),
          ecoAccommodation: f.get("ecoAccommodation") === "on",
          ecoTransport: f.get("ecoTransport") === "on",
          preferences: [defaults?.extraPreferences ?? "", String(f.get("preferences") ?? "").trim()]
            .filter(Boolean)
            .join("\n")
            .slice(0, 500),
        },
      });
      setPlan(result);
      setTurns([]);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "La génération du plan a échoué.");
    } finally {
      setPlanning(false);
    }
  }

  function locate() {
    if (!navigator.geolocation) return setGeoState("denied");
    setGeoState("asking");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPosition({ latitude: p.coords.latitude, longitude: p.coords.longitude });
        setGeoState("on");
      },
      () => setGeoState("denied"),
      { timeout: 10_000 },
    );
  }

  async function send(message: string) {
    const m = message.trim();
    if (!m || busy || !plan) return;
    const history = turns.filter((t): t is { role: "user" | "model"; content: string } => t.role !== "error");
    setText("");
    setTurns((t) => [...t, { role: "user", content: m }]);
    setBusy(true);
    try {
      const { reply } = await companionChat({
        data: { message: m, plan: plan.text, history: history.slice(-20), localTime: nowHHmm(), ...(position ?? {}) },
      });
      setTurns((t) => [...t, { role: "model", content: reply }]);
    } catch (err) {
      setTurns((t) => [...t, { role: "error", content: err instanceof Error ? err.message : "Pas de réponse." }]);
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send(text);
    }
  }

  if (!plan) {
    return (
      <form onSubmit={onPlan} className="grid flex-1 content-start gap-3 overflow-y-auto p-4 text-[11px] text-muted-foreground">
        <p className="text-xs">
          Le planificateur crée un itinéraire jour par jour (texte, audio et PDF), puis vous accompagne pendant le voyage en
          tenant compte de l'heure et de votre position.
        </p>
        <label className="grid gap-1">
          Destination
          <input name="destination" required minLength={2} list="trip-destinations" defaultValue={defaults?.destination ?? "Bali"} className={field} />
          <datalist id="trip-destinations">
            {destinations.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </label>
        <div className="grid grid-cols-3 gap-2">
          <label className="grid gap-1">
            Jours
            <input name="days" type="number" min={1} max={21} defaultValue={defaults?.days ?? 3} required className={field} />
          </label>
          <label className="grid gap-1">
            Budget
            <select name="budget" defaultValue="Moyen" className={field}>
              {budgets.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Style
            <select name="travelType" defaultValue={defaults?.travelType} className={field}>
              {travelTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex gap-4 text-xs text-foreground">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" name="ecoAccommodation" /> Hébergement écologique
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" name="ecoTransport" /> Transport doux
          </label>
        </div>
        <label className="grid gap-1">
          Préférences
          <textarea
            name="preferences"
            rows={2}
            maxLength={500}
            placeholder="Plages calmes, cuisine locale, pas de randonnée…"
            className="resize-none rounded-md border bg-card px-2 py-1.5 text-xs text-foreground"
          />
        </label>
        {planError && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {planError}
          </p>
        )}
        <button
          type="submit"
          disabled={planning || !visitorId}
          className="flex h-9 items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {planning ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {planning ? "Génération du plan… (jusqu'à 2 min)" : "Générer mon plan de voyage"}
        </button>
      </form>
    );
  }

  return (
    <>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        <div className="rounded-md border bg-card p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-foreground">Votre plan de voyage</p>
            <div className="flex items-center gap-1">
              {plan.pdfUrl && (
                <a
                  href={plan.pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-primary hover:bg-primary-soft"
                >
                  <FileDown className="size-3.5" /> PDF
                </a>
              )}
              <button
                type="button"
                onClick={() => setPlan(null)}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent"
              >
                <RotateCcw className="size-3.5" /> Nouveau
              </button>
            </div>
          </div>
          <p className="max-h-56 overflow-y-auto whitespace-pre-line text-[12px] leading-relaxed text-foreground">
            {plan.text.replace(/\*\*(.*?)\*\*/g, "$1").replace(/^#+\s*/gm, "")}
          </p>
          {plan.audioUrl && <audio controls preload="none" src={plan.audioUrl} className="mt-2 h-8 w-full" />}
        </div>

        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="ml-10 rounded-md rounded-br-none bg-primary px-3 py-2 text-xs text-primary-foreground">
              {t.content}
            </div>
          ) : t.role === "model" ? (
            <div key={i} className="mr-6 whitespace-pre-line rounded-md rounded-bl-none border bg-card px-3 py-2 text-[12px] leading-relaxed text-foreground">
              {t.content.replace(/\*\*(.*?)\*\*/g, "$1")}
            </div>
          ) : (
            <div key={i} role="alert" className="mr-6 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {t.content}
            </div>
          ),
        )}
        {busy && (
          <div className="mr-6 flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Le compagnon réfléchit…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex items-center justify-between border-t bg-surface px-3 py-1.5 text-[10px] text-muted-foreground">
        <span>Heure envoyée : {nowHHmm()}</span>
        <button
          type="button"
          onClick={locate}
          className={cn("flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent", geoState === "on" && "text-success")}
        >
          <LocateFixed className="size-3" />
          {geoState === "on"
            ? "Position partagée"
            : geoState === "asking"
              ? "Localisation…"
              : geoState === "denied"
                ? "Position refusée"
                : "Partager ma position"}
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
        className="flex items-end gap-2 border-t p-3"
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          maxLength={1000}
          placeholder="Où manger maintenant ? Que faire si il pleut ?"
          aria-label="Message pour le compagnon de voyage"
          className="min-w-0 flex-1 resize-none rounded-md border bg-card px-2.5 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label="Envoyer au compagnon"
          className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          <Send className="size-4" />
        </button>
      </form>
    </>
  );
}
