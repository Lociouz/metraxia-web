import React, { useState } from 'react';
import './receipts.css';
import { Mark } from '../ui.jsx';
import { ago, money } from '../data.js';

const copy = (t) => { try { navigator.clipboard.writeText(t); } catch (e) { /* ignore */ } };
const when = (ts) => { const a = ago(ts); return !a || a === 'Now' ? 'just now' : a + ' ago'; };
const clock = (ts) => (ts ? new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
export const short = (h) => { const s = String(h ?? ''); return s.length > 22 ? s.slice(0, 10) + '…' + s.slice(-8) : s || '—'; };

const LABELS = {
  halt: 'Halt state', jurisdiction: 'Jurisdiction gate', allowlist: 'Asset allowlist', funds: 'Funds available', token_state: 'Corporate action, pause',
  reference_staleness: 'Reference staleness', deviation: 'Market vs reference gap', off_hours_size: 'Off-hours size', liquidity: 'Liquidity, slippage',
  position_cap: 'Position cap', price_floor: 'Price floor', trade_limit: 'Trade limit', rebalance_cooldown: 'Rebalance cooldown', approval_threshold: 'Owner rules',
};
const pretty = (id) => LABELS[id] ?? String(id ?? 'Check').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Reads one check from a receipt whatever shape it was saved in. Unknown results show a dash, never a guess. */
function readCheck(c, i) {
  if (typeof c === 'string') return { key: c + i, name: pretty(c), res: 'none', msg: '' };
  const id = c.id ?? c.name ?? c.check ?? c.key;
  let res = 'none';
  const flag = c.ok ?? c.pass ?? c.passed;
  if (typeof flag === 'boolean') res = flag ? 'pass' : 'fail';
  else {
    const s = String(c.status ?? c.result ?? c.verdict ?? '').toLowerCase();
    if (['pass', 'ok', 'approve', 'passed'].includes(s)) res = 'pass';
    else if (['fail', 'block', 'blocked', 'failed'].includes(s)) res = 'fail';
    else if (['escalate', 'ask'].includes(s)) res = 'ask';
  }
  return { key: String(id ?? i) + i, name: pretty(id), res, msg: c.message ?? c.reason ?? c.detail ?? c.note ?? '' };
}
export const readChecks = (r) => {
  if (!Array.isArray(r.checks)) return [];
  const why = {};
  for (const x of r.coverage?.notApplicable ?? []) why[x.id] = 'Did not apply: ' + x.why;
  for (const x of r.coverage?.notRun ?? []) why[x.id] = 'Skipped: ' + x.why;
  return r.checks.map((c, i) => { const out = readCheck(c, i); return why[c?.id] ? { ...out, msg: why[c.id] } : out; });
};
const keldrinLine = (r) => {
  const k = r.inputs?.token?.keldrin;
  if (!k || k.status !== 'ok') return '';
  const c = k.counts || {};
  return `Keldrin check: ${String(k.overall || '').replace(/_/g, ' ')}. ${c.pass ?? 0} passed, ${c.review ?? 0} to review, ${c.fail ?? 0} failed, ${c.unknown ?? 0} unknown. Evidence ${String(k.digest || '').slice(0, 12)}…`;
};
const coverageLine = (r) => {
  const c = r.coverage;
  if (!c) return '';
  return `${c.ran.length} protections ran, ${c.notApplicable.length} did not apply, ${c.notRun.length} were skipped`;
};

export const statusWord = (it) => (it.status === 'Swapped' ? 'Executed' : it.waiting ? 'Needs you' : it.status === 'Escalated' ? 'Asked you' : it.status);
const KIND = { decision: 'Decision', release: 'Release', release_blocked: 'Blocked release', execution: 'Swap' };
export const titleOf = (it) => `${KIND[it.r.kind] ?? 'Receipt'} #${String(it.r.seq ?? 0).padStart(4, '0')}`;
const byLine = (it) => {
  const t = clock(it.r.ts);
  return it.r.kind === 'execution' ? `Swapped from your wallet, ${t}` : it.r.kind === 'release' ? `Released by your signature, ${t}` : it.r.kind === 'release_blocked' ? `Release blocked, ${t}` : `Checked by your agent, ${t}`;
};
const linkText = (r, all) => {
  if (typeof r.seq !== 'number') return '';
  if (r.seq === 0) return 'First receipt in this chain';
  const prev = all.find((x) => x.seq === r.seq - 1);
  return prev ? (prev.hash === r.prevHash ? `Links to receipt ${prev.seq}` : `Does not match receipt ${prev.seq}`) : `Receipt ${r.seq - 1} is not loaded here`;
};

/** The "Inputs read" rows for a receipt: only values the receipt really holds. */
export function inputsOf(r) {
  const t = r.inputs?.token ?? {};
  const rows = [];
  if (r.mandateHash) rows.push(['doc', 'Mandate', short(r.mandateHash)]);
  if (Number.isFinite(Number(t.multiplier))) rows.push(['pulse', 'Multiplier', Number(t.multiplier).toFixed(4) + 'x']);
  if (Number.isFinite(Number(t.refPrice))) rows.push(['shield', 'Reference price', money(Number(t.refPrice))]);
  if (Number.isFinite(Number(r.inputs?.portfolioTotalUsd))) rows.push(['shieldCheck', 'Portfolio', money(Number(r.inputs.portfolioTotalUsd))]);
  if (r.ts) rows.push(['key', 'Read at', new Date(r.ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })]);
  return rows;
}

const FILTERS = [['All', () => true], ['Approved', (i) => i.status === 'Approved'], ['Blocked', (i) => i.status === 'Blocked'], ['Needs you', (i) => i.waiting], ['Executed', (i) => i.status === 'Swapped']];
const useFilter = (items) => {
  const [filter, setFilter] = useState('All');
  const pick = FILTERS.find((f) => f[0] === filter) || FILTERS[0];
  return { filter, setFilter, shown: items.filter(pick[1]) };
};
const summaryOf = (checks) => {
  const pass = checks.filter((c) => c.res === 'pass').length;
  const fail = checks.filter((c) => c.res === 'fail').length;
  const ask = checks.filter((c) => c.res === 'ask').length;
  return `${checks.length} checks, ${pass} passed${fail ? ', ' + fail + ' failed' : ', none failed'}${ask ? ', ' + ask + ' asked you' : ''}`;
};

function Verify({ r, className }) {
  const [state, setState] = useState({ hash: '', text: '' });
  const text = state.hash === r.hash ? state.text : '';
  const run = async () => {
    const set = (t) => setState({ hash: r.hash, text: t });
    set('Checking…');
    try {
      const res = await fetch('/api/account?op=verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ receipt: r }) });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error(j.error);
      set(j.hashMatches && j.signatureValid ? 'Signature valid' : !j.hashMatches ? 'Does not match its hash' : 'Signature not valid');
    } catch (e) { set('Could not check'); }
  };
  return <button type="button" className={className} onClick={run}>{text || 'Verify'}</button>;
}

/* ---------- laptop: matches the Decision screen in the app design ---------- */
function Compact({ items, all, open, setOpen }) {
  const { filter, setFilter, shown } = useFilter(items);
  const sel = open ? items.find((i) => i.r.hash === open) : null;
  if (sel) {
    const r = sel.r;
    const checks = readChecks(r);
    const reasons = Array.isArray(r.reasons) ? r.reasons.map((x) => x && x.message).filter(Boolean) : [];
    return (
      <>
        <div className="ax-head rx-chead">
          <button type="button" className="rx-crumb" aria-label="Back to all receipts" onClick={() => setOpen(null)}>‹</button>
          <h2>{titleOf(sel)}</h2>
          <span className="ax-step"><i className="ax-dot" />{statusWord(sel)}</span>
        </div>
        <div className="rx-trade">
          <span className="logo-badge">{sel.ticker ? <Mark ticker={sel.ticker} size={28} /> : null}</span>
          <div><b>{sel.what}</b><small>{byLine(sel)}</small></div>
        </div>
        {checks.length > 0 ? (
          <>
            <div className="rx-clab"><span>CHECKS, IN ORDER</span><em>{coverageLine(r) || summaryOf(checks)}{r.inputs?.token?.keldrin?.status === 'ok' ? ' · Keldrin: ' + String(r.inputs.token.keldrin.overall || '').replace(/_/g, ' ') : ''}</em></div>
            <ul className="rx-cgrid">
              {checks.map((c) => (
                <li key={c.key}>
                  <i className={'rx-ci ' + c.res} />
                  <span><b>{c.name}</b><small>{c.msg || (c.res === 'pass' ? 'Passed' : c.res === 'fail' ? 'Failed' : c.res === 'ask' ? 'Asked you' : '')}</small></span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="rx-txbox">
            <b>{r.kind === 'execution' ? 'Swapped on Base' : 'No checks on this receipt'}</b>
            <p>{r.kind === 'execution' ? 'This swap went from your own wallet. The transaction is on Basescan.' : (reasons[0] || 'It records a signed step in your agent\'s chain.')}</p>
            {r.txHash && <div className="rx-txrow"><small>Transaction</small><code>{short(r.txHash)}</code><button type="button" className="rx-pill" onClick={() => copy(r.txHash)}>Copy</button></div>}
          </div>
        )}
        {checks.length > 0 && reasons.length > 0 && sel.status !== 'Approved' && <p className="rx-why">{reasons[0]}</p>}
        <div className="rx-hash">
          <div><small>Receipt hash</small><code>{short(r.hash)}</code><em>{linkText(r, all)}</em></div>
          <button type="button" className="rx-pill" onClick={() => copy(r.hash)}>Copy hash</button>
          <button type="button" className="rx-pill ghost" onClick={() => copy(r.sig)}>Copy signature</button>
          <Verify r={r} className="rx-pill" />
        </div>
      </>
    );
  }
  return (
    <>
      <div className="ax-head"><h2>Receipts</h2><span className="ax-step">{items.length ? `${items.length} signed` : 'None yet'}</span></div>
      {items.length > 0 && (
        <div className="rx-chips" role="group" aria-label="Filter receipts">
          {FILTERS.map(([name, fn]) => <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name} {items.filter(fn).length}</button>)}
        </div>
      )}
      {items.length === 0 ? (
        <div className="ax-empty"><div><b>No receipts yet</b><p>When your agent checks a trade, the signed receipt appears here. Nothing is made up.</p></div></div>
      ) : shown.length === 0 ? (
        <div className="ax-empty"><div><b>Nothing here</b><p>No receipts match this filter.</p></div></div>
      ) : (
        <div className="rx-rows">
          {shown.map((it) => (
            <button key={it.r.hash} type="button" className="rx-row" onClick={() => setOpen(it.r.hash)}>
              <span className="logo-badge">{it.ticker ? <Mark ticker={it.ticker} size={26} /> : null}</span>
              <b>{it.what}<small>{titleOf(it)}, {when(it.ts)}</small></b>
              <span className={'ax-chg' + (it.status === 'Blocked' ? ' dn' : '')}>{statusWord(it)}</span>
              <span className="rx-go">›</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/* ---------- phone and tablet ---------- */
function PhoneDetail({ it, all, onClose }) {
  const r = it.r;
  const checks = readChecks(r);
  const reasons = Array.isArray(r.reasons) ? r.reasons.map((x) => x && x.message).filter(Boolean) : [];
  return (
    <div className="rx-detail">
      <button type="button" className="rx-back" onClick={onClose}>‹ All receipts</button>
      <div className="rx-dh">
        <span className="rx-logo">{it.ticker ? <Mark ticker={it.ticker} size={26} /> : null}</span>
        <div><h3>{titleOf(it)}</h3><p>{it.what}</p></div>
        <span className={'rx-badge ' + (it.waiting ? 'wait' : it.status === 'Blocked' ? 'no' : 'ok')}>{statusWord(it)}</span>
      </div>
      <p className="rx-time">{byLine(it)}  ·  {r.ts ? new Date(r.ts).toLocaleDateString() : ''}</p>
      {r.txHash && (
        <div className="rx-box">
          <div className="rx-kv"><span>Transaction</span><code onClick={() => copy(r.txHash)}>{short(r.txHash)}</code></div>
          <button type="button" className="rx-btn" onClick={() => window.open('https://basescan.org/tx/' + r.txHash, '_blank', 'noopener')}>View on Basescan</button>
        </div>
      )}
      {reasons.length > 0 && <div className="rx-box"><h4>Why</h4>{reasons.map((m, i) => <p key={i} className="rx-reason">{m}</p>)}</div>}
      {checks.length > 0 && (
        <div className="rx-box">
          <h4>Checks, in order</h4>
          <p className="rx-fine">{coverageLine(r) || summaryOf(checks)}</p>
          {keldrinLine(r) && <p className="rx-fine">{keldrinLine(r)}</p>}
          <ul className="rx-checks">
            {checks.map((c) => (
              <li key={c.key} className={c.res}><i /><span>{c.name}{c.msg ? <small>{c.msg}</small> : null}</span><em>{c.res === 'pass' ? 'Passed' : c.res === 'fail' ? 'Failed' : c.res === 'ask' ? 'Asked you' : '—'}</em></li>
            ))}
          </ul>
        </div>
      )}
      <div className="rx-box">
        <h4>Proof</h4>
        <div className="rx-kv"><span>Receipt hash</span><code onClick={() => copy(r.hash)}>{short(r.hash)}</code></div>
        <div className="rx-kv"><span>Signature</span><code onClick={() => copy(r.sig)}>{short(r.sig)}</code></div>
        <div className="rx-kv"><span>Previous receipt</span><code onClick={() => copy(r.prevHash)}>{short(r.prevHash)}</code></div>
        <div className="rx-kv"><span>Chain link</span><b>{linkText(r, all)}</b></div>
        {inputsOf(r).map(([ic, label, value]) => <div key={label} className="rx-kv"><span>{label}</span><b>{value}</b></div>)}
        <Verify r={r} className="rx-btn" />
        <button type="button" className="rx-btn ghost" onClick={() => copy(JSON.stringify(r, null, 2))}>Copy full receipt</button>
        <p className="rx-fine">Each receipt is signed by your agent and carries the hash of the one before it. Tap any value to copy it.</p>
      </div>
    </div>
  );
}

function PhoneList({ items, all, onBack, open, setOpen }) {
  const { filter, setFilter, shown } = useFilter(items);
  const sel = open ? items.find((i) => i.r.hash === open) : null;
  return (
    <div className="rx">
      {sel ? <PhoneDetail it={sel} all={all} onClose={() => setOpen(null)} /> : (
        <>
          <div className="rx-head">
            <div><h2>Receipts</h2><p>{items.length ? `${items.length} signed decision${items.length === 1 ? '' : 's'}. Tap one to see its checks and signature.` : 'Every decision your agent makes is signed and kept here.'}</p></div>
            {onBack && <button type="button" className="rx-btn ghost" onClick={onBack}>Back</button>}
          </div>
          {items.length > 0 && (
            <div className="rx-filters" role="group" aria-label="Filter receipts">
              {FILTERS.map(([name, fn]) => <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}<em>{items.filter(fn).length}</em></button>)}
            </div>
          )}
          {items.length === 0 ? (
            <div className="rx-empty"><b>No receipts yet</b><p>When your agent checks a trade, the signed receipt appears here. Nothing is made up.</p></div>
          ) : shown.length === 0 ? (
            <div className="rx-empty"><b>Nothing here</b><p>No receipts match this filter.</p></div>
          ) : (
            <ul className="rx-list">
              {shown.map((it) => (
                <li key={it.r.hash}>
                  <button type="button" onClick={() => setOpen(it.r.hash)}>
                    <span className={'rx-dot ' + (it.waiting ? 'wait' : it.status === 'Blocked' ? 'no' : 'ok')} />
                    <span className="rx-main"><b>{it.what}</b><small>{titleOf(it)}  ·  {statusWord(it)}</small></span>
                    <time>{when(it.ts)}</time>
                    <span className="rx-go">›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** The Receipts screen. `compact` is the laptop layout, which the app shell controls through open and setOpen. */
export default function Receipts({ items = [], all = [], onBack, compact = false, open, setOpen }) {
  const [mine, setMine] = useState(null);
  const o = open !== undefined ? open : mine;
  const so = setOpen || setMine;
  return compact ? <Compact items={items} all={all} open={o} setOpen={so} /> : <PhoneList items={items} all={all} onBack={onBack} open={o} setOpen={so} />;
}
