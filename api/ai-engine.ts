// Multi-provider AI Engine with per-key concurrency balancing and automatic failover
// across Google Gemini and OpenRouter.

export type AiProvider = 'gemini' | 'openrouter';

interface KeySlot {
  id: string;
  provider: AiProvider;
  apiKey: string;
  inFlight: number;
  cooldownUntil: number;
  consecutiveErrors: number;
}

export interface EngineResult {
  rawText: string;
  provider: AiProvider;
  model: string;
}

const keyPool = new Map<string, KeySlot>();

function getConfiguredSlots(): KeySlot[] {
  const specs: Array<{ provider: AiProvider; key: string }> = [];

  const geminiKeys = [
    ...(process.env.GEMINI_API_KEYS || '').split(','),
    process.env.GEMINI_API_KEY || '',
    process.env.GOOGLE_API_KEY || '',
  ]
    .map((k) => k.trim())
    .filter(Boolean);

  for (const key of new Set(geminiKeys)) {
    specs.push({ provider: 'gemini', key });
  }

  const orKeys = [
    ...(process.env.OPENROUTER_API_KEYS || '').split(','),
    process.env.OPENROUTER_API_KEY || '',
    process.env.OPENROUTER_FALLBACK_API_KEY || '',
  ]
    .map((k) => k.trim())
    .filter(Boolean);

  for (const key of new Set(orKeys)) {
    specs.push({ provider: 'openrouter', key });
  }

  return specs.map(({ provider, key }) => {
    const id = `${provider}:${key.slice(0, 8)}:${key.slice(-4)}`;
    let slot = keyPool.get(id);
    if (!slot) {
      slot = { id, provider, apiKey: key, inFlight: 0, cooldownUntil: 0, consecutiveErrors: 0 };
      keyPool.set(id, slot);
    }
    return slot;
  });
}

export function hasConfiguredAiKeys(): boolean {
  return getConfiguredSlots().length > 0;
}

const GEMINI_MODELS_DEFAULT = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];
const OPENROUTER_MODELS_DEFAULT = [
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'mistralai/mistral-small-3.1-24b-instruct:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
];

const isFreeOpenRouterModel = (m: string) => m === 'openrouter/free' || m.endsWith(':free');

function getModelsForProvider(provider: AiProvider): string[] {
  if (provider === 'gemini') {
    const raw = process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || '';
    const list = [...new Set(raw.split(',').map((m) => m.trim()).filter(Boolean))];
    return list.length ? [...new Set([...list, ...GEMINI_MODELS_DEFAULT])] : GEMINI_MODELS_DEFAULT;
  }
  const raw = process.env.OPENROUTER_MODELS || process.env.OPENROUTER_MODEL || '';
  const list = raw.split(',').map((m) => m.trim()).filter((m) => m && isFreeOpenRouterModel(m));
  return list.length ? [...new Set([...list, ...OPENROUTER_MODELS_DEFAULT])] : OPENROUTER_MODELS_DEFAULT;
}

function markKeyFailure(slot: KeySlot, status: number, bodyText: string) {
  slot.consecutiveErrors += 1;
  const isQuota =
    status === 402 ||
    status === 429 ||
    /quota|rate.?limit|insufficient|exceeded|resource_exhausted/i.test(bodyText);
  const cooldownMs = status === 402 ? 15 * 60_000 : isQuota ? 60_000 : 20_000;
  slot.cooldownUntil = Date.now() + cooldownMs;
}

function markKeySuccess(slot: KeySlot) {
  slot.consecutiveErrors = 0;
  slot.cooldownUntil = 0;
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  signal: AbortSignal,
): Promise<{ ok: true; text: string } | { ok: false; status: number; body: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!res.ok) {
    return { ok: false, status: res.status, body: await res.text() };
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return { ok: true, text };
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  referer: string,
  signal: AbortSignal,
): Promise<{ ok: true; text: string } | { ok: false; status: number; body: string }> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    signal,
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
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    return { ok: false, status: res.status, body: await res.text() };
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return { ok: true, text: data.choices?.[0]?.message?.content || '' };
}

/**
 * Execute an AI request across all configured Gemini & OpenRouter keys.
 * - Routes concurrent requests to the least-loaded healthy key (lowest `inFlight`).
 * - On any provider/key/validation error, cools down that key and fails over to the next key/provider.
 */
export async function runWithAiEngine<T>(opts: {
  systemPrompt: string;
  userPrompt: string;
  referer: string;
  parseAndValidate: (rawText: string) => T | null;
}): Promise<{ value: T; provider: AiProvider; model: string } | { error: string }> {
  const slots = getConfiguredSlots();
  if (!slots.length) {
    return { error: 'No AI provider API keys configured.' };
  }

  const now = Date.now();
  // Prefer healthy keys sorted by lowest inFlight count for concurrent load balancing;
  // append cooling-down keys at the end as last-resort fallback.
  const orderedSlots = [...slots].sort((a, b) => {
    const aCooling = a.cooldownUntil > now ? 1 : 0;
    const bCooling = b.cooldownUntil > now ? 1 : 0;
    if (aCooling !== bCooling) return aCooling - bCooling;
    if (a.inFlight !== b.inFlight) return a.inFlight - b.inFlight;
    return a.consecutiveErrors - b.consecutiveErrors;
  });

  let lastError = 'All configured AI providers and keys failed.';
  const deadline = Date.now() + 8500;

  for (const slot of orderedSlots) {
    if (Date.now() >= deadline) break;
    const models = getModelsForProvider(slot.provider);
    slot.inFlight += 1;
    try {
      for (const model of models) {
        const remaining = deadline - Date.now();
        if (remaining < 1500) break;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), Math.min(6000, remaining));
        try {
          const res =
            slot.provider === 'gemini'
              ? await callGemini(slot.apiKey, model, opts.systemPrompt, opts.userPrompt, controller.signal)
              : await callOpenRouter(
                  slot.apiKey,
                  model,
                  opts.systemPrompt,
                  opts.userPrompt,
                  opts.referer,
                  controller.signal,
                );

          if (!res.ok) {
            lastError = `${slot.provider} (${model}) ${res.status}: ${res.body.slice(0, 160)}`;
            // Key/auth/credit errors should immediately divert to the next key
            const isKeyError =
              [401, 402, 403].includes(res.status) ||
              /invalid.?api.?key|insufficient.?credits|key.?expired|unauthorized/i.test(res.body);
            if (isKeyError) {
              markKeyFailure(slot, res.status, res.body);
              break;
            }
            // Upstream 429 / model rate-limit: try the next model on this key before moving on
            continue;
          }

          const parsed = opts.parseAndValidate(res.text);
          if (parsed !== null) {
            markKeySuccess(slot);
            return { value: parsed, provider: slot.provider, model };
          }
          lastError = `${slot.provider} (${model}) returned invalid or uncompilable output.`;
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Network error calling AI provider.';
          markKeyFailure(slot, 503, lastError);
        } finally {
          clearTimeout(timer);
        }
      }
    } finally {
      slot.inFlight = Math.max(0, slot.inFlight - 1);
    }
  }

  return { error: lastError };
}
