import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';

function loadFirebaseProjectId(): string {
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId) return parsed.projectId;
  } catch {
    // Fallback for environments running from other working directories
  }
  return process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'gen-lang-client-0216219597';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

export const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_CHALLENGE_COOKIE = 'eduman_otp_challenge';
export const OTP_VERIFIED_COOKIE = 'eduman_otp_verified';

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);
const remoteJwks = createRemoteJWKSet(FIREBASE_JWKS_URL);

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

function pruneStores() {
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

export async function verifyFirebaseCallerForOtp(authHeader: string | null): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
}> {
  const match = authHeader ? /^Bearer\s+(.+)$/i.exec(authHeader.trim()) : null;
  const token = match?.[1] ?? '';
  if (!token || token.length > 8192) {
    throw new Error('UNAUTHENTICATED');
  }

  const { payload } = await jwtVerify(token, remoteJwks, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
    algorithms: ['RS256'],
  });

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!uid || !email) {
    throw new Error('UNAUTHENTICATED');
  }

  return {
    uid,
    email,
    emailVerified: payload.email_verified === true,
  };
}

function getSigningSecret(): Buffer {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_RESEND_API_KEY') {
    throw new Error('RESEND_NOT_CONFIGURED');
  }
  return crypto
    .createHmac('sha256', apiKey)
    .update(`eduman-otp-v1:${FIREBASE_PROJECT_ID}`)
    .digest();
}

function signBlob(secret: Buffer, data: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

function safeEqualHexOrB64(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function checkOtpSendLimit(uid: string): { allowed: boolean; retryAfterSec: number } {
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

export function createOtpChallenge(uid: string, email: string): {
  code: string;
  expiresAt: number;
  challengeToken: string;
} {
  pruneStores();
  const secret = getSigningSecret();
  const cleanEmail = email.trim().toLowerCase();
  const code = String(crypto.randomInt(100000, 1000000));
  const jti = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + OTP_EXPIRY_MS;

  for (const [key, rec] of challengeStore.entries()) {
    if (rec.uid === uid && !rec.used) {
      rec.used = true;
      challengeStore.set(key, rec);
    }
  }

  challengeStore.set(jti, {
    uid,
    email: cleanEmail,
    exp: expiresAt,
    attempts: 0,
    used: false,
  });

  const codeHash = crypto
    .createHmac('sha256', secret)
    .update(`${jti}|${uid}|${cleanEmail}|${code}|${expiresAt}`)
    .digest('base64url');

  const payloadObj = { jti, uid, email: cleanEmail, exp: expiresAt, codeHash };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = signBlob(secret, payloadB64);

  return {
    code,
    expiresAt,
    challengeToken: `${payloadB64}.${sig}`,
  };
}

export function verifyOtpChallenge(params: {
  uid: string;
  email: string;
  code: string;
  challengeToken: string;
}): { ok: true; verifiedToken: string } | { ok: false; error: string; status: number } {
  const secret = getSigningSecret();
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
  const expectedSig = signBlob(secret, payloadB64);
  if (!safeEqualHexOrB64(sig, expectedSig)) {
    return {
      ok: false,
      error: 'Invalid verification session. Request a new code.',
      status: 400,
    };
  }

  let parsed: { jti: string; uid: string; email: string; exp: number; codeHash: string };
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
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

  const candidateHash = crypto
    .createHmac('sha256', secret)
    .update(`${parsed.jti}|${params.uid}|${cleanEmail}|${cleanCode}|${parsed.exp}`)
    .digest('base64url');

  if (!safeEqualHexOrB64(candidateHash, parsed.codeHash)) {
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

  const vPayload = Buffer.from(
    JSON.stringify({ uid: params.uid, email: cleanEmail, verifiedAt }),
    'utf8',
  ).toString('base64url');
  const vSig = signBlob(secret, `v:${vPayload}`);

  return { ok: true, verifiedToken: `${vPayload}.${vSig}` };
}

export function isOtpVerifiedForUser(params: {
  uid: string;
  email: string;
  verifiedCookieToken?: string;
}): boolean {
  const cleanEmail = params.email.trim().toLowerCase();
  const mem = verifiedStore.get(params.uid);
  if (mem && mem.email === cleanEmail) {
    return true;
  }

  const token = params.verifiedCookieToken;
  if (!token) return false;
  try {
    const secret = getSigningSecret();
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [vPayload, vSig] = parts;
    const expected = signBlob(secret, `v:${vPayload}`);
    if (!safeEqualHexOrB64(vSig, expected)) return false;
    const parsed = JSON.parse(Buffer.from(vPayload, 'base64url').toString('utf8')) as VerifiedRecord;
    return parsed.uid === params.uid && parsed.email === cleanEmail;
  } catch {
    return false;
  }
}
