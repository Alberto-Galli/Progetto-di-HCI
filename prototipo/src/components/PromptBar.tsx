import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Plus,
  FolderOpen,
  Upload,
  FileText,
  Image as ImageIcon,
  FileType,
  File as FileIcon,
  X,
  Mic,
  Square,
  AudioLines,
  ArrowUp,
  Check,
  Search,
  Loader2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import type { DocumentFormat, DocumentItem } from '../types/app';

interface DictationRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface DictationRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: DictationRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type DictationRecognitionCtor = new () => DictationRecognition;

function getSpeechRecognitionCtor(): DictationRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: DictationRecognitionCtor;
    webkitSpeechRecognition?: DictationRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function truncateFileName15(name: string): string {
  return name.length > 15 ? `${name.slice(0, 15)}...` : name;
}

function renderDocumentTypeIcon(format?: DocumentFormat, name?: string) {
  const ext = name?.split('.').pop()?.toLowerCase() ?? '';
  if (format === 'PDF' || ext === 'pdf') {
    return <FileText className="w-3.5 h-3.5 text-[#d13b3b] shrink-0" />;
  }
  if (
    format === 'JPEG' ||
    format === 'PNG' ||
    format === 'WEBP' ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)
  ) {
    return <ImageIcon className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />;
  }
  if (format === 'TXT' || ext === 'txt' || ext === 'md') {
    return <FileType className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />;
  }
  return <FileIcon className="w-3.5 h-3.5 text-[#616161] shrink-0" />;
}

export interface PromptBarStateSnapshot {
  hasContent: boolean;
  hasOpenPopover: boolean;
  isDictating: boolean;
}

export interface PromptBarProps {
  onSubmitPrompt: (text: string, attachedDocs: DocumentItem[]) => void;
  onActivateLiveVoice: () => void;
  maxLines?: number;
  autoFocus?: boolean;
  onStateChange?: (state: PromptBarStateSnapshot) => void;
}

export const PromptBar: React.FC<PromptBarProps> = ({
  onSubmitPrompt,
  onActivateLiveVoice,
  maxLines = 5,
  autoFocus = false,
  onStateChange,
}) => {
  const {
    documents,
    isChatProcessing,
    isChatStreaming,
    stopChatGeneration,
    addUploadedDocument,
    showToast,
  } = useAppState();
  const {
    agentStatus,
    isConnected,
    isSpeaking,
    stopVoiceSession,
    stopSpeaking,
    interruptAgent,
  } = useVoiceAgentContext();

  const isAiBusy =
    isChatProcessing ||
    isChatStreaming ||
    agentStatus === 'thinking' ||
    agentStatus === 'acting';

  const [value, setValue] = useState('');
  const [attachedDocs, setAttachedDocs] = useState<DocumentItem[]>([]);
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);
  const [isArchivePickerOpen, setIsArchivePickerOpen] = useState(false);
  const [archiveFilter, setArchiveFilter] = useState('');
  const [isOverflowPopoverOpen, setIsOverflowPopoverOpen] = useState(false);
  const [isUploadingFromPc, setIsUploadingFromPc] = useState(false);

  // Speech-to-Text dictation state (separate from VoiceAgentContext live conversation)
  const [isDictating, setIsDictating] = useState(false);
  const dictationRef = useRef<DictationRecognition | null>(null);
  const dictationBaseValueRef = useRef<string>('');
  const dictationCommittedRef = useRef<string>('');

  const plusButtonRef = useRef<HTMLButtonElement | null>(null);
  const plusPopoverRef = useRef<HTMLDivElement | null>(null);
  const overflowContainerRef = useRef<HTMLDivElement | null>(null);
  const pcFileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const hasText = value.trim().length > 0;

  // Notify parent (e.g. FloatingHousePrompt in Calendar) about content/popover/dictation state
  useEffect(() => {
    onStateChange?.({
      hasContent: hasText || attachedDocs.length > 0 || isUploadingFromPc,
      hasOpenPopover: isPlusMenuOpen || isArchivePickerOpen || isOverflowPopoverOpen,
      isDictating,
    });
  }, [
    attachedDocs.length,
    hasText,
    isArchivePickerOpen,
    isDictating,
    isOverflowPopoverOpen,
    isPlusMenuOpen,
    isUploadingFromPc,
    onStateChange,
  ]);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  // Dynamically size textarea up to `maxLines` (default 5); enable scroll + cursor auto-scroll past limit
  const syncTextareaHeight = useCallback(
    (el: HTMLTextAreaElement | null, forceScrollBottom = false) => {
      if (!el) return;

      const computed = window.getComputedStyle(el);
      const parsedLineHeight = parseFloat(computed.lineHeight);
      const lineHeight = Number.isFinite(parsedLineHeight) ? parsedLineHeight : 24;
      const paddingTop = parseFloat(computed.paddingTop) || 0;
      const paddingBottom = parseFloat(computed.paddingBottom) || 0;
      const singleLineHeight = Math.ceil(lineHeight + paddingTop + paddingBottom);
      const maxHeight = Math.ceil(lineHeight * maxLines + paddingTop + paddingBottom);

      const prevHeight = el.style.height || `${singleLineHeight}px`;

      // Measure natural scrollHeight without triggering transition jitter
      el.style.transition = 'none';
      el.style.height = `${singleLineHeight}px`;
      const naturalScrollHeight = el.scrollHeight;

      const clampedHeight = Math.min(Math.max(naturalScrollHeight, singleLineHeight), maxHeight);
      const overflows = naturalScrollHeight > maxHeight + 1;

      el.style.height = prevHeight;
      void el.offsetHeight;
      el.style.transition = '';
      el.style.height = `${clampedHeight}px`;
      el.style.overflowY = overflows ? 'auto' : 'hidden';

      if (overflows) {
        const caretAtEnd =
          forceScrollBottom ||
          document.activeElement !== el ||
          el.selectionEnd >= el.value.length - 1;
        if (caretAtEnd) {
          el.scrollTop = el.scrollHeight;
          window.requestAnimationFrame(() => {
            if (textareaRef.current) {
              textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
            }
          });
        }
      } else {
        el.scrollTop = 0;
      }
    },
    [maxLines]
  );

  useLayoutEffect(() => {
    syncTextareaHeight(textareaRef.current);
  }, [value, syncTextareaHeight]);

  useEffect(() => {
    const handleResize = () => syncTextareaHeight(textareaRef.current);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [syncTextareaHeight]);

  const stopDictation = useCallback(() => {
    if (dictationRef.current) {
      const rec = dictationRef.current;
      dictationRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // Ignore stop/abort errors
        }
      }
    }
    setIsDictating(false);
  }, []);

  // Ensure dictation stops cleanly on unmount
  useEffect(() => {
    return () => {
      if (dictationRef.current) {
        try {
          dictationRef.current.abort();
        } catch {
          // Ignore
        }
        dictationRef.current = null;
      }
    };
  }, []);

  // Close popovers on outside click or Escape (no dark backdrop)
  useEffect(() => {
    if (!isPlusMenuOpen && !isArchivePickerOpen && !isOverflowPopoverOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        (isPlusMenuOpen || isArchivePickerOpen) &&
        !plusButtonRef.current?.contains(target) &&
        !plusPopoverRef.current?.contains(target)
      ) {
        setIsPlusMenuOpen(false);
        setIsArchivePickerOpen(false);
        setArchiveFilter('');
      }
      if (
        isOverflowPopoverOpen &&
        overflowContainerRef.current &&
        !overflowContainerRef.current.contains(target)
      ) {
        setIsOverflowPopoverOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPlusMenuOpen(false);
        setIsArchivePickerOpen(false);
        setArchiveFilter('');
        setIsOverflowPopoverOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPlusMenuOpen, isArchivePickerOpen, isOverflowPopoverOpen]);

  const toggleDictation = useCallback(async () => {
    if (isDictating) {
      stopDictation();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast('Dettatura vocale non supportata in questo browser', 'warning');
      return;
    }

    // Prevent conflict with live voice session or TTS
    if (isConnected || isSpeaking || agentStatus !== 'idle') {
      stopSpeaking();
      await stopVoiceSession();
    }

    try {
      const rec = new Ctor();
      rec.lang = 'it-IT';
      rec.continuous = true;
      rec.interimResults = true;

      dictationBaseValueRef.current = value.trim();
      dictationCommittedRef.current = '';

      rec.onresult = (event) => {
        let interim = '';
        let newlyCommitted = dictationCommittedRef.current;

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const transcript = result[0]?.transcript?.trim() ?? '';
          if (!transcript) continue;
          if (result.isFinal) {
            newlyCommitted = newlyCommitted ? `${newlyCommitted} ${transcript}` : transcript;
          } else {
            interim = interim ? `${interim} ${transcript}` : transcript;
          }
        }

        dictationCommittedRef.current = newlyCommitted;
        const segments = [dictationBaseValueRef.current, newlyCommitted, interim].filter(Boolean);
        setValue(segments.join(' '));
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          showToast('Permesso microfono negato per la dettatura', 'warning');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          showToast('Dettatura interrotta', 'info');
        }
        dictationRef.current = null;
        setIsDictating(false);
      };

      rec.onend = () => {
        dictationRef.current = null;
        setIsDictating(false);
      };

      dictationRef.current = rec;
      rec.start();
      setIsDictating(true);
      textareaRef.current?.focus();
    } catch {
      dictationRef.current = null;
      setIsDictating(false);
      showToast('Impossibile avviare la dettatura vocale', 'warning');
    }
  }, [
    agentStatus,
    isConnected,
    isDictating,
    isSpeaking,
    showToast,
    stopDictation,
    stopSpeaking,
    stopVoiceSession,
    value,
  ]);

  const toggleArchiveAttachment = (doc: DocumentItem) => {
    setAttachedDocs((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      if (exists) {
        return prev.filter((d) => d.id !== doc.id);
      }
      return [...prev, doc];
    });
  };

  const removeAttachment = (docId: string) => {
    setAttachedDocs((prev) => {
      const next = prev.filter((d) => d.id !== docId);
      if (next.length < 3) {
        setIsOverflowPopoverOpen(false);
      }
      return next;
    });
  };

  const handlePcFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;

    setIsPlusMenuOpen(false);
    setIsArchivePickerOpen(false);
    setIsUploadingFromPc(true);

    try {
      const added: DocumentItem[] = [];
      for (const file of fileList) {
        const doc = await addUploadedDocument(file, { openPreview: false });
        if (doc) added.push(doc);
      }
      if (added.length > 0) {
        setAttachedDocs((prev) => {
          const existingIds = new Set(prev.map((d) => d.id));
          return [...prev, ...added.filter((d) => !existingIds.has(d.id))];
        });
      }
    } finally {
      setIsUploadingFromPc(false);
      textareaRef.current?.focus();
    }
  };

  const handleStopAiGeneration = () => {
    if (isChatProcessing || isChatStreaming) {
      stopChatGeneration();
    }
    if (agentStatus === 'thinking' || agentStatus === 'acting') {
      interruptAgent();
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isAiBusy) return;
    const trimmed = value.trim();
    if (!trimmed) return;

    if (isDictating) {
      stopDictation();
    }
    if (isSpeaking) {
      interruptAgent();
    }

    const docsToPass = [...attachedDocs];
    setValue('');
    setAttachedDocs([]);
    setIsPlusMenuOpen(false);
    setIsArchivePickerOpen(false);
    setIsOverflowPopoverOpen(false);
    onSubmitPrompt(trimmed, docsToPass);
  };

  const handlePrimaryRightClick = () => {
    if (isAiBusy) {
      handleStopAiGeneration();
      return;
    }
    if (hasText) {
      handleSubmit();
      return;
    }
    if (isDictating) {
      stopDictation();
    }
    onActivateLiveVoice();
  };

  const filteredArchiveDocs = useMemo(() => {
    const q = archiveFilter.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.property.toLowerCase().includes(q) ||
        d.format.toLowerCase().includes(q)
    );
  }, [archiveFilter, documents]);

  const showOverflowBadge = attachedDocs.length >= 3;
  const visibleChips = showOverflowBadge ? attachedDocs.slice(0, 2) : attachedDocs;
  const hiddenCount = showOverflowBadge ? attachedDocs.length - 2 : 0;

  return (
    <div className="w-full max-w-[740px] mx-auto relative">
      {/* Hidden PC file input for "Da PC" attachment */}
      <input
        ref={pcFileInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
        onChange={(e) => void handlePcFilesSelected(e)}
        className="hidden"
      />

      {/* Main White Prompt Bar Container */}
      <form
        onSubmit={handleSubmit}
        className={`relative w-full bg-white border rounded-[26px] px-3 py-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.08)] transition-all ${
          isDictating
            ? 'border-[#0f6b52]/70 ring-4 ring-[#0f6b52]/14 shadow-[0_10px_36px_rgba(15,107,82,0.16)]'
            : 'border-[#e4e7e6] focus-within:border-[#28b28d]/60 focus-within:shadow-[0_12px_38px_rgba(15,107,82,0.12)]'
        }`}
      >
        {/* Popovers anchored cleanly above the top edge of the prompt bar (always opens upward) */}
        {isPlusMenuOpen && !isArchivePickerOpen && (
          <div
            ref={plusPopoverRef}
            className="absolute bottom-full left-0 mb-2.5 w-[220px] bg-white rounded-2xl border border-[#e3e6e5] shadow-[0_14px_40px_rgba(0,0,0,0.12)] p-1.5 z-50 animate-modal-in"
          >
            <button
              type="button"
              onClick={() => {
                setIsPlusMenuOpen(false);
                setIsArchivePickerOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#f4f7f6] text-[14px] font-medium text-[#1c1c1c] cursor-pointer text-left"
            >
              <FolderOpen className="w-4 h-4 text-[#616161] shrink-0" />
              <span>Da Archivio</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlusMenuOpen(false);
                pcFileInputRef.current?.click();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#f4f7f6] text-[14px] font-medium text-[#1c1c1c] cursor-pointer text-left"
            >
              <Upload className="w-4 h-4 text-[#616161] shrink-0" />
              <span>Da PC</span>
            </button>
          </div>
        )}

        {isArchivePickerOpen && (
          <div
            ref={plusPopoverRef}
            className="absolute bottom-full left-0 mb-2.5 w-[320px] sm:w-[360px] bg-white rounded-2xl border border-[#e3e6e5] shadow-[0_16px_44px_rgba(0,0,0,0.13)] p-2.5 z-50 animate-modal-in"
          >
            <div className="flex items-center justify-between px-1 pb-2">
              <span className="text-[13px] font-semibold text-[#141414]">
                Allega dall’Archivio
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsArchivePickerOpen(false);
                  setArchiveFilter('');
                }}
                className="w-6 h-6 rounded-full hover:bg-[#f2f2f2] flex items-center justify-center text-[#737373] cursor-pointer"
                aria-label="Chiudi selettore archivio"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={archiveFilter}
                onChange={(e) => setArchiveFilter(e.target.value)}
                placeholder="Cerca documento..."
                className="w-full h-8 pl-8 pr-2.5 rounded-xl bg-[#f5f6f6] border border-transparent focus:border-[#28b28d]/50 outline-none text-[13px] text-[#141414] placeholder:text-[#8a8a8a]"
              />
            </div>

            <div className="max-h-[220px] overflow-y-auto space-y-1">
              {filteredArchiveDocs.length === 0 ? (
                <p className="text-[12.5px] text-[#737373] text-center py-4">
                  Nessun documento trovato
                </p>
              ) : (
                filteredArchiveDocs.map((doc) => {
                  const isSelected = attachedDocs.some((d) => d.id === doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleArchiveAttachment(doc)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#e8f5ef] text-[#0f6b52]'
                          : 'hover:bg-[#f5f6f6] text-[#1c1c1c]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {renderDocumentTypeIcon(doc.format, doc.name)}
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium truncate" title={doc.name}>
                            {doc.name}
                          </p>
                          <p className="text-[11px] text-[#737373] truncate">
                            {doc.property} · {doc.format}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                            : 'border-[#d0d5d3] bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Attached Document Chips Row */}
        {(attachedDocs.length > 0 || isUploadingFromPc) && (
          <div className="flex flex-wrap items-center gap-2 px-1 pb-2.5 mb-2 border-b border-[#f0f2f1]">
            {visibleChips.map((doc) => (
              <div
                key={doc.id}
                title={doc.name}
                className="inline-flex items-center gap-2 h-8 pl-2.5 pr-1.5 rounded-xl bg-[#f4f6f5] border border-[#e3e7e5] text-[13px] font-medium text-[#1c1c1c] max-w-[210px]"
              >
                {renderDocumentTypeIcon(doc.format, doc.name)}
                <span className="truncate">{truncateFileName15(doc.name)}</span>
                <button
                  type="button"
                  onClick={() => removeAttachment(doc.id)}
                  className="w-5 h-5 rounded-md hover:bg-[#e2e6e4] flex items-center justify-center text-[#737373] hover:text-[#141414] cursor-pointer shrink-0"
                  title={`Rimuovi ${doc.name}`}
                  aria-label={`Rimuovi ${doc.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}

            {/* Overflow Numeric Badge when 3 or more documents are attached */}
            {showOverflowBadge && (
              <div ref={overflowContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsOverflowPopoverOpen((v) => !v)}
                  title={attachedDocs.map((d) => d.name).join('\n')}
                  className="inline-flex items-center justify-center h-8 px-2.5 rounded-xl bg-[#eef2f0] hover:bg-[#e1e8e4] border border-[#d6dfda] text-[12.5px] font-semibold text-[#333333] cursor-pointer"
                  aria-label={`Altri ${hiddenCount} documenti allegati`}
                >
                  +{hiddenCount}
                </button>

                {isOverflowPopoverOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-[280px] bg-white rounded-2xl border border-[#e3e6e5] shadow-[0_14px_40px_rgba(0,0,0,0.12)] p-2 z-50 animate-modal-in">
                    <div className="px-2 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#737373]">
                      Documenti allegati ({attachedDocs.length})
                    </div>
                    <div className="max-h-[210px] overflow-y-auto space-y-1 mt-1">
                      {attachedDocs.map((doc) => (
                        <div
                          key={doc.id}
                          title={doc.name}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-[#f5f7f6] text-[13px] text-[#141414]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {renderDocumentTypeIcon(doc.format, doc.name)}
                            <span className="truncate">{doc.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeAttachment(doc.id)}
                            className="w-5 h-5 rounded-md hover:bg-[#e5e7eb] flex items-center justify-center text-[#737373] hover:text-[#141414] cursor-pointer shrink-0"
                            aria-label={`Rimuovi ${doc.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isUploadingFromPc && (
              <span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-[#f7f7f7] text-[12.5px] text-[#616161]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0f6b52]" />
                Caricamento...
              </span>
            )}
          </div>
        )}

        {/* Main Input Row (items-end keeps controls neatly aligned as textarea grows up to 5 lines) */}
        <div className="flex items-end gap-2">
          {/* Left: "+" Button */}
          <div className="shrink-0">
            <button
              ref={plusButtonRef}
              type="button"
              onClick={() => {
                if (isArchivePickerOpen) {
                  setIsArchivePickerOpen(false);
                  setIsPlusMenuOpen(false);
                } else {
                  setIsPlusMenuOpen((v) => !v);
                }
              }}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isPlusMenuOpen || isArchivePickerOpen
                  ? 'bg-[#e7ecea] text-[#141414]'
                  : 'bg-[#f4f5f5] hover:bg-[#eaecec] text-[#333333]'
              }`}
              title="Allega documenti"
              aria-label="Allega documenti"
              aria-expanded={isPlusMenuOpen || isArchivePickerOpen}
            >
              <Plus
                className={`w-5 h-5 transition-transform duration-150 ${
                  isPlusMenuOpen || isArchivePickerOpen ? 'rotate-45' : ''
                }`}
              />
            </button>
          </div>

          {/* Center: Auto-expanding Textarea (up to 5 lines, then scrollable with cursor auto-scroll) */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              syncTextareaHeight(e.currentTarget);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!isAiBusy) {
                  handleSubmit();
                }
              } else if (e.key === 'Enter' && e.shiftKey) {
                window.requestAnimationFrame(() => {
                  syncTextareaHeight(textareaRef.current, true);
                });
              }
            }}
            placeholder={
              isDictating ? 'Dettatura vocale attiva... parla pure' : 'Chiedi qualcosa ad House'
            }
            className="flex-1 bg-transparent outline-none resize-none text-[16px] leading-[24px] text-[#141414] placeholder:text-[#949494] px-1.5 py-[8px] min-w-0 overflow-y-hidden transition-[height] duration-150 prompt-textarea-scroll"
            aria-label="Chiedi qualcosa ad House"
          />

          {/* Right Controls: 1) Neutral Dictation Mic, 2) Single Highlighted Primary Action Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void toggleDictation()}
              className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                isDictating
                  ? 'bg-[#0f6b52] hover:bg-[#0b5641] text-white shadow-[0_3px_12px_rgba(15,107,82,0.28)]'
                  : 'bg-[#f4f5f5] hover:bg-[#e9ebeb] text-[#4a4a4a]'
              }`}
              title={
                isDictating
                  ? 'Ferma dettatura vocale'
                  : 'Dettatura vocale (trascrive nella barra)'
              }
              aria-label={isDictating ? 'Ferma dettatura vocale' : 'Avvia dettatura vocale'}
              aria-pressed={isDictating}
            >
              {isDictating ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-[18px] h-[18px]" />
              )}
            </button>

            <button
              type="button"
              disabled={!isAiBusy && isDictating && !hasText}
              onClick={handlePrimaryRightClick}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                isAiBusy
                  ? 'bg-gray-200 hover:bg-gray-300 text-gray-600 shadow-none cursor-pointer'
                  : isDictating && !hasText
                    ? 'bg-[#e5e7e6] text-[#9aa3a0] cursor-not-allowed shadow-none'
                    : 'bg-[#0f6b52] hover:bg-[#0b5641] text-white shadow-[0_3px_12px_rgba(15,107,82,0.3)] cursor-pointer'
              }`}
              title={
                isAiBusy
                  ? 'Interrompi elaborazione'
                  : hasText
                    ? 'Invia richiesta ad House'
                    : isDictating
                      ? 'Interazione vocale live non disponibile durante la dettatura'
                      : 'Avvia conversazione vocale live con House'
              }
              aria-label={
                isAiBusy
                  ? 'Interrompi elaborazione'
                  : hasText
                    ? 'Invia richiesta'
                    : isDictating
                      ? 'Interazione vocale live non disponibile durante la dettatura'
                      : 'Avvia conversazione vocale live'
              }
            >
              {isAiBusy ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : hasText ? (
                <ArrowUp className="w-[19px] h-[19px] stroke-[2.3]" />
              ) : (
                <AudioLines className="w-[19px] h-[19px]" />
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
