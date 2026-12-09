import { extractBearerToken, verifyFirebaseIdToken } from './auth';
import { WorkerFirestoreClient } from './firestore';
import { assertWorkerPermission, resolveInstituteMemberContext } from './rbac';

export interface Env {
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  ALLOWED_ORIGINS: string;
  SUPER_ADMIN_EMAILS: string;
  RESEND_DAILY_CAP: string;
  RESEND_MONTHLY_CAP: string;
  SMS_ENABLED: string;
  STORAGE_ENABLED: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  GEMINI_API_KEY?: string;
  RESEND_API_KEY?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests = 60, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowlist = env.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  };

  if (origin && allowlist.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(data: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...cors,
    },
  });
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const cors = buildCorsHeaders(request, env);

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
        },
        200,
        cors,
      );
    }

    const clientIp = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (!checkRateLimit(`${clientIp}:${url.pathname}`, 60, 60_000)) {
      return jsonResponse({ error: 'Rate limit exceeded. Please wait before retrying.' }, 429, cors);
    }

    const token = extractBearerToken(request);
    if (!token) {
      return jsonResponse({ error: 'Authentication required.' }, 401, cors);
    }

    let user;
    try {
      user = await verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID);
    } catch {
      return jsonResponse({ error: 'Invalid or expired Firebase ID token.' }, 401, cors);
    }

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

    // Tenant-scoped Email Dispatch via Resend (explicitly quota-gated & human-approved)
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

        if (!env.RESEND_API_KEY) {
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

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'EduMan <noreply@eduman.app>',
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

    // Tenant-scoped institute summary verification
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
