import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';
import { redis, storeConfigured } from './_lib/store.js';
import { hashOf } from './_lib/agent/canonical.js';
import { signHex, signerFromEnv } from './_lib/agent/keys.js';

export const config = { maxDuration: 30 };

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const ZERO = '0'.repeat(64);
const WINDOW_MS = 10 * 60 * 1000;
const SHAPE = /^Metraxia (halt|resume)\nOwner: (0x[0-9a-fA-F]{40})\nTime: (\S+)$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (res, code, error) => res.status(code).json({ ok: false, error });

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  if (!storeConfigured()) return fail(res, 503, 'storage not configured');
  const { address, action, message, signature } = req.body ?? {};
  if (!ADDR.test(String(address)) || (action !== 'halt' && action !== 'resume') || typeof message !== 'string' || typeof signature !== 'string') return fail(res, 400, 'bad request');
  const owner = String(address).toLowerCase();
  const m = SHAPE.exec(message);
  if (!m || m[1] !== action || m[2].toLowerCase() !== owner) return fail(res, 400, 'The signed message does not match this request.');
  const sentAt = Date.parse(m[3]);
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() - sentAt) > WINDOW_MS) return fail(res, 400, 'This signature is too old. Sign again.');
  try {
    if (!(await redis(['GET', `mx:mandate:${owner}`]))) return fail(res, 404, 'No mandate for this wallet.');
    let valid = false;
    try {
      const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL || undefined) });
      valid = Boolean(await client.verifyMessage({ address, message, signature }));
    } catch { valid = false; }
    if (!valid) return fail(res, 401, 'The signature does not match this wallet.');

    const haltKey = `mx:halt:${owner}`;
    const was = JSON.parse((await redis(['GET', haltKey])) || 'null');
    const wantHalted = action === 'halt';
    if (Boolean(was && was.halted) === wantHalted) return res.status(200).json({ ok: true, halted: wantHalted, at: was ? was.at : Date.now(), already: true });

    // The halt flag comes first and on its own: it is what stops the agent and swap building.
    const now = Date.now();
    await redis(['SET', haltKey, JSON.stringify({ halted: wantHalted, at: now, by: 'owner' })]);

    // Then a signed receipt in the wallet's chain, and the agent's open offer is dropped. Best effort: the flag already holds.
    let receipted = false;
    try {
      const lockKey = `mx:lock:${owner}`;
      let locked = null;
      for (let i = 0; i < 4 && locked !== 'OK'; i += 1) {
        locked = await redis(['SET', lockKey, '1', 'NX', 'EX', '25']);
        if (locked !== 'OK') await sleep(700);
      }
      if (locked === 'OK') {
        try {
          const agent = JSON.parse((await redis(['GET', `mx:agent:${owner}`])) || 'null');
          const head = JSON.parse((await redis(['GET', `mx:head:${owner}`])) || 'null');
          const signer = signerFromEnv();
          const rec = {
            seq: head ? head.seq + 1 : 0,
            ts: now,
            kind: action,
            mandateHash: agent?.mandateHash ?? null,
            prevHash: head ? head.hash : ZERO,
            by: 'owner',
          };
          const hash = hashOf(rec);
          const receipt = { ...rec, hash, sig: signHex(signer.privateKey, hash) };
          await redis(['RPUSH', `mx:rcpt:${owner}`, JSON.stringify(receipt)]);
          await redis(['LTRIM', `mx:rcpt:${owner}`, '-200', '-1']);
          await redis(['SET', `mx:head:${owner}`, JSON.stringify({ seq: receipt.seq, hash: receipt.hash })]);
          receipted = true;
          if (agent) {
            const next = { ...agent, halted: wantHalted, offer: wantHalted ? null : agent.offer ?? null, note: wantHalted ? 'Trading is halted. Only you can resume it.' : 'Trading resumed. Your agent checks again soon.' };
            await redis(['SET', `mx:agent:${owner}`, JSON.stringify(next)]);
          }
        } finally {
          await redis(['DEL', lockKey]).catch(() => {});
        }
      }
    } catch { /* the halt flag is already set */ }
    return res.status(200).json({ ok: true, halted: wantHalted, at: now, receipt: receipted });
  } catch (e) {
    return fail(res, 502, 'Could not save that: ' + String(e.message || e));
  }
}
