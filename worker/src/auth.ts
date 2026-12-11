import { createRemoteJWKSet, jwtVerify } from 'jose';

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);

const remoteJwks = createRemoteJWKSet(FIREBASE_JWKS_URL);

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

/**
 * Verifies a Firebase ID token signature, issuer, audience, and identity claims,
 * allowing unverified emails (used for email OTP verification routes before activation).
 */
export async function verifyFirebaseTokenIdentity(
  token: string,
  firebaseProjectId: string,
): Promise<VerifiedFirebaseUser> {
  if (!token || token.length > 8192) {
    throw new Error('Invalid or missing authorization token.');
  }

  const { payload } = await jwtVerify(token, remoteJwks, {
    issuer: `https://securetoken.google.com/${firebaseProjectId}`,
    audience: firebaseProjectId,
    algorithms: ['RS256'],
  });

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  const name = typeof payload.name === 'string' ? payload.name : undefined;

  if (!uid || !email) {
    throw new Error('Token must belong to a Firebase user with an email address.');
  }

  return { uid, email, emailVerified, name };
}

/**
 * Workers-compatible Firebase ID Token verifier using Web Crypto via `jose`.
 * Enforces signature, issuer, audience, expiry, non-empty subject, and verified email.
 */
export async function verifyFirebaseIdToken(
  token: string,
  firebaseProjectId: string,
): Promise<VerifiedFirebaseUser> {
  const user = await verifyFirebaseTokenIdentity(token, firebaseProjectId);
  if (!user.emailVerified) {
    throw new Error('Token must belong to a verified Firebase user with email.');
  }
  return user;
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1] : null;
}
