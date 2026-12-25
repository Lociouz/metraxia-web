import { randomBytes } from 'node:crypto';

export const config = { maxDuration: 60 };

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const ZERO = '0'.repeat(64);
const WINDOW_MS = 10 * 60 * 1000;
const SHAPE = /^Metraxia (halt|resume)\nOwner: (0x[0-9a-fA-F]{40})\nTime: (\S+)$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (res, code, error) => res.status(code).json({ ok: false, error });
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

async function halt(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  const { redis, storeConfigured } = await import('./_lib/store.js');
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
      const { createPublicClient, http } = await import('viem');
      const { base } = await import('viem/chains');
      const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL || undefined) });
      valid = Boolean(await client.verifyMessage({ address, message, signature }));
    } catch { valid = false; }
    if (!valid) return fail(res, 401, 'The signature does not match this wallet.');
    const haltKey = `mx:halt:${owner}`;
    const was = JSON.parse((await redis(['GET', haltKey])) || 'null');
    const wantHalted = action === 'halt';
    if (Boolean(was && was.halted) === wantHalted) return res.status(200).json({ ok: true, halted: wantHalted, at: was ? was.at : Date.now(), already: true });
    const now = Date.now();
    await redis(['SET', haltKey, JSON.stringify({ halted: wantHalted, at: now, by: 'owner' })]);
    let receipted = false;
    try {
      const { hashOf } = await import('./_lib/agent/canonical.js');
      const { signHex, signerFromEnv } = await import('./_lib/agent/keys.js');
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

async function notify(req, res) {
  res.setHeader('cache-control', 'no-store');
  const { redis, storeConfigured } = await import('./_lib/store.js');
  if (!storeConfigured()) return fail(res, 503, 'storage not configured');
  try {
    if (req.method === 'GET') {
      const a = String(req.query?.address ?? '').toLowerCase();
      if (!ADDR.test(a)) return fail(res, 400, 'bad address');
      return res.status(200).json({ ok: true, linked: Boolean(await redis(['GET', `mx:notify:${a}`])), available: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME) });
    }
    if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
    const { address, action, message, signature } = req.body ?? {};
    if (action !== 'alerts-on' && action !== 'alerts-off') return fail(res, 400, 'bad request');
    const { verifyOwner } = await import('./_lib/ownerSig.js');
    const bad = await verifyOwner({ address, action, message, signature });
    if (bad) return fail(res, bad === 'bad request' ? 400 : 401, bad);
    const owner = String(address).toLowerCase();
    if (action === 'alerts-off') {
      const raw = await redis(['GET', `mx:notify:${owner}`]);
      if (raw) {
        try { await redis(['DEL', `mx:tgchat:${JSON.parse(raw).chatId}`]); } catch { /* ignore */ }
        await redis(['DEL', `mx:notify:${owner}`]);
      }
      return res.status(200).json({ ok: true, linked: false });
    }
    if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_BOT_USERNAME) return fail(res, 503, 'Alerts are not set up on the server yet.');
    const token = randomBytes(12).toString('hex');
    await redis(['SET', `mx:tglink:${token}`, owner, 'EX', '900']);
    return res.status(200).json({ ok: true, link: `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=${token}` });
  } catch (e) {
    return fail(res, 502, 'Could not do that: ' + String(e.message || e));
  }
}

async function telegramHook(req, res) {
  if (req.method !== 'POST') return res.status(200).json({ ok: true });
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
  if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(401).json({ ok: false });
  try {
    const { redis } = await import('./_lib/store.js');
    const { telegram } = await import('./_lib/notify.js');
    const msg = req.body?.message;
    const chatId = msg?.chat?.id;
    const text = String(msg?.text ?? '').trim();
    if (!chatId) return res.status(200).json({ ok: true });
    const start = /^\/start(?:@\w+)?\s+([0-9a-f]{24})$/i.exec(text);
    if (start) {
      const owner = await redis(['GET', `mx:tglink:${start[1].toLowerCase()}`]);
      if (!owner) await telegram('sendMessage', { chat_id: chatId, text: 'This link expired. Turn alerts on again in the Metraxia app.' });
      else {
        await redis(['SET', `mx:notify:${owner}`, JSON.stringify({ chatId, at: Date.now() })]);
        await redis(['SET', `mx:tgchat:${chatId}`, owner]);
        await redis(['DEL', `mx:tglink:${start[1].toLowerCase()}`]);
        await telegram('sendMessage', { chat_id: chatId, text: `Alerts are on for wallet ${short(owner)}. I will message you when your agent suggests a trade. Send /stop to turn them off.` });
      }
    } else if (/^\/stop/i.test(text)) {
      const owner = await redis(['GET', `mx:tgchat:${chatId}`]);
      if (owner) { await redis(['DEL', `mx:notify:${owner}`]); await redis(['DEL', `mx:tgchat:${chatId}`]); }
      await telegram('sendMessage', { chat_id: chatId, text: 'Alerts are off.' });
    } else {
      await telegram('sendMessage', { chat_id: chatId, text: 'This bot sends Metraxia trade alerts. Turn them on in the app: Settings, Alerts.' });
    }
  } catch { /* always answer 200 so Telegram does not retry */ }
  return res.status(200).json({ ok: true });
}

async function profileDelete(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  const { redis, storeConfigured } = await import('./_lib/store.js');
  if (!storeConfigured()) return fail(res, 503, 'storage not configured');
  const { address, action, message, signature } = req.body ?? {};
  if (action !== 'delete') return fail(res, 400, 'bad request');
  const { verifyOwner } = await import('./_lib/ownerSig.js');
  const bad = await verifyOwner({ address, action, message, signature });
  if (bad) return fail(res, bad === 'bad request' ? 400 : 401, bad);
  const owner = String(address).toLowerCase();
  try {
    const raw = await redis(['GET', `mx:notify:${owner}`]);
    if (raw) { try { await redis(['DEL', `mx:tgchat:${JSON.parse(raw).chatId}`]); } catch { /* ignore */ } }
    for (const k of ['mandate', 'agent', 'head', 'rcpt', 'halt', 'notify', 'lock', 'allow']) await redis(['DEL', `mx:${k}:${owner}`]);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, 502, 'Could not delete: ' + String(e.message || e));
  }
}

async function debug(req, res) {
  res.setHeader('cache-control', 'no-store');
  const need = process.env.INGEST_KEY || '';
  if (!need || String(req.query?.key ?? '') !== need) return res.status(401).json({ ok: false, error: 'key required' });
  const env = {
    AGENT_SEED: Boolean(process.env.AGENT_SEED),
    INGEST_KEY: Boolean(process.env.INGEST_KEY),
    BANKR_API_KEY: Boolean(process.env.BANKR_API_KEY),
    storageNames: Object.keys(process.env).filter((k) => /UPSTASH|KV_REST|REST_API/.test(k)),
  };
  let step = 'loading the agent files';
  try {
    const mod = await import('./_lib/agent/run.js');
    step = 'running the agent';
    const r = await mod.runAgent({ only: req.query?.address || null });
    return res.status(200).json({ ok: true, env, wallets: r.wallets, results: r.results });
  } catch (e) {
    return res.status(200).json({ ok: false, env, step, error: String((e && e.message) || e), stack: String((e && e.stack) || '').split('\n').slice(0, 6) });
  }
}

async function observe(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  const { address, side, ticker, amountUsd } = req.body ?? {};
  const amount = Number(amountUsd);
  if (!ADDR.test(String(address)) || (side !== 'buy' && side !== 'sell') || !/^[A-Za-z.]{1,6}$/.test(String(ticker)) || !(amount > 0 && amount <= 1000000)) return fail(res, 400, 'Pick a stock and an amount above 0.');
  try {
    const { redis, storeConfigured } = await import('./_lib/store.js');
    if (!storeConfigured()) return fail(res, 503, 'storage not configured');
    const free = await redis(['SET', `mx:obs:${String(address).toLowerCase()}`, '1', 'NX', 'EX', '5']);
    if (free !== 'OK') return fail(res, 429, 'Wait a few seconds, then check again.');
    const { observeTrade } = await import('./_lib/agent/run.js');
    return res.status(200).json({ ok: true, ...(await observeTrade({ address, side, ticker, amountUsd: amount })) });
  } catch (e) {
    return fail(res, 502, String(e.message || e));
  }
}

async function evidence(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  const hash = String(req.query?.hash ?? '');
  if (!/^[0-9a-f]{64}$/.test(hash)) return fail(res, 400, 'bad hash');
  try {
    const { redis } = await import('./_lib/store.js');
    const text = await redis(['GET', `mx:kld:${hash}`]);
    if (!text) return fail(res, 404, 'This copy is no longer stored. Evidence copies are kept for 30 days.');
    res.setHeader('cache-control', 'public, max-age=86400, immutable');
    res.setHeader('content-type', 'application/json');
    return res.status(200).send(text);
  } catch (e) {
    return fail(res, 502, String(e.message || e));
  }
}

async function juryNow(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 's-maxage=30, stale-while-revalidate=60');
  try {
    const { loadStocks } = await import('./_lib/market.js');
    const { regimeAt, CALENDAR_VERSION } = await import('./_lib/agent/calendar.js');
    const { juryFor } = await import('./_lib/jury.js');
    const { secondPrice } = await import('./_lib/second.js');
    const now = Date.now();
    const regime = regimeAt(now);
    const data = await loadStocks(globalThis.fetch, now);
    const stocks = await Promise.all((data.stocks ?? []).map(async (s) => {
      const second = regime === 'POLICED' ? await secondPrice(s.ticker, now) : { status: 'off' };
      const j = juryFor({ regime, now, token: s, second });
      const gap = s.refPrice > 0 && s.dexPrice > 0 ? Math.round(((s.dexPrice - s.refPrice) / s.refPrice) * 10000) : null;
      return { ticker: s.ticker, verdict: j.verdict, dispersionBps: j.dispersionBps ?? null, jurors: j.jurors, gapToReferenceBps: gap };
    }));
    return res.status(200).json({ ok: true, regime, calendarVersion: CALENDAR_VERSION, stocks });
  } catch (e) {
    res.setHeader('cache-control', 'no-store');
    return fail(res, 502, String(e.message || e));
  }
}

async function juryStats(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 's-maxage=600, stale-while-revalidate=1200');
  try {
    const { readSamples, summarize } = await import('./_lib/evidence.js');
    const samples = await readSamples();
    return res.status(200).json({ ok: true, samples: samples.length, since: samples[0]?.t ?? null, byRegime: summarize(samples) });
  } catch (e) {
    res.setHeader('cache-control', 'no-store');
    return fail(res, 502, String(e.message || e));
  }
}

async function smoke(req, res) {
  res.setHeader('cache-control', 'no-store');
  const need = process.env.INGEST_KEY || '';
  if (!need || String(req.query?.key ?? '') !== need) return res.status(401).json({ ok: false, error: 'key required' });
  const results = [];
  const test = async (name, fn) => {
    try { const detail = await fn(); results.push({ name, pass: true, detail }); }
    catch (e) { results.push({ name, pass: false, detail: String((e && e.message) || e) }); }
  };
  const market = await import('./_lib/market.js');
  await test('Pool candles at minute size', async () => {
    const tokens = await market.loadTokens(globalThis.fetch);
    const addrs = market.pickWatchlist(tokens).map((w) => String(w.token.contract_address).toLowerCase());
    let priced = await market.fetchPriced(addrs);
    if (!Object.keys(priced).length) {
      await new Promise((r) => setTimeout(r, 2500));
      priced = await market.fetchPriced(addrs);
    }
    const a = addrs.find((x) => priced[x]?.poolAddress);
    if (!a) throw new Error(`no pool found (${Object.keys(priced).length} priced). GeckoTerminal may be limiting this host.`);
    const j = await market.getJson(`https://api.geckoterminal.com/api/v2/networks/base/pools/${priced[a].poolAddress}/ohlcv/minute?aggregate=1&limit=5&include_empty_intervals=true`);
    const n = j.data?.attributes?.ohlcv_list?.length ?? 0;
    if (!n) throw new Error('no candles returned');
    return `${n} candles`;
  });
  let stocks = [];
  await test('Base tokenized stocks list', async () => {
    stocks = (await market.loadStocks(globalThis.fetch, Date.now())).stocks ?? [];
    const withAddress = stocks.filter((s) => s.address).length;
    if (withAddress < 5) throw new Error(`only ${withAddress} stocks have a token address`);
    return `${withAddress} stocks with addresses`;
  });
  await test('Pool prices', async () => {
    const n = stocks.filter((s) => s.dexPrice > 0).length;
    if (n < 5) throw new Error(`only ${n} stocks have a pool price`);
    return `${n} stocks with a pool price`;
  });
  await test('Second price source (Finnhub)', async () => {
    if (!process.env.FINNHUB_API_KEY) return 'not set up (optional)';
    const { secondPrice } = await import('./_lib/second.js');
    const s = await secondPrice('AAPL', Date.now() + 61000);
    if (s.status !== 'ok') throw new Error('Finnhub did not answer');
    return `AAPL ${s.price}`;
  });
  await test('Keldrin asset check', async () => {
    const a = stocks.find((s) => s.address)?.address;
    const { keldrinCheck } = await import('./_lib/keldrin.js');
    const k = await keldrinCheck(a, { now: Date.now() + 25000 });
    if (k.status !== 'ok') throw new Error('Keldrin did not answer');
    return `${k.overall}, ${k.counts?.pass ?? 0} passed, ${k.counts?.review ?? 0} to review`;
  });
  await test('Storage read and write', async () => {
    const { redis } = await import('./_lib/store.js');
    await redis(['SET', 'mx:smoke', 'ok', 'EX', '60']);
    if ((await redis(['GET', 'mx:smoke'])) !== 'ok') throw new Error('read back failed');
    await redis(['DEL', 'mx:smoke']);
    return 'ok';
  });
  await test('Agent signing key', async () => {
    const { signerFromEnv } = await import('./_lib/agent/keys.js');
    return 'public key ' + signerFromEnv().publicHex.slice(0, 16) + '…';
  });
  const passed = results.filter((r) => r.pass).length;
  return res.status(200).json({ ok: passed === results.length, passed, total: results.length, results });
}

async function replay(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  const { text, candles, multipliers } = req.body ?? {};
  const tickers = candles && typeof candles === 'object' ? Object.keys(candles) : [];
  if (typeof text !== 'string' || text.length > 4000 || !tickers.length || tickers.length > 8) return fail(res, 400, 'Compile your rules first.');
  const clean = {};
  for (const t of tickers) {
    if (!/^[A-Z.]{1,6}$/.test(t) || !Array.isArray(candles[t]) || candles[t].length > 400) return fail(res, 400, 'Bad price data.');
    clean[t] = candles[t].map((k) => ({ t: Number(k.t), c: Number(k.c) })).filter((k) => Number.isFinite(k.t) && k.c > 0);
  }
  try {
    const { replayMandate } = await import('./_lib/replay.js');
    return res.status(200).json({ ok: true, ...replayMandate({ text, candles: clean, multipliers: multipliers ?? {} }) });
  } catch (e) {
    return fail(res, 400, String(e.message || e));
  }
}

async function verifyReceipt(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') return fail(res, 405, 'method not allowed');
  const { receipt } = req.body ?? {};
  if (!receipt || typeof receipt !== 'object' || typeof receipt.hash !== 'string' || typeof receipt.sig !== 'string') return fail(res, 400, 'This receipt has no signature to check.');
  try {
    const { hashOf } = await import('./_lib/agent/canonical.js');
    const { verifyHex, signerFromEnv } = await import('./_lib/agent/keys.js');
    const { hash, sig, ...body } = receipt;
    return res.status(200).json({ ok: true, hashMatches: hashOf(body) === hash, signatureValid: verifyHex(signerFromEnv().publicKey, hash, sig) });
  } catch (e) {
    return fail(res, 502, 'Could not check it: ' + String(e.message || e));
  }
}

export default async function handler(req, res) {
  const op = String(req.query?.op ?? '');
  if (op === 'halt') return halt(req, res);
  if (op === 'notify') return notify(req, res);
  if (op === 'telegram') return telegramHook(req, res);
  if (op === 'delete') return profileDelete(req, res);
  if (op === 'debug') return debug(req, res);
  if (op === 'observe') return observe(req, res);
  if (op === 'verify') return verifyReceipt(req, res);
  if (op === 'replay') return replay(req, res);
  if (op === 'jury') return juryNow(req, res);
  if (op === 'evidence') return evidence(req, res);
  if (op === 'jurystats') return juryStats(req, res);
  if (op === 'smoke') return smoke(req, res);
  if (op === 'partner') {
    const mod = await import('./_lib/partner.js');
    return mod.partner(req, res);
  }
  return fail(res, 404, 'not found');
}
