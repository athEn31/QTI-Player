export interface AiFixResult {
  fixedXml: string;
  requestCount?: number;
  dailyUsed?: number;
  dailyLimit?: number;
}

export interface AiGraphFixResult {
  fixedJson: string;
  requestCount?: number;
  dailyUsed?: number;
  dailyLimit?: number;
}

export class DailyLimitError extends Error {
  dailyUsed: number;
  dailyLimit: number;
  constructor(message: string, dailyUsed = 10, dailyLimit = 10) {
    super(message);
    this.name = 'DailyLimitError';
    this.dailyUsed = dailyUsed;
    this.dailyLimit = dailyLimit;
  }
}

export const GENERIC_AI_ERROR = 'Please try again after sometime.';

async function callAiFixEndpoint(
  payload: Record<string, unknown>,
  accessToken: string
): Promise<{
  fixedXml?: string;
  fixedJson?: string;
  xml?: string;
  requestCount?: number;
  dailyUsed?: number;
  dailyLimit?: number;
}> {
  const endpoint = (import.meta.env.VITE_AI_FIX_ENDPOINT as string | undefined) || '/api/ai-fix';

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(GENERIC_AI_ERROR);
  }

  const data = (await res.json().catch(() => ({}))) as {
    fixedXml?: string;
    fixedJson?: string;
    xml?: string;
    requestCount?: number;
    dailyUsed?: number;
    dailyLimit?: number;
    code?: string;
    error?: string;
  };

  if (res.status === 429 && data.code === 'DAILY_LIMIT_REACHED') {
    throw new DailyLimitError(
      data.error || 'Daily free limit of 10 AI Fix requests reached.',
      data.dailyUsed ?? 10,
      data.dailyLimit ?? 10
    );
  }

  if (!res.ok) {
    if (res.status === 401 || res.status === 400) {
      throw new Error(data.error || GENERIC_AI_ERROR);
    }
    throw new Error(GENERIC_AI_ERROR);
  }

  return data;
}

export async function requestAiQtiFix(
  xml: string,
  instruction: string,
  accessToken: string
): Promise<AiFixResult> {
  const data = await callAiFixEndpoint({ target: 'qti', xml, instruction }, accessToken);
  const fixedXml = data.fixedXml ?? data.xml;
  if (!fixedXml) {
    throw new Error(GENERIC_AI_ERROR);
  }
  return {
    fixedXml,
    requestCount: data.requestCount,
    dailyUsed: data.dailyUsed,
    dailyLimit: data.dailyLimit,
  };
}

export async function requestAiGraphFix(
  json: string,
  instruction: string,
  accessToken: string
): Promise<AiGraphFixResult> {
  const data = await callAiFixEndpoint({ target: 'graph', json, instruction }, accessToken);
  if (!data.fixedJson) {
    throw new Error(GENERIC_AI_ERROR);
  }
  return {
    fixedJson: data.fixedJson,
    requestCount: data.requestCount,
    dailyUsed: data.dailyUsed,
    dailyLimit: data.dailyLimit,
  };
}
