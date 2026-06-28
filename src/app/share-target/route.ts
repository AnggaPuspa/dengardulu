import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';

const BUCKET = 'shared-audio';

function publicUrl(req: NextRequest, path: string): URL {
  const proto = req.headers.get('x-forwarded-proto') || 'https';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
  return new URL(path, `${proto}://${host}`);
}

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get('audio') as File | null;

  if (!file) {
    return NextResponse.redirect(publicUrl(req, '/analyze'), 303);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const id = randomUUID();

  const { error } = await supabase()
    .storage.from(BUCKET)
    .upload(id, buffer, { contentType: file.type || 'audio/ogg', upsert: false });

  if (error) {
    console.error('share-target upload error:', error.message);
    return NextResponse.redirect(publicUrl(req, '/analyze'), 303);
  }

  return NextResponse.redirect(publicUrl(req, `/analyze?shared=${id}`), 303);
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'missing id' }, { status: 400 });

  try {
    const sb = supabase();
    const { data, error } = await sb.storage.from(BUCKET).download(id);
    if (error || !data) return NextResponse.json({ error: 'not found' }, { status: 404 });

    const type = data.type || 'audio/ogg';
    const buffer = Buffer.from(await data.arrayBuffer());

    // One-time read: hapus setelah diambil.
    await sb.storage.from(BUCKET).remove([id]);

    return new NextResponse(new Uint8Array(buffer), {
      headers: { 'Content-Type': type, 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
