import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Bot, Loader2, MessageSquareText, Mic, Send, Square, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { askGuide, askGuideByVoice, type GuideReply } from "@/lib/guide.functions";
import { cn } from "@/lib/utils";
import { TripPlanner } from "./trip-planner";

type Turn =
  | { id: number; role: "visitor"; text: string; voice?: boolean }
  | { id: number; role: "guide"; reply: GuideReply }
  | { id: number; role: "error"; text: string };
type NewTurn = Turn extends infer T ? (T extends Turn ? Omit<T, "id"> : never) : never;

const suggestions = [
  "Que visiter à Bali en famille ?",
  "Quels temples voir autour de Yogyakarta ?",
  "Quel temps fait-il aujourd'hui ?",
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function GuideAnswer({ reply }: { reply: GuideReply }) {
  return (
    <div className="grid gap-2">
      <p className="whitespace-pre-line text-[12px] leading-relaxed text-foreground">{reply.answer}</p>
      {reply.images.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {reply.images.map((src) => (
            <a key={src} href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-sm border">
              <img src={src} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
            </a>
          ))}
        </div>
      )}
      {reply.audioUrl && <audio controls preload="none" src={reply.audioUrl} className="h-8 w-full" />}
    </div>
  );
}

export function VisitorChat({ defaultVisitorId, destinations }: { defaultVisitorId: number; destinations: string[] }) {
  const [open, setOpen] = useState(false);
  const [visitorId, setVisitorId] = useState(String(defaultVisitorId));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, busy]);

  const push = (turn: NewTurn) => setTurns((t) => [...t, { ...turn, id: nextId.current++ } as Turn]);

  const id = Number(visitorId);
  const validId = Number.isInteger(id) && id > 0;

  async function run(request: () => Promise<GuideReply>) {
    setBusy(true);
    try {
      push({ role: "guide", reply: await request() });
    } catch (err) {
      push({ role: "error", text: err instanceof Error ? err.message : "Le guide n'a pas pu répondre." });
    } finally {
      setBusy(false);
    }
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy || !validId) return;
    setText("");
    push({ role: "visitor", text: q });
    await run(() => askGuide({ data: { visitorId: id, question: q } }));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(text);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void ask(text);
    }
  }

  async function toggleRecording() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (!validId || busy) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      push({ role: "error", text: "Micro inaccessible : autorisez-le dans le navigateur." });
      return;
    }
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (blob.size === 0) return;
      push({ role: "visitor", text: "Question vocale", voice: true });
      const audioBase64 = await blobToBase64(blob);
      await run(async () => {
        const reply = await askGuideByVoice({ data: { visitorId: id, audioBase64, mimeType: blob.type } });
        if (reply.question) {
          // Show what the API understood in place of the placeholder bubble.
          setTurns((t) =>
            t.map((turn) =>
              turn.role === "visitor" && turn.voice && turn.text === "Question vocale"
                ? { ...turn, text: `🎤 ${reply.question}` }
                : turn,
            ),
          );
        }
        return reply;
      });
    };
    recorder.current = rec;
    rec.start();
    setRecording(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ouvrir le guide de voyage"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg hover:bg-primary/90"
      >
        <MessageSquareText className="size-4" />
        Guide de voyage
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md [&>button]:hidden">
          <SheetHeader className="flex-row items-center gap-3 space-y-0 border-b p-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
              <Bot className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-base">Assistant de voyage</SheetTitle>
              <SheetDescription className="text-[11px]">
                Deux assistants IA pour préparer et vivre votre voyage
              </SheetDescription>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </SheetHeader>

          <label className="flex items-center gap-2 border-b bg-surface px-4 py-2 text-[11px] text-muted-foreground">
            Je suis le visiteur n°
            <input
              value={visitorId}
              onChange={(e) => setVisitorId(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              aria-label="Identifiant du visiteur"
              className={cn("h-7 w-24 rounded-md border bg-card px-2 text-xs text-foreground", !validId && "border-destructive")}
            />
          </label>

          <Tabs defaultValue="guide" className="flex min-h-0 flex-1 flex-col gap-0">
            <TabsList className="mx-4 mt-3 grid grid-cols-2">
              <TabsTrigger value="guide" className="text-xs">Guide TourEx</TabsTrigger>
              <TabsTrigger value="plan" className="text-xs">Planificateur TourEx</TabsTrigger>
            </TabsList>
            <TabsContent value="guide" className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden" forceMount>
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {turns.length === 0 && (
                  <div className="grid gap-2">
                    <p className="text-xs text-muted-foreground">
                      Posez une question sur une destination, une visite ou la météo, par écrit ou à la voix.
                    </p>
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void ask(s)}
                        disabled={busy || !validId}
                        className="rounded-md border bg-card px-3 py-2 text-left text-xs text-foreground hover:bg-accent disabled:opacity-60"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
                {turns.map((turn) =>
                  turn.role === "visitor" ? (
                    <div key={turn.id} className="ml-10 rounded-md rounded-br-none bg-primary px-3 py-2 text-xs text-primary-foreground">
                      {turn.text}
                    </div>
                  ) : turn.role === "guide" ? (
                    <div key={turn.id} className="mr-6 rounded-md rounded-bl-none border bg-card px-3 py-2">
                      <GuideAnswer reply={turn.reply} />
                    </div>
                  ) : (
                    <div
                      key={turn.id}
                      role="alert"
                      className="mr-6 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                      {turn.text}
                    </div>
                  ),
                )}
                {busy && (
                  <div className="mr-6 flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" /> Le guide prépare sa réponse…
                  </div>
                )}
                <div ref={endRef} />
              </div>

              <form onSubmit={onSubmit} className="flex items-end gap-2 border-t p-3">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={onKeyDown}
                  rows={2}
                  maxLength={1000}
                  placeholder={recording ? "Enregistrement en cours…" : "Votre question…"}
                  aria-label="Question pour le guide"
                  disabled={recording}
                  className="min-w-0 flex-1 resize-none rounded-md border bg-card px-2.5 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void toggleRecording()}
                  disabled={(busy && !recording) || !validId}
                  aria-label={recording ? "Arrêter l'enregistrement" : "Poser une question à la voix"}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-md border disabled:opacity-60",
                    recording ? "border-destructive bg-destructive text-white" : "bg-card text-foreground hover:bg-accent",
                  )}
                >
                  {recording ? <Square className="size-3.5" /> : <Mic className="size-4" />}
                </button>
                <button
                  type="submit"
                  disabled={busy || recording || !text.trim() || !validId}
                  aria-label="Envoyer"
                  className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </TabsContent>
            <TabsContent value="plan" className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden" forceMount>
              <TripPlanner visitorId={validId ? id : null} destinations={destinations} />
            </TabsContent>
          </Tabs>
        </SheetContent>
      </Sheet>
    </>
  );
}
