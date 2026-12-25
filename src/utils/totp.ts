/**
 * RFC 6238 TOTP (Time-based One-Time Password) & Web Crypto AES-GCM Vault Helpers.
 * Zero external dependencies — runs strictly on standard browser/Node Web Crypto.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const VAULT_TOTP_ACCOUNT = 'alibrary.in@gmail.com';
export const VAULT_TOTP_ISSUER = 'Website Firewall Vault';
export const VAULT_MAX_FAILED_ATTEMPTS = 5;
export const VAULT_LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

export function bytesToBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32ToBytes(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/** Generates a standard 160-bit (20 byte) Base32 secret for Google Authenticator. */
export function generateBase32Secret(byteLength = 20): string {
  const buf = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(buf);
  return bytesToBase32(buf);
}

/** Formats a Base32 secret into 4-character spaced groups for easy manual entry. */
export function formatSecretForDisplay(secret: string): string {
  return secret
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, '')
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

/** Builds a standard Google Authenticator-compatible otpauth:// URI. */
export function buildOtpAuthUri(
  secretBase32: string,
  account = VAULT_TOTP_ACCOUNT,
  issuer = VAULT_TOTP_ISSUER
): string {
  const cleanSecret = secretBase32.replace(/\s+/g, '').toUpperCase();
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const query = [
    `secret=${encodeURIComponent(cleanSecret)}`,
    `issuer=${encodeURIComponent(issuer)}`,
    'algorithm=SHA1',
    'digits=6',
    'period=30',
  ].join('&');
  return `otpauth://totp/${label}?${query}`;
}

/** Generates a 6-digit RFC 6238 TOTP code for a specific Unix timestamp (ms). */
export async function generateTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  periodSec = 30
): Promise<string> {
  const keyBytes = base32ToBytes(secretBase32);
  if (keyBytes.length === 0) {
    throw new Error('Invalid Base32 TOTP secret.');
  }

  const counter = Math.floor(timestampMs / 1000 / periodSec);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const sig = new Uint8Array(
    await globalThis.crypto.subtle.sign('HMAC', cryptoKey, counterBuf)
  );
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);

  const code = (binary % 1_000_000).toString().padStart(6, '0');
  return code;
}

/** Constant-time-style equality check for 6-digit strings. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** Verifies a 6-digit TOTP code with ±1 time-step (30s) clock-skew tolerance. */
export async function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  timestampMs: number = Date.now(),
  windowSteps = 1
): Promise<boolean> {
  const clean = candidateCode.replace(/\D/g, '');
  if (!/^\d{6}$/.test(clean)) return false;

  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const expected = await generateTotpCode(
      secretBase32,
      timestampMs + delta * 30_000,
      30
    );
    if (safeEqual(clean, expected)) return true;
  }
  return false;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

async function deriveVaultAesKey(contextBinding: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(contextBinding),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts the Base32 TOTP secret at rest using AES-GCM + PBKDF2 before writing to Firestore.
 */
export async function encryptTotpSecret(
  secretBase32: string,
  contextBinding: string
): Promise<{ encryptedSecret: string; iv: string; salt: string; secretFingerprint: string }> {
  const enc = new TextEncoder();
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveVaultAesKey(contextBinding, salt);
  const cleanSecret = secretBase32.replace(/\s+/g, '').toUpperCase();
  const cipher = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      enc.encode(cleanSecret)
    )
  );

  const hashBuf = await globalThis.crypto.subtle.digest(
    'SHA-256',
    enc.encode(`${contextBinding}:${cleanSecret}`)
  );
  const secretFingerprint = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return {
    encryptedSecret: bytesToBase64(cipher),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
    secretFingerprint,
  };
}

/** Decrypts a stored AES-GCM Base32 TOTP secret from Firestore. */
export async function decryptTotpSecret(
  encryptedSecret: string,
  ivB64: string,
  saltB64: string,
  contextBinding: string
): Promise<string> {
  const salt = base64ToBytes(saltB64);
  const iv = base64ToBytes(ivB64);
  const cipher = base64ToBytes(encryptedSecret);
  const key = await deriveVaultAesKey(contextBinding, salt);
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    cipher.buffer as ArrayBuffer
  );
  return new TextDecoder().decode(plainBuf);
}

/** Seconds remaining in the current 30-second TOTP window. */
export function getTotpSecondsRemaining(timestampMs: number = Date.now()): number {
  return 30 - (Math.floor(timestampMs / 1000) % 30);
}
