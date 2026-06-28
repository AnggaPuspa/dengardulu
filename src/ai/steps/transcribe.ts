import { TranscribeInput, TranscribeOutput } from '@/ai/schemas';

/**
 * Step 1 — Transkrip & karakterisasi suara.
 *
 * Menembak Audio Service (FastAPI @ HuggingFace): Whisper (transkrip) +
 * wav2vec2 (deteksi deepfake). Lihat audio-service/.
 *
 * Output dirakit ke TranscribeOutput agar pipeline hilir (content/challenge/
 * safety) + SSE + UI konsisten.
 */

const AUDIO_SVC_URL = process.env.AUDIO_SVC_URL;
// Timeout per panggilan ke Audio Service. HF Space CPU bisa lambat saat
// transkrip + deteksi; default 90s (di bawah maxDuration route 120s).
const AUDIO_SVC_TIMEOUT_MS = Number(process.env.AUDIO_SVC_TIMEOUT_MS) || 90_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type AudioServiceResult = {
  transcript: string;
  language?: string;
  p_synthetic?: number;
  deepfake_label?: string;
};

const VALID_LANGS = new Set(['id', 'en', 'mixed', 'zh', 'ta', 'other']);

/**
 * POST audio ke Audio Service dengan timeout + 1 retry.
 * - AbortController membatasi durasi → tak menggantung saat Space tak responsif.
 * - 503 (HF Space "menyala" dari scale-to-zero) atau error jaringan → retry 1x.
 * - FormData dibangun ulang tiap percobaan agar body tak terpakai-ulang.
 * Melempar Error berpesan ramah (bahasa pengguna) yang naik ke event SSE 'error'.
 */
async function postAudio(bytes: Buffer, mimeType: string): Promise<Response> {
  const url = `${AUDIO_SVC_URL!.replace(/\/$/, '')}/analyze-audio`;
  const maxAttempts = 2;
  let lastErr: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AUDIO_SVC_TIMEOUT_MS);
    try {
      const form = new FormData();
      form.append('audio', new Blob([new Uint8Array(bytes)], { type: mimeType }), 'voicenote');
      const res = await fetch(url, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      // Space sedang menyala — beri jeda lalu coba sekali lagi.
      if (res.status === 503 && attempt < maxAttempts - 1) {
        await sleep(3000);
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(
          'Layanan audio tidak merespons tepat waktu (mungkin sedang menyala dari mode hemat daya). Coba lagi sebentar.'
        );
      }
      if (attempt < maxAttempts - 1) {
        await sleep(2000);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(
    `Layanan audio tidak dapat dihubungi: ${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`
  );
}

export async function transcribeStep({
  audioBase64,
  mimeType,
}: TranscribeInput): Promise<TranscribeOutput> {
  if (!AUDIO_SVC_URL) {
    throw new Error('Audio Service belum dikonfigurasi: set AUDIO_SVC_URL');
  }

  const bytes = Buffer.from(audioBase64, 'base64');
  const res = await postAudio(bytes, mimeType);

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    const friendly =
      res.status === 503
        ? 'Layanan audio sedang menyala (mode hemat daya) dan belum siap. Coba lagi beberapa saat.'
        : `Layanan audio bermasalah (status ${res.status}).`;
    throw new Error(detail ? `${friendly} ${detail.slice(0, 200)}` : friendly);
  }

  const data = (await res.json()) as AudioServiceResult;
  if (!data.transcript && data.transcript !== '') {
    throw new Error('Audio Service mengembalikan transkrip kosong');
  }

  const p = typeof data.p_synthetic === 'number' ? data.p_synthetic : undefined;
  const language = data.language && VALID_LANGS.has(data.language)
    ? (data.language as TranscribeOutput['language'])
    : 'id';

  const synthetic_cues =
    p !== undefined && p > 0.8
      ? [`Detektor mendeteksi indikasi suara sintetis (p=${p.toFixed(2)})`]
      : [];

  return {
    transcript: data.transcript,
    language,
    synthetic_probability: p,
    voice_observations: {
      // Field prosodi non-kritis: detektor wav2vec2 tidak mengeluarkannya.
      // Skor deterministik hanya memakai synthetic_cues & emotion_authenticity.
      intonation: 'natural',
      pauses: 'natural',
      breathing_present: true,
      pitch_stability: 'stable',
      synthetic_cues,
      emotion_authenticity: 'neutral',
    },
  };
}
