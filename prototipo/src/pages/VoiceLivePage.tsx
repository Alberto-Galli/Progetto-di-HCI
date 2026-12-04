import React from 'react';
import {
  ArrowLeft,
  AudioLines,
  Loader2,
  Mic,
  Square,
  Sparkles,
  Volume2,
  AlertCircle,
  X,
  MessageSquare,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';

const RING_BAR_MULTIPLIERS = [0.42, 0.72, 1, 0.85, 0.95, 0.65, 0.4];

const QUICK_VOICE_CHIPS = [
  'Quali impegni ho in calendario?',
  'Riassumimi il contratto',
  'Apri l’archivio documenti',
];

export const VoiceLivePage: React.FC = () => {
  const { navigateTo, goBack, liveError, setLiveError } = useAppState();
  const {
    agentStatus,
    isSpeaking,
    micVolume,
    liveTranscript,
    activeContinuation,
    startVoiceSession,
    stopVoiceSession,
    toggleVoiceSession,
    interruptAgent,
    sendPromptToVoice,
  } = useVoiceAgentContext();

  const isListening = agentStatus === 'listening';
  const isBusy = agentStatus === 'thinking' || agentStatus === 'acting';

  const statusHeadline = isListening
    ? 'House è in ascolto...'
    : isBusy
      ? liveTranscript.actionLabel || 'Sto elaborando...'
      : isSpeaking
        ? 'House sta rispondendo...'
        : 'Tocca per parlare con House';

  const statusSubtext = isListening
    ? 'Parla liberamente: posso cercare documenti, leggere scadenze o aprire sezioni.'
    : isBusy
      ? 'Un attimo, sto preparando la risposta.'
      : isSpeaking
        ? 'Dì «House» oppure premi Ferma per interrompere.'
        : 'Avvia l’ascolto live oppure scegli una richiesta rapida qui sotto.';

  const handleBack = () => {
    void stopVoiceSession();
    goBack();
  };

  return (
    <div className="flex-1 h-full w-full flex flex-col justify-between px-5 sm:px-8 py-5 overflow-hidden bg-gradient-to-b from-white via-[#f8fbf9] to-[#eef6f2] relative">
      {/* Top Navigation */}
      <div className="flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-white border border-[#e3e7e5] hover:bg-[#f4f6f5] text-[13.5px] font-medium text-[#333333] cursor-pointer shadow-xs"
          title="Indietro"
          aria-label="Torna indietro"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Indietro</span>
        </button>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/90 border border-[#e3e7e5] text-[12.5px] font-medium text-[#4b5551]">
          <span
            className={`w-2 h-2 rounded-full ${
              isListening
                ? 'bg-[#13a10e] animate-pulse'
                : isBusy
                  ? 'bg-[#e0a800] animate-pulse'
                  : isSpeaking
                    ? 'bg-[#0f6b52] animate-pulse'
                    : 'bg-[#9ca3af]'
            }`}
          />
          <span>
            {isListening
              ? 'Microfono attivo'
              : isBusy
                ? 'Elaborazione'
                : isSpeaking
                  ? 'Risposta vocale'
                  : 'In pausa'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            void stopVoiceSession();
            if (activeContinuation) {
              navigateTo(activeContinuation.returnRoute, activeContinuation.title, 'chat');
            } else {
              navigateTo('/chat/trovare-informazione', 'Chat con House', 'chat');
            }
          }}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white border border-[#e3e7e5] hover:bg-[#f4f6f5] text-[13px] font-medium text-[#4b5551] cursor-pointer shadow-xs"
          title={activeContinuation ? `Torna alla chat: ${activeContinuation.title}` : 'Passa alla chat scritta'}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {activeContinuation ? 'Torna alla chat' : 'Chat scritta'}
          </span>
        </button>
      </div>

      {/* Centered Expanded Prompt Bar Card (Animated Transition from Bottom Prompt Bar) */}
      <div className="flex-1 flex flex-col items-center justify-center py-4 min-h-0">
        <div className="w-full max-w-[680px] bg-white border border-[#dfe8e4] rounded-[34px] shadow-[0_20px_60px_rgba(15,107,82,0.12)] px-6 sm:px-10 py-8 sm:py-9 flex flex-col items-center gap-6 animate-voice-expand">
          {/* Compact Brand Pill + Active Chat Continuation Badge */}
          <div className="flex flex-col items-center gap-2 select-none">
            <div className="flex items-baseline gap-1.5">
              <span className="font-pacifico text-[26px] text-[#0f6b52] leading-none">House</span>
              <span className="font-merriweather font-bold text-[19px] text-[#141414] leading-none">
                DOC
              </span>
            </div>
            {activeContinuation && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#edf5f1] border border-[#cde3d8] text-[12px] font-medium text-[#0f6b52] max-w-full">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[300px]">
                  Continuazione chat · {activeContinuation.title} ({activeContinuation.messages.length}{' '}
                  {activeContinuation.messages.length === 1 ? 'messaggio' : 'messaggi'})
                </span>
              </div>
            )}
          </div>

          {/* Live Reactive micVolume Visualizer */}
          <div className="relative flex items-center justify-center w-[210px] h-[210px] shrink-0">
            {/* Outer Ring */}
            <div
              className={`absolute inset-0 rounded-full transition-transform duration-75 ${
                isListening
                  ? 'bg-[#28b28d]/14'
                  : isSpeaking
                    ? 'bg-[#0f6b52]/14 animate-voice-pulse'
                    : isBusy
                      ? 'bg-[#f59e0b]/12 animate-voice-pulse'
                      : 'bg-[#f2f4f3]'
              }`}
              style={{
                transform: isListening ? `scale(${1 + micVolume * 0.28})` : undefined,
              }}
            />

            {/* Middle Ring */}
            <div
              className={`absolute inset-[24px] rounded-full transition-transform duration-75 ${
                isListening
                  ? 'bg-[#28b28d]/24'
                  : isSpeaking
                    ? 'bg-[#28b28d]/24 animate-voice-pulse'
                    : isBusy
                      ? 'bg-[#f59e0b]/20 animate-voice-pulse'
                      : 'bg-[#e8ecea]'
              }`}
              style={{
                animationDelay: '0.25s',
                transform: isListening ? `scale(${1 + micVolume * 0.18})` : undefined,
              }}
            />

            {/* Inner Ring */}
            <div
              className={`absolute inset-[46px] rounded-full transition-transform duration-75 ${
                isListening
                  ? 'bg-[#28b28d]/35'
                  : isSpeaking
                    ? 'bg-[#0f6b52]/30 animate-voice-pulse'
                    : 'bg-[#dce3e0]'
              }`}
              style={{
                animationDelay: '0.5s',
                transform: isListening ? `scale(${1 + micVolume * 0.1})` : undefined,
              }}
            />

            {/* Center Interactive Core */}
            <button
              type="button"
              onClick={() => void toggleVoiceSession()}
              className={`relative z-10 w-[96px] h-[96px] rounded-full text-white flex items-center justify-center gap-1.5 shadow-[0_10px_28px_rgba(15,107,82,0.3)] transition-all cursor-pointer ${
                isBusy
                  ? 'bg-[#d97706]'
                  : isSpeaking
                    ? 'bg-[#0f6b52]'
                    : isListening
                      ? 'bg-[#0f6b52]'
                      : 'bg-[#0f6b52]/85 hover:bg-[#0f6b52]'
              }`}
              title={
                isSpeaking
                  ? 'Ferma risposta'
                  : isListening
                    ? 'In ascolto · clicca per fermare'
                    : 'Tocca per iniziare ad ascoltare'
              }
              aria-label={isListening ? 'Ferma ascolto' : 'Avvia ascolto'}
            >
              {isBusy ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : isListening ? (
                <span className="flex items-center gap-[4px] h-11">
                  {RING_BAR_MULTIPLIERS.map((mult, idx) => (
                    <span
                      key={idx}
                      className="w-[4px] rounded-full bg-white transition-all duration-75"
                      style={{
                        height: `${Math.max(8, Math.round((0.2 + micVolume * 0.8) * mult * 42))}px`,
                      }}
                    />
                  ))}
                </span>
              ) : isSpeaking ? (
                <span className="flex items-center gap-[4px] h-11">
                  {RING_BAR_MULTIPLIERS.map((mult, idx) => (
                    <span
                      key={idx}
                      className="w-[4px] rounded-full bg-white animate-wave-bar"
                      style={{
                        height: `${Math.round(mult * 36)}px`,
                        animationDelay: `${idx * 0.08}s`,
                      }}
                    />
                  ))}
                </span>
              ) : (
                <AudioLines className="w-9 h-9" />
              )}
            </button>
          </div>

          {/* Clear Status Text */}
          <div className="text-center space-y-1.5 max-w-[520px]">
            <h1 className="text-[24px] sm:text-[28px] font-semibold text-[#141414] leading-tight">
              {statusHeadline}
            </h1>
            <p className="text-[14.5px] text-[#616161] leading-relaxed">{statusSubtext}</p>
          </div>

          {/* Live Error Banner (if any) */}
          {liveError && (
            <div className="w-full flex items-start gap-2 bg-[#fff5f5] border border-[#fecaca] text-[#991b1b] rounded-2xl px-4 py-2.5 text-[13px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1">{liveError}</span>
              <button
                type="button"
                onClick={() => setLiveError(null)}
                className="text-[#991b1b]/70 hover:text-[#991b1b] cursor-pointer"
                aria-label="Chiudi errore"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Live Transcript Box */}
          {(liveTranscript.user || liveTranscript.assistant) && (
            <div className="w-full rounded-2xl bg-[#f6f9f7] border border-[#e3ece7] px-4 py-3 space-y-1.5 text-[14px]">
              {liveTranscript.user && (
                <p className="text-[#4b5551]">
                  <span className="font-semibold text-[#0f6b52] mr-1.5">Tu:</span>
                  {liveTranscript.user}
                </p>
              )}
              {liveTranscript.assistant && (
                <p className="text-[#141414] flex items-start gap-2">
                  <Volume2 className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" />
                  <span>{liveTranscript.assistant}</span>
                </p>
              )}
            </div>
          )}

          {/* Action Controls inside the Expanded Card */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {isSpeaking ? (
              <button
                type="button"
                onClick={interruptAgent}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#dc2626] hover:bg-[#b91c1c] text-white text-[14px] font-semibold shadow-sm cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Interrompi
              </button>
            ) : isListening || isBusy ? (
              <button
                type="button"
                onClick={() => void stopVoiceSession()}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#f3f4f4] hover:bg-[#e5e7e7] text-[#1c1c1c] text-[14px] font-semibold cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current text-[#dc2626]" />
                Ferma ascolto
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void startVoiceSession(
                    activeContinuation ? { continuation: activeContinuation } : undefined
                  )
                }
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[14px] font-semibold shadow-sm cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                Riprendi ascolto
              </button>
            )}
          </div>
        </div>

        {/* Quick Voice Prompt Chips */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 max-w-[680px]">
          {QUICK_VOICE_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => void sendPromptToVoice(chip)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-[#def0e5] border border-[#e3e7e5] hover:border-[#28b28d]/50 text-[13px] font-medium text-[#333333] hover:text-[#0f6b52] shadow-2xs cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#28b28d]" />
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Subtle Footer Hint */}
      <p className="text-center text-[12.5px] text-[#7a827f] shrink-0">
        Puoi dire «House» in qualsiasi momento per interrompere la risposta vocale.
      </p>
    </div>
  );
};
