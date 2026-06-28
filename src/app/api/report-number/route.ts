import { NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_REPORTS_PER_HOUR = 5;

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '127.0.0.1';
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { phone } = body;

    if (!phone || typeof phone !== 'string') {
      return new Response(JSON.stringify({ error: 'invalid_phone' }), { status: 400 });
    }

    const sb = supabase();
    const ip = getClientIp(req);

    // Rate-limit durable (tabel report_rate_limits, jendela per jam, atomik).
    const { data: allowed, error: rlErr } = await sb.rpc('check_rate_limit', {
      p_ip: ip,
      p_max: MAX_REPORTS_PER_HOUR,
    });
    if (rlErr) {
      console.error('rate-limit rpc error:', rlErr.message); // fail-open agar laporan sah tidak terblokir
    } else if (allowed === false) {
      return new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429 });
    }

    const cleanPhone = phone.replace(/[\s\-()]/g, '');
    const digitOnly = cleanPhone.replace(/\D/g, '');

    if (digitOnly.length < 8) {
      return new Response(JSON.stringify({ error: 'invalid_phone' }), { status: 400 });
    }

    const formattedPhone = cleanPhone.startsWith('+')
      ? cleanPhone
      : cleanPhone.startsWith('62')
      ? '+' + cleanPhone
      : '+62' + cleanPhone.replace(/^0/, '');

    const { error } = await sb.rpc('report_scam_number', {
      p_phone_norm: digitOnly,
      p_phone: formattedPhone,
      p_last8: cleanPhone.slice(-8),
    });
    if (error) throw new Error(error.message);

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('report-number error:', message);
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
}
