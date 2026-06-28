import { supabase } from '@/lib/supabase';
import { PhoneLookupResult, ExternalSource } from '@/ai/schemas';

function normalizePhone(phone: string): { full: string; last8: string } {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  const last8 = cleaned.slice(-8);
  return { full: cleaned, last8 };
}

function buildExternalSources(): ExternalSource[] {
  return [
    {
      name: 'cekrekening.id (Kemkominfo)',
      url: 'https://cekrekening.id/',
      description_id:
        'Cek nomor rekening atau telepon yang dilaporkan terlibat penipuan di portal resmi Kementerian Kominfo.',
      description_en:
        'Check phone numbers or bank accounts reported for fraud on the official Kominfo (Indonesia) portal.',
    },
    {
      name: 'Kredibel.com',
      url: 'https://www.kredibel.com/',
      description_id:
        'Cek reputasi nomor telepon dan rekening berdasarkan laporan komunitas korban penipuan.',
      description_en:
        'Check the reputation of phone numbers and accounts based on community reports from scam victims.',
    },
    {
      name: 'Aduan Nomor (BRTI/Kominfo)',
      url: 'https://aduannomor.id/',
      description_id:
        'Laporkan nomor telepon penipuan/SMS spam ke Kementerian Kominfo untuk ditindaklanjuti.',
      description_en:
        'Report scam phone numbers / spam SMS to the Indonesian Ministry of Communications (Kominfo).',
    },
  ];
}

/**
 * Lookup reputasi nomor:
 * 1. Basis data lokal (Supabase: seed + laporan komunitas) — exact match
 *    `phone_norm`, lalu fallback `phone_hash_last8`.
 * 2. Tautan sumber otoritatif Indonesia selalu ditampilkan.
 */
export async function lookupPhoneReputation(phone: string): Promise<PhoneLookupResult> {
  const external = buildExternalSources();
  const queried = phone?.trim() || undefined;

  if (!queried) {
    return { found: false, report_count: 0, tags: [], external_sources: external, source: 'none' };
  }

  const { full, last8 } = normalizePhone(queried);
  const digits = full.replace(/\D/g, '');
  const sb = supabase();

  type ScamRow = { reports: number; last_seen: string; tags: string[] };
  let row: ScamRow | null = null;

  const byNorm = await sb
    .from('scam_numbers')
    .select('reports, last_seen, tags')
    .eq('phone_norm', digits)
    .limit(1);
  if (byNorm.data && byNorm.data.length) {
    row = byNorm.data[0] as unknown as ScamRow;
  } else {
    const byLast8 = await sb
      .from('scam_numbers')
      .select('reports, last_seen, tags')
      .eq('phone_hash_last8', last8)
      .limit(1);
    if (byLast8.data && byLast8.data.length) row = byLast8.data[0] as unknown as ScamRow;
  }

  if (!row) {
    return {
      found: false,
      report_count: 0,
      tags: [],
      queried_phone: queried,
      external_sources: external,
      source: 'none',
    };
  }

  return {
    found: true,
    report_count: (row.reports as number) ?? 0,
    last_seen: (row.last_seen as string) ?? undefined,
    tags: (row.tags as string[]) ?? [],
    queried_phone: queried,
    external_sources: external,
    source: 'supabase',
  };
}
