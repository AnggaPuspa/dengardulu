import OpenAI from 'openai';
import { z } from 'zod';

/**
 * Lapisan LLM teks DengarDulu.
 *
 * Endpoint OpenAI-compatible — default Qwen via Alibaba Cloud Model Studio
 * (DashScope). Provider bisa diganti (Groq / OpenRouter / SEA-LION / dst) cukup
 * lewat env LLM_BASE_URL + LLM_MODEL_* + LLM_API_KEY, TANPA mengubah kode.
 *
 * Tidak throw saat module load (Next.js build mengimpor file ini tanpa env
 * runtime). Env hilang muncul sebagai error jelas pada pemanggilan pertama.
 */

const BASE_URL =
  process.env.LLM_BASE_URL ||
  'https://dashscope-intl.aliyuncs.com/compatible-mode/v1';
const API_KEY = process.env.LLM_API_KEY || process.env.DASHSCOPE_API_KEY || '';

export const MODEL_DEFAULT = process.env.LLM_MODEL_DEFAULT || 'qwen-plus';
export const MODEL_ESCALATE = process.env.LLM_MODEL_ESCALATE || 'qwen-max';

let _client: OpenAI | null = null;
function client(): OpenAI {
  if (_client) return _client;
  if (!API_KEY) {
    throw new Error('LLM belum dikonfigurasi: set DASHSCOPE_API_KEY (atau LLM_API_KEY)');
  }
  _client = new OpenAI({ apiKey: API_KEY, baseURL: BASE_URL });
  return _client;
}

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

function isTransient(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b(503|429|500|502|504|overloaded|unavailable|rate.?limit|timeout|ECONN|ETIMEDOUT)\b/i.test(
    msg
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ambil blok JSON dari teks model (jaga-jaga ada pagar ```json atau prosa). */
function extractJSON(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end > start) return text.slice(start, end + 1);
  return text.trim();
}

/**
 * Panggil LLM dengan output JSON terstruktur, validasi Zod, retry.
 *
 * Retry mencakup error transien API DAN output JSON/skema yang tidak valid
 * (model kadang mengembalikan JSON cacat) — keduanya sembuh dengan retry.
 * Worst-case ~0.5+1+2+4+8 = 15.5s untuk 5 percobaan.
 */
export async function generateJSON<T>(
  schema: z.ZodType<T>,
  messages: ChatMessage[],
  opts: { model?: string; maxAttempts?: number; temperature?: number } = {}
): Promise<T> {
  const model = opts.model ?? MODEL_DEFAULT;
  const maxAttempts = opts.maxAttempts ?? 5;
  const temperature = opts.temperature ?? 0.4;

  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await client().chat.completions.create({
        model,
        messages,
        temperature,
        response_format: { type: 'json_object' },
      });
      const text = res.choices[0]?.message?.content ?? '';
      if (!text) throw new Error('LLM mengembalikan output kosong');
      return schema.parse(JSON.parse(extractJSON(text)));
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts - 1) {
        // Backoff lebih lama untuk error transien API, singkat untuk JSON cacat.
        const base = isTransient(err) ? 500 * Math.pow(2, attempt) : 250;
        await sleep(base + Math.random() * 300);
        continue;
      }
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error(typeof lastErr === 'string' ? lastErr : 'LLM gagal setelah retry');
}
