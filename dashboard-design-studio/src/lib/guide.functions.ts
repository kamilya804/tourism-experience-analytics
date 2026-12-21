// Server functions relaying the visitor chat to two FastAPI apps on Hugging Face Spaces:
// the travel-guide RAG API (batotabot) and the trip planner / companion (TripTalk-AI).
// Going through the server keeps the API addresses in one place (GUIDE_API_URL,
// TRIPTALK_API_URL), adds a timeout, and turns the APIs' relative file links into full URLs.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const DEFAULT_GUIDE_URL = "https://jilali21-batotabot.hf.space";
// Gemini, the RAG search and text-to-speech can take a while; a sleeping Space takes longer.
const TIMEOUT_MS = 120_000;

export type GuideReply = {
  question: string;
  answer: string;
  images: string[];
  audioUrl: string | null;
};

const baseUrl = () => (process.env["GUIDE_API_URL"] ?? DEFAULT_GUIDE_URL).replace(/\/$/, "");

async function callGuide(path: string, form: FormData): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, { method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    throw new Error(timedOut ? "Le guide met trop de temps à répondre, réessayez." : "Le guide est injoignable.");
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok && typeof body["error"] !== "string") throw new Error(`Le guide a répondu avec l'erreur HTTP ${res.status}.`);
  // Errors come as {"error": "..."}: with HTTP 200 (old app.py) or an error status (new one).
  if (typeof body["error"] === "string") {
    const raw = body["error"];
    throw new Error(
      /API key not valid|API_KEY_INVALID/i.test(raw)
        ? "Le guide est indisponible : la clé Gemini configurée dans le Space n'est pas valide."
        : `Le guide a renvoyé une erreur : ${raw.slice(0, 200)}`,
    );
  }
  return body;
}

function toReply(body: Record<string, unknown>, question: string): GuideReply {
  const audio = typeof body["audio_url"] === "string" ? body["audio_url"] : null;
  return {
    question: typeof body["question_text"] === "string" ? body["question_text"] : question,
    answer: typeof body["answer"] === "string" ? body["answer"] : "",
    images: Array.isArray(body["images"]) ? body["images"].filter((u): u is string => typeof u === "string") : [],
    // The API reuses one mp3 name per process: a query string keeps the browser from replaying an old answer.
    audioUrl: audio ? `${baseUrl()}${audio.startsWith("/") ? "" : "/"}${audio}?t=${Date.now()}` : null,
  };
}

export const askGuide = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ visitorId: z.number().int().positive(), question: z.string().trim().min(1).max(1000) }).parse(input),
  )
  .handler(async ({ data }) => {
    const form = new FormData();
    form.set("user_id", String(data.visitorId));
    form.set("question", data.question);
    return toReply(await callGuide("/rag", form), data.question);
  });

export const askGuideByVoice = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        visitorId: z.number().int().positive(),
        audioBase64: z.string().min(1).max(8_000_000), // about 6 MB of audio
        mimeType: z.string().max(100),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ext = data.mimeType.includes("ogg") ? "ogg" : data.mimeType.includes("mp4") ? "m4a" : "webm";
    const form = new FormData();
    form.set("user_id", String(data.visitorId));
    form.set("audio_file", new Blob([Buffer.from(data.audioBase64, "base64")], { type: data.mimeType }), `question.${ext}`);
    return toReply(await callGuide("/audio", form), "");
  });

// ---------------------------------------------------------------------------------------
// TripTalk-AI: itinerary generation (/generate-plan) and live companion chat (/companion/chat)

// API locale (chatbot/batotabot-indonesie/5_api_planificateur, lancée par lancer.ps1), comme la page Guide.
// Le Space Hugging Face (https://jilali21-triptalk-ai.hf.space) répond, mais sa clé Gemini est désactivée.
// Pour l'utiliser quand même : définir TRIPTALK_API_URL.
const DEFAULT_TRIPTALK_URL = "http://127.0.0.1:8000";
const tripBase = () => (process.env["TRIPTALK_API_URL"] ?? DEFAULT_TRIPTALK_URL).replace(/\/$/, "");
const tripFile = (path: unknown) =>
  typeof path === "string" && path ? `${tripBase()}/${path.replace(/^\//, "")}` : null;

async function callTripTalk(path: string, payload: unknown): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${tripBase()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    throw new Error(
      timedOut
        ? "Le planificateur met trop de temps à répondre (le Space est peut-être en train de démarrer), réessayez."
        : "Le planificateur est injoignable.",
    );
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const detail = typeof body["detail"] === "string" ? body["detail"] : `erreur HTTP ${res.status}`;
    throw new Error(
      /API key not valid|API_KEY_INVALID/i.test(detail)
        ? "Le planificateur est indisponible : la clé Gemini configurée dans le Space n'est pas valide."
        : /not found|is not supported/i.test(detail)
          ? "Le planificateur est indisponible : le modèle Gemini configuré dans le Space n'existe pas."
          : `Le planificateur a renvoyé une erreur : ${detail.slice(0, 200)}`,
    );
  }
  return body;
}

export type TripPlan = { text: string; audioUrl: string | null; pdfUrl: string | null };

export const planTrip = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        visitorId: z.number().int().positive(),
        destination: z.string().trim().min(2).max(80),
        days: z.number().int().min(1).max(21),
        budget: z.enum(["Économique", "Moyen", "Confort", "Luxe"]),
        travelType: z.string().trim().max(40),
        ecoAccommodation: z.boolean(),
        ecoTransport: z.boolean(),
        preferences: z.string().trim().max(500),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<TripPlan> => {
    const body = await callTripTalk("/generate-plan", {
      user_id: String(data.visitorId),
      destination: data.destination,
      days: data.days,
      budget: data.budget,
      travel_type: data.travelType,
      eco_accommodation: data.ecoAccommodation,
      eco_transport: data.ecoTransport,
      preferences: data.preferences,
    });
    return {
      text: typeof body["plan_text"] === "string" ? body["plan_text"] : "",
      audioUrl: tripFile(body["audio_url"]),
      pdfUrl: tripFile(body["pdf_url"]),
    };
  });

export const companionChat = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        message: z.string().trim().min(1).max(1000),
        plan: z.string().max(20000),
        history: z.array(z.object({ role: z.enum(["user", "model"]), content: z.string().max(8000) })).max(40),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
        localTime: z.string().regex(/^\d{2}:\d{2}$/),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const body = await callTripTalk("/companion/chat", {
      user_input: data.message,
      trip_context: data.plan,
      history: data.history,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      local_time: data.localTime,
    });
    return { reply: typeof body["reply"] === "string" ? body["reply"] : "" };
  });
