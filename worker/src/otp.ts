export const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_CHALLENGE_COOKIE = 'eduman_otp_challenge';
export const OTP_VERIFIED_COOKIE = 'eduman_otp_verified';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

interface ChallengeRecord {
  uid: string;
  email: string;
  exp: number;
  attempts: number;
  used: boolean;
}

interface VerifiedRecord {
  uid: string;
  email: string;
  verifiedAt: number;
}

const challengeStore = new Map<string, ChallengeRecord>();
const verifiedStore = new Map<string, VerifiedRecord>();
const sendBuckets = new Map<string, { count: number; resetAt: number; lastSentAt: number }>();

function pruneStores(): void {
  const now = Date.now();
  if (challengeStore.size > 2000) {
    for (const [k, v] of challengeStore.entries()) {
      if (v.exp <= now || v.used) challengeStore.delete(k);
    }
  }
  if (verifiedStore.size > 2000) {
    for (const [k, v] of verifiedStore.entries()) {
      if (now - v.verifiedAt > 24 * 60 * 60 * 1000) verifiedStore.delete(k);
    }
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(`${normalized}${pad}`);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

async function importHmacKey(rawSecret: Uint8Array): Promise<CryptoKey> {
  const normalized = new Uint8Array(rawSecret.length);
  normalized.set(rawSecret);
  return crypto.subtle.importKey(
    'raw',
    normalized,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function deriveOtpSecretKey(
  resendApiKey: string,
  firebaseProjectId: string,
): Promise<CryptoKey> {
  const cleanKey = resendApiKey.trim();
  if (!cleanKey || cleanKey === 'MY_RESEND_API_KEY') {
    throw new Error('RESEND_NOT_CONFIGURED');
  }
  const masterKey = await importHmacKey(encoder.encode(cleanKey));
  const derivedBytes = await crypto.subtle.sign(
    'HMAC',
    masterKey,
    encoder.encode(`eduman-otp-v1:${firebaseProjectId}`),
  );
  return importHmacKey(new Uint8Array(derivedBytes));
}

async function hmacBase64Url(key: CryptoKey, data: string): Promise<string> {
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

function generateSixDigitOtp(): string {
  const range = 900_000;
  const maxUnbiased = 4_294_967_296 - (4_294_967_296 % range);
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxUnbiased) {
      return String(100_000 + (buf[0] % range));
    }
  }
}

function generateRandomHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function formatSessionCookie(name: string, value: string, maxAgeSec: number): string {
  const encoded = encodeURIComponent(value);
  return `${name}=${encoded}; Path=/; Max-Age=${Math.max(0, Math.floor(maxAgeSec))}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function checkWorkerOtpSendLimit(uid: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = sendBuckets.get(uid);
  if (!existing || existing.resetAt <= now) {
    sendBuckets.set(uid, { count: 1, resetAt: now + 15 * 60 * 1000, lastSentAt: now });
    return { allowed: true, retryAfterSec: 0 };
  }
  const sinceLast = now - existing.lastSentAt;
  if (sinceLast < OTP_RESEND_COOLDOWN_MS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((OTP_RESEND_COOLDOWN_MS - sinceLast) / 1000),
    };
  }
  if (existing.count >= 5) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((existing.resetAt - now) / 1000),
    };
  }
  existing.count += 1;
  existing.lastSentAt = now;
  return { allowed: true, retryAfterSec: 0 };
}

export async function createWorkerOtpChallenge(params: {
  uid: string;
  email: string;
  resendApiKey: string;
  firebaseProjectId: string;
}): Promise<{
  code: string;
  expiresAt: number;
  challengeToken: string;
}> {
  pruneStores();
  const secretKey = await deriveOtpSecretKey(params.resendApiKey, params.firebaseProjectId);
  const cleanEmail = params.email.trim().toLowerCase();
  const code = generateSixDigitOtp();
  const jti = generateRandomHex(16);
  const expiresAt = Date.now() + OTP_EXPIRY_MS;

  for (const [key, rec] of challengeStore.entries()) {
    if (rec.uid === params.uid && !rec.used) {
      rec.used = true;
      challengeStore.set(key, rec);
    }
  }

  challengeStore.set(jti, {
    uid: params.uid,
    email: cleanEmail,
    exp: expiresAt,
    attempts: 0,
    used: false,
  });

  const codeHash = await hmacBase64Url(
    secretKey,
    `${jti}|${params.uid}|${cleanEmail}|${code}|${expiresAt}`,
  );
  const payloadObj = { jti, uid: params.uid, email: cleanEmail, exp: expiresAt, codeHash };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payloadObj)));
  const sig = await hmacBase64Url(secretKey, payloadB64);

  return {
    code,
    expiresAt,
    challengeToken: `${payloadB64}.${sig}`,
  };
}

export async function verifyWorkerOtpChallenge(params: {
  uid: string;
  email: string;
  code: string;
  challengeToken: string;
  resendApiKey: string;
  firebaseProjectId: string;
}): Promise<{ ok: true; verifiedToken: string } | { ok: false; error: string; status: number }> {
  const secretKey = await deriveOtpSecretKey(params.resendApiKey, params.firebaseProjectId);
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanCode = params.code.replace(/\s+/g, '');

  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Enter the 6-digit verification code.', status: 400 };
  }

  const parts = params.challengeToken.split('.');
  if (parts.length !== 2) {
    return {
      ok: false,
      error: 'Verification code expired or invalid. Request a new code.',
      status: 400,
    };
  }

  const [payloadB64, sig] = parts;
  const expectedSig = await hmacBase64Url(secretKey, payloadB64);
  if (!constantTimeEqualStrings(sig, expectedSig)) {
    return {
      ok: false,
      error: 'Invalid verification session. Request a new code.',
      status: 400,
    };
  }

  let parsed: { jti: string; uid: string; email: string; exp: number; codeHash: string };
  try {
    const json = decoder.decode(fromBase64Url(payloadB64));
    parsed = JSON.parse(json) as {
      jti: string;
      uid: string;
      email: string;
      exp: number;
      codeHash: string;
    };
  } catch {
    return {
      ok: false,
      error: 'Invalid verification session. Request a new code.',
      status: 400,
    };
  }

  if (parsed.uid !== params.uid || parsed.email !== cleanEmail) {
    return { ok: false, error: 'Verification code does not match this account.', status: 403 };
  }

  if (Date.now() > parsed.exp) {
    return {
      ok: false,
      error: 'This 6-digit code has expired after 10 minutes. Request a new code.',
      status: 400,
    };
  }

  const record = challengeStore.get(parsed.jti);
  if (record) {
    if (record.used) {
      return {
        ok: false,
        error: 'This code has already been used. Request a new code.',
        status: 400,
      };
    }
    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      return {
        ok: false,
        error: 'Too many incorrect attempts. Request a new 6-digit code.',
        status: 429,
      };
    }
  }

  const candidateHash = await hmacBase64Url(
    secretKey,
    `${parsed.jti}|${params.uid}|${cleanEmail}|${cleanCode}|${parsed.exp}`,
  );

  if (!constantTimeEqualStrings(candidateHash, parsed.codeHash)) {
    if (record) {
      record.attempts += 1;
      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        record.used = true;
      }
      challengeStore.set(parsed.jti, record);
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
      if (remaining === 0) {
        return {
          ok: false,
          error: 'Too many incorrect attempts. Request a new 6-digit code.',
          status: 429,
        };
      }
      return {
        ok: false,
        error: `Incorrect 6-digit code. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`,
        status: 400,
      };
    }
    return { ok: false, error: 'Incorrect 6-digit code.', status: 400 };
  }

  if (record) {
    record.used = true;
    challengeStore.set(parsed.jti, record);
  }

  const verifiedAt = Date.now();
  verifiedStore.set(params.uid, { uid: params.uid, email: cleanEmail, verifiedAt });

  const vPayload = toBase64Url(
    encoder.encode(JSON.stringify({ uid: params.uid, email: cleanEmail, verifiedAt })),
  );
  const vSig = await hmacBase64Url(secretKey, `v:${vPayload}`);

  return { ok: true, verifiedToken: `${vPayload}.${vSig}` };
}

export async function isWorkerOtpVerified(params: {
  uid: string;
  email: string;
  verifiedCookieToken?: string;
  resendApiKey?: string;
  firebaseProjectId: string;
}): Promise<boolean> {
  const cleanEmail = params.email.trim().toLowerCase();
  const mem = verifiedStore.get(params.uid);
  if (mem && mem.email === cleanEmail) {
    return true;
  }

  const token = params.verifiedCookieToken;
  const apiKey = params.resendApiKey?.trim();
  if (!token || !apiKey || apiKey === 'MY_RESEND_API_KEY') {
    return false;
  }

  try {
    const secretKey = await deriveOtpSecretKey(apiKey, params.firebaseProjectId);
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [vPayload, vSig] = parts;
    const expected = await hmacBase64Url(secretKey, `v:${vPayload}`);
    if (!constantTimeEqualStrings(vSig, expected)) return false;
    const parsed = JSON.parse(decoder.decode(fromBase64Url(vPayload))) as VerifiedRecord;
    return parsed.uid === params.uid && parsed.email === cleanEmail;
  } catch {
    return false;
  }
}
