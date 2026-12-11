import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  OTP_CHALLENGE_COOKIE,
  OTP_VERIFIED_COOKIE,
  verifyFirebaseCallerForOtp,
  verifyOtpChallenge,
} from '@/src/lib/otp-service';

const verifySchema = z.object({
  code: z.string().trim().min(6).max(12),
  challengeToken: z.string().min(10).max(2048).optional(),
});

export async function POST(req: NextRequest) {
  let caller: { uid: string; email: string; emailVerified: boolean };
  try {
    caller = await verifyFirebaseCallerForOtp(req.headers.get('Authorization'));
  } catch {
    return NextResponse.json(
      { error: 'Please sign in first before verifying your code.' },
      { status: 401 },
    );
  }

  let body: z.infer<typeof verifySchema>;
  try {
    const raw = await req.json();
    const parsed = verifySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Enter a valid 6-digit verification code.' },
        { status: 400 },
      );
    }
    body = parsed.data;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const challengeToken =
    req.cookies.get(OTP_CHALLENGE_COOKIE)?.value || body.challengeToken || '';

  if (!challengeToken) {
    return NextResponse.json(
      { error: 'No active 6-digit code found. Tap Resend Code to get a fresh one.' },
      { status: 400 },
    );
  }

  try {
    const outcome = verifyOtpChallenge({
      uid: caller.uid,
      email: caller.email,
      code: body.code,
      challengeToken,
    });

    if (!outcome.ok) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    const res = NextResponse.json({
      ok: true,
      otpVerified: true,
      firebaseEmailVerified: caller.emailVerified,
    });

    res.cookies.delete(OTP_CHALLENGE_COOKIE);
    res.cookies.set(OTP_VERIFIED_COOKIE, outcome.verifiedToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 24 * 60 * 60,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: 'OTP service is not configured yet (missing RESEND_API_KEY).' },
      { status: 503 },
    );
  }
}
