import React, { useEffect, useState } from 'react';
import { Icon, Link } from '../ui.jsx';
import { CHECKS, CHECK_COUNT } from '../checks.js';

const PRINCIPLES = [
  ['shieldCheck', 'Block always wins', 'If any check blocks, the trade does not run. An escalation can never override a block, and a check that errors counts as a block.'],
  ['x', 'The agent cannot approve itself', 'The agent proposes and code decides. Nothing is swapped until you approve that trade in your wallet.'],
  ['lock', 'Metraxia never holds your funds', 'Swaps go from your own wallet. Connecting is read-only, and nothing moves without your approval and the limits you set.'],
  ['clock', 'Silence means no', 'A suggestion nobody answers expires after 15 minutes and nothing is traded.'],
  ['doc', 'Every decision leaves a receipt', 'Each decision is signed and chained to the one before, so a changed or missing receipt is detectable. You can verify any receipt in the app.'],
  ['power', 'One tap kill switch', 'Halt all trading at any time. Only your signature can turn it back on.'],
];

const SAYS = { AGREE: 'Sources agree', SPLIT: 'Sources differ', HUNG: 'Sources disagree', BLIND: 'Not enough sources' };
const REGIMES = { POLICED: 'Market open', EXTENDED: 'Extended hours', VOID: 'Market closed' };
const pct = (bps) => (bps === null || bps === undefined ? 'n/a' : (bps / 100).toFixed(2) + '%');

function PriceJury() {
  const [live, setLive] = useState(null);
  const [stats, setStats] = useState(null);
  useEffect(() => {
    let on = true;
    fetch('/api/account?op=jury').then((r) => r.json()).then((j) => { if (on && j.ok) setLive(j); }).catch(() => {});
    fetch('/api/account?op=jurystats').then((r) => r.json()).then((j) => { if (on && j.ok) setStats(j); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return (
    <div className="card">
      <h2>Price check, live</h2>
      <p className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>{live ? REGIMES[live.regime] + '. ' : ''}Independent prices are compared before a trade. When there are too few fresh sources, it says so instead of guessing.</p>
      <div className="kv">
        {live ? live.stocks.map((s) => (
          <div key={s.ticker}><span>{s.ticker}</span><b>{SAYS[s.verdict]}{s.dispersionBps !== null ? ` (${pct(s.dispersionBps * 1)})` : ''}</b></div>
        )) : <div><span>Loading</span><b>…</b></div>}
      </div>
      {stats && stats.samples > 0 && (
        <p className="muted" style={{ marginTop: 12, fontSize: 14, lineHeight: 1.45 }}>
          How far the onchain price sits from the reference, measured over {stats.samples} checks: {['POLICED', 'EXTENDED', 'VOID'].filter((r) => stats.byRegime[r].samples > 0).map((r) => `${REGIMES[r].toLowerCase()} typically ${pct(stats.byRegime[r].medianBps)}, 9 in 10 within ${pct(stats.byRegime[r].p90Bps)}`).join('; ')}.
        </p>
      )}
    </div>
  );
}

function KeldrinCard() {
  return (
    <div className="card" id="keldrin">
      <h2>Independent check by keldrin</h2>
      <p className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>Before each buy proposal, Metraxia asks keldrin's Asset Check about the token. keldrin provides data checks with evidence. It does not approve trades.</p>
      <div className="kv">
        <div><span>Token</span><b>Identity and issuance</b></div>
        <div><span>Price</span><b>NAV, freshness, DEX price</b></div>
        <div><span>Market</span><b>Session, liquidity, price gap</b></div>
        <div><span>Upcoming</span><b>Dividends and multiplier</b></div>
      </div>
      <p className="muted" style={{ marginTop: 12, fontSize: 14, lineHeight: 1.45 }}>A failed check blocks the buy. A coming dividend or any review item asks you first. If keldrin cannot check, you decide. Selling is never held back. The answer and its evidence are saved in your signed receipt. This is evidence, not a safety guarantee. <a href="https://usekeldrin.co/docs" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>keldrin docs</a></p>
    </div>
  );
}

export default function Safety() {
  return (
    <>
      <div className="page-head">
        <div><h1>Safety</h1><p>How Metraxia keeps the agent inside your rules</p></div>
        <span className="badge"><Icon name="lock" size={20} /> You approve every swap</span>
      </div>
      <div className="row safety-grid">
        {PRINCIPLES.map(([icon, title, text]) => (
          <div key={title} className="card"><span className="ico"><Icon name={icon} size={22} /></span><h3>{title}</h3><p>{text}</p></div>
        ))}
      </div>
      <div className="row s-wide">
        <div className="card">
          <h2>The {CHECK_COUNT} checks on every trade</h2>
          <ol className="list14">{CHECKS.map(([id, name, text]) => <li key={id}><span><b>{name}.</b> <span className="muted">{text}</span></span></li>)}</ol>
        </div>
        <div className="card">
          <h2>Receipt chain</h2>
          <div className="kv">
            <div><span>Signed with</span><b>Agent key (ed25519)</b></div>
            <div><span>Linked by</span><b>Hash of the receipt before</b></div>
            <div><span>Each receipt shows</span><b>{CHECK_COUNT} checks</b></div>
            <div><span>Where to see yours</span><b>Receipts in the app</b></div>
          </div>
          <p className="muted" style={{ marginTop: 12, fontSize: 14, lineHeight: 1.45 }}>Open any receipt in the app and tap Verify to check its signature.</p>
        </div>
      </div>
      <div className="row s-wide"><KeldrinCard /><PriceJury /></div>
      <div className="legal">
        <div className="card" id="privacy"><h3>Privacy policy</h3><p>What we store and who else is involved. Metraxia never asks for your seed phrase or private keys. <Link to="/legal" style={{ textDecoration: 'underline' }}>Read it</Link></p></div>
        <div className="card" id="terms"><h3>Terms</h3><p>Tokenized stocks on Base are not available to US persons. Trading stays blocked until you confirm your region. <Link to="/legal" style={{ textDecoration: 'underline' }}>Read the terms</Link></p></div>
        <div className="card" id="kill-switch"><h3>Not investment advice</h3><p>Metraxia is software that follows rules you set. It does not give investment advice, and any trade can lose money.</p></div>
      </div>
    </>
  );
}
