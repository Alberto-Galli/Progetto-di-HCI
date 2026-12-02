import { useCallback, useEffect, useRef } from 'react';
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
import { useAppState } from '../context/AppStateContext';
import type { AgentStatus, AgentToolDefinition, JsonSchemaProperty } from '../types/app';

const LIVE_MODEL = 'gemini-3.8-live';

// Silence & VAD thresholds
const VOICE_RMS_THRESHOLD = 0.015;
const POST_REPLY_SILENCE_MS = 2500; // 2.5s of silence after AI finishes -> return to "House" standby
const INITIAL_NO_SPEECH_MS = 4500; // 4.5s of silence right after "House" with no speech -> standby
const USER_PAUSE_FLUSH_MS = 2000; // 2.0s pause after user speaks -> hint end-of-speech to Gemini

// Case-insensitive wake-word & stop-word matching for "House" (including Italian ASR phonetic variants)
const KEYWORD_HOUSE_REGEX = /\b(house|haus|aus|hause)\b/i;

type KeywordListenerMode = 'standby' | 'stopword';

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

const SYSTEM_INSTRUCTION = `Sei "House", l'assistente vocale integrato di HomeDoc, un'app per capire, cercare, verificare e organizzare documenti immobiliari (contratti d'affitto, polizze, pratiche di subentro) e il calendario degli impegni. L'utente ti attiva o ti interrompe chiamandoti "House".

POLITICA LINGUISTICA ASSOLUTA (PRIORITÀ MASSIMA):
- Rispondi SEMPRE ed ESCLUSIVAMENTE in ITALIANO.
- Anche se l'utente ti parla in inglese o in qualsiasi altra lingua, o se ti chiede esplicitamente di cambiare lingua, continua a rispondere esclusivamente in italiano naturale.
- Mantieni la pronuncia naturale in italiano anche quando nomini termini tecnici o nomi di sezioni dell'app.

Regole di comportamento vocale:
- Tono naturale, cordiale e conciso: risposte brevi e dirette (1-3 frasi), pensate per essere ascoltate.
- Non leggere MAI ad alta voce JSON, parentesi, nomi tecnici di tool o ID interni (come "doc-contratto-matteo" o "ev-1"): usa sempre titoli e nomi leggibili dall'utente.
- Consapevolezza della schermata e lettura contenuti: usa sempre lo snapshot del contesto (screenTitle, currentRoute, currentDateTime, visibleContent) e i tool di lettura (get_current_screen_info, get_calendar_events) per rispondere a domande su dove si trova l'utente, che giorno è oggi o cosa c'è a schermo.
- Lettura del calendario: quando elenchi eventi o scadenze a voce, sii sintetico (data/orario + titolo) e leggi al massimo 3-4 elementi per volta, poi chiedi se l'utente vuole sentire il resto.
- Regola anti-allucinazione: NON inventare MAI eventi, scadenze, documenti o elementi che non siano presenti nei dati restituiti dallo snapshot o dai tool. Se per una data non ci sono eventi, dillo chiaramente.
- Usa sempre i Client Tools disponibili per agire realmente sull'interfaccia (navigare tra pagine, cercare/filtrare documenti, aprire anteprime, gestire il calendario, guidare il caricamento e l'OCR).
- Prima di eseguire azioni distruttive (come eliminare un evento dal calendario con delete_calendar_event o chiudere una scheda), chiedi sempre una breve conferma vocale all'utente, a meno che non l'abbia già confermata esplicitamente.
- Riceverai periodicamente aggiornamenti silenziosi dello stato della UI: usali per sapere sempre cosa sta guardando l'utente senza commentarli finché non vieni interpellato.`;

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

function convertToolsToFunctionDeclarations(tools: AgentToolDefinition[]): FunctionDeclaration[] {
  return tools.map((tool) => {
    const properties: Record<string, Schema> = {};
    for (const [key, prop] of Object.entries(tool.parameters.properties)) {
      properties[key] = {
        type: mapSchemaType(prop.type),
        description: prop.description,
        ...(prop.enum ? { enum: prop.enum } : {}),
        ...(prop.nullable ? { nullable: true } : {}),
      };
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

export interface UseVoiceAgentReturn {
  hasApiKey: boolean;
  supportsWakeWord: boolean;
  isVoiceModeEnabled: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  toggleVoiceMode: () => Promise<void>;
  triggerWakeWordManually: () => Promise<void>;
  stopAll: () => Promise<void>;
}

export function useVoiceAgent(): UseVoiceAgentReturn {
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
    librarySearchQuery,
    activeFolderId,
    selectedDocumentId,
    isEventModalOpen,
    eventModalType,
    isFilePickerOpen,
    selectedCalendarDay,
    calendarMonth,
    calendarYear,
    uploadStep,
    ocrIssues,
    chatThreads,
    voiceMode,
    events,
    documents,
  } = useAppState();

  const apiKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';
  const hasApiKey = apiKey.length > 0;
  const supportsWakeWord = getSpeechRecognitionCtor() !== null;

  const sessionRef = useRef<Session | null>(null);
  const audioManagerRef = useRef<AudioManager | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionModeRef = useRef<KeywordListenerMode | null>(null);

  const voiceModeEnabledRef = useRef<boolean>(false);
  const isClosingSessionRef = useRef<boolean>(false);
  const lastSentContextRef = useRef<string>('');

  // Mic gating & stop-word interruption refs
  const isMicGatedRef = useRef<boolean>(false);
  const ignoreModelAudioUntilTurnCompleteRef = useRef<boolean>(false);
  const modelTurnCompletedRef = useRef<boolean>(false);

  // Silence / VAD tracking refs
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

  const sendSilentContextUpdate = useCallback(
    (reason: string) => {
      const session = sessionRef.current;
      if (!session) return;

      const snapshot = getContextRef.current();
      const { currentDateTime: _ignoredTime, ...comparable } = snapshot;
      const signature = JSON.stringify(comparable);
      if (signature === lastSentContextRef.current) return;
      lastSentContextRef.current = signature;

      const serialized = JSON.stringify(snapshot);
      try {
        session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `[CONTESTO UI SILENZIOSO - ${reason}] Stato attuale dell'app:\n${serialized}`,
                },
              ],
            },
          ],
          turnComplete: false,
        });
        addLiveEvent(
          'context',
          `Contesto inviato (${reason})`,
          `${snapshot.screenTitle} (${snapshot.currentRoute})`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        addLiveEvent('error', 'Errore invio contesto silenzioso', msg);
      }
    },
    [addLiveEvent]
  );

  // Forward refs for mutual transitions
  const startKeywordListenerRef = useRef<(mode: KeywordListenerMode) => void>(() => {});
  const startLiveSessionRef = useRef<() => Promise<void>>(async () => {});

  const stopLiveSession = useCallback(
    async (returnToStandby: boolean) => {
      isClosingSessionRef.current = true;
      stopSilenceMonitor();
      stopKeywordListener();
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

  const handleStopWordInterrupt = useCallback(
    (transcript: string) => {
      // Clear local playback ONLY on explicit "House" stop-word
      audioManagerRef.current?.clearPlaybackQueue();
      ignoreModelAudioUntilTurnCompleteRef.current = true;
      modelTurnCompletedRef.current = true;

      stopKeywordListener();
      updateMicGate(false);
      setAgentStatus('listening');
      hasUserSpokenRef.current = false;
      sentStreamEndRef.current = false;
      lastVoiceActivityAtRef.current = Date.now();
      sessionStartedAtRef.current = Date.now();

      AudioManager.playChime('activate');
      addLiveEvent(
        'interrupted',
        'Stop-word "House" rilevata: audio fermato, microfono riabilitato',
        transcript.trim()
      );
    },
    [addLiveEvent, setAgentStatus, stopKeywordListener, updateMicGate]
  );

  const handleServerMessage = useCallback(
    (message: LiveServerMessage) => {
      // Do NOT auto-clear playback on serverContent.interrupted (ambient noise / background speech)
      if (message.serverContent?.interrupted) {
        addLiveEvent(
          'audio',
          'Segnale interrupted dal server ignorato (interruzione consentita solo con "House")'
        );
      }

      // 1. Incoming audio chunks from model
      const parts = message.serverContent?.modelTurn?.parts;
      if (parts && parts.length > 0 && !ignoreModelAudioUntilTurnCompleteRef.current) {
        let receivedAudio = false;
        for (const part of parts) {
          if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
            audioManagerRef.current?.enqueuePlaybackChunk(part.inlineData.data);
            receivedAudio = true;
          }
        }
        if (receivedAudio) {
          hasModelRepliedRef.current = true;
          modelTurnCompletedRef.current = false;
          lastVoiceActivityAtRef.current = Date.now();
          setAgentStatus('speaking');
          updateMicGate(true);

          // Start lightweight stop-word listener for "House" while assistant speaks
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

      // 3. Turn complete: mark model turn done; silence monitor will ungate mic as soon as audio playback finishes
      if (message.serverContent?.turnComplete) {
        modelTurnCompletedRef.current = true;
        ignoreModelAudioUntilTurnCompleteRef.current = false;
        sentStreamEndRef.current = false;
        lastVoiceActivityAtRef.current = Date.now();

        const isStillPlaying = audioManagerRef.current?.isPlaybackActive() ?? false;
        if (!isStillPlaying) {
          stopKeywordListener();
          updateMicGate(false);
          setAgentStatus('listening');
        }
      }
    },
    [addLiveEvent, setAgentStatus, stopKeywordListener, updateMicGate]
  );

  const startSilenceMonitor = useCallback(() => {
    stopSilenceMonitor();
    silenceMonitorRef.current = window.setInterval(() => {
      if (!sessionRef.current || isClosingSessionRef.current) return;

      const status = agentStatusRef.current;
      const isPlayingAudio = audioManagerRef.current?.isPlaybackActive() ?? false;

      // Once model turn is complete and playback queue has fully drained, ungate mic & return to listening
      if (status === 'speaking' && modelTurnCompletedRef.current && !isPlayingAudio) {
        stopKeywordListener();
        updateMicGate(false);
        setAgentStatus('listening');
        lastVoiceActivityAtRef.current = Date.now();
        return;
      }

      // Never count silence while AI is thinking, acting, or still playing audio
      if (status === 'thinking' || status === 'acting' || status === 'speaking' || isPlayingAudio) {
        lastVoiceActivityAtRef.current = Date.now();
        return;
      }

      const now = Date.now();
      const silentForMs = now - lastVoiceActivityAtRef.current;

      // Case A: AI already replied -> 2.5s of silence ends interaction & returns to "House" standby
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

      // Case B: User spoke and paused for 2.0s -> flush audio stream so Gemini responds promptly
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
          addLiveEvent('audio', 'Fine parlato utente (2s silenzio): in attesa risposta');
        } catch {
          // Ignore send errors
        }
        return;
      }

      // Case C: User triggered "House" but said nothing for 4.5s -> return to standby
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

  const startLiveSession = useCallback(async () => {
    if (sessionRef.current || liveConnectionState === 'connecting') return;

    if (!hasApiKey) {
      const msg = 'Chiave VITE_GEMINI_API_KEY mancante in .env.local.';
      setLiveError(msg);
      setLiveConnectionState('error');
      addLiveEvent('error', 'Impossibile connettersi', msg);
      return;
    }

    stopKeywordListener();
    updateMicGate(false);
    ignoreModelAudioUntilTurnCompleteRef.current = false;
    modelTurnCompletedRef.current = false;

    setWakeWordState('active');
    setLiveError(null);
    setLiveConnectionState('connecting');
    setAgentStatus('thinking');
    addLiveEvent('connection', `Connessione a ${LIVE_MODEL}...`);

    const now = Date.now();
    sessionStartedAtRef.current = now;
    lastVoiceActivityAtRef.current = now;
    hasUserSpokenRef.current = false;
    hasModelRepliedRef.current = false;
    sentStreamEndRef.current = false;

    const audioManager = new AudioManager();
    audioManagerRef.current = audioManager;

    try {
      await audioManager.startCapture((base64Pcm16k, rms) => {
        // Client-side mic gating: pause PCM streaming while assistant is speaking
        if (
          isMicGatedRef.current ||
          agentStatusRef.current === 'speaking' ||
          audioManager.isPlaybackActive()
        ) {
          return;
        }

        if (rms > VOICE_RMS_THRESHOLD) {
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
          // Ignore transient send errors while closing
        }
      });

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: 'v1beta' },
      });
      const functionDeclarations = convertToolsToFunctionDeclarations(agentTools);

      const session = await ai.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Aoede',
              },
            },
          },
          realtimeInputConfig: {
            activityHandling: ActivityHandling.NO_INTERRUPTION,
          },
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [{ functionDeclarations }],
        },
        callbacks: {
          onopen: () => {
            setLiveConnectionState('connected');
            setAgentStatus('listening');
            addLiveEvent('connection', `Connesso a ${LIVE_MODEL} (NO_INTERRUPTION)`);
          },
          onmessage: (msg) => {
            handleServerMessage(msg);
          },
          onerror: (errEvent) => {
            const msg = errEvent.message || 'Errore WebSocket Live API.';
            setLiveError(msg);
            setLiveConnectionState('error');
            setAgentStatus('idle');
            updateMicGate(false);
            addLiveEvent('error', 'Errore WebSocket Live API', msg);
          },
          onclose: (closeEvent) => {
            if (!isClosingSessionRef.current) {
              const reason = closeEvent.reason || `Codice ${closeEvent.code}`;
              addLiveEvent('connection', 'Connessione chiusa dal server', reason);
              void stopLiveSession(voiceModeEnabledRef.current);
            }
          },
        },
      });

      sessionRef.current = session;
      setLiveConnectionState('connected');
      setAgentStatus('listening');
      lastVoiceActivityAtRef.current = Date.now();
      sessionStartedAtRef.current = Date.now();

      sendSilentContextUpdate('connessione iniziale');
      startSilenceMonitor();
    } catch (err) {
      await audioManager.stop();
      audioManagerRef.current = null;
      sessionRef.current = null;
      stopSilenceMonitor();
      updateMicGate(false);

      let friendly = 'Errore durante l’avvio dell’assistente vocale.';
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        friendly = 'Permesso microfono negato. Consenti il microfono nel browser.';
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        friendly = 'Nessun microfono rilevato sul dispositivo.';
      } else if (err instanceof Error && err.message) {
        friendly = err.message;
      }

      setLiveError(friendly);
      setLiveConnectionState('error');
      setAgentStatus('idle');
      setWakeWordState(voiceModeEnabledRef.current ? 'standby' : 'off');
      addLiveEvent('error', 'Avvio sessione fallito', friendly);
    }
  }, [
    addLiveEvent,
    agentTools,
    apiKey,
    handleServerMessage,
    hasApiKey,
    liveConnectionState,
    sendSilentContextUpdate,
    setAgentStatus,
    setLiveConnectionState,
    setLiveError,
    setWakeWordState,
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
      if (mode === 'stopword' && (!sessionRef.current || agentStatusRef.current !== 'speaking')) {
        return;
      }

      const SpeechRecognitionCtor = getSpeechRecognitionCtor();
      if (!SpeechRecognitionCtor) {
        if (mode === 'standby') {
          addLiveEvent(
            'error',
            'Wake-word non supportata dal browser',
            'Usa Chrome o Edge oppure clicca "Parla ora".'
          );
          setWakeWordState('standby');
        }
        return;
      }

      stopKeywordListener();

      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'it-IT';

      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i]?.[0]?.transcript ?? '';
          if (KEYWORD_HOUSE_REGEX.test(transcript)) {
            if (mode === 'standby' && voiceModeEnabledRef.current && !sessionRef.current) {
              addLiveEvent('connection', 'Wake-word "House" rilevata!', transcript.trim());
              AudioManager.playChime('activate');
              stopKeywordListener();
              void startLiveSessionRef.current();
              return;
            }
            if (mode === 'stopword' && sessionRef.current && agentStatusRef.current === 'speaking') {
              handleStopWordInterrupt(transcript);
              return;
            }
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          if (mode === 'standby') {
            const msg = 'Permesso microfono negato per l’ascolto di "House".';
            setLiveError(msg);
            addLiveEvent('error', 'Errore wake-word', msg);
            voiceModeEnabledRef.current = false;
            setWakeWordState('off');
          }
          stopKeywordListener();
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        const shouldRestartStandby =
          mode === 'standby' && voiceModeEnabledRef.current && !sessionRef.current;
        const shouldRestartStopword =
          mode === 'stopword' && !!sessionRef.current && agentStatusRef.current === 'speaking';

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
      handleStopWordInterrupt,
      setAgentStatus,
      setLiveError,
      setWakeWordState,
      stopKeywordListener,
    ]
  );

  startKeywordListenerRef.current = startKeywordListener;

  const stopAll = useCallback(async () => {
    voiceModeEnabledRef.current = false;
    stopKeywordListener();
    await stopLiveSession(false);
    setWakeWordState('off');
    addLiveEvent('connection', 'Modalità vocale disattivata');
  }, [addLiveEvent, setWakeWordState, stopKeywordListener, stopLiveSession]);

  const toggleVoiceMode = useCallback(async () => {
    if (!hasApiKey) {
      const msg = 'Chiave VITE_GEMINI_API_KEY mancante in .env.local.';
      setLiveError(msg);
      return;
    }

    if (voiceModeEnabledRef.current || wakeWordState !== 'off') {
      await stopAll();
    } else {
      setLiveError(null);
      voiceModeEnabledRef.current = true;
      startKeywordListener('standby');
    }
  }, [hasApiKey, setLiveError, startKeywordListener, stopAll, wakeWordState]);

  const triggerWakeWordManually = useCallback(async () => {
    if (!hasApiKey) return;
    voiceModeEnabledRef.current = true;
    AudioManager.playChime('activate');
    addLiveEvent('connection', 'Attivazione manuale sessione vocale');
    await startLiveSession();
  }, [addLiveEvent, hasApiKey, startLiveSession]);

  // Silent context sync whenever user interacts with UI during an active Live session
  useEffect(() => {
    if (liveConnectionState !== 'connected' || !sessionRef.current) return;
    const timer = window.setTimeout(() => {
      sendSilentContextUpdate('aggiornamento UI');
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    liveConnectionState,
    currentRoute,
    librarySearchQuery,
    activeFolderId,
    selectedDocumentId,
    isEventModalOpen,
    eventModalType,
    isFilePickerOpen,
    selectedCalendarDay,
    calendarMonth,
    calendarYear,
    uploadStep,
    ocrIssues,
    chatThreads,
    voiceMode,
    events,
    documents,
    sendSilentContextUpdate,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      voiceModeEnabledRef.current = false;
      stopKeywordListener();
      stopSilenceMonitor();
      updateMicGate(false);
      if (sessionRef.current || audioManagerRef.current) {
        void stopLiveSession(false);
      }
    };
  }, [stopKeywordListener, stopLiveSession, stopSilenceMonitor, updateMicGate]);

  return {
    hasApiKey,
    supportsWakeWord,
    isVoiceModeEnabled: wakeWordState !== 'off',
    isConnected: liveConnectionState === 'connected',
    isConnecting: liveConnectionState === 'connecting',
    toggleVoiceMode,
    triggerWakeWordManually,
    stopAll,
  };
}
