import { createHash, randomBytes } from 'node:crypto';

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const PARTNER = /^[a-z][a-z-]{1,30}$/;
const TICKER = /^[A-Za-z.]{1,6}$/;
const ZERO = '0'.repeat(64);
const PER_MINUTE = 30;
const PER_DAY = 1000;
const KEEP_SECONDS = String(90 * 24 * 60 * 60);
const VALID_MS = 60 * 1000;
const DECISION = { approve: 'ALLOW', escalate: 'ASK', block: 'BLOCK' };

const fail = (res, code, error) => res.status(code).json({ ok: false, error });
const sha = (text) => createHash('sha256').update(text).digest('hex');
const parse = (raw) => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };

function isAdmin(req) {
  const need = process.env.INGEST_KEY || '';
  return Boolean(need) && String(req.query?.admin ?? '') === need;
}

// The last few keys stay valid, so a browser loading the key link twice cannot cancel the key on screen.
const KEYS_KEPT = 5;
const hashList = (raw) => (!raw ? [] : raw.startsWith('[') ? parse(raw) ?? [] : [raw]);

async function newKey(req, res, redis) {
  if (!isAdmin(req)) return fail(res, 401, 'admin key required');
  const partner = String(req.query?.partner ?? '');
  if (!PARTNER.test(partner)) return fail(res, 400, 'partner must be small letters and hyphens only');
  const key = 'mxp_' + randomBytes(24).toString('hex');
  const hashes = [...hashList(await redis(['GET', `mx:pkeyof:${partner}`])), sha(key)];
  await redis(['SET', `mx:pkey:${sha(key)}`, partner]);
  while (hashes.length > KEYS_KEPT) await redis(['DEL', `mx:pkey:${hashes.shift()}`]);
  await redis(['SET', `mx:pkeyof:${partner}`, JSON.stringify(hashes)]);
  return res.status(200).json({ ok: true, partner, key, note: 'Copy this key now. It is not shown again.' });
}

async function dropKey(req, res, redis) {
  if (!isAdmin(req)) return fail(res, 401, 'admin key required');
  const partner = String(req.query?.partner ?? '');
  if (!PARTNER.test(partner)) return fail(res, 400, 'bad partner');
  const hashes = hashList(await redis(['GET', `mx:pkeyof:${partner}`]));
  for (const h of hashes) await redis(['DEL', `mx:pkey:${h}`]);
  await redis(['DEL', `mx:pkeyof:${partner}`]);
  return res.status(200).json({ ok: true, partner, removed: hashes.length > 0 });
}

async function partnerFrom(req, redis) {
  const header = String(req.headers?.authorization ?? '');
  if (!header) return { problem: 'No key reached the server.' };
  const at = header.toLowerCase().indexOf('mxp_');
  if (at < 0) return { problem: 'The key must start with mxp_.' };
  const hex = (/^[0-9a-f]*/.exec(header.slice(at + 4).toLowerCase()) || [''])[0];
  if (hex.length !== 48) return { problem: `The key is not whole: ${hex.length} characters after mxp_, it needs 48.` };
  const id = await redis(['GET', `mx:pkey:${sha('mxp_' + hex)}`]);
  return id ? { id } : { problem: 'The key is whole, but the server has no partner for it.' };
}

async function overLimit(redis, partner, now) {
  const windows = [
    [`mx:prate:${partner}:m:${Math.floor(now / 60000)}`, PER_MINUTE, '120'],
    [`mx:prate:${partner}:d:${Math.floor(now / 86400000)}`, PER_DAY, '172800'],
  ];
  for (const [key, max, ttl] of windows) {
    const n = Number(await redis(['INCR', key]));
    if (n === 1) await redis(['EXPIRE', key, ttl]);
    if (n > max) return true;
  }
  return false;
}

async function consent(req, res, redis, on) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  const { address, partnerId, message, signature } = req.body ?? {};
  if (!ADDR.test(String(address)) || !PARTNER.test(String(partnerId))) return fail(res, 400, 'bad request');
  const owner = String(address).toLowerCase();
  if ((await redis(['SET', `mx:pconsent:${owner}`, '1', 'NX', 'EX', '5'])) !== 'OK') return fail(res, 429, 'Wait a few seconds, then try again.');
  if (on && !(await redis(['GET', `mx:pkeyof:${partnerId}`]))) return fail(res, 404, 'No partner with that name.');
  if (on && !(await redis(['GET', `mx:mandate:${owner}`]))) return fail(res, 404, 'This wallet has no Metraxia mandate yet.');
  const action = `${on ? 'allow' : 'revoke'}-${partnerId}`;
  const { verifyOwner } = await import('./ownerSig.js');
  const bad = await verifyOwner({ address, action, message, signature });
  if (bad) return fail(res, bad === 'bad request' ? 400 : 401, bad);
  const signedAt = Date.parse(String(message).split('Time: ')[1]);
  const all = parse(await redis(['GET', `mx:allow:${owner}`])) ?? {};
  if (all[partnerId] && signedAt <= all[partnerId].at) return fail(res, 400, 'This signature was already used. Sign again.');
  all[partnerId] = { on, at: signedAt };
  await redis(['SET', `mx:allow:${owner}`, JSON.stringify(all)]);
  return res.status(200).json({ ok: true, partnerId, allowed: on });
}

async function check(req, res, redis, partner) {
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  const { wallet, side, ticker, amountUsd, reference } = req.body ?? {};
  const amount = Number(amountUsd);
  if (!ADDR.test(String(wallet)) || (side !== 'buy' && side !== 'sell') || !TICKER.test(String(ticker)) || !(amount > 0 && amount <= 1000000)) {
    return fail(res, 400, 'Send wallet, side (buy or sell), ticker and amountUsd above 0.');
  }
  if (reference !== undefined && (typeof reference !== 'string' || reference.length > 80)) return fail(res, 400, 'reference must be text of 80 characters or fewer');
  const owner = String(wallet).toLowerCase();
  const all = parse(await redis(['GET', `mx:allow:${owner}`])) ?? {};
  if (!all[partner]?.on) return fail(res, 403, 'The owner of this wallet has not allowed your product.');
  const lockKey = `mx:plock:${partner}:${owner}`;
  if ((await redis(['SET', lockKey, '1', 'NX', 'EX', '30'])) !== 'OK') return fail(res, 429, 'A check for this wallet is already running.');
  try {
    const { prepareTrade } = await import('./agent/run.js');
    const { evaluate } = await import('./agent/engine.js');
    const { hashOf } = await import('./agent/canonical.js');
    const { signHex, signerFromEnv } = await import('./agent/keys.js');
    const p = await prepareTrade({ address: owner, ticker, amountUsd: amount });
    const proposal = { id: 'partner-' + randomBytes(8).toString('hex'), side, token: p.stock.address, amountUsd: amount };
    const d = evaluate({ mandate: p.mandate, proposal, state: p.state, halted: p.halted });
    const headKey = `mx:phead:${partner}:${owner}`;
    const head = parse(await redis(['GET', headKey]));
    const signer = signerFromEnv();
    const body = JSON.parse(JSON.stringify({
      seq: head ? head.seq + 1 : 0,
      ts: p.now,
      kind: 'partner_check',
      partner,
      reference: reference ?? null,
      wallet: owner,
      mandateVersion: p.mandate.version,
      mandateHash: p.mandate.hash,
      prevHash: head ? head.hash : ZERO,
      proposalId: proposal.id,
      decision: DECISION[d.verdict] ?? 'BLOCK',
      validUntil: p.now + VALID_MS,
      verdict: d.verdict,
      reasons: d.reasons.map(({ check: id, code, message }) => ({ check: id, code, message })),
      checks: d.checks,
      coverage: d.coverage,
      inputs: d.inputs,
      trade: { side, token: proposal.token, symbol: p.stock.ticker, amountUsd: amount },
    }));
    const hash = hashOf(body);
    const receipt = { ...body, hash, sig: signHex(signer.privateKey, hash) };
    await redis(['SET', `mx:prcpt:${hash}`, JSON.stringify(receipt), 'EX', KEEP_SECONDS]);
    await redis(['SET', headKey, JSON.stringify({ seq: receipt.seq, hash }), 'EX', KEEP_SECONDS]);
    return res.status(200).json({
      ok: true,
      decision: body.decision,
      reasons: body.reasons.map((r) => r.message),
      validUntil: body.validUntil,
      signerPublicKey: signer.publicHex,
      receipt,
    });
  } catch (e) {
    return fail(res, 502, String(e.message || e));
  } finally {
    await redis(['DEL', lockKey]).catch(() => {});
  }
}

async function getReceipt(req, res, redis, partner) {
  const hash = String(req.query?.hash ?? '');
  if (!/^[0-9a-f]{64}$/.test(hash)) return fail(res, 400, 'bad hash');
  const receipt = parse(await redis(['GET', `mx:prcpt:${hash}`]));
  if (!receipt || receipt.partner !== partner) return fail(res, 404, 'No receipt with that hash.');
  return res.status(200).json({ ok: true, receipt });
}

export async function partner(req, res) {
  res.setHeader('cache-control', 'no-store');
  try {
    const { redis, storeConfigured } = await import('./store.js');
    if (!storeConfigured()) return fail(res, 503, 'storage not configured');
    const action = String(req.query?.action ?? '');
    if (action === 'newkey') return await newKey(req, res, redis);
    if (action === 'dropkey') return await dropKey(req, res, redis);
    if (action === 'allow') return await consent(req, res, redis, true);
    if (action === 'revoke') return await consent(req, res, redis, false);
    if (action !== 'check' && action !== 'receipt') return fail(res, 404, 'not found');
    const { id, problem } = await partnerFrom(req, redis);
    if (!id) return fail(res, 401, problem);
    if (await overLimit(redis, id, Date.now())) return fail(res, 429, 'Rate limit reached. Try again later.');
    if (action === 'check') return await check(req, res, redis, id);
    return await getReceipt(req, res, redis, id);
  } catch (e) {
    return fail(res, 502, String(e.message || e));
  }
}
