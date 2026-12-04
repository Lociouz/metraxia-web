// Reads a wallet's balances straight from Base (public RPC). Real data only.
const rpcUrl = () => process.env.BASE_RPC_URL || 'https://mainnet.base.org';
export const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';

const pad = (addr) => String(addr).toLowerCase().replace(/^0x/, '').padStart(64, '0');
const toBig = (h) => (h && h !== '0x' ? BigInt(h) : 0n);

/**
 * Returns { cashUsd, tokens: { address: units } } for the owner.
 * `decimalsCache` is filled in as token decimals are read, so each token is looked up once per run.
 */
export async function readBalances(owner, tokenAddrs, decimalsCache = {}, fetchImpl = globalThis.fetch) {
  const calls = [];
  const add = (to, data) => {
    calls.push({ jsonrpc: '2.0', id: calls.length, method: 'eth_call', params: [{ to, data }, 'latest'] });
    return calls.length - 1;
  };
  const usdcId = add(USDC, '0x70a08231' + pad(owner));
  const plan = tokenAddrs.map((a) => ({
    a,
    bal: add(a, '0x70a08231' + pad(owner)),
    dec: decimalsCache[a] === undefined ? add(a, '0x313ce567') : null,
  }));
  const res = await fetchImpl(rpcUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(calls),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Base RPC returned ${res.status}`);
  const body = await res.json();
  const byId = new Map((Array.isArray(body) ? body : [body]).map((r) => [r.id, r]));
  const val = (i) => {
    const r = byId.get(i);
    if (!r || r.error || r.result === undefined) throw new Error('Base RPC could not read a balance');
    return r.result;
  };
  const cashUsd = Number(toBig(val(usdcId))) / 1e6;
  const tokens = {};
  for (const p of plan) {
    if (p.dec !== null) decimalsCache[p.a] = Number(toBig(val(p.dec)));
    tokens[p.a] = Number(toBig(val(p.bal))) / 10 ** decimalsCache[p.a];
  }
  return { cashUsd, tokens };
}
