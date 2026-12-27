import { MAX_FORM_UPLOAD_BYTES } from '@/lib/constants';

export class UploadBodyTooLargeError extends Error {}

export async function readBoundedBody(request: Request, limit: number): Promise<Buffer> {
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new UploadBodyTooLargeError();
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

export async function readBoundedFormData(request: Request): Promise<FormData> {
  const bytes = await readBoundedBody(request, MAX_FORM_UPLOAD_BYTES);
  if (!bytes.length) return new FormData();
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData();
}
