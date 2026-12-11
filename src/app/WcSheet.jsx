import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './wc.css';

const onPhone = () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Shown while a WalletConnect request waits: a QR code on a laptop, Open wallet buttons on a phone. */
export default function WcSheet({ uri, onCancel }) {
  const [qr, setQr] = useState('');
  const [note, setNote] = useState('');
  const phone = onPhone();

  useEffect(() => {
    let alive = true;
    import('qrcode')
      .then((m) => (m.default || m).toDataURL(uri, { margin: 1, width: 300, color: { dark: '#2a0715', light: '#ffffff' } }))
      .then((url) => { if (alive) setQr(url); })
      .catch(() => { if (alive) setNote('Could not draw the code. Use Copy link instead.'); });
    return () => { alive = false; };
  }, [uri]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(uri); setNote('Copied. Paste it into your wallet if it asks for a link.'); }
    catch (e) { setNote('Could not copy. Use the code or the buttons above.'); }
  };

  return createPortal(
    <div className="wc-back" role="dialog" aria-modal="true" aria-label="Connect your wallet">
      <div className="wc-card">
        <h3>Connect your wallet</h3>
        {phone ? (
          <>
            <p>Open your wallet app, approve the connection, then come back to this page.</p>
            <a className="wc-btn" href={'https://metamask.app.link/wc?uri=' + encodeURIComponent(uri)}>Open MetaMask</a>
            <a className="wc-btn ghost" href={uri}>Open another wallet</a>
          </>
        ) : (
          <>
            <p>Scan this code with your wallet app. In MetaMask, tap the scan icon at the top. Then approve on your phone.</p>
            {qr ? <img className="wc-qr" src={qr} alt="WalletConnect code" width="260" height="260" /> : <div className="wc-qr wait">Making the code…</div>}
          </>
        )}
        <button type="button" className="wc-link" onClick={copy}>Copy link</button>
        {note && <small>{note}</small>}
        <button type="button" className="wc-cancel" onClick={onCancel}>Cancel</button>
      </div>
    </div>,
    document.body,
  );
}
