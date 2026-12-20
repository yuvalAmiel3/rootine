import { createHash, timingSafeEqual } from 'node:crypto';

export const ORIGIN_SECRET_HEADER = 'x-origin-verify';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * The Lambda Function URL is public, so CloudFront adds a secret header to every request it
 * forwards and anything without it is rejected. Fails closed: with no secret configured nothing passes.
 * Header names arrive lower-cased in Function URL events.
 */
export function isOriginVerified(headers: Record<string, string | undefined> | undefined, secret: string | undefined): boolean {
  if (!secret) return false;
  const sent = headers?.[ORIGIN_SECRET_HEADER];
  if (!sent) return false;
  // Hashing first gives both buffers the same length, which timingSafeEqual requires.
  return timingSafeEqual(digest(sent), digest(secret));
}
