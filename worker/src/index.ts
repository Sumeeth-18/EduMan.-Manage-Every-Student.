import { z } from 'zod';
import {
  extractBearerToken,
  verifyFirebaseIdToken,
  verifyFirebaseTokenIdentity,
} from './auth';
import { WorkerFirestoreClient } from './firestore';
import {
  checkWorkerOtpSendLimit,
  createWorkerOtpChallenge,
  formatSessionCookie,
  isWorkerOtpVerified,
  OTP_CHALLENGE_COOKIE,
  OTP_EXPIRY_MS,
  OTP_VERIFIED_COOKIE,
  parseCookieHeader,
  verifyWorkerOtpChallenge,
} from './otp';
import { assertWorkerPermission, resolveInstituteMemberContext } from './rbac';

export interface Env {
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  ALLOWED_ORIGINS: string;
  SUPER_ADMIN_EMAILS: string;
  RESEND_DAILY_CAP: string;
  RESEND_MONTHLY_CAP: string;
  RESEND_FROM_EMAIL?: string;
  SMS_ENABLED: string;
  STORAGE_ENABLED: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  GEMINI_API_KEY?: string;
  RESEND_API_KEY?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(
  store: Map<string, { count: number; resetAt: number }>,
  key: string,
  maxRequests = 60,
  windowMs = 60_000,
): boolean {
  const now = Date.now();
  const bucket = store.get(key);
  if (!bucket || bucket.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export function getAllowedOrigins(env: Env, requestUrl: URL): Set<string> {
  const allowlist = env.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  allowlist.push(requestUrl.origin);
  return new Set(allowlist);
}

export function buildCorsHeaders(
  request: Request,
  env: Env,
  requestUrl: URL,
): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowlist = getAllowedOrigins(env, requestUrl);

  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  };

  if (origin && allowlist.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

function isOriginAllowedForMutation(request: Request, env: Env, requestUrl: URL): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  return getAllowedOrigins(env, requestUrl).has(origin);
}

function jsonResponse(
  data: unknown,
  status: number,
  cors: Record<string, string>,
  setCookies: string[] = [],
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    ...cors,
  });
  for (const cookie of setCookies) {
    headers.append('Set-Cookie', cookie);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function hasConfiguredSecret(val: string | undefined, placeholder: string): boolean {
  const clean = val?.trim();
  return Boolean(clean && clean !== placeholder);
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;

const otpVerifySchema = z.object({
  code: z.string().trim().min(6).max(12),
  challengeToken: z.string().min(10).max(2048).optional(),
});

const aiAssistSchema = z.object({
  task: z.enum(['draft_notice', 'summarize_report', 'explain_workflow']),
  instituteName: z.string().trim().min(1).max(160),
  audience: z.enum(['all', 'parents', 'staff']).optional(),
  topic: z.string().trim().min(2).max(500).optional(),
  stats: z.record(z.string().max(64), z.union([z.string().max(120), z.number()])).optional(),
});

function extractGeminiCandidateText(payload: unknown): string {
  if (typeof payload !== 'object' || payload === null) return '';
  const candidates = (payload as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const first = candidates[0] as { content?: { parts?: Array<{ text?: unknown }> } };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const cors = buildCorsHeaders(request, env, url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return jsonResponse({ error: 'Not found' }, 404, cors);
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          runtime: 'cloudflare-workers',
          storageEnabled: env.STORAGE_ENABLED === 'true',
          smsEnabled: env.SMS_ENABLED === 'true',
          resendConfigured: hasConfiguredSecret(env.RESEND_API_KEY, 'MY_RESEND_API_KEY'),
          aiConfigured: hasConfiguredSecret(env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY'),
        },
        200,
        cors,
      );
    }

    const clientIp = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (!checkRateLimit(rateBuckets, `${clientIp}:${url.pathname}`, 60, 60_000)) {
      return jsonResponse(
        { error: 'Rate limit exceeded. Please wait before retrying.' },
        429,
        cors,
      );
    }

    if (
      (request.method === 'POST' || request.method === 'PATCH') &&
      !isOriginAllowedForMutation(request, env, url)
    ) {
      return jsonResponse({ error: 'Cross-origin request blocked.' }, 403, cors);
    }

    const token = extractBearerToken(request);
    if (!token) {
      return jsonResponse({ error: 'Authentication required.' }, 401, cors);
    }

    // -----------------------------------------------------------------------
    // 6-Digit 10-Minute Resend OTP Verification Routes (allow unverified email)
    // -----------------------------------------------------------------------
    if (url.pathname === '/api/auth/otp/status' && request.method === 'GET') {
      let caller;
      try {
        caller = await verifyFirebaseTokenIdentity(token, env.FIREBASE_PROJECT_ID);
      } catch {
        return jsonResponse({ authenticated: false, otpVerified: false }, 401, cors);
      }

      const cookies = parseCookieHeader(request.headers.get('Cookie'));
      const otpVerified = await isWorkerOtpVerified({
        uid: caller.uid,
        email: caller.email,
        verifiedCookieToken: cookies[OTP_VERIFIED_COOKIE],
        resendApiKey: env.RESEND_API_KEY,
        firebaseProjectId: env.FIREBASE_PROJECT_ID,
      });

      return jsonResponse(
        {
          authenticated: true,
          otpVerified,
          firebaseEmailVerified: caller.emailVerified,
          resendConfigured: hasConfiguredSecret(env.RESEND_API_KEY, 'MY_RESEND_API_KEY'),
        },
        200,
        cors,
      );
    }

    if (url.pathname === '/api/auth/otp/send' && request.method === 'POST') {
      let caller;
      try {
        caller = await verifyFirebaseTokenIdentity(token, env.FIREBASE_PROJECT_ID);
      } catch {
        return jsonResponse(
          { error: 'Please sign in first before requesting a verification code.' },
          401,
          cors,
        );
      }

      const apiKey = env.RESEND_API_KEY?.trim();
      if (!apiKey || apiKey === 'MY_RESEND_API_KEY') {
        return jsonResponse(
          {
            error:
              'Resend email delivery is not available yet (RESEND_API_KEY is missing in Worker secrets).',
          },
          503,
          cors,
        );
      }

      const rate = checkWorkerOtpSendLimit(caller.uid);
      if (!rate.allowed) {
        return jsonResponse(
          {
            error: `Please wait ${rate.retryAfterSec}s before requesting another 6-digit code.`,
            retryAfterSec: rate.retryAfterSec,
          },
          429,
          cors,
        );
      }

      const { code, expiresAt, challengeToken } = await createWorkerOtpChallenge({
        uid: caller.uid,
        email: caller.email,
        resendApiKey: apiKey,
        firebaseProjectId: env.FIREBASE_PROJECT_ID,
      });
      const fromAddress =
        env.RESEND_FROM_EMAIL?.trim() || 'EduMan <onboarding@resend.dev>';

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
          const detail =
            errBody.message || errBody.error || `Resend returned status ${resendRes.status}.`;
          return jsonResponse(
            { error: `Could not send verification email via Resend: ${detail}` },
            502,
            cors,
          );
        }

        const setChallengeCookie = formatSessionCookie(
          OTP_CHALLENGE_COOKIE,
          challengeToken,
          Math.floor(OTP_EXPIRY_MS / 1000),
        );
        return jsonResponse(
          {
            ok: true,
            expiresAt,
            ttlMinutes: 10,
            challengeToken,
          },
          200,
          cors,
          [setChallengeCookie],
        );
      } catch {
        return jsonResponse(
          { error: 'Network error contacting Resend. Please try again.' },
          502,
          cors,
        );
      }
    }

    if (url.pathname === '/api/auth/otp/verify' && request.method === 'POST') {
      let caller;
      try {
        caller = await verifyFirebaseTokenIdentity(token, env.FIREBASE_PROJECT_ID);
      } catch {
        return jsonResponse(
          { error: 'Please sign in first before verifying your code.' },
          401,
          cors,
        );
      }

      let body: z.infer<typeof otpVerifySchema>;
      try {
        const raw = await request.json();
        const parsed = otpVerifySchema.safeParse(raw);
        if (!parsed.success) {
          return jsonResponse({ error: 'Enter a valid 6-digit verification code.' }, 400, cors);
        }
        body = parsed.data;
      } catch {
        return jsonResponse({ error: 'Invalid JSON request.' }, 400, cors);
      }

      const cookies = parseCookieHeader(request.headers.get('Cookie'));
      const challengeToken = cookies[OTP_CHALLENGE_COOKIE] || body.challengeToken || '';
      if (!challengeToken) {
        return jsonResponse(
          { error: 'No active 6-digit code found. Tap Resend Code to get a fresh one.' },
          400,
          cors,
        );
      }

      const apiKey = env.RESEND_API_KEY?.trim();
      if (!apiKey || apiKey === 'MY_RESEND_API_KEY') {
        return jsonResponse(
          { error: 'OTP service is not configured yet (missing RESEND_API_KEY).' },
          503,
          cors,
        );
      }

      try {
        const outcome = await verifyWorkerOtpChallenge({
          uid: caller.uid,
          email: caller.email,
          code: body.code,
          challengeToken,
          resendApiKey: apiKey,
          firebaseProjectId: env.FIREBASE_PROJECT_ID,
        });

        if (!outcome.ok) {
          return jsonResponse({ error: outcome.error }, outcome.status, cors);
        }

        const clearChallengeCookie = formatSessionCookie(OTP_CHALLENGE_COOKIE, '', 0);
        const setVerifiedCookie = formatSessionCookie(
          OTP_VERIFIED_COOKIE,
          outcome.verifiedToken,
          24 * 60 * 60,
        );
        return jsonResponse(
          {
            ok: true,
            otpVerified: true,
            firebaseEmailVerified: caller.emailVerified,
          },
          200,
          cors,
          [clearChallengeCookie, setVerifiedCookie],
        );
      } catch {
        return jsonResponse(
          { error: 'OTP service is not configured yet (missing RESEND_API_KEY).' },
          503,
          cors,
        );
      }
    }

    // -----------------------------------------------------------------------
    // Verified Firebase User Required Below
    // -----------------------------------------------------------------------
    let user;
    try {
      user = await verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID);
    } catch {
      return jsonResponse({ error: 'Invalid or expired Firebase ID token.' }, 401, cors);
    }

    // -----------------------------------------------------------------------
    // Optional Gemini Drafting Route (/api/ai/assist)
    // -----------------------------------------------------------------------
    if (url.pathname === '/api/ai/assist' && request.method === 'POST') {
      if (!checkRateLimit(aiRateBuckets, user.uid, 15, 60_000)) {
        return jsonResponse(
          { error: 'AI draft rate limit reached. Please wait a minute or compose manually.' },
          429,
          cors,
        );
      }

      let parsedBody: z.infer<typeof aiAssistSchema>;
      try {
        const raw = await request.json();
        const result = aiAssistSchema.safeParse(raw);
        if (!result.success) {
          return jsonResponse(
            { error: 'Invalid AI request payload.', issues: result.error.issues },
            400,
            cors,
          );
        }
        parsedBody = result.data;
      } catch {
        return jsonResponse({ error: 'Malformed JSON payload.' }, 400, cors);
      }

      const apiKey = env.GEMINI_API_KEY?.trim();
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        return jsonResponse(
          {
            error:
              'Optional AI drafting is not configured in this environment. Core EduMan workflows operate without AI.',
          },
          503,
          cors,
        );
      }

      const systemInstruction = [
        'You are an administrative drafting assistant for EduMan. (Manage Every Student), an education operations platform.',
        'Hard safety rules:',
        '- Prepare draft suggestions ONLY. Human staff must review and approve before publishing.',
        '- Never infer sensitive personal traits, rank students by worth, or make admissions/disciplinary decisions.',
        '- Never invent attendance numbers, payment statuses, or dates not provided in the prompt.',
        '- Keep language concise, polite, plain English, and free of placeholder brackets unless clearly marked for human completion.',
      ].join('\n');

      let userPrompt = '';
      let generationConfig: Record<string, unknown> = {
        thinkingConfig: { thinkingLevel: 'LOW' },
      };

      if (parsedBody.task === 'draft_notice') {
        const topic = parsedBody.topic?.trim();
        if (!topic) {
          return jsonResponse(
            { error: 'A brief topic is required to draft a circular.' },
            400,
            cors,
          );
        }
        userPrompt = [
          `Institute: ${parsedBody.instituteName}`,
          `Target audience: ${parsedBody.audience ?? 'all'}`,
          `Circular topic: ${topic}`,
          'Draft a clear circular title (max 90 chars) and concise announcement body (80-160 words).',
        ].join('\n');
        generationConfig = {
          ...generationConfig,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              body: { type: 'STRING' },
            },
            required: ['title', 'body'],
          },
        };
      } else if (parsedBody.task === 'summarize_report') {
        const statsText = JSON.stringify(parsedBody.stats ?? {});
        userPrompt = [
          `Institute: ${parsedBody.instituteName}`,
          `Aggregate non-PII operational metrics: ${statsText}`,
          'Write a concise 3-bullet operational summary (under 110 words) highlighting key observations and reminding staff to verify underlying ledgers before taking action.',
        ].join('\n');
      } else {
        userPrompt = [
          `Institute: ${parsedBody.instituteName}`,
          `Workflow question: ${parsedBody.topic ?? 'Explain teacher attendance review and parent linking workflows.'}`,
          'Explain the EduMan workflow in 4 short plain-English steps emphasizing human accountability.',
        ].join('\n');
      }

      try {
        const geminiRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: systemInstruction }],
              },
              contents: [
                {
                  role: 'user',
                  parts: [{ text: userPrompt }],
                },
              ],
              generationConfig,
            }),
          },
        );

        if (!geminiRes.ok) {
          return jsonResponse(
            {
              error:
                'Unable to generate AI draft right now. Please write the notice manually or check GEMINI_API_KEY configuration.',
            },
            502,
            cors,
          );
        }

        const geminiJson = (await geminiRes.json()) as unknown;
        const rawText = extractGeminiCandidateText(geminiJson);

        if (parsedBody.task === 'draft_notice') {
          let draft: { title?: string; body?: string } = {};
          try {
            draft = JSON.parse(rawText) as { title?: string; body?: string };
          } catch {
            draft = { title: `${parsedBody.instituteName} Notice`, body: rawText };
          }
          return jsonResponse(
            {
              title: String(draft.title ?? '').slice(0, 120),
              body: String(draft.body ?? '').slice(0, 2000),
              humanApprovalRequired: true,
            },
            200,
            cors,
          );
        }

        return jsonResponse(
          {
            body: rawText.slice(0, 2000),
            humanApprovalRequired: true,
          },
          200,
          cors,
        );
      } catch {
        return jsonResponse(
          {
            error:
              'Unable to generate AI draft right now. Please write the notice manually or check GEMINI_API_KEY configuration.',
          },
          502,
          cors,
        );
      }
    }

    // -----------------------------------------------------------------------
    // Optional Worker Firestore Bridge Routes
    // -----------------------------------------------------------------------
    if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      return jsonResponse(
        {
          error:
            'Worker Firestore bridge requires FIREBASE_SERVICE_ACCOUNT_JSON secret to be configured.',
        },
        503,
        cors,
      );
    }

    const firestore = new WorkerFirestoreClient(
      env.FIREBASE_PROJECT_ID,
      env.FIRESTORE_DATABASE_ID,
      env.FIREBASE_SERVICE_ACCOUNT_JSON,
    );

    const emailMatch = /^\/api\/institutes\/([^/]+)\/email\/send$/.exec(url.pathname);
    if (emailMatch && request.method === 'POST') {
      const instituteId = emailMatch[1];
      if (!VALID_ID.test(instituteId)) {
        return jsonResponse({ error: 'Invalid institute identifier.' }, 400, cors);
      }
      try {
        const ctx = await resolveInstituteMemberContext(
          firestore,
          user,
          instituteId,
          env.SUPER_ADMIN_EMAILS,
        );
        assertWorkerPermission(ctx, 'comms.approve_send');

        if (!hasConfiguredSecret(env.RESEND_API_KEY, 'MY_RESEND_API_KEY')) {
          return jsonResponse(
            {
              error:
                'Email provider is not configured on this free-first deployment. Use in-app announcements instead.',
            },
            503,
            cors,
          );
        }

        const inst = await firestore.getDocument<{
          emailMonthlyUsed?: number;
          emailMonthlyLimit?: number;
        }>(`institutes/${instituteId}`);
        const monthlyUsed = Number(inst?.emailMonthlyUsed ?? 0);
        const monthlyCap = Math.min(
          Number(env.RESEND_MONTHLY_CAP || 3000),
          Number(inst?.emailMonthlyLimit ?? 500),
        );
        if (monthlyUsed >= monthlyCap) {
          return jsonResponse(
            { error: 'Monthly free-tier email quota reached. Delivery halted safely.' },
            429,
            cors,
          );
        }

        const body = (await request.json()) as {
          to?: string;
          subject?: string;
          text?: string;
          humanApproved?: boolean;
        };
        if (body.humanApproved !== true || !body.to || !body.subject || !body.text) {
          return jsonResponse(
            { error: 'Explicit human approval, recipient, subject, and body are required.' },
            400,
            cors,
          );
        }

        const fromAddress =
          env.RESEND_FROM_EMAIL?.trim() || 'EduMan <onboarding@resend.dev>';

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [body.to],
            subject: body.subject.slice(0, 160),
            text: body.text.slice(0, 2000),
          }),
        });

        if (!resendRes.ok) {
          return jsonResponse({ error: 'Resend delivery failed.' }, 502, cors);
        }

        await firestore.setDocument(`institutes/${instituteId}`, {
          emailMonthlyUsed: monthlyUsed + 1,
          updatedAt: new Date(),
        });

        return jsonResponse({ ok: true, status: 'sent' }, 200, cors);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Request failed';
        return jsonResponse(
          { error: msg.startsWith('FORBIDDEN:') ? msg : 'Unable to send email.' },
          msg.startsWith('FORBIDDEN:') ? 403 : 400,
          cors,
        );
      }
    }

    const meMatch = /^\/api\/institutes\/([^/]+)\/context$/.exec(url.pathname);
    if (meMatch && request.method === 'GET') {
      const instituteId = meMatch[1];
      if (!VALID_ID.test(instituteId)) {
        return jsonResponse({ error: 'Invalid institute identifier.' }, 400, cors);
      }
      try {
        const ctx = await resolveInstituteMemberContext(
          firestore,
          user,
          instituteId,
          env.SUPER_ADMIN_EMAILS,
        );
        return jsonResponse({ context: ctx }, 200, cors);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Forbidden';
        return jsonResponse({ error: msg }, 403, cors);
      }
    }

    return jsonResponse({ error: 'API route not found.' }, 404, cors);
  },
};
