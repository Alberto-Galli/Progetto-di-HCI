import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Star,
  MessageSquare,
  MessageSquarePlus,
  AlertTriangle,
  Eye,
  FileText,
  Calendar,
  Clock,
  Share2,
  Printer,
  Volume2,
  VolumeX,
  Building2,
  MoreVertical,
  Pencil,
  CheckCircle2,
  Info,
  Save,
  Table2,
  FileWarning,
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
    shareDocumentIds,
    closeDocumentModal,
    toggleFavoriteDocument,
    deleteDocuments,
    updateDocumentContent,
    openShareModal,
    openDocumentChat,
    openDocumentInNewTab,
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

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftExpirationLabel, setDraftExpirationLabel] = useState('');
  const [draftExpirationDate, setDraftExpirationDate] = useState('');
  const [draftProperty, setDraftProperty] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftHighlightedClause, setDraftHighlightedClause] = useState('');
  const [draftExtractedText, setDraftExtractedText] = useState('');
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const docTtsId = doc ? `doc-preview-${doc.id}` : '';
  const isReadingDoc = Boolean(doc) && isTtsSpeaking && ttsSourceId === docTtsId;

  const populateDraftFromDoc = useCallback((target: NonNullable<typeof doc>) => {
    setDraftName(target.name ?? '');
    setDraftCategory(target.category ?? '');
    setDraftExpirationLabel(target.expirationLabel ?? '');
    setDraftExpirationDate(target.expirationDate ?? target.expiryDate ?? '');
    setDraftProperty(target.property ?? '');
    setDraftSummary(target.summary ?? target.excerptBody ?? '');
    setDraftHighlightedClause(target.highlightedClause ?? '');
    setDraftExtractedText(target.extractedText ?? target.excerptBody ?? '');
  }, []);

  // Reset edit mode & menu when opening a different document
  useEffect(() => {
    setMoreMenuOpen(false);
    setIsEditing(false);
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
    setIsEditing(false);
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

  // Close menu first, then exit edit mode, then modal on Escape (ignore when ShareDocumentModal is open)
  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (shareDocumentIds && shareDocumentIds.length > 0) return;
      if (moreMenuOpen) {
        setMoreMenuOpen(false);
      } else if (isEditing) {
        setIsEditing(false);
      } else {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, shareDocumentIds, moreMenuOpen, isEditing, handleClose]);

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

  const archivedLabel = formatItalianDate(doc.archivedAt);
  const expiryLabel = formatItalianDate(doc.expirationDate ?? doc.expiryDate);
  const expirationFieldLabel = doc.expirationLabel || 'Scadenza';

  const handleStartEdit = () => {
    populateDraftFromDoc(doc);
    setMoreMenuOpen(false);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSaveEdit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanedName = draftName.trim();
    if (!cleanedName) return;
    updateDocumentContent(doc.id, {
      name: cleanedName,
      category: draftCategory.trim() || undefined,
      expirationLabel: draftExpirationLabel.trim() || undefined,
      expirationDate: draftExpirationDate.trim() || null,
      property: draftProperty.trim(),
      summary: draftSummary.trim(),
      highlightedClause: draftHighlightedClause.trim() || undefined,
      extractedText: draftExtractedText,
    });
    setIsEditing(false);
  };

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

            {/* Right: Modifica + Ascolta + Favorite + "..." Dropdown (Condividi, Stampa) + Close */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Modifica (direct deterministic editing — P1) */}
              {!isEditing ? (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer bg-[#f4f6f5] hover:bg-[#e5ebe8] text-[#1c1c1c]"
                  title="Modifica i dati e il testo del documento"
                  aria-label="Modifica documento"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#0f6b52]" />
                  <span>Modifica</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="inline-flex items-center h-9 px-3.5 rounded-full text-[13px] font-semibold bg-[#f4f6f5] hover:bg-[#e5ebe8] text-[#4a524f] cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveEdit()}
                    disabled={!draftName.trim()}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold bg-[#0f6b52] hover:bg-[#0c5944] text-white cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salva modifiche</span>
                  </button>
                </div>
              )}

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

          {/* Internal View Mode Switch: Riepilogo AI vs Documento completo */}
          {!isEditing && (
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#edf5f1] border border-[#cde3d8] text-[13px] font-semibold text-[#0f6b52]">
                <FileText className="w-3.5 h-3.5" />
                Riepilogo AI
              </span>

              <button
                type="button"
                onClick={() => openDocumentInNewTab(doc.id)}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#f4f6f5] hover:bg-[#e5eeea] border border-[#dce3e0] text-[13px] font-semibold text-[#141414] transition-colors cursor-pointer"
                title="Apri il documento completo in una nuova scheda dell’app"
              >
                <Eye className="w-3.5 h-3.5 text-[#0f6b52]" />
                <span>Documento completo</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 bg-[#f6f8f7] flex-1 overflow-y-auto">
          {isEditing ? (
            /* INLINE EDIT MODE (P1: Direct Deterministic Editing) */
            <form
              id="document-edit-form"
              onSubmit={handleSaveEdit}
              className="max-w-[780px] mx-auto bg-white rounded-[22px] border border-[#e7ecea] p-6 shadow-2xs space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#f0f3f2]">
                <div>
                  <h4 className="text-[16px] font-semibold text-[#141414]">
                    Modifica documento
                  </h4>
                  <p className="text-[12.5px] text-[#6b7270]">
                    Aggiorna metadati, riepilogo AI e testo completo. Le modifiche sono salvate immediatamente.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="doc-edit-name"
                    className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                  >
                    Titolo *
                  </label>
                  <input
                    id="doc-edit-name"
                    type="text"
                    required
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Titolo del documento"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f8faf9] border border-[#dce3e0] focus:bg-white focus:border-[#0f6b52] focus:outline-none text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="doc-edit-category"
                    className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                  >
                    Categoria
                  </label>
                  <input
                    id="doc-edit-category"
                    type="text"
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                    placeholder="Es. Contratto di locazione, Bolletta, Visura"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f8faf9] border border-[#dce3e0] focus:bg-white focus:border-[#0f6b52] focus:outline-none text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="doc-edit-property"
                    className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                  >
                    Immobile / Indirizzo
                  </label>
                  <input
                    id="doc-edit-property"
                    type="text"
                    value={draftProperty}
                    onChange={(e) => setDraftProperty(e.target.value)}
                    placeholder="Es. Via Roma 14, Milano"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f8faf9] border border-[#dce3e0] focus:bg-white focus:border-[#0f6b52] focus:outline-none text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="doc-edit-expiration-label"
                    className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                  >
                    Tipo scadenza
                  </label>
                  <input
                    id="doc-edit-expiration-label"
                    type="text"
                    value={draftExpirationLabel}
                    onChange={(e) => setDraftExpirationLabel(e.target.value)}
                    placeholder="Es. Scadenza pagamento, Fine prima durata contratto"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f8faf9] border border-[#dce3e0] focus:bg-white focus:border-[#0f6b52] focus:outline-none text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="doc-edit-expiration-date"
                    className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                  >
                    Data scadenza
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="doc-edit-expiration-date"
                      type="date"
                      value={draftExpirationDate}
                      onChange={(e) => setDraftExpirationDate(e.target.value)}
                      className="flex-1 h-10 px-3.5 rounded-[12px] bg-[#f8faf9] border border-[#dce3e0] focus:bg-white focus:border-[#0f6b52] focus:outline-none text-[14px] text-[#141414]"
                    />
                    {draftExpirationDate && (
                      <button
                        type="button"
                        onClick={() => setDraftExpirationDate('')}
                        className="h-10 px-3 rounded-[12px] bg-[#f4f6f5] hover:bg-[#e7ecea] text-[12.5px] font-medium text-[#505855] cursor-pointer"
                        title="Rimuovi data di scadenza"
                      >
                        Rimuovi
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="doc-edit-summary"
                  className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                >
                  Riepilogo AI
                </label>
                <textarea
                  id="doc-edit-summary"
                  rows={4}
                  value={draftSummary}
                  onChange={(e) => setDraftSummary(e.target.value)}
                  placeholder="Sintesi chiara del documento e punti principali"
                  className="w-full p-3.5 rounded-[12px] bg-[#f8faf9] border border-[#dce3e0] focus:bg-white focus:border-[#0f6b52] focus:outline-none text-[14px] leading-relaxed text-[#141414] resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="doc-edit-clause"
                  className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                >
                  Passaggio chiave evidenziato
                </label>
                <textarea
                  id="doc-edit-clause"
                  rows={3}
                  value={draftHighlightedClause}
                  onChange={(e) => setDraftHighlightedClause(e.target.value)}
                  placeholder="Clausola, scadenza o importo chiave da mettere in evidenza"
                  className="w-full p-3.5 rounded-[12px] bg-[#fffdf4] border border-[#ebd99a] focus:bg-white focus:border-[#c99700] focus:outline-none text-[14px] leading-relaxed text-[#141414] resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="doc-edit-text"
                  className="block text-[12px] font-semibold uppercase tracking-wider text-[#616966]"
                >
                  Testo / Contenuto completo del documento
                </label>
                <textarea
                  id="doc-edit-text"
                  rows={12}
                  value={draftExtractedText}
                  onChange={(e) => setDraftExtractedText(e.target.value)}
                  placeholder="Contenuto completo (supporta marcatori [PAGINA N] e tabelle Markdown)"
                  className="w-full p-3.5 rounded-[12px] bg-[#f8faf9] border border-[#dce3e0] focus:bg-white focus:border-[#0f6b52] focus:outline-none text-[13.5px] leading-relaxed font-mono text-[#1f1f1f] resize-y"
                />
              </div>
            </form>
          ) : (
            /* RIEPILOGO AI MODE: Metadata, Scan Report, Expiry, Summary & Key Highlights */
            <div className="space-y-4 max-w-[780px] mx-auto min-h-full flex flex-col">
              {/* Decision 2: Unreadable / Too Large Error Banner or Scan Report Card */}
              {doc.readStatus === 'unreadable' ? (
                <div className="rounded-[18px] bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-red-900">
                  <FileWarning className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-[14px] font-semibold">
                      Documento illeggibile o qualità insufficiente
                    </p>
                    <p className="text-[13px] leading-relaxed text-red-800">
                      {doc.readErrorMessage ||
                        'Non è stato possibile leggere in modo affidabile il testo di questo file.'}
                    </p>
                    <p className="text-[12.5px] text-red-700">
                      Come risolvere: carica una scansione più nitida o un PDF nativo con testo selezionabile, oppure usa il tasto «Modifica» per inserire manualmente i dati.
                    </p>
                  </div>
                </div>
              ) : doc.readStatus === 'too_large' ? (
                <div className="rounded-[18px] bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-amber-950">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-[14px] font-semibold">
                      File troppo grande per l’analisi automatica
                    </p>
                    <p className="text-[13px] leading-relaxed text-amber-900">
                      {doc.readErrorMessage ||
                        'Il documento supera i limiti consigliati per l’analisi automatica completa.'}
                    </p>
                    <p className="text-[12.5px] text-amber-800">
                      Come risolvere: comprimi il PDF oppure dividilo in più file più piccoli (es. singole sezioni o allegati).
                    </p>
                  </div>
                </div>
              ) : doc.scanReport ? (
                <div className="bg-white rounded-[18px] border border-[#e3eae7] p-4 space-y-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-semibold uppercase tracking-wider text-[#52605b]">
                        Prima scansione
                      </span>
                      {doc.scanReport.isReadable && !doc.scanReport.hasScanOrOcrIssues ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e6f5ee] text-[#0f6b52] text-[11.5px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Leggibile
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fff5d6] text-[#8a6100] text-[11.5px] font-semibold">
                          <AlertTriangle className="w-3 h-3" />
                          Verifica consigliata
                        </span>
                      )}
                      {doc.scanReport.hasTables && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#eef3fb] text-[#28538a] text-[11.5px] font-semibold">
                          <Table2 className="w-3 h-3" />
                          Tabelle rilevate
                        </span>
                      )}
                      {doc.scanReport.hasMissingOrAnomalousData && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11.5px] font-semibold">
                          <AlertTriangle className="w-3 h-3" />
                          Dati da verificare
                        </span>
                      )}
                    </div>
                    {typeof doc.pageCount === 'number' && doc.pageCount > 0 && (
                      <span className="text-[12px] font-medium text-[#6b7270]">
                        {doc.pageCount} {doc.pageCount === 1 ? 'pagina' : 'pagine'}
                      </span>
                    )}
                  </div>

                  {doc.scanReport.issues.length > 0 ? (
                    <ul className="space-y-2">
                      {doc.scanReport.issues.map((issue, idx) => {
                        const isError = issue.severity === 'error';
                        const isWarning = issue.severity === 'warning';
                        return (
                          <li
                            key={`${issue.kind}-${idx}`}
                            className={`flex items-start gap-2.5 rounded-[12px] px-3 py-2 text-[13px] ${
                              isError
                                ? 'bg-red-50 text-red-900 border border-red-200/70'
                                : isWarning
                                  ? 'bg-[#fff9e6] text-[#6d4c00] border border-[#f0dfa2]'
                                  : 'bg-[#f4f7f6] text-[#33403b] border border-[#e3eae7]'
                            }`}
                          >
                            {isError || isWarning ? (
                              <AlertTriangle
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  isError ? 'text-red-600' : 'text-[#c28a00]'
                                }`}
                              />
                            ) : (
                              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0f6b52]" />
                            )}
                            <span className="flex-1 leading-snug">{issue.message}</span>
                            {typeof issue.page === 'number' && (
                              <span className="px-2 py-0.5 rounded-full bg-white/85 border border-black/10 text-[11px] font-semibold shrink-0">
                                Pag. {issue.page}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-[13px] text-[#505855]">
                      Nessun problema rilevato durante la prima scansione del documento.
                    </p>
                  )}
                </div>
              ) : null}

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
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7c8582] truncate" title={expirationFieldLabel}>
                      {expirationFieldLabel}
                    </p>
                    <p className="text-[13.5px] font-semibold text-[#141414] truncate">
                      {expiryLabel || 'Nessuna scadenza'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Summary & Key Points Card */}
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
          )}
        </div>

        {/* Footer: Left 1-click Delete (or Edit Cancel/Save) · Right Chat CTA */}
        <div className="px-6 py-3.5 bg-white border-t border-[#edf0ef] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center h-9 px-4 rounded-full bg-[#f4f6f5] hover:bg-[#e8eeeb] text-[#4a524f] text-[13px] font-semibold cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                form="document-edit-form"
                disabled={!draftName.trim()}
                className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                Salva modifiche
              </button>
            </>
          ) : (
            <>
              <HoldToDeleteButton
                variant="modal"
                durationMs={3000}
                idleLabel="Elimina (tieni 3s)"
                title="Tieni premuto 3 secondi per eliminare il documento"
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
