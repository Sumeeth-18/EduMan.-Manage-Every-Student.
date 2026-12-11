import { NextRequest, NextResponse } from 'next/server';
import {
  checkOtpSendLimit,
  createOtpChallenge,
  OTP_CHALLENGE_COOKIE,
  OTP_EXPIRY_MS,
  verifyFirebaseCallerForOtp,
} from '@/src/lib/otp-service';

export async function POST(req: NextRequest) {
  let caller: { uid: string; email: string; emailVerified: boolean };
  try {
    caller = await verifyFirebaseCallerForOtp(req.headers.get('Authorization'));
  } catch {
    return NextResponse.json(
      { error: 'Please sign in first before requesting a verification code.' },
      { status: 401 },
    );
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_RESEND_API_KEY') {
    return NextResponse.json(
      {
        error:
          'Resend email delivery is not available yet (RESEND_API_KEY is missing in runtime secrets).',
      },
      { status: 503 },
    );
  }

  const rate = checkOtpSendLimit(caller.uid);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Please wait ${rate.retryAfterSec}s before requesting another 6-digit code.`,
        retryAfterSec: rate.retryAfterSec,
      },
      { status: 429 },
    );
  }

  const { code, expiresAt, challengeToken } = createOtpChallenge(caller.uid, caller.email);
  const fromAddress = process.env.RESEND_FROM_EMAIL?.trim() || 'EduMan <onboarding@resend.dev>';

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [caller.email],
        subject: `${code} is your EduMan. verification code`,
        text: [
          `Your EduMan. verification code is: ${code}`,
          '',
          'This unique 6-digit code expires in 10 minutes.',
          'If you did not request this code, you can ignore this email.',
        ].join('\n'),
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;">
            <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#0E324D;">EduMan. — Manage Every Student</p>
            <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0E324D;">Verify your email address</h1>
            <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#475569;">Enter this unique 6-digit code in EduMan. to verify your email. It expires in <strong>10 minutes</strong>.</p>
            <div style="margin:20px 0;padding:16px;text-align:center;background:#F8FAFC;border:1px solid #cbd5e1;border-radius:8px;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#0E324D;">
              ${code}
            </div>
            <p style="margin:0;font-size:12px;color:#64748b;">If you did not create an EduMan. account, you can safely ignore this message.</p>
          </div>
        `,
      }),
    });

    if (!resendRes.ok) {
      const errBody = (await resendRes.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      const detail = errBody.message || errBody.error || `Resend returned status ${resendRes.status}.`;
      return NextResponse.json(
        { error: `Could not send verification email via Resend: ${detail}` },
        { status: 502 },
      );
    }

    const res = NextResponse.json({
      ok: true,
      expiresAt,
      ttlMinutes: 10,
      challengeToken,
    });

    res.cookies.set(OTP_CHALLENGE_COOKIE, challengeToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: Math.floor(OTP_EXPIRY_MS / 1000),
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: 'Network error contacting Resend. Please try again.' },
      { status: 502 },
    );
  }
}
