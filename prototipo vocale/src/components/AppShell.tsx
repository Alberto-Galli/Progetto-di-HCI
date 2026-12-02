import React from 'react';
import { useLocation } from 'react-router-dom';
import {
  Home,
  LayoutGrid,
  Calendar,
  FileText,
  Upload,
  AudioLines,
  Plus,
  X,
  Inbox,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { AppTab } from '../types/app';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { NewEventModal } from './NewEventModal';
import { FilePickerModal } from './FilePickerModal';
import { AgentStatusBadge } from './AgentStatusBadge';
import { AgentDebugDrawer } from './AgentDebugDrawer';
import { ToastContainer } from './ToastContainer';
import { GlobalDropOverlay } from './GlobalDropOverlay';

function TabIcon({ icon, active }: { icon: AppTab['icon']; active: boolean }) {
  const cls = active ? 'w-4 h-4 text-[#28b28d]' : 'w-4 h-4 text-[#616161]';
  switch (icon) {
    case 'home':
      return <Home className={cls} />;
    case 'library':
      return <LayoutGrid className={cls} />;
    case 'calendar':
      return <Calendar className={cls} />;
    case 'upload':
      return <Upload className={cls} />;
    case 'voice':
      return <AudioLines className={cls} />;
    case 'chat':
    default:
      return <FileText className={cls} />;
  }
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const { tabs, activeTabId, navigateTo, closeTab, openNewTab, showToast } = useAppState();

  return (
    <div className="min-h-screen bg-[#f5f5f5] flex flex-col p-2 select-none">
      {/* Top Browser-Style Tab Chrome */}
      <header className="h-[52px] flex items-end justify-between px-2 shrink-0">
        <div className="flex items-end gap-1 min-w-0 overflow-x-auto">
          {/* Logo H */}
          <button
            type="button"
            onClick={() => navigateTo('/', 'Home', 'home')}
            className="w-10 h-10 mb-1 rounded-[16px] flex items-center justify-center hover:bg-white/70 transition-colors cursor-pointer shrink-0"
            title="Torna alla Home"
          >
            <span
              className="text-[22px] text-black leading-none"
              style={{ fontFamily: 'var(--font-logo)' }}
            >
              H
            </span>
          </button>

          {/* Open Tabs */}
          <div className="flex items-end gap-0.5 ml-1">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTabId || location.pathname === tab.path;
              return (
                <div
                  key={tab.id}
                  onClick={() => navigateTo(tab.path, tab.title, tab.icon)}
                  className={`group relative flex items-center gap-2 h-[44px] pl-3.5 pr-2 cursor-pointer transition-colors max-w-[240px] ${
                    isActive
                      ? 'bg-white rounded-t-[20px] text-[#191919] shadow-[0_-1px_4px_rgba(0,0,0,0.03)]'
                      : 'rounded-t-[16px] text-[#191919]/60 hover:bg-white/50 hover:text-[#191919]'
                  }`}
                >
                  <span className="shrink-0 flex items-center justify-center w-6 h-6 rounded-full">
                    <TabIcon icon={tab.icon} active={isActive} />
                  </span>
                  <span className="text-[15px] font-normal truncate min-w-[72px]">
                    {tab.title}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.id);
                    }}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[#616161] hover:bg-[#eaeaea] hover:text-black transition-colors cursor-pointer shrink-0"
                    aria-label={`Chiudi scheda ${tab.title}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}

            {/* Add New Tab (+) */}
            <button
              type="button"
              onClick={openNewTab}
              className="w-8 h-8 mb-1.5 ml-1 rounded-full flex items-center justify-center text-[#616161] hover:bg-white hover:text-black transition-colors cursor-pointer shrink-0"
              title="Nuova scheda"
              aria-label="Nuova scheda"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Utility Icons */}
        <div className="flex items-center gap-2 mb-1.5 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('/library', 'Library', 'library')}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              location.pathname === '/library'
                ? 'bg-white text-[#0f6b52] shadow-xs'
                : 'text-[#191919] hover:bg-white/80'
            }`}
            title="Apri la libreria"
            aria-label="Apri la libreria"
          >
            <LayoutGrid className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => navigateTo('/calendario', 'Calendario', 'calendar')}
            className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              location.pathname === '/calendario'
                ? 'bg-white text-[#0f6b52] shadow-xs'
                : 'text-[#191919] hover:bg-white/80'
            }`}
            title="Calendario e notifiche"
            aria-label="Calendario e notifiche"
          >
            <Inbox className="w-[18px] h-[18px]" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#13a10e] ring-2 ring-[#f5f5f5]" />
          </button>

          <button
            type="button"
            onClick={() =>
              showToast('Profilo Marco · Impostazioni non ancora attive nel prototipo', 'info')
            }
            className="w-8 h-8 rounded-full bg-[#89f58b] text-[#005601] flex items-center justify-center text-[15px] font-medium cursor-pointer hover:brightness-95 transition"
            title="Profilo utente"
          >
            M
          </button>
        </div>
      </header>

      {/* Main White Rounded Surface with Route Transition */}
      <main className="flex-1 bg-white rounded-[28px] relative flex flex-col overflow-hidden shadow-[0_1px_6px_rgba(0,0,0,0.03)] select-text">
        <div
          key={location.pathname}
          className="flex-1 flex flex-col min-h-0 animate-page-enter"
        >
          {children}
        </div>
      </main>

      {/* Global Modals, Toasts & Agentic Overlays */}
      <DocumentPreviewModal />
      <NewEventModal />
      <FilePickerModal />
      <ToastContainer />
      <GlobalDropOverlay />
      <AgentStatusBadge />
      <AgentDebugDrawer />
    </div>
  );
};
