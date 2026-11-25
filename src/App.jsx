import React, { useEffect, useState } from 'react';
import { Icon, Link, MButton, useRoute } from './ui.jsx';
import { MASCOT } from './mascot.js';
import Overview from './pages/Overview.jsx';
import HowItWorks from './pages/HowItWorks.jsx';
import LiveActivity from './pages/LiveActivity.jsx';
import Safety from './pages/Safety.jsx';

const TABS = [
  ['/', 'Overview', 'home'],
  ['/how-it-works', 'How it works', 'grid'],
  ['/live-activity', 'Live activity', 'pulse'],
  ['/safety', 'Safety', 'shieldCheck'],
];
const APP_URL = '/app';

function Shell({ path, children }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  return (
    <div className="stage">
      <div className={'frame' + (path === '/' ? ' home' : '')}>
        <div className="frame-bg" aria-hidden="true" />
        <header className="topbar">
          <Link to="/how-it-works" className="pill-docs"><Icon name="arrowUL" size={18} /> Docs</Link>
          <nav className="tabs" aria-label="Site sections">
            {TABS.map(([to, label, icon]) => (
              <Link key={to} to={to} className={'tab' + (path === to ? ' on' : '')}><Icon name={icon} size={20} />{label}</Link>
            ))}
          </nav>
          <Link to={APP_URL} className="launch">Launch app <Icon name="arrowUR" size={18} stroke={2.2} /></Link>
        </header>
        <header className="m-top">
          <Link to="/" className="m-logo"><img src={MASCOT} alt="" /><span>Metraxia</span></Link>
          <Link to={APP_URL} className="launch sm">Launch app <Icon name="arrowUR" size={16} stroke={2.2} /></Link>
          <button type="button" className="burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'x' : 'menu'} size={22} /></button>
          {open && (
            <nav className="m-menu" aria-label="Menu">
              {TABS.map(([to, label, icon]) => <Link key={to} to={to} className={path === to ? 'on' : ''}><Icon name={icon} size={20} />{label}</Link>)}
              <Link to="/how-it-works"><Icon name="arrowUL" size={20} />Docs</Link>
            </nav>
          )}
        </header>
        <aside className="rail" aria-label="Quick links">
          <div className="rail-group">
            {TABS.map(([to, label, icon]) => (
              <Link key={to} to={to} className={'rail-btn' + (path === to ? ' on' : '')} aria-label={label} title={label}><Icon name={icon === 'shieldCheck' ? 'shieldCheck' : icon} size={22} /></Link>
            ))}
          </div>
          <div className="rail-group launch-group">
            <Link to={APP_URL} className="rail-launch" aria-label="Launch app" title="Launch app"><Icon name="arrowUR" size={26} stroke={2.4} /></Link>
            <Link to="/live-activity" className="rail-plain" aria-label="Agent" title="Agent"><Icon name="sparkle" size={22} /></Link>
          </div>
          <div className="rail-group">
            <Link to="/safety" className="rail-plain" aria-label="Safety" title="Safety"><Icon name="shield" size={22} /></Link>
            <span className="rail-plain" aria-hidden="true"><Icon name="moon" size={22} /></span>
            <span className="rail-sun" aria-hidden="true"><Icon name="sun" size={22} /></span>
          </div>
        </aside>
        <main className={'content' + (path === '/' ? ' bleed' : '')}>{children}</main>
        <MButton />
      </div>
      <footer className="foot">
        <Link to="/safety" className="foot-pill"><Icon name="shield" size={18} /> Privacy policy</Link>
        <Link to="/safety" className="foot-pill">Terms</Link>
        <Link to="/safety" className="foot-pill"><Icon name="power" size={18} /> Kill switch</Link>
        <span className="foot-note">Not investment advice</span>
      </footer>
    </div>
  );
}

export default function App() {
  const route = useRoute().replace(/\/+$/, '') || '/';
  if (route.startsWith('/app')) {
    return (
      <div className="stage"><div className="frame soon"><div className="frame-bg" aria-hidden="true" />
        <main className="content soon-box"><h1>The app opens here</h1><p>The app screens arrive in the next update.</p><Link to="/" className="launch">Back to overview</Link></main>
      </div></div>
    );
  }
  const page = { '/': <Overview />, '/how-it-works': <HowItWorks />, '/live-activity': <LiveActivity />, '/safety': <Safety /> }[route] ?? <Overview />;
  return <Shell path={route in { '/': 1, '/how-it-works': 1, '/live-activity': 1, '/safety': 1 } ? route : '/'}>{page}</Shell>;
}
