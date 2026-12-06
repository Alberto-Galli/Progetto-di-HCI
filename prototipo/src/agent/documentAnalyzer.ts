import { GoogleGenAI } from '@google/genai';
import type { DocumentFormat } from '../types/app';

export interface AnalyzedFileMetadata {
  cleanTitle: string;
  format: DocumentFormat;
  sizeLabel: string;
  category: string;
  summary: string;
  expiryDate: string | null;
  extractedText?: string;
}

const ACCEPTED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt'];

export function isSupportedUploadFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  if (file.type === 'application/pdf' || file.type === 'text/plain') return true;
  if (file.type.startsWith('image/')) return true;
  return false;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function detectFormat(file: File): DocumentFormat {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') return 'PDF';
  if (lower.endsWith('.png') || file.type === 'image/png') return 'PNG';
  if (lower.endsWith('.webp') || file.type === 'image/webp') return 'WEBP';
  if (lower.endsWith('.txt') || file.type === 'text/plain') return 'TXT';
  return 'JPEG';
}

export function cleanFileTitle(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || fileName;
}

function extractFallbackExpiryDate(sourceText: string): string | null {
  if (!sourceText) return null;
  // Prefer ISO date YYYY-MM-DD near "scadenz" or anywhere in text
  const isoNear = sourceText.match(/scadenz[^\n]{0,40}?(\d{4}-\d{2}-\d{2})/i);
  if (isoNear?.[1]) return isoNear[1];
  // Match Italian DD/MM/YYYY or DD-MM-YYYY near "scadenz" or "entro il"
  const itNear = sourceText.match(/(?:scadenz|entro\s+il|valid[oa]\s+fino\s+al)[^\n]{0,40}?(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/i);
  if (itNear) {
    const [, dd, mm, yyyy] = itNear;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const anyIso = sourceText.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (anyIso?.[1]) return anyIso[1];
  return null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Errore lettura file'));
    reader.readAsDataURL(file);
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Timeout analisi documento')), ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Extracts local metadata immediately and optionally calls Gemini (with an 8s timeout)
 * to extract title, category, concise Italian summary, and optional expiry date.
 * Always falls back cleanly to local metadata on error or missing API key.
 */
export async function analyzeUploadedFile(file: File): Promise<AnalyzedFileMetadata> {
  const format = detectFormat(file);
  const cleanTitle = cleanFileTitle(file.name);
  const sizeLabel = formatFileSize(file.size);

  let rawText: string | undefined;
  if (format === 'TXT') {
    try {
      rawText = await file.text();
    } catch {
      rawText = undefined;
    }
  }

  const fallback: AnalyzedFileMetadata = {
    cleanTitle,
    format,
    sizeLabel,
    category: format === 'PDF' ? 'Documento PDF' : format === 'TXT' ? 'Nota di testo' : 'Immagine',
    summary: rawText
      ? rawText.replace(/\s+/g, ' ').trim().slice(0, 220)
      : `Documento ${format} (${sizeLabel}) caricato dal dispositivo locale.`,
    expiryDate: extractFallbackExpiryDate(`${file.name}\n${rawText ?? ''}`),
    extractedText: rawText ? rawText.slice(0, 1200) : undefined,
  };

  // Skip remote upload for very large files (> 3 MB for serverless payload limits) to keep UX instant
  if (file.size > 3 * 1024 * 1024) {
    return fallback;
  }

  try {
    const mimeType =
      file.type ||
      (format === 'PDF'
        ? 'application/pdf'
        : format === 'PNG'
          ? 'image/png'
          : format === 'WEBP'
            ? 'image/webp'
            : 'image/jpeg');

    const base64Data = format === 'TXT' && rawText ? undefined : await fileToBase64(file);

    // 1. Try Vercel Serverless Function /api/analyze-document first (production-safe)
    try {
      const res = await withTimeout(
        fetch('/api/analyze-document', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            format,
            mimeType,
            rawText: format === 'TXT' ? rawText?.slice(0, 4000) : undefined,
            base64Data,
          }),
        }),
        8000
      );

      if (res.ok) {
        const parsed = (await res.json()) as {
          title?: string;
          category?: string;
          summary?: string;
          expiryDate?: string | null;
        };
        return {
          cleanTitle: parsed.title?.trim() || fallback.cleanTitle,
          format,
          sizeLabel,
          category: parsed.category?.trim() || fallback.category,
          summary: parsed.summary?.trim() || fallback.summary,
          expiryDate:
            parsed.expiryDate && parsed.expiryDate !== 'null' ? String(parsed.expiryDate) : null,
          extractedText: fallback.extractedText,
        };
      }
    } catch {
      // Fall through to local key if running `vite dev` without Vercel CLI
    }

    // 2. Localhost fallback using VITE_GEMINI_API_KEY
    const apiKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';
    if (!apiKey) {
      return fallback;
    }

    const ai = new GoogleGenAI({ apiKey });
    const prompt = `Analizza questo documento e rispondi ESCLUSIVAMENTE con un JSON valido (senza markdown o backtick) con questa struttura:
{"title": "titolo leggibile breve in italiano", "category": "una categoria breve es. Contratto, Polizza, Fattura, Identità, Documento", "summary": "riassunto conciso in italiano di 1-2 frasi sui contenuti chiave", "expiryDate": "YYYY-MM-DD oppure null se assente"}`;

    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
      { text: prompt },
    ];

    if (format === 'TXT' && rawText) {
      parts.push({ text: `Contenuto del file (${file.name}):\n${rawText.slice(0, 4000)}` });
    } else if (base64Data) {
      parts.push({ inlineData: { data: base64Data, mimeType } });
    }

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: [{ role: 'user', parts }],
      }),
      8000
    );

    const text = (response.text ?? '').trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;

    const parsed = JSON.parse(jsonMatch[0]) as {
      title?: string;
      category?: string;
      summary?: string;
      expiryDate?: string | null;
    };

    return {
      cleanTitle: parsed.title?.trim() || fallback.cleanTitle,
      format,
      sizeLabel,
      category: parsed.category?.trim() || fallback.category,
      summary: parsed.summary?.trim() || fallback.summary,
      expiryDate:
        parsed.expiryDate && parsed.expiryDate !== 'null' ? String(parsed.expiryDate) : null,
      extractedText: fallback.extractedText,
    };
  } catch {
    return fallback;
  }
}
