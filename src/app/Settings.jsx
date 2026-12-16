import React, { useEffect, useRef, useState } from 'react';
import './settings.css';
import { shortAddr } from './wallet.js';
import Legal from '../pages/Legal.jsx';

const P = {
  wallet: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M16 12.5h2.5" /><path d="M5 6l11-2.5" /></>,
  shield: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l8-8" /><path d="M16 7l2.5 2.5" /></>,
  finger: <><path d="M6 11a6 6 0 0 1 12 0v2" /><path d="M9 20c1-1.5 1.5-3 1.5-5v-4a1.5 1.5 0 0 1 3 0v4c0 2 .5 3.5 1.5 5" /><path d="M6 15c0 2 .3 3.5 1 5" /></>,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" /></>,
  down: <><path d="M12 4v11" /><path d="M7 11l5 5 5-5" /><path d="M5 20h14" /></>,
};
const Ic = ({ n, size = 24 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;

const KIND = { passkey: 'Passkey smart wallet, you are the owner', coinbase: 'Coinbase wallet', browser: 'Browser wallet', watch: 'View only, nothing can be signed' };
const APPROVAL = { passkey: 'Passkey on this device', coinbase: 'Coinbase wallet signature', browser: 'Browser wallet signature', watch: 'Connect a wallet to approve' };

function Row({ icon, title, sub, children }) {
  return (
    <div className="st-row">
      <span className="st-ico"><Ic n={icon} size={26} /></span>
      <div className="st-txt"><b>{title}</b><small>{sub}</small></div>
      <div className="st-ctl">{children}</div>
    </div>
  );
}

/** The Settings screen: real wallet, account, halt, alerts and eligibility. */
export default function Settings({ app, halted, onHalt, phone = false }) {
  const addr = app.saved.address;
  const kind = app.saved.kind || 'browser';
  const [linked, setLinked] = useState(null);
  const [available, setAvailable] = useState(true);
  const [note, setNote] = useState('');
  const [tgLink, setTgLink] = useState('');
  const timer = useRef(null);

  const refresh = () => (addr ? fetch('/api/notify?address=' + addr).then((r) => r.json()).then((j) => { setLinked(Boolean(j.linked)); setAvailable(j.available !== false); return Boolean(j.linked); }).catch(() => null) : null);
  useEffect(() => { refresh(); return () => clearInterval(timer.current); }, [addr]); // eslint-disable-line

  const toggle = async () => {
    setNote('');
    if (linked) {
      const j = await app.ownerRequest('/api/notify', 'alerts-off');
      if (j) setLinked(false);
      return;
    }
    const j = await app.ownerRequest('/api/notify', 'alerts-on');
    if (!j || !j.link) return;
    setTgLink(j.link);
    setNote('Open the Telegram app below, then tap Start there.');
    let tries = 0;
    clearInterval(timer.current);
    timer.current = setInterval(async () => {
      tries += 1;
      const on = await refresh();
      if (on || tries > 40) { clearInterval(timer.current); if (on) { setNote('Alerts are on.'); setTgLink(''); } else setNote('Still waiting. Open the Telegram link again and tap Start.'); }
    }, 3000);
  };

  let bot = '';
  let start = '';
  try { const u = new URL(tgLink); bot = u.pathname.slice(1); start = u.searchParams.get('start') || ''; } catch { /* no link yet */ }
  const command = '/start ' + start;
  const copyCommand = async () => {
    try { await navigator.clipboard.writeText(command); setNote(`Copied. Open @${bot} in Telegram, paste it and send.`); }
    catch { setNote('Press and hold the command below to copy it.'); }
  };

  return (
    <div className={'st-wrap' + (phone ? ' st-phone' : '')}>
      {phone ? <button type="button" className="st-back" onClick={() => app.go('home')}>‹ Back</button> : <div className="ax-head"><h2>Settings</h2><span className="ax-step">Account</span></div>}
      <div className="st-list">
        <Row icon="wallet" title="Wallet" sub={`${shortAddr(addr)} on Base`}>
          <button type="button" className="st-pill" onClick={() => { if (window.confirm('Disconnect this wallet? Your setup on this device will be cleared.')) app.disconnect(); }}>Disconnect</button>
        </Row>
        <Row icon="shield" title="Account" sub={KIND[kind] || KIND.browser}>
          <span className="st-chip">{kind === 'watch' ? 'View only' : 'Active'}</span>
        </Row>
        <Row icon="key" title="Agent key" sub="Restricted. It proposes trades, you approve each one">
          {app.saved.mandate ? <button type="button" className="st-pill" onClick={onHalt}>{halted ? 'Resume' : 'Halt'}</button> : null}
          <span className="st-chip">{halted ? 'Halted' : 'Active'}</span>
        </Row>
        <Row icon="finger" title="Approval method" sub={APPROVAL[kind] || APPROVAL.browser}>
          <span className="st-chip">Wallet</span>
        </Row>
        <Row icon="bell" title="Alerts" sub={available ? (note || 'Get a Telegram message when a trade needs you') : 'Not set up on the server yet'}>
          <button type="button" role="switch" aria-checked={Boolean(linked)} aria-label="Telegram alerts" className={'st-switch' + (linked ? ' on' : '')} disabled={!available || linked === null || app.busy === 'alerts-on' || app.busy === 'alerts-off'} onClick={toggle}><i /></button>
        </Row>
        {tgLink && !linked && (
          <div className="st-link">
            <a className="st-chip" href={`tg://resolve?domain=${bot}&start=${start}`}>Open Telegram app</a>
            <button type="button" className="st-pill" onClick={copyCommand}>Copy start command</button>
            <small style={{ userSelect: 'all', wordBreak: 'break-all' }}>{command}</small>
            <small>If the button does nothing, send that command to @{bot}. It works for 15 minutes.</small>
          </div>
        )}
        <Row icon="globe" title="Eligibility" sub={app.saved.eligible ? `Confirmed${app.saved.region ? ' for ' + app.saved.region : ''}` : 'Not confirmed yet'}>
          <span className="st-chip">{app.saved.eligible ? 'Confirmed' : 'Pending'}</span>
        </Row>
      </div>
      {app.error && <p className={phone ? 'st-err' : 'ax-err'} role="alert">{app.error}</p>}
      {phone && <div className="st-data"><YourData app={app} /></div>}
      {phone && <details className="st-data"><summary>Privacy and terms</summary><Legal /></details>}
    </div>
  );
}

/** "Your data" panel (bottom left of the Settings screen). */
export function YourData({ app }) {
  const addr = app.saved.address;
  const exportData = async () => {
    try {
      const [m, a] = await Promise.all([
        fetch('/api/mandate?address=' + addr).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/agent-status?address=' + addr).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      const out = { exportedAt: new Date().toISOString(), wallet: addr, mandate: m, agent: a && a.agent, receipts: (a && a.receipts) || [] };
      const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url; link.download = 'metraxia-data-' + String(addr).slice(0, 8) + '.json';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { app.setError('Could not export right now. Try again.'); }
  };
  const del = async () => {
    if (!window.confirm('Delete your profile? Your mandate, receipts and alerts are removed from Metraxia. Your funds are not touched. This cannot be undone.')) return;
    const j = await app.ownerRequest('/api/profile-delete', 'delete');
    if (j) app.disconnect();
  };
  return (
    <>
      <h3>Your data</h3>
      <button type="button" className="st-export" onClick={exportData}><Ic n="down" size={22} />Export my data</button>
      <button type="button" className="st-del" disabled={app.busy === 'delete'} onClick={del}>{app.busy === 'delete' ? 'Waiting for your wallet…' : 'Delete my profile'}</button>
      <p className="st-fine">Export includes your mandate and signed receipts.</p>
    </>
  );
}
