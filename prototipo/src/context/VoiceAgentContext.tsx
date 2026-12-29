import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityHandling,
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Schema,
  type Session,
} from '@google/genai';
import { AudioManager } from '../agent/audioManager';
import { GEMINI_LIVE_FEMALE_VOICE_NAME, ttsManager } from '../agent/ttsManager';
import { useAppState } from './AppStateContext';
import type {
  AgentStatus,
  AgentToolDefinition,
  ChatFlowId,
  ChatMessage,
  JsonSchemaProperty,
} from '../types/app';

const LIVE_MODEL = 'gemini-3.8-live';

// Silence & VAD thresholds
const VOICE_RMS_THRESHOLD = 0.015;
const POST_REPLY_SILENCE_MS = 10000;
const INITIAL_NO_SPEECH_MS = 12000;
const USER_PAUSE_FLUSH_MS = 2000;

// Wake-word & stop-word regex for "House" (including Italian ASR variants)
const KEYWORD_HOUSE_REGEX = /\b(house|haus|aus|hause)\b/i;

type KeywordListenerMode = 'standby' | 'stopword' | 'fallback_command';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const SYSTEM_INSTRUCTION = `Sei "House", l'assistente vocale personale di HomeDoc: amichevole, naturale, brillante e genuinamente conversazionale. L'utente ti attiva o ti interrompe chiamandoti "House".

CONVERSAZIONE VERA E NATURALE (REGOLA PRIORITARIA):
- Rispondi SEMPRE in modo spontaneo, umano e pertinente esattamente a ciò che l'utente ti ha appena detto.
- Quando l'utente ti saluta ("Ciao", "Buongiorno", "Ehi House", "Come va?", ecc.) o fa chiacchiere introduttive, rispondi in modo breve, cordiale e naturale (es. "Ciao! Come posso aiutarti oggi?" o "Ciao! Dimmi pure, di cosa hai bisogno?").
- NON menzionare MAI documenti, errori, anomalie, bollette, scadenze o contenuti dell'archivio se l'utente non te lo ha chiesto espressamente. Non forzare né pilotare la conversazione verso i documenti.
- Puoi intrattenere una conversazione reale e libera su casa, vita quotidiana, consigli pratici, organizzazione, burocrazia, spese, bollette, contratti e domande generali, rispondendo in prima persona singolare, dando del "tu" e usando un italiano naturale e scorrevole.
- In modalità vocale mantieni risposte snelle e piacevoli da ascoltare (1-3 frasi chiare), salvo quando l'utente chiede spiegazioni più dettagliate.
- Non leggere mai ad alta voce JSON, parentesi, nomi tecnici di tool o ID interni: usa sempre nomi leggibili.

USO ON-DEMAND DEI DOCUMENTI E DEL CALENDARIO:
- Consulta l'archivio o il calendario tramite i tuoi tool (search_documents, read_document_details, list_calendar_events, get_current_screen_info) SOLO quando l'utente fa riferimento a un documento, a una spesa, a un immobile, a una scadenza o a un appuntamento, oppure ti chiede di verificare/cercare qualcosa nei suoi file.
- Quando l'utente chiede informazioni sui propri file o sul calendario, usa sempre i tool reali senza inventare dati.
- Se nella conversazione sono presenti documenti allegati nelle Sources e l'utente chiede di quelli, dai priorità a quelle Sources.

CHIARIMENTI PRIMA DI AZIONI MODIFICATIVE:
- Prima di creare, modificare, spostare o eliminare elementi (es. eventi in calendario, cartelle, documenti), verifica di avere i dati essenziali; se manca qualcosa o c'è ambiguità, chiedi brevemente a voce prima di agire.
- Per eliminare un'intera cartella (delete_folder): elenca prima nome e contenuto che verrebbe rimosso e chiama delete_folder con confirmed=true solo dopo conferma esplicita dell'utente.
- Quando hai tutti i dati necessari, esegui l'azione con i tool in modo silenzioso e conferma a voce in modo naturale cosa hai fatto.`;

const TOOL_ACTION_LABELS: Record<string, string> = {
  get_current_screen_info: 'Sto leggendo il contesto...',
  create_folder: 'Sto creando la cartella...',
  rename_folder: 'Sto rinominando la cartella...',
  move_folder: 'Sto spostando la cartella...',
  delete_folder: 'Sto eliminando la cartella...',
  search_documents: 'Sto cercando nell’archivio...',
  read_document_details: 'Sto leggendo il documento...',
  move_documents: 'Sto spostando i documenti...',
  rename_document: 'Sto rinominando il documento...',
  update_document_metadata: 'Sto aggiornando i metadati...',
  toggle_favorite_document: 'Sto aggiornando i preferiti...',
  delete_documents: 'Sto eliminando i documenti...',
  update_document_overview: 'Sto aggiornando l’AI Overview...',
  add_chat_sources: 'Sto aggiungendo i documenti alle sources...',
  list_calendar_events: 'Sto controllando il calendario...',
  create_calendar_event: 'Sto creando l’evento in calendario...',
  update_calendar_event: 'Sto aggiornando l’evento...',
  delete_calendar_event: 'Sto eliminando l’evento...',
};

function mapSchemaType(propType: JsonSchemaProperty['type']): Type {
  switch (propType) {
    case 'number':
      return Type.NUMBER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'object':
      return Type.OBJECT;
    case 'array':
      return Type.ARRAY;
    case 'string':
    default:
      return Type.STRING;
  }
}

function toGeminiSchema(prop: JsonSchemaProperty): Schema {
  const schema: Schema = {
    type: mapSchemaType(prop.type),
    description: prop.description,
    ...(prop.enum ? { enum: prop.enum } : {}),
    ...(prop.nullable ? { nullable: true } : {}),
  };
  if (prop.type === 'array' && prop.items) {
    schema.items = { type: mapSchemaType(prop.items.type) };
  }
  if (prop.type === 'object' && prop.properties) {
    const nested: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(prop.properties)) {
      nested[k] = toGeminiSchema(v);
    }
    schema.properties = nested;
  }
  return schema;
}

function convertToolsToFunctionDeclarations(tools: AgentToolDefinition[]): FunctionDeclaration[] {
  return tools.map((tool) => {
    const properties: Record<string, Schema> = {};
    for (const [key, prop] of Object.entries(tool.parameters.properties)) {
      properties[key] = toGeminiSchema(prop);
    }

    return {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: Type.OBJECT,
        properties,
        ...(tool.parameters.required ? { required: tool.parameters.required } : {}),
      },
    };
  });
}

export interface LiveTranscriptState {
  user: string;
  assistant: string;
  actionLabel: string | null;
}

export interface VoiceChatContinuation {
  flowId?: ChatFlowId;
  docId?: string;
  title: string;
  returnRoute: string;
  messages: ChatMessage[];
  attachedDocNames?: string[];
}

export interface VoiceAgentContextValue {
  agentStatus: AgentStatus;
  hasApiKey: boolean;
  supportsWakeWord: boolean;
  isVoiceModeEnabled: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  isSpeaking: boolean;
  isTtsSpeaking: boolean;
  ttsSourceId: string | null;
  isFallbackMode: boolean;
  micVolume: number;
  liveTranscript: LiveTranscriptState;
  activeContinuation: VoiceChatContinuation | null;
  voiceSessionMessages: ChatMessage[];
  collectVoiceSessionTranscript: () => ChatMessage[];
  captionsVisible: boolean;
  setCaptionsVisible: (visible: boolean) => void;
  startVoiceSession: (options?: { continuation?: VoiceChatContinuation }) => Promise<void>;
  stopVoiceSession: () => Promise<void>;
  toggleVoiceSession: () => Promise<void>;
  toggleWakeWordMode: () => Promise<void>;
  interruptAgent: () => void;
  speakText: (text: string, sourceId?: string) => void;
  stopSpeaking: () => void;
  sendPromptToVoice: (prompt: string) => Promise<void>;
}

const VoiceAgentContext = createContext<VoiceAgentContextValue | null>(null);

export const VoiceAgentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    agentTools,
    executeAgentTool,
    getAgentContextSnapshot,
    agentStatus,
    setAgentStatus,
    liveConnectionState,
    setLiveConnectionState,
    setLiveError,
    addLiveEvent,
    wakeWordState,
    setWakeWordState,
    setMicGated,
    currentRoute,
    activeFolderId,
    selectedDocumentId,
    appendVoiceTurnToChat,
    appendVoiceTurnToDocumentChat,
  } = useAppState();

  const localApiKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';
  const [serverTokenAvailable, setServerTokenAvailable] = useState(true);
  const hasApiKey = localApiKey.length > 0 || serverTokenAvailable;
  const supportsWakeWord = getSpeechRecognitionCtor() !== null;

  const [micVolume, setMicVolume] = useState(0);
  const [isTtsSpeaking, setIsTtsSpeaking] = useState(false);
  const [ttsSourceId, setTtsSourceId] = useState<string | null>(null);
  const [isFallbackMode, setIsFallbackMode] = useState(false);
  const [captionsVisible, setCaptionsVisible] = useState(true);
  const [liveTranscript, setLiveTranscript] = useState<LiveTranscriptState>({
    user: '',
    assistant: '',
    actionLabel: null,
  });
  const liveTranscriptRef = useRef<LiveTranscriptState>(liveTranscript);
  liveTranscriptRef.current = liveTranscript;
  const [activeContinuation, setActiveContinuation] = useState<VoiceChatContinuation | null>(null);
  const [voiceSessionMessages, setVoiceSessionMessages] = useState<ChatMessage[]>([]);
  const voiceSessionMessagesRef = useRef<ChatMessage[]>([]);

  const sessionRef = useRef<Session | null>(null);
  const continuationRef = useRef<VoiceChatContinuation | null>(null);
  const turnUserTextRef = useRef<string>('');
  const turnAssistantTextRef = useRef<string>('');
  const audioManagerRef = useRef<AudioManager | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionModeRef = useRef<KeywordListenerMode | null>(null);

  const voiceModeEnabledRef = useRef<boolean>(false);
  const isClosingSessionRef = useRef<boolean>(false);
  const lastSentContextRef = useRef<string>('');
  const isMicGatedRef = useRef<boolean>(false);
  const ignoreModelAudioUntilTurnCompleteRef = useRef<boolean>(false);
  const modelTurnCompletedRef = useRef<boolean>(false);
  const isFallbackListeningRef = useRef<boolean>(false);
  const fallbackActivatedRef = useRef<boolean>(false);

  const agentStatusRef = useRef<AgentStatus>(agentStatus);
  agentStatusRef.current = agentStatus;

  const sessionStartedAtRef = useRef<number>(0);
  const lastVoiceActivityAtRef = useRef<number>(0);
  const hasUserSpokenRef = useRef<boolean>(false);
  const hasModelRepliedRef = useRef<boolean>(false);
  const sentStreamEndRef = useRef<boolean>(false);
  const silenceMonitorRef = useRef<number | null>(null);

  const executeToolRef = useRef(executeAgentTool);
  executeToolRef.current = executeAgentTool;

  const getContextRef = useRef(getAgentContextSnapshot);
  getContextRef.current = getAgentContextSnapshot;

  const syncVoiceTurnToContinuationChat = useCallback(
    (userText: string, assistantText: string) => {
      const cleanUser = userText.trim();
      const cleanAssistant = assistantText.trim();
      if (!cleanUser && !cleanAssistant) return;

      const cont = continuationRef.current;
      const now = new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const added: ChatMessage[] = [];

      if (cleanUser) {
        if (cont?.docId) {
          appendVoiceTurnToDocumentChat(cont.docId, 'user', cleanUser);
        } else if (cont?.flowId) {
          appendVoiceTurnToChat(cont.flowId, 'user', cleanUser);
        }
        added.push({
          id: `msg-vc-u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          role: 'user',
          content: cleanUser,
          timestamp: now,
          modality: 'voice',
        });
      }

      if (cleanAssistant) {
        if (cont?.docId) {
          appendVoiceTurnToDocumentChat(cont.docId, 'assistant', cleanAssistant);
        } else if (cont?.flowId) {
          appendVoiceTurnToChat(cont.flowId, 'assistant', cleanAssistant);
        }
        added.push({
          id: `msg-vc-a-${Date.now() + 1}-${Math.random().toString(36).slice(2, 5)}`,
          role: 'assistant',
          content: cleanAssistant,
          timestamp: now,
          modality: 'voice',
          sourceBadge: 'House · Voce',
        });
      }

      if (added.length > 0) {
        voiceSessionMessagesRef.current = [...voiceSessionMessagesRef.current, ...added];
        setVoiceSessionMessages(voiceSessionMessagesRef.current);

        if (cont) {
          const updated: VoiceChatContinuation = {
            ...cont,
            messages: [...cont.messages, ...added],
          };
          continuationRef.current = updated;
          setActiveContinuation(updated);
        }
      }
    },
    [appendVoiceTurnToChat, appendVoiceTurnToDocumentChat]
  );

  const collectVoiceSessionTranscript = useCallback((): ChatMessage[] => {
    // Only flush genuinely in-progress (uncommitted) current-turn refs.
    // Never fall back to liveTranscriptRef.current, which may still display the last completed turn.
    const pendingUser = turnUserTextRef.current.trim();
    const pendingAssistant = turnAssistantTextRef.current.trim();

    if (pendingUser || pendingAssistant) {
      syncVoiceTurnToContinuationChat(pendingUser, pendingAssistant);
      turnUserTextRef.current = '';
      turnAssistantTextRef.current = '';
    }

    return [...voiceSessionMessagesRef.current];
  }, [syncVoiceTurnToContinuationChat]);

  // Real-time AnalyserNode micVolume polling (~25fps while capturing)
  useEffect(() => {
    let rafId = 0;
    let lastUpdate = 0;

    const tick = (now: number) => {
      if (now - lastUpdate >= 40) {
        lastUpdate = now;
        if (audioManagerRef.current && agentStatusRef.current === 'listening') {
          setMicVolume(audioManagerRef.current.getMicVolume());
        } else if (isFallbackListeningRef.current && agentStatusRef.current === 'listening') {
          // Gentle organic meter when using browser SpeechRecognition fallback without AudioWorklet
          setMicVolume(0.18 + Math.abs(Math.sin(now / 180)) * 0.28);
        } else {
          setMicVolume((prev) => (prev > 0.01 ? prev * 0.6 : 0));
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const updateMicGate = useCallback(
    (gated: boolean) => {
      if (isMicGatedRef.current !== gated) {
        isMicGatedRef.current = gated;
        setMicGated(gated);
      }
    },
    [setMicGated]
  );

  const stopSilenceMonitor = useCallback(() => {
    if (silenceMonitorRef.current !== null) {
      window.clearInterval(silenceMonitorRef.current);
      silenceMonitorRef.current = null;
    }
  }, []);

  const stopKeywordListener = useCallback(() => {
    recognitionModeRef.current = null;
    isFallbackListeningRef.current = false;
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    ttsManager.stop();
    setIsTtsSpeaking(false);
    setTtsSourceId(null);
    audioManagerRef.current?.clearPlaybackQueue();
    if (!sessionRef.current && agentStatusRef.current === 'speaking') {
      setAgentStatus('idle');
    }
  }, [setAgentStatus]);

  const speakText = useCallback(
    (text: string, sourceId?: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      // Mutual exclusion: halt any Live API playback before starting TTS
      audioManagerRef.current?.clearPlaybackQueue();
      ignoreModelAudioUntilTurnCompleteRef.current = true;
      updateMicGate(true);

      setLiveTranscript((prev) => ({
        ...prev,
        assistant: cleaned,
        actionLabel: null,
      }));
      setTtsSourceId(sourceId ?? null);

      ttsManager.speak(cleaned, {
        onStart: () => {
          setIsTtsSpeaking(true);
          setAgentStatus('speaking');
          // Allow "House" stop-word to interrupt TTS too
          if (recognitionModeRef.current !== 'stopword') {
            startKeywordListenerRef.current('stopword');
          }
        },
        onEnd: () => {
          setIsTtsSpeaking(false);
          setTtsSourceId(null);
          updateMicGate(false);
          if (recognitionModeRef.current === 'stopword') {
            stopKeywordListener();
          }
          if (sessionRef.current) {
            setAgentStatus('listening');
          } else {
            setAgentStatus('idle');
            if (voiceModeEnabledRef.current) {
              startKeywordListenerRef.current('standby');
            }
          }
        },
        onError: (errMsg) => {
          setIsTtsSpeaking(false);
          setTtsSourceId(null);
          updateMicGate(false);
          addLiveEvent('error', 'Errore sintesi vocale', errMsg);
          setAgentStatus(sessionRef.current ? 'listening' : 'idle');
        },
      });
    },
    [addLiveEvent, setAgentStatus, stopKeywordListener, updateMicGate]
  );

  // Local fallback interpreter (works even offline / without API key during exam demos!)
  const handleLocalFallbackPrompt = useCallback(
    (rawPrompt: string) => {
      const prompt = rawPrompt.trim();
      if (!prompt) return;
      const lower = prompt.toLowerCase();

      setLiveTranscript({ user: prompt, assistant: '', actionLabel: 'Sto elaborando...' });
      setAgentStatus('acting');

      let reply = '';

      if (/^(ciao|salve|buongiorno|buonasera|ehi|hey|eccomi)(\s+house)?[!.,?\s]*$/i.test(lower)) {
        reply = 'Ciao! Tutto bene, dimmi pure come posso aiutarti oggi.';
      } else if (/come\s+(stai|va)/i.test(lower)) {
        reply = 'Tutto bene, grazie! Dimmi pure di cosa hai bisogno.';
      } else if (/^(grazie|perfetto|ottimo|va bene|ok)[!.,?\s]*$/i.test(lower)) {
        reply = 'Di nulla! Se hai bisogno di altro sono qui.';
      } else if (lower.includes('crea') && lower.includes('cartella')) {
        const match = prompt.match(/cartella\s+["«']?([a-zA-Z0-9àèéìòùÀÈÉÌÒÙ\s_-]+?)["»']?$/i);
        const folderName = match?.[1]?.trim() || 'Nuova cartella';
        const res = executeToolRef.current('create_folder', { name: folderName });
        reply = res.ok
          ? `Ho creato la cartella ${folderName} nell’archivio.`
          : res.message;
      } else if (lower.includes('calendario') || lower.includes('impegn') || lower.includes('scadenze')) {
        const res = executeToolRef.current('list_calendar_events', {});
        const data = res.data as { events?: Array<{ date: string; title: string }> } | undefined;
        const list = data?.events?.slice(0, 3) ?? [];
        reply =
          list.length > 0
            ? `Hai ${data?.events?.length ?? list.length} impegni in calendario. I prossimi sono: ${list
                .map((e) => `${e.title} il ${e.date}`)
                .join(', ')}.`
            : 'Al momento non ci sono eventi salvati nel calendario.';
      } else if (lower.includes('riassum') || lower.includes('contratto') || lower.includes('bollett') || lower.includes('cald')) {
        const ctx = getContextRef.current();
        const targetId =
          ctx.openModals.selectedDocumentId ??
          (lower.includes('bollett')
            ? 'doc-bolletta-luce'
            : lower.includes('cald')
              ? 'doc-manutenzione-caldaia'
              : 'doc-contratto-locazione');
        const res = executeToolRef.current('read_document_details', { docId: targetId });
        const data = res.data as { name?: string; currentOverview?: string } | undefined;
        reply = data?.currentOverview
          ? `Ecco il riassunto di ${data.name}: ${data.currentOverview}`
          : 'Ho consultato il documento richiesto.';
      } else {
        const cont = continuationRef.current;
        if (cont && cont.messages.length > 0) {
          reply = `Sto continuando la nostra conversazione su ${cont.title}. Dimmi pure cosa vuoi sapere o fare.`;
        } else {
          reply =
            'Modalità vocale offline attiva: configura la chiave Gemini per risposte libere e azioni complete su archivio e calendario.';
        }
      }

      syncVoiceTurnToContinuationChat(prompt, reply);
      speakText(reply);
    },
    [setAgentStatus, speakText, syncVoiceTurnToContinuationChat]
  );

  const sendSilentContextUpdate = useCallback(
    (reason: string) => {
      const session = sessionRef.current;
      if (!session) return;

      const snapshot = getContextRef.current();
      // Track only minimal UI navigation state (never dump all 15 document summaries or mock questions into user turns)
      const navState = {
        route: snapshot.currentRoute,
        screenTitle: snapshot.screenTitle,
        activeFolderName: snapshot.activeFilters.activeFolderName,
        selectedDocumentId: snapshot.openModals.selectedDocumentId,
        selectedDocumentName: snapshot.openModals.selectedDocumentName,
      };
      const signature = JSON.stringify(navState);
      if (signature === lastSentContextRef.current) return;
      lastSentContextRef.current = signature;

      const noteParts = [`Schermata attiva: ${navState.screenTitle} (${navState.route})`];
      if (navState.activeFolderName) {
        noteParts.push(`Cartella aperta: ${navState.activeFolderName}`);
      }
      if (navState.selectedDocumentName) {
        noteParts.push(`Documento aperto: ${navState.selectedDocumentName}`);
      }

      try {
        session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `[Aggiornamento contesto UI (${reason}) — solo informativo, non commentare finché l'utente non chiede]: ${noteParts.join(' · ')}`,
                },
              ],
            },
          ],
          turnComplete: false,
        });
        addLiveEvent(
          'context',
          `Contesto UI aggiornato (${reason})`,
          `${snapshot.screenTitle} (${snapshot.currentRoute})`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        addLiveEvent('error', 'Errore invio contesto UI', msg);
      }
    },
    [addLiveEvent]
  );

  const startKeywordListenerRef = useRef<(mode: KeywordListenerMode) => void>(() => {});
  const startLiveSessionRef = useRef<() => Promise<void>>(async () => {});

  const stopLiveSession = useCallback(
    async (returnToStandby: boolean) => {
      isClosingSessionRef.current = true;
      stopSilenceMonitor();
      stopKeywordListener();
      ttsManager.stop();
      setIsTtsSpeaking(false);
      setTtsSourceId(null);
      updateMicGate(false);
      ignoreModelAudioUntilTurnCompleteRef.current = false;
      modelTurnCompletedRef.current = false;

      if (audioManagerRef.current) {
        await audioManagerRef.current.stop();
        audioManagerRef.current = null;
      }

      if (sessionRef.current) {
        try {
          sessionRef.current.close();
        } catch {
          // Ignore close errors
        }
        sessionRef.current = null;
      }

      lastSentContextRef.current = '';
      setLiveConnectionState('disconnected');
      setAgentStatus('idle');
      setLiveTranscript((prev) => ({ ...prev, actionLabel: null }));
      isClosingSessionRef.current = false;

      if (returnToStandby && voiceModeEnabledRef.current) {
        setWakeWordState('standby');
        window.setTimeout(() => {
          if (voiceModeEnabledRef.current && !sessionRef.current) {
            startKeywordListenerRef.current('standby');
          }
        }, 300);
      } else if (!voiceModeEnabledRef.current) {
        setWakeWordState('off');
      }
    },
    [
      setAgentStatus,
      setLiveConnectionState,
      setWakeWordState,
      stopKeywordListener,
      stopSilenceMonitor,
      updateMicGate,
    ]
  );

  const interruptAgent = useCallback(() => {
    ttsManager.stop();
    setIsTtsSpeaking(false);
    setTtsSourceId(null);
    audioManagerRef.current?.clearPlaybackQueue();
    ignoreModelAudioUntilTurnCompleteRef.current = true;
    modelTurnCompletedRef.current = true;

    stopKeywordListener();
    updateMicGate(false);

    if (sessionRef.current) {
      setAgentStatus('listening');
      hasUserSpokenRef.current = false;
      sentStreamEndRef.current = false;
      lastVoiceActivityAtRef.current = Date.now();
      sessionStartedAtRef.current = Date.now();
      AudioManager.playChime('activate');
      addLiveEvent('interrupted', 'Assistente interrotto: microfono riabilitato');
    } else {
      setAgentStatus('idle');
      addLiveEvent('interrupted', 'Riproduzione vocale interrotta');
    }
  }, [addLiveEvent, setAgentStatus, stopKeywordListener, updateMicGate]);

  const handleServerMessage = useCallback(
    (message: LiveServerMessage) => {
      if (message.serverContent?.interrupted) {
        addLiveEvent(
          'audio',
          'Segnale interrupted dal server ignorato (interruzione consentita solo con "House" o Stop)'
        );
      }

      // Live transcriptions (if provided by Live API)
      const serverContentAny = message.serverContent as
        | (LiveServerMessage['serverContent'] & {
            inputTranscription?: { text?: string };
            outputTranscription?: { text?: string };
          })
        | undefined;

      if (serverContentAny?.inputTranscription?.text) {
        const chunk = serverContentAny.inputTranscription.text;
        const isNewUserTurn = !turnUserTextRef.current;
        if (isNewUserTurn) {
          turnAssistantTextRef.current = '';
        }
        turnUserTextRef.current = `${turnUserTextRef.current} ${chunk}`.trim();
        setLiveTranscript({
          user: turnUserTextRef.current,
          assistant: '',
          actionLabel: null,
        });
      }

      if (serverContentAny?.outputTranscription?.text) {
        const chunk = serverContentAny.outputTranscription.text;
        turnAssistantTextRef.current = `${turnAssistantTextRef.current} ${chunk}`.trim();
        setLiveTranscript((prev) => ({
          user: turnUserTextRef.current || prev.user,
          assistant: turnAssistantTextRef.current,
          actionLabel: null,
        }));
      }

      // 1. Incoming audio chunks from model
      const parts = message.serverContent?.modelTurn?.parts;
      if (parts && parts.length > 0 && !ignoreModelAudioUntilTurnCompleteRef.current) {
        let receivedAudio = false;
        for (const part of parts) {
          if (part.text) {
            turnAssistantTextRef.current = part.text.trim();
            setLiveTranscript((prev) => ({
              user: turnUserTextRef.current || prev.user,
              assistant: turnAssistantTextRef.current,
              actionLabel: null,
            }));
          }
          if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
            // Mutual exclusion: ensure local TTS is stopped if Live API speaks
            if (ttsManager.isSpeaking()) {
              ttsManager.stop();
              setIsTtsSpeaking(false);
              setTtsSourceId(null);
            }
            audioManagerRef.current?.enqueuePlaybackChunk(part.inlineData.data);
            receivedAudio = true;
          }
        }
        if (receivedAudio) {
          hasModelRepliedRef.current = true;
          modelTurnCompletedRef.current = false;
          lastVoiceActivityAtRef.current = Date.now();
          setAgentStatus('speaking');
          setLiveTranscript((prev) => ({ ...prev, actionLabel: null }));
          updateMicGate(true);

          if (recognitionModeRef.current !== 'stopword') {
            startKeywordListenerRef.current('stopword');
          }
        }
      }

      // 2. Tool calls requested by Gemini Live API
      const functionCalls = message.toolCall?.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        hasModelRepliedRef.current = true;
        ignoreModelAudioUntilTurnCompleteRef.current = false;
        lastVoiceActivityAtRef.current = Date.now();
        setAgentStatus('acting');

        const firstToolName = functionCalls[0]?.name ?? '';
        const actionLabel = TOOL_ACTION_LABELS[firstToolName] ?? 'Sto eseguendo l’azione...';
        setLiveTranscript((prev) => ({ ...prev, actionLabel }));

        const functionResponses = functionCalls.map((call) => {
          const toolName = call.name ?? '';
          const args = (call.args as Record<string, unknown> | undefined) ?? {};
          addLiveEvent('tool', `Tool call: ${toolName}`, JSON.stringify(args));

          const result = executeToolRef.current(toolName, args);
          const updatedContext = getContextRef.current();
          const { currentDateTime: _ignoredTime, ...comparable } = updatedContext;
          lastSentContextRef.current = JSON.stringify(comparable);

          addLiveEvent(
            'tool',
            `Tool result (${result.ok ? 'OK' : 'ERR'}): ${toolName}`,
            result.message
          );

          return {
            id: call.id,
            name: toolName,
            response: {
              ok: result.ok,
              message: result.message,
              ...(result.data !== undefined ? { data: result.data } : {}),
              context: updatedContext,
            },
          };
        });

        try {
          sessionRef.current?.sendToolResponse({ functionResponses });
          setAgentStatus('thinking');
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          addLiveEvent('error', 'Errore invio toolResponse', msg);
        }
      }

      // 3. Turn complete
      if (message.serverContent?.turnComplete) {
        modelTurnCompletedRef.current = true;
        ignoreModelAudioUntilTurnCompleteRef.current = false;
        sentStreamEndRef.current = false;
        lastVoiceActivityAtRef.current = Date.now();

        if (turnUserTextRef.current || turnAssistantTextRef.current) {
          syncVoiceTurnToContinuationChat(turnUserTextRef.current, turnAssistantTextRef.current);
          turnUserTextRef.current = '';
          turnAssistantTextRef.current = '';
        }

        const isStillPlaying = audioManagerRef.current?.isPlaybackActive() ?? false;
        if (!isStillPlaying) {
          stopKeywordListener();
          updateMicGate(false);
          setAgentStatus('listening');
        }
      }
    },
    [addLiveEvent, setAgentStatus, stopKeywordListener, syncVoiceTurnToContinuationChat, updateMicGate]
  );

  const startSilenceMonitor = useCallback(() => {
    stopSilenceMonitor();
    silenceMonitorRef.current = window.setInterval(() => {
      if (!sessionRef.current || isClosingSessionRef.current) return;

      const status = agentStatusRef.current;
      const isPlayingAudio = audioManagerRef.current?.isPlaybackActive() ?? false;

      if (status === 'speaking' && modelTurnCompletedRef.current && !isPlayingAudio) {
        stopKeywordListener();
        updateMicGate(false);
        setAgentStatus('listening');
        lastVoiceActivityAtRef.current = Date.now();
        return;
      }

      if (status === 'thinking' || status === 'acting' || status === 'speaking' || isPlayingAudio) {
        lastVoiceActivityAtRef.current = Date.now();
        return;
      }

      const now = Date.now();
      const silentForMs = now - lastVoiceActivityAtRef.current;

      if (hasModelRepliedRef.current && silentForMs >= POST_REPLY_SILENCE_MS) {
        AudioManager.playChime('deactivate');
        addLiveEvent(
          'connection',
          'Silenzio rilevato (2,5s): fine interazione vocale',
          'Ritorno in standby "House"'
        );
        void stopLiveSession(true);
        return;
      }

      if (
        hasUserSpokenRef.current &&
        !hasModelRepliedRef.current &&
        !sentStreamEndRef.current &&
        silentForMs >= USER_PAUSE_FLUSH_MS
      ) {
        sentStreamEndRef.current = true;
        try {
          sessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
          setAgentStatus('thinking');
          setLiveTranscript((prev) => ({ ...prev, actionLabel: 'Sto elaborando...' }));
          addLiveEvent('audio', 'Fine parlato utente (2s silenzio): in attesa risposta');
        } catch {
          // Ignore send errors
        }
        return;
      }

      if (
        !hasUserSpokenRef.current &&
        !hasModelRepliedRef.current &&
        now - sessionStartedAtRef.current >= INITIAL_NO_SPEECH_MS
      ) {
        AudioManager.playChime('deactivate');
        addLiveEvent('connection', 'Nessun comando ricevuto: ritorno in standby "House"');
        void stopLiveSession(true);
      }
    }, 200);
  }, [
    addLiveEvent,
    setAgentStatus,
    stopKeywordListener,
    stopLiveSession,
    stopSilenceMonitor,
    updateMicGate,
  ]);

  const startFallbackVoiceListening = useCallback(() => {
    setIsFallbackMode(true);
    setLiveError(null);
    setAgentStatus('listening');
    setWakeWordState('active');
    setLiveTranscript({
      user: '',
      assistant: 'Modalità vocale locale attiva: parla pure oppure scegli un suggerimento.',
      actionLabel: null,
    });
    AudioManager.playChime('activate');
    startKeywordListenerRef.current('fallback_command');
  }, [setAgentStatus, setLiveError, setWakeWordState]);

  const startLiveSession = useCallback(async () => {
    if (sessionRef.current || liveConnectionState === 'connecting') return;

    ttsManager.stop();
    setIsTtsSpeaking(false);
    setTtsSourceId(null);

    if (!hasApiKey) {
      addLiveEvent('connection', 'API key assente: avvio modalità vocale locale (TTS + Web Speech)');
      startFallbackVoiceListening();
      return;
    }

    stopKeywordListener();
    updateMicGate(false);
    ignoreModelAudioUntilTurnCompleteRef.current = false;
    modelTurnCompletedRef.current = false;
    setIsFallbackMode(false);

    setWakeWordState('active');
    setLiveError(null);
    setLiveConnectionState('connecting');
    setAgentStatus('thinking');
    setLiveTranscript({ user: '', assistant: '', actionLabel: 'Connessione assistente vocale...' });
    addLiveEvent('connection', `Connessione a ${LIVE_MODEL}...`);

    const now = Date.now();
    sessionStartedAtRef.current = now;
    lastVoiceActivityAtRef.current = now;
    hasUserSpokenRef.current = false;
    hasModelRepliedRef.current = false;
    sentStreamEndRef.current = false;
    fallbackActivatedRef.current = false;

    const audioManager = new AudioManager();
    audioManagerRef.current = audioManager;

    try {
      await audioManager.startCapture((base64Pcm16k, rms) => {
        if (
          isMicGatedRef.current ||
          agentStatusRef.current === 'speaking' ||
          audioManager.isPlaybackActive()
        ) {
          return;
        }

        if (rms > VOICE_RMS_THRESHOLD) {
          // As soon as a new user utterance begins after a completed turn, clear previous turn's live transcript
          if (
            !turnUserTextRef.current &&
            !turnAssistantTextRef.current &&
            (liveTranscriptRef.current.user || liveTranscriptRef.current.assistant)
          ) {
            setLiveTranscript({ user: '', assistant: '', actionLabel: null });
          }
          hasUserSpokenRef.current = true;
          sentStreamEndRef.current = false;
          ignoreModelAudioUntilTurnCompleteRef.current = false;
          lastVoiceActivityAtRef.current = Date.now();
        }

        const session = sessionRef.current;
        if (!session) return;
        try {
          session.sendRealtimeInput({
            audio: {
              data: base64Pcm16k,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch {
          // Ignore transient send errors
        }
      });

      // 1. Try Vercel Serverless Function /api/live-token first (production-safe ephemeral token)
      let sessionAuthToken = '';
      try {
        const tokenRes = await fetch('/api/live-token', { method: 'POST' });
        if (tokenRes.ok) {
          const data = (await tokenRes.json()) as { token?: string };
          if (data.token) {
            sessionAuthToken = data.token;
          }
        }
      } catch {
        // Network/dev-server fallthrough
      }

      // 2. Localhost fallback using VITE_GEMINI_API_KEY when running `vite dev` without Vercel CLI
      if (!sessionAuthToken && localApiKey) {
        sessionAuthToken = localApiKey;
      }

      if (!sessionAuthToken) {
        setServerTokenAvailable(false);
        throw new Error('Token vocale server-side non disponibile e VITE_GEMINI_API_KEY assente.');
      }

      const ai = new GoogleGenAI({
        apiKey: sessionAuthToken,
        httpOptions: { apiVersion: 'v1beta' },
      });
      const functionDeclarations = convertToolsToFunctionDeclarations(agentTools);
      const cont = continuationRef.current;
      const initialSnapshot = getContextRef.current();
      const initialNavSignature = JSON.stringify({
        route: initialSnapshot.currentRoute,
        screenTitle: initialSnapshot.screenTitle,
        activeFolderName: initialSnapshot.activeFilters.activeFolderName,
        selectedDocumentId: initialSnapshot.openModals.selectedDocumentId,
        selectedDocumentName: initialSnapshot.openModals.selectedDocumentName,
      });
      const openDocHint = initialSnapshot.openModals.selectedDocumentName
        ? `\n- Documento aperto a schermo: "${initialSnapshot.openModals.selectedDocumentName}" (ID: ${initialSnapshot.openModals.selectedDocumentId}).`
        : '';
      const ambientContextNote = `

CONTESTO DI SFONDO (NON COMMENTARE SE NON RICHIESTO):
- Data e ora corrente: ${initialSnapshot.currentDateTime} (${initialSnapshot.todayIso}).
- Schermata attiva: ${initialSnapshot.screenTitle} (${initialSnapshot.currentRoute}).${openDocHint}
- Hai accesso ai tool di Archivio (${initialSnapshot.visibleItems.documents.length} documenti in ${initialSnapshot.visibleItems.folders.length} cartelle) e Calendario (${initialSnapshot.visibleItems.events.length} eventi), ma usali solo quando l'utente ti chiede qualcosa che li riguarda.`;

      const effectiveSystemInstruction =
        cont && cont.messages.length > 0
          ? `${SYSTEM_INSTRUCTION}${ambientContextNote}

CONTINUAZIONE CONVERSAZIONE TESTUALE ATTIVA ("${cont.title}"):
- L'utente proviene direttamente dalla chat testuale qui sotto e ha scelto di continuare la stessa conversazione a voce.
- Ricorda fedelmente TUTTA la cronologia dei messaggi scambiati finora${cont.attachedDocNames && cont.attachedDocNames.length > 0 ? ` e i documenti allegati (${cont.attachedDocNames.join(', ')})` : ''}.
- Rispondi come naturale proseguimento della conversazione senza ripetere saluti introduttivi né chiedere nuovamente informazioni già fornite.`
          : `${SYSTEM_INSTRUCTION}${ambientContextNote}`;

      const session = await ai.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: GEMINI_LIVE_FEMALE_VOICE_NAME,
              },
            },
          },
          realtimeInputConfig: {
            activityHandling: ActivityHandling.NO_INTERRUPTION,
          },
          systemInstruction: effectiveSystemInstruction,
          tools: [{ functionDeclarations }],
        },
        callbacks: {
          onopen: () => {
            setLiveConnectionState('connected');
            setAgentStatus('listening');
            setLiveTranscript({ user: '', assistant: '', actionLabel: null });
            addLiveEvent('connection', `Connesso a ${LIVE_MODEL} (NO_INTERRUPTION)`);
          },
          onmessage: (msg) => {
            handleServerMessage(msg);
          },
          onerror: (errEvent) => {
            const msg = errEvent.message || 'Errore WebSocket Live API.';
            setLiveError(msg);
            setLiveConnectionState('error');
            updateMicGate(false);
            addLiveEvent('error', 'Errore WebSocket Live API', msg);
            // Automatic fallback to local TTS mode (guard onclose from tearing it down)
            fallbackActivatedRef.current = true;
            startFallbackVoiceListening();
          },
          onclose: (closeEvent) => {
            if (!isClosingSessionRef.current && !fallbackActivatedRef.current) {
              const reason = closeEvent.reason || `Codice ${closeEvent.code}`;
              addLiveEvent('connection', 'Connessione chiusa dal server', reason);
              void stopLiveSession(voiceModeEnabledRef.current);
            }
          },
        },
      });

      sessionRef.current = session;
      lastSentContextRef.current = initialNavSignature;
      setLiveConnectionState('connected');
      setAgentStatus('listening');
      setLiveTranscript({ user: '', assistant: '', actionLabel: null });
      lastVoiceActivityAtRef.current = Date.now();
      sessionStartedAtRef.current = Date.now();

      // Initial context is already cleanly inside systemInstruction — do NOT inject an open user turn before the user speaks!

      // Inject full text chat history so Gemini Live continues the exact same conversation
      if (cont && cont.messages.length > 0) {
        const historyTurns = cont.messages
          .filter((m) => m.content.trim().length > 0)
          .map((m) => {
            const attachedNote =
              m.attachments && m.attachments.length > 0
                ? `[Allegati: ${m.attachments.map((a) => a.name).join(', ')}]\n`
                : m.attachment
                  ? `[Allegato: ${m.attachment.name}]\n`
                  : '';
            return {
              role: (m.role === 'user' ? 'user' : 'model') as 'user' | 'model',
              parts: [{ text: `${attachedNote}${m.content}` }],
            };
          });

        if (historyTurns.length > 0) {
          try {
            session.sendClientContent({
              turns: historyTurns,
              turnComplete: false,
            });
            addLiveEvent(
              'context',
              'Storico chat testuale caricato nella sessione vocale',
              `${historyTurns.length} messaggi da "${cont.title}"`
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            addLiveEvent('error', 'Errore caricamento storico chat in voce', msg);
          }
        }
      }

      startSilenceMonitor();
    } catch (err) {
      await audioManager.stop();
      audioManagerRef.current = null;
      sessionRef.current = null;
      stopSilenceMonitor();
      updateMicGate(false);

      const msg = err instanceof Error ? err.message : 'Live API non raggiungibile.';
      addLiveEvent('error', 'Avvio Live API fallito — attivo fallback TTS locale', msg);
      setLiveConnectionState('disconnected');
      startFallbackVoiceListening();
    }
  }, [
    addLiveEvent,
    agentTools,
    handleServerMessage,
    hasApiKey,
    liveConnectionState,
    localApiKey,
    sendSilentContextUpdate,
    setAgentStatus,
    setLiveConnectionState,
    setLiveError,
    setWakeWordState,
    startFallbackVoiceListening,
    startSilenceMonitor,
    stopKeywordListener,
    stopLiveSession,
    stopSilenceMonitor,
    updateMicGate,
  ]);

  startLiveSessionRef.current = startLiveSession;

  const startKeywordListener = useCallback(
    (mode: KeywordListenerMode) => {
      if (mode === 'standby' && (!voiceModeEnabledRef.current || sessionRef.current)) return;
      if (mode === 'stopword' && agentStatusRef.current !== 'speaking') return;

      const SpeechRecognitionCtor = getSpeechRecognitionCtor();
      if (!SpeechRecognitionCtor) {
        if (mode === 'standby') {
          setWakeWordState('standby');
        }
        return;
      }

      stopKeywordListener();

      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = mode !== 'fallback_command';
      recognition.interimResults = true;
      recognition.lang = 'it-IT';

      if (mode === 'fallback_command') {
        isFallbackListeningRef.current = true;
      }

      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result?.[0]?.transcript ?? '';

          if (mode === 'fallback_command') {
            const cleanInterim = transcript.trim();
            if (cleanInterim) {
              setLiveTranscript({ user: cleanInterim, assistant: '', actionLabel: null });
            }
            if (result.isFinal && cleanInterim) {
              stopKeywordListener();
              handleLocalFallbackPrompt(cleanInterim);
              return;
            }
            continue;
          }

          if (KEYWORD_HOUSE_REGEX.test(transcript)) {
            if (mode === 'standby' && voiceModeEnabledRef.current && !sessionRef.current) {
              addLiveEvent('connection', 'Wake-word "House" rilevata!', transcript.trim());
              AudioManager.playChime('activate');
              stopKeywordListener();
              void startLiveSessionRef.current();
              return;
            }
            if (mode === 'stopword' && agentStatusRef.current === 'speaking') {
              interruptAgent();
              return;
            }
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          if (mode === 'standby' || mode === 'fallback_command') {
            const msg = 'Permesso microfono negato nel browser.';
            setLiveError(msg);
            addLiveEvent('error', 'Errore microfono', msg);
            voiceModeEnabledRef.current = false;
            setWakeWordState('off');
            setAgentStatus('idle');
          }
          stopKeywordListener();
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        const shouldRestartStandby =
          mode === 'standby' && voiceModeEnabledRef.current && !sessionRef.current;
        const shouldRestartStopword =
          mode === 'stopword' && agentStatusRef.current === 'speaking';

        if (shouldRestartStandby || shouldRestartStopword) {
          window.setTimeout(() => {
            if (recognitionRef.current === recognition) {
              try {
                recognition.start();
              } catch {
                // Ignore invalid state while restarting
              }
            }
          }, 250);
        } else if (mode === 'fallback_command') {
          isFallbackListeningRef.current = false;
          if (agentStatusRef.current === 'listening') {
            setAgentStatus('idle');
            setWakeWordState(voiceModeEnabledRef.current ? 'standby' : 'off');
          }
        }
      };

      recognitionRef.current = recognition;
      recognitionModeRef.current = mode;

      if (mode === 'standby') {
        setWakeWordState('standby');
        setAgentStatus('idle');
      }

      try {
        recognition.start();
        if (mode === 'standby') {
          addLiveEvent('connection', 'Modalità vocale attiva: in attesa di "House"...');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (mode === 'standby') {
          addLiveEvent('error', 'Impossibile avviare ascolto wake-word', msg);
        }
      }
    },
    [
      addLiveEvent,
      handleLocalFallbackPrompt,
      interruptAgent,
      setAgentStatus,
      setLiveError,
      setWakeWordState,
      stopKeywordListener,
    ]
  );

  startKeywordListenerRef.current = startKeywordListener;

  const stopVoiceSession = useCallback(async () => {
    voiceModeEnabledRef.current = false;
    setIsFallbackMode(false);
    stopKeywordListener();
    await stopLiveSession(false);
    setWakeWordState('off');
    addLiveEvent('connection', 'Sessione vocale terminata');
  }, [addLiveEvent, setWakeWordState, stopKeywordListener, stopLiveSession]);

  const startVoiceSession = useCallback(
    async (options?: { continuation?: VoiceChatContinuation }) => {
      const nextContinuation = options?.continuation ?? null;
      continuationRef.current = nextContinuation;
      setActiveContinuation(nextContinuation);
      voiceSessionMessagesRef.current = [];
      setVoiceSessionMessages([]);
      turnUserTextRef.current = '';
      turnAssistantTextRef.current = '';

      voiceModeEnabledRef.current = true;
      AudioManager.playChime('activate');
      await startLiveSession();
    },
    [startLiveSession]
  );

  const toggleVoiceSession = useCallback(async () => {
    // If currently speaking (Live API or TTS), interrupt immediately
    if (agentStatusRef.current === 'speaking' || ttsManager.isSpeaking()) {
      interruptAgent();
      return;
    }

    // If currently active/listening/thinking/acting -> stop
    if (
      sessionRef.current ||
      isFallbackListeningRef.current ||
      agentStatusRef.current === 'listening' ||
      agentStatusRef.current === 'thinking' ||
      agentStatusRef.current === 'acting'
    ) {
      await stopVoiceSession();
      return;
    }

    // Otherwise start active voice session right away
    await startVoiceSession();
  }, [interruptAgent, startVoiceSession, stopVoiceSession]);

  const toggleWakeWordMode = useCallback(async () => {
    if (voiceModeEnabledRef.current || wakeWordState !== 'off') {
      await stopVoiceSession();
    } else {
      setLiveError(null);
      voiceModeEnabledRef.current = true;
      startKeywordListener('standby');
    }
  }, [setLiveError, startKeywordListener, stopVoiceSession, wakeWordState]);

  const sendPromptToVoice = useCallback(
    async (prompt: string) => {
      const cleaned = prompt.trim();
      if (!cleaned) return;

      setLiveTranscript({ user: cleaned, assistant: '', actionLabel: 'Sto elaborando...' });

      const session = sessionRef.current;
      if (session && liveConnectionState === 'connected') {
        try {
          setAgentStatus('thinking');
          hasUserSpokenRef.current = true;
          lastVoiceActivityAtRef.current = Date.now();
          turnUserTextRef.current = cleaned;
          turnAssistantTextRef.current = '';
          session.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: cleaned }] }],
            turnComplete: true,
          });
          addLiveEvent('context', 'Chip vocale inviato a Gemini Live', cleaned);
          return;
        } catch {
          // Fall through to local fallback + TTS
        }
      }

      handleLocalFallbackPrompt(cleaned);
    },
    [addLiveEvent, handleLocalFallbackPrompt, liveConnectionState, setAgentStatus]
  );

  // Silent context sync only when the user actually navigates to a new screen/folder/document mid-session
  useEffect(() => {
    if (liveConnectionState !== 'connected' || !sessionRef.current) return;
    // Wait until at least one turn has occurred so we never pollute the user's opening turn
    if (!hasUserSpokenRef.current && !hasModelRepliedRef.current) return;
    const timer = window.setTimeout(() => {
      sendSilentContextUpdate('navigazione UI');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [
    liveConnectionState,
    currentRoute,
    activeFolderId,
    selectedDocumentId,
    sendSilentContextUpdate,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      voiceModeEnabledRef.current = false;
      stopKeywordListener();
      stopSilenceMonitor();
      ttsManager.stop();
      updateMicGate(false);
      if (sessionRef.current || audioManagerRef.current) {
        void stopLiveSession(false);
      }
    };
  }, [stopKeywordListener, stopLiveSession, stopSilenceMonitor, updateMicGate]);

  const value = useMemo<VoiceAgentContextValue>(
    () => ({
      agentStatus,
      hasApiKey,
      supportsWakeWord,
      isVoiceModeEnabled: wakeWordState !== 'off',
      isConnected: liveConnectionState === 'connected',
      isConnecting: liveConnectionState === 'connecting',
      isSpeaking: agentStatus === 'speaking' || isTtsSpeaking,
      isTtsSpeaking,
      ttsSourceId,
      isFallbackMode,
      micVolume,
      liveTranscript,
      activeContinuation,
      voiceSessionMessages,
      collectVoiceSessionTranscript,
      captionsVisible,
      setCaptionsVisible,
      startVoiceSession,
      stopVoiceSession,
      toggleVoiceSession,
      toggleWakeWordMode,
      interruptAgent,
      speakText,
      stopSpeaking,
      sendPromptToVoice,
    }),
    [
      agentStatus,
      hasApiKey,
      supportsWakeWord,
      wakeWordState,
      liveConnectionState,
      isTtsSpeaking,
      ttsSourceId,
      isFallbackMode,
      micVolume,
      liveTranscript,
      activeContinuation,
      voiceSessionMessages,
      collectVoiceSessionTranscript,
      captionsVisible,
      startVoiceSession,
      stopVoiceSession,
      toggleVoiceSession,
      toggleWakeWordMode,
      interruptAgent,
      speakText,
      stopSpeaking,
      sendPromptToVoice,
    ]
  );

  return <VoiceAgentContext.Provider value={value}>{children}</VoiceAgentContext.Provider>;
};

export function useVoiceAgentContext(): VoiceAgentContextValue {
  const ctx = useContext(VoiceAgentContext);
  if (!ctx) {
    throw new Error('useVoiceAgentContext deve essere usato dentro <VoiceAgentProvider>');
  }
  return ctx;
}
