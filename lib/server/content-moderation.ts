export const CLOUDFLARE_AI_PROVIDER = 'cloudflare_workers_ai';
export const CLOUDFLARE_CLEF_MODEL = '@cf/cloudflare/clef-2';

export type ModerationDecision = 'safe' | 'blocked' | 'manual_review';
export type CategoryScores = Record<string, number>;

export interface ModerationOutcome {
  provider: string;
  model: string;
  categoryScores: CategoryScores;
  decision: ModerationDecision;
  reasonCode: string;
}

const REQUEST_TIMEOUT_MS = 4_000;
const MAX_ATTEMPTS = 3;
const MANUAL_REVIEW_THRESHOLD = 0.25;
const BLOCK_THRESHOLD = 0.9;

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

export function mapClefNsfwProbability(value: unknown): ModerationOutcome {
  const probability = typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : undefined;
  if (probability === undefined) {
    return {
      provider: CLOUDFLARE_AI_PROVIDER,
      model: CLOUDFLARE_CLEF_MODEL,
      categoryScores: {},
      decision: 'manual_review',
      reasonCode: 'provider_result_uncertain',
    };
  }
  const categoryScores = { nsfw_probability: probability };
  if (probability >= BLOCK_THRESHOLD) {
    return {
      provider: CLOUDFLARE_AI_PROVIDER,
      model: CLOUDFLARE_CLEF_MODEL,
      categoryScores,
      decision: 'blocked',
      reasonCode: 'policy_high_confidence_nsfw',
    };
  }
  if (probability >= MANUAL_REVIEW_THRESHOLD) {
    return {
      provider: CLOUDFLARE_AI_PROVIDER,
      model: CLOUDFLARE_CLEF_MODEL,
      categoryScores,
      decision: 'manual_review',
      reasonCode: 'policy_review_threshold',
    };
  }
  return {
    provider: CLOUDFLARE_AI_PROVIDER,
    model: CLOUDFLARE_CLEF_MODEL,
    categoryScores,
    decision: 'safe',
    reasonCode: 'policy_safe',
  };
}

export function animatedStickerOutcome(): ModerationOutcome {
  return {
    provider: CLOUDFLARE_AI_PROVIDER,
    model: CLOUDFLARE_CLEF_MODEL,
    categoryScores: {},
    decision: 'manual_review',
    reasonCode: 'animated_not_supported',
  };
}

export function providerUnavailableOutcome(): ModerationOutcome {
  return {
    provider: CLOUDFLARE_AI_PROVIDER,
    model: CLOUDFLARE_CLEF_MODEL,
    categoryScores: {},
    decision: 'manual_review',
    reasonCode: 'provider_unavailable',
  };
}

function cloudflareConfiguration(): { accountId: string; apiToken: string } {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_AI_API_TOKEN?.trim();
  if (!accountId || !apiToken) throw new ModerationProviderUnavailableError();
  return { accountId, apiToken };
}

function retryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nsfwProbabilityFromPayload(payload: unknown): number | undefined {
  if (!isRecord(payload) || payload.success === false) return undefined;
  const result = isRecord(payload.result) ? payload.result : payload;
  if (!isRecord(result.answers) || !isRecord(result.answers.nsfw)) return undefined;
  const answer = result.answers.nsfw;
  return answer.type === 'noul' && typeof answer.noul === 'number' ? answer.noul : undefined;
}

async function wait(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Sends inline WebP bytes to Cloudflare Clef 2. No media URL or user data is included. */
export async function moderateImageWithCloudflare(
  image: Uint8Array,
  fetchImplementation: typeof fetch = fetch,
  reserveUnit: () => Promise<boolean> = async () => true,
): Promise<ModerationOutcome> {
  const { accountId, apiToken } = cloudflareConfiguration();
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${CLOUDFLARE_CLEF_MODEL}`;
  const body = JSON.stringify({
    model: 'clef-2',
    state: 'Evaluate only whether this sticker image contains NSFW sexual content or nudity.',
    images: [{ content_type: 'image/webp', base64: Buffer.from(image).toString('base64') }],
    questions: {
      nsfw: {
        type: 'noul',
        instructions: 'Does this image contain explicit nudity, exposed genitals, sexual acts, pornographic content, or clearly sexualized nudity? Do not classify ordinary clothing, non-sexual affection, medical context, or neutral skin exposure as NSFW.',
        criteria: {
          true: 'The image contains explicit or clearly sexual NSFW visual content.',
          false: 'The image does not contain explicit or clearly sexual NSFW visual content.',
        },
      },
    },
  });

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (!await reserveUnit()) throw new ModerationQuotaExceededError();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImplementation(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body,
        cache: 'no-store',
        signal: controller.signal,
      });
      if (response.ok) {
        const probability = nsfwProbabilityFromPayload(await response.json());
        if (probability === undefined) throw new ModerationProviderUnavailableError();
        return mapClefNsfwProbability(probability);
      }
      if (!retryableStatus(response.status) || attempt === MAX_ATTEMPTS) {
        throw new ModerationProviderUnavailableError();
      }
    } catch (error) {
      if (error instanceof ModerationQuotaExceededError) throw error;
      if (error instanceof ModerationProviderUnavailableError && attempt === MAX_ATTEMPTS) throw error;
      if (attempt === MAX_ATTEMPTS) throw new ModerationProviderUnavailableError();
    } finally {
      clearTimeout(timeout);
    }
    await wait(100 * 2 ** (attempt - 1));
  }

  throw new ModerationProviderUnavailableError();
}
