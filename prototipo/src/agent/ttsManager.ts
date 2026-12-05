/**
 * Italian Text-to-Speech (TTS) Manager based on Web Speech API (window.speechSynthesis).
 * Deterministically selects and locks a single consistent Italian FEMALE voice
 * with fixed pitch and rate across all playback surfaces (Live fallback, Chat "Ascolta", Document "Ascolta").
 */

export const GEMINI_LIVE_FEMALE_VOICE_NAME = 'Aoede';
export const FIXED_TTS_RATE = 1.02;
export const FIXED_TTS_PITCH = 1.02;

const FEMALE_ITALIAN_VOICE_PRIORITY = [
  'google italiano',
  'microsoft elsa online (natural)',
  'microsoft isabella online (natural)',
  'microsoft elsa',
  'microsoft isabella',
  'elsa',
  'isabella',
  'alice',
  'federica',
  'silvia',
  'chiara',
  'samantha',
] as const;

const MALE_VOICE_KEYWORDS = [
  'cosimo',
  'diego',
  'luca',
  'giuseppe',
  'benigno',
  'calimero',
  'cataldo',
  'gianni',
  'lisandro',
  'rinaldo',
  'paolo',
  'giorgio',
  'matteo',
  'marco',
  'male',
  'uomo',
  'masch',
] as const;

export interface TtsSpeakOptions {
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyMaleVoice(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  return MALE_VOICE_KEYWORDS.some((kw) => name.includes(kw));
}

let lockedFemaleVoice: SpeechSynthesisVoice | null = null;
let lockedFemaleVoiceUri: string | null = null;

/**
 * Deterministic, cached Italian female voice selector.
 * Once a voice is selected from a populated voice list, it stays locked so
 * every utterance across the app sounds identical.
 */
export function getConsistentFemaleItalianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) {
    return lockedFemaleVoice;
  }

  // If already locked and still available in the browser voice list, keep returning the exact same voice
  if (lockedFemaleVoiceUri) {
    const stillAvailable = voices.find((v) => v.voiceURI === lockedFemaleVoiceUri);
    if (stillAvailable) {
      lockedFemaleVoice = stillAvailable;
      return stillAvailable;
    }
  }

  const italianExact = voices.filter((v) => v.lang.toLowerCase() === 'it-it');
  const italianAny = voices.filter((v) => v.lang.toLowerCase().startsWith('it'));
  const pool = italianExact.length > 0 ? italianExact : italianAny;
  if (pool.length === 0) return null;

  const nonMalePool = pool.filter((v) => !isLikelyMaleVoice(v));
  const candidates = nonMalePool.length > 0 ? nonMalePool : pool;

  // Walk explicit female priority list in deterministic order
  for (const preferred of FEMALE_ITALIAN_VOICE_PRIORITY) {
    const exactMatch = candidates.find((v) => v.name.toLowerCase() === preferred);
    if (exactMatch) {
      lockedFemaleVoice = exactMatch;
      lockedFemaleVoiceUri = exactMatch.voiceURI;
      return exactMatch;
    }
    const partialMatch = candidates.find((v) => v.name.toLowerCase().includes(preferred));
    if (partialMatch) {
      lockedFemaleVoice = partialMatch;
      lockedFemaleVoiceUri = partialMatch.voiceURI;
      return partialMatch;
    }
  }

  // Fallback: first non-male Italian voice (preferring non-local/cloud neural voice)
  const fallback =
    candidates.find((v) => !v.localService) ??
    candidates[0] ??
    null;

  if (fallback) {
    lockedFemaleVoice = fallback;
    lockedFemaleVoiceUri = fallback.voiceURI;
  }
  return fallback;
}

export class TtsManager {
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeOnEnd: (() => void) | null = null;
  private speakingFlag = false;
  private pendingVoicesTimer: number | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      getConsistentFemaleItalianVoice();
      const handleVoicesChanged = () => {
        getConsistentFemaleItalianVoice();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', handleVoicesChanged);
      if ('onvoiceschanged' in window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = handleVoicesChanged;
      }
    }
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  isSpeaking(): boolean {
    if (!this.isSupported()) return false;
    return this.speakingFlag || window.speechSynthesis.speaking;
  }

  speak(text: string, options: TtsSpeakOptions = {}): boolean {
    if (!this.isSupported()) {
      options.onError?.('Sintesi vocale (speechSynthesis) non supportata dal browser.');
      return false;
    }

    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) {
      options.onEnd?.();
      return false;
    }

    // Cancel any ongoing speech cleanly before starting
    this.stop();

    const startUtterance = () => {
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = 'it-IT';
      utterance.rate = options.rate ?? FIXED_TTS_RATE;
      utterance.pitch = options.pitch ?? FIXED_TTS_PITCH;

      const voice = getConsistentFemaleItalianVoice();
      if (voice) {
        utterance.voice = voice;
      }

      this.activeUtterance = utterance;
      this.activeOnEnd = options.onEnd ?? null;

      utterance.onstart = () => {
        if (this.activeUtterance !== utterance) return;
        this.speakingFlag = true;
        options.onStart?.();
      };

      utterance.onend = () => {
        if (this.activeUtterance !== utterance) return;
        this.speakingFlag = false;
        this.activeUtterance = null;
        this.activeOnEnd = null;
        options.onEnd?.();
      };

      utterance.onerror = (ev) => {
        if (this.activeUtterance !== utterance) return;
        this.speakingFlag = false;
        this.activeUtterance = null;
        this.activeOnEnd = null;
        if (ev.error === 'canceled' || ev.error === 'interrupted') {
          options.onEnd?.();
        } else {
          options.onError?.(`Errore TTS: ${ev.error}`);
        }
      };

      window.speechSynthesis.speak(utterance);
    };

    // On cold browser startup, wait briefly for voiceschanged so the very first utterance locks the female voice
    const currentVoices = window.speechSynthesis.getVoices();
    if (!lockedFemaleVoice && (!currentVoices || currentVoices.length === 0)) {
      let started = false;
      const runOnce = () => {
        if (started) return;
        started = true;
        if (this.pendingVoicesTimer !== null) {
          window.clearTimeout(this.pendingVoicesTimer);
          this.pendingVoicesTimer = null;
        }
        window.speechSynthesis.removeEventListener?.('voiceschanged', runOnce);
        startUtterance();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', runOnce);
      this.pendingVoicesTimer = window.setTimeout(runOnce, 250);
      return true;
    }

    startUtterance();
    return true;
  }

  stop(): void {
    if (!this.isSupported()) return;
    if (this.pendingVoicesTimer !== null) {
      window.clearTimeout(this.pendingVoicesTimer);
      this.pendingVoicesTimer = null;
    }
    const prevEnd = this.activeOnEnd;
    const wasSpeaking = this.speakingFlag || window.speechSynthesis.speaking;
    this.speakingFlag = false;
    this.activeUtterance = null;
    this.activeOnEnd = null;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore cancel errors
    }
    if (wasSpeaking && prevEnd) {
      prevEnd();
    }
  }
}

export const ttsManager = new TtsManager();
