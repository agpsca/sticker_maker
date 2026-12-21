import assert from 'node:assert/strict';
import test from 'node:test';
import {
  animatedStickerOutcome,
  mapClefNsfwProbability,
  moderateImageWithCloudflare,
  ModerationProviderUnavailableError,
  ModerationQuotaExceededError,
  providerUnavailableOutcome,
} from '../lib/server/content-moderation.ts';
import { isCronAuthorized } from '../app/api/cron/moderation/route.ts';

async function withCloudflareConfig<T>(callback: () => Promise<T>): Promise<T> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_AI_API_TOKEN;
  process.env.CLOUDFLARE_ACCOUNT_ID = 'account-id';
  process.env.CLOUDFLARE_AI_API_TOKEN = 'test-token';
  try {
    return await callback();
  } finally {
    if (accountId === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = accountId;
    if (token === undefined) delete process.env.CLOUDFLARE_AI_API_TOKEN;
    else process.env.CLOUDFLARE_AI_API_TOKEN = token;
  }
}

test('aprova somente probabilidade NSFW baixa', () => {
  const outcome = mapClefNsfwProbability(0.1);
  assert.equal(outcome.decision, 'safe');
  assert.deepEqual(outcome.categoryScores, { nsfw_probability: 0.1 });
});

test('bloqueia somente conteúdo NSFW com alta confiança', () => {
  assert.equal(mapClefNsfwProbability(0.9).decision, 'blocked');
  assert.equal(mapClefNsfwProbability(1).decision, 'blocked');
});

test('encaminha probabilidade intermediária ou inválida para revisão', () => {
  assert.equal(mapClefNsfwProbability(0.25).decision, 'manual_review');
  assert.equal(mapClefNsfwProbability(0.89).decision, 'manual_review');
  assert.equal(mapClefNsfwProbability(undefined).decision, 'manual_review');
  assert.equal(mapClefNsfwProbability(2).decision, 'manual_review');
});

test('figurinhas animadas e indisponibilidade do provedor nunca são aprovadas', () => {
  assert.equal(animatedStickerOutcome().decision, 'manual_review');
  assert.equal(animatedStickerOutcome().reasonCode, 'animated_not_supported');
  assert.equal(providerUnavailableOutcome().decision, 'manual_review');
  assert.equal(providerUnavailableOutcome().reasonCode, 'provider_unavailable');
});

test('Cloudflare Clef usa tentativas limitadas e falha de forma fechada', async () => {
  await withCloudflareConfig(async () => {
    let attempts = 0;
    await assert.rejects(
      moderateImageWithCloudflare(new Uint8Array([1, 2, 3]), async () => {
        attempts += 1;
        return new Response('{}', { status: 503 });
      }),
      ModerationProviderUnavailableError,
    );
    assert.equal(attempts, 3);
  });
});

test('interpreta a probabilidade retornada pelo Clef', async () => {
  await withCloudflareConfig(async () => {
    const result = await moderateImageWithCloudflare(new Uint8Array([1, 2, 3]), async (url, init) => {
      assert.match(String(url), /accounts\/account-id\/ai\/run\/@cf\/cloudflare\/clef-2$/);
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-token');
      return Response.json({ success: true, result: { answers: { nsfw: { type: 'noul', noul: 0.95 } } } });
    });
    assert.equal(result.decision, 'blocked');
  });
});

test('não chama a Cloudflare quando a quota mensal termina', async () => {
  await withCloudflareConfig(async () => {
    let fetched = false;
    await assert.rejects(
      moderateImageWithCloudflare(
        new Uint8Array([1, 2, 3]),
        async () => {
          fetched = true;
          return new Response('{}', { status: 200 });
        },
        async () => false,
      ),
      ModerationQuotaExceededError,
    );
    assert.equal(fetched, false);
  });
});

test('autorização do cron exige Bearer com correspondência exata', () => {
  assert.equal(isCronAuthorized('Bearer cron-secret', 'cron-secret'), true);
  assert.equal(isCronAuthorized('Bearer wrong', 'cron-secret'), false);
  assert.equal(isCronAuthorized('cron-secret', 'cron-secret'), false);
  assert.equal(isCronAuthorized(null, 'cron-secret'), false);
  assert.equal(isCronAuthorized('Bearer cron-secret', undefined), false);
});
