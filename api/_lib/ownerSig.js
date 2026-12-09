import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const WINDOW_MS = 10 * 60 * 1000;

/** Checks that the owner wallet signed "Metraxia <action>" just now. Returns null when valid, or a short error text. */
export async function verifyOwner({ address, action, message, signature }) {
  if (!ADDR.test(String(address)) || typeof action !== 'string' || typeof message !== 'string' || typeof signature !== 'string') return 'bad request';
  const m = /^Metraxia ([a-z-]+)\nOwner: (0x[0-9a-fA-F]{40})\nTime: (\S+)$/.exec(message);
  if (!m || m[1] !== action || m[2].toLowerCase() !== String(address).toLowerCase()) return 'The signed message does not match this request.';
  const sentAt = Date.parse(m[3]);
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() - sentAt) > WINDOW_MS) return 'This signature is too old. Sign again.';
  try {
    const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL || undefined) });
    return (await client.verifyMessage({ address, message, signature })) ? null : 'The signature does not match this wallet.';
  } catch {
    return 'The signature does not match this wallet.';
  }
}
