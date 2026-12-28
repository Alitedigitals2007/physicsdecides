import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import {
  splitSecret,
  reconstructSecret,
  formatShare,
  parseShare,
  normalizeShare,
  hashShare,
} from '../../lib/shamir';
import {
  generateElectionKeyPair,
  encryptBallotForPublicKey,
  decryptBallotWithPrivateKey,
  encryptBallot,
  decryptBallot,
} from '../../lib/ballot';

describe('Shamir secret sharing over GF(256)', () => {
  it('reconstructs the secret from any threshold subset', () => {
    const secret = randomBytes(32);
    const shares = splitSecret(secret, 3, 5);
    expect(shares).toHaveLength(5);
    const combos = [
      [0, 1, 2],
      [0, 2, 4],
      [1, 3, 4],
      [2, 3, 4],
    ];
    for (const combo of combos) {
      const recovered = reconstructSecret(combo.map((i) => shares[i]));
      expect(recovered.equals(secret)).toBe(true);
    }
  });

  it('reconstructs when more than threshold shares are supplied', () => {
    const secret = Buffer.from('physics-department-ballot-key');
    const shares = splitSecret(secret, 2, 4);
    const recovered = reconstructSecret(shares);
    expect(recovered.equals(secret)).toBe(true);
  });

  it('does not reveal the secret with fewer than threshold shares', () => {
    const secret = randomBytes(16);
    const shares = splitSecret(secret, 3, 5);
    const partial = reconstructSecret(shares.slice(0, 2));
    expect(partial.equals(secret)).toBe(false);
  });

  it('formats, parses, normalizes and hashes shares', () => {
    const shares = splitSecret(randomBytes(8), 2, 2);
    const text = formatShare(shares[0]);
    expect(text).toMatch(/^1:[0-9a-f]+$/);
    expect(normalizeShare(` 1 : ${shares[0].share.toString('hex').toUpperCase()} `)).toBe(text);
    expect(parseShare(text).index).toBe(1);
    expect(parseShare(text).share.equals(shares[0].share)).toBe(true);
    expect(hashShare(text)).toHaveLength(64);
    expect(hashShare(text)).toBe(hashShare(normalizeShare(text)));
  });

  it('rejects malformed inputs', () => {
    expect(() => splitSecret(Buffer.alloc(0), 2, 2)).toThrow();
    expect(() => splitSecret(randomBytes(4), 1, 2)).toThrow();
    expect(() => splitSecret(randomBytes(4), 3, 2)).toThrow();
    expect(() => splitSecret(randomBytes(4), 2, 256)).toThrow();
    expect(() => parseShare('not-a-share')).toThrow();
    expect(() => parseShare('0:abcd')).toThrow();
    expect(() => parseShare('1:abc')).toThrow();
    expect(() => reconstructSecret([])).toThrow();
  });
});

describe('Ballot encryption (X25519 ECIES)', () => {
  it('encrypts and decrypts with the election key pair', () => {
    const { publicKey, privateKey } = generateElectionKeyPair();
    const payload = {
      election_id: 'e1',
      selections: [{ position_id: 'p1', candidate_ids: ['c1', 'c2'] }],
    };
    const encrypted = encryptBallotForPublicKey(payload, publicKey);
    expect(encrypted.ephemeral_public_key).toBeTruthy();
    expect(encrypted.ciphertext).not.toContain('c1');
    const decrypted = decryptBallotWithPrivateKey(encrypted, privateKey, publicKey);
    expect(decrypted).toEqual(payload);
  });

  it('fails with the wrong private key or tampered ciphertext', () => {
    const first = generateElectionKeyPair();
    const second = generateElectionKeyPair();
    const encrypted = encryptBallotForPublicKey({ selections: [] }, first.publicKey);
    expect(() =>
      decryptBallotWithPrivateKey(encrypted, second.privateKey, second.publicKey)
    ).toThrow();
    const raw = Buffer.from(encrypted.ciphertext, 'base64');
    raw[0] = raw[0] ^ 0xff;
    const tampered = { ...encrypted, ciphertext: raw.toString('base64') };
    expect(() =>
      decryptBallotWithPrivateKey(tampered, first.privateKey, first.publicKey)
    ).toThrow();
  });

  it('round-trips legacy AES ballot encryption', () => {
    const payload = { election_id: 'e1', selections: [{ abstain: true }] };
    const encrypted = encryptBallot(payload);
    expect(decryptBallot(encrypted)).toEqual(payload);
  });
});
