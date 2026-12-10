import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { NextRequest } from 'next/server';
import { apiError, visitorId } from '@/lib/server/http';
import { mediaAccess } from '@/lib/server/stickers';
import { UPLOADS_DIR } from '@/lib/server/database';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

interface RouteContext {
  params: Promise<{ fileName: string }>;
}

interface ByteRange {
  start: number;
  end: number;
}

function parseRange(value: string, size: number): ByteRange | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match) return null;

  let start: number;
  let end: number;
  if (match[1]) {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
  } else if (match[2]) {
    const length = Number(match[2]);
    start = Math.max(0, size - length);
    end = size - 1;
  } else {
    return null;
  }

  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) {
    return null;
  }
  return { start, end: Math.min(end, size - 1) };
}

async function serve(request: NextRequest, context: RouteContext, headOnly: boolean): Promise<Response> {
  const { fileName } = await context.params;
  const access = await mediaAccess(fileName, visitorId(request));
  if (!access.allowed) return apiError(404, 'Arquivo não encontrado.');

  const filePath = path.join(UPLOADS_DIR, fileName);
  let fileStats;
  try {
    fileStats = await stat(filePath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return apiError(404, 'Arquivo não encontrado.');
    }
    throw error;
  }

  const headers = new Headers({
    'Content-Type': MIME_TYPES[path.extname(fileName).toLowerCase()] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': access.isPublic ? 'public, max-age=3600' : 'private, max-age=0, no-store',
  });
  const requestedRange = request.headers.get('range');
  let range: ByteRange | null = null;

  if (requestedRange) {
    range = parseRange(requestedRange, fileStats.size);
    if (!range) {
      headers.set('Content-Range', `bytes */${fileStats.size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${fileStats.size}`);
    headers.set('Content-Length', String(range.end - range.start + 1));
  } else {
    headers.set('Content-Length', String(fileStats.size));
  }

  if (headOnly) return new Response(null, { status: range ? 206 : 200, headers });

  const nodeStream = createReadStream(filePath, range ? { start: range.start, end: range.end } : undefined);
  const stream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
  return new Response(stream, { status: range ? 206 : 200, headers });
}

export async function GET(request: NextRequest, context: RouteContext): Promise<Response> {
  try {
    return await serve(request, context, false);
  } catch (error) {
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}

export async function HEAD(request: NextRequest, context: RouteContext): Promise<Response> {
  try {
    return await serve(request, context, true);
  } catch (error) {
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
