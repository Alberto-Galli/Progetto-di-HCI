import React, { useEffect, useState } from 'react';
import {
  X,
  Upload,
  Folder,
  FolderPlus,
  FileText,
  Image as ImageIcon,
  FileType,
  File as FileIcon,
  Check,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FolderOpen,
  RotateCcw,
  Loader2,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { COLOR_PRESETS } from '../data/mockData';
import type { ChatSourceItem, DocumentFormat, DocumentItem } from '../types/app';

interface UploadOutcome {
  uploadedDocs: DocumentItem[];
  failedFiles: Array<{ name: string; reason: string }>;
  folderId: string | null;
  folderName: string;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function renderFormatIcon(format?: DocumentFormat, name?: string, mimeType?: string) {
  const ext = name?.split('.').pop()?.toLowerCase() ?? '';
  if (format === 'PDF' || mimeType === 'application/pdf' || ext === 'pdf') {
    return <FileText className="w-4 h-4 text-[#d13b3b] shrink-0" />;
  }
  if (
    format === 'JPEG' ||
    format === 'PNG' ||
    format === 'WEBP' ||
    mimeType?.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)
  ) {
    return <ImageIcon className="w-4 h-4 text-[#2563eb] shrink-0" />;
  }
  if (format === 'TXT' || mimeType === 'text/plain' || ext === 'txt' || ext === 'md') {
    return <FileType className="w-4 h-4 text-[#0f6b52] shrink-0" />;
  }
  return <FileIcon className="w-4 h-4 text-[#616161] shrink-0" />;
}

interface HomeUploadModalProps {
  files?: File[];
  onRemoveFile?: (index: number) => void;
  initialFolderId?: string | null;
  sourceItem?: ChatSourceItem | null;
  onConfirmSourceSave?: (
    folderId: string | null,
    options?: { skipAiOverview?: boolean }
  ) => void;
  onCancel: () => void;
  onCompleted: () => void;
}

export const HomeUploadModal: React.FC<HomeUploadModalProps> = ({
  files = [],
  onRemoveFile,
  initialFolderId = null,
  sourceItem = null,
  onConfirmSourceSave,
  onCancel,
  onCompleted,
}) => {
  const {
    folders,
    createFolder,
    addUploadedDocument,
    setHighlightedArchiveDocIds,
    navigateTo,
    showToast,
  } = useAppState();

  const isSourceSaveMode = Boolean(sourceItem);
  const hasItems = isSourceSaveMode || files.length > 0;

  // Default destination is initialFolderId (Archivio root if omitted)
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(initialFolderId);
  const [generateAiOverview, setGenerateAiOverview] = useState<boolean>(true);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState<string>(COLOR_PRESETS[0]);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadOutcome, setUploadOutcome] = useState<UploadOutcome | null>(null);

  // Close cleanly on Escape
  useEffect(() => {
    if (!hasItems && !uploadOutcome) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        if (uploadOutcome) {
          onCompleted();
        } else {
          onCancel();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasItems, isSaving, onCancel, onCompleted, uploadOutcome]);

  if (!hasItems && !uploadOutcome) return null;

  const selectedFolder = selectedFolderId
    ? folders.find((f) => f.id === selectedFolderId) ?? null
    : null;
  const destinationLabel = selectedFolder ? selectedFolder.name : 'Archivio';

  const handleCreateQuickFolder = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const created = createFolder(trimmed, selectedFolderId, newFolderColor);
    setSelectedFolderId(created.id);
    setNewFolderName('');
    setNewFolderColor(COLOR_PRESETS[0]);
    setIsCreatingFolder(false);
  };

  const handleConfirmUpload = async () => {
    if (isSaving) return;

    if (isSourceSaveMode) {
      onConfirmSourceSave?.(selectedFolderId, { skipAiOverview: !generateAiOverview });
      onCompleted();
      return;
    }

    if (files.length === 0) return;
    setIsSaving(true);
    const uploadedDocs: DocumentItem[] = [];
    const failedFiles: Array<{ name: string; reason: string }> = [];

    try {
      for (const file of files) {
        try {
          const created = await addUploadedDocument(file, {
            openPreview: false,
            folderId: selectedFolderId,
            silentToast: true,
            skipAiOverview: !generateAiOverview,
          });
          if (created) {
            uploadedDocs.push(created);
          } else {
            failedFiles.push({
              name: file.name,
              reason: 'Formato non supportato. Usa PDF, immagini (JPG/PNG/WEBP) o TXT.',
            });
          }
        } catch (err) {
          failedFiles.push({
            name: file.name,
            reason:
              err instanceof Error
                ? err.message
                : 'Errore imprevisto durante il salvataggio del file.',
          });
        }
      }

      if (uploadedDocs.length > 0 && failedFiles.length === 0) {
        showToast(
          uploadedDocs.length === 1
            ? `1 documento caricato in «${destinationLabel}»`
            : `${uploadedDocs.length} documenti caricati in «${destinationLabel}»`,
          'success'
        );
      } else if (failedFiles.length > 0 && uploadedDocs.length === 0) {
        showToast('Errore durante il caricamento dei documenti', 'warning');
      }

      setUploadOutcome({
        uploadedDocs,
        failedFiles,
        folderId: selectedFolderId,
        folderName: destinationLabel,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenInArchive = () => {
    if (!uploadOutcome || uploadOutcome.uploadedDocs.length === 0) return;
    setHighlightedArchiveDocIds(uploadOutcome.uploadedDocs.map((d) => d.id));
    const targetRoute = uploadOutcome.folderId
      ? `/archive/folder/${encodeURIComponent(uploadOutcome.folderId)}`
      : '/archive';
    const targetTitle = uploadOutcome.folderId ? uploadOutcome.folderName : 'Archivio';
    onCompleted();
    navigateTo(targetRoute, targetTitle, 'library');
  };

  const renderFolderTree = (parentId: string | null, depth = 1): React.ReactNode => {
    const children = folders.filter((f) => f.parentId === parentId);
    return children.map((f) => {
      const isSelected = selectedFolderId === f.id;
      return (
        <React.Fragment key={f.id}>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => setSelectedFolderId(f.id)}
            style={{ paddingLeft: `${12 + depth * 18}px` }}
            className={`w-full flex items-center justify-between gap-2 py-2 pr-3 rounded-[10px] text-left text-[13.5px] transition-colors cursor-pointer ${
              isSelected
                ? 'bg-[#e8f5ef] text-[#0f6b52] font-semibold'
                : 'hover:bg-[#f5f7f6] text-[#1c1c1c]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Folder className="w-4 h-4 shrink-0" style={{ color: f.color }} />
              <span className="truncate">{f.name}</span>
            </span>
            {isSelected && <Check className="w-4 h-4 text-[#0f6b52] shrink-0" />}
          </button>
          {renderFolderTree(f.id, depth + 1)}
        </React.Fragment>
      );
    });
  };

  if (uploadOutcome) {
    const isFullSuccess =
      uploadOutcome.uploadedDocs.length > 0 && uploadOutcome.failedFiles.length === 0;
    const isPartial =
      uploadOutcome.uploadedDocs.length > 0 && uploadOutcome.failedFiles.length > 0;
    const isFullError = uploadOutcome.uploadedDocs.length === 0;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Esito caricamento documenti"
        data-upload-outcome={isFullSuccess ? 'success' : isPartial ? 'partial' : 'error'}
        className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
        onClick={onCompleted}
      >
        <div
          className="w-full max-w-[520px] max-h-[88vh] bg-white rounded-[28px] border border-[#e3e8e6] shadow-[0_22px_72px_rgba(0,0,0,0.22)] flex flex-col overflow-hidden animate-modal-in"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Result Header */}
          <div className="px-6 pt-6 pb-4 border-b border-[#eff2f1] flex items-start justify-between gap-3 shrink-0">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                  isFullSuccess
                    ? 'bg-[#edf5f1] border-[#cde3d8] text-[#0f6b52]'
                    : isPartial
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {isFullSuccess ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : isPartial ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : (
                  <XCircle className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-[19px] font-semibold text-[#141414] leading-tight">
                  {isFullSuccess
                    ? 'Caricamento completato'
                    : isPartial
                      ? 'Caricamento completato con errori'
                      : 'Errore durante il caricamento'}
                </h2>
                <p className="text-[13.5px] text-[#5e6663] mt-0.5">
                  {isFullSuccess
                    ? uploadOutcome.uploadedDocs.length === 1
                      ? `1 documento salvato correttamente in «${uploadOutcome.folderName}».`
                      : `${uploadOutcome.uploadedDocs.length} documenti salvati correttamente in «${uploadOutcome.folderName}».`
                    : isPartial
                      ? `${uploadOutcome.uploadedDocs.length} caricati in «${uploadOutcome.folderName}», ${uploadOutcome.failedFiles.length} non riusciti.`
                      : 'Nessun documento è stato salvato in Archivio. Controlla i dettagli qui sotto.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCompleted}
              className="w-9 h-9 rounded-full bg-[#f4f6f5] hover:bg-[#e8eeeb] flex items-center justify-center text-[#4a524f] cursor-pointer shrink-0"
              aria-label="Chiudi schermata esito upload"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Result Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {uploadOutcome.uploadedDocs.length > 0 && (
              <section className="space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[#0f6b52]">
                  Caricati con successo ({uploadOutcome.uploadedDocs.length})
                </p>
                <div className="space-y-1.5">
                  {uploadOutcome.uploadedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-[#f4faf7] border border-[#d6e9df]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderFormatIcon(doc.format, doc.name, doc.mimeType)}
                        <div className="min-w-0">
                          <p
                            className="text-[13.5px] font-semibold text-[#141414] truncate"
                            title={doc.name}
                          >
                            {doc.name}
                          </p>
                          <p className="text-[11.5px] text-[#5e6663]">
                            {doc.format} · {doc.size} · {uploadOutcome.folderName}
                          </p>
                          {(doc.readStatus === 'unreadable' || doc.readStatus === 'too_large') && (
                            <p className="text-[11.5px] text-amber-700 font-medium mt-0.5">
                              Salvato in Archivio, ma l’estrazione testo ha rilevato un problema.
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#def0e5] text-[#0f6b52] text-[11px] font-semibold shrink-0">
                        Nuovo
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {uploadOutcome.failedFiles.length > 0 && (
              <section className="space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-red-700">
                  File non caricati ({uploadOutcome.failedFiles.length})
                </p>
                <div className="space-y-1.5">
                  {uploadOutcome.failedFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-red-50/70 border border-red-200/80"
                    >
                      <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[#141414] truncate">
                          {f.name}
                        </p>
                        <p className="text-[12px] text-red-700 leading-snug">{f.reason}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Result Footer Actions */}
          <div className="px-6 py-4 border-t border-[#eff2f1] bg-[#fafcfb] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            {isFullError && (
              <button
                type="button"
                onClick={() => setUploadOutcome(null)}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-[#dce2df] bg-white hover:bg-[#f4f6f5] text-[13.5px] font-semibold text-[#1c1c1c] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Riprova</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCompleted}
              className="h-10 px-5 rounded-full border border-[#dce2df] bg-white hover:bg-[#f4f6f5] text-[13.5px] font-semibold text-[#1c1c1c] cursor-pointer"
            >
              Chiudi
            </button>

            {uploadOutcome.uploadedDocs.length > 0 && (
              <button
                type="button"
                onClick={handleOpenInArchive}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold shadow-xs cursor-pointer transition-colors"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Visualizza in Archivio</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={() => {
        if (!isSaving) onCancel();
      }}
    >
      <div
        className="w-full max-w-[540px] max-h-[88vh] bg-white rounded-[28px] border border-[#e3e8e6] shadow-[0_22px_72px_rgba(0,0,0,0.22)] flex flex-col overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#eff2f1] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#edf5f1] border border-[#cde3d8] flex items-center justify-center text-[#0f6b52] shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[19px] font-semibold text-[#141414] leading-tight">
                {isSourceSaveMode ? 'Salva in Archivio' : 'Carica documenti'}
              </h2>
              <p className="text-[13px] text-[#6b7270]">
                {isSourceSaveMode
                  ? 'Scegli la cartella di destinazione per questo allegato'
                  : files.length === 1
                    ? '1 file pronto per il caricamento'
                    : `${files.length} file pronti per il caricamento`}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onCancel}
            className="w-9 h-9 rounded-full bg-[#f4f6f5] hover:bg-[#e8eeeb] flex items-center justify-center text-[#4a524f] cursor-pointer shrink-0 disabled:opacity-50"
            aria-label="Chiudi finestra upload"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* 1. Selected Documents Summary */}
          <section className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#7a8380]">
              {isSourceSaveMode
                ? 'Documento da salvare'
                : `Documenti selezionati (${files.length})`}
            </p>
            <div className="max-h-[156px] overflow-y-auto space-y-1.5 pr-1">
              {isSourceSaveMode && sourceItem ? (
                <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#f7f9f8] border border-[#e7ecea]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderFormatIcon(
                      sourceItem.format,
                      sourceItem.name,
                      sourceItem.transientDoc?.mimeType
                    )}
                    <div className="min-w-0">
                      <p
                        className="text-[13.5px] font-medium text-[#141414] truncate"
                        title={sourceItem.name}
                      >
                        {sourceItem.name}
                      </p>
                      <p className="text-[11.5px] text-[#737b78]">
                        {sourceItem.format} · {sourceItem.size}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                files.map((file, idx) => (
                  <div
                    key={`${file.name}-${file.size}-${idx}`}
                    className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#f7f9f8] border border-[#e7ecea]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {renderFormatIcon(undefined, file.name, file.type)}
                      <div className="min-w-0">
                        <p
                          className="text-[13.5px] font-medium text-[#141414] truncate"
                          title={file.name}
                        >
                          {file.name}
                        </p>
                        <p className="text-[11.5px] text-[#737b78]">{formatFileSize(file.size)}</p>
                      </div>
                    </div>
                    {onRemoveFile && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onRemoveFile(idx)}
                        className="w-7 h-7 rounded-full hover:bg-[#e7ecea] flex items-center justify-center text-[#737b78] hover:text-[#141414] cursor-pointer shrink-0 disabled:opacity-40"
                        title={`Rimuovi ${file.name}`}
                        aria-label={`Rimuovi ${file.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* 2. Destination Folder Selection + 3. Quick New Folder Creation */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-[#7a8380]">
                Cartella di destinazione
              </p>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsCreatingFolder((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0f6b52] hover:text-[#0b5641] px-2.5 py-1 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] cursor-pointer transition-colors disabled:opacity-50"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{isCreatingFolder ? 'Chiudi' : 'Nuova cartella'}</span>
              </button>
            </div>

            {/* Inline Quick Create Folder Box */}
            {isCreatingFolder && (
              <div className="rounded-2xl bg-[#f5faf7] border border-[#cde3d8] p-3.5 space-y-3 animate-modal-in">
                <p className="text-[12px] text-[#4b5a54]">
                  Verrà creata dentro{' '}
                  <strong className="text-[#0f6b52]">{destinationLabel}</strong> e selezionata
                  automaticamente.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateQuickFolder();
                      }
                    }}
                    placeholder="Nome cartella (es. Bollette 2026)"
                    className="flex-1 h-9 px-3 rounded-xl bg-white border border-[#d6e4dd] focus:border-[#0f6b52] outline-none text-[13.5px] text-[#141414] placeholder:text-[#8f9995]"
                  />
                  <button
                    type="button"
                    disabled={!newFolderName.trim()}
                    onClick={handleCreateQuickFolder}
                    className="h-9 px-4 rounded-xl bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Crea
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {COLOR_PRESETS.slice(0, 8).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewFolderColor(c)}
                      className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                        newFolderColor === c ? 'ring-2 ring-offset-2 ring-[#141414] scale-105' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Colore cartella ${c}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Hierarchical Folder Tree (Default: Archivio root) */}
            <div className="max-h-[210px] overflow-y-auto border border-[#e7ecea] rounded-2xl p-2 space-y-0.5 bg-white">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setSelectedFolderId(null)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-left text-[13.5px] transition-colors cursor-pointer ${
                  selectedFolderId === null
                    ? 'bg-[#e8f5ef] text-[#0f6b52] font-semibold'
                    : 'hover:bg-[#f5f7f6] text-[#1c1c1c]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Folder className="w-4 h-4 text-[#0f6b52] shrink-0" />
                  <span>Archivio</span>
                </span>
                {selectedFolderId === null && <Check className="w-4 h-4 text-[#0f6b52] shrink-0" />}
              </button>
              {renderFolderTree(null, 1)}
            </div>
          </section>

          {/* AI Overview Opt-in / Opt-out Switch + Honest Privacy Notice */}
          <section className="rounded-2xl border border-[#e3eae6] bg-[#f7faf8] px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    generateAiOverview
                      ? 'bg-[#def0e5] text-[#0f6b52]'
                      : 'bg-[#e7ecea] text-[#6b7270]'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#141414] leading-tight">
                    {isSourceSaveMode ? 'Includi Riepilogo AI' : 'Genera Riepilogo AI'}
                  </p>
                  <p className="text-[11.5px] text-[#5e6663] leading-snug mt-0.5">
                    {generateAiOverview
                      ? 'Estrae riepilogo, categoria, scadenze e anomalie'
                      : 'Disattivato: salva il documento senza riepilogo AI'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                data-upload-ai-overview-toggle="true"
                aria-checked={generateAiOverview}
                aria-label="Attiva o disattiva Riepilogo AI all’archiviazione"
                disabled={isSaving}
                onClick={() => setGenerateAiOverview((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                  generateAiOverview
                    ? 'bg-[#0f6b52] border-[#0f6b52]'
                    : 'bg-[#d5ddda] border-[#c4ceca]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    generateAiOverview ? 'translate-x-[22px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>

            <p className="flex items-start gap-1.5 pt-2 border-t border-[#e5ede9] text-[11.5px] text-[#5e6663] leading-snug">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0f6b52] shrink-0 mt-0.5" />
              <span>
                {generateAiOverview
                  ? 'I file restano salvati localmente su questo dispositivo; il contenuto viene inviato all’AI esterna (Gemini) solo per generare il riepilogo.'
                  : 'Modalità solo locale: il file viene archiviato sul dispositivo senza riepilogo AI.'}
              </span>
            </p>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#eff2f1] bg-[#fafcfb] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[12.5px] text-[#6b7270] truncate">
            Destinazione: <strong className="text-[#141414]">{destinationLabel}</strong>
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isSaving}
              onClick={onCancel}
              className="h-10 px-5 rounded-full border border-[#dce2df] bg-white hover:bg-[#f4f6f5] text-[13.5px] font-semibold text-[#1c1c1c] cursor-pointer disabled:opacity-50"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={isSaving || (!isSourceSaveMode && files.length === 0)}
              onClick={() => void handleConfirmUpload()}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold shadow-xs cursor-pointer disabled:opacity-55"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Caricamento...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>{isSourceSaveMode ? 'Salva in Archivio' : 'Carica'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
