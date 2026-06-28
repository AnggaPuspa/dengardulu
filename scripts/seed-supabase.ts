import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import phrases from '../src/data/scam_phrases.seed.json' with { type: 'json' };
import numbers from '../src/data/scam_numbers.seed.json' with { type: 'json' };

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in env');
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

type PhraseSeed = {
  id: string;
  pattern: string;
  category: string;
  severity: string;
  lang: string;
  source_note?: string;
};

type NumberSeed = {
  phone: string;
  phone_hash_last8?: string;
  reports?: number;
  last_seen?: string;
  tags?: string[];
  source?: string;
};

async function seedPhrases() {
  const rows = (phrases as PhraseSeed[]).map((p) => ({
    id: p.id,
    pattern: p.pattern,
    category: p.category,
    severity: p.severity,
    lang: p.lang,
    source_note: p.source_note ?? null,
  }));
  const { error } = await sb.from('scam_phrases').upsert(rows, { onConflict: 'id' });
  if (error) throw error;
  console.log(`Seeded ${rows.length} scam_phrases`);
}

async function seedNumbers() {
  const rows = (numbers as NumberSeed[]).map((n) => {
    const digits = String(n.phone).replace(/\D/g, '');
    return {
      phone_norm: digits,
      phone: n.phone,
      phone_hash_last8: n.phone_hash_last8 ?? digits.slice(-8),
      reports: n.reports ?? 1,
      last_seen: n.last_seen ?? null,
      tags: n.tags ?? [],
      source: n.source ?? 'seed',
    };
  });
  const { error } = await sb.from('scam_numbers').upsert(rows, { onConflict: 'phone_norm' });
  if (error) throw error;
  console.log(`Seeded ${rows.length} scam_numbers`);
}

async function main() {
  console.log('Seeding Supabase…');
  await seedPhrases();
  await seedNumbers();
  console.log('Seed complete.');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
