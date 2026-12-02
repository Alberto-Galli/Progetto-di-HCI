import React from 'react';
import { Mic, MicOff, Terminal, Loader2, AlertCircle, X, AudioLines } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgent } from '../hooks/useVoiceAgent';
import type { AgentStatus } from '../types/app';

const STATUS_CONFIG: Record<
  AgentStatus,
  { label: string; dotClass: string; ringClass: string }
> = {
  idle: {
    label: 'Modalità vocale OFF',
    dotClass: 'bg-[#949494]',
    ringClass: 'border-[#e5e5e5]',
  },
  listening: {
    label: 'In ascolto...',
    dotClass: 'bg-[#13a10e] animate-pulse',
    ringClass: 'border-[#13a10e]/50',
  },
  thinking: {
    label: 'Elaborazione...',
    dotClass: 'bg-[#e0a800] animate-pulse',
    ringClass: 'border-[#e0a800]/50',
  },
  acting: {
    label: 'Esecuzione azione...',
    dotClass: 'bg-[#28b28d] animate-ping',
    ringClass: 'border-[#28b28d]/50',
  },
  speaking: {
    label: 'Sta parlando · di’ «House»',
    dotClass: 'bg-[#0f6b52] animate-pulse',
    ringClass: 'border-[#0f6b52]/50',
  },
};

export const AgentStatusBadge: React.FC = () => {
  const {
    agentStatus,
    wakeWordState,
    toggleDebugDrawer,
    isDebugDrawerOpen,
    liveError,
    setLiveError,
  } = useAppState();

  const {
    hasApiKey,
    isVoiceModeEnabled,
    isConnecting,
    toggleVoiceMode,
    triggerWakeWordManually,
  } = useVoiceAgent();

  const cfg = STATUS_CONFIG[agentStatus];

  const isStandby = wakeWordState === 'standby';
  const isActive = wakeWordState === 'active';

  const statusText = !hasApiKey
    ? 'API key mancante (.env.local)'
    : isConnecting
      ? 'Connessione...'
      : isStandby
        ? 'Di’ «House»...'
        : cfg.label;

  const dotClass = !hasApiKey
    ? 'bg-[#f59e0b]'
    : isStandby
      ? 'bg-[#28b28d] animate-pulse'
      : cfg.dotClass;

  const ringClass = !hasApiKey
    ? 'border-[#f59e0b]/50'
    : isStandby
      ? 'border-[#28b28d]/45'
      : cfg.ringClass;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
      {/* Live Error Banner */}
      {liveError && (
        <div className="max-w-[340px] flex items-start gap-2 bg-[#fff5f5] border border-[#fecaca] text-[#991b1b] rounded-[14px] px-3 py-2 text-[12px] shadow-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1 leading-snug">{liveError}</span>
          <button
            type="button"
            onClick={() => setLiveError(null)}
            className="text-[#991b1b]/70 hover:text-[#991b1b] cursor-pointer"
            aria-label="Chiudi avviso errore"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Floating Pill */}
      <div
        className={`flex items-center gap-2 bg-white/95 backdrop-blur-md border ${ringClass} rounded-full pl-3.5 pr-1.5 py-1.5 shadow-[0_6px_24px_rgba(0,0,0,0.08)] transition-all`}
      >
        {/* Status Dot + Label */}
        <div className="flex items-center gap-2 pr-1">
          <span className="relative flex h-2.5 w-2.5">
            <span className={`inline-flex rounded-full h-2.5 w-2.5 ${dotClass}`} />
          </span>
          <span className="text-[12.5px] font-medium text-[#141414] whitespace-nowrap">
            {statusText}
          </span>
        </div>

        {/* Standby shortcut: tap to speak immediately without waiting for wake-word */}
        {isStandby && (
          <button
            type="button"
            onClick={() => void triggerWakeWordManually()}
            className="h-8 px-2.5 rounded-full bg-[#def0e5] hover:bg-[#cbe6d6] text-[#0f6b52] text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            title='Oppure di’ "House" ad alta voce'
          >
            Parla ora
          </button>
        )}

        {/* Primary Toggle: Modalità Vocale ON/OFF */}
        <button
          type="button"
          onClick={() => void toggleVoiceMode()}
          disabled={!hasApiKey || isConnecting}
          className={`h-8 px-3 rounded-full flex items-center gap-1.5 text-[12px] font-semibold transition-colors ${
            !hasApiKey
              ? 'bg-[#f5f5f5] text-[#a3a3a3] cursor-not-allowed'
              : isConnecting
                ? 'bg-[#fff2c9] text-[#8a5b00] cursor-wait'
                : isActive
                  ? 'bg-[#13a10e] text-white hover:bg-[#0f8a0b] cursor-pointer'
                  : isVoiceModeEnabled
                    ? 'bg-[#28b28d] text-white hover:bg-[#219b7a] cursor-pointer'
                    : 'bg-[#f5f5f5] text-[#141414] hover:bg-[#def0e5] hover:text-[#0f6b52] cursor-pointer'
          }`}
          title={
            !hasApiKey
              ? 'Configura VITE_GEMINI_API_KEY in .env.local'
              : isVoiceModeEnabled
                ? 'Disattiva modalità vocale'
                : 'Attiva modalità vocale (parola chiave: "House")'
          }
          aria-label={isVoiceModeEnabled ? 'Disattiva modalità vocale' : 'Attiva modalità vocale'}
        >
          {isConnecting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isActive ? (
            <AudioLines className="w-3.5 h-3.5" />
          ) : isVoiceModeEnabled ? (
            <Mic className="w-3.5 h-3.5" />
          ) : (
            <MicOff className="w-3.5 h-3.5" />
          )}
          <span>{isVoiceModeEnabled ? 'Vocale ON' : 'Modalità vocale'}</span>
        </button>

        {/* Debug Drawer Trigger */}
        <button
          type="button"
          onClick={toggleDebugDrawer}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isDebugDrawerOpen
              ? 'bg-[#141414] text-white'
              : 'bg-[#f5f5f5] text-[#616161] hover:bg-[#eaeaea] hover:text-[#141414]'
          }`}
          title="Apri Agent Debug Drawer (Ctrl+Shift+D)"
          aria-label="Apri Agent Debug Drawer"
        >
          <Terminal className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
