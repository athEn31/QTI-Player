import { createClient } from '@supabase/supabase-js';

  interface ReqLike {
    method?: string;
    headers: Record<string, string | string[] | undefined>;
    body?: { xml?: string; json?: string; target?: 'qti' | 'graph'; instruction?: string } | string;
  }

interface ResLike {
  status: (code: number) => ResLike;
  json: (data: unknown) => void;
}

interface PatchOp {
  search?: string;
  replace?: string;
}

function applyPatches(xml: string, raw: string): string | null {
  const trimmed = raw.trim();
  const fencedJson = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const jsonCandidate = (fencedJson ? fencedJson[1] : trimmed).trim();

  if (jsonCandidate.startsWith('{') || jsonCandidate.startsWith('[')) {
    try {
      const parsed = JSON.parse(jsonCandidate) as { patches?: PatchOp[]; fullXml?: string } | PatchOp[];
      if (!Array.isArray(parsed) && typeof parsed.fullXml === 'string') {
        const full = extractXml(parsed.fullXml);
        if (full.startsWith('<')) return full;
      }
      const patches = Array.isArray(parsed) ? parsed : parsed.patches;
      if (Array.isArray(patches) && patches.length > 0) {
        let updated = xml;
        let applied = 0;
        for (const p of patches) {
          if (typeof p.search === 'string' && typeof p.replace === 'string' && p.search.length > 0) {
            if (updated.includes(p.search)) {
              updated = updated.replace(p.search, p.replace);
              applied++;
            } else {
              // Fallback: match ignoring leading/trailing whitespace differences per line
              const esc = p.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
              const re = new RegExp(esc);
              if (re.test(updated)) {
                updated = updated.replace(re, p.replace);
                applied++;
              }
            }
          }
        }
        if (applied > 0 && updated.trim().startsWith('<')) return updated;
      }
    } catch {
      /* fall through to full XML extraction */
    }
  }

  const full = extractXml(raw);
  return full.startsWith('<') ? full : null;
}

function applyGraphPatches(jsonStr: string, raw: string): string | null {
  const trimmed = raw.trim();
  const fencedJson = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const jsonCandidate = (fencedJson ? fencedJson[1] : trimmed).trim();

  if (jsonCandidate.startsWith('{') || jsonCandidate.startsWith('[')) {
    try {
      const parsed = JSON.parse(jsonCandidate) as { patches?: PatchOp[]; fullJson?: unknown } | PatchOp[];
      if (!Array.isArray(parsed) && parsed.fullJson && typeof parsed.fullJson === 'object') {
        return JSON.stringify(parsed.fullJson);
      }
      const patches = Array.isArray(parsed) ? parsed : parsed.patches;
      if (Array.isArray(patches) && patches.length > 0) {
        let updated = jsonStr;
        let applied = 0;
        for (const p of patches) {
          if (typeof p.search === 'string' && typeof p.replace === 'string' && p.search.length > 0) {
            if (updated.includes(p.search)) {
              updated = updated.replace(p.search, p.replace);
              applied++;
            } else {
              const esc = p.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
              const re = new RegExp(esc);
              if (re.test(updated)) {
                updated = updated.replace(re, p.replace);
                applied++;
              }
            }
          }
        }
        if (applied > 0) {
          JSON.parse(updated);
          return updated;
        }
      }
      if (!Array.isArray(parsed) && 'mode' in (parsed as Record<string, unknown>)) {
        return JSON.stringify(parsed);
      }
    } catch {
      return null;
    }
  }
  return null;
}

function extractXml(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /```(?:xml)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  const start = candidate.indexOf('<');
  const end = candidate.lastIndexOf('>');
  if (start >= 0 && end > start) return candidate.slice(start, end + 1);
  return candidate;
}

function getApiKeys(): string[] {
  const list = [
    ...(process.env.OPENROUTER_API_KEYS || '').split(','),
    process.env.OPENROUTER_API_KEY || '',
    process.env.OPENROUTER_FALLBACK_API_KEY || '',
  ]
    .map(k => k.trim())
    .filter(Boolean);
  return [...new Set(list)];
}

const FREE_DAILY_LIMIT = 10;
const MAX_SOURCE_CHARS = 120_000;
const MAX_INSTRUCTION_CHARS = 2_000;
const IP_WINDOW_MS = 60_000;
const IP_MAX_REQUESTS = 20;
const USER_WINDOW_MS = 60_000;
const USER_MAX_REQUESTS = 6;

const ipHits = new Map<string, { count: number; resetAt: number }>();
const userHits = new Map<string, { count: number; resetAt: number }>();
const inFlightUsers = new Set<string>();

function checkRateLimit(store: Map<string, { count: number; resetAt: number }>, key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (store.size > 5000) {
    for (const [k, v] of store) {
      if (v.resetAt <= now) store.delete(k);
    }
  }
  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

function getClientIp(headers: Record<string, string | string[] | undefined>): string {
  const fwd = headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (raw) return raw.split(',')[0].trim();
  const realIp = headers['x-real-ip'];
  return (Array.isArray(realIp) ? realIp[0] : realIp) || 'unknown';
}

const FREE_MODELS_DEFAULT = [
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
];

const isFreeModel = (m: string) => m === 'openrouter/free' || m.endsWith(':free');

function getModels(): string[] {
  const raw = process.env.OPENROUTER_MODELS || process.env.OPENROUTER_MODEL || '';
  const freeFromEnv = [...new Set(raw.split(',').map(m => m.trim()).filter(m => m && isFreeModel(m)))];
  return freeFromEnv.length ? freeFromEnv : FREE_MODELS_DEFAULT;
}

function isQuotaOrRetryable(status: number, bodyText: string): boolean {
  if ([402, 404, 408, 429, 500, 502, 503, 504].includes(status)) return true;
  return /quota|rate.?limit|insufficient|exceeded|overload|unavailable/i.test(bodyText);
}

const GENERIC_AI_ERROR = 'Please try again after sometime.';

export default async function handler(req: ReqLike, res: ResLike) {
  let activeUserId = '';
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: GENERIC_AI_ERROR });
    }

    const clientIp = getClientIp(req.headers);
    if (!checkRateLimit(ipHits, clientIp, IP_MAX_REQUESTS, IP_WINDOW_MS)) {
      return res.status(429).json({ error: GENERIC_AI_ERROR });
    }

    const keys = getApiKeys();
    if (!keys.length) {
      console.error('OPENROUTER_API_KEY is not configured.');
      return res.status(503).json({ error: GENERIC_AI_ERROR });
    }

    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseKey) {
      console.error('Supabase environment variables are not configured.');
      return res.status(503).json({ error: GENERIC_AI_ERROR });
    }

    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Please sign up or sign in to use AI Fix.' });
    }

    const sb = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: authError } = await sb.auth.getUser(token);
    if (authError || !userData.user) {
      return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    }

    let body: { xml?: string; json?: string; target?: 'qti' | 'graph'; instruction?: string } = {};
    if (typeof req.body === 'string') {
      try {
        body = req.body.trim()
          ? (JSON.parse(req.body) as { xml?: string; json?: string; target?: 'qti' | 'graph'; instruction?: string })
          : {};
      } catch {
        return res.status(400).json({ error: 'Invalid JSON request body.' });
      }
    } else if (req.body) {
      body = req.body;
    }

    const target = body.target === 'graph' ? 'graph' : 'qti';
    const sourceText = target === 'graph' ? String(body.json || '') : String(body.xml || '');
    const instruction = String(body.instruction || '');

    const userId = userData.user.id;
    if (!checkRateLimit(userHits, userId, USER_MAX_REQUESTS, USER_WINDOW_MS)) {
      return res.status(429).json({ error: GENERIC_AI_ERROR });
    }
    if (inFlightUsers.has(userId)) {
      return res.status(429).json({ error: GENERIC_AI_ERROR });
    }
    inFlightUsers.add(userId);
    activeUserId = userId;

    if (!sourceText.trim() || !instruction.trim()) {
      return res.status(400).json({ error: 'Both source content and instruction are required.' });
    }
    if (sourceText.length > MAX_SOURCE_CHARS || instruction.length > MAX_INSTRUCTION_CHARS) {
      return res.status(413).json({ error: 'Input is too large for AI Fix. Please shorten your snippet or instruction.' });
    }

    // Check daily free limit (10 requests/day) before calling OpenRouter
    const today = new Date().toISOString().slice(0, 10);
    const { data: existing } = await sb
      .from('ai_fix_usage')
      .select('request_count, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    const prevTotal = Number(existing?.request_count ?? 0);
    const updatedDay = typeof existing?.updated_at === 'string' ? existing.updated_at.slice(0, 10) : '';
    const dailyUsed = updatedDay === today ? prevTotal : 0;
    if (dailyUsed >= FREE_DAILY_LIMIT) {
      return res.status(429).json({
        error: `You have reached the free daily limit of ${FREE_DAILY_LIMIT} AI Fix requests.`,
        code: 'DAILY_LIMIT_REACHED',
        dailyLimit: FREE_DAILY_LIMIT,
        dailyUsed,
        requestCount: prevTotal,
      });
    }

    const models = getModels();
    const referer = String(req.headers.origin || req.headers.referer || 'https://qti-player-phi.vercel.app');
    let fixedContent = '';
    let lastError = 'All OpenRouter keys/models failed or reached quota.';

    const systemPrompt =
      target === 'graph'
        ? 'You are an expert 2D & 3D math graph JSON editor for QTI Elite Graph Studio. Apply the user instruction to the provided Graph Studio Project JSON accurately while preserving its schema (mode, 2D/3D objects, sliders, view). Return ONLY a JSON object with minimal search-and-replace patches: {"patches":[{"search":"exact substring from input JSON","replace":"new substring"}]}. Only if the entire JSON must be rewritten, return {"fullJson":{...}}. No markdown or extra text.'
        : 'You are an expert IMS QTI 2.1, 2.2, and 3.0 XML editor. Apply the user instruction to the provided QTI XML accurately while preserving existing structure and attributes unless asked to change them. To respond as fast as possible, return ONLY a JSON object with minimal search-and-replace patches: {"patches":[{"search":"exact substring from input XML","replace":"new substring"}]}. Keep "search" short but unique. Only if the entire document must be rewritten, return {"fullXml":"<...>"}. No markdown or extra text.';

    outer: for (const apiKey of keys) {
      for (const model of models) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
              'HTTP-Referer': referer,
              'X-Title': 'QTI Elite',
            },
            body: JSON.stringify({
              model,
              temperature: 0,
              max_tokens: 2048,
              reasoning: { effort: 'none' },
              messages: [
                { role: 'system', content: systemPrompt },
                {
                  role: 'user',
                  content: `Instruction: ${instruction}\n\n${target === 'graph' ? 'Graph JSON' : 'QTI XML'}:\n${sourceText}`,
                },
              ],
            }),
          });

          if (!orRes.ok) {
            const errText = await orRes.text();
            lastError = `OpenRouter error (${orRes.status}): ${errText.slice(0, 180)}`;
            if (isQuotaOrRetryable(orRes.status, errText)) {
              continue;
            }
            break;
          }

          const orJson = (await orRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const rawContent = orJson.choices?.[0]?.message?.content || '';
          const candidate = target === 'graph' ? applyGraphPatches(sourceText, rawContent) : applyPatches(sourceText, rawContent);
          if (candidate) {
            fixedContent = candidate;
            break outer;
          }
          lastError = `OpenRouter response did not contain valid ${target === 'graph' ? 'JSON' : 'XML'}.`;
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Network error calling OpenRouter.';
        } finally {
          clearTimeout(timer);
        }
      }
    }

    if (!fixedContent) {
      console.error('AI Fix failed:', lastError);
      return res.status(502).json({ error: GENERIC_AI_ERROR });
    }

    // Track request count in Supabase ai_fix_usage table
    const nextCount = prevTotal + 1;
    const nextDaily = dailyUsed + 1;
    await sb.from('ai_fix_usage').upsert(
      {
        user_id: userId,
        email: userData.user.email || null,
        request_count: nextCount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    return res.status(200).json({
      fixedXml: target === 'qti' ? fixedContent : undefined,
      fixedJson: target === 'graph' ? fixedContent : undefined,
      requestCount: nextCount,
      dailyUsed: nextDaily,
      dailyLimit: FREE_DAILY_LIMIT,
    });
  } catch (err) {
    console.error('Unexpected /api/ai-fix error:', err);
    return res.status(500).json({
      error: GENERIC_AI_ERROR,
    });
  } finally {
    if (activeUserId) inFlightUsers.delete(activeUserId);
  }
}
