import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppStateProvider } from './context/AppStateContext';
import { VoiceAgentProvider } from './context/VoiceAgentContext';
import { AppShell } from './components/AppShell';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { CalendarPage } from './pages/CalendarPage';
import { ChatFlowPage } from './pages/ChatFlowPage';
import { ChatHistoryPage } from './pages/ChatHistoryPage';
import { UploadPage } from './pages/UploadPage';
import { VoiceChatPage } from './pages/VoiceChatPage';
import { VoiceLivePage } from './pages/VoiceLivePage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppStateProvider>
        <VoiceAgentProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/calendario" element={<CalendarPage />} />
              <Route path="/carica" element={<UploadPage />} />
              <Route
                path="/chat/capire-contratto"
                element={<ChatFlowPage flowId="capire-contratto" />}
              />
              <Route
                path="/chat/trovare-informazione"
                element={<ChatFlowPage flowId="trovare-informazione" />}
              />
              <Route
                path="/chat/verificare-documenti"
                element={<ChatFlowPage flowId="verificare-documenti" />}
              />
              <Route path="/chat/cronologia" element={<ChatHistoryPage />} />
              <Route
                path="/chat/doc/:docId"
                element={<ChatFlowPage flowId="capire-contratto" />}
              />
              <Route path="/voce" element={<VoiceChatPage />} />
              <Route path="/voce-live" element={<VoiceLivePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppShell>
        </VoiceAgentProvider>
      </AppStateProvider>
    </BrowserRouter>
  );
};

export default App;
