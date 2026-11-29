import React, { useEffect, useRef, useState } from 'react';
import './phone.css';
import { describe, useEngineState, useReceipts, useStocks, useTape } from './data.js';
import { Brand, Hero, Ic, initialTheme, navigate } from './phoneKit.jsx';
import { HowItWorks, LiveActivity, Overview, Safety } from './screens.jsx';
import AppPhone from './app/AppPhone.jsx';
import { STEPS, useApp } from './app/useApp.js';
import { shortAddr } from './app/wallet.js';
import { useRoute } from './ui.jsx';

const ROUTES = { '/': 'overview', '/how-it-works': 'how-it-works', '/live-activity': 'live-activity', '/safety': 'safety' };
const PATH_OF = { overview: '/', 'how-it-works': '/how-it-works', 'live-activity': '/live-activity', safety: '/safety', app: '/app' };

export default function Phone() {
  const route = useRoute().replace(/\/+$/, '') || '/';
  const screen = route.startsWith('/app') ? 'app' : ROUTES[route] ?? 'overview';
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  const [tick, setTick] = useState(0);
  const scroller = useRef(null);
  const drawerRef = useRef(null);
  const sheetRef = useRef(null);
  const closeRef = useRef(null);
  const anchor = useRef(null);

  const { data: sd } = useStocks();
  const { data: rec } = useReceipts();
  const { data: tape } = useTape();
  const { data: st } = useEngineState();
  const d = describe(rec?.receipts ?? []);
  const halted = st && !st.empty ? st.halted : undefined;
  const isHalted = halted === true;
  const app = useApp({ stocks: sd?.stocks ?? [], st });
  const [walletOpen, setWalletOpen] = useState(false);
  const [fabSheet, setFabSheet] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyAddr = () => { try { navigator.clipboard.writeText(app.saved.address); } catch (e) { /* ignore */ } setCopied(true); setTimeout(() => setCopied(false), 1600); };
  const fabRef = useRef(null);
  const inApp = screen === 'app';

  const go = (path, anchorId) => {
    anchor.current = anchorId || null;
    setDrawer(false);
    navigate(path);
    setTick((n) => n + 1);
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const id = anchor.current;
    anchor.current = null;
    const target = id ? document.getElementById(id) : null;
    el.scrollTo({ top: target ? target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 84 : 0 });
  }, [screen, tick]);

  useEffect(() => { if (drawerRef.current) drawerRef.current.inert = !drawer; if (drawer && closeRef.current) closeRef.current.focus(); }, [drawer]);
  useEffect(() => { if (sheetRef.current) sheetRef.current.inert = !sheet; }, [sheet]);
  useEffect(() => { if (fabRef.current) fabRef.current.inert = !fabSheet; }, [fabSheet]);
  useEffect(() => {
    const on = (e) => { if (e.key === 'Escape') { setDrawer(false); setSheet(false); setFabSheet(false); } };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, []);
  useEffect(() => { try { window.localStorage.setItem('mx-theme', theme); } catch (e) { /* ignore */ } }, [theme]);

  const openKill = () => { setDrawer(false); setSheet(true); };
  const goFromSheet = (path) => { setSheet(false); go(path); };

  const TABS = [['overview', 'Overview', 'home'], ['how-it-works', 'How it works', 'grid']];
  const TABS2 = [['live-activity', 'Live', 'pulse'], ['safety', 'Safety', 'shield']];
  const tab = ([id, label, ic]) => (
    <button key={id} type="button" className="tab" aria-current={screen === id ? 'page' : undefined} onClick={() => go(PATH_OF[id])}><span className="ic"><Ic n={ic} s={21} /></span>{label}</button>
  );
  const APP_TABS1 = [['home', 'Home', 'home'], ['live', 'Live', 'pulse']];
  const APP_TABS2 = [['mandate', 'Mandate', 'doc'], ['exit', 'Exit app', 'close']];
  const appTab = ([id, label, ic]) => (
    <button key={id} type="button" className="tab" aria-current={(id === 'home' ? app.screen !== 'live' && app.screen !== 'mandate' : app.screen === id) ? 'page' : undefined} onClick={() => (id === 'exit' ? go('/') : app.go(id))}><span className="ic"><Ic n={ic} s={21} /></span>{label}</button>
  );
  const setupOpen = app.firstOpen !== -1;
  const nextStep = setupOpen ? STEPS[app.firstOpen] : null;
  const NAV = [['overview', 'Overview', 'home'], ['how-it-works', 'How it works', 'grid'], ['live-activity', 'Live activity', 'pulse'], ['safety', 'Safety', 'shield']];

  return (
    <div className="stage" data-theme={theme}>
      <div className={'phone' + (isHalted ? ' halted' : '') + (drawer ? ' drawer-open' : '') + (sheet ? ' sheet-open' : '') + (fabSheet ? ' fab-open' : '')}>
        <header className="topbar">
          <button type="button" className="iconbtn" aria-label="Open menu" aria-expanded={drawer} aria-controls="mx-drawer" onClick={() => setDrawer(true)}><Ic n="menu" /></button>
          <button type="button" className="brand" aria-label="Metraxia, go to overview" onClick={() => go('/')}><Brand id="a" />Metraxia</button>
          {inApp ? (
            <button type="button" className="launch" aria-label={app.saved.address ? 'Copy your wallet address' : 'Connect wallet'} onClick={() => (app.saved.address ? copyAddr() : setWalletOpen(true))}>{app.saved.address ? (copied ? 'Address copied' : <><span className="dot" />{shortAddr(app.saved.address)}</>) : 'Connect wallet'}</button>
          ) : (
            <button type="button" className="launch" onClick={() => go('/app')}>Launch app <Ic n="up" s={16} /></button>
          )}
        </header>

        <main className="scroll" ref={scroller}>
          {screen === 'overview' && <Overview key="o" go={go} d={d} halted={isHalted} />}
          {screen === 'how-it-works' && <HowItWorks key="h" go={go} />}
          {screen === 'live-activity' && <LiveActivity key="l" sd={sd} d={d} tape={tape} />}
          {screen === 'safety' && <Safety key="s" d={d} st={st} halted={halted} onKill={openKill} />}
          {screen === 'app' && <AppPhone key="a" kit={{ Ic, Hero }} go={go} app={app} modal={walletOpen} setModal={setWalletOpen} sd={sd} rec={rec} tape={tape} st={st} />}
        </main>

        <nav className="dock" aria-label={inApp ? 'App' : 'Main'}>
          {inApp ? APP_TABS1.map(appTab) : TABS.map(tab)}
          <button type="button" className="fab" aria-label={inApp ? 'What is next' : 'About launching the app'} aria-haspopup="dialog" onClick={() => { setDrawer(false); setFabSheet(true); }}><Ic n="up" s={26} /></button>
          {inApp ? APP_TABS2.map(appTab) : TABS2.map(tab)}
        </nav>

        <div className="scrim" onClick={() => { setDrawer(false); setSheet(false); setFabSheet(false); }} />

        <aside className="drawer" id="mx-drawer" aria-label="Menu" ref={drawerRef}>
          <div className="dhead">
            <div className="brand"><Brand id="b" />Metraxia</div>
            <button type="button" className="iconbtn" aria-label="Close menu" ref={closeRef} onClick={() => setDrawer(false)}><Ic n="close" /></button>
          </div>
          <span className="chip" style={{ alignSelf: 'flex-start', margin: '2px 0 6px' }}><span className="dot" />{isHalted ? 'Trading halted' : 'Live now, 24/7 on Base'}</span>
          {NAV.map(([id, label, ic]) => (
            <button key={id} type="button" className="navrow" aria-current={screen === id ? 'page' : undefined} onClick={() => go(PATH_OF[id])}><span className="ic"><Ic n={ic} /></span>{label}<span className="chev"><Ic n="chev" s={18} /></span></button>
          ))}
          <button type="button" className="navrow soft" onClick={() => go('/how-it-works')}><span className="ic"><Ic n="doc" /></span>Docs<span className="chev" style={{ background: 'none' }}><Ic n="ext" s={18} /></span></button>
          <button type="button" className="navrow soft" aria-disabled="true"><span className="ic"><Ic n="bot" /></span>Help chat</button>
          {!inApp && <button type="button" className="cta" onClick={() => go('/app')}>Launch app <span className="ci"><Ic n="up" s={18} /></span></button>}
          <div className="dgrow" />
          <button type="button" className="killrow" onClick={openKill}>
            <span className="ic"><Ic n="power" /></span>
            <span>{isHalted ? <>Trading halted<small>Only your signature turns it back on</small></> : <>Kill switch<small>Halt all trading</small></>}</span>
          </button>
          <div className="dfoot">
            <div className="links"><button type="button" className="l" onClick={() => go('/safety', 'privacy')}>Privacy policy</button><button type="button" className="l" onClick={() => go('/safety', 'terms')}>Terms</button></div>
            <div className="themes" role="group" aria-label="Theme">
              <button type="button" aria-label="Light theme" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Ic n="sun" s={17} /></button>
              <button type="button" aria-label="Dark theme" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Ic n="moon" s={17} /></button>
            </div>
          </div>
          <p className="dnote">Not investment advice</p>
        </aside>

        <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="mx-sheet-title" ref={sheetRef}>
          <div className="grab" />
          <div className="big"><Ic n="power" s={26} /></div>
          <h2 id="mx-sheet-title">{isHalted ? 'Trading halted' : 'Kill switch'}</h2>
          <p>{isHalted ? 'All trading is off. Only your signature can turn it back on.' : "Halting from this site isn't connected yet. It arrives with the app screens."}</p>
          <div className="btns">
            <button type="button" className="btn main" onClick={() => goFromSheet('/app')}>{isHalted ? 'Resume with signature' : 'Open app'}</button>
            <button type="button" className="btn ghost" onClick={() => setSheet(false)}>Close</button>
          </div>
        </div>

        <div className="fabsheet" role="dialog" aria-modal="true" aria-labelledby="mx-fab-title" ref={fabRef}>
          <div className="grab" />
          <div className="big" style={{ background: 'var(--coral)', color: '#2a0b05', boxShadow: '0 12px 22px -10px rgba(255,107,61,.8)' }}><Ic n="up" s={26} /></div>
          <h2 id="mx-fab-title">{!inApp ? 'Launch app' : nextStep ? `Next: ${nextStep[1]}` : 'Your agent is set up'}</h2>
          <p>{!inApp ? 'Five quick steps and your agent is ready. Nothing runs until you confirm your rules.' : nextStep ? `You are on step ${app.firstOpen + 1} of ${STEPS.length}.` : (app.saved.mandate ? 'Your mandate is signed.' : 'Your setup is done.')}</p>
          <div className="ap-steps"><ol>{STEPS.map(([id, label], i) => <li key={id} className={app.done[i] ? 'done' : i === app.firstOpen ? 'cur' : ''}><span>{app.done[i] ? <Ic n="check" s={14} /> : i + 1}</span>{label}</li>)}</ol></div>
          <div className="btns" style={{ marginTop: 18 }}>
            <button type="button" className="btn main" onClick={() => { setFabSheet(false); if (!inApp) go('/app'); else app.go(nextStep ? nextStep[0] : 'live'); }}>{!inApp ? 'Launch app' : nextStep ? 'Continue setup' : 'Live activity'}</button>
            <button type="button" className="btn ghost" onClick={() => setFabSheet(false)}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
