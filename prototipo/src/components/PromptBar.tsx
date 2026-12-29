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
  AtSign,
  ChevronRight,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { getFolderDescendantDocIds } from '../agent/textAgent';
import type { ChatSourceItem, DocumentFormat, DocumentItem, FolderItem } from '../types/app';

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

const PLACEHOLDER_ROTATE_MS = 10_000;

const GENERAL_PROMPT_SUGGESTIONS = [
  'Chiedi qualcosa ad House',
  'Riassumi un documento',
  'Controlla scadenze e bollette',
  'Aggiungi un impegno in calendario',
  'Confronta i tuoi documenti',
  'Cerca un’informazione in archivio',
] as const;

const CHAT_WITH_SOURCES_SUGGESTIONS = [
  'Riassumi questo documento',
  'Digita @ per taggare una fonte',
  'Controlla clausole o anomalie',
  'Aggiungi una scadenza al calendario',
  'Trova un dato nel documento',
  'Chiedi qualcosa ad House',
] as const;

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
  onSubmitPrompt: (
    text: string,
    attachedDocs: DocumentItem[],
    attachedFolders?: FolderItem[],
    mentionedSourceIds?: string[]
  ) => void;
  onActivateLiveVoice: () => void;
  maxLines?: number;
  autoFocus?: boolean;
  onStateChange?: (state: PromptBarStateSnapshot) => void;
  /** Sources already present in the current chat that the user can mention unambiguously with "@" */
  mentionableSources?: ChatSourceItem[];
  /** Optional custom rotating placeholder suggestions (used e.g. by in-place Archive / Calendar House bar) */
  customSuggestions?: readonly string[];
  /** Optional external busy state for in-place AI execution */
  externalBusy?: boolean;
  /** Optional callback to abort external in-place AI execution */
  onExternalStop?: () => void;
}

export const PromptBar: React.FC<PromptBarProps> = ({
  onSubmitPrompt,
  onActivateLiveVoice,
  maxLines = 5,
  autoFocus = false,
  onStateChange,
  mentionableSources,
  customSuggestions,
  externalBusy = false,
  onExternalStop,
}) => {
  const {
    documents,
    folders,
    isChatProcessing,
    isChatStreaming,
    stopChatGeneration,
    prepareTransientPcAttachment,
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
    externalBusy ||
    isChatProcessing ||
    isChatStreaming ||
    agentStatus === 'thinking' ||
    agentStatus === 'acting';

  const [value, setValue] = useState('');
  const [isTextareaFocused, setIsTextareaFocused] = useState(false);
  const [showTabHint, setShowTabHint] = useState(false);
  const tabHintTimerRef = useRef<number | null>(null);
  const [attachedDocs, setAttachedDocs] = useState<DocumentItem[]>([]);
  const [attachedFolders, setAttachedFolders] = useState<FolderItem[]>([]);
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);
  const [isArchivePickerOpen, setIsArchivePickerOpen] = useState(false);
  const [archiveFilter, setArchiveFilter] = useState('');
  const [isArchiveFoldersExpanded, setIsArchiveFoldersExpanded] = useState(false);
  const [isArchiveDocsExpanded, setIsArchiveDocsExpanded] = useState(false);
  const [isOverflowPopoverOpen, setIsOverflowPopoverOpen] = useState(false);
  const [isUploadingFromPc, setIsUploadingFromPc] = useState(false);

  // "@" Mention autocomplete state (restricted to sources already in Fonti)
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionRange, setMentionRange] = useState<{ start: number; end: number } | null>(null);
  const [mentionHighlightIdx, setMentionHighlightIdx] = useState(0);
  const mentionPopoverRef = useRef<HTMLDivElement | null>(null);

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

  // Rotating placeholder suggestions every 10s when input is empty & idle
  const hasMentionableSources = Boolean(mentionableSources && mentionableSources.length > 0);
  const suggestionPool =
    customSuggestions && customSuggestions.length > 0
      ? customSuggestions
      : hasMentionableSources
        ? CHAT_WITH_SOURCES_SUGGESTIONS
        : GENERAL_PROMPT_SUGGESTIONS;
  const [suggestionIdx, setSuggestionIdx] = useState(0);
  const [isPlaceholderFading, setIsPlaceholderFading] = useState(false);

  useEffect(() => {
    setSuggestionIdx(0);
    setIsPlaceholderFading(false);
  }, [hasMentionableSources, customSuggestions]);

  useEffect(() => {
    if (isDictating || value.length > 0) return;

    let swapTimer: number | null = null;
    const intervalId = window.setInterval(() => {
      setIsPlaceholderFading(true);
      swapTimer = window.setTimeout(() => {
        setSuggestionIdx((prev) => (prev + 1) % suggestionPool.length);
        setIsPlaceholderFading(false);
      }, 220);
    }, PLACEHOLDER_ROTATE_MS);

    return () => {
      window.clearInterval(intervalId);
      if (swapTimer !== null) window.clearTimeout(swapTimer);
    };
  }, [isDictating, suggestionPool.length, value.length]);

  const currentPlaceholder = isDictating
    ? 'Dettatura vocale attiva... parla pure'
    : suggestionPool[suggestionIdx % suggestionPool.length];

  const hasText = value.trim().length > 0;
  const totalAttachmentsCount = attachedDocs.length + attachedFolders.length;
  const canSubmit = hasText || totalAttachmentsCount > 0;

  const isMentionPopoverOpen = mentionableSources !== undefined && mentionQuery !== null;

  const filteredMentionSources = useMemo(() => {
    if (!mentionableSources || mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    if (!q) return mentionableSources;
    return mentionableSources.filter((s) => s.name.toLowerCase().includes(q));
  }, [mentionableSources, mentionQuery]);

  const detectMentionTrigger = useCallback(
    (text: string, caretPos: number | null) => {
      if (mentionableSources === undefined) {
        setMentionQuery(null);
        setMentionRange(null);
        return;
      }
      const pos = caretPos ?? text.length;
      const beforeCaret = text.slice(0, pos);
      const match = beforeCaret.match(/(^|\s)@([^\s@\[]*)$/);
      if (match) {
        const query = match[2] ?? '';
        const atIndex = pos - query.length - 1;
        setMentionQuery(query);
        setMentionRange({ start: atIndex, end: pos });
        setMentionHighlightIdx(0);
      } else {
        setMentionQuery(null);
        setMentionRange(null);
      }
    },
    [mentionableSources]
  );

  const insertMentionSource = useCallback(
    (source: ChatSourceItem) => {
      if (!mentionRange) return;
      const token = `@[${source.name}] `;
      const nextVal =
        value.slice(0, mentionRange.start) + token + value.slice(mentionRange.end);
      const nextCaret = mentionRange.start + token.length;
      setValue(nextVal);
      setMentionQuery(null);
      setMentionRange(null);
      setMentionHighlightIdx(0);
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCaret, nextCaret);
        }
      });
    },
    [mentionRange, value]
  );

  // Notify parent (e.g. FloatingHousePrompt in Calendar) about content/popover/dictation state
  useEffect(() => {
    onStateChange?.({
      hasContent: hasText || totalAttachmentsCount > 0 || isUploadingFromPc,
      hasOpenPopover:
        isPlusMenuOpen || isArchivePickerOpen || isOverflowPopoverOpen || isMentionPopoverOpen,
      isDictating,
    });
  }, [
    totalAttachmentsCount,
    hasText,
    isArchivePickerOpen,
    isDictating,
    isMentionPopoverOpen,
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

  const isAutocompletableSuggestion =
    !isDictating &&
    value.length === 0 &&
    !isMentionPopoverOpen &&
    currentPlaceholder !== 'Chiedi qualcosa ad House';

  const triggerTabHint = useCallback(() => {
    if (tabHintTimerRef.current !== null) {
      window.clearTimeout(tabHintTimerRef.current);
      tabHintTimerRef.current = null;
    }
    setShowTabHint(true);
    tabHintTimerRef.current = window.setTimeout(() => {
      setShowTabHint(false);
      tabHintTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    if (!isTextareaFocused || !isAutocompletableSuggestion) {
      if (tabHintTimerRef.current !== null) {
        window.clearTimeout(tabHintTimerRef.current);
        tabHintTimerRef.current = null;
      }
      setShowTabHint(false);
    }
  }, [isTextareaFocused, isAutocompletableSuggestion]);

  useEffect(() => {
    return () => {
      if (tabHintTimerRef.current !== null) {
        window.clearTimeout(tabHintTimerRef.current);
      }
    };
  }, []);

  const applySuggestionAutocomplete = useCallback(() => {
    if (!isAutocompletableSuggestion) return;
    if (currentPlaceholder === 'Digita @ per taggare una fonte') {
      setValue('@');
      detectMentionTrigger('@', 1);
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(1, 1);
        }
      });
      return;
    }
    setValue(currentPlaceholder);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(currentPlaceholder.length, currentPlaceholder.length);
        syncTextareaHeight(el);
      }
    });
  }, [currentPlaceholder, detectMentionTrigger, isAutocompletableSuggestion, syncTextareaHeight]);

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
    if (!isPlusMenuOpen && !isArchivePickerOpen && !isOverflowPopoverOpen && !isMentionPopoverOpen)
      return;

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
      if (
        isMentionPopoverOpen &&
        mentionPopoverRef.current &&
        !mentionPopoverRef.current.contains(target) &&
        !textareaRef.current?.contains(target)
      ) {
        setMentionQuery(null);
        setMentionRange(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPlusMenuOpen(false);
        setIsArchivePickerOpen(false);
        setArchiveFilter('');
        setIsOverflowPopoverOpen(false);
        setMentionQuery(null);
        setMentionRange(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPlusMenuOpen, isArchivePickerOpen, isOverflowPopoverOpen, isMentionPopoverOpen]);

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

  const toggleFolderAttachment = (folder: FolderItem) => {
    setAttachedFolders((prev) => {
      const exists = prev.some((f) => f.id === folder.id);
      if (exists) {
        return prev.filter((f) => f.id !== folder.id);
      }
      return [...prev, folder];
    });
  };

  const removeAttachment = (docId: string) => {
    setAttachedDocs((prev) => {
      const next = prev.filter((d) => d.id !== docId);
      if (next.length + attachedFolders.length < 3) {
        setIsOverflowPopoverOpen(false);
      }
      return next;
    });
  };

  const removeFolderAttachment = (folderId: string) => {
    setAttachedFolders((prev) => {
      const next = prev.filter((f) => f.id !== folderId);
      if (next.length + attachedDocs.length < 3) {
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
        const doc = await prepareTransientPcAttachment(file);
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
    if (externalBusy && onExternalStop) {
      onExternalStop();
    }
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
    if (!trimmed && attachedDocs.length === 0 && attachedFolders.length === 0) return;

    if (isDictating) {
      stopDictation();
    }
    if (isSpeaking) {
      interruptAgent();
    }

    const docsToPass = [...attachedDocs];
    const foldersToPass = [...attachedFolders];

    // Resolve unambiguous @[Name] mentions against sources already present in Fonti
    const mentionedSourceIds: string[] = [];
    if (mentionableSources && mentionableSources.length > 0 && trimmed) {
      for (const m of trimmed.matchAll(/@\[([^\]]+)\]/g)) {
        const tagName = (m[1] ?? '').trim().toLowerCase();
        const found = mentionableSources.find((s) => s.name.trim().toLowerCase() === tagName);
        if (found && !mentionedSourceIds.includes(found.id)) {
          mentionedSourceIds.push(found.id);
        }
      }
    }

    const promptToSend =
      trimmed ||
      (foldersToPass.length > 0 && docsToPass.length === 0
        ? foldersToPass.length === 1
          ? `Analizza i documenti nella cartella ${foldersToPass[0].name}`
          : 'Analizza le cartelle selezionate'
        : docsToPass.length === 1 && foldersToPass.length === 0
          ? 'Analizza questo documento'
          : 'Analizza queste fonti');
    setValue('');
    setAttachedDocs([]);
    setAttachedFolders([]);
    setMentionQuery(null);
    setMentionRange(null);
    setIsPlusMenuOpen(false);
    setIsArchivePickerOpen(false);
    setIsOverflowPopoverOpen(false);
    onSubmitPrompt(promptToSend, docsToPass, foldersToPass, mentionedSourceIds);
  };

  const handlePrimaryRightClick = () => {
    if (isAiBusy) {
      handleStopAiGeneration();
      return;
    }
    if (canSubmit) {
      handleSubmit();
      return;
    }
    if (isDictating) {
      stopDictation();
    }
    onActivateLiveVoice();
  };

  const filteredArchiveFolders = useMemo(() => {
    const q = archiveFilter.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter((f) => f.name.toLowerCase().includes(q));
  }, [archiveFilter, folders]);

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

  const allAttachmentEntries = useMemo(
    () => [
      ...attachedFolders.map((f) => ({ kind: 'folder' as const, id: f.id, folder: f })),
      ...attachedDocs.map((d) => ({ kind: 'document' as const, id: d.id, doc: d })),
    ],
    [attachedDocs, attachedFolders]
  );

  const showOverflowBadge = allAttachmentEntries.length >= 3;
  const visibleEntries = showOverflowBadge
    ? allAttachmentEntries.slice(0, 2)
    : allAttachmentEntries;
  const hiddenCount = showOverflowBadge ? allAttachmentEntries.length - 2 : 0;

  return (
    <div className="w-full max-w-[888px] mx-auto relative">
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
        className={`relative w-full bg-white border rounded-[31px] px-4 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.08)] transition-all ${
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
            className="absolute bottom-full left-0 mb-2.5 w-[320px] sm:w-[360px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-[#e3e6e5] shadow-[0_16px_44px_rgba(0,0,0,0.13)] p-2.5 z-50 animate-modal-in"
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
                placeholder="Cerca cartella o documento..."
                className="w-full h-8 pl-8 pr-2.5 rounded-xl bg-[#f5f6f6] border border-transparent focus:border-[#28b28d]/50 outline-none text-[13px] text-[#141414] placeholder:text-[#8a8a8a]"
              />
            </div>

            <div className="max-h-[280px] overflow-y-auto space-y-1.5">
              {filteredArchiveFolders.length === 0 && filteredArchiveDocs.length === 0 ? (
                <p className="text-[12.5px] text-[#737373] text-center py-4">
                  Nessuna cartella o documento trovato
                </p>
              ) : (
                <>
                  {filteredArchiveFolders.length > 0 && (() => {
                    const showFolders =
                      isArchiveFoldersExpanded || Boolean(archiveFilter.trim());
                    return (
                      <div className="rounded-xl border border-[#e3e9e6] bg-white overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setIsArchiveFoldersExpanded((v) => !v)}
                          aria-expanded={showFolders}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#f4f8f6] text-left transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1c2421]">
                            <ChevronRight
                              className={`w-3.5 h-3.5 text-[#0f6b52] transition-transform duration-150 ${
                                showFolders ? 'rotate-90' : ''
                              }`}
                            />
                            <FolderOpen className="w-3.5 h-3.5 text-[#0f6b52]" />
                            <span>Cartelle</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full bg-[#edf5f1] text-[#0f6b52] text-[11px] font-bold">
                            {filteredArchiveFolders.length}
                          </span>
                        </button>
                        {showFolders && (
                          <div className="p-1.5 pt-1 space-y-1 border-t border-[#eef3f1]">
                            {filteredArchiveFolders.map((folder) => {
                              const isSelected = attachedFolders.some((f) => f.id === folder.id);
                              const docCount = getFolderDescendantDocIds(
                                folder.id,
                                folders,
                                documents
                              ).length;
                              return (
                                <button
                                  key={folder.id}
                                  type="button"
                                  onClick={() => toggleFolderAttachment(folder)}
                                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#e8f5ef] text-[#0f6b52]'
                                      : 'hover:bg-[#f5f6f6] text-[#1c1c1c]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FolderOpen
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: folder.color || '#0f6b52' }}
                                    />
                                    <div className="min-w-0">
                                      <p className="text-[13px] font-medium truncate" title={folder.name}>
                                        {folder.name}
                                      </p>
                                      <p className="text-[11px] text-[#5e6663] truncate">
                                        Intera cartella · {docCount}{' '}
                                        {docCount === 1 ? 'documento' : 'documenti'}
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
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {filteredArchiveDocs.length > 0 && (() => {
                    const showDocs =
                      isArchiveDocsExpanded || Boolean(archiveFilter.trim());
                    return (
                      <div className="rounded-xl border border-[#e3e9e6] bg-white overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setIsArchiveDocsExpanded((v) => !v)}
                          aria-expanded={showDocs}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#f4f8f6] text-left transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#1c2421]">
                            <ChevronRight
                              className={`w-3.5 h-3.5 text-[#0f6b52] transition-transform duration-150 ${
                                showDocs ? 'rotate-90' : ''
                              }`}
                            />
                            <FileText className="w-3.5 h-3.5 text-[#0f6b52]" />
                            <span>Documenti</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full bg-[#edf5f1] text-[#0f6b52] text-[11px] font-bold">
                            {filteredArchiveDocs.length}
                          </span>
                        </button>
                        {showDocs && (
                          <div className="p-1.5 pt-1 space-y-1 border-t border-[#eef3f1]">
                            {filteredArchiveDocs.map((doc) => {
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
                                      <p className="text-[11px] text-[#5e6663] truncate">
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
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        )}

        {/* "@" Mention Popover for sources already present in Fonti */}
        {isMentionPopoverOpen && (
          <div
            ref={mentionPopoverRef}
            role="listbox"
            aria-label="Tagga una fonte con chiocciola"
            data-mention-popover
            className="absolute bottom-full left-0 right-0 sm:right-auto sm:w-[390px] max-w-[calc(100vw-2rem)] mb-2.5 bg-white rounded-2xl border border-[#cde3d8] shadow-[0_16px_44px_rgba(15,107,82,0.14)] p-2 z-50 animate-modal-in"
          >
            <div className="flex items-center justify-between gap-2 px-2 pb-1.5 border-b border-[#eef2f0] mb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0f6b52]">
                <AtSign className="w-3.5 h-3.5 shrink-0" />
                <span>Tagga dalle Fonti della chat</span>
              </span>
              <span className="text-[11px] text-[#5e6663]">↑↓ · Invio</span>
            </div>

            {filteredMentionSources.length === 0 ? (
              <p className="px-2.5 py-3 text-[12.5px] text-[#5e6663] text-center">
                {mentionableSources && mentionableSources.length === 0
                  ? 'Nessuna fonte in questa chat. Aggiungi prima un documento o una cartella dal pannello Fonti.'
                  : `Nessuna fonte in chat corrisponde a «@${mentionQuery}».`}
              </p>
            ) : (
              <div className="max-h-[220px] overflow-y-auto space-y-0.5">
                {filteredMentionSources.map((src, idx) => {
                  const isHighlighted = idx === mentionHighlightIdx;
                  const isFolder = src.kind === 'folder';
                  const folderDocCount =
                    isFolder && src.folderId
                      ? getFolderDescendantDocIds(src.folderId, folders, documents).length
                      : 0;
                  return (
                    <button
                      key={src.id}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        insertMentionSource(src);
                      }}
                      onMouseEnter={() => setMentionHighlightIdx(idx)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'bg-[#edf5f1] text-[#0f6b52]'
                          : 'hover:bg-[#f6f8f7] text-[#141414]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {isFolder ? (
                          <FolderOpen
                            className="w-4 h-4 shrink-0"
                            style={{ color: src.folderColor || '#0f6b52' }}
                          />
                        ) : (
                          renderDocumentTypeIcon(src.format, src.name)
                        )}
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold truncate">@{src.name}</p>
                          <p className="text-[11px] text-[#5e6663] truncate">
                            {isFolder
                              ? `Cartella · ${folderDocCount} ${folderDocCount === 1 ? 'documento' : 'documenti'}`
                              : `${src.format} · ${src.size}`}
                          </p>
                        </div>
                      </div>
                      {!src.isActive && (
                        <span className="px-2 py-0.5 rounded-full bg-[#eef1f0] text-[#5e6663] text-[10.5px] font-semibold shrink-0">
                          Esclusa
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Attached Document & Folder Chips Row */}
        {(allAttachmentEntries.length > 0 || isUploadingFromPc) && (
          <div className="flex flex-wrap items-center gap-2 px-1 pb-2.5 mb-2 border-b border-[#f0f2f1]">
            {visibleEntries.map((entry) =>
              entry.kind === 'folder' ? (
                <div
                  key={`folder-${entry.id}`}
                  title={`Cartella: ${entry.folder.name}`}
                  className="inline-flex items-center gap-2 h-8 pl-2.5 pr-1.5 rounded-xl bg-[#edf5f1] border border-[#cde3d8] text-[13px] font-medium text-[#0f6b52] max-w-[220px]"
                >
                  <FolderOpen
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: entry.folder.color || '#0f6b52' }}
                  />
                  <span className="truncate">{truncateFileName15(entry.folder.name)}</span>
                  <button
                    type="button"
                    onClick={() => removeFolderAttachment(entry.folder.id)}
                    className="w-5 h-5 rounded-md hover:bg-[#d8ebe1] flex items-center justify-center text-[#0f6b52] cursor-pointer shrink-0"
                    title={`Rimuovi cartella ${entry.folder.name}`}
                    aria-label={`Rimuovi cartella ${entry.folder.name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div
                  key={entry.doc.id}
                  title={entry.doc.name}
                  className="inline-flex items-center gap-2 h-8 pl-2.5 pr-1.5 rounded-xl bg-[#f4f6f5] border border-[#e3e7e5] text-[13px] font-medium text-[#1c1c1c] max-w-[210px]"
                >
                  {renderDocumentTypeIcon(entry.doc.format, entry.doc.name)}
                  <span className="truncate">{truncateFileName15(entry.doc.name)}</span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(entry.doc.id)}
                    className="w-5 h-5 rounded-md hover:bg-[#e2e6e4] flex items-center justify-center text-[#737373] hover:text-[#141414] cursor-pointer shrink-0"
                    title={`Rimuovi ${entry.doc.name}`}
                    aria-label={`Rimuovi ${entry.doc.name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )
            )}

            {/* Overflow Numeric Badge when 3 or more items are attached */}
            {showOverflowBadge && (
              <div ref={overflowContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsOverflowPopoverOpen((v) => !v)}
                  title={allAttachmentEntries
                    .map((e) => (e.kind === 'folder' ? `Cartella: ${e.folder.name}` : e.doc.name))
                    .join('\n')}
                  className="inline-flex items-center justify-center h-8 px-2.5 rounded-xl bg-[#eef2f0] hover:bg-[#e1e8e4] border border-[#d6dfda] text-[12.5px] font-semibold text-[#333333] cursor-pointer"
                  aria-label={`Altri ${hiddenCount} elementi allegati`}
                >
                  +{hiddenCount}
                </button>

                {isOverflowPopoverOpen && (
                  <div className="absolute bottom-full left-0 mb-2 w-[280px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-[#e3e6e5] shadow-[0_14px_40px_rgba(0,0,0,0.12)] p-2 z-50 animate-modal-in">
                    <div className="px-2 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#737373]">
                      Fonti allegate ({allAttachmentEntries.length})
                    </div>
                    <div className="max-h-[210px] overflow-y-auto space-y-1 mt-1">
                      {allAttachmentEntries.map((entry) =>
                        entry.kind === 'folder' ? (
                          <div
                            key={`ov-folder-${entry.id}`}
                            title={entry.folder.name}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-[#f5f7f6] text-[13px] text-[#141414]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FolderOpen
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: entry.folder.color || '#0f6b52' }}
                              />
                              <span className="truncate">{entry.folder.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFolderAttachment(entry.folder.id)}
                              className="w-5 h-5 rounded-md hover:bg-[#e5e7eb] flex items-center justify-center text-[#737373] hover:text-[#141414] cursor-pointer shrink-0"
                              aria-label={`Rimuovi cartella ${entry.folder.name}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div
                            key={entry.doc.id}
                            title={entry.doc.name}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-[#f5f7f6] text-[13px] text-[#141414]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {renderDocumentTypeIcon(entry.doc.format, entry.doc.name)}
                              <span className="truncate">{entry.doc.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeAttachment(entry.doc.id)}
                              className="w-5 h-5 rounded-md hover:bg-[#e5e7eb] flex items-center justify-center text-[#737373] hover:text-[#141414] cursor-pointer shrink-0"
                              aria-label={`Rimuovi ${entry.doc.name}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )
                      )}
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
        <div className="flex items-end gap-2.5">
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
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isPlusMenuOpen || isArchivePickerOpen
                  ? 'bg-[#e7ecea] text-[#141414]'
                  : 'bg-[#f4f5f5] hover:bg-[#eaecec] text-[#333333]'
              }`}
              title="Allega documenti"
              aria-label="Allega documenti"
              aria-expanded={isPlusMenuOpen || isArchivePickerOpen}
            >
              <Plus
                className={`w-6 h-6 transition-transform duration-150 ${
                  isPlusMenuOpen || isArchivePickerOpen ? 'rotate-45' : ''
                }`}
              />
            </button>
          </div>

          {/* Center: Auto-expanding Textarea (up to 5 lines, then scrollable with cursor auto-scroll) */}
          <div className="relative flex-1 min-w-0 flex items-center">
            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              onFocus={() => {
                setIsTextareaFocused(true);
                if (isAutocompletableSuggestion) {
                  triggerTabHint();
                }
              }}
              onBlur={() => setIsTextareaFocused(false)}
              onChange={(e) => {
                setValue(e.target.value);
                syncTextareaHeight(e.currentTarget);
                detectMentionTrigger(e.target.value, e.target.selectionStart);
              }}
              onClick={(e) => {
                detectMentionTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
                if (isAutocompletableSuggestion) {
                  triggerTabHint();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  detectMentionTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
                }
              }}
              onKeyDown={(e) => {
                if (isMentionPopoverOpen) {
                  if (e.key === 'ArrowDown' && filteredMentionSources.length > 0) {
                    e.preventDefault();
                    setMentionHighlightIdx((prev) => (prev + 1) % filteredMentionSources.length);
                    return;
                  }
                  if (e.key === 'ArrowUp' && filteredMentionSources.length > 0) {
                    e.preventDefault();
                    setMentionHighlightIdx(
                      (prev) => (prev - 1 + filteredMentionSources.length) % filteredMentionSources.length
                    );
                    return;
                  }
                  if (
                    (e.key === 'Enter' || e.key === 'Tab') &&
                    !e.shiftKey &&
                    filteredMentionSources.length > 0
                  ) {
                    e.preventDefault();
                    const chosen =
                      filteredMentionSources[mentionHighlightIdx] ?? filteredMentionSources[0];
                    if (chosen) insertMentionSource(chosen);
                    return;
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setMentionQuery(null);
                    setMentionRange(null);
                    return;
                  }
                }

                if (e.key === 'Tab' && !e.shiftKey && isAutocompletableSuggestion) {
                  e.preventDefault();
                  applySuggestionAutocomplete();
                  return;
                }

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
              placeholder={currentPlaceholder}
              className={`flex-1 bg-transparent outline-none resize-none text-[17.5px] leading-[26px] text-[#141414] placeholder:text-[17px] placeholder:text-[#949494] placeholder:transition-opacity placeholder:duration-200 ${
                isPlaceholderFading ? 'placeholder:opacity-0' : 'placeholder:opacity-100'
              } px-2 py-[11px] min-w-0 overflow-y-hidden transition-[height] duration-150 prompt-textarea-scroll`}
              aria-label="Chiedi qualcosa ad House"
            />
            {isAutocompletableSuggestion && (
              <div
                aria-hidden={!showTabHint}
                className="pointer-events-none absolute inset-0 flex items-center px-2 py-[11px] overflow-hidden"
              >
                <span className="text-[17px] leading-[26px] whitespace-pre invisible shrink-0">
                  {currentPlaceholder}
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySuggestionAutocomplete();
                  }}
                  title="Premi Tab per completare con il suggerimento"
                  className={`hidden sm:inline-flex items-center ml-2 px-1.5 py-[1px] rounded-[5px] bg-transparent hover:bg-[#f4f6f5]/70 border border-[#e3e6e5] text-[10.5px] font-medium text-[#a3aaa7] hover:text-[#6e7774] transition-opacity duration-300 shrink-0 select-none ${
                    showTabHint && !isPlaceholderFading
                      ? 'opacity-65 hover:opacity-95 pointer-events-auto cursor-pointer'
                      : 'opacity-0 pointer-events-none'
                  }`}
                >
                  <kbd className="font-sans">Tab</kbd>
                </button>
              </div>
            )}
          </div>

          {/* Right Controls: 1) Neutral Dictation Mic, 2) Single Highlighted Primary Action Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void toggleDictation()}
              className={`w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-all ${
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
                <Square className="w-4 h-4 fill-current" />
              ) : (
                <Mic className="w-[22px] h-[22px]" />
              )}
            </button>

            <button
              type="button"
              disabled={!isAiBusy && isDictating && !canSubmit}
              onClick={handlePrimaryRightClick}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                isAiBusy
                  ? 'bg-gray-200 hover:bg-gray-300 text-gray-600 shadow-none cursor-pointer'
                  : isDictating && !canSubmit
                    ? 'bg-[#e5e7e6] text-[#9aa3a0] cursor-not-allowed shadow-none'
                    : 'bg-[#0f6b52] hover:bg-[#0b5641] text-white shadow-[0_3px_12px_rgba(15,107,82,0.3)] cursor-pointer'
              }`}
              title={
                isAiBusy
                  ? 'Interrompi elaborazione'
                  : canSubmit
                    ? 'Invia richiesta ad House'
                    : isDictating
                      ? 'Interazione vocale live non disponibile durante la dettatura'
                      : 'Avvia conversazione vocale live con House'
              }
              aria-label={
                isAiBusy
                  ? 'Interrompi elaborazione'
                  : canSubmit
                    ? 'Invia richiesta'
                    : isDictating
                      ? 'Interazione vocale live non disponibile durante la dettatura'
                      : 'Avvia conversazione vocale live'
              }
            >
              {isAiBusy ? (
                <Square className="w-4 h-4 fill-current" />
              ) : canSubmit ? (
                <ArrowUp className="w-[23px] h-[23px] stroke-[2.3]" />
              ) : (
                <AudioLines className="w-[23px] h-[23px]" />
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
