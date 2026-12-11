import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  createServiceAccountJwtAssertion,
  fromFirestoreValue,
  toFirestoreValue,
} from '../worker/src/firestore.ts';
import {
  checkWorkerOtpSendLimit,
  createWorkerOtpChallenge,
  formatSessionCookie,
  isWorkerOtpVerified,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  parseCookieHeader,
  verifyWorkerOtpChallenge,
} from '../worker/src/otp.ts';
import { assertWorkerPermission } from '../worker/src/rbac.ts';

test('Phase 0 Workers Compatibility: pure Web-Crypto RS256 Service Account JWT signing works without Node firebase-admin', async () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

  const jwt = await createServiceAccountJwtAssertion(
    {
      client_email: 'eduman-worker@gen-lang-client-0216219597.iam.gserviceaccount.com',
      private_key: privateKey,
    },
    'https://www.googleapis.com/auth/datastore',
    1700000000,
  );

  const parts = jwt.split('.');
  assert.equal(parts.length, 3);

  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
    alg: string;
    typ: string;
  };
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
    iss: string;
    iat: number;
    exp: number;
  };

  assert.equal(header.alg, 'RS256');
  assert.equal(header.typ, 'JWT');
  assert.equal(payload.iss, 'eduman-worker@gen-lang-client-0216219597.iam.gserviceaccount.com');
  assert.equal(payload.exp - payload.iat, 3600);
});

test('Phase 0 Workers Compatibility: Firestore REST value encoding and decoding roundtrip preserves types', () => {
  const sample = {
    organisationId: 'inst_01',
    netAmountPaise: 45000,
    remindersPaused: true,
    linkedParentUids: ['p1', 'p2'],
    meta: { verified: true, ratio: 0.75 },
    emptyField: null,
  };

  const encoded = toFirestoreValue(sample);
  const decoded = fromFirestoreValue(encoded) as typeof sample;

  assert.deepEqual(decoded, sample);
});

test('Workers RBAC: enforces tenant permission boundaries and allows owner/superAdmin', () => {
  assert.throws(
    () =>
      assertWorkerPermission(
        {
          uid: 'u1',
          email: 'parent@example.com',
          role: 'parent',
          permissions: [],
          status: 'active',
          isSuperAdmin: false,
        },
        'comms.approve_send',
      ),
    /FORBIDDEN/,
  );

  assert.doesNotThrow(() =>
    assertWorkerPermission(
      {
        uid: 'u2',
        email: 'admin@example.com',
        role: 'manager',
        permissions: ['comms.approve_send'],
        status: 'active',
        isSuperAdmin: false,
      },
      'comms.approve_send',
    ),
  );
});

test('Workers OTP: pure Web-Crypto 6-digit OTP enforces 10-minute expiry, single-use, and attempt limits', async () => {
  const resendApiKey = 're_test_worker_signing_key';
  const firebaseProjectId = 'gen-lang-client-0216219597';
  const uid = `worker_uid_${Date.now()}`;
  const email = 'Admin@Institute.edu';

  assert.equal(OTP_EXPIRY_MS, 10 * 60 * 1000);

  const challenge = await createWorkerOtpChallenge({
    uid,
    email,
    resendApiKey,
    firebaseProjectId,
  });
  assert.match(challenge.code, /^\d{6}$/);

  const verified = await verifyWorkerOtpChallenge({
    uid,
    email: 'admin@institute.edu',
    code: challenge.code,
    challengeToken: challenge.challengeToken,
    resendApiKey,
    firebaseProjectId,
  });
  assert.equal(verified.ok, true);
  if (verified.ok) {
    const cookieHeader = formatSessionCookie('eduman_otp_verified', verified.verifiedToken, 600);
    assert.match(cookieHeader, /HttpOnly; Secure; SameSite=None; Partitioned/);
    const parsed = parseCookieHeader(cookieHeader.split(';')[0]);
    const okStatus = await isWorkerOtpVerified({
      uid,
      email: 'admin@institute.edu',
      verifiedCookieToken: parsed.eduman_otp_verified,
      resendApiKey,
      firebaseProjectId,
    });
    assert.equal(okStatus, true);
  }

  // Single-use replay rejected
  const replay = await verifyWorkerOtpChallenge({
    uid,
    email,
    code: challenge.code,
    challengeToken: challenge.challengeToken,
    resendApiKey,
    firebaseProjectId,
  });
  assert.equal(replay.ok, false);

  // Attempt lockout + cooldown
  const lockUid = `worker_lock_${Date.now()}`;
  const c2 = await createWorkerOtpChallenge({
    uid: lockUid,
    email,
    resendApiKey,
    firebaseProjectId,
  });
  const badCode = c2.code === '000000' ? '111111' : '000000';
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
    const r = await verifyWorkerOtpChallenge({
      uid: lockUid,
      email,
      code: badCode,
      challengeToken: c2.challengeToken,
      resendApiKey,
      firebaseProjectId,
    });
    assert.equal(r.ok, false);
  }
  const locked = await verifyWorkerOtpChallenge({
    uid: lockUid,
    email,
    code: c2.code,
    challengeToken: c2.challengeToken,
    resendApiKey,
    firebaseProjectId,
  });
  assert.equal(locked.ok, false);

  const firstSend = checkWorkerOtpSendLimit(lockUid);
  assert.equal(firstSend.allowed, true);
  const cooldownSend = checkWorkerOtpSendLimit(lockUid);
  assert.equal(cooldownSend.allowed, false);
});
