import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { firebaseConfig } from '@/src/lib/firebase';

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);
const remoteJwks = createRemoteJWKSet(FIREBASE_JWKS_URL);

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkUserRateLimit(uid: string, limit = 15, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(uid);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(uid, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) {
    return false;
  }
  bucket.count += 1;
  return true;
}

const aiAssistSchema = z.object({
  task: z.enum(['draft_notice', 'summarize_report', 'explain_workflow']),
  instituteName: z.string().trim().min(1).max(160),
  audience: z.enum(['all', 'parents', 'staff']).optional(),
  topic: z.string().trim().min(2).max(500).optional(),
  stats: z.record(z.string().max(64), z.union([z.string().max(120), z.number()])).optional(),
});

async function verifyRequestUser(req: NextRequest): Promise<{ uid: string; email: string }> {
  const authHeader = req.headers.get('Authorization');
  const match = authHeader ? /^Bearer\s+(.+)$/i.exec(authHeader.trim()) : null;
  const token = match?.[1] ?? '';
  if (!token || token.length > 8192) {
    throw new Error('UNAUTHENTICATED');
  }

  const projectId = firebaseConfig.projectId;
  const { payload } = await jwtVerify(token, remoteJwks, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email : '';
  if (!uid || !email || payload.email_verified !== true) {
    throw new Error('UNAUTHENTICATED');
  }

  return { uid, email };
}

export async function POST(req: NextRequest) {
  let user: { uid: string; email: string };
  try {
    user = await verifyRequestUser(req);
  } catch {
    return NextResponse.json(
      { error: 'Valid Firebase authentication is required to use AI draft assistance.' },
      { status: 401 },
    );
  }

  if (!checkUserRateLimit(user.uid)) {
    return NextResponse.json(
      { error: 'AI draft rate limit reached. Please wait a minute or compose manually.' },
      { status: 429 },
    );
  }

  let parsedBody: z.infer<typeof aiAssistSchema>;
  try {
    const raw = await req.json();
    const result = aiAssistSchema.safeParse(raw);
    if (!result.success) {
      return NextResponse.json(
        { error: 'Invalid AI request payload.', issues: result.error.issues },
        { status: 400 },
      );
    }
    parsedBody = result.data;
  } catch {
    return NextResponse.json({ error: 'Malformed JSON payload.' }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return NextResponse.json(
      {
        error:
          'Optional AI drafting is not configured in this environment. Core EduMan workflows operate without AI.',
      },
      { status: 503 },
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const systemInstruction = [
    'You are an administrative drafting assistant for EduMan. (Manage Every Student), an education operations platform.',
    'Hard safety rules:',
    '- Prepare draft suggestions ONLY. Human staff must review and approve before publishing.',
    '- Never infer sensitive personal traits, rank students by worth, or make admissions/disciplinary decisions.',
    '- Never invent attendance numbers, payment statuses, or dates not provided in the prompt.',
    '- Keep language concise, polite, plain English, and free of placeholder brackets unless clearly marked for human completion.',
  ].join('\n');

  try {
    if (parsedBody.task === 'draft_notice') {
      const topic = parsedBody.topic?.trim();
      if (!topic) {
        return NextResponse.json(
          { error: 'A brief topic is required to draft a circular.' },
          { status: 400 },
        );
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Institute: ${parsedBody.instituteName}`,
          `Target audience: ${parsedBody.audience ?? 'all'}`,
          `Circular topic: ${topic}`,
          'Draft a clear circular title (max 90 chars) and concise announcement body (80-160 words).',
        ].join('\n'),
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              body: { type: Type.STRING },
            },
            required: ['title', 'body'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let draft: { title?: string; body?: string } = {};
      try {
        draft = JSON.parse(rawText) as { title?: string; body?: string };
      } catch {
        draft = { title: `${parsedBody.instituteName} Notice`, body: rawText };
      }

      return NextResponse.json({
        title: String(draft.title ?? '').slice(0, 120),
        body: String(draft.body ?? '').slice(0, 2000),
        humanApprovalRequired: true,
      });
    }

    if (parsedBody.task === 'summarize_report') {
      const statsText = JSON.stringify(parsedBody.stats ?? {});
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Institute: ${parsedBody.instituteName}`,
          `Aggregate non-PII operational metrics: ${statsText}`,
          'Write a concise 3-bullet operational summary (under 110 words) highlighting key observations and reminding staff to verify underlying ledgers before taking action.',
        ].join('\n'),
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      return NextResponse.json({
        body: (response.text ?? '').trim().slice(0, 2000),
        humanApprovalRequired: true,
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `Institute: ${parsedBody.instituteName}`,
        `Workflow question: ${parsedBody.topic ?? 'Explain teacher attendance review and parent linking workflows.'}`,
        'Explain the EduMan workflow in 4 short plain-English steps emphasizing human accountability.',
      ].join('\n'),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return NextResponse.json({
      body: (response.text ?? '').trim().slice(0, 2000),
      humanApprovalRequired: true,
    });
  } catch (err) {
    console.error('AI assist error:', err);
    return NextResponse.json(
      {
        error:
          'Unable to generate AI draft right now. Please write the notice manually or check GEMINI_API_KEY configuration.',
      },
      { status: 502 },
    );
  }
}
