import React, { useRef, useState } from 'react';
import { CalendarDays, FolderOpen, History, Upload } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar } from '../components/PromptBar';
import { HomeUploadModal } from '../components/HomeUploadModal';
import type { DocumentItem } from '../types/app';

export const HomePage: React.FC = () => {
  const { navigateTo, sendChatMessage } = useAppState();
  const { startVoiceSession } = useVoiceAgentContext();
  const quickUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[]>([]);

  const handleQuickUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    setPendingUploadFiles(files);
  };

  const handleCancelUploadModal = () => {
    setPendingUploadFiles([]);
    if (quickUploadInputRef.current) {
      quickUploadInputRef.current.value = '';
    }
  };

  const handleRemovePendingFile = (index: number) => {
    setPendingUploadFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleHomePromptSubmit = (text: string, attachedDocs: DocumentItem[]) => {
    const cleanTabTitle = text.length > 26 ? `${text.slice(0, 26)}…` : text;
    navigateTo('/chat/trovare-informazione', cleanTabTitle, 'chat');
    sendChatMessage('trovare-informazione', text, undefined, {
      attachedDocs,
      resetThread: true,
    });
  };

  const handleActivateLiveVoice = () => {
    navigateTo('/voce-live', 'House · Voce', 'voice');
    void startVoiceSession();
  };

  return (
    <div className="flex-1 h-full min-h-0 w-full flex flex-col items-center px-5 sm:px-8 overflow-hidden relative bg-gradient-to-b from-white via-white to-[#f7faf8]">
      {/* Hidden native file input for Quick Upload button */}
      <input
        ref={quickUploadInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
        onChange={handleQuickUploadChange}
        className="hidden"
      />

      {/* Upper Section: Fixed in upper area so prompt bar expansion never shifts title or buttons */}
      <div className="w-full flex flex-col items-center pt-[10vh] sm:pt-[12vh] shrink-0">
        {/* 1. Central Top Brand Header: "House DOC" with visible space */}
        <header className="flex flex-col items-center text-center select-none shrink-0">
          <h1 className="flex items-baseline justify-center gap-3.5 leading-none">
            <span className="font-pacifico text-[54px] sm:text-[68px] text-[#0f6b52] tracking-normal">
              House
            </span>
            <span className="font-merriweather font-bold text-[42px] sm:text-[52px] text-[#141414] tracking-[0.02em] uppercase">
              DOC
            </span>
          </h1>
          <p className="font-caveat text-[24px] sm:text-[28px] font-medium text-[#6e7472] mt-2 leading-snug">
            La cura giusta per la tua casa
          </p>
        </header>

        {/* 2. Compact Quick Actions Row positioned slightly lower */}
        <nav
          aria-label="Azioni rapide"
          className="mt-11 sm:mt-13 flex flex-wrap items-center justify-center gap-3 sm:gap-4 shrink-0"
        >
          <button
            type="button"
            onClick={() => navigateTo('/calendar', 'Calendario', 'calendar')}
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-[#f7f8f8] hover:bg-[#edf5f1] border border-[#e7eae9] hover:border-[#28b28d]/40 text-[#1c1c1c] shadow-[0_1px_3px_rgba(0,0,0,0.03)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <CalendarDays className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Calendario</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('/archive', 'Archivio', 'library')}
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-[#f7f8f8] hover:bg-[#edf5f1] border border-[#e7eae9] hover:border-[#28b28d]/40 text-[#1c1c1c] shadow-[0_1px_3px_rgba(0,0,0,0.03)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <FolderOpen className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Archivio documenti</span>
          </button>

          <button
            type="button"
            onClick={() => quickUploadInputRef.current?.click()}
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-[#f7f8f8] hover:bg-[#edf5f1] border border-[#e7eae9] hover:border-[#28b28d]/40 text-[#1c1c1c] shadow-[0_1px_3px_rgba(0,0,0,0.03)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <Upload className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Upload documenti</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('/chat/cronologia', 'Cronologia chat', 'history')}
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-[#f7f8f8] hover:bg-[#edf5f1] border border-[#e7eae9] hover:border-[#28b28d]/40 text-[#1c1c1c] shadow-[0_1px_3px_rgba(0,0,0,0.03)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <History className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Cronologia chat</span>
          </button>
        </nav>
      </div>

      {/* 3. Prompt Bar anchored symmetrically on a fixed pivot point (expands equally up & down) */}
      <section
        aria-label="Barra dei comandi di House"
        className="absolute left-0 right-0 top-[67%] -translate-y-1/2 px-5 sm:px-8 z-20"
      >
        <PromptBar
          maxLines={5}
          onSubmitPrompt={handleHomePromptSubmit}
          onActivateLiveVoice={handleActivateLiveVoice}
        />
      </section>

      {/* Upload Summary & Destination Folder Modal (conditionally mounted so state resets to Archivio each open) */}
      {pendingUploadFiles.length > 0 && (
        <HomeUploadModal
          files={pendingUploadFiles}
          onRemoveFile={handleRemovePendingFile}
          onCancel={handleCancelUploadModal}
          onCompleted={handleCancelUploadModal}
        />
      )}
    </div>
  );
};
