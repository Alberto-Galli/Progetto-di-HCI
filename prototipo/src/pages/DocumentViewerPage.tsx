import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, FileText, ImageOff, MessageSquare, Sparkles } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { loadDocumentBlob } from '../agent/pdfBlobStore';
import { DocumentTypeIcon } from '../components/DocumentTypeIcon';
import { PdfReaderEditor, isPdfDocument } from '../components/PdfReaderEditor';

export const DocumentViewerPage: React.FC = () => {
  const { docId } = useParams<{ docId: string }>();
  const {
    documents,
    chatSources,
    documentChatSources,
    chatHistory,
    openDocumentModal,
    openDocumentChat,
    navigateTo,
    goBack,
    tabs,
    activeTabId,
  } = useAppState();

  const decodedId = docId ? decodeURIComponent(docId) : '';

  const doc = useMemo(() => {
    if (!decodedId) return null;
    return (
      documents.find((d) => d.id === decodedId) ??
      Object.values(chatSources)
        .flat()
        .find((s) => s.id === decodedId || s.docId === decodedId)?.transientDoc ??
      Object.values(documentChatSources)
        .flat()
        .find((s) => s.id === decodedId || s.docId === decodedId)?.transientDoc ??
      chatHistory
        .flatMap((h) => h.sources)
        .find((s) => s.id === decodedId || s.docId === decodedId)?.transientDoc ??
      null
    );
  }, [decodedId, documents, chatSources, documentChatSources, chatHistory]);

  const isPdf = doc ? isPdfDocument(doc) : false;
  const isImage = Boolean(
    doc && (doc.format === 'JPEG' || doc.format === 'PNG' || doc.format === 'WEBP')
  );

  // Hydrate persisted image blobs from IndexedDB after page reloads
  const [hydratedImageUrl, setHydratedImageUrl] = useState<string | null>(null);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  useEffect(() => {
    setImageLoadFailed(false);
    if (!doc || !isImage) {
      setHydratedImageUrl(null);
      return;
    }
    if (doc.fileUrl && !doc.fileUrl.startsWith('blob:')) {
      setHydratedImageUrl(doc.fileUrl);
      return;
    }

    let revoked = false;
    let objectUrl: string | null = null;
    void loadDocumentBlob(doc.id).then((blob) => {
      if (revoked) return;
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        setHydratedImageUrl(objectUrl);
      } else {
        setHydratedImageUrl(doc.fileUrl ?? null);
        if (!doc.fileUrl) setImageLoadFailed(true);
      }
    });

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc, isImage]);

  const handleBack = () => {
    const activeTab = tabs.find((t) => t.id === activeTabId);
    if (doc && activeTab?.route === `/document/${encodeURIComponent(doc.id)}`) {
      if (doc.folderId) {
        navigateTo(`/archive/folder/${doc.folderId}`, 'Archivio', 'library');
        return;
      }
      navigateTo('/archive', 'Archivio', 'library');
      return;
    }
    goBack();
  };

  if (!doc) {
    return (
      <div className="flex-1 h-full min-h-0 flex flex-col items-center justify-center p-8 text-center bg-[#f6f8f7]">
        <div className="w-12 h-12 rounded-2xl bg-white border border-[#e3e8e6] flex items-center justify-center text-[#0f6b52] mb-3 shadow-2xs">
          <FileText className="w-6 h-6" />
        </div>
        <h1 className="text-[18px] font-semibold text-[#141414]">Documento non trovato</h1>
        <p className="text-[14px] text-[#5e6663] mt-1 max-w-[380px]">
          Il documento richiesto potrebbe essere stato eliminato o spostato.
        </p>
        <button
          type="button"
          onClick={() => navigateTo('/archive', 'Archivio', 'library')}
          className="mt-4 inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold cursor-pointer"
        >
          Torna all’Archivio
        </button>
      </div>
    );
  }

  const effectiveImageSrc = hydratedImageUrl ?? doc.fileUrl;

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col overflow-hidden bg-white">
      {/* Permanently Fixed Top Document Header */}
      <header className="px-4 sm:px-6 py-3 border-b border-[#e5ebe8] bg-white flex flex-wrap items-center justify-between gap-3 shrink-0 z-30">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleBack}
            className="w-8 h-7 rounded-full border border-[#616161]/70 flex items-center justify-center text-[#4a524f] hover:bg-[#f2f5f4] transition-colors cursor-pointer shrink-0"
            title="Torna all’Archivio"
            aria-label="Torna all’Archivio"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <DocumentTypeIcon doc={doc} size="sm" />

          <div className="min-w-0">
            <h1 className="text-[16px] sm:text-[17px] font-semibold text-[#141414] truncate">
              {doc.name}
            </h1>
            <p className="text-[12px] text-[#5e6663] truncate">
              {doc.format} · {doc.size}
              {doc.category ? ` · ${doc.category}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openDocumentModal(doc.id)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#f4f6f5] hover:bg-[#e7eeea] border border-[#dce3e0] text-[#141414] text-[13px] font-semibold transition-colors cursor-pointer"
            title="Apri Riepilogo AI e modifica metadati"
            aria-label="Apri Riepilogo AI"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0f6b52]" />
            <span className="hidden sm:inline">Riepilogo AI</span>
          </button>

          <button
            type="button"
            onClick={() => openDocumentChat(doc.id)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold transition-colors cursor-pointer"
            title="Apri chat affiancata su questo documento"
            aria-label="Chiedi ad House"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Chiedi ad House</span>
          </button>
        </div>
      </header>

      {/* Full-Height Body (ONLY inner reader scrolls; header & PDF toolbar stay pinned!) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#edf1ef]">
        {isPdf ? (
          <PdfReaderEditor doc={doc} className="flex-1 min-h-0" />
        ) : isImage ? (
          <div className="flex-1 min-h-0 overflow-auto p-6 flex items-center justify-center">
            {effectiveImageSrc && !imageLoadFailed ? (
              <img
                src={effectiveImageSrc}
                alt={doc.name}
                onError={() => setImageLoadFailed(true)}
                className="max-w-full max-h-full object-contain rounded-[14px] shadow-md bg-white"
              />
            ) : (
              <div className="bg-white rounded-[20px] border border-[#dfe5e2] p-8 text-center max-w-[380px] space-y-2">
                <ImageOff className="w-8 h-8 text-[#6b7270] mx-auto" />
                <p className="text-[14.5px] font-semibold text-[#141414]">
                  Anteprima immagine non disponibile
                </p>
                <p className="text-[13px] text-[#5e6663]">
                  Il file binario locale non è più presente nel browser. Puoi comunque consultare il Riepilogo AI.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll p-6 sm:p-10">
            <div className="max-w-[780px] mx-auto bg-white rounded-[22px] border border-[#dfe5e2] p-7 sm:p-10 shadow-2xs space-y-5">
              <div className="border-b border-[#ecefef] pb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#5e6663]">
                    Contenuto completo · {doc.format}
                  </p>
                  <h2 className="text-[22px] font-semibold text-[#141414] mt-1">
                    {doc.excerptTitle}
                  </h2>
                </div>
                <span className="text-[12.5px] text-[#5e6663]">Aggiornato: {doc.updatedAt}</span>
              </div>

              <div className="space-y-4 text-[15px] leading-[1.8] text-[#222] whitespace-pre-line">
                <p>{doc.extractedText || doc.excerptBody}</p>
                {doc.highlightedClause && (
                  <div className="bg-[#fff9e2] border-l-4 border-[#e0a800] rounded-r-[12px] p-4 text-[14px]">
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#8a5b00] mb-1">
                      Passaggio evidenziato
                    </p>
                    <p className="font-medium text-[#1f1f1f]">{doc.highlightedClause}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
