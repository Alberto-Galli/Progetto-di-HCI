import React from 'react';
import { X, FileText, Star, MessageSquare, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export const DocumentPreviewModal: React.FC = () => {
  const {
    documents,
    selectedDocumentId,
    closeDocumentModal,
    toggleFavoriteDocument,
    navigateTo,
  } = useAppState();

  const doc = documents.find((d) => d.id === selectedDocumentId);
  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={closeDocumentModal}
    >
      <div
        className="w-full max-w-[780px] bg-white rounded-[28px] border border-[#e6e6e6] shadow-[0_24px_72px_rgba(0,0,0,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-7 py-5 border-b border-[#efefef]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-[14px] bg-[#f7f7f7] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-[#0f6b52]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[19px] font-semibold text-[#141414] truncate">{doc.name}</h3>
              <p className="text-[13px] text-[#616161]">
                {doc.format} · {doc.size} · {doc.property} · Aggiornato {doc.updatedAt}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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

        {/* Document Simulated Page */}
        <div className="p-7 bg-[#f7f7f7] max-h-[65vh] overflow-y-auto">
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
                  {doc.ocrApplied ? 'Testo OCR verificato' : 'Documento archiviato'}
                </span>
              )}
            </div>

            <h4 className="text-[20px] font-semibold text-[#141414]">{doc.excerptTitle}</h4>

            <p className="text-[15px] leading-[1.7] text-[#333] whitespace-pre-line">
              {doc.excerptBody}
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
        </div>

        {/* Footer Actions */}
        <div className="px-7 py-4 bg-white border-t border-[#efefef] flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {doc.tags.map((tag) => (
              <span
                key={tag}
                className="text-[12px] px-2.5 py-1 rounded-full bg-[#f5f5f5] text-[#616161]"
              >
                #{tag}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              closeDocumentModal();
              navigateTo('/chat/capire-contratto', 'Capire il contratto', 'chat');
            }}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[14px] font-semibold transition-colors cursor-pointer shrink-0"
          >
            <MessageSquare className="w-4 h-4" />
            Analizza con l’assistente
          </button>
        </div>
      </div>
    </div>
  );
};
