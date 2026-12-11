import { NextRequest, NextResponse } from 'next/server';
import {
  isOtpVerifiedForUser,
  OTP_VERIFIED_COOKIE,
  verifyFirebaseCallerForOtp,
} from '@/src/lib/otp-service';

export async function GET(req: NextRequest) {
  let caller: { uid: string; email: string; emailVerified: boolean };
  try {
    caller = await verifyFirebaseCallerForOtp(req.headers.get('Authorization'));
  } catch {
    return NextResponse.json({ authenticated: false, otpVerified: false }, { status: 401 });
  }

  const verifiedCookie = req.cookies.get(OTP_VERIFIED_COOKIE)?.value;
  const otpVerified = isOtpVerifiedForUser({
    uid: caller.uid,
    email: caller.email,
    verifiedCookieToken: verifiedCookie,
  });

  return NextResponse.json({
    authenticated: true,
    otpVerified,
    firebaseEmailVerified: caller.emailVerified,
    resendConfigured: Boolean(
      process.env.RESEND_API_KEY?.trim() &&
        process.env.RESEND_API_KEY.trim() !== 'MY_RESEND_API_KEY',
    ),
  });
}
