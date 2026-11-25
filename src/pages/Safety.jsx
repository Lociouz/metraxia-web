import React from 'react';
import { Icon, Link } from '../ui.jsx';
import { CHECKS, CHECK_COUNT } from '../checks.js';
import { describe, useEngineState, useReceipts } from '../data.js';

const PRINCIPLES = [
  ['shieldCheck', 'Block always wins', 'If any check blocks, the trade does not run. An escalation can never override a block, and a check that errors counts as a block.'],
  ['x', 'The agent cannot approve itself', 'The agent proposes. Only code decides, and only your signature releases a trade over your limit.'],
  ['lock', 'Metraxia never holds your funds', 'Trades run through your own smart account. Connecting is read-only and nothing moves without your signature and the limits you set.'],
  ['clock', 'Silence means no', 'An approval request that nobody answers expires as a block, so a trade never waits open.'],
  ['doc', 'Every decision leaves a receipt', 'Each decision is signed and chained to the one before, so a changed or missing receipt is detectable.'],
  ['power', 'One tap kill switch', 'Halt all trading at any time. Only your signature can turn it back on.'],
];

export default function Safety() {
  const { data: rec } = useReceipts();
  const { data: st } = useEngineState();
  const d = describe(rec?.receipts ?? []);
  const halted = st && !st.empty ? st.halted : undefined;
  return (
    <>
      <div className="page-head">
        <div><h1>Safety</h1><p>How Metraxia keeps the agent inside your rules</p></div>
        <span className="badge"><span className="dot" /> {halted === undefined ? 'Status unknown' : halted ? 'Trading halted' : 'Trading active'}</span>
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
            <div><span>Receipts recorded</span><b>{d.count || 0}</b></div>
            <div><span>Latest receipt</span><b style={{ fontSize: 13 }}>{d.lastHash ? d.lastHash.slice(0, 24) + '…' : 'None yet'}</b></div>
            <div><span>Mode</span><b>{st && !st.empty ? (st.paperMode ? 'Paper (simulated fills)' : 'Live') : '—'}</b></div>
            <div><span>Mandate version</span><b>{st && !st.empty && st.mandateVersion !== undefined ? 'v' + st.mandateVersion : '—'}</b></div>
          </div>
          <p className="muted" style={{ marginTop: 12, fontSize: 14, lineHeight: 1.45 }}>Verify a chain yourself with <b>npm run verify</b> in the engine project.</p>
        </div>
      </div>
      <div className="legal">
        <div className="card" id="privacy"><h3>Privacy policy</h3><p>Connecting a wallet shares only your public address. Metraxia does not ask for your seed phrase or private keys, and the receipts shown here contain no personal data.</p></div>
        <div className="card" id="terms"><h3>Terms</h3><p>Tokenized stocks on Base are only available to people in eligible jurisdictions outside the US. Trading stays blocked until you confirm your region.</p></div>
        <div className="card" id="kill-switch"><h3>Not investment advice</h3><p>Metraxia is software that follows rules you set. It does not give investment advice, and any trade can lose money.</p></div>
      </div>
    </>
  );
}
