import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  FileText,
  Loader2,
  PanelRightOpen,
  Pencil,
  RotateCcw,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { formatItalianLongDate } from '../agent/calendarUtils';
import type { ChatFlowId, DocumentEditDiff, DocumentItem } from '../types/app';

const MAX_DIFF_VALUE_LENGTH = 240;

function truncateDiffValue(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= MAX_DIFF_VALUE_LENGTH) return trimmed;
  return `${trimmed.slice(0, MAX_DIFF_VALUE_LENGTH).trimEnd()}…`;
}

export interface DocumentDiffCardProps {
  diff: DocumentEditDiff;
  onOpenSidePanel: (diff: DocumentEditDiff) => void;
  onRevert: (diff: DocumentEditDiff) => void;
}

export const DocumentDiffCard: React.FC<DocumentDiffCardProps> = ({
  diff,
  onOpenSidePanel,
  onRevert,
}) => {
  const isReverted = Boolean(diff.reverted);

  return (
    <div
      className={`mt-3 rounded-[20px] border overflow-hidden transition-colors ${
        isReverted
          ? 'bg-[#f8faf9] border-[#dce3e0]'
          : 'bg-white border-[#cde2d8] shadow-[0_6px_20px_rgba(15,107,82,0.06)]'
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#f7faf8] border-b border-[#e5eeea] flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
              isReverted
                ? 'bg-[#eff2f1] border-[#dce3e0] text-[#6b7270]'
                : 'bg-[#edf5f1] border-[#cde2d8] text-[#0f6b52]'
            }`}
          >
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-[#141414] truncate">
              {diff.docName}
            </p>
            <p className="text-[11.5px] text-[#6b7270]">
              {diff.changes.length === 1
                ? '1 campo aggiornato'
                : `${diff.changes.length} campi aggiornati`}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
            isReverted
              ? 'bg-[#eaeef0] text-[#56605d]'
              : 'bg-[#def0e5] text-[#0f6b52]'
          }`}
        >
          {isReverted && <Check className="w-3 h-3" />}
          {isReverted ? 'Ripristinato' : 'Modificato'}
        </span>
      </div>

      {/* Field-by-field Prima -> Dopo */}
      <div className="p-4 space-y-3">
        {diff.changes.map((change, idx) => {
          const beforeText = change.before?.trim() ?? '';
          const afterText = change.after?.trim() ?? '';
          return (
            <div
              key={`${change.field}-${idx}`}
              className="rounded-xl bg-[#fafcfb] border border-[#ebf0ee] p-3 space-y-2"
            >
              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67]">
                {change.label}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <span className="block text-[10.5px] font-medium text-[#8a9390] mb-1">
                    Prima
                  </span>
                  <div
                    className={`rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug break-words ${
                      beforeText
                        ? 'bg-red-50 text-red-800 line-through'
                        : 'bg-[#f2f4f3] text-[#7a8380] italic'
                    }`}
                  >
                    {beforeText ? truncateDiffValue(beforeText) : 'Vuoto'}
                  </div>
                </div>

                <ArrowRight
                  className="w-4 h-4 text-[#0f6b52] shrink-0 self-center rotate-90 sm:rotate-0"
                  aria-hidden="true"
                />

                <div className="flex-1 min-w-0">
                  <span className="block text-[10.5px] font-medium text-[#8a9390] mb-1">
                    Dopo
                  </span>
                  <div
                    className={`rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug break-words ${
                      afterText
                        ? 'bg-[#edf5f1] text-[#0f6b52] font-medium'
                        : 'bg-[#f2f4f3] text-[#7a8380] italic'
                    }`}
                  >
                    {afterText ? truncateDiffValue(afterText) : 'Vuoto'}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Actions */}
      <div className="px-4 pb-3.5 pt-1 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenSidePanel(diff)}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[12.5px] font-semibold shadow-2xs transition-colors cursor-pointer"
        >
          <PanelRightOpen className="w-3.5 h-3.5" />
          <span>Verifica a fianco</span>
        </button>

        {isReverted ? (
          <span className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#eef2f0] text-[#4d5955] text-[12.5px] font-semibold">
            <Check className="w-3.5 h-3.5 text-[#0f6b52]" />
            <span>Ripristinato</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onRevert(diff)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#cbd5d1] bg-white hover:bg-[#f7faf8] text-[#1f2926] text-[12.5px] font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#5f6b67]" />
            <span>Ripristina prima</span>
          </button>
        )}
      </div>
    </div>
  );
};

export interface ChatDocumentDiffPanelProps {
  docId: string;
  highlightedDiff?: DocumentEditDiff | null;
  onClose: () => void;
  embedded?: boolean;
}

interface DraftDocumentFields {
  name: string;
  category: string;
  expirationLabel: string;
  expirationDate: string;
  property: string;
  summary: string;
  highlightedClause: string;
  extractedText: string;
}

const UpdatedBadge: React.FC = () => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#def0e5] text-[#0f6b52] text-[10.5px] font-semibold shrink-0">
    <Check className="w-2.5 h-2.5" />
    Aggiornato
  </span>
);

function buildDraftFromDoc(doc: DocumentItem): DraftDocumentFields {
  return {
    name: doc.name ?? '',
    category: doc.category ?? '',
    expirationLabel: doc.expirationLabel ?? '',
    expirationDate: (doc.expirationDate ?? doc.expiryDate ?? '').slice(0, 10),
    property: doc.property ?? '',
    summary: doc.summary ?? doc.excerptBody ?? '',
    highlightedClause: doc.highlightedClause ?? '',
    extractedText: doc.extractedText ?? doc.excerptBody ?? '',
  };
}

export const ChatDocumentDiffPanel: React.FC<ChatDocumentDiffPanelProps> = ({
  docId,
  highlightedDiff,
  onClose,
  embedded = false,
}) => {
  const {
    documents,
    chatSources,
    documentChatSources,
    updateDocumentContent,
    generateDocumentAiOverview,
  } = useAppState();
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const doc = useMemo<DocumentItem | null>(() => {
    const archived = documents.find((d) => d.id === docId);
    if (archived) return archived;

    for (const flowId of Object.keys(chatSources) as ChatFlowId[]) {
      const match = chatSources[flowId]?.find(
        (s) => s.transientDoc?.id === docId || s.docId === docId || s.id === docId
      );
      if (match?.transientDoc) return match.transientDoc;
    }

    for (const key of Object.keys(documentChatSources)) {
      const match = documentChatSources[key]?.find(
        (s) => s.transientDoc?.id === docId || s.docId === docId || s.id === docId
      );
      if (match?.transientDoc) return match.transientDoc;
    }

    return null;
  }, [documents, chatSources, documentChatSources, docId]);

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<DraftDocumentFields>(() =>
    doc
      ? buildDraftFromDoc(doc)
      : {
          name: '',
          category: '',
          expirationLabel: '',
          expirationDate: '',
          property: '',
          summary: '',
          highlightedClause: '',
          extractedText: '',
        }
  );
  const [justSaved, setJustSaved] = useState(false);

  // Reset edit mode whenever switching to another document
  useEffect(() => {
    setIsEditing(false);
    setJustSaved(false);
  }, [docId]);

  // Clear saved badge after a short period
  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 2600);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  // Escape closes edit mode first, otherwise closes the side panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (isEditing) {
        setIsEditing(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditing, onClose]);

  const activeDiff =
    highlightedDiff && highlightedDiff.docId === docId ? highlightedDiff : null;

  const changedFields = useMemo(() => {
    if (!activeDiff || activeDiff.reverted) return new Set<string>();
    return new Set(activeDiff.changes.map((c) => c.field));
  }, [activeDiff]);

  const handleEnterEdit = () => {
    if (!doc) return;
    setDraft(buildDraftFromDoc(doc));
    setIsEditing(true);
    setJustSaved(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;
    const trimmedName = draft.name.trim();
    if (!trimmedName) return;

    updateDocumentContent(doc.id, {
      name: trimmedName,
      category: draft.category.trim() || undefined,
      expirationLabel: draft.expirationLabel.trim() || undefined,
      expirationDate: draft.expirationDate.trim() ? draft.expirationDate.trim() : null,
      property: draft.property.trim(),
      summary: draft.summary.trim(),
      highlightedClause: draft.highlightedClause.trim() || undefined,
      extractedText: draft.extractedText,
    });
    setIsEditing(false);
    setJustSaved(true);
  };

  const expirationIso = doc?.expirationDate ?? doc?.expiryDate ?? null;
  const formattedExpiration = expirationIso
    ? formatItalianLongDate(expirationIso)
    : '';
  const summaryText = doc?.summary?.trim() || doc?.excerptBody?.trim() || '';
  const fullText = doc?.extractedText?.trim() || doc?.excerptBody?.trim() || '';

  return (
    <>
      {/* Narrow-screen backdrop (when not embedded) */}
      {!embedded && (
        <div
          className="fixed inset-0 bg-black/25 backdrop-blur-[1px] z-40 lg:hidden animate-backdrop-in"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Verifica documento a fianco"
        className={
          embedded
            ? 'flex-1 w-full bg-white flex flex-col min-h-0 h-full overflow-hidden'
            : 'fixed inset-y-0 right-0 z-50 w-full max-w-[460px] lg:static lg:z-auto lg:w-[400px] xl:w-[440px] lg:max-w-none shrink-0 bg-white border-l border-[#e3e8e6] shadow-[-12px_0_40px_rgba(0,0,0,0.12)] lg:shadow-none flex flex-col min-h-0 h-full overflow-hidden'
        }
      >
        {/* Panel Header */}
        <div className="px-4 py-3.5 bg-[#fafcfb] border-b border-[#e8eeeb] flex items-start justify-between gap-2.5 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#edf5f1] border border-[#cde2d8] flex items-center justify-center text-[#0f6b52] shrink-0 mt-0.5">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-[14.5px] font-semibold text-[#141414] truncate">
                  {doc?.name ?? 'Documento'}
                </h2>
                {changedFields.has('name') && <UpdatedBadge />}
              </div>

              {doc && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11.5px] text-[#636e6a]">
                  {doc.category && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f0f4f2] text-[#3d4945] font-medium">
                      <Tag className="w-3 h-3 text-[#0f6b52]" />
                      {doc.category}
                    </span>
                  )}
                  {(doc.expirationLabel || formattedExpiration) && (
                    <span className="inline-flex items-center gap-1 text-[#0f6b52] font-medium">
                      <Calendar className="w-3 h-3 shrink-0" />
                      {doc.expirationLabel
                        ? `${doc.expirationLabel}${formattedExpiration ? `: ${formattedExpiration}` : ''}`
                        : `Scadenza: ${formattedExpiration}`}
                    </span>
                  )}
                  {doc.isTransient && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#fff2c9] text-[#6e5200] text-[10.5px] font-semibold">
                      Solo in chat
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {doc && !isEditing && (
              <button
                type="button"
                onClick={handleEnterEdit}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[#c9dad2] bg-white hover:bg-[#edf5f1] text-[#0f6b52] text-[12px] font-semibold transition-colors cursor-pointer"
                title="Modifica a mano"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Modifica a mano</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#616161] hover:bg-[#edf0ef] transition-colors cursor-pointer"
              title="Chiudi pannello"
              aria-label="Chiudi pannello documento"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!doc ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[#f3f6f5] border border-[#e4eae7] flex items-center justify-center text-[#7c8582]">
              <FileText className="w-5 h-5" />
            </div>
            <p className="text-[15px] font-semibold text-[#141414]">
              Documento non trovato
            </p>
            <p className="text-[13px] text-[#6b7270] max-w-[260px]">
              Il documento potrebbe essere stato rimosso dall’archivio o dalla conversazione.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-full bg-[#0f6b52] text-white text-[13px] font-semibold cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        ) : isEditing ? (
          <form
            onSubmit={handleSaveEdit}
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            <div className="flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll p-4 space-y-3.5">
              <div>
                <label
                  htmlFor="diff-panel-name"
                  className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                >
                  Titolo
                </label>
                <input
                  id="diff-panel-name"
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                  required
                  className="w-full h-9 px-3 rounded-xl bg-white border border-[#d4ddd9] text-[13.5px] text-[#141414] focus:border-[#0f6b52] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="diff-panel-category"
                    className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                  >
                    Categoria
                  </label>
                  <input
                    id="diff-panel-category"
                    type="text"
                    value={draft.category}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, category: e.target.value }))
                    }
                    placeholder="Es. Contratto, Bolletta…"
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#d4ddd9] text-[13.5px] text-[#141414] focus:border-[#0f6b52] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="diff-panel-property"
                    className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                  >
                    Immobile
                  </label>
                  <input
                    id="diff-panel-property"
                    type="text"
                    value={draft.property}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, property: e.target.value }))
                    }
                    placeholder="Es. Via Roma 12"
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#d4ddd9] text-[13.5px] text-[#141414] focus:border-[#0f6b52] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="diff-panel-expiration-label"
                    className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                  >
                    Tipo scadenza
                  </label>
                  <input
                    id="diff-panel-expiration-label"
                    type="text"
                    value={draft.expirationLabel}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, expirationLabel: e.target.value }))
                    }
                    placeholder="Es. Fine contratto"
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#d4ddd9] text-[13.5px] text-[#141414] focus:border-[#0f6b52] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="diff-panel-expiration-date"
                    className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                  >
                    Data scadenza
                  </label>
                  <input
                    id="diff-panel-expiration-date"
                    type="date"
                    value={draft.expirationDate}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, expirationDate: e.target.value }))
                    }
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#d4ddd9] text-[13.5px] text-[#141414] focus:border-[#0f6b52] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="diff-panel-summary"
                  className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                >
                  Riepilogo AI
                </label>
                <textarea
                  id="diff-panel-summary"
                  rows={3}
                  value={draft.summary}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, summary: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#d4ddd9] text-[13px] leading-relaxed text-[#141414] focus:border-[#0f6b52] focus:outline-none resize-y"
                />
              </div>

              <div>
                <label
                  htmlFor="diff-panel-clause"
                  className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                >
                  Passaggio evidenziato
                </label>
                <textarea
                  id="diff-panel-clause"
                  rows={3}
                  value={draft.highlightedClause}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, highlightedClause: e.target.value }))
                  }
                  placeholder="Nessun passaggio evidenziato"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#d4ddd9] text-[13px] leading-relaxed text-[#141414] focus:border-[#0f6b52] focus:outline-none resize-y"
                />
              </div>

              <div>
                <label
                  htmlFor="diff-panel-text"
                  className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#5f6b67] mb-1"
                >
                  Testo completo
                </label>
                <textarea
                  id="diff-panel-text"
                  rows={8}
                  value={draft.extractedText}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, extractedText: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#d4ddd9] text-[13px] leading-relaxed text-[#141414] focus:border-[#0f6b52] focus:outline-none resize-y"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[#e8eeeb] bg-[#fafcfb] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="h-9 px-4 rounded-full border border-[#cbd5d1] bg-white hover:bg-[#f4f7f6] text-[#1f2926] text-[13px] font-semibold transition-colors cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={!draft.name.trim()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] disabled:opacity-40 text-white text-[13px] font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Salva modifiche</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll p-4 space-y-4">
            {justSaved && (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#edf5f1] border border-[#cde2d8] text-[#0f6b52] text-[12.5px] font-medium">
                <Check className="w-4 h-4 shrink-0" />
                <span>Modifiche salvate nel documento.</span>
              </div>
            )}

            {activeDiff?.reverted && (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#f3f6f5] border border-[#dce3e0] text-[#4d5955] text-[12.5px]">
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Modifiche ripristinate alla versione precedente.</span>
              </div>
            )}

            {/* Metadata cards */}
            <div className="grid grid-cols-1 gap-2">
              <div
                className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 ${
                  changedFields.has('property')
                    ? 'border-[#e3efe9] border-l-4 border-l-[#28b28d] bg-[#f2f9f6]'
                    : 'bg-[#fafcfb] border-[#ebf0ee]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-[#707d79]">
                      Immobile
                    </span>
                    <span className="text-[13px] font-medium text-[#141414] truncate block">
                      {doc.property || 'Non specificato'}
                    </span>
                  </div>
                </div>
                {changedFields.has('property') && <UpdatedBadge />}
              </div>

              {(changedFields.has('category') ||
                changedFields.has('expirationLabel') ||
                changedFields.has('expirationDate')) && (
                <div className="rounded-xl px-3.5 py-2.5 border border-[#e3efe9] border-l-4 border-l-[#28b28d] bg-[#f2f9f6] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[#0f6b52]">
                      Dettagli aggiornati
                    </span>
                    <UpdatedBadge />
                  </div>
                  <div className="text-[12.5px] text-[#1f2926] space-y-1">
                    {changedFields.has('category') && (
                      <p>
                        <span className="font-semibold">Categoria:</span>{' '}
                        {doc.category || 'Non specificata'}
                      </p>
                    )}
                    {changedFields.has('expirationLabel') && (
                      <p>
                        <span className="font-semibold">Tipo scadenza:</span>{' '}
                        {doc.expirationLabel || 'Non specificato'}
                      </p>
                    )}
                    {changedFields.has('expirationDate') && (
                      <p>
                        <span className="font-semibold">Data scadenza:</span>{' '}
                        {formattedExpiration || 'Nessuna scadenza'}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Riepilogo AI */}
            <section
              className={`rounded-2xl p-3.5 border space-y-2 ${
                changedFields.has('summary')
                  ? 'border-[#cfe5db] border-l-4 border-l-[#28b28d] bg-[#f2f9f6]'
                  : 'bg-[#f7faf8] border-[#e6eeea]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[#0f6b52]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Riepilogo AI</span>
                </h3>
                {changedFields.has('summary') && <UpdatedBadge />}
              </div>
              <p className="text-[13.5px] leading-relaxed text-[#222b28] whitespace-pre-wrap">
                {summaryText || 'Nessun riepilogo disponibile.'}
              </p>
              {(doc.aiOverviewSkipped ||
                (!doc.ocrApplied &&
                  typeof doc.summary === 'string' &&
                  doc.summary.toLowerCase().includes('riepilogo ai disattivato'))) && (
                <button
                  type="button"
                  data-ripple="light"
                  disabled={isGeneratingAi}
                  onClick={async () => {
                    setIsGeneratingAi(true);
                    try {
                      await generateDocumentAiOverview(doc.id);
                    } finally {
                      setIsGeneratingAi(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[12.5px] font-semibold cursor-pointer disabled:opacity-60"
                >
                  {isGeneratingAi ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generazione...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Genera Riepilogo AI</span>
                    </>
                  )}
                </button>
              )}
              <p className="pt-1.5 border-t border-[#e2ebe6] text-[11px] text-[#737c79]">
                House è un’AI e può commettere errori: verifica sempre i dati sul documento originale.
              </p>
            </section>

            {/* Passaggio evidenziato */}
            {(doc.highlightedClause?.trim() || changedFields.has('highlightedClause')) && (
              <section
                className={`rounded-2xl p-3.5 border space-y-2 ${
                  changedFields.has('highlightedClause')
                    ? 'border-[#cfe5db] border-l-4 border-l-[#28b28d] bg-[#f2f9f6]'
                    : 'bg-[#fffaf0] border-[#f2e2be]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#6e5200]">
                    Passaggio evidenziato
                  </h3>
                  {changedFields.has('highlightedClause') && <UpdatedBadge />}
                </div>
                <p className="text-[13px] leading-relaxed text-[#2c2512] whitespace-pre-wrap">
                  {doc.highlightedClause?.trim() || 'Nessun passaggio evidenziato.'}
                </p>
              </section>
            )}

            {/* Testo completo */}
            <section
              className={`rounded-2xl p-3.5 border space-y-2 ${
                changedFields.has('extractedText')
                  ? 'border-[#cfe5db] border-l-4 border-l-[#28b28d] bg-[#f2f9f6]'
                  : 'bg-white border-[#e6eeea]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#5f6b67]">
                  Testo completo
                </h3>
                {changedFields.has('extractedText') && <UpdatedBadge />}
              </div>
              <div className="text-[13px] leading-relaxed text-[#1f2624] whitespace-pre-wrap break-words font-sans">
                {fullText || 'Nessun testo estratto disponibile per questo documento.'}
              </div>
            </section>
          </div>
        )}
      </aside>
    </>
  );
};
