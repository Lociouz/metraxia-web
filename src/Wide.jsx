import React, { useEffect, useState } from 'react';
import './wide.css';
import './wideapp.css';
import { describe, useMyAgent, useStocks, useTape } from './data.js';
import { Brand, Hero as KitHero, Ic, initialTheme, navigate } from './phoneKit.jsx';
import AppPhone from './app/AppPhone.jsx';
import { useApp } from './app/useApp.js';
import './app/halt.css';
import { shortAddr } from './app/wallet.js';
import { HowItWorks, LiveActivity, Overview, Safety } from './screens.jsx';
import { useRoute } from './ui.jsx';

// The site as designed for "Desktop site" on a phone and for tablets (see metraxia-desktop-view.html).
const ROUTES = { '/': 'overview', '/how-it-works': 'how-it-works', '/live-activity': 'live-activity', '/safety': 'safety' };
const TABS = [['overview', '/', 'Overview'], ['how-it-works', '/how-it-works', 'How it works'], ['live-activity', '/live-activity', 'Live activity'], ['safety', '/safety', 'Safety']];

export default function Wide() {
  const route = useRoute().replace(/\/+$/, '') || '/';
  const inApp = route.startsWith('/app');
  const screen = inApp ? 'app' : (ROUTES[route] ?? 'overview');
  const [theme, setTheme] = useState(initialTheme);
  const [sheet, setSheet] = useState(false);
  const [tick, setTick] = useState(0);
  const [anchor, setAnchor] = useState(null);

  const { data: sd } = useStocks();
  const { data: tape } = useTape();
  const { rec, st } = useMyAgent();
  const d = describe(rec?.receipts ?? []);
  const halted = st && !st.empty ? st.halted : undefined;
  const isHalted = halted === true;
  const app = useApp({ stocks: sd?.stocks ?? [], st });
  const [walletOpen, setWalletOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyAddr = () => { try { navigator.clipboard.writeText(app.saved.address); } catch (e) { /* ignore */ } setCopied(true); setTimeout(() => setCopied(false), 1600); };

  const go = (path, anchorId) => {
    setAnchor(anchorId || null);
    setSheet(false);
    navigate(path);
    setTick((n) => n + 1);
  };
  const openKill = () => setSheet(true);

  useEffect(() => {
    const el = anchor ? document.getElementById(anchor) : null;
    if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
  }, [screen, tick]);
  useEffect(() => {
    const on = (e) => { if (e.key === 'Escape') setSheet(false); };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, []);
  useEffect(() => { try { window.localStorage.setItem('mx-theme', theme); } catch (e) { /* ignore */ } }, [theme]);

  const brand = (
    <div className="brandrow">
      <button type="button" className="brand" aria-label="Metraxia, go to overview" onClick={() => go('/')}><Brand id="w" />Metraxia</button>
      <div className="br">
        <button type="button" className="ghost" onClick={() => go('/how-it-works')}>Docs <Ic n="ext" s={22} /></button>
        <button type="button" className="roundbtn" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Ic n={theme === 'dark' ? 'sun' : 'moon'} s={30} /></button>
        {inApp ? (
          <button type="button" className="launch" aria-label={app.saved.address ? 'Copy your wallet address' : 'Connect wallet'} onClick={() => (app.saved.address ? copyAddr() : setWalletOpen(true))}>{app.saved.address ? (copied ? 'Address copied' : shortAddr(app.saved.address)) : 'Connect wallet'}</button>
        ) : (
          <button type="button" className="launch" onClick={() => go('/app')}>Launch app <Ic n="up" s={28} /></button>
        )}
      </div>
    </div>
  );
  const ctx = { wide: true, go, onKill: openKill, brand };

  return (
    <div className="wide" data-theme={theme}>
      <div className={'canvas' + (sheet ? ' sheet-open' : '') + (isHalted ? ' halted' : '')}>
        <div className="nav">
          <nav className="navpill" aria-label="Main">
            {inApp ? (
              <>
                {[['home', 'Home'], ['live', 'Live'], ['mandate', 'Mandate']].map(([id, label]) => <button key={id} type="button" className="nt" aria-current={(id === 'home' ? app.screen !== 'live' && app.screen !== 'mandate' : app.screen === id) ? 'page' : undefined} onClick={() => app.go(id)}>{label}</button>)}
                <button type="button" className="nt" onClick={() => go('/')}>Exit app</button>
              </>
            ) : TABS.map(([id, path, label]) => <button key={id} type="button" className="nt" aria-current={screen === id ? 'page' : undefined} onClick={() => go(path)}>{label}</button>)}
          </nav>
          <button type="button" className="killround" aria-label="Kill switch, halt all trading" onClick={openKill}><Ic n="power" s={42} /></button>
        </div>

        {screen === 'overview' && <div className="screen on"><Overview go={go} d={d} halted={isHalted} ctx={ctx} /></div>}
        {screen === 'how-it-works' && <div className="screen on"><HowItWorks go={go} ctx={ctx} /></div>}
        {screen === 'live-activity' && <div className="screen on"><LiveActivity sd={sd} d={d} tape={tape} ctx={ctx} /></div>}
        {screen === 'app' && <div className="screen on"><AppPhone kit={{ Ic, wide: true, Hero: (props) => <KitHero {...props} wide brand={brand} /> }} go={go} app={app} modal={walletOpen} setModal={setWalletOpen} sd={sd} rec={rec} tape={tape} st={st} /></div>}
        {screen === 'safety' && <div className="screen on"><Safety d={d} st={st} halted={halted} onKill={openKill} ctx={ctx} /></div>}

        <div className="scrim" onClick={() => setSheet(false)} />
        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="mx-sheet-title">
          <div className="big"><Ic n="power" s={52} /></div>
          <h2 id="mx-sheet-title">{isHalted ? 'Trading halted' : 'Kill switch'}</h2>
          <p>{isHalted ? 'All trading is off. Only your signature can turn it back on.' : 'Your agent stops proposing trades and open offers are cancelled. Only you can resume, with your wallet signature.'}</p>
          {app.error && app.busy !== 'halt' && <p className="hl-err" role="alert">{app.error}</p>}
          <div className="btns">
            <button type="button" className="btn main" disabled={app.busy === 'halt'} onClick={() => { if (!app.saved.address || app.viewOnly) { go('/app'); return; } app.haltAction(isHalted ? 'resume' : 'halt').then((ok) => { if (ok) setSheet(false); }); }}>{app.busy === 'halt' ? 'Waiting for your wallet…' : !app.saved.address || app.viewOnly ? 'Open app to connect wallet' : isHalted ? 'Resume trading' : 'Halt trading now'}</button>
            <button type="button" className="btn ghost" onClick={() => setSheet(false)}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
