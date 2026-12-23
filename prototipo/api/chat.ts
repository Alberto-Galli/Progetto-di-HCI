import { GoogleGenAI, type FunctionDeclaration } from '@google/genai';

interface ChatApiRequestBody {
  model?: string;
  systemInstruction?: string;
  prompt?: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  functionDeclarations?: FunctionDeclaration[];
  allowWebSearch?: boolean;
}

const TEXT_MODEL_CHAIN = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'] as const;
const DEFAULT_TEXT_MODEL = TEXT_MODEL_CHAIN[0];

const OFFICIAL_DOMAIN_PATTERNS = [
  /(^|\.)normattiva\.it$/i,
  /(^|\.)gazzettaufficiale\.it$/i,
  /(^|\.)senato\.it$/i,
  /(^|\.)camera\.it$/i,
  /(^|\.)parlamento\.it$/i,
  /(^|\.)governo\.it$/i,
  /(^|\.)quirinale\.it$/i,
  /(^|\.)cortedicassazione\.it$/i,
  /(^|\.)cortecostituzionale\.it$/i,
  /(^|\.)agenziaentrate\.gov\.it$/i,
  /(^|\.)giustizia\.it$/i,
  /\.gov\.it$/i,
  /\.europa\.eu$/i,
];

function isOfficialUrl(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname;
    return OFFICIAL_DOMAIN_PATTERNS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

/**
 * Vercel Serverless Endpoint for the unified House Text Agent.
 * Reads GEMINI_API_KEY strictly on the server so no secret is exposed in production bundles.
 */
export default async function handler(
  req: { method?: string; body?: ChatApiRequestBody },
  res: {
    status: (code: number) => { json: (body: unknown) => void };
    setHeader?: (name: string, value: string) => void;
  }
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'Servizio di analisi temporaneamente non disponibile.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const body = req.body ?? {};
  const prompt = String(body.prompt ?? '').trim();
  if (!prompt) {
    res.status(400).json({ error: 'Il campo prompt è obbligatorio.' });
    return;
  }

  const model = body.model || DEFAULT_TEXT_MODEL;
  const systemInstruction = body.systemInstruction || '';
  const history = Array.isArray(body.history) ? body.history : [];
  const functionDeclarations = Array.isArray(body.functionDeclarations)
    ? body.functionDeclarations
    : [];
  const allowWebSearch = Boolean(body.allowWebSearch);

  const ai = new GoogleGenAI({ apiKey });

  const contents = [
    ...history.slice(-10).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    { role: 'user' as const, parts: [{ text: prompt }] },
  ];

  const runGenerate = async (modelName: string, withSearch: boolean) => {
    const tools: Array<Record<string, unknown>> = [];
    if (functionDeclarations.length > 0 && !withSearch) {
      tools.push({ functionDeclarations });
    } else if (withSearch) {
      tools.push({ googleSearch: {} });
    }

    return ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction,
        ...(tools.length > 0 ? { tools } : {}),
        temperature: 0.5,
      },
    });
  };

  try {
    let activeModel = model;
    let response;
    let usedSearch = false;

    const tryWithModel = async (modelName: string) => {
      if (allowWebSearch) {
        try {
          const r = await runGenerate(modelName, true);
          usedSearch = true;
          return r;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (/429|quota|billing|google_search|grounding/i.test(msg)) {
            return runGenerate(modelName, false);
          }
          throw err;
        }
      }
      return runGenerate(modelName, false);
    };

    const candidatesToTry = Array.from(new Set([activeModel, ...TEXT_MODEL_CHAIN]));
    let lastErr: unknown = null;
    for (const candidateModel of candidatesToTry) {
      try {
        activeModel = candidateModel;
        response = await tryWithModel(candidateModel);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isRetryable = /404|NOT_FOUND|503|UNAVAILABLE|429|high demand|overloaded|no longer available/i.test(
          msg
        );
        if (!isRetryable) {
          throw err;
        }
      }
    }

    if (!response) {
      throw lastErr ?? new Error('Nessun modello Gemini disponibile al momento.');
    }

    const text = response.text ?? '';
    const functionCalls = (response.functionCalls ?? []).map((fc) => ({
      name: fc.name ?? '',
      args: (fc.args as Record<string, unknown> | undefined) ?? {},
    }));

    // Extract official grounding citations if Google Search was used
    const citationsMap = new Map<string, { url: string; title: string }>();
    const searchQueries: string[] = [];

    const candidates = (response as unknown as {
      candidates?: Array<{
        groundingMetadata?: {
          webSearchQueries?: string[];
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    }).candidates;

    const grounding = candidates?.[0]?.groundingMetadata;
    if (grounding?.webSearchQueries) {
      for (const q of grounding.webSearchQueries) {
        if (q && !searchQueries.includes(q)) searchQueries.push(q);
      }
    }
    if (grounding?.groundingChunks) {
      for (const chunk of grounding.groundingChunks) {
        const url = chunk.web?.uri;
        if (url && isOfficialUrl(url) && !citationsMap.has(url)) {
          citationsMap.set(url, { url, title: chunk.web?.title || url });
        }
      }
    }

    res.status(200).json({
      text,
      functionCalls,
      webCitations: Array.from(citationsMap.values()),
      searchQueries,
      model: activeModel,
      usedSearch,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: msg });
  }
}
