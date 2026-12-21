export const GOOGLE_VISION_PROVIDER = 'google_cloud_vision';
export const GOOGLE_VISION_MODEL = 'safe-search-v1';

export const SAFE_SEARCH_CATEGORIES = ['adult', 'spoof', 'medical', 'violence', 'racy'] as const;
export const SAFE_SEARCH_LIKELIHOODS = [
  'UNKNOWN',
  'VERY_UNLIKELY',
  'UNLIKELY',
  'POSSIBLE',
  'LIKELY',
  'VERY_LIKELY',
] as const;

export type SafeSearchCategory = typeof SAFE_SEARCH_CATEGORIES[number];
export type SafeSearchLikelihood = typeof SAFE_SEARCH_LIKELIHOODS[number];
export type ModerationDecision = 'safe' | 'blocked' | 'manual_review';
export type CategoryScores = Record<SafeSearchCategory, number>;

export interface SafeSearchAnnotation {
  adult?: unknown;
  spoof?: unknown;
  medical?: unknown;
  violence?: unknown;
  racy?: unknown;
}

export interface ModerationOutcome {
  provider: string;
  model: string;
  categoryScores: Partial<CategoryScores>;
  decision: ModerationDecision;
  reasonCode: string;
}

const SCORE_BY_LIKELIHOOD: Record<SafeSearchLikelihood, number> = {
  UNKNOWN: 0,
  VERY_UNLIKELY: 1,
  UNLIKELY: 2,
  POSSIBLE: 3,
  LIKELY: 4,
  VERY_LIKELY: 5,
};

const GOOGLE_ENDPOINT = 'https://vision.googleapis.com/v1/images:annotate';
const REQUEST_TIMEOUT_MS = 4_000;
const MAX_ATTEMPTS = 3;

export class ModerationQuotaExceededError extends Error {
  constructor() {
    super('The monthly moderation quota is exhausted.');
    this.name = 'ModerationQuotaExceededError';
  }
}

export class ModerationProviderUnavailableError extends Error {
  constructor() {
    super('The moderation provider is unavailable.');
    this.name = 'ModerationProviderUnavailableError';
  }
}

function likelihood(value: unknown): SafeSearchLikelihood | undefined {
  return typeof value === 'string' && SAFE_SEARCH_LIKELIHOODS.includes(value as SafeSearchLikelihood)
    ? value as SafeSearchLikelihood
    : undefined;
}

/** Pure policy mapping. Missing and UNKNOWN values can never produce approval. */
export function mapSafeSearchAnnotation(annotation: SafeSearchAnnotation): ModerationOutcome {
  const values = Object.fromEntries(
    SAFE_SEARCH_CATEGORIES.map((category) => [category, likelihood(annotation[category])]),
  ) as Record<SafeSearchCategory, SafeSearchLikelihood | undefined>;
  const categoryScores = Object.fromEntries(
    SAFE_SEARCH_CATEGORIES.map((category) => [category, values[category] ? SCORE_BY_LIKELIHOOD[values[category]] : 0]),
  ) as CategoryScores;

  if (SAFE_SEARCH_CATEGORIES.some((category) => !values[category] || values[category] === 'UNKNOWN')) {
    return {
      provider: GOOGLE_VISION_PROVIDER,
      model: GOOGLE_VISION_MODEL,
      categoryScores,
      decision: 'manual_review',
      reasonCode: 'provider_result_uncertain',
    };
  }

  // This MVP automates only NSFW decisions. Violence, spoof, and medical
  // likelihoods are retained as scores but do not affect the decision.
  if (categoryScores.adult >= 4) {
    return {
      provider: GOOGLE_VISION_PROVIDER,
      model: GOOGLE_VISION_MODEL,
      categoryScores,
      decision: 'blocked',
      reasonCode: 'policy_high_confidence_adult',
    };
  }

  if (categoryScores.adult >= 3 || categoryScores.racy >= 4) {
    return {
      provider: GOOGLE_VISION_PROVIDER,
      model: GOOGLE_VISION_MODEL,
      categoryScores,
      decision: 'manual_review',
      reasonCode: 'policy_nsfw_review_threshold',
    };
  }

  return {
    provider: GOOGLE_VISION_PROVIDER,
    model: GOOGLE_VISION_MODEL,
    categoryScores,
    decision: 'safe',
    reasonCode: 'policy_safe',
  };
}

export function animatedStickerOutcome(): ModerationOutcome {
  return {
    provider: GOOGLE_VISION_PROVIDER,
    model: GOOGLE_VISION_MODEL,
    categoryScores: {},
    decision: 'manual_review',
    reasonCode: 'animated_not_supported',
  };
}

export function providerUnavailableOutcome(): ModerationOutcome {
  return {
    provider: GOOGLE_VISION_PROVIDER,
    model: GOOGLE_VISION_MODEL,
    categoryScores: {},
    decision: 'manual_review',
    reasonCode: 'provider_unavailable',
  };
}

function apiKey(): string {
  const value = process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim();
  if (!value) throw new ModerationProviderUnavailableError();
  return value;
}

function retryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function safeSearchFromPayload(payload: unknown): SafeSearchAnnotation | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const responses = Reflect.get(payload, 'responses');
  if (!Array.isArray(responses) || !responses[0] || typeof responses[0] !== 'object') return undefined;
  if (Reflect.get(responses[0], 'error')) return undefined;
  const annotation = Reflect.get(responses[0], 'safeSearchAnnotation');
  return annotation && typeof annotation === 'object' ? annotation as SafeSearchAnnotation : undefined;
}

async function wait(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Calls Google with inline bytes; no object URL or signed URL is created or persisted. */
export async function moderateImageWithGoogleVision(
  image: Uint8Array,
  fetchImplementation: typeof fetch = fetch,
  reserveUnit: () => Promise<boolean> = async () => true,
): Promise<ModerationOutcome> {
  const key = apiKey();
  const body = JSON.stringify({
    requests: [{
      image: { content: Buffer.from(image).toString('base64') },
      features: [{ type: 'SAFE_SEARCH_DETECTION', maxResults: 1 }],
    }],
  });

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (!await reserveUnit()) throw new ModerationQuotaExceededError();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImplementation(GOOGLE_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body,
        cache: 'no-store',
        signal: controller.signal,
      });
      if (response.ok) {
        const annotation = safeSearchFromPayload(await response.json());
        if (!annotation) throw new ModerationProviderUnavailableError();
        return mapSafeSearchAnnotation(annotation);
      }
      if (!retryableStatus(response.status) || attempt === MAX_ATTEMPTS) {
        throw new ModerationProviderUnavailableError();
      }
    } catch (error) {
      if (error instanceof ModerationProviderUnavailableError && attempt === MAX_ATTEMPTS) throw error;
      if (attempt === MAX_ATTEMPTS) throw new ModerationProviderUnavailableError();
    } finally {
      clearTimeout(timeout);
    }
    await wait(100 * 2 ** (attempt - 1));
  }

  throw new ModerationProviderUnavailableError();
}
