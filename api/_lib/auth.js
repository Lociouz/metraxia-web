import { timingSafeEqual } from 'node:crypto';

/** True only if the x-ingest-key header matches the INGEST_KEY environment variable. */
export function isOwner(req) {
  const want = process.env.INGEST_KEY || '';
  const got = String((req.headers && req.headers['x-ingest-key']) || '');
  if (want.length < 16) return false; // refuse to run with a weak or missing key
  const a = Buffer.from(want);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}
