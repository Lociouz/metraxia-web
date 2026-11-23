import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

// Temporary data check. The real screens replace this in the next updates.
function Check() {
  const [out, setOut] = useState({ stocks: 'loading', receipts: 'loading' });
  useEffect(() => {
    fetch('/api/stocks').then((r) => r.json()).then((j) => setOut((o) => ({ ...o, stocks: j.stocks ? `${j.stocks.length} stocks, market ${j.marketOpen ? 'open' : 'closed'}` : JSON.stringify(j) }))).catch((e) => setOut((o) => ({ ...o, stocks: String(e) })));
    fetch('/api/receipts').then((r) => r.json()).then((j) => setOut((o) => ({ ...o, receipts: `${j.count ?? 0} receipts stored` }))).catch((e) => setOut((o) => ({ ...o, receipts: String(e) })));
  }, []);
  return (
    <pre style={{ fontFamily: 'monospace', padding: 24 }}>
      Metraxia web: data check{'\n'}
      stocks:   {out.stocks}{'\n'}
      receipts: {out.receipts}
    </pre>
  );
}

createRoot(document.getElementById('root')).render(<Check />);
