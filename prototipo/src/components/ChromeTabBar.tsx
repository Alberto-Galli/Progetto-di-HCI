import React, { useEffect, useState } from 'react';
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
function ConcaveCorner({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-0 w-[12px] h-[12px] text-white ${
        side === 'left' ? '-left-[12px]' : '-right-[12px]'
      }`}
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
    navigateTo,
    switchTab,
    openNewTab,
    closeTab,
    reorderTabs,
    showToast,
  } = useAppState();

  const [hoveredTabId, setHoveredTabId] = useState<string | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);

  // Keyboard shortcuts: Alt+T (new tab), Alt+W (close active tab)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 't') {
        e.preventDefault();
        openNewTab('/');
      } else if (key === 'w') {
        e.preventDefault();
        closeTab();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeTab, openNewTab]);

  const isCrowded = tabs.length >= 6;

  return (
    <header className="h-[48px] flex items-end justify-between px-2 shrink-0 select-none">
      {/* Fixed Left Logo "H" */}
      <button
        type="button"
        onClick={() => navigateTo('/', 'Home', 'home')}
        className="w-10 h-10 mb-1 rounded-[16px] flex items-center justify-center hover:bg-white/75 cursor-pointer shrink-0"
        title="Torna alla Home"
        aria-label="Torna alla Home"
      >
        <span
          className="text-[22px] text-black leading-none"
          style={{ fontFamily: 'var(--font-logo)' }}
        >
          H
        </span>
      </button>

      {/* Elastic Chrome Tab Strip + Pinned "+" Button */}
      <div className="flex-1 flex items-end min-w-0 pl-3 pr-2 h-full">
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
              onClick={() => switchTab(tab.id)}
              title={tab.title}
              className={`group relative flex items-center gap-2 h-[40px] px-3 flex-1 max-w-[220px] min-w-[44px] cursor-pointer transition-colors duration-150 ${
                isActive
                  ? 'bg-white rounded-t-[14px] text-[#141414] z-10'
                  : 'rounded-t-[12px] text-[#191919]/70 hover:bg-black/5 hover:text-[#141414]'
              } ${isDragging ? 'opacity-65' : ''}`}
            >
              {/* Active Tab Concave Bottom Outer Curves */}
              {isActive && (
                <>
                  <ConcaveCorner side="left" />
                  <ConcaveCorner side="right" />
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
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[#616161] hover:bg-black/10 hover:text-black transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? 'opacity-100'
                    : isCrowded
                      ? 'opacity-0 group-hover:opacity-100'
                      : 'opacity-70 group-hover:opacity-100'
                }`}
                aria-label={`Chiudi scheda ${tab.title}`}
                title="Chiudi scheda (Alt+W)"
              >
                <X className="w-3 h-3" />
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

        {/* Pinned "+" New Tab Button right after last tab */}
        <button
          type="button"
          onClick={() => openNewTab('/')}
          className="w-8 h-8 mb-1 ml-1.5 rounded-full flex items-center justify-center text-[#555] hover:bg-black/8 hover:text-black cursor-pointer shrink-0"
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
          title="Calendario"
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
          title="Archivio documenti"
          aria-label="Archivio documenti"
        >
          <FolderOpen className="w-[18px] h-[18px]" strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() =>
            showToast('Profilo Marco · Impostazioni non ancora attive nel prototipo', 'info')
          }
          className="w-9 h-9 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          title="Profilo utente"
          aria-label="Profilo utente"
        >
          <User className="w-[18px] h-[18px]" strokeWidth={2} />
        </button>
      </div>
    </header>
  );
};
