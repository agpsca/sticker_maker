import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { GET as listReports } from '../app/api/admin/reports/route.ts';
import { PATCH as resolveReport } from '../app/api/admin/reports/[id]/route.ts';
import { POST as reportSticker } from '../app/api/stickers/[id]/report/route.ts';
import {
  StickerReportError,
  validateReportResolution,
  validateReportSubmission,
} from '../lib/server/sticker-reports.ts';

const stickerId = '2a17c49e-5f36-4d67-b8f1-9cbf750cf752';
const reportId = '14e27d89-b0a7-498d-831d-4120c117700a';

async function withoutSupabasePublicConfig<T>(callback: () => Promise<T>): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    return await callback();
  } finally {
    if (url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
  }
}

test('aceita os motivos permitidos e normaliza detalhes opcionais', () => {
  assert.deepEqual(validateReportSubmission({ reason: 'privacy', details: '  linha 1\r\nlinha 2  ' }), {
    reason: 'privacy',
    details: 'linha 1\nlinha 2',
  });
  assert.deepEqual(validateReportSubmission({ reason: 'spam', details: '   ' }), {
    reason: 'spam',
    details: null,
  });
});

test('rejeita motivo desconhecido e detalhes acima de 500 caracteres', () => {
  assert.throws(() => validateReportSubmission({ reason: 'illegal' }), StickerReportError);
  assert.throws(() => validateReportSubmission({ reason: 'other', details: 'a'.repeat(501) }), StickerReportError);
});

test('valida resolução e normaliza nota do moderador', () => {
  assert.deepEqual(validateReportResolution({ action: 'dismiss', moderatorNote: '  sem infração  ' }), {
    action: 'dismiss',
    moderatorNote: 'sem infração',
  });
  assert.deepEqual(validateReportResolution({ action: 'actioned' }), {
    action: 'actioned',
    moderatorNote: null,
  });
  assert.throws(() => validateReportResolution({ action: 'hide' }), StickerReportError);
  assert.throws(() => validateReportResolution({ action: 'dismiss', moderatorNote: 'a'.repeat(501) }), StickerReportError);
});

test('nega denúncia sem Origin antes de autenticar', async () => {
  const request = new NextRequest(`http://localhost/api/stickers/${stickerId}/report`, { method: 'POST' });
  const response = await reportSticker(request, { params: Promise.resolve({ id: stickerId }) });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).codigo, 'ORIGEM_AUSENTE');
});

test('nega denúncia sem autenticação', async () => {
  const request = new NextRequest(`http://localhost/api/stickers/${stickerId}/report`, {
    method: 'POST',
    headers: { host: 'localhost', origin: 'http://localhost', 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'spam' }),
  });
  const response = await withoutSupabasePublicConfig(() => reportSticker(request, {
    params: Promise.resolve({ id: stickerId }),
  }));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).codigo, 'AUTH_REQUIRED');
});

test('nega fila de denúncias sem autenticação', async () => {
  const response = await withoutSupabasePublicConfig(() => listReports());
  assert.equal(response.status, 401);
  assert.equal((await response.json()).codigo, 'AUTH_REQUIRED');
});

test('nega resolução de outra origem', async () => {
  const request = new NextRequest(`http://localhost/api/admin/reports/${reportId}`, {
    method: 'PATCH',
    headers: { host: 'localhost', origin: 'https://example.com' },
  });
  const response = await resolveReport(request, { params: Promise.resolve({ id: reportId }) });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).codigo, 'ORIGEM_INVALIDA');
});
