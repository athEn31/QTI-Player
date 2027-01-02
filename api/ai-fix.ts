import { createClient } from '@supabase/supabase-js';
import { hasConfiguredAiKeys, runWithAiEngine } from './ai-engine.js';
import {
  buildFocusedGraphPrompt,
  buildGraphSystemPrompt,
  classifyGraphIntent,
  getCachedGraphPlan,
  parseGraphPlan,
  PLANNER_SYSTEM_PROMPT,
  setCachedGraphPlan,
  validateGraphProjectJson,
} from './graph-router.js';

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

const VOID_HTML_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col', 'area', 'base', 'embed', 'param', 'source', 'track', 'wbr']);
const QTI_ROOT_TAGS = new Set([
  'assessmentitem',
  'qti-assessment-item',
  'assessmenttest',
  'qti-assessment-test',
  'assessmentsection',
  'qti-assessment-section',
  'rubricblock',
  'qti-rubric-block',
  'itembody',
  'qti-item-body',
  'qti-assessment-stimulus',
  'assessmentstimulus',
]);

function isValidQtiXml(xml: string): boolean {
  const trimmed = xml.trim();
  if (!trimmed.startsWith('<') || !trimmed.endsWith('>')) return false;
  const cleaned = trimmed
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .trim();
  if (!cleaned.startsWith('<')) return false;

  const stack: string[] = [];
  let rootTag = '';
  const tagRe = /<\/?([a-zA-Z][\w:-]*)(?:\s[^<>]*?)?\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(cleaned)) !== null) {
    const full = m[0];
    const name = m[1].toLowerCase();
    const isClose = full.startsWith('</');
    const isSelfClose = full.endsWith('/>') || VOID_HTML_TAGS.has(name);
    if (!rootTag) {
      if (isClose) return false;
      rootTag = name;
      if (!QTI_ROOT_TAGS.has(rootTag)) return false;
    }
    if (isClose) {
      const top = stack.pop();
      if (top !== name) return false;
    } else if (!isSelfClose) {
      stack.push(name);
    }
  }
  return Boolean(rootTag) && stack.length === 0;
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
        return isValidQtiXml(full) ? full : null;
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
        return applied > 0 && isValidQtiXml(updated) ? updated : null;
      }
      return null;
    } catch {
      return null;
    }
  }

  const full = extractXml(raw);
  return isValidQtiXml(full) ? full : null;
}

function applyGraphPatches(jsonStr: string, raw: string): string | null {
  const trimmed = raw.trim();
  const fencedJson = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const jsonCandidate = (fencedJson ? fencedJson[1] : trimmed).trim();

  if (jsonCandidate.startsWith('{') || jsonCandidate.startsWith('[')) {
    try {
      const parsed = JSON.parse(jsonCandidate) as {
        patches?: PatchOp[];
        fullJson?: unknown;
        mode?: '2D' | '3D';
        objects?: Array<Record<string, unknown>>;
        append?: boolean;
      } | PatchOp[];
      let resultJson: string | null = null;

      if (!Array.isArray(parsed) && parsed.fullJson && typeof parsed.fullJson === 'object') {
        resultJson = JSON.stringify(parsed.fullJson);
      } else if (!Array.isArray(parsed) && Array.isArray(parsed.objects) && parsed.objects.length > 0) {
        const proj = JSON.parse(jsonStr) as Record<string, unknown>;
        const targetMode: '2D' | '3D' =
          parsed.mode === '3D' || parsed.mode === '2D'
            ? parsed.mode
            : proj.mode === '3D'
              ? '3D'
              : '2D';
        proj.mode = targetMode;
        const scene =
          proj[targetMode] && typeof proj[targetMode] === 'object'
            ? (proj[targetMode] as Record<string, unknown>)
            : { objects: [], sliders: {}, view: {} };
        const existing = Array.isArray(scene.objects) ? scene.objects : [];
        scene.objects = parsed.append ? [...existing, ...parsed.objects] : parsed.objects;
        proj[targetMode] = scene;
        resultJson = JSON.stringify(proj);
      } else {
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
            resultJson = updated;
          }
        } else if (!Array.isArray(parsed) && 'mode' in (parsed as Record<string, unknown>)) {
          resultJson = JSON.stringify(parsed);
        }
      }

      if (resultJson) {
        const err = validateGraphProjectJson(resultJson);
        if (!err) return resultJson;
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

    if (!hasConfiguredAiKeys()) {
      console.error('No AI provider API keys configured.');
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

    const referer = String(req.headers.origin || req.headers.referer || 'https://qti-player-phi.vercel.app');

    let systemPrompt: string;
    if (target === 'graph') {
      let currentMode: '2D' | '3D' = '2D';
      try {
        const parsedProj = JSON.parse(sourceText) as { mode?: string };
        if (parsedProj.mode === '3D') currentMode = '3D';
      } catch {
        /* fallback to 2D */
      }
      const intent = classifyGraphIntent(instruction, currentMode);
      if (intent.confident) {
        systemPrompt = buildGraphSystemPrompt(intent);
      } else {
        let plan = getCachedGraphPlan(currentMode, instruction);
        if (!plan) {
          const planRes = await runWithAiEngine({
            systemPrompt: PLANNER_SYSTEM_PROMPT,
            userPrompt: `Current mode: ${currentMode}\nRequest: ${instruction}`,
            referer,
            parseAndValidate: parseGraphPlan,
          });
          if ('value' in planRes) {
            plan = planRes.value;
            setCachedGraphPlan(currentMode, instruction, plan);
          }
        }
        systemPrompt = plan ? buildFocusedGraphPrompt(plan) : buildGraphSystemPrompt(intent);
      }
    } else {
      systemPrompt =
        'You are an expert IMS QTI 2.1, 2.2, and 3.0 XML editor. Apply the user instruction to the provided QTI XML accurately while preserving existing structure and attributes unless asked to change them.\n' +
        'Renderer DOM & CSS rules (important when styling or targeting elements):\n' +
        '- For standalone XML, put CSS inside <style>...</style> in itemBody/qti-item-body (or data:text/css on qti-stylesheet/stylesheet); external href stylesheets only resolve inside ZIP packages.\n' +
        '- Item CSS is automatically scoped to .qti-item-scope, and #id selectors are automatically rewritten to #q-id.\n' +
        '- QTI tags are rendered into HTML with these classes (do NOT write CSS selectors for raw QTI tag names like qti-gap or associableHotspot):\n' +
        '  * Gap match / graphic gap match: .x-gap (text gap), .x-dropzone (graphic drop zone), .x-tray (tile tray), .x-tile (draggable tile), .x-stage (graphic stage).\n' +
        '  * Choice / order / hotspot: .x-choices, .x-choice, .x-order, .x-hotspot-shape, .x-prompt, .x-stim (passage), .x-fbcard (feedback).\n' +
        '- Inline style="..." and class="..." attributes on QTI elements are preserved on their rendered HTML elements.\n' +
        'To respond as fast as possible, return ONLY a JSON object with minimal search-and-replace patches: {"patches":[{"search":"exact substring from input XML","replace":"new substring"}]}. Keep "search" short but unique. Only if the entire document must be rewritten, return {"fullXml":"<...>"}. No markdown or extra text.';
    }

    const userPrompt = `Instruction: ${instruction}\n\n${target === 'graph' ? 'Graph JSON' : 'QTI XML'}:\n${sourceText}`;

    const engineResult = await runWithAiEngine({
      systemPrompt,
      userPrompt,
      referer,
      parseAndValidate: (rawContent) =>
        target === 'graph' ? applyGraphPatches(sourceText, rawContent) : applyPatches(sourceText, rawContent),
    });

    if ('error' in engineResult) {
      console.error('AI Engine failed:', engineResult.error);
      return res.status(502).json({ error: GENERIC_AI_ERROR });
    }
    const fixedContent = engineResult.value;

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
