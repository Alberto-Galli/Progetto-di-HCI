import React, { useEffect, useState } from 'react';
import {
  X,
  Play,
  Copy,
  Check,
  Trash2,
  Terminal,
  Braces,
  History,
  Wrench,
  Radio,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { AgentStatus, LiveConnectionState, LiveEventKind } from '../types/app';

type DrawerTab = 'live' | 'tools' | 'context' | 'history';

const AGENT_STATUSES: AgentStatus[] = ['idle', 'listening', 'thinking', 'acting', 'speaking'];

const CONNECTION_BADGE: Record<LiveConnectionState, { label: string; cls: string }> = {
  disconnected: { label: 'Disconnesso', cls: 'bg-white/10 text-white/70' },
  connecting: { label: 'Connessione...', cls: 'bg-amber-500/20 text-amber-300' },
  connected: { label: 'WS Connesso', cls: 'bg-[#13a10e]/25 text-[#86efac]' },
  error: { label: 'Errore WS', cls: 'bg-red-500/25 text-red-300' },
};

const EVENT_KIND_BADGE: Record<LiveEventKind, string> = {
  connection: 'bg-sky-500/20 text-sky-300',
  audio: 'bg-purple-500/20 text-purple-300',
  context: 'bg-white/10 text-white/70',
  tool: 'bg-[#28b28d]/25 text-[#5eead4]',
  interrupted: 'bg-amber-500/25 text-amber-300',
  error: 'bg-red-500/25 text-red-300',
  text: 'bg-emerald-500/25 text-emerald-300',
};

export const AgentDebugDrawer: React.FC = () => {
  const {
    isDebugDrawerOpen,
    toggleDebugDrawer,
    setDebugDrawerOpen,
    agentStatus,
    setAgentStatus,
    agentTools,
    executeAgentTool,
    getAgentContextSnapshot,
    toolHistory,
    clearToolHistory,
    liveConnectionState,
    liveError,
    liveEvents,
    clearLiveEvents,
    wakeWordState,
    isMicGated,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<DrawerTab>('live');
  const [copied, setCopied] = useState(false);

  // Global keyboard shortcut: Ctrl+Shift+D
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        toggleDebugDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleDebugDrawer]);

  if (!isDebugDrawerOpen) return null;

  const snapshot = getAgentContextSnapshot();
  const snapshotJson = JSON.stringify(snapshot, null, 2);
  const wsBadge = CONNECTION_BADGE[liveConnectionState];

  const handleCopySnapshot = async () => {
    try {
      await navigator.clipboard.writeText(snapshotJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable
    }
  };

  return (
    <aside
      className="fixed top-2 right-2 bottom-2 z-50 w-full max-w-[470px] bg-[#111315] text-[#f3f4f6] rounded-[24px] border border-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden animate-drawer-in"
      aria-label="Agent Debug Drawer"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-[10px] bg-[#28b28d]/20 text-[#28b28d] flex items-center justify-center shrink-0">
            <Terminal className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold leading-tight truncate">
                Agent Debug Panel
              </h2>
              <span className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${wsBadge.cls}`}>
                {wsBadge.label}
              </span>
            </div>
            <p className="text-[11px] text-white/55">
              Gemini Live · Wake-word «House»: <span className="text-[#5eead4]">{wakeWordState}</span> · Ctrl+Shift+D
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDebugDrawerOpen(false)}
          className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer shrink-0"
          aria-label="Chiudi debug drawer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Error Strip */}
      {liveError && (
        <div className="px-5 py-2 bg-red-500/15 border-b border-red-500/25 text-[11.5px] text-red-200">
          {liveError}
        </div>
      )}

      {/* Quick Agent Status Switcher + Mic Gate Status */}
      <div className="px-5 py-3 border-b border-white/10 bg-white/[0.02] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-wider text-white/45">
            Stato agente (agentStatus)
          </p>
          <span
            className={`text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full ${
              liveConnectionState !== 'connected'
                ? 'bg-white/10 text-white/55'
                : isMicGated
                  ? 'bg-amber-500/25 text-amber-300'
                  : 'bg-[#13a10e]/25 text-[#86efac]'
            }`}
          >
            {liveConnectionState !== 'connected'
              ? 'Mic → Gemini: OFF'
              : isMicGated
                ? 'Mic → Gemini: PAUSA (gated)'
                : 'Mic → Gemini: ATTIVO'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {AGENT_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setAgentStatus(st)}
              className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                agentStatus === st
                  ? 'bg-[#28b28d] text-white'
                  : 'bg-white/5 text-white/70 hover:bg-white/10'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-white/10 text-[12px] font-medium">
        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'live'
              ? 'border-[#28b28d] text-white'
              : 'border-transparent text-white/55 hover:text-white'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          Live ({liveEvents.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tools')}
          className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'tools'
              ? 'border-[#28b28d] text-white'
              : 'border-transparent text-white/55 hover:text-white'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          Tools ({agentTools.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('context')}
          className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'context'
              ? 'border-[#28b28d] text-white'
              : 'border-transparent text-white/55 hover:text-white'
          }`}
        >
          <Braces className="w-3.5 h-3.5" />
          Context
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`py-2.5 flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'history'
              ? 'border-[#28b28d] text-white'
              : 'border-transparent text-white/55 hover:text-white'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Log ({toolHistory.length})
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {activeTab === 'live' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] text-white/60">Eventi Live API in tempo reale</span>
              {liveEvents.length > 0 && (
                <button
                  type="button"
                  onClick={clearLiveEvents}
                  className="inline-flex items-center gap-1 text-[11.5px] text-white/60 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Svuota
                </button>
              )}
            </div>

            {liveEvents.length === 0 ? (
              <p className="text-[12.5px] text-white/45 py-8 text-center">
                Nessun evento Live API registrato. Clicca il microfono nel badge in basso a destra
                per avviare la sessione vocale.
              </p>
            ) : (
              liveEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-[12px] bg-white/[0.04] border border-white/10 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full ${EVENT_KIND_BADGE[ev.kind]}`}
                    >
                      {ev.kind}
                    </span>
                    <span className="text-[10.5px] font-mono text-white/45">{ev.timestamp}</span>
                  </div>
                  <p className="text-[12px] text-white/90">{ev.summary}</p>
                  {ev.detail && (
                    <pre className="text-[10.5px] font-mono text-white/55 bg-black/35 rounded-[6px] px-2 py-1 overflow-x-auto whitespace-pre-wrap break-all">
                      {ev.detail}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'tools' && (
          <div className="space-y-2.5">
            {agentTools.map((tool) => (
              <div
                key={tool.name}
                className="rounded-[14px] bg-white/[0.04] border border-white/10 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[12.5px] font-semibold text-[#5eead4] truncate">
                      {tool.name}
                    </p>
                    <p className="text-[11.5px] text-white/65 leading-snug mt-0.5">
                      {tool.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => executeAgentTool(tool.name, tool.sampleArgs)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#28b28d] hover:bg-[#219b7a] text-white text-[11.5px] font-semibold transition-colors cursor-pointer shrink-0"
                    title="Esegui tool con parametri di esempio"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Run
                  </button>
                </div>

                {Object.keys(tool.sampleArgs).length > 0 && (
                  <pre className="text-[10.5px] font-mono text-white/55 bg-black/35 rounded-[8px] px-2.5 py-1.5 overflow-x-auto">
                    {JSON.stringify(tool.sampleArgs)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'context' && (
          <div className="space-y-3">
            {/* Highlighted Screen & Visible Content Summary */}
            <div className="rounded-[12px] bg-[#28b28d]/10 border border-[#28b28d]/30 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5eead4]">
                  Schermata attiva
                </span>
                <span className="text-[10.5px] font-mono text-white/60">
                  {snapshot.currentRoute}
                </span>
              </div>
              <p className="text-[13px] font-semibold text-white">{snapshot.screenTitle}</p>
              <p className="text-[11px] text-white/65">{snapshot.currentDateTime}</p>
              <div className="pt-1.5">
                <p className="text-[10.5px] uppercase tracking-wider text-white/50 mb-1">
                  visibleContent
                </p>
                <pre className="text-[10.5px] font-mono leading-relaxed text-[#a7f3d0] bg-black/45 rounded-[8px] p-2.5 overflow-x-auto max-h-[180px]">
                  {JSON.stringify(snapshot.visibleContent, null, 2)}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11.5px] text-white/60 font-mono">
                getAgentContext() completo
              </span>
              <button
                type="button"
                onClick={handleCopySnapshot}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11.5px] text-white cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-[#5eead4]" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copiato' : 'Copia JSON'}
              </button>
            </div>
            <pre className="text-[11px] font-mono leading-relaxed text-[#d1fae5] bg-black/45 border border-white/10 rounded-[12px] p-3 overflow-x-auto">
              {snapshotJson}
            </pre>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] text-white/60">Ultime chiamate ai tool</span>
              {toolHistory.length > 0 && (
                <button
                  type="button"
                  onClick={clearToolHistory}
                  className="inline-flex items-center gap-1 text-[11.5px] text-white/60 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Svuota
                </button>
              )}
            </div>

            {toolHistory.length === 0 ? (
              <p className="text-[12.5px] text-white/45 py-8 text-center">
                Nessun tool ancora invocato. Usa la scheda <strong>Tools</strong> o parla con
                l’assistente per testarli.
              </p>
            ) : (
              toolHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-[12px] bg-white/[0.04] border border-white/10 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#5eead4]">
                      {entry.toolName}
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                        entry.result.ok
                          ? 'bg-[#13a10e]/25 text-[#86efac]'
                          : 'bg-red-500/25 text-red-300'
                      }`}
                    >
                      {entry.result.ok ? 'OK' : 'ERRORE'} · {entry.timestamp}
                    </span>
                  </div>
                  <p className="text-[12px] text-white/80">{entry.result.message}</p>
                  {Object.keys(entry.args).length > 0 && (
                    <pre className="text-[10.5px] font-mono text-white/50 bg-black/35 rounded-[6px] px-2 py-1 overflow-x-auto">
                      {JSON.stringify(entry.args)}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
