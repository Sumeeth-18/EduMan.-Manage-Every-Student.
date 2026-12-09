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
 * Phase 0 Workers-compatible Firebase ID Token verifier using Web Crypto via `jose`.
 * Enforces signature, issuer, audience, expiry, non-empty subject, and verified email.
 */
export async function verifyFirebaseIdToken(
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
  const email = typeof payload.email === 'string' ? payload.email : '';
  const emailVerified = payload.email_verified === true;
  const name = typeof payload.name === 'string' ? payload.name : undefined;

  if (!uid || !email || !emailVerified) {
    throw new Error('Token must belong to a verified Firebase user with email.');
  }

  return { uid, email, emailVerified, name };
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1] : null;
}
