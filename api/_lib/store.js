// Tiny Redis client over Upstash's REST API. No dependencies.
// Vercel's Upstash integration sets either KV_REST_API_* or UPSTASH_REDIS_REST_* variables.
const URL_ = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export function storeConfigured() {
  return Boolean(URL_() && TOKEN());
}

export async function redis(cmd, fetchImpl = globalThis.fetch) {
  if (!storeConfigured()) throw new Error('Storage not configured');
  const res = await fetchImpl(URL_(), {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN()}`, 'content-type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(body.error || `Storage returned ${res.status}`);
  return body.result;
}
