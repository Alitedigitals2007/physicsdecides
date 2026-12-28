import crypto, { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * TOTP (RFC 6238) with base32 secrets and SHA-1, 6 digits, 30s step.
 * Compatible with standard authenticator apps (Google Authenticator, Authy,
 * 1Password, etc.).
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = String(input || '')
    .toUpperCase()
    .replace(/=+$/g, '')
    .replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export interface MFASecret {
  secret: string;
  uri: string;
}

export function generateMFASecret(username: string, issuer = 'Electionary'): MFASecret {
  const secret = base32Encode(crypto.randomBytes(20));
  const encodedIssuer = encodeURIComponent(issuer);
  const encodedUsername = encodeURIComponent(username);
  const uri = `otpauth://totp/${encodedIssuer}:${encodedUsername}?secret=${secret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
  return { secret, uri };
}

function hotp(key: Buffer, counter: number, digits = 6): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', key).update(buf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
}

export function generateTOTP(
  secret: string,
  options: { time?: number; step?: number; digits?: number } = {}
): string {
  const time = options.time ?? Date.now();
  const step = options.step ?? 30;
  const digits = options.digits ?? 6;
  const counter = Math.floor(time / 1000 / step);
  return hotp(base32Decode(secret), counter, digits);
}

export function verifyTOTP(
  token: string,
  secret: string,
  options: { time?: number; step?: number; window?: number } = {}
): boolean {
  const normalized = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  let key: Buffer;
  try {
    key = base32Decode(secret);
  } catch {
    return false;
  }
  if (!key.length) return false;
  const time = options.time ?? Date.now();
  const step = options.step ?? 30;
  const window = options.window ?? 1;
  const counter = Math.floor(time / 1000 / step);
  const supplied = Buffer.from(normalized);
  for (let offset = -window; offset <= window; offset++) {
    const candidateCounter = counter + offset;
    if (candidateCounter < 0) continue;
    const expected = Buffer.from(hotp(key, candidateCounter, 6));
    if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) {
      return true;
    }
  }
  return false;
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    codes.push(crypto.randomBytes(4).toString('hex'));
  }
  return codes;
}
