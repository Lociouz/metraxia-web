import React, { useState } from 'react';

const day = (t) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
const dollars = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

function rulesOf(compiled) {
  const input = compiled && compiled.ok ? compiled.mandateInput : null;
  if (!input) return [];
  const out = (input.sellRules ?? []).map((r) => ({ symbol: r.symbol, type: r.side, price: r.priceUsd }));
  for (const [address, price] of Object.entries(input.priceFloors ?? {})) {
    const a = input.allowlist.find((x) => x.address === address);
    if (a) out.push({ symbol: a.symbol, type: 'floor', price });
  }
  return out;
}

function replay(rule, candles, multiplier) {
  const up = rule.type === 'take';
  let was = false;
  const hits = [];
  for (const c of candles) {
    const price = (up ? c.h : c.l) / multiplier;
    const hit = up ? price >= rule.price : rule.type === 'stop' ? price <= rule.price : price < rule.price;
    if (hit && !was) hits.push(c.t);
    was = hit;
  }
  if (rule.type === 'floor') {
    const below = candles.filter((c) => c.l / multiplier < rule.price).length;
    return below ? `The price dipped below this floor on ${below} of ${candles.length} days. A sale at those prices would be blocked.` : `The price stayed above this floor on all ${candles.length} days.`;
  }
  return hits.length ? `Would have triggered ${hits.length} time${hits.length > 1 ? 's' : ''}, first on ${day(hits[0])}.` : `Would not have triggered in ${candles.length} days.`;
}

const TITLE = { stop: 'Stop-loss', take: 'Take-profit', floor: 'Price floor' };

export default function Hindsight({ compiled, stocks = [], text = '' }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState({ key: '', rows: [] });
  const [error, setError] = useState('');
  const [whole, setWhole] = useState(null);
  const rules = rulesOf(compiled);
  const key = JSON.stringify(rules);

  const run = async () => {
    setBusy(true); setError('');
    try {
      const data = {};
      for (const symbol of new Set(rules.map((r) => r.symbol))) {
        const res = await fetch(`/api/candles?ticker=${symbol}&tf=1D`);
        const j = await res.json().catch(() => ({}));
        if (!res.ok || !j.ok) throw new Error(j.error || 'Could not load past prices.');
        data[symbol] = j.candles ?? [];
      }
      setDone({
        key,
        rows: rules.map((r) => {
          const candles = data[r.symbol];
          const multiplier = Number(stocks.find((s) => s.ticker === r.symbol)?.multiplier) || 1;
          return { id: r.symbol + r.type, name: `${r.symbol} ${TITLE[r.type].toLowerCase()} at ${dollars(r.price)}`, text: candles.length ? replay(r, candles, multiplier) : 'No past prices for this stock.' };
        }),
      });
    } catch (e) { setError(String(e.message || e)); }
    setBusy(false);
  };

  const names = compiled && compiled.ok ? compiled.mandateInput.allowlist.map((a) => a.symbol) : [];
  const runWhole = async () => {
    setBusy(true); setError(''); setWhole(null);
    try {
      const candles = {};
      for (const n of names) {
        const res = await fetch(`/api/candles?ticker=${n}&tf=1D`);
        const j = await res.json().catch(() => ({}));
        if (!res.ok || !j.ok) throw new Error(j.error || 'Could not load past prices.');
        candles[n] = j.candles ?? [];
      }
      const multipliers = Object.fromEntries(names.map((n) => [n, Number(stocks.find((s) => s.ticker === n)?.multiplier) || 1]));
      const res = await fetch('/api/account?op=replay', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, candles, multipliers }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) throw new Error(j.error || 'Could not replay your rules.');
      setWhole(j);
    } catch (e) { setError(String(e.message || e)); }
    setBusy(false);
  };

  return (
    <div style={{ display: 'grid', gap: 10, textAlign: 'left' }}>
      <b style={{ fontSize: 19 }}>Hindsight</b>
      <small>Try your price rules on up to 90 days of past Base pool prices. It shows when they would have triggered, not profit or loss.</small>
      {!compiled ? <small>Compile your rules first.</small>
        : !rules.length ? <small>Add a price rule, then compile. Example: Sell all AAPL when its price falls to $140.</small>
        : <button type="button" disabled={busy} onClick={run} style={{ height: 46, borderRadius: 16, border: 0, background: '#ffd2b0', color: '#3a0a1b', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>{busy ? 'Reading past prices…' : 'Test on past prices'}</button>}
      {compiled && compiled.ok && names.length > 0 && (
        <button type="button" disabled={busy} onClick={runWhole} style={{ height: 46, borderRadius: 16, border: '1.5px solid #f2a982', background: 'transparent', color: 'inherit', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>{busy ? 'Working…' : 'Replay all my rules'}</button>
      )}
      {error && <p role="alert">{error}</p>}
      {whole && (
        <div role="status">
          <b>Over {whole.days} days, starting with $1,000 of example cash</b>
          <p>{whole.proposals} trades suggested: {whole.allowed} allowed, {whole.asked} would ask you, {whole.blocked} blocked.</p>
          {whole.reasons.map((r) => <p key={r.code}>Blocked {r.count} time{r.count > 1 ? 's' : ''}: {r.message}</p>)}
          <p>Ended with {whole.final.filter((f) => f.pct > 0).map((f) => `${f.name} ${f.pct}%`).join(', ')}.</p>
          <small>Uses daily prices and your portfolio rules. Price disagreement, stale prices, liquidity and fees cannot be replayed. Not a profit estimate.</small>
        </div>
      )}
      {done.key === key && done.rows.map((r) => <p key={r.id}><b>{r.name}</b><br />{r.text}</p>)}
    </div>
  );
}
