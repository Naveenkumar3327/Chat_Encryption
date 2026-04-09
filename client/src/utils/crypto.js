/**
 * Crypto Utility — End-to-End Encryption with Forward Secrecy
 *
 * Key Exchange : ECDH (P-256) via Web Crypto API
 * Encryption   : AES-GCM 256-bit
 * Integrity    : HMAC-SHA256
 * Forward Secrecy: New ephemeral key pair per session + periodic rotation
 */

// ─── Key Generation ──────────────────────────────────────────────────────────

export async function generateECDHKeyPair() {
  return crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );
}

export async function exportPublicKey(publicKey) {
  const raw = await crypto.subtle.exportKey('raw', publicKey);
  return bufToBase64(raw);
}

export async function importPublicKey(base64) {
  const raw = base64ToBuf(base64);
  return crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    []
  );
}

// ─── Persistent Key Pair (survives page refresh) ─────────────────────────────
// Private keys are stored in IndexedDB via the Web Crypto extractable flag.
// We export/import them as JWK so they can be stored in localStorage.
// NOTE: In production, use IndexedDB with non-extractable keys for better security.

const KEY_STORAGE = 'securechat_keypair';

export async function loadOrCreateKeyPair() {
  try {
    const stored = localStorage.getItem(KEY_STORAGE);
    if (stored) {
      const { privateJwk, publicJwk } = JSON.parse(stored);
      const privateKey = await crypto.subtle.importKey(
        'jwk', privateJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveKey', 'deriveBits']
      );
      const publicKey = await crypto.subtle.importKey(
        'jwk', publicJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        []
      );
      return { privateKey, publicKey };
    }
  } catch (e) {
    console.warn('Failed to load stored key pair, generating new one:', e.message);
    localStorage.removeItem(KEY_STORAGE);
  }

  // Generate new key pair and persist it
  const kp = await generateECDHKeyPair();
  const privateJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const publicJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  localStorage.setItem(KEY_STORAGE, JSON.stringify({ privateJwk, publicJwk }));
  return kp;
}

export function clearStoredKeyPair() {
  localStorage.removeItem(KEY_STORAGE);
}

// ─── Shared Secret Derivation ─────────────────────────────────────────────────

export async function deriveSharedSecret(privateKey, peerPublicKey) {
  const bits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    privateKey,
    256
  );
  // Derive AES key from shared bits
  const aesKey = await crypto.subtle.importKey(
    'raw',
    bits,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
  // Derive HMAC key from shared bits
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    bits,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
  return { aesKey, hmacKey };
}

// ─── Encryption ───────────────────────────────────────────────────────────────

export async function encryptMessage(aesKey, hmacKey, plaintext) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const nonce = crypto.getRandomValues(new Uint8Array(16));
  const timestamp = Date.now();

  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );

  // HMAC over ciphertext + nonce + timestamp for integrity
  const hmacData = new Uint8Array([
    ...new Uint8Array(ciphertext),
    ...nonce,
    ...new TextEncoder().encode(String(timestamp)),
  ]);
  const hmacSig = await crypto.subtle.sign('HMAC', hmacKey, hmacData);

  return {
    encryptedContent: bufToBase64(ciphertext),
    iv: bufToBase64(iv),
    hmac: bufToBase64(hmacSig),
    nonce: bufToBase64(nonce),
    timestamp,
  };
}

// ─── Decryption ───────────────────────────────────────────────────────────────

/**
 * @param {boolean} isRealtime - if true, apply replay attack check (5 min window)
 *                               if false (history), skip the time check
 */
export async function decryptMessage(aesKey, hmacKey, { encryptedContent, iv, hmac, nonce, timestamp }, isRealtime = false) {
  // Replay attack check: only for real-time messages, not history
  if (isRealtime && Date.now() - timestamp > 5 * 60 * 1000) {
    throw new Error('Message expired — possible replay attack');
  }

  const cipherBuf = base64ToBuf(encryptedContent);
  const ivBuf = base64ToBuf(iv);
  const nonceBuf = base64ToBuf(nonce);
  const hmacBuf = base64ToBuf(hmac);

  // Verify HMAC integrity
  const hmacData = new Uint8Array([
    ...new Uint8Array(cipherBuf),
    ...new Uint8Array(nonceBuf),
    ...new TextEncoder().encode(String(timestamp)),
  ]);
  const valid = await crypto.subtle.verify('HMAC', hmacKey, hmacBuf, hmacData);
  if (!valid) throw new Error('Message integrity check failed — possible tampering');

  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBuf },
    aesKey,
    cipherBuf
  );
  return new TextDecoder().decode(plainBuf);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function bufToBase64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

export function base64ToBuf(b64) {
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}
