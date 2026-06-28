import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Klien Supabase untuk sisi server (service role key — bypass RLS).
 * Hanya dipakai di API routes / server actions, JANGAN diekspos ke client.
 *
 * Tidak throw saat module load: Next.js build mengumpulkan page data tanpa env
 * runtime. Env yang hilang akan muncul sebagai error lebih jelas saat pemanggilan
 * pertama.
 */
let _client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (_client) return _client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Supabase belum dikonfigurasi: set SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY'
    );
  }

  _client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _client;
}
