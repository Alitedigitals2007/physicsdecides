import { describe, it, expect } from 'vitest';
import {
  base32Encode,
  base32Decode,
  generateMFASecret,
  generateTOTP,
  verifyTOTP,
} from '../../lib/mfa';

describe('base32', () => {
  it('round-trips arbitrary bytes', () => {
    const buf = Buffer.from('12345678901234567890', 'ascii');
    const encoded = base32Encode(buf);
    expect(encoded).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(encoded).equals(buf)).toBe(true);
  });

  it('rejects invalid characters', () => {
    expect(() => base32Decode('!!!!')).toThrow();
  });
});

describe('TOTP (RFC 6238)', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

  it('matches RFC 6238 test vectors (6-digit truncation)', () => {
    expect(generateTOTP(secret, { time: 59000, digits: 6 })).toBe('287082');
    expect(generateTOTP(secret, { time: 1111111109000, digits: 6 })).toBe('081804');
    expect(generateTOTP(secret, { time: 1234567890000, digits: 6 })).toBe('005924');
  });

  it('verifies current and adjacent windows, rejects distant codes', () => {
    const now = 1_700_000_000_000;
    const code = generateTOTP(secret, { time: now });
    expect(verifyTOTP(code, secret, { time: now })).toBe(true);
    expect(verifyTOTP(code, secret, { time: now + 30_000 })).toBe(true);
    expect(verifyTOTP(code, secret, { time: now + 120_000 })).toBe(false);
    expect(verifyTOTP('000000', secret, { time: now })).toBe(false);
    expect(verifyTOTP('abcdef', secret, { time: now })).toBe(false);
  });

  it('generates authenticator-compatible secrets and URIs', () => {
    const { secret: generated, uri } = generateMFASecret('admin@physics.com');
    expect(generated).toMatch(/^[A-Z2-7]+$/);
    expect(base32Decode(generated)).toHaveLength(20);
    expect(uri).toContain('otpauth://totp/Electionary:admin%40physics.com');
    expect(uri).toContain(`secret=${generated}`);
    const now = Date.now();
    expect(verifyTOTP(generateTOTP(generated, { time: now }), generated, { time: now })).toBe(true);
  });
});
