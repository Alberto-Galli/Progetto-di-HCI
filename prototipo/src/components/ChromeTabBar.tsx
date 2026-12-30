import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Home,
  FolderOpen,
  CalendarDays,
  FileText,
  History,
  MessageSquare,
  Upload,
  AudioLines,
  Plus,
  X,
  User,
  MapPin,
  RotateCcw,
  Sparkles,
  Snowflake,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { AppTabIcon } from '../types/app';

const TAB_DRAG_MIME = 'application/x-homedoc-tab';

function TabFavicon({ icon, active }: { icon: AppTabIcon; active: boolean }) {
  const cls = active ? 'w-4 h-4 text-[#0f6b52] shrink-0' : 'w-4 h-4 text-[#616161] shrink-0';
  switch (icon) {
    case 'home':
      return <Home className={cls} data-tab-icon="home" />;
    case 'library':
      return <FolderOpen className={cls} data-tab-icon="library" />;
    case 'document':
      return <FileText className={cls} data-tab-icon="document" />;
    case 'history':
      return <History className={cls} data-tab-icon="history" />;
    case 'calendar':
      return <CalendarDays className={cls} data-tab-icon="calendar" />;
    case 'upload':
      return <Upload className={cls} data-tab-icon="upload" />;
    case 'voice':
      return <AudioLines className={cls} data-tab-icon="voice" />;
    case 'chat':
    default:
      return <MessageSquare className={cls} data-tab-icon="chat" />;
  }
}

/** Concave outer bottom corner (Chrome inverted border-radius) */
function ConcaveCorner({
  side,
  artisticBg,
}: {
  side: 'left' | 'right';
  artisticBg: boolean;
}) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-0 w-[12px] h-[12px] ${
        artisticBg ? 'text-[#faf9f6]' : 'text-white'
      } ${side === 'left' ? '-left-[12px]' : '-right-[12px]'}`}
    >
      {side === 'left' ? (
        <path d="M12 0 L12 12 L0 12 A12 12 0 0 0 12 0 Z" fill="currentColor" />
      ) : (
        <path d="M0 0 L0 12 L12 12 A12 12 0 0 1 0 0 Z" fill="currentColor" />
      )}
    </svg>
  );
}

export const ChromeTabBar: React.FC = () => {
  const location = useLocation();
  const {
    tabs,
    activeTabId,
    artisticBackgroundEnabled,
    toggleArtisticBackground,
    christmasModeEnabled,
    toggleChristmasMode,
    navigateTo,
    goBack,
    switchTab,
    openNewTab,
    closeTab,
    reorderTabs,
  } = useAppState();

  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const tablistRef = useRef<HTMLDivElement | null>(null);

  // Close profile popover on outside click or Escape
  useEffect(() => {
    if (!profileOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (!profileRef.current?.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  const handleResetDemoData = () => {
    try {
      localStorage.removeItem('homedoc_shared_state_v3');
      localStorage.removeItem('homedoc_chat_state_v1');
      localStorage.removeItem('homedoc_pdf_annotations_v1');
      if (typeof indexedDB !== 'undefined') {
        indexedDB.deleteDatabase('homedoc_pdf_blobs_v1');
      }
    } catch {
      // Ignore storage deletion failures and reload anyway
    }
    window.location.reload();
  };

  // Global Chrome / Google-style navigation shortcuts:
  // Alt+T (new tab), Alt+W (close tab), Alt+H (Home), Alt+C (Calendar), Alt+A (Archive),
  // Alt+ArrowLeft (Back), Alt+1..9 (switch to tab 1..9)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === 't') {
        e.preventDefault();
        openNewTab('/');
      } else if (key === 'w') {
        e.preventDefault();
        closeTab();
      } else if (key === 'h') {
        e.preventDefault();
        navigateTo('/', 'Home', 'home');
      } else if (key === 'c') {
        e.preventDefault();
        navigateTo('/calendar', 'Calendario', 'calendar');
      } else if (key === 'a') {
        e.preventDefault();
        navigateTo('/archive', 'Archivio', 'library');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (/^[1-9]$/.test(key)) {
        const idx = parseInt(key, 10) - 1;
        const targetTab = tabs[idx];
        if (targetTab) {
          e.preventDefault();
          switchTab(targetTab.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeTab, goBack, navigateTo, openNewTab, switchTab, tabs]);

  const isCrowded = tabs.length >= 6;

  return (
    <header className="h-[48px] flex items-end justify-between px-2 shrink-0 select-none">
      {/* Fixed Left Logo "H" */}
      <button
        type="button"
        onClick={() => navigateTo('/', 'Home', 'home')}
        className="relative w-10 h-10 mb-1 rounded-[16px] flex items-center justify-center hover:bg-white/75 cursor-pointer shrink-0"
        title="Torna alla Home (Alt+H)"
        aria-label="Torna alla Home"
      >
        <span
          className="text-[22px] text-black leading-none"
          style={{ fontFamily: 'var(--font-logo)' }}
        >
          H
        </span>
        {christmasModeEnabled && (
          <svg
            viewBox="0 0 24 18"
            aria-hidden="true"
            className="pointer-events-none absolute -top-0.5 left-1.5 w-[17px] h-[13px] -rotate-12 drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]"
          >
            <path d="M3 13 C5 4, 13 1, 20 6 C17 6, 15 9, 16 13 Z" fill="#c92a2a" />
            <circle cx="20.5" cy="7" r="2.3" fill="#ffffff" />
            <rect x="2" y="11.5" width="15" height="3.8" rx="1.9" fill="#ffffff" stroke="#e4eae8" strokeWidth="0.6" />
          </svg>
        )}
      </button>

      {/* Elastic Chrome Tab Strip + Pinned "+" Button */}
      <div className="flex-1 flex items-end min-w-0 pr-2 h-full">
        <div
          ref={tablistRef}
          role="tablist"
          aria-label="Schede aperte"
          className="flex items-end min-w-0 h-full pl-3 pr-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
        {tabs.map((tab, index) => {
          const isActive = tab.id === activeTabId;
          const isHovered = tab.id === hoveredTabId;
          const isDragging = tab.id === draggingTabId;

          const nextTab = tabs[index + 1];
          const showRightDivider =
            Boolean(nextTab) &&
            !isActive &&
            !isHovered &&
            nextTab.id !== activeTabId &&
            nextTab.id !== hoveredTabId;

          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              draggable
              onDragStart={(e) => {
                e.stopPropagation();
                setDraggingTabId(tab.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData(TAB_DRAG_MIME, tab.id);
              }}
              onDragOver={(e) => {
                if (!draggingTabId) return;
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = 'move';
                if (draggingTabId !== tab.id) {
                  reorderTabs(draggingTabId, tab.id);
                }
              }}
              onDrop={(e) => {
                if (!draggingTabId) return;
                e.preventDefault();
                e.stopPropagation();
                setDraggingTabId(null);
              }}
              onDragEnd={(e) => {
                e.stopPropagation();
                setDraggingTabId(null);
              }}
              onMouseEnter={() => setHoveredTabId(tab.id)}
              onMouseLeave={() => setHoveredTabId((curr) => (curr === tab.id ? null : curr))}
              onMouseDown={(e) => {
                // Prevent middle-click browser auto-scroll
                if (e.button === 1) {
                  e.preventDefault();
                }
              }}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  e.stopPropagation();
                  closeTab(tab.id);
                }
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  switchTab(tab.id);
                } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  const delta = e.key === 'ArrowRight' ? 1 : -1;
                  const nextIdx = (index + delta + tabs.length) % tabs.length;
                  const targetTab = tabs[nextIdx];
                  if (targetTab) {
                    switchTab(targetTab.id);
                    const tabNodes =
                      tablistRef.current?.querySelectorAll<HTMLElement>('[role="tab"]');
                    tabNodes?.[nextIdx]?.focus();
                  }
                } else if (e.key === 'Delete') {
                  e.preventDefault();
                  closeTab(tab.id);
                }
              }}
              onClick={() => switchTab(tab.id)}
              title={tab.title}
              className={`group relative flex items-center gap-2 h-[40px] px-3 w-[220px] max-w-[220px] shrink ${
                isCrowded ? 'min-w-[110px]' : 'min-w-[96px]'
              } cursor-pointer transition-colors duration-150 ${
                isActive
                  ? `${artisticBackgroundEnabled ? 'bg-[#faf9f6]' : 'bg-white'} rounded-t-[14px] text-[#141414] z-10`
                  : 'rounded-t-[12px] text-[#191919]/70 hover:bg-black/5 hover:text-[#141414]'
              } ${isDragging ? 'opacity-65' : ''}`}
            >
              {/* Active Tab Concave Bottom Outer Curves */}
              {isActive && (
                <>
                  <ConcaveCorner side="left" artisticBg={artisticBackgroundEnabled} />
                  <ConcaveCorner side="right" artisticBg={artisticBackgroundEnabled} />
                </>
              )}

              {/* Favicon */}
              <TabFavicon icon={tab.icon} active={isActive} />

              {/* Truncated Title */}
              <span className="text-[14px] font-medium truncate flex-1 min-w-0">
                {tab.title}
              </span>

              {/* Close Button (×) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                onKeyDown={(e) => {
                  e.stopPropagation();
                }}
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[#55605b] hover:bg-black/10 hover:text-black transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? 'opacity-100'
                    : isCrowded
                      ? 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                      : 'opacity-70 group-hover:opacity-100 focus:opacity-100'
                }`}
                aria-label={`Chiudi scheda ${tab.title}`}
                title="Chiudi scheda (Alt+W)"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              {/* Vertical Separator between consecutive inactive tabs */}
              {showRightDivider && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-[1px] h-4 bg-black/15"
                />
              )}
            </div>
          );
        })}
        </div>

        {/* Pinned "+" New Tab Button right after last tab */}
        <button
          type="button"
          onClick={() => openNewTab('/')}
          className="w-8 h-8 mb-1 -ml-1 rounded-full flex items-center justify-center text-[#555] hover:bg-black/8 hover:text-black cursor-pointer shrink-0"
          title="Nuova scheda (Alt+T)"
          aria-label="Nuova scheda"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Fixed Right Utility Pill: Calendario, Archivio, Profilo (equidistant, identical 36x36px) */}
      <div className="inline-flex items-center gap-1.5 p-1 mb-1 rounded-full bg-white/85 border border-[#e3e7e5] shadow-[0_1px_4px_rgba(0,0,0,0.04)] shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('/calendar', 'Calendario', 'calendar')}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            location.pathname.startsWith('/calendar')
              ? 'bg-[#def0e5] text-[#0f6b52]'
              : 'bg-[#f2f4f3] text-[#3d4441] hover:bg-[#e6ece9]'
          }`}
          title="Calendario (Alt+C)"
          aria-label="Calendario"
        >
          <CalendarDays className="w-[18px] h-[18px]" strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => navigateTo('/archive', 'Archivio', 'library')}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            location.pathname.startsWith('/archive')
              ? 'bg-[#def0e5] text-[#0f6b52]'
              : 'bg-[#f2f4f3] text-[#3d4441] hover:bg-[#e6ece9]'
          }`}
          title="Archivio documenti (Alt+A)"
          aria-label="Archivio documenti"
        >
          <FolderOpen className="w-[18px] h-[18px]" strokeWidth={2} />
        </button>

        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="w-9 h-9 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            title="Profilo utente"
            aria-label="Profilo utente"
            aria-expanded={profileOpen}
            aria-haspopup="dialog"
          >
            <User className="w-[18px] h-[18px]" strokeWidth={2} />
          </button>

          {profileOpen && (
            <div
              role="dialog"
              aria-label="Profilo utente"
              className="absolute right-0 top-12 z-50 w-[300px] max-w-[calc(100vw-2rem)] bg-white rounded-[18px] border border-[#dce4df] shadow-[0_16px_42px_rgba(0,0,0,0.14)] p-4 space-y-3.5 animate-modal-in select-text"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#0f6b52] text-white font-semibold text-[15px] flex items-center justify-center shrink-0">
                  CC
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[#141414] leading-tight">
                    Chiara Conti
                  </p>
                  <p className="text-[12px] text-[#5e6663] truncate">
                    CF: CNTCHR91E54A944K
                  </p>
                  <p className="text-[12px] text-[#5e6663] truncate">
                    chiara.conti@email.it
                  </p>
                </div>
              </div>

              <div className="border-t border-[#eef1f0] pt-3 space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#5e6663]">
                  Immobili gestiti (2)
                </p>
                <div className="space-y-1.5">
                  <div className="flex items-start gap-2 rounded-[12px] bg-[#f7faf8] border border-[#e6ede9] px-3 py-2">
                    <MapPin className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#141414] leading-snug">
                        Via dei Colli 27, Bologna
                      </p>
                      <p className="text-[12px] text-[#5e6663]">Abitazione principale</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 rounded-[12px] bg-[#f7faf8] border border-[#e6ede9] px-3 py-2">
                    <MapPin className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#141414] leading-snug">
                        Via Antonio Gramsci 114, Milano
                      </p>
                      <p className="text-[12px] text-[#5e6663]">Locazione</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#eef1f0] pt-3 space-y-1.5">
                <button
                  type="button"
                  onClick={handleResetDemoData}
                  className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-[12px] bg-[#f5f7f6] hover:bg-[#edf5f1] border border-[#dce3df] hover:border-[#0f6b52]/40 text-[13px] font-semibold text-[#1c1c1c] hover:text-[#0f6b52] cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ripristina dati demo</span>
                </button>
                <p className="text-[12px] text-[#5e6663] text-center leading-snug">
                  Ripristina i 15 documenti, le cartelle e gli eventi iniziali
                </p>
              </div>

              <div className="border-t border-[#eef1f0] pt-3">
                <div className="flex items-center justify-between gap-3 rounded-[12px] bg-[#f7faf8] border border-[#e6ede9] px-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-4 h-4 text-[#0f6b52] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#141414] leading-tight">
                        Sfondo artistico
                      </p>
                      <p className="text-[11.5px] text-[#5e6663] leading-tight mt-0.5">
                        {artisticBackgroundEnabled ? 'Attivo' : 'Disattivo (sfondo bianco)'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={artisticBackgroundEnabled}
                    aria-label="Attiva o disattiva sfondo artistico"
                    onClick={toggleArtisticBackground}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                      artisticBackgroundEnabled
                        ? 'bg-[#0f6b52] border-[#0f6b52]'
                        : 'bg-[#d5ddda] border-[#c4ceca]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                        artisticBackgroundEnabled ? 'translate-x-[22px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                </div>

                {/* Modalità natalizia toggle */}
                <div
                  className={`mt-2 flex items-center justify-between gap-3 rounded-[12px] border px-3 py-2.5 transition-colors ${
                    christmasModeEnabled
                      ? 'bg-[#fdf5f5] border-[#f0d2d2]'
                      : 'bg-[#f7faf8] border-[#e6ede9]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Snowflake
                      className={`w-4 h-4 shrink-0 transition-transform duration-300 ${
                        christmasModeEnabled ? 'text-[#c92a2a] rotate-45' : 'text-[#0f6b52]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#141414] leading-tight">
                        Modalità natalizia
                      </p>
                      <p className="text-[11.5px] text-[#5e6663] leading-tight mt-0.5">
                        {christmasModeEnabled ? 'Neve, luci e dettagli festivi' : 'Disattiva'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    data-christmas-toggle="true"
                    aria-checked={christmasModeEnabled}
                    aria-label="Attiva o disattiva modalità natalizia"
                    onClick={toggleChristmasMode}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                      christmasModeEnabled
                        ? 'bg-[#c92a2a] border-[#c92a2a]'
                        : 'bg-[#d5ddda] border-[#c4ceca]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                        christmasModeEnabled ? 'translate-x-[22px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
