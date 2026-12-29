import React, { useMemo } from 'react';
import {
  Loader2,
  Square,
  Subtitles,
  Sparkles,
  X,
  Volume2,
  Mic,
  AlertCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';

export const VoiceCaptionsOverlay: React.FC = () => {
  const {
    currentRoute,
    selectedDocumentId,
    wakeWordState,
    liveError,
    setLiveError,
  } = useAppState();

  const {
    agentStatus,
    isSpeaking,
    isTtsSpeaking,
    micVolume,
    liveTranscript,
    captionsVisible,
    setCaptionsVisible,
    startVoiceSession,
    stopVoiceSession,
    interruptAgent,
    sendPromptToVoice,
  } = useVoiceAgentContext();

  const isStandby = wakeWordState === 'standby' && agentStatus === 'idle';
  const isActive = agentStatus !== 'idle' || wakeWordState !== 'off' || isTtsSpeaking;

  const contextualChips = useMemo(() => {
    if (selectedDocumentId) {
      return [
        'Riassumimi questo documento',
        'Condividi questo documento',
        'Stampa questo documento',
      ];
    }
    if (currentRoute.startsWith('/archive')) {
      return ['Ordina per scadenza', 'Crea cartella Bollette', 'Ordina per nome'];
    }
    if (currentRoute.startsWith('/calendar')) {
      return ['Quali impegni ho in calendario?', 'Apri l’archivio'];
    }
    if (currentRoute.startsWith('/chat/')) {
      return ['Riassumimi il contratto', 'Quali impegni ho in calendario?'];
    }
    return [
      'Apri l’archivio',
      'Quali scadenze ho in calendario?',
      'Riassumimi il contratto',
    ];
  }, [currentRoute, selectedDocumentId]);

  // VoiceLivePage already renders full-screen live status, micVolume and transcripts
  if (currentRoute === '/voce-live' || currentRoute === '/voce') return null;

  if (!isActive && !liveError) return null;

  // Compact restore pill when captions are hidden (always keep liveError visible!)
  if (isActive && !captionsVisible) {
    return (
      <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
        {liveError && (
          <div className="w-full max-w-[360px] flex items-start gap-2 bg-[#fff5f5] border border-[#fecaca] text-[#991b1b] rounded-[16px] px-3.5 py-2 text-[12.5px] shadow-md animate-modal-in">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1 leading-snug">{liveError}</span>
            <button
              type="button"
              onClick={() => setLiveError(null)}
              className="text-[#991b1b]/70 hover:text-[#991b1b] cursor-pointer"
              aria-label="Chiudi errore"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCaptionsVisible(true)}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-[#141414]/90 text-white text-[12.5px] font-medium shadow-lg cursor-pointer hover:bg-[#141414]"
          title="Mostra sottotitoli live"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isSpeaking
                ? 'bg-[#28b28d] animate-pulse'
                : agentStatus === 'listening'
                  ? 'bg-[#13a10e] animate-pulse'
                  : 'bg-[#f59e0b]'
            }`}
          />
          <Subtitles className="w-3.5 h-3.5" />
          Sottotitoli
        </button>
      </div>
    );
  }

  const barMultipliers = [0.55, 1, 0.8, 0.45];

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[min(640px,calc(100vw-2rem))] flex flex-col items-center gap-2 pointer-events-none">
      {/* Live Error Banner */}
      {liveError && (
        <div className="pointer-events-auto w-full max-w-[460px] flex items-start gap-2 bg-[#fff5f5] border border-[#fecaca] text-[#991b1b] rounded-[16px] px-3.5 py-2 text-[12.5px] shadow-md animate-modal-in">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1 leading-snug">{liveError}</span>
          <button
            type="button"
            onClick={() => setLiveError(null)}
            className="text-[#991b1b]/70 hover:text-[#991b1b] cursor-pointer"
            aria-label="Chiudi errore"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isActive && (
        <>
          {/* Contextual Discoverability Chips when waiting/listening */}
          {(agentStatus === 'listening' || isStandby) && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 animate-modal-in">
              {contextualChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void sendPromptToVoice(chip)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 hover:bg-[#def0e5] border border-[#e2e2e2] hover:border-[#28b28d]/50 text-[12.5px] font-medium text-[#141414] hover:text-[#0f6b52] shadow-sm backdrop-blur-md transition-all cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-[#28b28d] shrink-0" />
                  {chip}
                </button>
              ))}
            </div>
          )}

          {/* Main Live Captions & System Status Pill */}
          <div className="pointer-events-auto w-full bg-[#141414]/92 text-white backdrop-blur-md rounded-[22px] px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.24)] border border-white/10 space-y-2 animate-modal-in">
            <div className="flex items-center justify-between gap-3">
              {/* Left: Dynamic HCI Status Indicator */}
              <div className="flex items-center gap-2.5 min-w-0">
                {agentStatus === 'listening' ? (
                  <div className="flex items-center gap-0.5 h-5 px-1.5 rounded-full bg-[#13a10e]/25 border border-[#13a10e]/50">
                    {barMultipliers.map((mult, idx) => (
                      <span
                        key={idx}
                        className="w-[3px] rounded-full bg-[#4ade80] transition-all duration-75"
                        style={{
                          height: `${Math.max(4, Math.round((0.15 + micVolume * 0.85) * mult * 16))}px`,
                        }}
                      />
                    ))}
                  </div>
                ) : agentStatus === 'thinking' || agentStatus === 'acting' ? (
                  <Loader2 className="w-4 h-4 text-[#facc15] animate-spin shrink-0" />
                ) : isSpeaking ? (
                  <div className="flex items-center gap-0.5 h-5 px-1.5 rounded-full bg-[#28b28d]/30 border border-[#28b28d]/60">
                    {[8, 14, 10, 15].map((h, i) => (
                      <span
                        key={i}
                        className="w-[2.5px] rounded-full bg-[#5eead4] animate-wave-bar"
                        style={{ height: `${h}px`, animationDelay: `${i * 0.1}s` }}
                      />
                    ))}
                  </div>
                ) : (
                  <Mic className="w-4 h-4 text-[#5eead4] shrink-0" />
                )}

                <span className="text-[12.5px] font-semibold tracking-wide text-white/90 truncate">
                  {agentStatus === 'listening'
                    ? 'In ascolto...'
                    : agentStatus === 'thinking' || agentStatus === 'acting'
                      ? liveTranscript.actionLabel || 'Elaborazione in corso...'
                      : isSpeaking
                        ? 'Dì «House» o clicca per fermare'
                        : 'Standby · Dì «House» per iniziare'}
                </span>
              </div>

              {/* Right: Quick Action Controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                {isStandby && (
                  <button
                    type="button"
                    onClick={() => void startVoiceSession()}
                    className="h-7 px-2.5 rounded-full bg-[#28b28d] hover:bg-[#219b7a] text-white text-[11.5px] font-semibold cursor-pointer"
                  >
                    Parla ora
                  </button>
                )}

                {isSpeaking && (
                  <button
                    type="button"
                    onClick={interruptAgent}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-red-500/90 hover:bg-red-500 text-white text-[11.5px] font-semibold cursor-pointer"
                    title="Interrompi voce"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Ferma
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setCaptionsVisible(false)}
                  className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                  title="Nascondi sottotitoli"
                  aria-label="Nascondi sottotitoli"
                >
                  <Subtitles className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => void stopVoiceSession()}
                  className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                  title="Chiudi sessione vocale"
                  aria-label="Chiudi sessione vocale"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Live Transcript Lines */}
            {(liveTranscript.user || liveTranscript.assistant) && (
              <div className="space-y-1 pt-1 border-t border-white/10 text-[13px] leading-snug">
                {liveTranscript.user && (
                  <p className="text-white/75 line-clamp-1">
                    <span className="font-semibold text-[#5eead4] mr-1.5">Tu:</span>
                    {liveTranscript.user}
                  </p>
                )}
                {liveTranscript.assistant && (
                  <p className="text-white line-clamp-2 flex items-start gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0 mt-0.5" />
                    <span>{liveTranscript.assistant}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
