const BASE_CHAIN_ID = '0x2105';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
/** Your Base Builder Code. Every swap carries it, so the onchain usage counts for Metraxia. */
export const BUILDER_CODE = 'bc_9fh2y7w1';
const SMART_KINDS = new Set(['passkey', 'coinbase']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const shortAddr = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');

function providers() {
  const eth = typeof window !== 'undefined' ? window.ethereum : undefined;
  if (!eth) return [];
  return Array.isArray(eth.providers) && eth.providers.length ? eth.providers : [eth];
}

/** Wallets that announce themselves (EIP-6963): MetaMask, Rabby, Phantom, Brave and others, even when several are installed. */
function announced() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') { resolve([]); return; }
    const found = [];
    const on = (e) => { if (e && e.detail && e.detail.provider) found.push(e.detail); };
    window.addEventListener('eip6963:announceProvider', on);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    setTimeout(() => { window.removeEventListener('eip6963:announceProvider', on); resolve(found); }, 250);
  });
}
const isCoinbase = (d) => /coinbase/i.test((d.info && d.info.rdns) || '') || Boolean(d.provider && d.provider.isCoinbaseWallet);

async function pickInjected() {
  const found = await announced();
  const others = found.filter((d) => !isCoinbase(d));
  const best = others.find((d) => d.info && d.info.rdns === 'io.metamask') || others[0];
  if (best) return best.provider;
  const list = providers();
  return list.find((p) => !p.isCoinbaseWallet) || list[0];
}

async function switchToBase(provider) {
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: BASE_CHAIN_ID }] });
  } catch (e) {
    if (e && (e.code === 4902 || /unrecognized|not added|add/i.test(String(e.message)))) {
      try {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [{ chainId: BASE_CHAIN_ID, chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] }],
        });
      } catch (e2) { /* the user can switch to Base later */ }
    }
  }
}

const wcListeners = new Set();
const emitUri = (uri) => wcListeners.forEach((f) => { try { f(uri); } catch (e) { /* a listener failed, the others still run */ } });
let wcPromise = null;
let wcStop = null;

/** Lets the app show a QR code or an Open wallet button while a WalletConnect request waits for the wallet. */
export function watchWalletConnectUri(fn) {
  wcListeners.add(fn);
  return () => { wcListeners.delete(fn); };
}

/** Stops waiting for the wallet, for example when the person closes the QR window. */
export function cancelWalletConnect() {
  if (wcStop) wcStop();
}

async function wcProvider() {
  if (!wcPromise) {
    wcPromise = (async () => {
      const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
      if (!projectId) throw new Error('WalletConnect is not switched on for this site yet.');
      const { EthereumProvider } = await import('@walletconnect/ethereum-provider');
      return EthereumProvider.init({
        projectId,
        chains: [8453],
        showQrModal: false,
        rpcMap: { 8453: 'https://mainnet.base.org' },
        metadata: { name: 'Metraxia', description: 'Policy-controlled AI stock agent on Base', url: window.location.origin, icons: [window.location.origin + '/favicon.ico'] },
      });
    })().catch((e) => { wcPromise = null; throw e; });
  }
  return wcPromise;
}

async function connectWalletConnect() {
  const provider = await wcProvider();
  if (!provider.session) {
    const onUri = (uri) => emitUri(uri);
    const stopped = new Promise((_, reject) => { wcStop = () => reject(new Error('Connection cancelled.')); });
    provider.on('display_uri', onUri);
    try {
      await Promise.race([provider.connect(), stopped]);
    } finally {
      provider.removeListener('display_uri', onUri);
      wcStop = null;
      emitUri(null);
    }
  }
  return provider;
}

let akPromise = null;
const AK_SEEN = 'metraxia-appkit-seen';

async function appKit() {
  if (!akPromise) {
    akPromise = (async () => {
      const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
      if (!projectId) throw new Error('Wallet list is not switched on for this site yet.');
      const [{ createAppKit }, { EthersAdapter }, { base }] = await Promise.all([
        import('@reown/appkit'),
        import('@reown/appkit-adapter-ethers'),
        import('@reown/appkit/networks'),
      ]);
      return createAppKit({
        adapters: [new EthersAdapter()],
        networks: [base],
        defaultNetwork: base,
        projectId,
        metadata: { name: 'Metraxia', description: 'Policy-controlled AI stock agent on Base', url: window.location.origin, icons: [window.location.origin + '/favicon.ico'] },
        features: { analytics: false, email: false, socials: false, onramp: false, swaps: false },
        allWallets: 'SHOW',
        themeMode: 'dark',
        themeVariables: { '--w3m-z-index': 2147483000, '--apkt-z-index': 2147483000 },
      });
    })().catch((e) => { akPromise = null; throw e; });
  }
  return akPromise;
}

async function readyProvider(modal) {
  for (let i = 0; i < 12; i++) {
    const address = modal.getAddress && modal.getAddress();
    const provider = modal.getWalletProvider && modal.getWalletProvider();
    if (address && provider) return { provider, address };
    await sleep(250);
  }
  throw new Error('The wallet connected but did not finish. Try again.');
}

/** The full wallet list. It opens the installed wallet app on a phone, or shows a QR code on a laptop. */
async function connectAppKit() {
  const modal = await appKit();
  let restore = false;
  try { restore = Boolean(localStorage.getItem(AK_SEEN)); } catch (e) { /* storage may be blocked */ }
  for (let i = 0; restore && i < 6 && !(modal.getAddress && modal.getAddress()); i++) await sleep(250);
  if (modal.getAddress && modal.getAddress() && modal.getWalletProvider && modal.getWalletProvider()) return readyProvider(modal);
  await new Promise((resolve, reject) => {
    let finished = false;
    let timer = null;
    let opened = false;
    const stops = [];
    const openWatch = setTimeout(() => { if (!opened) end(reject, new Error('The wallet list did not open. Reload the page and try again.')); }, 6000);
    const end = (fn, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      clearTimeout(openWatch);
      stops.forEach((s) => { try { s(); } catch (e) { /* already stopped */ } });
      fn(value);
    };
    stops.push(modal.subscribeAccount((acc) => { if (acc && acc.isConnected && acc.address) end(resolve); }));
    stops.push(modal.subscribeState((st) => {
      if (st && st.open === false && !finished) {
        clearTimeout(timer);
        timer = setTimeout(() => end(reject, new Error('Connection cancelled.')), 2500);
      } else if (st && st.open) {
        opened = true;
        clearTimeout(timer);
      }
    }));
    Promise.resolve(modal.open({ view: 'Connect' })).catch((e) => end(reject, new Error('The wallet list could not open: ' + String((e && e.message) || e))));
  });
  try { localStorage.setItem(AK_SEEN, '1'); } catch (e) { /* storage may be blocked */ }
  return readyProvider(modal);
}

/** Closes the wallet session when the person disconnects. */
export async function walletDisconnect() {
  try { localStorage.removeItem(AK_SEEN); } catch (e) { /* storage may be blocked */ }
  if (akPromise) {
    try { const m = await akPromise; if (m.disconnect) await m.disconnect(); } catch (e) { /* the session was already closed */ }
  }
  if (!wcPromise) return;
  try {
    const p = await wcPromise;
    if (p.session) await p.disconnect();
  } catch (e) { /* the session was already closed */ }
}

/**
 * Connecting only reads your PUBLIC address. Metraxia never asks for a seed phrase or private key.
 * kind: 'appkit' | 'passkey' | 'coinbase' | 'browser' | 'walletconnect'. Returns { provider, address, kind }.
 */
export async function connect(kind) {
  let provider;
  if (kind === 'passkey') {
    const { createBaseAccountSDK } = await import('@base-org/account');
    provider = createBaseAccountSDK({ appName: 'Metraxia', appChainIds: [8453] }).getProvider();
  } else if (kind === 'coinbase') {
    provider = providers().find((p) => p.isCoinbaseWallet || p.isCoinbaseBrowser);
    if (!provider) {
      window.location.href = 'https://go.cb-w.com/dapp?cb_url=' + encodeURIComponent(window.location.href);
      throw new Error('Opening the Coinbase Wallet app…');
    }
  } else if (kind === 'browser') {
    provider = await pickInjected();
    if (!provider) throw new Error('No wallet found in this browser. Choose All wallets to open your wallet app, or choose Passkey or Coinbase Wallet.');
  } else if (kind === 'walletconnect') {
    provider = await connectWalletConnect();
  } else if (kind === 'appkit') {
    const ready = await connectAppKit();
    return { provider: ready.provider, address: ready.address, kind };
  } else {
    throw new Error('This option is not available yet.');
  }
  const accounts = kind === 'walletconnect' ? provider.accounts : await provider.request({ method: 'eth_requestAccounts' });
  if (!accounts || !accounts[0]) throw new Error('No account was shared.');
  if (kind !== 'passkey' && kind !== 'walletconnect') await switchToBase(provider);
  return { provider, address: accounts[0], kind };
}

/** Asks the wallet to sign a plain-text message. Nothing is sent onchain and it costs no gas. */
export async function signText(session, message) {
  const hex = '0x' + Array.from(new TextEncoder().encode(message)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return session.provider.request({ method: 'personal_sign', params: [hex, session.address] });
}

/** ERC-8021 attribution suffix for a Builder Code: codes, length, schema 0, then the 16-byte marker. */
export function dataSuffix(code = BUILDER_CODE) {
  const bytes = Array.from(new TextEncoder().encode(code));
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return '0x' + hex + bytes.length.toString(16).padStart(2, '0') + '00' + '80218021802180218021802180218021';
}

async function waitReceipt(provider, hash) {
  for (let i = 0; i < 60; i++) {
    const r = await provider.request({ method: 'eth_getTransactionReceipt', params: [hash] }).catch(() => null);
    if (r) {
      if (r.status === '0x0') throw new Error('The transaction failed on Base. Nothing was swapped.');
      return r;
    }
    await sleep(2000);
  }
  throw new Error('The transaction is still pending. Check your wallet, then try again.');
}

async function callsResult(provider, id) {
  for (let i = 0; i < 60; i++) {
    const s = await provider.request({ method: 'wallet_getCallsStatus', params: [id] }).catch(() => null);
    if (s) {
      const code = s.status;
      const receipts = Array.isArray(s.receipts) ? s.receipts : [];
      if (code === 'FAILED' || (typeof code === 'number' && code >= 400)) throw new Error('The swap did not go through. Nothing was swapped.');
      if (code === 200 || code === 'CONFIRMED' || code === 'CONFIRMED_ONCHAIN') {
        if (receipts.some((r) => r && r.status === '0x0')) throw new Error('The swap failed on Base. Nothing was swapped.');
        const hash = receipts.length ? receipts[receipts.length - 1].transactionHash : undefined;
        if (!hash) throw new Error('The swap confirmed but the wallet gave no transaction hash.');
        return hash;
      }
    }
    await sleep(2000);
  }
  throw new Error('Still waiting for the swap to confirm. Check your wallet, then try again.');
}

/**
 * Sends the swap calls from the user's own wallet, with the Builder Code attached.
 * Smart wallets (passkey, Coinbase) send them as one batch and the wallet appends the code.
 * Browser wallets send each call as a transaction with the code appended to its data.
 * Returns the hash of the swap transaction.
 */
export async function sendCalls(session, calls) {
  const suffix = dataSuffix();
  const { provider, address, kind } = session;
  if (SMART_KINDS.has(kind)) {
    const send = (version) => provider.request({
      method: 'wallet_sendCalls',
      params: [{ version, chainId: BASE_CHAIN_ID, from: address, calls, capabilities: { dataSuffix: { value: suffix, optional: true } } }],
    });
    let out;
    try {
      out = await send('2.0.0');
    } catch (e) {
      const msg = String((e && e.message) || e);
      if ((e && e.code === 4001) || /reject|denied|cancel/i.test(msg) || !/version|unsupported|invalid|not supported/i.test(msg)) throw e;
      out = await send('1.0');
    }
    const id = typeof out === 'string' ? out : out && out.id;
    if (!id) throw new Error('The wallet did not accept the swap request.');
    return callsResult(provider, id);
  }
  if (kind !== 'walletconnect' && kind !== 'appkit') await switchToBase(provider);
  let last;
  for (const c of calls) {
    last = await provider.request({ method: 'eth_sendTransaction', params: [{ from: address, to: c.to, value: c.value || '0x0', data: c.data + suffix.slice(2) }] });
    await waitReceipt(provider, last);
  }
  return last;
}

/** Real USDC balance of an address on Base, read from the public Base RPC. */
export async function usdcBalance(address) {
  const data = '0x70a08231' + address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
  const r = await fetch('https://mainnet.base.org', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: USDC_BASE, data }, 'latest'] }),
  });
  const j = await r.json();
  if (!j.result) throw new Error('balance unavailable');
  return Number(BigInt(j.result)) / 1e6;
}
