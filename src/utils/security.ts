/**
 * Pure-JS cryptographic password hashing (PBKDF2-HMAC-SHA256), URL scheme validation,
 * and input sanitization compatible with Expo Go (Hermes), React Native Web, and Node.
 */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_INIT = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    let codePoint = str.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = ((codePoint - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i += 1;
      }
    }
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error('Invalid hex string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function sha256Bytes(data: Uint8Array): Uint8Array {
  const len = data.length;
  const bitLenHi = Math.floor(len / 0x20000000);
  const bitLenLo = (len << 3) >>> 0;

  // Pad to multiple of 64 bytes with 0x80 + zeros + 8-byte big-endian bit length
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data, 0);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  const H = new Uint32Array(SHA256_INIT);
  const W = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let a = H[0];
    let b = H[1];
    let c = H[2];
    let d = H[3];
    let e = H[4];
    let f = H[5];
    let g = H[6];
    let h = H[7];

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) {
    outView.setUint32(i * 4, H[i], false);
  }
  return out;
}

export function sha256Hex(message: string): string {
  return bytesToHex(sha256Bytes(utf8ToBytes(message)));
}

export function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  let normalizedKey = key;
  if (normalizedKey.length > blockSize) {
    normalizedKey = sha256Bytes(normalizedKey);
  }

  const keyBlock = new Uint8Array(blockSize);
  keyBlock.set(normalizedKey, 0);

  const oKeyPad = new Uint8Array(blockSize + 32);
  const iKeyPad = new Uint8Array(blockSize + message.length);

  for (let i = 0; i < blockSize; i += 1) {
    oKeyPad[i] = keyBlock[i] ^ 0x5c;
    iKeyPad[i] = keyBlock[i] ^ 0x36;
  }
  iKeyPad.set(message, blockSize);

  const innerHash = sha256Bytes(iKeyPad);
  oKeyPad.set(innerHash, blockSize);
  return sha256Bytes(oKeyPad);
}

/**
 * RFC 2898 PBKDF2-HMAC-SHA256 (1 block = 32 bytes / 256-bit derived key).
 */
export function pbkdf2Sha256(
  password: string,
  salt: Uint8Array,
  iterations: number
): Uint8Array {
  const passBytes = utf8ToBytes(password);
  const saltBlock = new Uint8Array(salt.length + 4);
  saltBlock.set(salt, 0);
  // INT_32_BE(1)
  saltBlock[salt.length + 3] = 1;

  let u = hmacSha256(passBytes, saltBlock);
  const dk = new Uint8Array(u);

  for (let i = 1; i < iterations; i += 1) {
    u = hmacSha256(passBytes, u);
    for (let j = 0; j < dk.length; j += 1) {
      dk[j] ^= u[j];
    }
  }

  return dk;
}

const HASH_PREFIX = 'pbkdf2-sha256$v1$';
const DEFAULT_ITERATIONS = 1000;
const MAX_VERIFY_ITERATIONS = 100_000;

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    const seed = `${Date.now()}-${Math.random()}-${Math.random()}`;
    const digest = sha256Bytes(utf8ToBytes(seed));
    for (let i = 0; i < byteLength; i += 1) {
      bytes[i] = digest[i % digest.length] ^ Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export function hashPassword(
  password: string,
  saltHex = generateSaltHex(16),
  iterations = DEFAULT_ITERATIONS
): string {
  const saltBytes = hexToBytes(saltHex);
  const dk = pbkdf2Sha256(password, saltBytes, iterations);
  return `${HASH_PREFIX}${iterations}$${saltHex.toLowerCase()}$${bytesToHex(dk)}`;
}

export function isPasswordHash(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith(HASH_PREFIX)) return false;
  const parts = value.split('$');
  if (parts.length !== 5) return false;
  const iterations = Number(parts[2]);
  return (
    Number.isInteger(iterations) &&
    iterations >= 1 &&
    iterations <= MAX_VERIFY_ITERATIONS &&
    /^[0-9a-f]{16,128}$/i.test(parts[3]) &&
    /^[0-9a-f]{64}$/i.test(parts[4])
  );
}

export function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== 'string' || !isPasswordHash(storedHash)) {
    return false;
  }
  try {
    const [, , iterStr, saltHex, expectedHex] = storedHash.split('$');
    const iterations = Number(iterStr);
    const dk = pbkdf2Sha256(password, hexToBytes(saltHex), iterations);
    return constantTimeEqual(bytesToHex(dk), expectedHex.toLowerCase());
  } catch {
    return false;
  }
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.trim().length < 6) {
    return { valid: false, reason: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'รหัสผ่านต้องไม่เกิน 128 ตัวอักษร' };
  }
  return { valid: true };
}

// ============================================================================
// URL Scheme Validation & Input Sanitization
// ============================================================================

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;
const CONTROL_CHARS_GLOBAL_RE = /[\u0000-\u001F\u007F]/g;
const CONTROL_CHARS_KEEP_NEWLINE_RE = /[\u0000-\u0009\u000B-\u001F\u007F]/g;

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|heic|heif|avif);base64,[A-Za-z0-9+/=\s]+$/i;

function isValidHttpUrl(trimmed: string): boolean {
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Validates external links (e.g. contactLineUrl) — strictly allows ONLY https: and http:.
 * Blocks javascript:, vbscript:, data:, file:, content:, protocol-relative //, and control chars.
 */
export function isSafeExternalUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048 || CONTROL_CHARS_RE.test(trimmed)) return false;
  return isValidHttpUrl(trimmed);
}

/**
 * Validates image/media URIs (product images, banners, payment slips).
 * Strictly allows ONLY: https:, http:, file:, content:, ph:, blob:, and raster data:image/*.
 * Blocks javascript:, vbscript:, data:text/html, data:image/svg+xml, and control chars.
 */
export function isSafeMediaUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed)) return false;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return trimmed.length <= 4096 && isValidHttpUrl(trimmed);
  }
  if (lower.startsWith('file://')) {
    return trimmed.length > 7 && trimmed.length <= 4096;
  }
  if (lower.startsWith('content://')) {
    return trimmed.length > 10 && trimmed.length <= 4096;
  }
  if (lower.startsWith('ph://')) {
    return trimmed.length > 5 && trimmed.length <= 4096;
  }
  if (lower.startsWith('blob:')) {
    // Allow browser blob: URLs (e.g., blob:http://localhost:8081/uuid or blob:https://...)
    return /^blob:(?:https?:\/\/|null\/)/i.test(trimmed) && trimmed.length <= 2048;
  }
  if (lower.startsWith('data:image/')) {
    // Allow raster base64 data URIs up to ~10MB (explicitly blocks data:image/svg+xml)
    return trimmed.length <= 14_000_000 && SAFE_DATA_IMAGE_RE.test(trimmed);
  }
  return false;
}

export function assertSafeExternalUrl(raw: string, fieldLabel = 'ลิงก์ URL'): string {
  const trimmed = raw.trim();
  if (!isSafeExternalUrl(trimmed)) {
    throw new Error(`${fieldLabel}ไม่ถูกต้อง (รองรับเฉพาะ https:// หรือ http:// เท่านั้น)`);
  }
  return trimmed;
}

export function assertSafeMediaUrl(raw: string, fieldLabel = 'URL รูปภาพ'): string {
  const trimmed = raw.trim();
  if (!isSafeMediaUrl(trimmed)) {
    throw new Error(
      `${fieldLabel}ไม่ปลอดภัยหรือไม่รองรับ (รองรับเฉพาะ https, http, file, content, ph, blob หรือ data:image)`
    );
  }
  return trimmed;
}

export function sanitizeText(
  value: unknown,
  maxLength = 500,
  options?: { allowNewlines?: boolean }
): string {
  if (typeof value !== 'string') return '';
  const cleaned = options?.allowNewlines
    ? value.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS_KEEP_NEWLINE_RE, '')
    : value.replace(CONTROL_CHARS_GLOBAL_RE, ' ');
  return cleaned.trim().slice(0, maxLength);
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254 || CONTROL_CHARS_RE.test(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidHexColor(hex: string): boolean {
  return /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(hex.trim());
}
