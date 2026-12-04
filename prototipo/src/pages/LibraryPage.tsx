import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  Upload,
  Star,
  X,
  FolderPlus,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  FolderInput,
  Trash2,
  Share2,
  Printer,
  Check,
  ArrowUpNarrowWide,
  ArrowDownWideNarrow,
  Calendar,
  Clock,
  FolderOpen,
  Loader2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FolderModals, type FolderModalState } from '../components/FolderModals';
import { DocumentTypeIcon } from '../components/DocumentTypeIcon';
import type { ArchiveSortBy, DocumentItem, FolderItem } from '../types/app';

const ARCHIVE_DND_MIME = 'application/x-housedoc-item';

interface DragPayload {
  type: 'document' | 'folder';
  id: string;
}

function formatShortItalianDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function readDragPayload(e: React.DragEvent): DragPayload | null {
  const raw = e.dataTransfer.getData(ARCHIVE_DND_MIME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DragPayload;
    if ((parsed.type === 'document' || parsed.type === 'folder') && parsed.id) {
      return parsed;
    }
  } catch {
    // ignore malformed drag payload
  }
  return null;
}

function isArchiveDrag(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer.types).includes(ARCHIVE_DND_MIME);
}

interface FolderCardProps {
  folder: FolderItem;
  itemCount: number;
  isDropTarget: boolean;
  onOpen: () => void;
  onRename: () => void;
  onMove: () => void;
  onDelete: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

const FolderCard: React.FC<FolderCardProps> = ({
  folder,
  itemCount,
  isDropTarget,
  onOpen,
  onRename,
  onMove,
  onDelete,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onOpen();
      }}
      className={`group relative rounded-[18px] px-3.5 py-3 flex items-center gap-3 cursor-pointer transition-all select-none ${
        isDropTarget
          ? 'ring-2 ring-[#0f6b52] bg-[#def0e5]/75 scale-[1.01] shadow-sm'
          : 'bg-[#f8f9f9] border border-[#eaeded] hover:border-[#cfd8d5] hover:bg-[#f2f6f4]'
      }`}
    >
      {/* Compact stylized folder silhouette preserving its characteristic shape */}
      <div className="relative w-[48px] h-[38px] shrink-0 pointer-events-none">
        <div
          className="absolute top-0 left-0 w-[46%] h-[10px] rounded-t-[5px] opacity-85"
          style={{ backgroundColor: folder.color }}
        />
        <div className="absolute top-[5px] left-[3px] right-[3px] h-[8px] bg-white rounded-t-[4px] shadow-2xs" />
        <div
          className="absolute inset-x-0 bottom-0 top-[8px] rounded-[9px] shadow-2xs"
          style={{ backgroundColor: folder.color }}
        />
      </div>

      {/* Folder title & item count */}
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-[#141414] truncate">{folder.name}</p>
        <p className="text-[12px] text-[#737373]">
          {itemCount} {itemCount === 1 ? 'elemento' : 'elementi'}
        </p>
      </div>

      {/* Folder options */}
      <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="w-7 h-7 rounded-full hover:bg-black/8 flex items-center justify-center text-[#737373] hover:text-[#141414] cursor-pointer"
          aria-label={`Azioni per cartella ${folder.name}`}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-0 top-8 z-40 w-[160px] bg-white rounded-[14px] border border-[#e5e5e5] shadow-[0_12px_32px_rgba(0,0,0,0.14)] p-1.5 space-y-0.5 animate-modal-in">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpen();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#616161]" />
                Apri
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onRename();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[#616161]" />
                Rinomina
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onMove();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5 text-[#616161]" />
                Sposta in...
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Elimina
              </button>
            </div>
          </>
        )}
      </div>

      {isDropTarget && (
        <div className="pointer-events-none absolute inset-0 rounded-[18px] flex items-center justify-center bg-[#0f6b52]/10">
          <span className="px-2.5 py-0.5 rounded-full bg-[#0f6b52] text-white text-[11.5px] font-semibold shadow-sm">
            Rilascia qui
          </span>
        </div>
      )}
    </div>
  );
};

interface DocumentRowCardProps {
  doc: DocumentItem;
  selected: boolean;
  onToggleSelect: () => void;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onDragStart: (e: React.DragEvent) => void;
}

const DocumentRowCard: React.FC<DocumentRowCardProps> = ({
  doc,
  selected,
  onToggleSelect,
  onOpen,
  onToggleFavorite,
  onDragStart,
}) => {
  const archivedLabel = formatShortItalianDate(doc.archivedAt);
  const expiryLabel = formatShortItalianDate(doc.expirationDate ?? doc.expiryDate);

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onOpen();
      }}
      className={`group relative rounded-[18px] px-4 py-3 flex items-center gap-3.5 cursor-pointer transition-all border ${
        selected
          ? 'bg-[#eff8f4] border-[#0f6b52] shadow-[0_2px_10px_rgba(15,107,82,0.08)]'
          : 'bg-white border-[#eaeded] hover:border-[#cfd9d5] hover:bg-[#fafcfb] hover:shadow-[0_2px_8px_rgba(0,0,0,0.03)]'
      }`}
    >
      {/* 1. Left Selection Checkbox */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect();
        }}
        className={`w-5 h-5 rounded-[6px] border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
          selected
            ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
            : 'bg-white border-[#c6cecb] text-transparent hover:border-[#0f6b52]'
        }`}
        title={selected ? 'Deseleziona documento' : 'Seleziona documento'}
        aria-label={selected ? `Deseleziona ${doc.name}` : `Seleziona ${doc.name}`}
        aria-pressed={selected}
      >
        <Check className="w-3.5 h-3.5 stroke-[2.6]" />
      </button>

      {/* 2. File-Type Icon (Legal / Identity / Generic Docs) */}
      <DocumentTypeIcon doc={doc} size="md" />

      {/* 3. Title & Essential Metadata Only */}
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-semibold text-[#141414] truncate" title={doc.name}>
          {doc.name}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5 text-[12px] text-[#6b7270]">
          <span className="font-medium text-[#505754]">
            {doc.format} · {doc.size}
          </span>
          {doc.property && <span className="truncate max-w-[200px]">{doc.property}</span>}
          {archivedLabel && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-[#8a9390]" />
              {archivedLabel}
            </span>
          )}
          {expiryLabel && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff5d6] text-[#8a6100] font-semibold text-[11px]">
              <Calendar className="w-3 h-3" />
              Scad. {expiryLabel}
            </span>
          )}
        </div>
      </div>

      {/* 4. Favorite Star Indicator */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
          doc.isFavorite
            ? 'bg-[#fff5d6] text-[#d98a00]'
            : 'text-[#a3aba8] hover:bg-[#f1f3f2] hover:text-[#616161]'
        }`}
        title={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
        aria-label={doc.isFavorite ? `Rimuovi ${doc.name} dai preferiti` : `Aggiungi ${doc.name} ai preferiti`}
        aria-pressed={Boolean(doc.isFavorite)}
      >
        <Star className={`w-[18px] h-[18px] ${doc.isFavorite ? 'fill-current' : ''}`} />
      </button>
    </div>
  );
};

export const LibraryPage: React.FC = () => {
  const {
    documents,
    folders,
    librarySearchQuery,
    activeFolderId,
    archiveSortBy,
    archiveSortOrder,
    selectedDocumentIds,
    setLibrarySearchQuery,
    setActiveFolderId,
    openDocumentModal,
    toggleFavoriteDocument,
    moveFolder,
    moveDocument,
    setArchiveSortBy,
    toggleArchiveSortOrder,
    toggleSelectDocument,
    clearSelectedDocuments,
    openShareModal,
    triggerPrintDocument,
    getFolderBreadcrumb,
    navigateTo,
    addUploadedDocument,
  } = useAppState();

  const [folderModal, setFolderModal] = useState<FolderModalState>(null);
  const [dropTargetId, setDropTargetId] = useState<string | 'ROOT' | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedQuery = librarySearchQuery.trim().toLowerCase();
  const breadcrumb = useMemo(
    () => getFolderBreadcrumb(activeFolderId),
    [getFolderBreadcrumb, activeFolderId]
  );

  // Back arrow navigates up one folder level, or back to Home if at archive root
  const handleBackNavigation = () => {
    if (activeFolderId) {
      const currentFolder = folders.find((f) => f.id === activeFolderId);
      setActiveFolderId(currentFolder?.parentId ?? null);
    } else {
      navigateTo('/', 'Home', 'home');
    }
  };

  // Sub-folders in current folder (filtered by search query if active)
  const visibleFolders = useMemo(() => {
    const base = folders.filter((f) => {
      if (f.parentId !== activeFolderId) return false;
      if (!normalizedQuery) return true;
      return f.name.toLowerCase().includes(normalizedQuery);
    });

    return [...base].sort((a, b) => {
      const cmp = a.name.localeCompare(b.name, 'it');
      return archiveSortBy === 'name' && archiveSortOrder === 'desc' ? -cmp : cmp;
    });
  }, [folders, activeFolderId, normalizedQuery, archiveSortBy, archiveSortOrder]);

  // Documents in current folder, filtered in real time by search query + sorted
  const visibleDocs = useMemo(() => {
    const filtered = documents.filter((doc) => {
      if (doc.folderId !== activeFolderId) return false;
      if (!normalizedQuery) return true;
      return (
        doc.name.toLowerCase().includes(normalizedQuery) ||
        doc.property.toLowerCase().includes(normalizedQuery) ||
        (doc.category ?? '').toLowerCase().includes(normalizedQuery) ||
        doc.format.toLowerCase().includes(normalizedQuery)
      );
    });

    const dir = archiveSortOrder === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      if (archiveSortBy === 'name') {
        return a.name.localeCompare(b.name, 'it') * dir;
      }

      if (archiveSortBy === 'expirationDate') {
        const aExp = a.expirationDate ?? a.expiryDate ?? null;
        const bExp = b.expirationDate ?? b.expiryDate ?? null;
        if (!aExp && !bExp) return a.name.localeCompare(b.name, 'it');
        if (!aExp) return 1;
        if (!bExp) return -1;
        return aExp.localeCompare(bExp) * dir;
      }

      const aArch = a.archivedAt || '';
      const bArch = b.archivedAt || '';
      return aArch.localeCompare(bArch) * dir;
    });
  }, [documents, activeFolderId, normalizedQuery, archiveSortBy, archiveSortOrder]);

  const countFolderItems = (folderId: string) =>
    folders.filter((f) => f.parentId === folderId).length +
    documents.filter((d) => d.folderId === folderId).length;

  const handleDragStartItem = (payload: DragPayload) => (e: React.DragEvent) => {
    e.dataTransfer.setData(ARCHIVE_DND_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnTarget = (targetFolderId: string | null) => (e: React.DragEvent) => {
    if (!isArchiveDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);

    const payload = readDragPayload(e);
    if (!payload) return;

    if (payload.type === 'document') {
      moveDocument(payload.id, targetFolderId);
    } else if (payload.type === 'folder' && payload.id !== targetFolderId) {
      moveFolder(payload.id, targetFolderId);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    setIsUploading(true);
    try {
      for (const file of files) {
        await addUploadedDocument(file, { openPreview: false });
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handlePrintSelected = () => {
    if (selectedDocumentIds.length === 0) return;
    selectedDocumentIds.forEach((docId) => triggerPrintDocument(docId));
  };

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden bg-white">
      {/* Hidden native file input for Upload file button */}
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
        onChange={(e) => void handleUploadFiles(e)}
        className="hidden"
      />

      {/* Top Structured Header Area (Levels 1, 2, 3) */}
      <div className="px-6 sm:px-10 lg:px-14 pt-5 pb-4 border-b border-[#eff2f1] space-y-4 shrink-0 bg-white">
        {/* LEVEL 1: Back Arrow + Interactive Drop-Target Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBackNavigation}
            className="w-8 h-8 rounded-full border border-[#dce2df] flex items-center justify-center text-[#4a524f] hover:bg-[#f4f6f5] transition-colors cursor-pointer shrink-0"
            title={activeFolderId ? 'Torna alla cartella precedente' : 'Torna alla Home'}
            aria-label={activeFolderId ? 'Torna alla cartella precedente' : 'Torna alla Home'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <nav aria-label="Percorso cartelle" className="flex items-center flex-wrap gap-1 min-w-0">
            <button
              type="button"
              onClick={() => setActiveFolderId(null)}
              onDragOver={(e) => {
                if (!isArchiveDrag(e)) return;
                e.preventDefault();
                setDropTargetId('ROOT');
              }}
              onDragLeave={() => setDropTargetId((prev) => (prev === 'ROOT' ? null : prev))}
              onDrop={handleDropOnTarget(null)}
              className={`px-2.5 py-1 rounded-full text-[13.5px] font-semibold transition-all cursor-pointer ${
                dropTargetId === 'ROOT'
                  ? 'ring-2 ring-[#0f6b52] bg-[#def0e5] text-[#0f6b52]'
                  : activeFolderId === null
                    ? 'bg-[#edf5f1] text-[#0f6b52]'
                    : 'text-[#616161] hover:bg-[#f4f6f5] hover:text-[#141414]'
              }`}
            >
              Archivio
            </button>

            {breadcrumb.map((crumb, idx) => {
              const isLast = idx === breadcrumb.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  <ChevronRight className="w-3.5 h-3.5 text-[#b0b8b5] shrink-0" />
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(crumb.id)}
                    onDragOver={(e) => {
                      if (!isArchiveDrag(e)) return;
                      e.preventDefault();
                      setDropTargetId(crumb.id);
                    }}
                    onDragLeave={() =>
                      setDropTargetId((prev) => (prev === crumb.id ? null : prev))
                    }
                    onDrop={handleDropOnTarget(crumb.id)}
                    className={`px-2.5 py-1 rounded-full text-[13.5px] font-semibold transition-all cursor-pointer truncate max-w-[200px] ${
                      dropTargetId === crumb.id
                        ? 'ring-2 ring-[#0f6b52] bg-[#def0e5] text-[#0f6b52]'
                        : isLast
                          ? 'bg-[#edf5f1] text-[#0f6b52]'
                          : 'text-[#616161] hover:bg-[#f4f6f5] hover:text-[#141414]'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* LEVEL 2: Controls & Actions (Left: Sort Dropdown · Right: Upload file & Nuova cartella) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Sort Dropdown + Direction Toggle */}
          <div className="flex items-center h-9 rounded-full bg-[#f5f7f6] border border-[#e3e8e6] pl-3.5 pr-1 gap-1.5">
            <select
              value={archiveSortBy}
              onChange={(e) => setArchiveSortBy(e.target.value as ArchiveSortBy)}
              aria-label="Ordina archivio per"
              className="bg-transparent outline-none text-[13px] font-semibold text-[#1c1c1c] cursor-pointer pr-1"
            >
              <option value="archivedAt">Data di archiviazione</option>
              <option value="expirationDate">Data di scadenza</option>
              <option value="name">Nome (A–Z)</option>
            </select>
            <button
              type="button"
              onClick={toggleArchiveSortOrder}
              className="w-7 h-7 rounded-full bg-white hover:bg-[#e9efec] flex items-center justify-center text-[#0f6b52] cursor-pointer shadow-2xs"
              title={
                archiveSortOrder === 'asc'
                  ? 'Ordine crescente (clicca per decrescente)'
                  : 'Ordine decrescente (clicca per crescente)'
              }
              aria-label="Inverti direzione ordinamento"
            >
              {archiveSortOrder === 'asc' ? (
                <ArrowUpNarrowWide className="w-3.5 h-3.5" />
              ) : (
                <ArrowDownWideNarrow className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Right: Prominent Upload file & Nuova cartella buttons */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              disabled={isUploading}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold shadow-xs cursor-pointer disabled:opacity-60"
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{isUploading ? 'Caricamento...' : 'Upload file'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFolderModal({ kind: 'create', parentId: activeFolderId })}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] border border-[#cde3d8] text-[#0f6b52] text-[13.5px] font-semibold cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Nuova cartella</span>
            </button>
          </div>
        </div>

        {/* LEVEL 3: Horizontally Centered Search Bar */}
        <div className="w-full flex justify-center pt-1">
          <div className="w-full max-w-[520px] flex items-center gap-2.5 h-10 rounded-full bg-[#f5f7f6] border border-[#e3e8e6] focus-within:bg-white focus-within:border-[#28b28d]/60 focus-within:shadow-[0_4px_16px_rgba(15,107,82,0.08)] px-4 transition-all">
            <Search className="w-4 h-4 text-[#737b78] shrink-0" />
            <input
              type="text"
              value={librarySearchQuery}
              onChange={(e) => setLibrarySearchQuery(e.target.value)}
              placeholder="Cerca documenti in questa cartella..."
              aria-label="Cerca documenti nella cartella corrente"
              className="flex-1 bg-transparent outline-none text-[14px] text-[#141414] placeholder:text-[#8c9491] min-w-0"
            />
            {librarySearchQuery && (
              <button
                type="button"
                onClick={() => setLibrarySearchQuery('')}
                className="w-6 h-6 rounded-full hover:bg-[#e5eae8] flex items-center justify-center text-[#616161] hover:text-[#141414] cursor-pointer"
                aria-label="Cancella ricerca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Body (Levels 4 & 5) */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-10 lg:px-14 pb-28 pt-6 space-y-7">
        {/* LEVEL 4: Sub-Folders Grid (Compact Icons, Drag & Drop preserved) */}
        {visibleFolders.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold uppercase tracking-wider text-[#7d8683]">
                Cartelle ({visibleFolders.length})
              </h2>
              <span className="text-[12px] text-[#959e9b] hidden sm:inline">
                Trascina file o cartelle su una cartella per spostarli
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {visibleFolders.map((folder) => (
                <FolderCard
                  key={folder.id}
                  folder={folder}
                  itemCount={countFolderItems(folder.id)}
                  isDropTarget={dropTargetId === folder.id}
                  onOpen={() => setActiveFolderId(folder.id)}
                  onRename={() => setFolderModal({ kind: 'rename', folder })}
                  onMove={() =>
                    setFolderModal({
                      kind: 'move',
                      itemType: 'folder',
                      itemIds: [folder.id],
                      itemLabel: folder.name,
                    })
                  }
                  onDelete={() => setFolderModal({ kind: 'delete', folder })}
                  onDragStart={handleDragStartItem({ type: 'folder', id: folder.id })}
                  onDragOver={(e) => {
                    if (!isArchiveDrag(e)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    setDropTargetId(folder.id);
                  }}
                  onDragLeave={() =>
                    setDropTargetId((prev) => (prev === folder.id ? null : prev))
                  }
                  onDrop={handleDropOnTarget(folder.id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* LEVEL 5: Documents List (Clean Cards: Checkbox + File Icon + Title/Meta + Favorite Star) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[12.5px] font-semibold uppercase tracking-wider text-[#7d8683]">
              Documenti ({visibleDocs.length})
            </h2>
          </div>

          {visibleDocs.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {visibleDocs.map((doc) => (
                <DocumentRowCard
                  key={doc.id}
                  doc={doc}
                  selected={selectedDocumentIds.includes(doc.id)}
                  onToggleSelect={() => toggleSelectDocument(doc.id)}
                  onOpen={() => openDocumentModal(doc.id)}
                  onToggleFavorite={() => toggleFavoriteDocument(doc.id)}
                  onDragStart={handleDragStartItem({ type: 'document', id: doc.id })}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-[20px] border border-dashed border-[#dce2df] bg-[#fafcfb] py-12 px-6 text-center space-y-1.5">
              <p className="text-[15px] font-medium text-[#3d4441]">
                {normalizedQuery
                  ? 'Nessun documento corrisponde alla ricerca in questa cartella.'
                  : 'Questa cartella non contiene ancora documenti.'}
              </p>
              <p className="text-[13px] text-[#7a827f]">
                Carica un file con «Upload file» oppure trascinalo qui dal computer.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Contextual Multi-Select Toolbar (Cohesive light/brand UI palette) */}
      {selectedDocumentIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 animate-modal-in">
          <div className="flex items-center gap-1.5 sm:gap-2 bg-white/95 backdrop-blur-md text-[#141414] border border-[#cde3d8] rounded-full px-3.5 py-2 shadow-[0_14px_38px_rgba(15,107,82,0.16)]">
            <div className="inline-flex items-center gap-2 pl-1.5 pr-2">
              <span className="inline-flex items-center justify-center min-w-[24px] h-6 px-2 rounded-full bg-[#edf5f1] text-[#0f6b52] text-[12.5px] font-bold">
                {selectedDocumentIds.length}
              </span>
              <span className="text-[13.5px] font-semibold text-[#141414] whitespace-nowrap">
                {selectedDocumentIds.length === 1 ? 'selezionato' : 'selezionati'}
              </span>
            </div>

            <div className="w-px h-5 bg-[#e1e7e4]" />

            <button
              type="button"
              onClick={() => openShareModal(selectedDocumentIds)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full hover:bg-[#edf5f1] text-[13px] font-semibold text-[#1c1c1c] hover:text-[#0f6b52] cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[#0f6b52]" />
              <span>Condividi</span>
            </button>

            <button
              type="button"
              onClick={handlePrintSelected}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full hover:bg-[#edf5f1] text-[13px] font-semibold text-[#1c1c1c] hover:text-[#0f6b52] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#0f6b52]" />
              <span>Stampa</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFolderModal({
                  kind: 'move',
                  itemType: 'document',
                  itemIds: selectedDocumentIds,
                  itemLabel:
                    selectedDocumentIds.length === 1
                      ? (documents.find((d) => d.id === selectedDocumentIds[0])?.name ??
                        '1 documento selezionato')
                      : `${selectedDocumentIds.length} documenti selezionati`,
                })
              }
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] text-[13px] font-semibold text-[#0f6b52] cursor-pointer"
            >
              <FolderInput className="w-3.5 h-3.5" />
              <span>Sposta in</span>
            </button>

            <button
              type="button"
              onClick={clearSelectedDocuments}
              className="w-8 h-8 rounded-full hover:bg-[#f1f3f2] flex items-center justify-center text-[#6b7270] hover:text-[#141414] cursor-pointer ml-0.5"
              title="Deseleziona tutto"
              aria-label="Deseleziona tutto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Folder CRUD Modals */}
      <FolderModals modal={folderModal} onClose={() => setFolderModal(null)} />
    </div>
  );
};
