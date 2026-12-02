import React, { useState } from 'react';
import { Plus, AudioLines, ArrowUp, Loader2, Square } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';

interface ChatInputBarProps {
  placeholder?: string;
  onSubmit: (text: string) => void;
  onAttachClick?: () => void;
  initialValue?: string;
}

export const ChatInputBar: React.FC<ChatInputBarProps> = ({
  placeholder = 'Ask anything...',
  onSubmit,
  onAttachClick,
  initialValue = '',
}) => {
  const [value, setValue] = useState(initialValue);
  const { navigateTo } = useAppState();
  const {
    agentStatus,
    isSpeaking,
    micVolume,
    liveTranscript,
    toggleVoiceSession,
    interruptAgent,
  } = useVoiceAgentContext();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    // Prevent audio overlap: cleanly interrupt voice/TTS when user sends a text message
    if (isSpeaking) {
      interruptAgent();
    }
    onSubmit(trimmed);
    setValue('');
  };

  const isListening = agentStatus === 'listening';
  const isBusy = agentStatus === 'thinking' || agentStatus === 'acting';
  const barMultipliers = [0.55, 1, 0.8, 0.5];

  const voiceTitle = isListening
    ? 'In ascolto · clicca per fermare'
    : isBusy
      ? liveTranscript.actionLabel || 'Elaborazione in corso...'
      : isSpeaking
        ? 'Dì «House» o clicca per fermare'
        : 'Avvia assistente vocale';

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-[750px] mx-auto bg-white border-2 border-[#f2f2f2] rounded-[32px] p-1.5 flex items-center justify-between gap-2 shadow-[0_4px_24px_rgba(0,0,0,0.05)] focus-within:border-[#28b28d]/40 transition-colors"
    >
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <button
          type="button"
          onClick={onAttachClick ?? (() => navigateTo('/carica', 'Caricare documenti', 'upload'))}
          className="w-9 h-9 rounded-full bg-[#f6f6f6] hover:bg-[#eaeaea] flex items-center justify-center text-[#191919] transition-colors cursor-pointer shrink-0"
          title="Allega o carica un documento"
          aria-label="Allega documento"
        >
          <Plus className="w-4 h-4" />
        </button>

        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            isListening
              ? 'Parla pure, ti ascolto...'
              : isBusy
                ? liveTranscript.actionLabel || 'Elaborazione...'
                : placeholder
          }
          className="flex-1 bg-transparent outline-none text-[16px] text-[#191919] placeholder:text-[#191919]/45 px-1 min-w-0"
        />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Direct Voice Interaction Button with Live HCI Status */}
        <button
          type="button"
          onClick={() => void toggleVoiceSession()}
          className={`relative h-[36px] min-w-[54px] px-3 rounded-[18px] text-white flex items-center justify-center gap-1 cursor-pointer transition-all ${
            isListening
              ? 'bg-[#13a10e] ring-4 ring-[#13a10e]/25'
              : isBusy
                ? 'bg-[#e0a800]'
                : isSpeaking
                  ? 'bg-[#0f6b52] ring-4 ring-[#28b28d]/25'
                  : 'bg-[#28b28d]'
          }`}
          title={voiceTitle}
          aria-label={voiceTitle}
        >
          {isListening ? (
            <span className="flex items-center gap-[3px] h-4">
              {barMultipliers.map((mult, idx) => (
                <span
                  key={idx}
                  className="w-[3px] rounded-full bg-white transition-all duration-75"
                  style={{
                    height: `${Math.max(4, Math.round((0.2 + micVolume * 0.8) * mult * 16))}px`,
                  }}
                />
              ))}
            </span>
          ) : isBusy ? (
            <Loader2 className="w-[17px] h-[17px] animate-spin" />
          ) : isSpeaking ? (
            <>
              <span className="flex items-center gap-[2px] h-4">
                {[7, 13, 10, 14].map((h, i) => (
                  <span
                    key={i}
                    className="w-[2.5px] rounded-full bg-white animate-wave-bar"
                    style={{ height: `${h}px`, animationDelay: `${i * 0.1}s` }}
                  />
                ))}
              </span>
              <Square className="w-2.5 h-2.5 fill-current ml-0.5 opacity-90" />
            </>
          ) : (
            <AudioLines className="w-[18px] h-[18px]" />
          )}
        </button>

        <button
          type="submit"
          className="h-[36px] w-[54px] rounded-[18px] bg-[#28b28d] text-white flex items-center justify-center cursor-pointer"
          title="Invia richiesta"
          aria-label="Invia richiesta"
        >
          <ArrowUp className="w-[18px] h-[18px]" />
        </button>
      </div>
    </form>
  );
};
