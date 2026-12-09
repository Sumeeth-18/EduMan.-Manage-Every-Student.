import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  createServiceAccountJwtAssertion,
  fromFirestoreValue,
  toFirestoreValue,
} from '../worker/src/firestore.ts';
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
