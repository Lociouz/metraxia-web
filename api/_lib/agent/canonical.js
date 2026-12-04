import { createHash } from 'node:crypto';

/** Deterministic JSON: sorted keys, no whitespace. Same input always hashes the same. */
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const hashOf = (v) => sha256(canonical(v));
