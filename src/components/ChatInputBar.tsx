import React, { useState } from 'react';
import { Plus, AudioLines, ArrowUp } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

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
  const { navigateTo, setVoiceMode } = useAppState();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    setValue('');
  };

  const handleVoiceClick = () => {
    setVoiceMode('listening');
    navigateTo('/voce', 'Chat vocale', 'voice');
  };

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
          placeholder={placeholder}
          className="flex-1 bg-transparent outline-none text-[16px] text-[#191919] placeholder:text-[#191919]/45 px-1 min-w-0"
        />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleVoiceClick}
          className="h-9 w-[52px] rounded-[18px] bg-[#28b28d]/25 hover:bg-[#28b28d]/35 text-[#0f6b52] flex items-center justify-center transition-colors cursor-pointer"
          title="Avvia chat vocale"
          aria-label="Avvia chat vocale"
        >
          <AudioLines className="w-[18px] h-[18px]" />
        </button>

        <button
          type="submit"
          className="h-9 w-[52px] rounded-[18px] bg-[#28b28d] hover:bg-[#219b7a] text-white flex items-center justify-center transition-colors cursor-pointer"
          title="Invia richiesta"
          aria-label="Invia richiesta"
        >
          <ArrowUp className="w-[18px] h-[18px]" />
        </button>
      </div>
    </form>
  );
};
