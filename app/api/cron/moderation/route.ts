import { createHash, timingSafeEqual } from 'node:crypto';
import { processModerationBatch } from '@/lib/server/moderation-jobs';

import { cleanDeletedAccountMedia } from '@/lib/server/account-deletion';

export const maxDuration = 30;

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export function isCronAuthorized(authorization: string | null, secret: string | undefined): boolean {
  const expected = secret?.trim();
  if (!expected || !authorization?.startsWith('Bearer ')) return false;
  const supplied = authorization.slice('Bearer '.length);
  return timingSafeEqual(digest(supplied), digest(expected));
}

function json(body: object, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret?.trim()) {
    console.error(JSON.stringify({ event: 'moderation_cron_unavailable', code: 'CONFIGURATION_MISSING' }));
    return json({ ok: false, error: 'Service unavailable.' }, 503);
  }
  if (!isCronAuthorized(request.headers.get('authorization'), secret)) {
    return json({ ok: false, error: 'Unauthorized.' }, 401);
  }

  const startedAt = Date.now();
  try {
    const result = await processModerationBatch(5);
    await cleanDeletedAccountMedia();
    console.info(JSON.stringify({
      event: 'moderation_batch_completed',
      claimed: result.claimed,
      completed: result.completed,
      manualReview: result.manualReview,
      blocked: result.blocked,
      failed: result.failed,
      durationMs: Date.now() - startedAt,
    }));
    return json({ ok: true, ...result });
  } catch {
    console.error(JSON.stringify({ event: 'moderation_batch_failed', code: 'PROCESSING_ERROR' }));
    return json({ ok: false, error: 'Moderation processing failed.' }, 500);
  }
}
