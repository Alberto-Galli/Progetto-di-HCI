import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { ChromeTabBar } from './ChromeTabBar';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { NewEventModal } from './NewEventModal';
import { FilePickerModal } from './FilePickerModal';
import { AgentDebugDrawer } from './AgentDebugDrawer';
import { ToastContainer } from './ToastContainer';
import { UndoToast } from './UndoToast';
import { GlobalDropOverlay } from './GlobalDropOverlay';
import { ShareDocumentModal } from './ShareDocumentModal';
import { VoiceCaptionsOverlay } from './VoiceCaptionsOverlay';
import { AbstractArtBackdrop } from './AbstractArtBackdrop';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const { activeTabId, documents, folders } = useAppState();

  const pageAnimationKey = location.pathname.startsWith('/archive')
    ? '/archive'
    : location.pathname.startsWith('/calendar')
      ? '/calendar'
      : location.pathname;
  const tabScopedPageKey = `${activeTabId}:${pageAnimationKey}`;

  const disableEnterAnimation = location.pathname === '/chat/demo';

  // Keep browser tab title synchronized with the active SPA route (WCAG 2.4.2)
  useEffect(() => {
    const path = location.pathname;
    let title = 'Housedoc · La cura giusta per la tua casa';

    if (path === '/') {
      title = 'Home · Housedoc';
    } else if (path === '/archive') {
      title = 'Archivio · Housedoc';
    } else if (path.startsWith('/archive/folder/')) {
      const folderId = path.slice('/archive/folder/'.length);
      const folder = folders.find((f) => f.id === folderId);
      title = folder ? `${folder.name} · Archivio · Housedoc` : 'Archivio · Housedoc';
    } else if (path.startsWith('/archive/document/') || path.startsWith('/document/')) {
      const docId = path.startsWith('/archive/document/')
        ? path.slice('/archive/document/'.length)
        : path.slice('/document/'.length);
      const doc = documents.find((d) => d.id === docId);
      title = doc ? `${doc.name} · Housedoc` : 'Documento · Housedoc';
    } else if (path === '/calendar') {
      title = 'Calendario · Housedoc';
    } else if (path === '/calendar/new') {
      title = 'Nuovo evento · Calendario · Housedoc';
    } else if (path === '/chat/cronologia') {
      title = 'Cronologia chat · Housedoc';
    } else if (path === '/chat/demo') {
      title = 'Chat demo · Housedoc';
    } else if (path.startsWith('/chat/doc/')) {
      const docId = path.slice('/chat/doc/'.length);
      const doc = documents.find((d) => d.id === docId);
      title = doc ? `Chat · ${doc.name} · Housedoc` : 'Chat documento · Housedoc';
    } else if (path.startsWith('/chat/')) {
      title = 'Chat · Housedoc';
    } else if (path === '/voce-live' || path === '/voce') {
      title = 'Voce live · Housedoc';
    } else if (path === '/carica') {
      title = 'Carica documento · Housedoc';
    }

    document.title = title;
  }, [location.pathname, documents, folders]);

  return (
    <div className="h-screen overflow-hidden bg-[#edf1ee] flex flex-col px-2 pb-2 pt-1 select-none">
      {/* Google Chrome-Style Tab Bar */}
      <ChromeTabBar />

      {/* Main Warm Alabaster Rounded Surface with Abstract Artistic Backdrop */}
      <main className="flex-1 min-h-0 bg-[#faf9f6] rounded-[24px] relative flex flex-col overflow-hidden shadow-[0_2px_10px_rgba(15,107,82,0.04)] select-text">
        <AbstractArtBackdrop />
        <div
          key={tabScopedPageKey}
          className={`relative z-10 flex-1 h-full min-h-0 flex flex-col overflow-hidden ${
            disableEnterAnimation ? '' : 'animate-page-enter'
          }`}
        >
          {children}
        </div>
      </main>

      {/* Global Modals, Toasts & Agentic Overlays */}
      <DocumentPreviewModal />
      <NewEventModal />
      <FilePickerModal />
      <ShareDocumentModal />
      <ToastContainer />
      <UndoToast />
      <GlobalDropOverlay />
      <VoiceCaptionsOverlay />
      <AgentDebugDrawer />
    </div>
  );
};
