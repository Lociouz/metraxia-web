import React, { useState } from 'react';

const UPDATED = 'December 16, 2026';

const PRIVACY = [
  ['What this covers', ['Metraxia is a non-custodial app. It helps you write trading rules for tokenized stocks on Base, checks every proposed trade against them, and asks you to approve each swap in your own wallet. We never hold your funds and never trade without your approval.']],
  ['What we collect', [
    'Your public wallet address when you connect.',
    'Your mandate: the rules you sign, with your signature.',
    'Agent records: proposed trades, their checks and signed receipts, and the status of your agent.',
    'Swap details you approve, such as transaction hashes.',
    'Your Telegram chat ID, only if you turn on alerts.',
  ]],
  ['Kept in your browser only', ['Your setup progress, your country answer, and your log from Check a trade. We do not receive these.']],
  ['How we use it', ['To run your agent, show your activity and receipts, send the alerts you turn on, and keep the service working and secure. We do not sell your data. Connecting a wallet is never permission to move your funds.']],
  ['Services we use', [
    'Vercel hosts the app. Upstash stores your records.',
    'WalletConnect connects your wallet. KyberSwap finds swap routes.',
    'Telegram delivers alerts, if you turn them on.',
    'Base token data and GeckoTerminal provide stock prices and charts.',
    'Each has its own privacy policy. We are not responsible for how they handle data.',
  ]],
  ['The blockchain is public', ['Anything you send on Base can be seen by anyone, permanently. Deleting your profile cannot remove it.']],
  ['Your choices', [
    'Export your data from Settings.',
    'Turn alerts off at any time.',
    'Delete your profile in Settings. This removes your mandate, agent records, receipts and alert link from our storage.',
  ]],
  ['Security', ['We take reasonable steps to protect your records, but no system is perfectly safe. Protect your wallet and recovery phrase. Nobody from Metraxia will ever ask for them.']],
  ['Changes and contact', ['If this policy changes, we will update the date above. For questions, reach the Metraxia team through our official channels.']],
];

const TERMS = [
  ['Not advice', ['Metraxia is software. Nothing in it is investment, legal or tax advice. Starter rules are examples you can edit. Hindsight and Check a trade use past or current data and do not predict the future.']],
  ['Who can use it', ['Tokenized stocks on Base are not available to US persons. You are responsible for making sure you are allowed to use them where you live.']],
  ['You stay in control', ['Metraxia proposes and you decide. Every swap needs your approval in your own wallet, and you can halt trading at any time from the Kill switch.']],
  ['Risk', ['This is early software using real money. Prices can move against you, data can be late or wrong, and swaps cannot be undone. Only use amounts you can afford to lose, and start small.']],
  ['No guarantees', ['Metraxia is provided as is. It may be slow, wrong or unavailable, and features can change or stop. To the extent the law allows, Metraxia is not liable for losses from using it.']],
  ['Early draft', ['These terms are an early draft and will be updated as Metraxia grows.']],
];

const card = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,199,161,0.22)', borderRadius: 24, padding: '22px 26px' };
const h = { margin: '0 0 8px', fontSize: 19, fontWeight: 700, color: '#ffc7a1' };
const p = { margin: '0 0 8px', fontSize: 16, lineHeight: 1.65, color: '#f6e6de' };

function Doc({ sections }) {
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {sections.map(([title, lines], i) => (
        <section key={title} style={card}>
          <h3 style={h}>{i + 1}. {title}</h3>
          {lines.length === 1
            ? <p style={p}>{lines[0]}</p>
            : <ul style={{ margin: 0, paddingLeft: 20 }}>{lines.map((l) => <li key={l} style={p}>{l}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

export default function Legal() {
  const [tab, setTab] = useState('privacy');
  const tabStyle = (on) => ({ border: '1.5px solid #ffc7a1', borderRadius: 22, padding: '8px 20px', fontSize: 16, fontWeight: 700, cursor: 'pointer', background: on ? '#ffc7a1' : 'transparent', color: on ? '#3a0a1b' : '#ffc7a1' });
  return (
    <div style={{ display: 'grid', gap: 16, textAlign: 'left', maxWidth: 780, margin: '0 auto', padding: '18px 14px 28px', height: '100%', overflowY: 'auto', boxSizing: 'border-box' }}>
      <div>
        <h2 style={{ margin: '0 0 4px', fontSize: 30, color: '#fff' }}>{tab === 'privacy' ? 'Privacy policy' : 'Terms'}</h2>
        <p style={{ ...p, opacity: 0.75, margin: 0 }}>Last updated {UPDATED}</p>
      </div>
      <div style={{ display: 'flex', gap: 10 }} role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'privacy'} style={tabStyle(tab === 'privacy')} onClick={() => setTab('privacy')}>Privacy policy</button>
        <button type="button" role="tab" aria-selected={tab === 'terms'} style={tabStyle(tab === 'terms')} onClick={() => setTab('terms')}>Terms</button>
      </div>
      <Doc sections={tab === 'privacy' ? PRIVACY : TERMS} />
    </div>
  );
}
