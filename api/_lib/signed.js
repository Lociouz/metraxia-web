import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';

/** True when the wallet signed this message. Works for passkey smart wallets too. */
export async function verifySigned({ address, message, signature }) {
  try {
    const client = createPublicClient({ chain: base, transport: http(process.env.BASE_RPC_URL || undefined) });
    return Boolean(await client.verifyMessage({ address, message, signature }));
  } catch {
    return false;
  }
}
