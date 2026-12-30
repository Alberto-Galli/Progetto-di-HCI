import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, FolderOpen, History, Upload } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar } from '../components/PromptBar';
import { HomeUploadModal } from '../components/HomeUploadModal';
import { SantaHat } from '../components/ChristmasOverlay';
import type { DocumentItem, FolderItem } from '../types/app';

export const HomePage: React.FC = () => {
  const { navigateTo, sendChatMessage, christmasModeEnabled } = useAppState();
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

  const handleHomePromptSubmit = (
    text: string,
    attachedDocs: DocumentItem[],
    attachedFolders: FolderItem[] = []
  ) => {
    const cleanTabTitle = text.length > 26 ? `${text.slice(0, 26)}…` : text;
    navigateTo('/chat/trovare-informazione', cleanTabTitle, 'chat');
    sendChatMessage('trovare-informazione', text, undefined, {
      attachedDocs,
      attachedFolders,
      resetThread: true,
    });
  };

  // Home shortcuts: Shift+U (upload), Ctrl+Shift+H (chat history), / (focus prompt bar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        navigateTo('/chat/cronologia', 'Cronologia chat', 'history');
        return;
      }
      if (isEditing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (pendingUploadFiles.length > 0 || document.querySelector('[role="dialog"]')) return;
      if (e.shiftKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        quickUploadInputRef.current?.click();
      } else if (e.key === '/') {
        e.preventDefault();
        const ta = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Chiedi qualcosa ad House"]');
        ta?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigateTo, pendingUploadFiles.length]);

  const handleActivateLiveVoice = () => {
    navigateTo('/voce-live', 'House · Voce', 'voice');
    void startVoiceSession();
  };

  return (
    <div className="flex-1 h-full min-h-0 w-full flex flex-col items-center px-5 sm:px-8 overflow-y-auto bg-transparent">
      {/* Hidden native file input for Quick Upload button */}
      <input
        ref={quickUploadInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
        onChange={handleQuickUploadChange}
        className="hidden"
      />

      <div className="w-full max-w-[920px] flex-1 flex flex-col items-center justify-center gap-8 sm:gap-11 py-8 sm:py-12">
        {/* 1. Central Top Brand Header: "House DOC" with visible space */}
        <header className="flex flex-col items-center text-center select-none shrink-0">
          <h1 className="flex items-baseline justify-center gap-3.5 leading-none">
            <span className="relative inline-block font-pacifico text-[54px] sm:text-[68px] text-[#0f6b52] tracking-normal">
              {christmasModeEnabled && (
                <SantaHat className="absolute -top-[28px] sm:-top-[34px] -left-[16px] sm:-left-[20px] w-[54px] sm:w-[66px] h-[42px] sm:h-[52px] -rotate-[14deg] z-20" />
              )}
              House
            </span>
            <span className="font-merriweather font-bold text-[42px] sm:text-[52px] text-[#141414] tracking-[0.02em] uppercase">
              DOC
            </span>
          </h1>
          <p className="font-caveat text-[24px] sm:text-[28px] font-medium text-[#5e6663] mt-2 leading-snug">
            La cura giusta per la tua casa
            {christmasModeEnabled && (
              <span className="ml-1.5 text-[#c92a2a]" aria-hidden="true">
                ❄
              </span>
            )}
          </p>
        </header>

        {/* 2. Compact Quick Actions Row */}
        <nav
          aria-label="Azioni rapide"
          className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 shrink-0"
        >
          <button
            type="button"
            data-ripple="emerald"
            onClick={() => navigateTo('/calendar', 'Calendario', 'calendar')}
            title="Apri il Calendario (Alt+C)"
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-white/82 backdrop-blur-xs hover:bg-[#edf5f1] border border-[#e3e8e6] hover:border-[#28b28d]/45 text-[#1c1c1c] shadow-[0_2px_8px_rgba(15,107,82,0.04)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <CalendarDays className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Calendario</span>
          </button>

          <button
            type="button"
            data-ripple="emerald"
            onClick={() => navigateTo('/archive', 'Archivio', 'library')}
            title="Apri l’Archivio documenti (Alt+A)"
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-white/82 backdrop-blur-xs hover:bg-[#edf5f1] border border-[#e3e8e6] hover:border-[#28b28d]/45 text-[#1c1c1c] shadow-[0_2px_8px_rgba(15,107,82,0.04)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <FolderOpen className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Archivio documenti</span>
          </button>

          <button
            type="button"
            data-ripple="emerald"
            onClick={() => quickUploadInputRef.current?.click()}
            title="Carica documenti dal dispositivo (Shift+U)"
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-white/82 backdrop-blur-xs hover:bg-[#edf5f1] border border-[#e3e8e6] hover:border-[#28b28d]/45 text-[#1c1c1c] shadow-[0_2px_8px_rgba(15,107,82,0.04)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <Upload className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Upload documenti</span>
          </button>

          <button
            type="button"
            data-ripple="emerald"
            onClick={() => navigateTo('/chat/cronologia', 'Cronologia chat', 'history')}
            title="Apri Cronologia chat (Ctrl+Shift+H)"
            className="group inline-flex items-center gap-2.5 h-11 px-4 sm:px-5 rounded-2xl bg-white/82 backdrop-blur-xs hover:bg-[#edf5f1] border border-[#e3e8e6] hover:border-[#28b28d]/45 text-[#1c1c1c] shadow-[0_2px_8px_rgba(15,107,82,0.04)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-xl bg-white border border-[#e7eae9] flex items-center justify-center text-[#0f6b52] group-hover:scale-105 transition-transform">
              <History className="w-4 h-4" />
            </span>
            <span className="text-[14px] font-medium">Cronologia chat</span>
          </button>
        </nav>

        {/* 3. Prompt Bar in normal flex flow so it never overlaps quick actions on short/narrow viewports */}
        <section
          aria-label="Barra dei comandi di House"
          className="w-full z-20 shrink-0"
        >
          <PromptBar
            maxLines={5}
            onSubmitPrompt={handleHomePromptSubmit}
            onActivateLiveVoice={handleActivateLiveVoice}
          />
          <p className="mt-2.5 text-center text-[11.5px] text-[#737c79] select-none">
            House è un’AI e può commettere errori: verifica sempre i dati e le scadenze importanti.
          </p>
        </section>
      </div>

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
