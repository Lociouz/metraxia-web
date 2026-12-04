import { createPrivateKey, createPublicKey, sign as nodeSign, verify as nodeVerify } from 'node:crypto';

// PKCS8 wrapper that turns a 32-byte seed into an ed25519 private key.
const PKCS8_ED25519_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

export function signHex(privateKey, messageHex) {
  return nodeSign(null, Buffer.from(messageHex, 'hex'), privateKey).toString('hex');
}

export function verifyHex(publicKey, messageHex, signatureHex) {
  try {
    return nodeVerify(null, Buffer.from(messageHex, 'hex'), publicKey, Buffer.from(signatureHex, 'hex'));
  } catch {
    return false;
  }
}

/** The agent's signing key comes from AGENT_SEED: 64 hex characters (32 bytes). */
export function signerFromEnv(env = process.env) {
  const seed = String(env.AGENT_SEED ?? '').trim();
  if (!/^[0-9a-fA-F]{64}$/.test(seed)) throw new Error('AGENT_SEED is missing or wrong. It must be 64 hex characters.');
  const privateKey = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, Buffer.from(seed, 'hex')]), format: 'der', type: 'pkcs8' });
  const publicKey = createPublicKey(privateKey);
  const publicHex = publicKey.export({ type: 'spki', format: 'der' }).toString('hex');
  return { privateKey, publicKey, publicHex };
}
