import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  Clock,
  History,
  MessageSquare,
  Paperclip,
  Pencil,
  Search,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { ChatFlowId } from '../types/app';

type HistorySection = 'active' | 'archived';

export const ChatHistoryPage: React.FC = () => {
  const {
    tabs,
    activeTabId,
    chatHistory,
    activeChatSessionId,
    chatThreads,
    openChatFromHistory,
    renameChatHistoryEntry,
    deleteChatHistoryEntry,
    deleteChatHistoryEntries,
    archiveChatHistoryEntries,
    startNewChat,
    navigateTo,
    goBack,
  } = useAppState();

  const [activeSection, setActiveSection] = useState<HistorySection>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const editInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const returnFlowId =
    (activeTab?.params?.flowId as ChatFlowId | undefined) ?? 'trovare-informazione';
  const returnDocId =
    typeof activeTab?.params?.docId === 'string' ? activeTab.params.docId : undefined;

  const handleBackToChat = () => {
    goBack();
  };

  const handleCreateNewChat = () => {
    startNewChat(returnFlowId, returnDocId);
    if (returnDocId) {
      navigateTo(`/chat/doc/${returnDocId}`, 'Nuova chat', 'chat');
    } else {
      navigateTo(`/chat/${returnFlowId}`, 'Nuova chat', 'chat');
    }
  };

  const handleSwitchSection = (section: HistorySection) => {
    if (section === activeSection) return;
    setActiveSection(section);
    setSelectedIds([]);
    setEditingId(null);
    setDraftTitle('');
  };

  const handleStartRename = (
    e: React.MouseEvent,
    sessionId: string,
    currentTitle: string
  ) => {
    e.stopPropagation();
    setEditingId(sessionId);
    setDraftTitle(currentTitle);
  };

  const handleCancelRename = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingId(null);
    setDraftTitle('');
  };

  const handleSaveRename = (e?: React.MouseEvent, sessionId?: string) => {
    e?.stopPropagation();
    const targetId = sessionId ?? editingId;
    if (!targetId) return;
    const trimmed = draftTitle.trim();
    if (trimmed) {
      renameChatHistoryEntry(targetId, trimmed);
    }
    setEditingId(null);
    setDraftTitle('');
  };

  const handleDeleteEntry = (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    if (editingId === sessionId) {
      setEditingId(null);
      setDraftTitle('');
    }
    setSelectedIds((prev) => prev.filter((id) => id !== sessionId));
    deleteChatHistoryEntry(sessionId);
  };

  const handleToggleArchiveSingle = (
    e: React.MouseEvent,
    sessionId: string,
    archive: boolean
  ) => {
    e.stopPropagation();
    setSelectedIds((prev) => prev.filter((id) => id !== sessionId));
    archiveChatHistoryEntries([sessionId], archive);
  };

  const handleToggleSelect = (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(sessionId) ? prev.filter((id) => id !== sessionId) : [...prev, sessionId]
    );
  };

  // Sort strictly by most recent interaction (lastInteractedAt desc, preserving index tie-break)
  const sortedHistory = useMemo(() => {
    return chatHistory
      .map((entry, idx) => ({ entry, idx }))
      .sort((a, b) => {
        const aTs = a.entry.lastInteractedAt ?? 0;
        const bTs = b.entry.lastInteractedAt ?? 0;
        if (bTs !== aTs) return bTs - aTs;
        return a.idx - b.idx;
      })
      .map(({ entry }) => entry);
  }, [chatHistory]);

  const nonArchivedHistory = useMemo(
    () => sortedHistory.filter((entry) => !entry.archived),
    [sortedHistory]
  );

  const archivedHistory = useMemo(
    () => sortedHistory.filter((entry) => Boolean(entry.archived)),
    [sortedHistory]
  );

  const sectionEntries = activeSection === 'active' ? nonArchivedHistory : archivedHistory;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredHistory = useMemo(() => {
    if (!normalizedQuery) return sectionEntries;
    return sectionEntries.filter((entry) => {
      const titleMatch = entry.title.toLowerCase().includes(normalizedQuery);
      if (titleMatch) return true;
      const bodyText = entry.messages
        .map((m) => m.content)
        .join(' ')
        .toLowerCase();
      return bodyText.includes(normalizedQuery);
    });
  }, [sectionEntries, normalizedQuery]);

  // Keep selectedIds synced with currently visible items in the active section
  const visibleIdSet = useMemo(
    () => new Set(filteredHistory.map((e) => e.id)),
    [filteredHistory]
  );
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet]
  );

  const isSelectionMode = activeSelectedIds.length > 0;

  // Keyboard shortcuts: / or Ctrl+K (search), Ctrl+Shift+O (new chat), Ctrl+A (select all), Esc (clear selection)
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

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleCreateNewChat();
        return;
      }

      if (isEditing || editingId) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
        if (filteredHistory.length > 0) {
          e.preventDefault();
          handleToggleSelectAll();
        }
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === 'Escape' && isSelectionMode) {
        setSelectedIds([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const allVisibleSelected =
    filteredHistory.length > 0 && activeSelectedIds.length === filteredHistory.length;

  const handleToggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredHistory.map((e) => e.id));
    }
  };

  const handleBulkArchive = () => {
    if (activeSelectedIds.length === 0) return;
    archiveChatHistoryEntries(activeSelectedIds, activeSection === 'active');
    setSelectedIds([]);
  };

  const handleBulkDelete = () => {
    if (activeSelectedIds.length === 0) return;
    deleteChatHistoryEntries(activeSelectedIds);
    setSelectedIds([]);
  };

  const activeSessionIds = new Set(
    (Object.keys(activeChatSessionId) as ChatFlowId[])
      .filter((fid) => (chatThreads[fid]?.length ?? 0) > 0)
      .map((fid) => activeChatSessionId[fid])
  );

  const countLabel =
    sectionEntries.length === 0
      ? activeSection === 'active'
        ? 'Conversazioni'
        : 'Archivio'
      : normalizedQuery
        ? `${filteredHistory.length} di ${sectionEntries.length} conversazioni`
        : sectionEntries.length === 1
          ? '1 conversazione'
          : `${sectionEntries.length} conversazioni`;

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden bg-transparent">
      {/* Top Header: Left Back · Center Title · Right Quick New Chat */}
      <header className="px-6 pt-5 pb-4 shrink-0">
        <div className="max-w-[780px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={handleBackToChat}
              className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
              title="Indietro (Alt+←)"
              aria-label="Torna indietro"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#edf5f1] border border-[#d2e6dc] flex items-center justify-center text-[#0f6b52] shrink-0">
              {activeSection === 'archived' ? (
                <Archive className="w-4 h-4" />
              ) : (
                <History className="w-4 h-4" />
              )}
            </div>
            <h1 className="text-[20px] sm:text-[22px] font-semibold text-[#141414] truncate">
              {activeSection === 'archived' ? 'Archivio chat' : 'Cronologia chat'}
            </h1>
          </div>

          <div className="flex items-center justify-end">
            <button
              type="button"
              data-ripple="light"
              onClick={handleCreateNewChat}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 sm:px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
              title="Inizia una nuova chat vuota (Ctrl+Shift+O)"
              aria-label="Nuova chat"
            >
              <SquarePen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nuova chat</span>
            </button>
          </div>
        </div>
      </header>

      {/* Central Dedicated Scrollable Container */}
      <div className="flex-1 min-h-0 px-6 pb-6 flex flex-col items-center">
        <div className="w-full max-w-[780px] flex-1 min-h-0 bg-white/92 backdrop-blur-md rounded-[24px] border border-[#e3e8e6] shadow-[0_8px_32px_rgba(0,0,0,0.06)] flex flex-col overflow-hidden relative">
          {/* Container Subheader: Cronologia / Archivio switcher + Select All + Search Bar */}
          <div className="px-5 py-3.5 border-b border-[#eff2f1] bg-[#fafcfb] flex flex-col gap-3 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Section Switcher: Cronologia vs Archivio */}
              <div
                className="relative inline-grid grid-cols-2 items-center bg-[#eef2f0] p-1 rounded-full"
                role="tablist"
                aria-label="Sezioni cronologia chat"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-2xs transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    activeSection === 'archived' ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSection === 'active'}
                  onClick={() => handleSwitchSection('active')}
                  className={`relative z-10 inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-full text-[12.5px] font-semibold bg-transparent !shadow-none transition-colors duration-200 cursor-pointer ${
                    activeSection === 'active'
                      ? 'text-[#0f6b52]'
                      : 'text-[#5b6561] hover:text-[#141414]'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Cronologia</span>
                  <span
                    className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold transition-colors ${
                      activeSection === 'active'
                        ? 'bg-[#e3f3ec] text-[#0f6b52]'
                        : 'bg-[#dfe5e3] text-[#555e5b]'
                    }`}
                  >
                    {nonArchivedHistory.length}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSection === 'archived'}
                  onClick={() => handleSwitchSection('archived')}
                  className={`relative z-10 inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-full text-[12.5px] font-semibold bg-transparent !shadow-none transition-colors duration-200 cursor-pointer ${
                    activeSection === 'archived'
                      ? 'text-[#0f6b52]'
                      : 'text-[#5b6561] hover:text-[#141414]'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archivio</span>
                  <span
                    className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold transition-colors ${
                      activeSection === 'archived'
                        ? 'bg-[#e3f3ec] text-[#0f6b52]'
                        : 'bg-[#dfe5e3] text-[#555e5b]'
                    }`}
                  >
                    {archivedHistory.length}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                {filteredHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    title={allVisibleSelected ? 'Deseleziona tutte (Ctrl+A)' : 'Seleziona tutte (Ctrl+A)'}
                    className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0f6b52] hover:text-[#0b5641] cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
                        allVisibleSelected
                          ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                          : 'bg-white border-[#bcc7c3]'
                      }`}
                    >
                      {allVisibleSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <span>{allVisibleSelected ? 'Deseleziona tutte' : 'Seleziona tutte'}</span>
                  </button>
                )}
                <span className="text-[12px] text-[#8a9390] hidden sm:inline">
                  Per ultima interazione · {countLabel}
                </span>
              </div>
            </div>

            {sectionEntries.length > 0 && (
              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 text-[#7c8582] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  title="Cerca nella cronologia chat (/)"
                  placeholder={
                    activeSection === 'archived'
                      ? 'Cerca nelle chat archiviate…'
                      : 'Cerca per titolo o testo della conversazione…'
                  }
                  aria-label="Cerca nella cronologia chat"
                  className="w-full h-10 pl-10 pr-9 rounded-full bg-white border border-[#dbe2df] text-[13.5px] text-[#141414] placeholder:text-[#8a9390] focus:border-[#0f6b52] focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 w-7 h-7 rounded-full flex items-center justify-center text-[#6b7270] hover:bg-[#eff2f1] hover:text-[#141414] transition-colors cursor-pointer"
                    title="Cancella ricerca"
                    aria-label="Cancella ricerca"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Scrollable Multi-Row List */}
          {sectionEntries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#f3f6f5] border border-[#e4eae7] flex items-center justify-center text-[#7c8582]">
                {activeSection === 'archived' ? (
                  <Archive className="w-5 h-5" />
                ) : (
                  <MessageSquare className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1 max-w-[380px]">
                <p className="text-[16px] font-semibold text-[#141414]">
                  {activeSection === 'archived'
                    ? 'Nessuna chat archiviata'
                    : 'Nessuna chat nella cronologia'}
                </p>
                <p className="text-[13.5px] text-[#6b7270]">
                  {activeSection === 'archived'
                    ? 'Le chat archiviate non vengono eliminate e restano nascoste dalla cronologia principale anche se continui a scriverci.'
                    : archivedHistory.length > 0
                      ? 'Tutte le tue conversazioni salvate si trovano nella sezione Archivio.'
                      : 'Quando invii un messaggio, la conversazione e i suoi documenti allegati vengono salvati qui automaticamente.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {activeSection === 'active' && archivedHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleSwitchSection('archived')}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-[#cde3d8] bg-[#edf5f1] hover:bg-[#def0e5] text-[#0f6b52] text-[13.5px] font-semibold cursor-pointer transition-colors"
                  >
                    <Archive className="w-4 h-4" />
                    <span>Apri Archivio ({archivedHistory.length})</span>
                  </button>
                )}
                {activeSection === 'active' && (
                  <button
                    type="button"
                    onClick={handleCreateNewChat}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <SquarePen className="w-4 h-4" />
                    <span>Inizia una nuova chat</span>
                  </button>
                )}
              </div>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#f3f6f5] border border-[#e4eae7] flex items-center justify-center text-[#7c8582]">
                <Search className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-[360px]">
                <p className="text-[16px] font-semibold text-[#141414]">
                  Nessuna conversazione trovata
                </p>
                <p className="text-[13.5px] text-[#6b7270]">
                  Non ci sono risultati per «{searchQuery.trim()}». Prova con un’altra parola chiave.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-[#cfd8d4] bg-white hover:bg-[#f7faf8] text-[#141414] text-[13px] font-medium transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Mostra tutte le conversazioni</span>
              </button>
            </div>
          ) : (
            <div
              className={`flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll divide-y divide-[#eff2f1] ${
                isSelectionMode ? 'pb-20' : ''
              }`}
            >
              {filteredHistory.map((entry) => {
                const isActive = activeSessionIds.has(entry.id);
                const isEditing = editingId === entry.id;
                const isSelected = activeSelectedIds.includes(entry.id);
                const firstUserMsg = entry.messages.find((m) => m.role === 'user');
                const previewText =
                  firstUserMsg?.content.trim() || entry.messages[0]?.content.trim() || '';
                const sourceCount = entry.sources.length;

                return (
                  <div
                    key={entry.id}
                    data-chat-history-id={entry.id}
                    data-selected={isSelected ? 'true' : 'false'}
                    role={isEditing ? undefined : 'button'}
                    tabIndex={isEditing ? undefined : 0}
                    onClick={(e) => {
                      if (isEditing) return;
                      if (isSelectionMode) {
                        handleToggleSelect(e, entry.id);
                      } else {
                        openChatFromHistory(entry.id);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (isEditing) return;
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (isSelectionMode) {
                          setSelectedIds((prev) =>
                            prev.includes(entry.id)
                              ? prev.filter((id) => id !== entry.id)
                              : [...prev, entry.id]
                          );
                        } else {
                          openChatFromHistory(entry.id);
                        }
                      }
                    }}
                    className={`w-full text-left px-5 py-4 flex items-center justify-between gap-3 transition-colors group select-none ${
                      isEditing ? 'bg-[#f7faf8]' : 'cursor-pointer'
                    } ${
                      isSelected
                        ? 'bg-[#eaf6f0]'
                        : isActive
                          ? 'bg-[#f2f9f6]'
                          : isEditing
                            ? ''
                            : 'hover:bg-[#f7faf8]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {/* Multi-select checkbox */}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isSelected}
                        aria-label={`Seleziona ${entry.title}`}
                        onClick={(e) => handleToggleSelect(e, entry.id)}
                        className={`w-5 h-5 mt-2.5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                            : 'bg-white border-[#c3cdc9] hover:border-[#0f6b52]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                      </button>

                      <div
                        className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 mt-0.5 border ${
                          isActive
                            ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                            : 'bg-[#f4f7f6] border-[#e4eae7] text-[#0f6b52] group-hover:bg-[#e8f5ef]'
                        }`}
                      >
                        {entry.archived ? (
                          <Archive className="w-4 h-4" />
                        ) : (
                          <MessageSquare className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        {isEditing ? (
                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              ref={editInputRef}
                              type="text"
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveRename(undefined, entry.id);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  handleCancelRename();
                                }
                              }}
                              aria-label="Nuovo titolo conversazione"
                              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white border border-[#0f6b52] text-[14.5px] font-semibold text-[#141414] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={(e) => handleSaveRename(e, entry.id)}
                              disabled={!draftTitle.trim()}
                              className="w-8 h-8 rounded-lg bg-[#0f6b52] hover:bg-[#0b5641] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                              title="Salva titolo"
                              aria-label="Salva titolo"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelRename}
                              className="w-8 h-8 rounded-lg border border-[#d4ddd9] bg-white hover:bg-[#f2f4f3] text-[#616161] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                              title="Annulla"
                              aria-label="Annulla modifica titolo"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[15px] font-semibold text-[#141414] truncate">
                              {entry.title}
                            </span>
                            {isActive && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#def0e5] text-[#0f6b52] text-[11px] font-semibold shrink-0">
                                Attiva
                              </span>
                            )}
                          </div>
                        )}

                        {previewText && previewText !== entry.title && (
                          <p className="text-[13.5px] text-[#5c6562] truncate">
                            {previewText}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-[#7a8380] pt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            {entry.updatedAt}
                          </span>

                          <span>
                            {entry.messages.length}{' '}
                            {entry.messages.length === 1 ? 'messaggio' : 'messaggi'}
                          </span>

                          {sourceCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#0f6b52] font-medium">
                              <Paperclip className="w-3.5 h-3.5 shrink-0" />
                              {sourceCount}{' '}
                              {sourceCount === 1 ? 'allegato' : 'allegati'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isEditing && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => handleStartRename(e, entry.id, entry.title)}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6b7270] hover:bg-[#edf5f1] hover:text-[#0f6b52] transition-colors cursor-pointer"
                            title="Rinomina"
                            aria-label={`Rinomina ${entry.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) =>
                              handleToggleArchiveSingle(e, entry.id, !entry.archived)
                            }
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6b7270] hover:bg-[#edf5f1] hover:text-[#0f6b52] transition-colors cursor-pointer"
                            title={entry.archived ? 'Ripristina nella cronologia' : 'Archivia'}
                            aria-label={
                              entry.archived
                                ? `Ripristina ${entry.title}`
                                : `Archivia ${entry.title}`
                            }
                          >
                            {entry.archived ? (
                              <ArchiveRestore className="w-3.5 h-3.5" />
                            ) : (
                              <Archive className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteEntry(e, entry.id)}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6b7270] hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                            title="Elimina"
                            aria-label={`Elimina ${entry.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Floating Multi-Select Bulk Actions Pill (Zero layout shift, consistent with Archive toolbar) */}
          {isSelectionMode && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4 animate-modal-in">
              <div
                role="toolbar"
                aria-label="Azioni sulle chat selezionate"
                className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 bg-white/95 backdrop-blur-md text-[#141414] border border-[#cde3d8] rounded-full px-3.5 py-2 shadow-[0_14px_38px_rgba(15,107,82,0.16)]"
              >
                <div className="inline-flex items-center gap-2 pl-1 pr-1.5">
                  <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2 rounded-full bg-[#edf5f1] text-[#0f6b52] text-[12.5px] font-bold">
                    {activeSelectedIds.length}
                  </span>
                  <span className="text-[13px] font-semibold text-[#141414] whitespace-nowrap">
                    {activeSelectedIds.length === 1 ? 'selezionata' : 'selezionate'}
                  </span>
                </div>

                <div className="w-px h-5 bg-[#e1e7e4]" />

                <button
                  type="button"
                  onClick={handleBulkArchive}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] text-[#0f6b52] text-[12.5px] font-semibold cursor-pointer transition-colors"
                >
                  {activeSection === 'active' ? (
                    <>
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archivia</span>
                    </>
                  ) : (
                    <>
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>Ripristina</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-red-50 hover:bg-red-100 border border-red-200/80 text-red-700 text-[12.5px] font-semibold cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Elimina</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="w-8 h-8 rounded-full hover:bg-[#f1f3f2] flex items-center justify-center text-[#6b7270] hover:text-[#141414] cursor-pointer ml-0.5 transition-colors"
                  title="Deseleziona tutte (Esc)"
                  aria-label="Annulla selezione"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
