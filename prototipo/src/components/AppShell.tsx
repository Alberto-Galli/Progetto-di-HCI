import React from 'react';
import { useLocation } from 'react-router-dom';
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

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const pageAnimationKey = location.pathname.startsWith('/archive')
    ? '/archive'
    : location.pathname.startsWith('/calendar')
      ? '/calendar'
      : location.pathname;

  const disableEnterAnimation = location.pathname === '/chat/demo';

  return (
    <div className="h-screen overflow-hidden bg-[#f5f5f5] flex flex-col px-2 pb-2 pt-1 select-none">
      {/* Google Chrome-Style Tab Bar */}
      <ChromeTabBar />

      {/* Main White Rounded Surface seamlessly fused with active tab */}
      <main className="flex-1 min-h-0 bg-white rounded-[24px] relative flex flex-col overflow-hidden shadow-[0_1px_6px_rgba(0,0,0,0.03)] select-text">
        <div
          key={pageAnimationKey}
          className={`flex-1 h-full min-h-0 flex flex-col overflow-hidden ${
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
