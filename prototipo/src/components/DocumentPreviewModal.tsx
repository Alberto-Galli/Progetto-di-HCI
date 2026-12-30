import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Star,
  MessageSquare,
  MessageSquarePlus,
  AlertTriangle,
  Eye,
  Calendar,
  Share2,
  Printer,
  Volume2,
  VolumeX,
  Home,
  Tag,
  MoreVertical,
  Pencil,
  CheckCircle2,
  Save,
  FileWarning,
  Sparkles,
  Clock,
  Loader2,
  ShieldCheck,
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

/**
 * Keeps the AI summary crisp and non-repetitive when structured issues are
 * already rendered right underneath in the "Da verificare" list.
 */
function cleanOverviewSummary(raw: string, hasStructuredIssues: boolean): string {
  const trimmed = raw.trim();
  if (!hasStructuredIssues || !trimmed) return trimmed;
  const stripped = trimmed
    .replace(/\s+(?:ATTENZIONE(?:\s+GRAVE)?|Anomalia\s+lieve|Errore\s+lieve)\s*:[\s\S]*$/i, '')
    .trim();
  return stripped.length >= 32 ? stripped : trimmed;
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
    generateDocumentAiOverview,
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
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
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

  useEffect(() => {
    setMoreMenuOpen(false);
    setIsEditing(false);
  }, [doc?.id]);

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
  const archivedLabel = formatItalianDate(doc.archivedAt);
  const expiryLabel = formatItalianDate(doc.expirationDate ?? doc.expiryDate);
  const expirationFieldLabel = doc.expirationLabel || 'Scadenza';
  const issues = doc.scanReport?.issues ?? [];
  const hasCriticalIssue = issues.some((i) => i.severity === 'error');
  const displaySummary = cleanOverviewSummary(
    doc.summary || doc.excerptBody || '',
    issues.length > 0
  );
  const keyBullets =
    issues.length === 0 && doc.highlightedClause
      ? doc.highlightedClause
          .split(/\s*·\s*/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const handleToggleSpeakDoc = () => {
    if (isReadingDoc) {
      stopSpeaking();
      return;
    }
    const textToRead = [
      `Documento ${doc.name}.`,
      doc.summary || doc.excerptBody,
      doc.highlightedClause ? `Punti chiave: ${doc.highlightedClause}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    speakText(textToRead, docTtsId);
  };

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
      className="fixed inset-0 z-50 bg-black/32 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="doc-preview-title"
        className="w-full max-w-[760px] max-h-[88vh] bg-white border border-[#e5eae8] rounded-[24px] shadow-[0px_24px_72px_0px_rgba(0,0,0,0.16)] overflow-hidden animate-modal-in flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Single Streamlined Header Bar */}
        <div className="px-6 py-4 border-b border-[#eff2f1] shrink-0 bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <DocumentTypeIcon doc={doc} size="md" />
            <div className="min-w-0">
              <h2 id="doc-preview-title" className="text-[17px] font-semibold text-[#181c1a] truncate leading-snug" title={doc.name}>
                {doc.name}
              </h2>
              <p className="text-[12.5px] text-[#68726e] truncate">
                {doc.format} · {doc.size}
                {typeof doc.pageCount === 'number' && doc.pageCount > 0
                  ? ` · ${doc.pageCount} ${doc.pageCount === 1 ? 'pagina' : 'pagine'}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isEditing ? (
              <>
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-full text-[13px] font-medium text-[#2d3431] hover:bg-[#f2f5f3] transition-colors cursor-pointer"
                  title="Modifica i dati e il testo del documento"
                  aria-label="Modifica documento"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#5a6560]" />
                  <span>Modifica</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSpeakDoc}
                  className={`inline-flex items-center gap-1.5 h-8.5 px-3 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                    isReadingDoc
                      ? 'bg-[#0f6b52] text-white'
                      : 'text-[#0f6b52] hover:bg-[#edf5f1]'
                  }`}
                  title={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta il riepilogo'}
                  aria-label={isReadingDoc ? 'Ferma lettura vocale' : 'Ascolta il documento'}
                  aria-pressed={isReadingDoc}
                >
                  {isReadingDoc ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5" />
                      <span>Ferma</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Ascolta</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavoriteDocument(doc.id)}
                  className={`w-8.5 h-8.5 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    doc.isFavorite
                      ? 'text-[#9a5f00] bg-[#fff7dc]'
                      : 'text-[#68726e] hover:bg-[#f2f5f3]'
                  }`}
                  title={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
                  aria-label={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
                  aria-pressed={Boolean(doc.isFavorite)}
                >
                  <Star className={`w-4 h-4 ${doc.isFavorite ? 'fill-current' : ''}`} />
                </button>

                <div ref={moreMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    className={`w-8.5 h-8.5 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      moreMenuOpen
                        ? 'bg-[#e9eeec] text-[#181c1a]'
                        : 'text-[#5a6560] hover:bg-[#f2f5f3]'
                    }`}
                    title="Altre opzioni"
                    aria-label="Altre opzioni"
                    aria-haspopup="menu"
                    aria-expanded={moreMenuOpen}
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  {moreMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-10 z-40 w-[172px] bg-white rounded-[14px] border border-[#e3e8e6] shadow-[0_12px_32px_rgba(0,0,0,0.12)] p-1.5 space-y-0.5 animate-modal-in"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          openShareModal([doc.id]);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[9px] text-[13.5px] font-medium text-[#1c1c1c] hover:bg-[#f4f7f6] cursor-pointer text-left"
                      >
                        <Share2 className="w-4 h-4 text-[#0f6b52] shrink-0" />
                        <span>Condividi</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          triggerPrintDocument(doc.id);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[9px] text-[13.5px] font-medium text-[#1c1c1c] hover:bg-[#f4f7f6] cursor-pointer text-left"
                      >
                        <Printer className="w-4 h-4 text-[#0f6b52] shrink-0" />
                        <span>Stampa</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="inline-flex items-center h-8.5 px-3.5 rounded-full text-[13px] font-medium text-[#4a524f] hover:bg-[#f2f5f3] cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveEdit()}
                  disabled={!draftName.trim()}
                  className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-full text-[13px] font-semibold bg-[#0f6b52] hover:bg-[#0c5944] text-white cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salva</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleClose}
              className="w-8.5 h-8.5 rounded-full text-[#5a6560] hover:bg-[#f2f5f3] flex items-center justify-center cursor-pointer ml-0.5"
              aria-label="Chiudi anteprima"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Single-Surface Body */}
        <div className="px-6 py-5 bg-white flex-1 overflow-y-auto">
          {isEditing ? (
            /* INLINE EDIT MODE */
            <form
              id="document-edit-form"
              onSubmit={handleSaveEdit}
              className="space-y-4"
            >
              <div className="pb-2 border-b border-[#eff2f1]">
                <h4 className="text-[15.5px] font-semibold text-[#181c1a]">
                  Modifica documento
                </h4>
                <p className="text-[12.5px] text-[#68726e]">
                  Aggiorna metadati, riepilogo AI e testo completo. Le modifiche vengono salvate subito.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label
                    htmlFor="doc-edit-name"
                    className="block text-[12px] font-medium text-[#55605b]"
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
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="doc-edit-category"
                    className="block text-[12px] font-medium text-[#55605b]"
                  >
                    Categoria
                  </label>
                  <input
                    id="doc-edit-category"
                    type="text"
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                    placeholder="Es. Contratto di locazione, Bolletta"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="doc-edit-property"
                    className="block text-[12px] font-medium text-[#55605b]"
                  >
                    Immobile / Indirizzo
                  </label>
                  <input
                    id="doc-edit-property"
                    type="text"
                    value={draftProperty}
                    onChange={(e) => setDraftProperty(e.target.value)}
                    placeholder="Es. Via Antonio Gramsci 114, Milano"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="doc-edit-expiration-label"
                    className="block text-[12px] font-medium text-[#55605b]"
                  >
                    Tipo scadenza
                  </label>
                  <input
                    id="doc-edit-expiration-label"
                    type="text"
                    value={draftExpirationLabel}
                    onChange={(e) => setDraftExpirationLabel(e.target.value)}
                    placeholder="Es. Scadenza pagamento"
                    className="w-full h-10 px-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[14px] text-[#141414]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="doc-edit-expiration-date"
                    className="block text-[12px] font-medium text-[#55605b]"
                  >
                    Data scadenza
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="doc-edit-expiration-date"
                      type="date"
                      value={draftExpirationDate}
                      onChange={(e) => setDraftExpirationDate(e.target.value)}
                      className="flex-1 h-10 px-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[14px] text-[#141414]"
                    />
                    {draftExpirationDate && (
                      <button
                        type="button"
                        onClick={() => setDraftExpirationDate('')}
                        className="h-10 px-3 rounded-[12px] bg-[#f2f5f3] hover:bg-[#e7ecea] text-[12.5px] font-medium text-[#505855] cursor-pointer"
                      >
                        Rimuovi
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="doc-edit-summary"
                  className="block text-[12px] font-medium text-[#55605b]"
                >
                  Riepilogo AI
                </label>
                <textarea
                  id="doc-edit-summary"
                  rows={4}
                  value={draftSummary}
                  onChange={(e) => setDraftSummary(e.target.value)}
                  className="w-full p-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[14px] leading-relaxed text-[#141414] resize-y"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="doc-edit-clause"
                  className="block text-[12px] font-medium text-[#55605b]"
                >
                  Punti chiave (separati da « · »)
                </label>
                <textarea
                  id="doc-edit-clause"
                  rows={2}
                  value={draftHighlightedClause}
                  onChange={(e) => setDraftHighlightedClause(e.target.value)}
                  className="w-full p-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[14px] leading-relaxed text-[#141414] resize-y"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="doc-edit-text"
                  className="block text-[12px] font-medium text-[#55605b]"
                >
                  Testo completo estratto
                </label>
                <textarea
                  id="doc-edit-text"
                  rows={10}
                  value={draftExtractedText}
                  onChange={(e) => setDraftExtractedText(e.target.value)}
                  className="w-full p-3.5 rounded-[12px] bg-[#f7f9f8] border border-[#8a9490] focus:bg-white focus:border-[#0f6b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] text-[13px] leading-relaxed font-mono text-[#1f1f1f] resize-y"
                />
              </div>
            </form>
          ) : (
            /* GOOGLE-INSPIRED AI OVERVIEW MODE: Calm, Scannable, Single Hierarchy */
            <div className="space-y-5">
              {/* Airy Inline Fact Strip (replaces 3 heavy bordered cards) */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#4e5854]">
                {doc.property && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#1e2422]">
                    <Home className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                    <span>{doc.property}</span>
                  </span>
                )}
                {doc.category && (
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#7c8782] shrink-0" />
                    <span>{doc.category}</span>
                  </span>
                )}
                {expiryLabel && (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#fdf6e2] text-[#7a5400] font-medium"
                    title={expirationFieldLabel}
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#b57c00] shrink-0" />
                    <span>
                      {expirationFieldLabel}: {expiryLabel}
                    </span>
                  </span>
                )}
                {(archivedLabel || doc.updatedAt) && (
                  <span className="inline-flex items-center gap-1.5 text-[#5a6560]">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Archiviato il {archivedLabel || doc.updatedAt}</span>
                  </span>
                )}
              </div>

              {/* Unreadable / Too-Large Error State OR Unified AI Overview Surface */}
              {doc.readStatus === 'unreadable' ? (
                <div className="rounded-[18px] bg-[#fef5f5] border border-[#f8d7d7] p-5 flex items-start gap-3.5 text-[#7f1d1d]">
                  <FileWarning className="w-5 h-5 text-[#dc2626] shrink-0 mt-0.5" />
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[14.5px] font-semibold">
                      Impossibile leggere il documento automaticamente
                    </p>
                    <p className="text-[13.5px] leading-relaxed text-[#991b1b]">
                      {doc.readErrorMessage ||
                        'La qualità della scansione non consente di estrarre il testo in modo affidabile.'}
                    </p>
                    <p className="text-[13px] text-[#7f1d1d]/80">
                      Carica un PDF più nitido oppure usa «Modifica» in alto per inserire manualmente i dati.
                    </p>
                  </div>
                </div>
              ) : doc.readStatus === 'too_large' ? (
                <div className="rounded-[18px] bg-[#fffbeb] border border-[#fde68a] p-5 flex items-start gap-3.5 text-[#78350f]">
                  <AlertTriangle className="w-5 h-5 text-[#d97706] shrink-0 mt-0.5" />
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[14.5px] font-semibold">
                      File troppo grande per il riepilogo automatico
                    </p>
                    <p className="text-[13.5px] leading-relaxed text-[#92400e]">
                      {doc.readErrorMessage ||
                        'Il documento supera il limite consigliato per la lettura automatica completa.'}
                    </p>
                    <p className="text-[13px] text-[#78350f]/80">
                      Comprimi il PDF oppure dividilo in sezioni più brevi e riprova.
                    </p>
                  </div>
                </div>
              ) : doc.aiOverviewSkipped ||
                (!doc.ocrApplied &&
                  typeof doc.summary === 'string' &&
                  doc.summary.toLowerCase().includes('riepilogo ai disattivato')) ? (
                <section
                  aria-label="Riepilogo AI non generato"
                  className="rounded-[20px] bg-gradient-to-b from-[#f4faf7] to-[#fafcfb] border border-[#dce8e2] p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-[#e5efea] text-[#0f6b52] flex items-center justify-center">
                        <Sparkles className="w-4 h-4" />
                      </span>
                      <span className="text-[14.5px] font-semibold text-[#123d30]">
                        Riepilogo AI non ancora generato
                      </span>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#eef2f0] text-[#5e6663] text-[12px] font-medium">
                      Solo locale
                    </span>
                  </div>

                  <p className="text-[14px] leading-relaxed text-[#3a4440]">
                    Questo documento è stato archiviato localmente senza analisi AI. Puoi generare ora il Riepilogo AI per estrarre punti chiave, categoria, scadenze ed eventuali anomalie.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      data-ripple="light"
                      data-generate-ai-overview-btn="true"
                      disabled={isGeneratingAi}
                      onClick={async () => {
                        setIsGeneratingAi(true);
                        try {
                          await generateDocumentAiOverview(doc.id);
                        } finally {
                          setIsGeneratingAi(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      {isGeneratingAi ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Generazione in corso...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Genera Riepilogo AI</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="flex items-start gap-1.5 pt-3 border-t border-[#e5eeea]/80 text-[11.5px] text-[#5e6663] leading-snug">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0f6b52] shrink-0 mt-0.5" />
                    <span>
                      Premendo «Genera Riepilogo AI», il contenuto del documento viene inviato all’AI esterna (Gemini) per l’analisi. House è un’AI e può commettere errori: verifica sempre i dati sul documento originale.
                    </span>
                  </p>
                </section>
              ) : (
                <section
                  aria-label="Riepilogo AI"
                  className="rounded-[20px] bg-gradient-to-b from-[#f4faf7] to-[#fafcfb] border border-[#e3ede8] p-5 sm:p-6 space-y-5"
                >
                  {/* AI Overview Header: One clear label + One calm status signal */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#e2f2ea] text-[#0f6b52] flex items-center justify-center">
                        <Sparkles className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[14px] font-semibold text-[#123d30]">
                        Riepilogo AI
                      </span>
                    </div>

                    {issues.length > 0 ? (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium ${
                          hasCriticalIssue
                            ? 'bg-[#feeceb] text-[#b42318]'
                            : 'bg-[#fef3c7] text-[#92400e]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            hasCriticalIssue ? 'bg-[#d92d20]' : 'bg-[#d97706]'
                          }`}
                        />
                        {issues.length === 1
                          ? '1 aspetto da verificare'
                          : `${issues.length} aspetti da verificare`}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#0f6b52]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Nessuna anomalia rilevata
                      </span>
                    )}
                  </div>

                  {/* Clean, Human-Readable Summary Paragraph */}
                  <p className="text-[15px] leading-[1.72] text-[#1f2623] whitespace-pre-line">
                    {displaySummary}
                  </p>

                  {/* Key Takeaways (for clean documents without issues) */}
                  {keyBullets.length > 0 && (
                    <div className="pt-4 border-t border-[#e5eeea] space-y-2">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#5e6b66]">
                        In breve
                      </p>
                      <ul className="space-y-1.5">
                        {keyBullets.map((bullet, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-[14px] leading-relaxed text-[#252d2a]"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0f6b52] shrink-0 mt-[9px]" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Focused "Da verificare" list (no nested boxes-in-boxes) */}
                  {issues.length > 0 && (
                    <div className="pt-4 border-t border-[#e5eeea] space-y-3">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#5e6b66]">
                        Da verificare
                      </p>
                      <ul className="space-y-2.5">
                        {issues.map((issue, idx) => {
                          const isError = issue.severity === 'error';
                          const isWarning = issue.severity === 'warning';
                          return (
                            <li
                              key={`${issue.kind}-${idx}`}
                              className="flex items-start gap-3 text-[14px] leading-relaxed text-[#222825]"
                            >
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 mt-[8px] ${
                                  isError
                                    ? 'bg-[#dc2626]'
                                    : isWarning
                                      ? 'bg-[#d97706]'
                                      : 'bg-[#3b82f6]'
                                }`}
                                title={
                                  isError ? 'Critico' : isWarning ? 'Attenzione' : 'Nota'
                                }
                              />
                              <span className="flex-1 min-w-0">
                                <strong className="font-semibold text-[12px] mr-1.5 text-[#37413d]">
                                  {isError ? 'Critico:' : isWarning ? 'Attenzione:' : 'Nota:'}
                                </strong>
                                {issue.message}
                              </span>
                              {typeof issue.page === 'number' && (
                                <button
                                  type="button"
                                  onClick={() => openDocumentInNewTab(doc.id)}
                                  className="min-h-[24px] px-2.5 py-1 rounded-full bg-white hover:bg-[#edf5f1] border border-[#dbe4df] text-[12px] font-medium text-[#3b4742] hover:text-[#0f6b52] transition-colors shrink-0 cursor-pointer"
                                  title={`Apri pagina ${issue.page} nel documento completo`}
                                >
                                  Pag. {issue.page}
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  <p className="pt-3 border-t border-[#e5eeea]/80 text-[11.5px] text-[#737c79]">
                    House è un’AI e può commettere errori: verifica sempre i dati sul documento originale.
                  </p>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Balanced Footer Bar */}
        <div className="px-6 py-3.5 bg-white border-t border-[#eff2f1] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center h-9 px-4 rounded-full text-[#4a524f] hover:bg-[#f2f5f3] text-[13px] font-medium cursor-pointer"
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
                <button
                  type="button"
                  onClick={() => openDocumentInNewTab(doc.id)}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white hover:bg-[#f2f6f4] border border-[#d6dfdb] text-[#181c1a] text-[13px] font-medium transition-colors cursor-pointer"
                  title="Apri il documento completo in una nuova scheda dell’app"
                >
                  <Eye className="w-4 h-4 text-[#0f6b52]" />
                  <span>Documento completo</span>
                </button>

                {existingDocChatCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      openDocumentChat(doc.id, { fresh: true });
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#f3f6f4] hover:bg-[#e7eeea] text-[#181c1a] text-[13px] font-medium cursor-pointer"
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
