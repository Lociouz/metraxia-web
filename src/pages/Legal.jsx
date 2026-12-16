import React from 'react';

const SECTIONS = [
  ['What Metraxia is', ['Software that proposes trades in tokenized stocks on Base and checks them against rules you sign. You approve every swap in your own wallet. It never holds your funds.']],
  ['Not advice', ['Nothing here is investment, legal or tax advice. Starter rules are examples only. Hindsight uses past prices, which do not predict future ones.']],
  ['Who can use it', ['Tokenized stocks on Base are not for US persons. You are responsible for checking that you may use them where you live.']],
  ['Risk', ['This is early software using real money. Prices can move against you, data can be wrong or late, and swaps cannot be undone. Start small.']],
  ['What is stored', ['Your wallet address, signed mandate, agent records and receipts. If you turn on alerts, your Telegram chat ID. Some setup choices, including your country, stay in your browser.']],
  ['Who else is involved', ['The site uses services such as Vercel, Upstash, Coinbase, GeckoTerminal, KyberSwap, WalletConnect, Telegram and, when switched on, Bankr. Transactions on Base are public and permanent.']],
  ['Your choices', ['In Settings you can export your data or delete your profile. Deleting does not touch your funds or anything already on Base.']],
];

export default function Legal() {
  return (
    <div style={{ display: 'grid', gap: 14, textAlign: 'left', maxWidth: 760, padding: '12px 4px', maxHeight: '100%', overflowY: 'auto' }}>
      <h2>Privacy and terms</h2>
      <p>Early version. Not yet reviewed by a lawyer.</p>
      {SECTIONS.map(([title, lines]) => (
        <section key={title}>
          <h3>{title}</h3>
          {lines.map((l) => <p key={l}>{l}</p>)}
        </section>
      ))}
    </div>
  );
}
