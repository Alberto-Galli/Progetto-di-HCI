import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Star,
  MessageSquare,
  MessageSquarePlus,
  AlertTriangle,
  Eye,
  FileText,
  ExternalLink,
  Calendar,
  Clock,
  Share2,
  Printer,
  Volume2,
  VolumeX,
  Building2,
  MoreVertical,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { DocumentTypeIcon } from './DocumentTypeIcon';
import { HoldToDeleteButton } from './HoldToDeleteButton';

function formatItalianDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export const DocumentPreviewModal: React.FC = () => {
  const {
    documents,
    chatSources,
    documentChatSources,
    chatHistory,
    documentChatThreads,
    selectedDocumentId,
    closeDocumentModal,
    toggleFavoriteDocument,
    deleteDocuments,
    openShareModal,
    openDocumentChat,
    triggerPrintDocument,
  } = useAppState();

  const doc =
    documents.find((d) => d.id === selectedDocumentId) ??
    Object.values(chatSources)
      .flat()
      .find((s) => s.id === selectedDocumentId)?.transientDoc ??
    Object.values(documentChatSources)
      .flat()
      .find((s) => s.id === selectedDocumentId)?.transientDoc ??
    chatHistory
      .flatMap((h) => h.sources)
      .find((s) => s.id === selectedDocumentId)?.transientDoc;
  const { isTtsSpeaking, ttsSourceId, speakText, stopSpeaking } = useVoiceAgentContext();

  const [viewMode, setViewMode] = useState<'overview' | 'full'>('overview');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const docTtsId = doc ? `doc-preview-${doc.id}` : '';
  const isReadingDoc = Boolean(doc) && isTtsSpeaking && ttsSourceId === docTtsId;

  // Reset view mode & menu when opening a different document
  useEffect(() => {
    setViewMode('overview');
    setMoreMenuOpen(false);
  }, [doc?.id]);

  // Stop TTS automatically whenever the modal closes or switches document
  useEffect(() => {
    return () => {
      if (isReadingDoc) {
        stopSpeaking();
      }
    };
  }, [isReadingDoc, stopSpeaking]);

  const handleClose = useCallback(() => {
    setMoreMenuOpen(false);
    if (isReadingDoc) {
      stopSpeaking();
    }
    closeDocumentModal();
  }, [closeDocumentModal, isReadingDoc, stopSpeaking]);

  // Close "..." popover on outside click (no full-screen overlay)
  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (!moreMenuRef.current?.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [moreMenuOpen]);

  // Close menu first, then modal on Escape
  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (moreMenuOpen) {
          setMoreMenuOpen(false);
        } else {
          handleClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, moreMenuOpen, handleClose]);

  if (!doc) return null;

  const existingDocChatCount = documentChatThreads[doc.id]?.length ?? 0;

  const handleToggleSpeakDoc = () => {
    if (isReadingDoc) {
      stopSpeaking();
      return;
    }
    const textToRead = [
      `Documento ${doc.name}.`,
      doc.summary || doc.excerptBody,
      doc.highlightedClause ? `Passaggio evidenziato: ${doc.highlightedClause}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    speakText(textToRead, docTtsId);
  };

  const hasLocalFile = Boolean(doc.fileUrl);
  const isPdf = doc.format === 'PDF' || doc.mimeType === 'application/pdf';
  const isImage =
    doc.format === 'PNG' ||
    doc.format === 'JPEG' ||
    doc.format === 'WEBP' ||
    Boolean(doc.mimeType?.startsWith('image/'));
  const isTxt = doc.format === 'TXT' || doc.mimeType === 'text/plain';

  const archivedLabel = formatItalianDate(doc.archivedAt);
  const expiryLabel = formatItalianDate(doc.expirationDate ?? doc.expiryDate);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-[880px] min-h-[min(76vh,700px)] max-h-[92vh] bg-white border border-[#e3e8e6] rounded-[28px] shadow-[0px_20px_72px_0px_rgba(0,0,0,0.18)] overflow-hidden animate-modal-in flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-[#edf0ef] shrink-0 space-y-3 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left: File-type Icon + Title */}
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <DocumentTypeIcon doc={doc} size="md" />
              <div className="min-w-0">
                <h3 className="text-[18px] font-semibold text-[#141414] truncate" title={doc.name}>
                  {doc.name}
                </h3>
                <p className="text-[12.5px] text-[#6b7270] truncate">
                  {doc.format} · {doc.size} · {doc.category || doc.property}
                </p>
              </div>
            </div>

            {/* Right: Ascolta + Favorite + "..." Dropdown (Condividi, Stampa) + Close */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Ascolta (TTS via VoiceAgentContext) */}
              <button
                type="button"
                onClick={handleToggleSpeakDoc}
                className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                  isReadingDoc
                    ? 'bg-[#0f6b52] text-white shadow-xs'
                    : 'bg-[#edf5f1] hover:bg-[#def0e5] text-[#0f6b52]'
                }`}
                title={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta il documento'}
                aria-label={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta il documento'}
                aria-pressed={isReadingDoc}
              >
                {isReadingDoc ? (
                  <>
                    <VolumeX className="w-4 h-4" />
                    <span>Ferma</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>Ascolta</span>
                  </>
                )}
              </button>

              {/* Favorite Star */}
              <button
                type="button"
                onClick={() => toggleFavoriteDocument(doc.id)}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  doc.isFavorite
                    ? 'bg-[#fff5d6] text-[#d98a00]'
                    : 'bg-[#f4f6f5] text-[#737b78] hover:bg-[#e8eeeb]'
                }`}
                title={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
                aria-label={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
              >
                <Star className={`w-4 h-4 ${doc.isFavorite ? 'fill-current' : ''}`} />
              </button>

              {/* "..." Dropdown Menu (Condividi, Stampa) */}
              <div ref={moreMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    moreMenuOpen
                      ? 'bg-[#e3e9e6] text-[#141414]'
                      : 'bg-[#f4f6f5] hover:bg-[#e8eeeb] text-[#4a524f]'
                  }`}
                  title="Altre opzioni"
                  aria-label="Altre opzioni"
                  aria-expanded={moreMenuOpen}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {moreMenuOpen && (
                  <div className="absolute right-0 top-11 z-40 w-[176px] bg-white rounded-[16px] border border-[#e3e8e6] shadow-[0_14px_38px_rgba(0,0,0,0.14)] p-1.5 space-y-0.5 animate-modal-in">
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        openShareModal([doc.id]);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] font-medium text-[#1c1c1c] hover:bg-[#f4f7f6] cursor-pointer text-left"
                    >
                      <Share2 className="w-4 h-4 text-[#0f6b52] shrink-0" />
                      <span>Condividi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        triggerPrintDocument(doc.id);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] font-medium text-[#1c1c1c] hover:bg-[#f4f7f6] cursor-pointer text-left"
                    >
                      <Printer className="w-4 h-4 text-[#0f6b52] shrink-0" />
                      <span>Stampa</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Close */}
              <button
                type="button"
                onClick={handleClose}
                className="w-9 h-9 rounded-full bg-[#f4f6f5] hover:bg-[#e8eeeb] flex items-center justify-center text-[#141414] cursor-pointer"
                aria-label="Chiudi anteprima"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Internal View Mode Switch: Overview vs Documento completo */}
          <div className="flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Modalità di visualizzazione documento"
              className="inline-flex items-center bg-[#f3f6f5] rounded-full p-1 border border-[#e5eae8]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'overview'}
                onClick={() => setViewMode('overview')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                  viewMode === 'overview'
                    ? 'bg-white text-[#0f6b52] shadow-2xs'
                    : 'text-[#616966] hover:text-[#141414]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Overview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'full'}
                onClick={() => setViewMode('full')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                  viewMode === 'full'
                    ? 'bg-white text-[#0f6b52] shadow-2xs'
                    : 'text-[#616966] hover:text-[#141414]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Documento completo
              </button>
            </div>

            {hasLocalFile && (
              <a
                href={doc.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0f6b52] hover:underline"
              >
                Apri in nuova scheda
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 bg-[#f6f8f7] flex-1 overflow-y-auto">
          {viewMode === 'overview' ? (
            /* OVERVIEW MODE: Metadata, Expiry, Summary & Key Highlights */
            <div className="space-y-4 max-w-[780px] mx-auto min-h-full flex flex-col">
              {/* Essential Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-[18px] border border-[#e7ecea] p-3.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#edf5f1] flex items-center justify-center text-[#0f6b52] shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7c8582]">
                      Categoria / Immobile
                    </p>
                    <p className="text-[13.5px] font-semibold text-[#141414] truncate">
                      {doc.category || doc.property}
                    </p>
                  </div>
                </div>

                <div className="bg-white rounded-[18px] border border-[#e7ecea] p-3.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#f3f5f4] flex items-center justify-center text-[#505855] shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7c8582]">
                      Archiviato il
                    </p>
                    <p className="text-[13.5px] font-semibold text-[#141414] truncate">
                      {archivedLabel || doc.updatedAt}
                    </p>
                  </div>
                </div>

                <div className="bg-white rounded-[18px] border border-[#e7ecea] p-3.5 flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      expiryLabel ? 'bg-[#fff5d6] text-[#8a6100]' : 'bg-[#f3f5f4] text-[#7c8582]'
                    }`}
                  >
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7c8582]">
                      Scadenza
                    </p>
                    <p className="text-[13.5px] font-semibold text-[#141414] truncate">
                      {expiryLabel || 'Nessuna scadenza'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Summary & Key Points Card (No OCR badge, no "Apri documento completo" link) */}
              <div className="bg-white rounded-[22px] border border-[#e7ecea] p-6 shadow-2xs space-y-4 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#f0f3f2]">
                  <span className="text-[12px] font-semibold tracking-wider uppercase text-[#6b7270]">
                    Panoramica e punti chiave
                  </span>
                  {doc.status === 'issue' && (
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1 rounded-full bg-[#fff2c9] text-[#8a5b00]">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Anomalie rilevate
                    </span>
                  )}
                </div>

                <h4 className="text-[19px] font-semibold text-[#141414]">{doc.excerptTitle}</h4>

                <p className="text-[15px] leading-[1.7] text-[#333333] whitespace-pre-line">
                  {doc.summary || doc.excerptBody}
                </p>

                {doc.highlightedClause && (
                  <div className="bg-[#fff9e2] border-l-4 border-[#e0a800] rounded-r-[12px] p-4">
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#8a5b00] mb-1">
                      Passaggio evidenziato
                    </p>
                    <p className="text-[14px] text-[#1f1f1f] font-medium leading-relaxed">
                      {doc.highlightedClause}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* FULL DOCUMENT MODE */
            <div className="bg-white rounded-[20px] border border-[#e3e8e6] overflow-hidden shadow-xs h-full min-h-[420px] flex flex-col">
              {hasLocalFile && isPdf ? (
                <iframe
                  src={doc.fileUrl}
                  title={doc.name}
                  className="w-full border-0 flex-1 h-[58vh] min-h-[420px]"
                />
              ) : hasLocalFile && isImage ? (
                <div className="p-6 flex items-center justify-center bg-[#fafafa] flex-1">
                  <img
                    src={doc.fileUrl}
                    alt={doc.name}
                    className="max-w-full max-h-[58vh] object-contain rounded-[12px]"
                  />
                </div>
              ) : hasLocalFile && isTxt ? (
                <pre className="p-6 text-[14px] leading-relaxed text-[#1f1f1f] whitespace-pre-wrap font-mono overflow-y-auto flex-1">
                  {doc.extractedText || doc.excerptBody}
                </pre>
              ) : (
                /* Full formatted document sheet */
                <div className="p-7 sm:p-10 max-w-[740px] mx-auto w-full space-y-6">
                  <div className="border-b border-[#ecefef] pb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#7c8582]">
                        Contenuto completo · {doc.format}
                      </p>
                      <h4 className="text-[22px] font-semibold text-[#141414] mt-1">
                        {doc.excerptTitle}
                      </h4>
                    </div>
                    <span className="text-[12.5px] text-[#6b7270]">
                      Aggiornato: {doc.updatedAt}
                    </span>
                  </div>

                  <div className="space-y-4 text-[15.5px] leading-[1.8] text-[#222222] whitespace-pre-line">
                    <p>{doc.extractedText || doc.excerptBody}</p>
                    {doc.summary && doc.summary !== doc.excerptBody && (
                      <div className="rounded-2xl bg-[#f7faf8] border border-[#e3ece7] p-4 text-[14.5px] text-[#333]">
                        <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#0f6b52] mb-1">
                          Sintesi estratta
                        </p>
                        <p>{doc.summary}</p>
                      </div>
                    )}
                    {doc.highlightedClause && (
                      <div className="bg-[#fff9e2] border-l-4 border-[#e0a800] rounded-r-[12px] p-4 text-[14.5px]">
                        <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#8a5b00] mb-1">
                          Clausola / Nota evidenziata
                        </p>
                        <p className="font-medium text-[#1f1f1f]">{doc.highlightedClause}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer: Left Hold-to-Delete (3s) · Right Chat CTA */}
        <div className="px-6 py-3.5 bg-white border-t border-[#edf0ef] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <HoldToDeleteButton
            variant="modal"
            durationMs={3000}
            idleLabel="Elimina documento (tieni 3s)"
            ariaLabel={`Tieni premuto 3 secondi per eliminare ${doc.name}`}
            onComplete={() => {
              if (isReadingDoc) stopSpeaking();
              deleteDocuments([doc.id]);
              closeDocumentModal();
            }}
          />

          <div className="flex items-center gap-2 shrink-0">
            {existingDocChatCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  openDocumentChat(doc.id, { fresh: true });
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#f4f6f5] hover:bg-[#e8eeeb] text-[#141414] text-[13px] font-semibold cursor-pointer"
                title="Apri una nuova chat vuota su questo documento"
              >
                <MessageSquarePlus className="w-4 h-4 text-[#0f6b52]" />
                Nuova chat
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                handleClose();
                openDocumentChat(doc.id);
              }}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
            >
              {existingDocChatCount > 0 ? (
                <>
                  <MessageSquare className="w-4 h-4" />
                  Continua chat ({existingDocChatCount})
                </>
              ) : (
                <>
                  <MessageSquarePlus className="w-4 h-4" />
                  Chiedi ad House
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
