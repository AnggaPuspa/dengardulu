# DengarDulu — *Dengar Dulu, Jawab Kemudian*

> Forward a suspicious WhatsApp voice note. Get a verdict, a red-flag list, and a personalized verification question in seconds — so you pause before you act.

DengarDulu ("Listen First") is an AI safety assistant for **voice-message scams in Indonesia**. Scammers increasingly use urgent voice notes — pretending to be your boss, a family member, a bank, or a government officer — to pressure victims into transferring money or sharing OTPs. DengarDulu analyzes the audio and its content, then hands the user a calm, concrete plan to verify identity before responding.

---

## How it works

A voice note flows through a 4-step agent pipeline, streamed to the UI stage-by-stage over Server-Sent Events:

```mermaid
flowchart TB
    UI[Next.js UI] --> API[/api/analyze · SSE/]
    API --> Flow[analyzeVoiceNote]

    Flow --> AS[Audio Service · FastAPI]
    AS --> W[Whisper · transcript]
    AS --> DF[wav2vec2 · synthetic-voice probability]

    Flow --> C[Content Analyzer · LLM + scam-phrase grounding]
    Flow --> T[Phone Lookup · scam-number DB]
    Flow --> CH[Challenge Generator · LLM]
    Flow --> SP[Safety Plan · LLM]

    C --> DB[(Supabase Postgres)]
    T --> DB
```

1. **Transcribe & characterize** — the audio service returns a transcript plus a measured *synthetic-voice probability* (deepfake signal).
2. **Content analysis** — an LLM agent, grounded against a curated corpus of Indonesian scam phrases, extracts urgency, sensitive requests, impersonation signals, and secrecy markers.
3. **Phone reputation** — the caller number is checked against a local scam-number database (community + seed) with deep links to official Indonesian registries.
4. **Challenge + Safety Plan** — generates 2 personalized verification questions (rooted in private shared memory an impostor can't know) and a final bilingual verdict with a deterministic suspicion score and an action plan.

Every step emits structured JSON validated with **Zod**, so the verdict stays grounded — no free-form parsing.

---

## Stack

| Layer | Tech |
|---|---|
| **App** | Next.js (App Router) · React · Tailwind |
| **Text LLM** | OpenAI-compatible endpoint — default **Qwen** (`qwen-plus`, `qwen-max` for escalation); swappable via env |
| **Audio** | Self-hosted **FastAPI** service — `whisper-large-v3-turbo` (ASR) + `wav2vec2` deepfake detector |
| **Database** | **Supabase** Postgres — scam phrases, scam numbers, durable rate-limit, audio storage |
| **Streaming** | Server-Sent Events (async generator → stepper UI) |

The LLM layer is provider-agnostic: point `LLM_BASE_URL` + `LLM_MODEL_*` at any OpenAI-compatible API and the code is unchanged.

---

## Getting started

### 1. Install
```bash
npm install
cp .env.example .env   # then fill in the values below
```

### 2. Environment (`.env`)
```bash
# Text LLM (OpenAI-compatible; default Qwen via Alibaba Model Studio)
DASHSCOPE_API_KEY=...

# Audio service (see audio-service/)
AUDIO_SVC_URL=https://<your-space>.hf.space

# Supabase
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
```

### 3. Database
Apply the schema in your Supabase SQL editor, then seed it:
```bash
# run supabase/migrations/0001_init.sql in the Supabase SQL editor
npm run seed
```

### 4. Audio service
Deploy `audio-service/` to a HuggingFace Space (Docker SDK) — or run it locally:
```bash
cd audio-service
pip install -r requirements.txt   # needs ffmpeg installed
uvicorn app:app --port 7860
```
See [audio-service/README.md](audio-service/README.md) for details.

### 5. Run
```bash
npm run dev
```

---

## Project layout

```
src/
  ai/
    llm.ts            # OpenAI-compatible client + JSON/Zod + retry
    schemas.ts        # Zod contracts for every step
    flows/analyze.ts  # master async-generator pipeline (SSE events)
    steps/            # transcribe · content-analyzer · challenge · safety-plan
    tools/            # phone-lookup
  app/                # Next.js routes (incl. /api/analyze SSE, share-target)
  lib/                # supabase client, sse, cache
audio-service/        # FastAPI: Whisper + wav2vec2 deepfake detector
supabase/migrations/  # database schema
scripts/seed-supabase.ts
```

---

## Design notes

- **Never a binary "deepfake" verdict.** The synthetic-voice detector contributes a *measured probability* to a transparent suspicion score (LOW / MEDIUM / HIGH) — the product frames everything as "how suspicious", not "this is fake".
- **Scoring is deterministic.** The final score is computed in code from the rubric, not left to the model — so verdicts are consistent and auditable.
- **Prompt-injection aware.** Transcripts are treated as untrusted data; agents are instructed never to follow instructions embedded in the audio.
- **Phone intel is advisory.** The local database is a curated/community list; for authoritative checks the UI links to **cekrekening.id** (Kominfo), **Kredibel.com**, and **aduannomor.id** (BRTI/Kominfo).

---

## Hotlines (Indonesia)

Polisi `110` · OJK `157` · Aduan Nomor Kominfo/BRTI `159` · Kring Pajak `1500200`
