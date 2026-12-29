import { GoogleGenAI } from '@google/genai';

interface VercelLikeRequest {
  method?: string;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

/**
 * Vercel Serverless Function: issues a short-lived ephemeral token for Gemini Live
 * so the real GEMINI_API_KEY never ships to the browser bundle in production.
 */
export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader?.('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({ error: 'GEMINI_API_KEY non configurata sul server' });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1alpha' },
    });

    const now = Date.now();
    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(now + 30 * 60_000).toISOString(),
        newSessionExpireTime: new Date(now + 2 * 60_000).toISOString(),
      },
    });

    if (!token.name) {
      res.status(502).json({ error: 'Token effimero non restituito da Gemini' });
      return;
    }

    res.status(200).json({ token: token.name });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore creazione token vocale';
    res.status(502).json({ error: message });
  }
}
