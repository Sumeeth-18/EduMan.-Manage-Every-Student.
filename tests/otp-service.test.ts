import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkOtpSendLimit,
  createOtpChallenge,
  isOtpVerifiedForUser,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  verifyOtpChallenge,
} from '../src/lib/otp-service.ts';

process.env.RESEND_API_KEY = 're_test_signing_key_for_unit_tests_only';

test('OTP generation creates a 6-digit code valid for 10 minutes and enforces single-use', () => {
  assert.equal(OTP_EXPIRY_MS, 10 * 60 * 1000);

  const uid = `uid_otp_valid_${Date.now()}`;
  const email = 'Owner@Institute.edu';
  const challenge = createOtpChallenge(uid, email);

  assert.match(challenge.code, /^\d{6}$/);
  assert.ok(challenge.expiresAt - Date.now() <= OTP_EXPIRY_MS);
  assert.ok(challenge.expiresAt - Date.now() > OTP_EXPIRY_MS - 5000);

  const verified = verifyOtpChallenge({
    uid,
    email: 'owner@institute.edu',
    code: challenge.code,
    challengeToken: challenge.challengeToken,
  });
  assert.equal(verified.ok, true);
  if (verified.ok) {
    assert.equal(
      isOtpVerifiedForUser({
        uid,
        email: 'owner@institute.edu',
        verifiedCookieToken: verified.verifiedToken,
      }),
      true,
    );
  }

  const replay = verifyOtpChallenge({
    uid,
    email: 'owner@institute.edu',
    code: challenge.code,
    challengeToken: challenge.challengeToken,
  });
  assert.equal(replay.ok, false);
});

test('OTP verification enforces attempt limits, cross-user isolation, and 10-minute expiry', () => {
  const uid = `uid_otp_lock_${Date.now()}`;
  const email = 'teacher@institute.edu';
  const challenge = createOtpChallenge(uid, email);
  const wrongCode = challenge.code === '000000' ? '111111' : '000000';

  const wrongUser = verifyOtpChallenge({
    uid: 'other_user',
    email,
    code: challenge.code,
    challengeToken: challenge.challengeToken,
  });
  assert.equal(wrongUser.ok, false);
  if (!wrongUser.ok) assert.equal(wrongUser.status, 403);

  for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
    const res = verifyOtpChallenge({
      uid,
      email,
      code: wrongCode,
      challengeToken: challenge.challengeToken,
    });
    assert.equal(res.ok, false);
  }

  const afterLock = verifyOtpChallenge({
    uid,
    email,
    code: challenge.code,
    challengeToken: challenge.challengeToken,
  });
  assert.equal(afterLock.ok, false);

  const uidExp = `uid_otp_exp_${Date.now()}`;
  const realNow = Date.now;
  try {
    const start = realNow();
    Date.now = () => start;
    const expChallenge = createOtpChallenge(uidExp, 'late@institute.edu');
    Date.now = () => start + OTP_EXPIRY_MS + 1000;
    const expiredRes = verifyOtpChallenge({
      uid: uidExp,
      email: 'late@institute.edu',
      code: expChallenge.code,
      challengeToken: expChallenge.challengeToken,
    });
    assert.equal(expiredRes.ok, false);
    if (!expiredRes.ok) {
      assert.match(expiredRes.error, /expired after 10 minutes/i);
    }
  } finally {
    Date.now = realNow;
  }
});

test('OTP send rate limiter enforces 60s cooldown between sends', () => {
  const uid = `uid_otp_rate_${Date.now()}`;
  const first = checkOtpSendLimit(uid);
  assert.equal(first.allowed, true);

  const second = checkOtpSendLimit(uid);
  assert.equal(second.allowed, false);
  assert.ok(second.retryAfterSec > 0 && second.retryAfterSec <= 60);
});
