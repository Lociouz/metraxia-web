import React, { useState } from 'react';

const WORDS = { approve: 'Would be allowed', escalate: 'Would ask you first', block: 'Would be blocked' };
const field = { height: 46, padding: '0 14px', borderRadius: 16, border: '1.5px solid #f2a982', background: '#36091a', color: '#ffd9c0', fontSize: 16, minWidth: 0 };

const LOG = 'mx-observe-log';
const readLog = () => { try { return JSON.parse(localStorage.getItem(LOG)) || []; } catch { return []; } };
const writeLog = (list) => { try { localStorage.setItem(LOG, JSON.stringify(list.slice(-50))); } catch { /* storage may be blocked */ } };

export default function CheckTrade({ address, stocks = [] }) {
  const [side, setSide] = useState('buy');
  const [ticker, setTicker] = useState('AAPL');
  const [amount, setAmount] = useState('10');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [log, setLog] = useState(readLog);
  const [mark, setMark] = useState(false);
  const tickers = stocks.length ? stocks.map((s) => s.ticker) : ['AAPL'];
  const change = (set) => (e) => { set(e.target.value); setResult(null); setError(''); };

  const check = async () => {
    setBusy(true); setResult(null); setError('');
    try {
      const r = await fetch('/api/account?op=observe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address, side, ticker, amountUsd: Number(amount) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'Could not check that right now.');
      setResult(j);
      setMark(false);
      const next = [...readLog(), { at: Date.now(), side, ticker, amount: Number(amount), verdict: j.verdict, wrong: false }];
      writeLog(next);
      setLog(next.slice(-50));
    } catch (e) { setError(String(e.message || e)); }
    setBusy(false);
  };

  return (
    <div style={{ display: 'grid', gap: 10, textAlign: 'left' }}>
      <b style={{ fontSize: 19 }}>Check a trade</b>
      <small>Observe mode. See what your rules would do. Nothing is traded or saved.</small>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        <select aria-label="Buy or sell" style={field} value={side} onChange={change(setSide)}><option value="buy">Buy</option><option value="sell">Sell</option></select>
        <select aria-label="Stock" style={field} value={ticker} onChange={change(setTicker)}>{tickers.map((t) => <option key={t} value={t}>{t}</option>)}</select>
        <input aria-label="Amount in dollars" style={field} inputMode="decimal" value={amount} onChange={change(setAmount)} />
      </div>
      <button type="button" disabled={busy || !(Number(amount) > 0)} onClick={check} style={{ ...field, background: '#ffd2b0', color: '#3a0a1b', fontWeight: 700, cursor: 'pointer' }}>{busy ? 'Checking…' : 'Check'}</button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status">
          <b>{WORDS[result.verdict]}</b>
          {result.reasons.map((m) => <p key={m}>{m}</p>)}
          <button type="button" style={{ ...field, height: 38, background: 'transparent', color: 'inherit', cursor: 'pointer' }} onClick={() => { const list = readLog(); const i = list.length - 1; if (i >= 0) { list[i].wrong = !mark; writeLog(list); setLog(list); setMark(!mark); } }}>{mark ? 'Marked as wrong' : 'This looks wrong'}</button>
          <small>{result.coverage.ran.length} protections ran, {result.coverage.notApplicable.length} did not apply, {result.coverage.notRun.length} could not run.</small>
        </div>
      )}
      {log.length > 0 && <small>Your last {log.length} checks: {log.filter((l) => l.verdict === 'approve').length} allowed, {log.filter((l) => l.verdict === 'escalate').length} would ask you, {log.filter((l) => l.verdict === 'block').length} blocked, {log.filter((l) => l.wrong).length} marked wrong.</small>}
    </div>
  );
}
