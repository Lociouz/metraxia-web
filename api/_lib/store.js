// Tiny Redis client over Upstash's REST API. No dependencies.
// Reads KV_REST_API_* or UPSTASH_REDIS_REST_* variables, with or without a prefix (for example TRAX_KV_REST_API_URL).

function pick(names) {
  for (const n of names) if (process.env[n]) return process.env[n];
  for (const [key, value] of Object.entries(process.env)) {
    if (value && names.some((n) => key.endsWith('_' + n))) return value;
  }
  return undefined;
}

const URL_ = () => pick(['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL']);
const TOKEN = () => pick(['KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN']);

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
