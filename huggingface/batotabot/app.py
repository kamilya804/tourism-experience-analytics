"""batotabot: Moroccan travel-guide RAG API (FastAPI on a Hugging Face Space).

Debug-friendly version:
- Secrets come from the Space settings (Settings > Variables and secrets), never from code:
    GEMINI_API_KEY       required
    OPENWEATHER_API_KEY  optional (weather in answers)
    GEMINI_MODEL         optional, default below
    SYMFONY_URL          optional, e.g. https://my-app.up.railway.app (history saving)
    TTS_MAX_CHARS        optional, default 600 (0 disables the audio answer)
- Endpoints are plain `def`: FastAPI runs them in a thread pool, so one slow question no longer
  freezes the whole server (/health keeps answering).
- Every outgoing call has a timeout, and each step of a request is timed in the logs:
      [rag 3f2a] embeddings 0.21s | images 0.08s | gemini 6.40s | tts 2.10s | total 8.9s
- GET /debug shows the configuration (without secret values) and the startup timings;
  GET /debug?test_gemini=1 also sends a one-word prompt to Gemini to check key and model.
- Errors return an HTTP error code with {"error": "...", "step": "..."} instead of HTTP 200.
"""
import logging
import os
import re
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

import chromadb
import google.generativeai as genai
import requests
import speech_recognition as sr
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from gtts import gTTS
from langdetect import detect
from pydub import AudioSegment
from sentence_transformers import SentenceTransformer

from init_images_db import init_images_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("batotabot")

# =====================================================
# CONFIGURATION (from the Space secrets)
# =====================================================
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash").strip()
OPENWEATHER_API_KEY = os.environ.get("OPENWEATHER_API_KEY", "").strip()
SYMFONY_URL = os.environ.get("SYMFONY_URL", "").strip().rstrip("/")
if SYMFONY_URL and not SYMFONY_URL.startswith(("http://", "https://")):
    SYMFONY_URL = "https://" + SYMFONY_URL
TTS_MAX_CHARS = int(os.environ.get("TTS_MAX_CHARS", "600"))

HTTP_TIMEOUT = 10  # seconds, weather and Symfony
GEMINI_TIMEOUT = 60  # seconds
WEATHER_URL = "https://api.openweathermap.org/data/2.5/weather"

AUDIO_DIR = Path("audio_out")
UPLOAD_DIR = Path("uploads")
AUDIO_DIR.mkdir(exist_ok=True)
UPLOAD_DIR.mkdir(exist_ok=True)

app = FastAPI(title="batotabot")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
else:
    log.error("GEMINI_API_KEY is missing: add it in the Space secrets.")
gemini_model = genai.GenerativeModel(GEMINI_MODEL)


class StepError(Exception):
    """A failure in one named step of the pipeline (reported to the client)."""

    def __init__(self, step: str, message: str, status: int = 502):
        super().__init__(message)
        self.step, self.status = step, status


class Timer:
    """Times the steps of one request and logs them on a single line."""

    def __init__(self, name: str):
        self.name, self.start, self.steps = f"{name} {uuid.uuid4().hex[:4]}", time.perf_counter(), []

    @contextmanager
    def step(self, label: str):
        t = time.perf_counter()
        try:
            yield
        except StepError:
            raise
        except Exception as e:  # tag unexpected errors with the step they came from
            log.exception("[%s] %s failed", self.name, label)
            raise StepError(label, f"{type(e).__name__}: {e}") from e
        finally:
            self.steps.append(f"{label} {time.perf_counter() - t:.2f}s")

    def done(self):
        log.info("[%s] %s | total %.1fs", self.name, " | ".join(self.steps), time.perf_counter() - self.start)


# =====================================================
# MODELS AND DATABASES (loaded once at startup, timed)
# =====================================================
STARTUP = {}
_t = time.perf_counter()
embedding_model_img, col_img = init_images_db()
STARTUP["images_db"] = round(time.perf_counter() - _t, 1)

_t = time.perf_counter()
chroma_text = chromadb.PersistentClient(path="./chroma_db (2)")
col_text = chroma_text.get_collection("almghrib_yasalam_rag")
embedding_model = SentenceTransformer("intfloat/multilingual-e5-base")
STARTUP["text_db"] = round(time.perf_counter() - _t, 1)
log.info("Startup timings (s): %s", STARTUP)

recognizer = sr.Recognizer()

# =====================================================
# HELPERS
# =====================================================


def audio_to_text(file_path: Path) -> str:
    wav = UPLOAD_DIR / f"{uuid.uuid4().hex}.wav"
    try:
        AudioSegment.from_file(file_path).export(wav, format="wav")
        with sr.AudioFile(str(wav)) as source:
            data = recognizer.record(source)
        try:
            return recognizer.recognize_google(data, language="fr-FR")
        except sr.UnknownValueError:
            raise StepError("speech", "Je n'ai pas compris l'audio, réessayez en parlant plus distinctement.", 422)
    finally:
        wav.unlink(missing_ok=True)


def clean_markdown(text: str) -> str:
    text = re.sub(r"\*{1,3}", "", text or "")
    text = re.sub(r"_{1,3}", "", text)
    text = re.sub(r"#{1,6}\s*", "", text)
    text = re.sub(r"\[(.*?)\]\(.*?\)", r"\1", text)
    return text.replace("```", "").strip()


def text_to_speech(text: str, lang: str) -> str | None:
    """Reads the start of the answer: gTTS makes one HTTP call per ~100 characters."""
    if TTS_MAX_CHARS <= 0:
        return None
    lang = lang if lang in ("fr", "en", "ar", "es") else "fr"
    excerpt = text[:TTS_MAX_CHARS]
    if len(text) > TTS_MAX_CHARS:  # stop at the end of a sentence
        excerpt = excerpt[: max(excerpt.rfind(". "), excerpt.rfind("\n"), 200) + 1]
    name = f"tts_{uuid.uuid4().hex}.mp3"  # one file per answer: no mix-up between visitors
    gTTS(text=excerpt, lang=lang, timeout=HTTP_TIMEOUT).save(str(AUDIO_DIR / name))
    return name


def get_weather(city: str = "Kénitra") -> str | None:
    if not OPENWEATHER_API_KEY:
        return None
    try:
        r = requests.get(
            WEATHER_URL,
            params={"q": city, "appid": OPENWEATHER_API_KEY, "units": "metric", "lang": "fr"},
            timeout=HTTP_TIMEOUT,
        )
        r.raise_for_status()
        data = r.json()
        return f"{city} : {data['main']['temp']}°C, {data['weather'][0]['description']}"
    except Exception as e:
        log.warning("weather failed: %s", e)
        return None


def rechercher_images(question: str, max_images: int = 4) -> list[str]:
    q_emb = embedding_model_img.encode(question)
    res = col_img.query(query_embeddings=[q_emb.tolist()], n_results=10)
    urls = []
    for meta in res["metadatas"][0]:
        url = meta.get("image_url")
        if url and url not in urls:
            urls.append(url)
        if len(urls) >= max_images:
            break
    return urls


def save_history_to_symfony(user_id, question, answer, images, type_msg="texte"):
    if not SYMFONY_URL:
        return
    try:
        r = requests.post(
            f"{SYMFONY_URL}/conversation",
            json={"user_id": user_id, "question": question, "answer": answer, "images": images, "type": type_msg},
            timeout=HTTP_TIMEOUT,
        )
        if r.status_code >= 400:
            log.warning("history not saved: HTTP %s %s", r.status_code, r.text[:200])
    except Exception as e:
        log.warning("history not saved: %s", e)


def ask_gemini(prompt: str) -> str:
    if not GEMINI_API_KEY:
        raise StepError("gemini", "GEMINI_API_KEY manquante dans les secrets du Space.", 500)
    try:
        resp = gemini_model.generate_content(prompt, request_options={"timeout": GEMINI_TIMEOUT})
        return resp.text.strip()
    except Exception as e:
        msg = str(e)
        if "API key not valid" in msg or "API_KEY_INVALID" in msg:
            raise StepError("gemini", "API key not valid: la clé Gemini est refusée par Google.") from e
        if "not found" in msg.lower() or "is not supported" in msg:
            raise StepError("gemini", f"Modèle Gemini introuvable : {GEMINI_MODEL}.") from e
        if "deadline" in msg.lower() or "timeout" in msg.lower():
            raise StepError("gemini", f"Gemini n'a pas répondu en {GEMINI_TIMEOUT} s.", 504) from e
        raise StepError("gemini", f"{type(e).__name__}: {msg[:300]}") from e


LANG_INSTRUCTION = {
    "fr": "Réponds en français.",
    "en": "Answer in English.",
    "ar": "أجب باللغة العربية.",
    "es": "Responde en español.",
}
WEATHER_WORDS = ("météo", "weather", "pluie", "soleil", "nuage", "température", "temps")


def rag_multimodal(question: str, timer: Timer, with_audio: bool = True):
    with timer.step("lang"):
        try:
            lang = detect(question)
        except Exception:
            lang = "fr"

    with timer.step("embeddings"):
        q_emb = embedding_model.encode([question], normalize_embeddings=True).tolist()
        res = col_text.query(query_embeddings=q_emb, n_results=3)
        docs, metas = res.get("documents", [[]])[0], res.get("metadatas", [[]])[0]
        context = "\n\n---\n\n".join(f"{m.get('title', '')} — {d}" for d, m in zip(docs, metas)) or "Aucun extrait trouvé."

    with timer.step("images"):
        imgs = rechercher_images(question)

    weather = None
    if any(k in question.lower() for k in WEATHER_WORDS):
        with timer.step("weather"):
            weather = get_weather()

    prompt = f"""
Tu es un guide culturel marocain passionné.
Informations RAG :
{context}
{f"Météo actuelle : {weather}" if weather else ""}
Question : {question}
Langue : {LANG_INSTRUCTION.get(lang, "Réponds dans la langue de la question.")}
Instructions :
- Priorise les informations de la base RAG.
- Complète seulement si nécessaire avec connaissances générales.
- Ton chaleureux, narratif et culturel, réponse de 250 mots maximum.
- Structure : Introduction, Points clés, Expériences locales, Conclusion inspirante.
Mentionne subtilement la source.
"""
    with timer.step("gemini"):
        answer = clean_markdown(ask_gemini(prompt))

    audio = None
    if with_audio:
        try:
            with timer.step("tts"):
                audio = text_to_speech(answer, lang)
        except StepError as e:  # the text answer is still useful without audio
            log.warning("tts skipped: %s", e)

    return answer, imgs, audio


def error_response(e: StepError) -> JSONResponse:
    return JSONResponse(status_code=e.status, content={"error": str(e), "step": e.step})


# =====================================================
# ENDPOINTS (plain def: run in the thread pool)
# =====================================================


@app.get("/")
def root():
    return {"status": "ok", "message": "RAG API running"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/debug")
def debug(test_gemini: bool = False):
    info = {
        "gemini_key_configured": bool(GEMINI_API_KEY),
        "gemini_model": GEMINI_MODEL,
        "openweather_configured": bool(OPENWEATHER_API_KEY),
        "symfony_url": SYMFONY_URL or None,
        "tts_max_chars": TTS_MAX_CHARS,
        "startup_seconds": STARTUP,
        "text_chunks": col_text.count(),
    }
    if test_gemini:
        t = time.perf_counter()
        try:
            info["gemini_test"] = {"ok": True, "reply": ask_gemini("Réponds uniquement : OK")[:50]}
        except StepError as e:
            info["gemini_test"] = {"ok": False, "error": str(e)}
        info["gemini_test"]["seconds"] = round(time.perf_counter() - t, 2)
    return info


@app.post("/rag")
def rag_api(user_id: str = Form(...), question: str = Form(...), audio: bool = Form(True)):
    timer = Timer("rag")
    try:
        answer, imgs, audio_name = rag_multimodal(question, timer, with_audio=audio)
    except StepError as e:
        return error_response(e)
    finally:
        timer.done()
    save_history_to_symfony(user_id, question, answer, imgs, "texte")
    return {"answer": answer, "images": imgs, "audio_url": f"/audio/{audio_name}" if audio_name else None}


@app.post("/audio")
def rag_audio(user_id: str = Form(...), audio_file: UploadFile = File(...)):
    timer = Timer("audio")
    suffix = Path(audio_file.filename or "q.webm").suffix[:8] or ".webm"
    path = UPLOAD_DIR / f"{uuid.uuid4().hex}{suffix}"
    try:
        with timer.step("upload"):
            path.write_bytes(audio_file.file.read())
        with timer.step("speech"):
            question = audio_to_text(path)
        answer, imgs, audio_name = rag_multimodal(question, timer)
    except StepError as e:
        return error_response(e)
    finally:
        path.unlink(missing_ok=True)
        timer.done()
    save_history_to_symfony(user_id, question, answer, imgs, "audio")
    return {
        "question_text": question,
        "answer": answer,
        "images": imgs,
        "audio_url": f"/audio/{audio_name}" if audio_name else None,
    }


@app.get("/audio/{name}")
def get_audio(name: str):
    # Only generated answers can be served: no path, no other file of the Space.
    if not re.fullmatch(r"tts_[0-9a-f]{32}\.mp3", name):
        raise HTTPException(status_code=404, detail="Audio introuvable")
    path = AUDIO_DIR / name
    if not path.exists():
        raise HTTPException(status_code=404, detail="Audio introuvable")
    return FileResponse(path, media_type="audio/mpeg")
