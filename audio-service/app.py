"""
DengarDulu — Audio AI Service
==============================
Microservice yang memuat model HuggingFace SEKALI saat boot, lalu melayani REST.
App Next.js menembak service ini (bukan repo HF langsung).

Endpoint:
  POST /analyze-audio  (multipart: audio) -> transkrip + p_synthetic
  POST /transcribe     (multipart: audio) -> transkrip saja
  POST /detect-deepfake(multipart: audio) -> probabilitas suara sintetis
  GET  /health         -> {ok: true}

Model:
  - ASR        : openai/whisper-large-v3-turbo  (MIT)
  - Deepfake   : garystafford/wav2vec2-deepfake-voice-detector
Bisa di-override lewat env ASR_MODEL / DEEPFAKE_MODEL.
"""

import os
import tempfile
from contextlib import asynccontextmanager

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

ASR_MODEL = os.getenv("ASR_MODEL", "openai/whisper-large-v3-turbo")
DEEPFAKE_MODEL = os.getenv("DEEPFAKE_MODEL", "garystafford/wav2vec2-deepfake-voice-detector")
ASR_LANGUAGE = os.getenv("ASR_LANGUAGE", "indonesian")  # default bias ke Bahasa Indonesia

# Pipeline di-load lazy lalu di-cache di module-level (sekali per proses).
_asr = None
_deepfake = None


def get_asr():
    global _asr
    if _asr is None:
        from transformers import pipeline
        _asr = pipeline("automatic-speech-recognition", model=ASR_MODEL)
    return _asr


def get_deepfake():
    global _deepfake
    if _deepfake is None:
        from transformers import pipeline
        _deepfake = pipeline("audio-classification", model=DEEPFAKE_MODEL)
    return _deepfake


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Pra-muat model saat startup supaya request pertama tidak kena cold-load.
    # Jika ingin boot cepat (mis. CPU Space gratis), set PRELOAD=0.
    if os.getenv("PRELOAD", "1") == "1":
        get_asr()
        get_deepfake()
    yield


app = FastAPI(title="DengarDulu Audio Service", version="1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


def _save_temp(upload: UploadFile) -> str:
    suffix = os.path.splitext(upload.filename or "audio")[1] or ".audio"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as f:
        f.write(upload.file.read())
        return f.name


def _run_asr(path: str) -> dict:
    out = get_asr()(path, generate_kwargs={"language": ASR_LANGUAGE})
    text = (out.get("text") if isinstance(out, dict) else str(out)).strip()
    # Whisper tidak mengembalikan kode bahasa via pipeline default; pakai 'id'
    # sebagai asumsi utama (audio target Indonesia). LLM hilir tetap robust.
    return {"transcript": text, "language": "id"}


# Vocab label -> kelas "sintetis/spoof" vs "asli". EKSPLISIT (exact match),
# bukan tebak substring. Heuristik lama (`"1"`/`"ai"` in label) bisa salah-match
# & MEMBALIK hasil pada model lain (mis. AASIST3 dgn label LABEL_0/LABEL_1).
# Saat ganti DEEPFAKE_MODEL, cek raw_scores lalu lengkapi set ini bila perlu.
FAKE_LABELS = {"fake", "spoof", "spoofed", "synthetic", "deepfake",
               "generated", "tts", "clone", "cloned", "ai"}
REAL_LABELS = {"real", "bonafide", "bona-fide", "genuine", "human",
               "authentic", "live", "natural"}


def _run_deepfake(path: str) -> dict:
    scores = get_deepfake()(path)  # [{"label": "...", "score": 0.x}, ...]
    p_fake = None
    p_real = None
    for s in scores:
        label = str(s.get("label", "")).strip().lower()
        score = float(s.get("score", 0.0))
        if label in FAKE_LABELS:
            p_fake = score if p_fake is None else max(p_fake, score)
        elif label in REAL_LABELS:
            p_real = score if p_real is None else max(p_real, score)

    # Label tak dikenal (mis. LABEL_0/LABEL_1): JANGAN tebak. Kembalikan null
    # agar sisi Next.js melewati skor sintetis (default aman) ketimbang memberi
    # angka yang mungkin terbalik. raw_scores tetap dikirim untuk diperiksa.
    if p_fake is None and p_real is None:
        return {
            "p_synthetic": None,
            "deepfake_label": "unknown",
            "raw_scores": scores,
            "warning": "label model tak dikenal; lengkapi FAKE_LABELS/REAL_LABELS di app.py",
        }
    # Klasifikasi biner: bila hanya satu sisi terdeteksi, sisi lain = komplemen.
    if p_fake is None:
        p_fake = 1.0 - p_real
    return {
        "p_synthetic": round(p_fake, 4),
        "deepfake_label": "fake" if p_fake >= 0.5 else "real",
        "raw_scores": scores,
    }


@app.get("/health")
def health():
    return {"ok": True, "asr_model": ASR_MODEL, "deepfake_model": DEEPFAKE_MODEL}


@app.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)):
    path = _save_temp(audio)
    try:
        return _run_asr(path)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"asr_failed: {e}")
    finally:
        os.unlink(path)


@app.post("/detect-deepfake")
async def detect_deepfake(audio: UploadFile = File(...)):
    path = _save_temp(audio)
    try:
        return _run_deepfake(path)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"deepfake_failed: {e}")
    finally:
        os.unlink(path)


@app.post("/analyze-audio")
async def analyze_audio(audio: UploadFile = File(...)):
    """Transkrip + deteksi deepfake dalam satu panggilan (hemat 1 round-trip)."""
    path = _save_temp(audio)
    try:
        asr = _run_asr(path)
        df = _run_deepfake(path)
        return {**asr, **df}
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"analyze_failed: {e}")
    finally:
        os.unlink(path)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "7860")))
