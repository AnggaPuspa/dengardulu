-- DengarDulu — skema awal Supabase
-- Jalankan di Supabase SQL Editor atau via `supabase db push`.

create extension if not exists vector;

-- ── Frasa penipuan (RAG corpus) ──────────────────────────────────────────────
create table if not exists public.scam_phrases (
  id          text primary key,
  pattern     text not null,
  category    text not null,
  severity    text not null check (severity in ('low','medium','high')),
  lang        text not null,                 -- 'id' | 'en' | 'mixed'
  source_note text,
  embedding   vector(1024),                  -- opsional (Fase 5 — RAG pgvector)
  created_at  timestamptz default now()
);

-- ── Nomor penipuan + laporan komunitas ───────────────────────────────────────
create table if not exists public.scam_numbers (
  phone_norm       text primary key,         -- digit saja, mis. 62812xxxxxxx
  phone            text not null,            -- tampilan, +62...
  phone_hash_last8 text not null,
  reports          int  not null default 1,
  last_seen        date not null default current_date,
  tags             text[] default '{}',
  source           text default 'community',
  updated_at       timestamptz default now()
);
create index if not exists scam_numbers_last8_idx
  on public.scam_numbers (phone_hash_last8);

-- ── Rate-limit durable (ganti in-memory) ─────────────────────────────────────
create table if not exists public.report_rate_limits (
  ip           text not null,
  window_start timestamptz not null,
  count        int not null default 1,
  primary key (ip, window_start)
);

-- ── RLS: publik boleh baca; tulis hanya via server (service role key) ─────────
alter table public.scam_phrases  enable row level security;
alter table public.scam_numbers  enable row level security;

drop policy if exists "read phrases" on public.scam_phrases;
drop policy if exists "read numbers" on public.scam_numbers;
create policy "read phrases" on public.scam_phrases for select using (true);
create policy "read numbers" on public.scam_numbers for select using (true);

-- ── RPC: laporkan nomor (upsert + increment) ─────────────────────────────────
-- Dipanggil server dengan service role; atomik di sisi DB.
create or replace function public.report_scam_number(
  p_phone_norm text,
  p_phone text,
  p_last8 text
) returns void
language sql
as $$
  insert into public.scam_numbers (phone_norm, phone, phone_hash_last8, tags, source)
  values (p_phone_norm, p_phone, p_last8, '{community_report}', 'community')
  on conflict (phone_norm)
  do update set reports   = public.scam_numbers.reports + 1,
                last_seen = current_date,
                updated_at = now();
$$;

-- ── RPC: rate-limit per IP (jendela per jam, atomik) ─────────────────────────
-- Mengembalikan true bila masih dalam batas (count <= p_max).
create or replace function public.check_rate_limit(p_ip text, p_max int)
returns boolean
language plpgsql
as $$
declare
  w timestamptz := date_trunc('hour', now());
  c int;
begin
  insert into public.report_rate_limits (ip, window_start, count)
  values (p_ip, w, 1)
  on conflict (ip, window_start)
  do update set count = public.report_rate_limits.count + 1
  returning count into c;
  return c <= p_max;
end;
$$;

-- ── Storage: jalankan sekali untuk bucket audio share-target ──────────────────
-- (atau buat manual di dashboard: bucket privat bernama "shared-audio")
insert into storage.buckets (id, name, public)
values ('shared-audio', 'shared-audio', false)
on conflict (id) do nothing;
