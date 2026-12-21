import {
  animatedStickerOutcome,
  moderateImageWithCloudflare,
  ModerationQuotaExceededError,
  providerUnavailableOutcome,
  type ModerationOutcome,
} from '@/lib/server/content-moderation';
import { getSupabaseAdmin } from '@/lib/server/supabase';

const CLAIM_LEASE_SECONDS = 60;
const MAX_BATCH_SIZE = 5;
const DEFAULT_MONTHLY_REQUEST_LIMIT = 900;

interface ModerationQuotaResult {
  allowed: boolean;
}

function monthlyRequestLimit(): number {
  const configured = Number(process.env.MODERATION_MONTHLY_REQUEST_LIMIT || DEFAULT_MONTHLY_REQUEST_LIMIT);
  return Number.isInteger(configured) && configured >= 1 && configured <= 1000
    ? configured
    : DEFAULT_MONTHLY_REQUEST_LIMIT;
}

async function reserveModerationRequest(): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().rpc('consume_moderation_monthly_quota', {
    p_limit: monthlyRequestLimit(),
  });
  if (error) {
    console.error(JSON.stringify({ event: 'moderation_quota_reservation_failed', code: error.code || 'DATABASE_ERROR' }));
    return false;
  }
  const result = (Array.isArray(data) ? data[0] : data) as ModerationQuotaResult | null;
  return result?.allowed === true;
}

interface ClaimedModerationJob {
  jobId: string;
  stickerId: string;
  imageBucket: string;
  imagePath: string;
  isAnimated: boolean;
  attemptCount: number;
}

export interface ModerationBatchResult {
  claimed: number;
  completed: number;
  manualReview: number;
  blocked: number;
  failed: number;
}

function claimedJob(value: unknown): ClaimedModerationJob | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const row = value as Record<string, unknown>;
  if (
    typeof row.job_id !== 'string'
    || typeof row.sticker_id !== 'string'
    || typeof row.image_bucket !== 'string'
    || typeof row.image_path !== 'string'
    || typeof row.is_animated !== 'boolean'
    || typeof row.attempt_count !== 'number'
  ) return undefined;
  return {
    jobId: row.job_id,
    stickerId: row.sticker_id,
    imageBucket: row.image_bucket,
    imagePath: row.image_path,
    isAnimated: row.is_animated,
    attemptCount: row.attempt_count,
  };
}

async function claimJobs(limit: number): Promise<ClaimedModerationJob[]> {
  const { data, error } = await getSupabaseAdmin().rpc('claim_moderation_jobs', {
    p_limit: Math.max(1, Math.min(MAX_BATCH_SIZE, Math.trunc(limit))),
    p_lease_seconds: CLAIM_LEASE_SECONDS,
  });
  if (error) throw new Error('MODERATION_CLAIM_FAILED');
  if (!Array.isArray(data)) throw new Error('MODERATION_CLAIM_INVALID');
  const jobs = data.map(claimedJob);
  if (jobs.some((job) => !job)) throw new Error('MODERATION_CLAIM_INVALID');
  return jobs as ClaimedModerationJob[];
}

async function completeJob(jobId: string, outcome: ModerationOutcome): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc('complete_moderation_job', {
    p_job_id: jobId,
    p_provider: outcome.provider,
    p_model: outcome.model,
    p_category_scores: outcome.categoryScores,
    p_decision: outcome.decision,
    p_reason_code: outcome.reasonCode,
  });
  if (error) throw new Error('MODERATION_COMPLETE_FAILED');
}

async function outcomeForJob(job: ClaimedModerationJob): Promise<ModerationOutcome> {
  if (job.isAnimated) return animatedStickerOutcome();

  const { data, error } = await getSupabaseAdmin().storage
    .from(job.imageBucket)
    .download(job.imagePath);
  if (error || !data) {
    return {
      provider: 'internal',
      model: 'moderation-worker-v1',
      categoryScores: {},
      decision: 'manual_review',
      reasonCode: 'media_unavailable',
    };
  }

  try {
    return await moderateImageWithCloudflare(
      new Uint8Array(await data.arrayBuffer()),
      fetch,
      reserveModerationRequest,
    );
  } catch (error) {
    if (error instanceof ModerationQuotaExceededError) {
      return {
        provider: 'internal',
        model: 'monthly-quota-v1',
        categoryScores: {},
        decision: 'manual_review',
        reasonCode: 'monthly_quota_exhausted',
      };
    }
    return providerUnavailableOutcome();
  }
}

async function processJob(job: ClaimedModerationJob): Promise<ModerationOutcome> {
  const outcome = await outcomeForJob(job);
  await completeJob(job.jobId, outcome);
  return outcome;
}

export async function processModerationBatch(limit = MAX_BATCH_SIZE): Promise<ModerationBatchResult> {
  const cleanup = await getSupabaseAdmin().rpc('cleanup_expired_sticker_activity_logs');
  if (cleanup.error) console.error(JSON.stringify({ event: 'activity_log_cleanup_failed', code: cleanup.error.code || 'DATABASE_ERROR' }));
  const jobs = await claimJobs(limit);
  const settled = await Promise.allSettled(jobs.map(processJob));
  const result: ModerationBatchResult = {
    claimed: jobs.length,
    completed: 0,
    manualReview: 0,
    blocked: 0,
    failed: 0,
  };

  for (const item of settled) {
    if (item.status === 'rejected') {
      result.failed += 1;
      continue;
    }
    result.completed += 1;
    if (item.value.decision === 'manual_review') result.manualReview += 1;
    if (item.value.decision === 'blocked') result.blocked += 1;
  }
  return result;
}
