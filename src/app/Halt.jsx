import React from 'react';
import './halt.css';
import { money } from '../data.js';

const P = {
  power: <><path d="M12 3v8" /><path d="M6.6 6.8a8 8 0 1 0 10.8 0" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  shield: <><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /></>,
  check: <path d="M6 12.5l4 4 8-9" />,
};
function Ic({ n, size = 22 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;
}
const clock = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** "Halt all trading?" and "Resume trading?" on the laptop. */
export function HaltModal({ app, mode, onClose, onNeedWallet }) {
  const resume = mode === 'resume';
  const busy = app.busy === 'halt';
  const rows = resume
    ? [['Your agent starts checking again', 'It restarts on your signed mandate'], ['Every trade is checked again', 'All 14 checks run on every trade'], ['Nothing happens without you', 'You still tap Swap in your own wallet'], ['Resuming needs your wallet signature', 'So only you can turn it back on']]
    : [['Your agent stops proposing trades', 'Takes effect right away'], ['Open trade offers are cancelled', 'A swap cannot be started from them'], ['Your funds stay in your wallet', 'Nothing is sold automatically'], ['Only you can turn trading back on', 'Resuming needs your wallet signature']];
  const act = async () => {
    if (app.viewOnly) { onNeedWallet(); return; }
    const ok = await app.haltAction(resume ? 'resume' : 'halt');
    if (ok) onClose();
  };
  return (
    <div className="ax-modal" role="dialog" aria-modal="true" aria-label={resume ? 'Resume trading' : 'Halt all trading'} onClick={onClose}>
      <div className="ax-mcard ax-sign" onClick={(e) => e.stopPropagation()}>
        <div className="ax-mhead">
          <span className="ax-mico"><Ic n="power" size={26} /></span>
          <div><h2>{resume ? 'Resume trading?' : 'Halt all trading?'}</h2><p>{resume ? 'Your agent starts proposing trades again' : 'The kill switch stops your agent immediately'}</p></div>
          <button type="button" className="ax-x" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <p className="hl-lab">WHAT HAPPENS</p>
        <ul className="hl-rows">
          {rows.map(([t, s]) => <li key={t}><i><Ic n="check" size={16} /></i><div><b>{t}</b><small>{s}</small></div></li>)}
        </ul>
        <div className="hl-note"><Ic n="lock" size={22} /><p>{resume ? 'Resuming needs your wallet signature, so nobody else can switch your agent back on.' : 'Halting can only make things safer. Only you can resume, and it needs your wallet signature.'}</p></div>
        {app.error && <p className="ax-err" role="alert">{app.error}</p>}
        <button type="button" className="ax-signbtn" disabled={busy} onClick={act}>{busy ? 'Waiting for your wallet…' : app.viewOnly ? 'Connect wallet to continue' : resume ? 'Resume trading' : 'Halt trading now'}</button>
        <div className="ax-sign2"><button type="button" onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  );
}

/** The laptop Home panel while trading is halted. */
export function HaltedMain({ at, value, onResume, busy }) {
  return (
    <>
      <div className="ax-head"><h2>Portfolio</h2><span className="ax-step">Trading halted</span></div>
      <div className="hl-banner">
        <span className="hl-ico"><Ic n="power" size={32} /></span>
        <div><h3>TRADING HALTED</h3><p className="hl-when">{at ? `You halted trading at ${clock(at)}` : 'Trading is halted'}</p></div>
        <p className="hl-txt">Your agent cannot propose trades until you resume.</p>
        <button type="button" className="hl-resume" disabled={busy} onClick={onResume}>{busy ? 'Waiting…' : 'Resume'}</button>
      </div>
      <h3 className="hl-h">What stopped</h3>
      <ul className="hl-stop">
        <li><i>✕</i>Agent proposals<em>Stopped</em></li>
        <li><i>✕</i>Open trade offers<em>Cancelled</em></li>
        <li><i>✕</i>Scheduled rebalance<em>Paused</em></li>
      </ul>
      <p className="hl-safe"><Ic n="shield" size={20} />Your funds are safe in your wallet. {value > 0 ? `Portfolio ${money(value)}.` : 'Nothing is sold automatically.'}</p>
    </>
  );
}
