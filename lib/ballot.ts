import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

/**
 * Ballot encryption helpers.
 *
 * Two modes are supported:
 *  - Election public-key mode (recommended): ballots are encrypted to a
 *    per-election X25519 public key using ephemeral ECDH + HKDF-SHA256 +
 *    AES-256-GCM (ECIES). The matching private key is generated when voting
 *    opens, split with Shamir Secret Sharing among trustees, and discarded.
 *    Decryption requires a threshold of trustee key shares.
 *  - Legacy mode: AES-256-GCM under the global BALLOT_ENCRYPTION_KEY. Used
 *    only when an election has no ballot public key configured.
 *
 * NOTE: This is still a custom, unreviewed implementation. It is not an
 * end-to-end verifiable voting protocol and must be independently reviewed
 * before a real departmental election (spec §10, §26).
 */

function getKey(): Buffer {
  const raw = process.env.BALLOT_ENCRYPTION_KEY || 'dev-ballot-key-change-me';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  return createHash('sha256').update(raw).digest();
}

export interface EncryptedBallot {
  ciphertext: string;
  iv: string;
  auth_tag: string;
}

export interface EncryptedBallotEnvelope extends EncryptedBallot {
  ephemeral_public_key: string;
}

export function encryptBallot(payload: unknown): EncryptedBallot {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getKey(), iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    auth_tag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptBallot(ballot: EncryptedBallot): unknown {
  const decipher = createDecipheriv(
    'aes-256-gcm',
    getKey(),
    Buffer.from(ballot.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(ballot.auth_tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ballot.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}

const ECIES_INFO = 'electionary-ballot-eci-v1';

function publicKeyFromRaw(rawBase64Url: string) {
  return createPublicKey({
    key: { kty: 'OKP', crv: 'X25519', x: rawBase64Url },
    format: 'jwk',
  });
}

function privateKeyFromRaw(rawPrivate: Buffer, rawPublic?: string) {
  const jwk: Record<string, string> = {
    kty: 'OKP',
    crv: 'X25519',
    d: rawPrivate.toString('base64url'),
  };
  if (rawPublic) jwk.x = rawPublic;
  return createPrivateKey({ key: jwk, format: 'jwk' });
}

function deriveKey(sharedSecret: Buffer): Buffer {
  const derived = hkdfSync('sha256', sharedSecret, Buffer.alloc(0), Buffer.from(ECIES_INFO), 32);
  return Buffer.from(derived);
}

export function generateElectionKeyPair(): { publicKey: string; privateKey: Buffer } {
  const { publicKey, privateKey } = generateKeyPairSync('x25519');
  const pubJwk = publicKey.export({ format: 'jwk' }) as { x?: string };
  const privJwk = privateKey.export({ format: 'jwk' }) as { d?: string };
  if (!pubJwk.x || !privJwk.d) throw new Error('Failed to export election key pair');
  return { publicKey: pubJwk.x, privateKey: Buffer.from(privJwk.d, 'base64url') };
}

export function encryptBallotForPublicKey(
  payload: unknown,
  electionPublicKey: string
): EncryptedBallotEnvelope {
  const ephemeral = generateKeyPairSync('x25519');
  const ephPubJwk = ephemeral.publicKey.export({ format: 'jwk' }) as { x?: string };
  if (!ephPubJwk.x) throw new Error('Failed to export ephemeral public key');

  const shared = diffieHellman({
    privateKey: ephemeral.privateKey,
    publicKey: publicKeyFromRaw(electionPublicKey),
  });
  const key = deriveKey(shared);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    auth_tag: cipher.getAuthTag().toString('base64'),
    ephemeral_public_key: ephPubJwk.x,
  };
}

export function decryptBallotWithPrivateKey(
  ballot: EncryptedBallotEnvelope,
  privateKeyRaw: Buffer,
  electionPublicKey?: string
): unknown {
  const privateKey = privateKeyFromRaw(privateKeyRaw, electionPublicKey);
  const shared = diffieHellman({
    privateKey,
    publicKey: publicKeyFromRaw(ballot.ephemeral_public_key),
  });
  const key = deriveKey(shared);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ballot.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(ballot.auth_tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ballot.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}
