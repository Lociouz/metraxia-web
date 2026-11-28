// Wallet connection for the Metraxia app.
// Connecting only reads your PUBLIC address. Metraxia never asks for a seed phrase or private key.
const BASE_CHAIN_ID = '0x2105';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

export const shortAddr = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');

function providers() {
  const eth = typeof window !== 'undefined' ? window.ethereum : undefined;
  if (!eth) return [];
  return Array.isArray(eth.providers) && eth.providers.length ? eth.providers : [eth];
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

/** kind: 'passkey' | 'coinbase' | 'browser'. Returns { provider, address, kind }. */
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
    const list = providers();
    provider = list.find((p) => !p.isCoinbaseWallet) ?? list[0];
    if (!provider) throw new Error('No browser wallet found. Install MetaMask or Rabby, or pick another option.');
  } else {
    throw new Error('This option is not available yet.');
  }
  const accounts = await provider.request({ method: 'eth_requestAccounts' });
  if (!accounts || !accounts[0]) throw new Error('No account was shared.');
  if (kind !== 'passkey') await switchToBase(provider);
  return { provider, address: accounts[0], kind };
}

/** Asks the wallet to sign a plain-text message. Nothing is sent onchain and it costs no gas. */
export async function signText(session, message) {
  const hex = '0x' + Array.from(new TextEncoder().encode(message)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return session.provider.request({ method: 'personal_sign', params: [hex, session.address] });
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
