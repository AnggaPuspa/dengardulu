---
title: DengarDulu Audio Service
emoji: 🎙️
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
short_description: Whisper transcribe + wav2vec2 deepfake detection REST API
---

<!--
  Frontmatter di atas WAJIB jadi baris paling atas file untuk HuggingFace Space
  (Docker SDK). `app_port` harus cocok dengan port Dockerfile/uvicorn (7860).
  Saat Space dibuat lewat UI, HF mengisi ini otomatis — kalau push README
  sendiri, blok ini harus ada agar Space dikonfigurasi sebagai Docker Space.
-->

# DengarDulu — Audio AI Service

Microservice FastAPI yang menangani lapisan **audio** DengarDulu: transkrip (Whisper)
+ deteksi suara sintetis/deepfake (wav2vec2).

## Endpoint

| Method | Path | Input | Output |
|---|---|---|---|
| POST | `/analyze-audio` | `multipart: audio` | `{ transcript, language, p_synthetic, deepfake_label, raw_scores }` |
| POST | `/transcribe` | `multipart: audio` | `{ transcript, language }` |
| POST | `/detect-deepfake` | `multipart: audio` | `{ p_synthetic, deepfake_label, raw_scores }` |
| GET | `/health` | — | `{ ok: true, ... }` |

## Model (override lewat env)

| Env | Default |
|---|---|
| `ASR_MODEL` | `openai/whisper-large-v3-turbo` |
| `DEEPFAKE_MODEL` | `garystafford/wav2vec2-deepfake-voice-detector` |
| `ASR_LANGUAGE` | `indonesian` |
| `PRELOAD` | `1` (pra-muat model saat boot; set `0` untuk boot cepat) |

## Jalankan lokal

```bash
cd audio-service
pip install -r requirements.txt
# butuh ffmpeg terpasang di sistem
uvicorn app:app --reload --port 7860

# uji
curl -F "audio=@sample.ogg" http://localhost:7860/analyze-audio
```

## Deploy ke HuggingFace Space (Docker)

1. Buat Space baru → SDK **Docker**.
2. Push folder ini (`app.py`, `Dockerfile`, `requirements.txt`) ke repo Space.
3. Space akan build & expose di `https://<user>-<space>.hf.space`.
4. Set `AUDIO_SVC_URL` di app Next.js ke URL tersebut.

> POC bisa pakai CPU basic (gratis). wav2vec2 lancar di CPU; whisper-turbo cukup
> untuk voice note 5–60 dtk. Untuk produksi cepat: Space GPU / HF Inference
> Endpoint / Modal (scale-to-zero).

## Catatan validasi (Fase 0 — gate keputusan)

Akurasi detektor deepfake pada audio WhatsApp (Opus 8kHz, terkompresi, bising)
bisa turun dari benchmark ASVspoof. **Uji ≥30 sampel nyata** (asli + hasil
voice-cloning) sebelum dipercaya. Bandingkan `garystafford` vs `lab260/AASIST3`
(ganti `DEEPFAKE_MODEL`). Output tetap "skor kecurigaan", bukan vonis.
