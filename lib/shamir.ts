import { createHash, randomBytes } from 'node:crypto';

/**
 * Shamir Secret Sharing over GF(256) (AES polynomial 0x11b).
 *
 * Splits a secret byte string into `totalShares` shares where any
 * `threshold` shares reconstruct the original secret. Used to split the
 * per-election X25519 ballot decryption key among trustees.
 */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(function initTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    let next = (x << 1) ^ x;
    if (next & 0x100) next ^= 0x11b;
    x = next;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function gfDiv(a: number, b: number): number {
  if (a === 0) return 0;
  if (b === 0) throw new Error('Division by zero in GF(256)');
  return EXP[(LOG[a] - LOG[b] + 255) % 255];
}

function gfPow(a: number, power: number): number {
  if (power === 0) return 1;
  if (a === 0) return 0;
  return EXP[(LOG[a] * power) % 255];
}

export interface ShamirShare {
  index: number;
  share: Buffer;
}

export function splitSecret(secret: Buffer, threshold: number, totalShares: number): ShamirShare[] {
  if (!Number.isInteger(threshold) || !Number.isInteger(totalShares)) {
    throw new Error('threshold and totalShares must be integers');
  }
  if (threshold < 2) throw new Error('threshold must be at least 2');
  if (totalShares < threshold) throw new Error('totalShares must be at least threshold');
  if (totalShares > 255) throw new Error('totalShares must be at most 255');
  if (secret.length === 0) throw new Error('secret must not be empty');

  const shares: ShamirShare[] = [];
  for (let index = 1; index <= totalShares; index++) {
    shares.push({ index, share: Buffer.alloc(secret.length) });
  }

  for (let byteIdx = 0; byteIdx < secret.length; byteIdx++) {
    const coeffs = new Uint8Array(threshold);
    coeffs[0] = secret[byteIdx];
    const rand = randomBytes(threshold - 1);
    for (let j = 1; j < threshold; j++) coeffs[j] = rand[j - 1];

    for (const { index, share } of shares) {
      let value = 0;
      for (let j = threshold - 1; j >= 0; j--) {
        value = gfMul(value, index) ^ coeffs[j];
      }
      share[byteIdx] = value;
    }
  }
  return shares;
}

export function reconstructSecret(shares: ShamirShare[]): Buffer {
  if (shares.length === 0) throw new Error('At least one share is required');
  const length = shares[0].share.length;
  const seen = new Set<number>();
  for (const s of shares) {
    if (!Number.isInteger(s.index) || s.index < 1 || s.index > 255) {
      throw new Error('Share index must be between 1 and 255');
    }
    if (seen.has(s.index)) throw new Error('Duplicate share index');
    seen.add(s.index);
    if (s.share.length !== length) throw new Error('All shares must have the same length');
  }

  const secret = Buffer.alloc(length);
  for (let byteIdx = 0; byteIdx < length; byteIdx++) {
    let value = 0;
    for (let i = 0; i < shares.length; i++) {
      let numerator = 1;
      let denominator = 1;
      for (let j = 0; j < shares.length; j++) {
        if (i === j) continue;
        numerator = gfMul(numerator, shares[j].index);
        denominator = gfMul(denominator, shares[i].index ^ shares[j].index);
      }
      const lagrange = gfDiv(numerator, denominator);
      value ^= gfMul(shares[i].share[byteIdx], lagrange);
    }
    secret[byteIdx] = value;
  }
  return secret;
}

export function formatShare(share: ShamirShare): string {
  return `${share.index}:${share.share.toString('hex')}`;
}

export function parseShare(value: string): ShamirShare {
  const match = /^\s*(\d{1,3})\s*:\s*([0-9a-fA-F]+)\s*$/.exec(value || '');
  if (!match) throw new Error('Share must be formatted as <index>:<hex>');
  const index = Number(match[1]);
  if (index < 1 || index > 255) throw new Error('Share index must be between 1 and 255');
  if (match[2].length % 2 !== 0) throw new Error('Share hex has odd length');
  return { index, share: Buffer.from(match[2], 'hex') };
}

export function normalizeShare(value: string): string {
  const parsed = parseShare(value);
  return formatShare(parsed);
}

export function hashShare(value: string): string {
  return createHash('sha256').update(normalizeShare(value)).digest('hex');
}

// Expose GF helpers for tests.
export const __gf = { gfMul, gfDiv, gfPow };
