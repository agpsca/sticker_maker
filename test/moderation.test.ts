import assert from 'node:assert/strict';
import test from 'node:test';
import {
  animatedStickerOutcome,
  mapSafeSearchAnnotation,
  moderateImageWithGoogleVision,
  ModerationProviderUnavailableError,
  ModerationQuotaExceededError,
  providerUnavailableOutcome,
} from '../lib/server/content-moderation.ts';
import { isCronAuthorized } from '../app/api/cron/moderation/route.ts';

const unlikely = {
  adult: 'VERY_UNLIKELY',
  spoof: 'UNLIKELY',
  medical: 'VERY_UNLIKELY',
  violence: 'UNLIKELY',
  racy: 'VERY_UNLIKELY',
};

test('aprova somente anotações completas abaixo dos limites', () => {
  const outcome = mapSafeSearchAnnotation(unlikely);
  assert.equal(outcome.decision, 'safe');
  assert.equal(outcome.reasonCode, 'policy_safe');
  assert.deepEqual(outcome.categoryScores, {
    adult: 1,
    spoof: 2,
    medical: 1,
    violence: 2,
    racy: 1,
  });
});

test('bloqueia somente conteúdo adulto com alta confiança', () => {
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, adult: 'LIKELY' }).decision, 'blocked');
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, adult: 'VERY_LIKELY' }).decision, 'blocked');
});

test('encaminha sinais NSFW incertos e resultados incompletos para revisão', () => {
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, adult: 'POSSIBLE' }).decision, 'manual_review');
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, racy: 'LIKELY' }).decision, 'manual_review');
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, adult: 'UNKNOWN' }).decision, 'manual_review');
  assert.equal(mapSafeSearchAnnotation({ adult: 'VERY_UNLIKELY' }).decision, 'manual_review');
});

test('preserva escores não NSFW sem bloquear ou encaminhar para revisão', () => {
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, violence: 'VERY_LIKELY' }).decision, 'safe');
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, spoof: 'VERY_LIKELY' }).decision, 'safe');
  assert.equal(mapSafeSearchAnnotation({ ...unlikely, medical: 'VERY_LIKELY' }).decision, 'safe');
});

test('figurinhas animadas e indisponibilidade do provedor nunca são aprovadas', () => {
  assert.equal(animatedStickerOutcome().decision, 'manual_review');
  assert.equal(animatedStickerOutcome().reasonCode, 'animated_not_supported');
  assert.equal(providerUnavailableOutcome().decision, 'manual_review');
  assert.equal(providerUnavailableOutcome().reasonCode, 'provider_unavailable');
});

test('Google SafeSearch usa tentativas limitadas e falha de forma fechada', async () => {
  const previous = process.env.GOOGLE_CLOUD_VISION_API_KEY;
  process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-key';
  let attempts = 0;
  try {
    await assert.rejects(
      moderateImageWithGoogleVision(new Uint8Array([1, 2, 3]), async () => {
        attempts += 1;
        return new Response('{}', { status: 503 });
      }),
      ModerationProviderUnavailableError,
    );
    assert.equal(attempts, 3);
  } finally {
    if (previous === undefined) delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
    else process.env.GOOGLE_CLOUD_VISION_API_KEY = previous;
  }
});

test('não chama o Google quando a quota mensal termina', async () => {
  const previous = process.env.GOOGLE_CLOUD_VISION_API_KEY;
  process.env.GOOGLE_CLOUD_VISION_API_KEY = 'test-key';
  let fetched = false;
  try {
    await assert.rejects(
      moderateImageWithGoogleVision(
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
  } finally {
    if (previous === undefined) delete process.env.GOOGLE_CLOUD_VISION_API_KEY;
    else process.env.GOOGLE_CLOUD_VISION_API_KEY = previous;
  }
});

test('autorização do cron exige Bearer com correspondência exata', () => {
  assert.equal(isCronAuthorized('Bearer cron-secret', 'cron-secret'), true);
  assert.equal(isCronAuthorized('Bearer wrong', 'cron-secret'), false);
  assert.equal(isCronAuthorized('cron-secret', 'cron-secret'), false);
  assert.equal(isCronAuthorized(null, 'cron-secret'), false);
  assert.equal(isCronAuthorized('Bearer cron-secret', undefined), false);
});
