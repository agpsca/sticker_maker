import { readBoundedFormData, UploadBodyTooLargeError } from '../lib/server/upload-body.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { GET as listPendingStickers } from '../app/api/admin/stickers/route.ts';
import { PATCH as updateProfile, DELETE as deleteAccount } from '../app/api/profile/route.ts';
import { DELETE as deleteSticker } from '../app/api/stickers/[id]/route.ts';
import { GET as confirmEmail } from '../app/auth/confirm/route.ts';
import { POST as registerUser } from '../app/api/auth/register/route.ts';
import { POST as resendConfirmation } from '../app/api/auth/resend-confirmation/route.ts';
import { POST as createSticker } from '../app/api/stickers/create/route.ts';
import { MAX_FORM_UPLOAD_BYTES } from '../lib/constants.ts';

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

test('exige Turnstile no cadastro', async () => {
  const request = new NextRequest('http://localhost/api/auth/register', {
    method: 'POST',
    headers: { host: 'localhost', origin: 'http://localhost', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'novo_usuario',
      email: 'novo@example.com',
      password: 'uma-senha-segura',
      acceptedTerms: true,
    }),
  });
  const response = await registerUser(request);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    erro: 'Conclua a verificação anti-bot.',
    codigo: 'CAPTCHA_REQUIRED',
  });
});

test('exige Turnstile no reenvio da confirmação', async () => {
  const request = new NextRequest('http://localhost/api/auth/resend-confirmation', {
    method: 'POST',
    headers: { host: 'localhost', origin: 'http://localhost', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'novo@example.com' }),
  });
  const response = await resendConfirmation(request);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    erro: 'Conclua a verificação anti-bot.',
    codigo: 'CAPTCHA_REQUIRED',
  });
});

test('rejeita senha curta no cadastro', async () => {
  const request = new NextRequest('http://localhost/api/auth/register', {
    method: 'POST',
    headers: { host: 'localhost', origin: 'http://localhost', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'novo_usuario',
      email: 'novo@example.com',
      password: 'curta123',
      captchaToken: 'token-com-tamanho-suficiente-para-o-teste',
      acceptedTerms: true,
    }),
  });
  const response = await registerUser(request);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    erro: 'Use uma senha com 12 a 72 caracteres.',
    codigo: 'INVALID_PASSWORD',
  });
});

test('exige aceite dos termos no cadastro', async () => {
  const request = new NextRequest('http://localhost/api/auth/register', {
    method: 'POST',
    headers: { host: 'localhost', origin: 'http://localhost', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'novo_usuario',
      email: 'novo@example.com',
      password: 'uma-senha-segura',
      captchaToken: 'token-com-tamanho-suficiente-para-o-teste',
    }),
  });
  const response = await registerUser(request);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    erro: 'Aceite os termos e a política de privacidade.',
    codigo: 'TERMS_REQUIRED',
  });
});

test('rejeita confirmação de e-mail sem token', async () => {
  const request = new NextRequest('http://localhost/auth/confirm?type=email');
  const response = await confirmEmail(request);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('location'), 'http://localhost/login?verification=invalid');
});

test('nega a fila de moderação sem autenticação', async () => {
  const response = await withoutSupabasePublicConfig(() => listPendingStickers());
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    erro: 'Autenticação necessária.',
    codigo: 'AUTH_REQUIRED',
  });
});

test('nega publicação sem autenticação', async () => {
  const request = new NextRequest('http://localhost/api/stickers/create', {
    method: 'POST',
    headers: { host: 'localhost', origin: 'http://localhost' },
  });
  const response = await withoutSupabasePublicConfig(() => createSticker(request));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    erro: 'Entre na sua conta para publicar.',
    codigo: 'AUTH_REQUIRED',
  });
});

test('interrompe upload sem Content-Length ao ultrapassar o limite', async () => {
  const request = new NextRequest('http://localhost/api/stickers/create', {
    method: 'POST',
    headers: { 'Content-Type': 'multipart/form-data; boundary=test' },
    body: Buffer.alloc(MAX_FORM_UPLOAD_BYTES + 1),
  });
  await assert.rejects(
    readBoundedFormData(request),
    (error: unknown) => error instanceof UploadBodyTooLargeError,
  );
});

test('nega exclusão sem autenticação', async () => {
  const request = new NextRequest('http://localhost/api/stickers/create/2a17c49e-5f36-4d67-b8f1-9cbf750cf752', {
    method: 'DELETE',
    headers: { host: 'localhost', origin: 'http://localhost' },
  });
  const response = await withoutSupabasePublicConfig(() => deleteSticker(request, {
    params: Promise.resolve({ id: '2a17c49e-5f36-4d67-b8f1-9cbf750cf752' }),
  }));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    erro: 'Entre na sua conta para excluir.',
    codigo: 'AUTH_REQUIRED',
  });
});

test('nega edição de perfil sem autenticação', async () => {
  const request = new NextRequest('http://localhost/api/profile', {
    method: 'PATCH',
    headers: {
      host: 'localhost',
      origin: 'http://localhost',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username: 'agpsca' }),
  });
  const response = await withoutSupabasePublicConfig(() => updateProfile(request));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), {
    erro: 'Entre na sua conta para editar o perfil.',
    codigo: 'AUTH_REQUIRED',
  });
});

test('nega mutação sem cabeçalho Origin', async () => {
  const request = new NextRequest('http://localhost/api/stickers/create', { method: 'POST' });
  const response = await createSticker(request);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    erro: 'A origem da requisição é obrigatória.',
    codigo: 'ORIGEM_AUSENTE',
  });
});

test('nega mutação enviada por outra origem', async () => {
  const request = new NextRequest('http://localhost/api/stickers/create', {
    method: 'POST',
    headers: { host: 'localhost', origin: 'https://example.com' },
  });
  const response = await createSticker(request);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    erro: 'Origem da requisição não permitida.',
    codigo: 'ORIGEM_INVALIDA',
  });
});


test('exclusão de conta rejeita requisições de outra origem e sem sessão', async () => {
  for (const [origin, status] of [['https://other.example', 403], ['http://localhost', 401]] as const) {
    const request = new NextRequest('http://localhost/api/profile', {
      method: 'DELETE', headers: { host: 'localhost', origin, 'X-Confirm-Deletion': 'EXCLUIR' },
    });
    assert.equal((await withoutSupabasePublicConfig(() => deleteAccount(request))).status, status);
  }
});

test('callback Google cancelado não cria sessão nem redireciona a destino externo', async () => {
  const { GET: callback } = await import('../app/auth/callback/route.ts');
  const response = await callback(new NextRequest('http://localhost/auth/callback?provider=google&error=access_denied&next=https://other.example'));
  assert.equal(response.headers.get('location'), 'http://localhost/login?google=invalid');
});
