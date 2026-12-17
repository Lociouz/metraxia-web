import React from 'react';
import { Icon, Link } from '../ui.jsx';
import { CHECK_COUNT } from '../checks.js';

const STEPS = [
  ['doc', 'Write your mandate', 'Say your rules in plain English. Metraxia shows them back as structured rules, and nothing is active until you confirm.'],
  ['sparkle', 'Agent proposes', 'It reads your wallet and live prices, then proposes small trades toward your target mix, each with a reason.'],
  ['shieldCheck', 'Safety checks', `Plain code, not an AI model, runs ${CHECK_COUNT} checks. Block always wins, and it fails closed.`],
  ['doc', 'You approve, signed receipt', 'You approve each swap in your own wallet. Every decision gets a signed receipt you can verify.'],
];
const CHECKS = [
  ['check', 'Real tokens only', 'Trades only use token addresses you allowed'],
  ['percent', 'Multiplier-aware caps', 'Position limits stay true after splits and dividends'],
  ['clock', 'Corporate actions', 'Paused while a split or dividend is in progress'],
  ['gauge', 'Fresh prices', 'Stale reference prices are caught, even off-hours'],
  ['candles', 'Price gap', 'Blocks trades when market and reference prices drift apart'],
  ['drop', 'Pool depth', 'Order size is checked against liquidity and slippage'],
];
const CONTROL = [
  ['pulse', 'Your approval on every swap', 'Nothing is swapped until you approve that exact trade'],
  ['x', 'The agent cannot approve itself', 'It can propose, but never sign or release a trade'],
  ['clock', 'Silence means no', 'A suggestion nobody answers expires and nothing trades'],
  ['power', 'One tap kill switch', 'Halt all trading at any time'],
];

export default function HowItWorks() {
  return (
    <>
      <div className="page-head">
        <div><h1>How Metraxia works</h1><p>One pipeline, from your rules to a signed receipt for every trade</p></div>
        <span className="badge"><Icon name="shield" size={20} /> Nothing runs until you confirm</span>
      </div>
      <div className="row steps">
        {STEPS.map(([icon, title, text], i) => (
          <div key={title} className="card step"><div className="step-top"><span className="ico"><Icon name={icon} size={24} /></span><span className="num">{i + 1}</span></div><h3>{title}</h3><p>{text}</p></div>
        ))}
      </div>
      <div className="row how-grid">
        <div className="card">
          <h2>What it checks</h2>
          <div className="checks-grid">
            {CHECKS.map(([icon, title, text]) => (
              <div key={title} className="check"><span className="ico"><Icon name={icon} size={22} /></span><div><h4>{title}</h4><p>{text}</p></div></div>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 12, fontSize: 14 }}>Every trade goes through all {CHECK_COUNT} checks. Each one runs or is marked as not applicable. <Link to="/safety" style={{ textDecoration: 'underline' }}>See the full list</Link></p>
        </div>
        <div className="card control">
          <h2>You stay in control</h2>
          <div className="stack">
            {CONTROL.map(([icon, title, text]) => (
              <div key={title} className="check"><span className="ico dark"><Icon name={icon} size={22} /></span><div><h4>{title}</h4><p>{text}</p></div></div>
            ))}
          </div>
        </div>
      </div>
      <div className="card see">
        <div><h2>See it working</h2><p className="muted" style={{ marginTop: 2, fontSize: 15.5 }}>Launch the app to watch trades get checked live</p></div>
        <Link to="/app" className="peach">Launch app <Icon name="arrowUR" size={22} stroke={2.2} /></Link>
      </div>
    </>
  );
}
