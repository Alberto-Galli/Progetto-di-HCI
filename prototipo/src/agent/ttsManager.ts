/**
 * Italian Text-to-Speech (TTS) Manager based on Web Speech API (window.speechSynthesis).
 * Automatically selects the best Italian voice (preferring Google / Natural voices on Chrome/Edge)
 * and provides clean callbacks for mutual exclusion with Gemini Live API audio.
 */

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

export class TtsManager {
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeOnEnd: (() => void) | null = null;
  private speakingFlag = false;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshBestItalianVoice();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.refreshBestItalianVoice();
      });
    }
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  isSpeaking(): boolean {
    if (!this.isSupported()) return false;
    return this.speakingFlag || window.speechSynthesis.speaking;
  }

  private refreshBestItalianVoice(): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return this.cachedVoice;

    const italianVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('it'));
    if (italianVoices.length === 0) return null;

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      const name = v.name.toLowerCase();
      let score = 0;
      if (v.lang.toLowerCase() === 'it-it') score += 20;
      if (name.includes('google')) score += 50;
      if (name.includes('natural') || name.includes('online')) score += 45;
      if (name.includes('elsa') || name.includes('isabella') || name.includes('diego')) score += 30;
      if (name.includes('alice') || name.includes('federica') || name.includes('luca')) score += 25;
      if (!v.localService) score += 10;
      return score;
    };

    const sorted = [...italianVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
    this.cachedVoice = sorted[0] ?? null;
    return this.cachedVoice;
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

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = 'it-IT';
    utterance.rate = options.rate ?? 1.02;
    utterance.pitch = options.pitch ?? 1.0;

    const voice = this.cachedVoice ?? this.refreshBestItalianVoice();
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
      // 'canceled' and 'interrupted' are expected on manual stop
      if (ev.error === 'canceled' || ev.error === 'interrupted') {
        options.onEnd?.();
      } else {
        options.onError?.(`Errore TTS: ${ev.error}`);
      }
    };

    window.speechSynthesis.speak(utterance);
    return true;
  }

  stop(): void {
    if (!this.isSupported()) return;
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
