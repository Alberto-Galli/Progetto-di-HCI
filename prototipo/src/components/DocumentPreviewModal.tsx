import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Star,
  MessageSquare,
  MessageSquarePlus,
  CheckCircle2,
  AlertTriangle,
  Eye,
  ExternalLink,
  Calendar,
  Share2,
  Printer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { TagPopover } from './TagPopover';

export const DocumentPreviewModal: React.FC = () => {
  const {
    documents,
    documentChatThreads,
    tags,
    selectedDocumentId,
    closeDocumentModal,
    toggleFavoriteDocument,
    toggleTagFilter,
    openShareModal,
    openDocumentChat,
    triggerPrintDocument,
    showToast,
    navigateTo,
  } = useAppState();

  const doc = documents.find((d) => d.id === selectedDocumentId);
  const { isTtsSpeaking, ttsSourceId, speakText, stopSpeaking } = useVoiceAgentContext();
  const [viewMode, setViewMode] = useState<'summary' | 'file'>('summary');

  useEffect(() => {
    if (doc?.fileUrl) {
      setViewMode('file');
    } else {
      setViewMode('summary');
    }
  }, [doc?.id, doc?.fileUrl]);

  if (!doc) return null;

  const docTtsId = `doc-preview-${doc.id}`;
  const isReadingDoc = isTtsSpeaking && ttsSourceId === docTtsId;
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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={closeDocumentModal}
    >
      <div
        className="w-full max-w-[840px] bg-white rounded-[32px] border border-[#e6e6e6] shadow-[0px_20px_72px_0px_rgba(0,0,0,0.18)] overflow-hidden animate-modal-in flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-7 py-5 border-b border-[#efefef] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-[14px] bg-[#f7f7f7] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-[#0f6b52]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[19px] font-semibold text-[#141414] truncate">{doc.name}</h3>
              <p className="text-[13px] text-[#616161]">
                {doc.format} · {doc.size} · {doc.category || doc.property} · Aggiornato{' '}
                {doc.updatedAt}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasLocalFile && (
              <div className="flex items-center bg-[#f5f5f5] rounded-full p-1 mr-1">
                <button
                  type="button"
                  onClick={() => setViewMode('file')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12.5px] font-semibold cursor-pointer ${
                    viewMode === 'file'
                      ? 'bg-white text-[#0f6b52] shadow-2xs'
                      : 'text-[#616161] hover:text-[#141414]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  File reale
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('summary')}
                  className={`px-3 py-1 rounded-full text-[12.5px] font-semibold cursor-pointer ${
                    viewMode === 'summary'
                      ? 'bg-white text-[#0f6b52] shadow-2xs'
                      : 'text-[#616161] hover:text-[#141414]'
                  }`}
                >
                  Riassunto AI
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleSpeakDoc}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
                isReadingDoc
                  ? 'bg-[#0f6b52] text-white'
                  : 'bg-[#f5f5f5] hover:bg-[#def0e5] text-[#141414] hover:text-[#0f6b52]'
              }`}
              title={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta riassunto documento'}
              aria-label={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta riassunto documento'}
            >
              {isReadingDoc ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  Ferma
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  Ascolta
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => openShareModal([doc.id])}
              className="w-9 h-9 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] flex items-center justify-center text-[#141414] cursor-pointer"
              title="Condividi documento"
              aria-label="Condividi documento"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => triggerPrintDocument(doc.id)}
              className="w-9 h-9 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] flex items-center justify-center text-[#141414] cursor-pointer"
              title="Stampa documento"
              aria-label="Stampa documento"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => toggleFavoriteDocument(doc.id)}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                doc.isFavorite
                  ? 'bg-[#fff2c9] text-[#b47b00]'
                  : 'bg-[#f5f5f5] text-[#616161] hover:bg-[#eaeaea]'
              }`}
              title={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
            >
              <Star className={`w-4 h-4 ${doc.isFavorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={closeDocumentModal}
              className="w-9 h-9 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] flex items-center justify-center text-[#141414] cursor-pointer"
              aria-label="Chiudi anteprima"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Real File Preview OR Structured Summary */}
        <div className="p-6 bg-[#f7f7f7] flex-1 overflow-y-auto space-y-4">
          {/* Compact AI Summary Strip when viewing a local file */}
          {hasLocalFile && doc.summary && (
            <div className="bg-white rounded-[18px] border border-[#e5e5e5] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 flex-1 min-w-[240px]">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#def0e5] text-[#0f6b52]">
                    {doc.category || 'Documento caricato'}
                  </span>
                  {doc.expiryDate && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#fff2c9] text-[#7c5c00]">
                      <Calendar className="w-3 h-3" />
                      Scadenza: {doc.expiryDate}
                    </span>
                  )}
                </div>
                <p className="text-[14px] text-[#333] leading-snug">{doc.summary}</p>
              </div>
              <a
                href={doc.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0f6b52] hover:underline shrink-0"
              >
                Apri in nuova scheda
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {hasLocalFile && viewMode === 'file' ? (
            <div className="bg-white rounded-[20px] border border-[#e5e5e5] overflow-hidden shadow-xs">
              {isPdf && (
                <iframe
                  src={doc.fileUrl}
                  title={doc.name}
                  className="w-full h-[52vh] min-h-[380px] border-0"
                />
              )}
              {isImage && (
                <div className="p-4 flex items-center justify-center bg-[#fafafa]">
                  <img
                    src={doc.fileUrl}
                    alt={doc.name}
                    className="max-h-[52vh] max-w-full object-contain rounded-[12px]"
                  />
                </div>
              )}
              {isTxt && (
                <pre className="p-6 text-[14px] leading-relaxed text-[#1f1f1f] whitespace-pre-wrap font-mono max-h-[52vh] overflow-y-auto">
                  {doc.extractedText || doc.excerptBody}
                </pre>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-[20px] border border-[#e5e5e5] p-8 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#f0f0f0] pb-4">
                <span className="text-[12px] font-semibold tracking-wider uppercase text-[#616161]">
                  Anteprima estratto · Pagina 1
                </span>
                {doc.status === 'issue' ? (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1 rounded-full bg-[#fff2c9] text-[#8a5b00]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Anomalie rilevate
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1 rounded-full bg-[#def0e5] text-[#0f6b52]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {doc.isUserUploaded
                      ? 'File locale caricato'
                      : doc.ocrApplied
                        ? 'Testo OCR verificato'
                        : 'Documento archiviato'}
                  </span>
                )}
              </div>

              <h4 className="text-[20px] font-semibold text-[#141414]">{doc.excerptTitle}</h4>

              <p className="text-[15px] leading-[1.7] text-[#333] whitespace-pre-line">
                {doc.summary || doc.excerptBody}
              </p>

              {doc.highlightedClause && (
                <div className="bg-[#fff8dc] border-l-4 border-[#e0a800] rounded-r-[12px] p-4">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8a5b00] mb-1">
                    Passaggio evidenziato dall’assistente
                  </p>
                  <p className="text-[14px] text-[#1f1f1f] font-medium leading-relaxed">
                    {doc.highlightedClause}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-7 py-4 bg-white border-t border-[#efefef] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {tags
              .filter((t) => doc.tagIds.includes(t.id))
              .map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => {
                    closeDocumentModal();
                    toggleTagFilter(tag.id);
                    navigateTo('/library', 'Library', 'library');
                    showToast(`Filtro applicato: ${tag.name}`, 'info');
                  }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded-full cursor-pointer"
                  style={{
                    backgroundColor: `${tag.color}18`,
                    color: tag.color,
                  }}
                  title={`Filtra documenti con tag ${tag.name}`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  {tag.name}
                </button>
              ))}
            <TagPopover docId={doc.id} assignedTagIds={doc.tagIds} />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSpeakDoc}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
                isReadingDoc
                  ? 'bg-[#0f6b52] text-white'
                  : 'bg-[#f5f5f5] hover:bg-[#def0e5] text-[#141414] hover:text-[#0f6b52]'
              }`}
              title={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta riassunto documento'}
              aria-label={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta riassunto documento'}
            >
              {isReadingDoc ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  Ferma
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  Ascolta
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => openShareModal([doc.id])}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] text-[#141414] text-[13.5px] font-semibold cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Condividi
            </button>
            <button
              type="button"
              onClick={() => triggerPrintDocument(doc.id)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] text-[#141414] text-[13.5px] font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Stampa
            </button>
            {existingDocChatCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  closeDocumentModal();
                  openDocumentChat(doc.id, { fresh: true });
                }}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] text-[#141414] text-[13.5px] font-semibold cursor-pointer"
                title="Apri una nuova chat vuota su questo documento"
              >
                <MessageSquarePlus className="w-4 h-4 text-[#0f6b52]" />
                Nuova chat
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                closeDocumentModal();
                openDocumentChat(doc.id);
              }}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              {existingDocChatCount > 0 ? (
                <>
                  <MessageSquare className="w-4 h-4" />
                  Continua chat ({existingDocChatCount})
                </>
              ) : (
                <>
                  <MessageSquarePlus className="w-4 h-4" />
                  Nuova chat
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
