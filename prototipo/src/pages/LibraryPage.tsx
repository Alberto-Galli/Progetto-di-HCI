import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Search,
  Upload,
  FileText,
  Star,
  X,
  FolderPlus,
  Tag,
  ChevronRight,
  Home,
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
  Eye,
  MessageSquare,
  MessageSquarePlus,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ChatInputBar } from '../components/ChatInputBar';
import { TagPopover } from '../components/TagPopover';
import { FolderModals, type FolderModalState } from '../components/FolderModals';
import type { ArchiveSortBy, DocumentItem, FolderItem, TagItem } from '../types/app';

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
      className={`group relative h-[185px] rounded-[24px] p-4 flex flex-col justify-between cursor-pointer transition-all select-none ${
        isDropTarget
          ? 'ring-2 ring-[#0f6b52] bg-[#def0e5]/70 scale-[1.02] shadow-md'
          : 'bg-[#f7f7f7] border border-[#ededed] hover:border-[#d5d5d5] hover:-translate-y-0.5 hover:shadow-sm'
      }`}
    >
      {/* Stylized colored folder silhouette */}
      <div className="relative w-full h-[104px] pointer-events-none">
        <div
          className="absolute top-0 left-0 w-[44%] h-[22px] rounded-t-[11px] opacity-85"
          style={{ backgroundColor: folder.color }}
        />
        <div className="absolute top-[13px] left-[8px] right-[8px] h-[18px] bg-white rounded-t-[8px] shadow-2xs" />
        <div
          className="absolute inset-x-0 bottom-0 top-[18px] rounded-[16px] shadow-xs flex items-end p-3"
          style={{ backgroundColor: folder.color }}
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-black/15 text-white">
            {itemCount} {itemCount === 1 ? 'elemento' : 'elementi'}
          </span>
        </div>
      </div>

      {/* Folder title & actions */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <p className="text-[14.5px] font-semibold text-[#141414] truncate">{folder.name}</p>

        <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="w-7 h-7 rounded-full hover:bg-black/10 flex items-center justify-center text-[#616161] cursor-pointer"
            aria-label={`Azioni per cartella ${folder.name}`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 bottom-8 z-40 w-[165px] bg-white rounded-[14px] border border-[#e5e5e5] shadow-[0_12px_32px_rgba(0,0,0,0.14)] p-1.5 space-y-0.5 animate-modal-in">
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
      </div>

      {isDropTarget && (
        <div className="pointer-events-none absolute inset-0 rounded-[24px] flex items-center justify-center bg-[#0f6b52]/10">
          <span className="px-3 py-1 rounded-full bg-[#0f6b52] text-white text-[12px] font-semibold shadow-sm">
            Rilascia qui
          </span>
        </div>
      )}
    </div>
  );
};

interface DocumentCardProps {
  doc: DocumentItem;
  assignedTags: TagItem[];
  selected: boolean;
  existingChatCount: number;
  onToggleSelect: () => void;
  onOpen: () => void;
  onOpenChat: () => void;
  onToggleFavorite: () => void;
  onMove: () => void;
  onShare: () => void;
  onPrint: () => void;
  onDragStart: (e: React.DragEvent) => void;
}

const DocumentCard: React.FC<DocumentCardProps> = ({
  doc,
  assignedTags,
  selected,
  existingChatCount,
  onToggleSelect,
  onOpen,
  onOpenChat,
  onToggleFavorite,
  onMove,
  onShare,
  onPrint,
  onDragStart,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const archivedLabel = formatShortItalianDate(doc.archivedAt);
  const expiryLabel = formatShortItalianDate(doc.expirationDate);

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
      className={`group relative rounded-[24px] bg-[#f7f7f7] border-2 overflow-visible cursor-pointer transition-all hover:shadow-md flex flex-col justify-between p-4 min-h-[250px] ${
        selected
          ? 'border-[#0f6b52] bg-[#f2faf6] shadow-sm'
          : 'border-[#f0f0f0] hover:border-[#28b28d]/45'
      }`}
    >
      {/* Top Row: Multi-select checkbox + Favorite + Menu */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect();
          }}
          className={`w-5 h-5 rounded-[6px] border flex items-center justify-center transition-all cursor-pointer ${
            selected
              ? 'bg-[#0f6b52] border-[#0f6b52] text-white opacity-100'
              : 'bg-white border-[#c8c8c8] text-transparent opacity-0 group-hover:opacity-100 focus:opacity-100'
          }`}
          title={selected ? 'Deseleziona documento' : 'Seleziona documento'}
          aria-label={selected ? 'Deseleziona documento' : 'Seleziona documento'}
        >
          <Check className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              doc.isFavorite
                ? 'bg-[#fff2c9] text-[#b47b00]'
                : 'bg-white/80 text-[#949494] opacity-0 group-hover:opacity-100'
            }`}
            title={doc.isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
          >
            <Star className={`w-3.5 h-3.5 ${doc.isFavorite ? 'fill-current' : ''}`} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="w-7 h-7 rounded-full bg-white/80 hover:bg-white text-[#616161] flex items-center justify-center cursor-pointer"
              aria-label={`Azioni per ${doc.name}`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-8 z-40 w-[165px] bg-white rounded-[14px] border border-[#e5e5e5] shadow-[0_12px_32px_rgba(0,0,0,0.14)] p-1.5 space-y-0.5 animate-modal-in">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpen();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#616161]" />
                    Apri anteprima
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenChat();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#0f6b52] font-medium hover:bg-[#def0e5]/60 cursor-pointer"
                  >
                    {existingChatCount > 0 ? (
                      <>
                        <MessageSquare className="w-3.5 h-3.5" />
                        Continua chat ({existingChatCount})
                      </>
                    ) : (
                      <>
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        Nuova chat
                      </>
                    )}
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
                      onShare();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#616161]" />
                    Condividi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onPrint();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#616161]" />
                    Stampa
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Miniature preview */}
      <div className="space-y-1 opacity-80 pointer-events-none select-none overflow-hidden flex-1 mb-2.5">
        <div className="h-2 w-2/3 rounded bg-[#d9e7f5]" />
        <p className="text-[10.5px] leading-[1.35] text-[#3a3a3a] line-clamp-2 font-semibold">
          {doc.excerptTitle}
        </p>
        <p className="text-[9.5px] leading-[1.4] text-[#6f6f6f] line-clamp-3">
          {doc.summary || doc.excerptBody}
        </p>
      </div>

      {/* Colored Tags + Inline +Tag Popover */}
      <div
        className="flex flex-wrap items-center gap-1 mb-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        {assignedTags.map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full"
            style={{
              backgroundColor: `${tag.color}1c`,
              color: tag.color,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: tag.color }}
            />
            {tag.name}
          </span>
        ))}
        <TagPopover docId={doc.id} assignedTagIds={doc.tagIds} />
      </div>

      {/* Metadata Dates (Archived + Expiration) */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#616161] mb-2">
        {archivedLabel && (
          <span className="inline-flex items-center gap-1 bg-white/80 px-2 py-0.5 rounded-full">
            <Clock className="w-3 h-3 text-[#7a7a7a]" />
            {archivedLabel}
          </span>
        )}
        {expiryLabel && (
          <span className="inline-flex items-center gap-1 bg-[#fff2c9] text-[#7c5c00] font-semibold px-2 py-0.5 rounded-full">
            <Calendar className="w-3 h-3" />
            Scad. {expiryLabel}
          </span>
        )}
      </div>

      {/* Bottom Filename Pill */}
      <div className="relative z-10 flex items-center gap-2 bg-white/95 rounded-[13px] px-2.5 py-1.5 border border-[#ececec]">
        <span className="w-6 h-6 rounded-full bg-[#f0f0f0] flex items-center justify-center shrink-0">
          <FileText className="w-3.5 h-3.5 text-[#0f6b52]" />
        </span>
        <span className="text-[12px] font-semibold text-[#141414] truncate">{doc.name}</span>
      </div>
    </div>
  );
};

export const LibraryPage: React.FC = () => {
  const {
    documents,
    documentChatThreads,
    folders,
    tags,
    librarySearchQuery,
    activeFolderId,
    activeTagFilterIds,
    archiveSortBy,
    archiveSortOrder,
    selectedDocumentIds,
    setLibrarySearchQuery,
    setActiveFolderId,
    openDocumentModal,
    openDocumentChat,
    toggleFavoriteDocument,
    moveFolder,
    moveDocument,
    setArchiveSortBy,
    toggleArchiveSortOrder,
    toggleSelectDocument,
    clearSelectedDocuments,
    toggleTagFilter,
    clearTagFilters,
    openShareModal,
    openTagManager,
    triggerPrintDocument,
    getFolderBreadcrumb,
    navigateTo,
    resetUploadFlow,
    sendChatMessage,
  } = useAppState();

  const [folderModal, setFolderModal] = useState<FolderModalState>(null);
  const [dropTargetId, setDropTargetId] = useState<string | 'ROOT' | null>(null);

  const normalizedQuery = librarySearchQuery.trim().toLowerCase();
  const isGlobalFilterActive = Boolean(normalizedQuery) || activeTagFilterIds.length > 0;
  const breadcrumb = useMemo(
    () => getFolderBreadcrumb(activeFolderId),
    [getFolderBreadcrumb, activeFolderId]
  );

  // Folders in current directory (or matching search query)
  const visibleFolders = useMemo(() => {
    const base = normalizedQuery
      ? folders.filter((f) => f.name.toLowerCase().includes(normalizedQuery))
      : activeTagFilterIds.length > 0
        ? []
        : folders.filter((f) => f.parentId === activeFolderId);

    return [...base].sort((a, b) => {
      const cmp = a.name.localeCompare(b.name, 'it');
      return archiveSortBy === 'name' && archiveSortOrder === 'desc' ? -cmp : cmp;
    });
  }, [folders, activeFolderId, normalizedQuery, activeTagFilterIds.length, archiveSortBy, archiveSortOrder]);

  // Documents filtered + sorted (with expirationDate == null ALWAYS last in both asc & desc)
  const visibleDocs = useMemo(() => {
    const filtered = documents.filter((doc) => {
      const matchesFolder = isGlobalFilterActive ? true : doc.folderId === activeFolderId;
      const matchesTags =
        activeTagFilterIds.length === 0 ||
        activeTagFilterIds.every((tid) => doc.tagIds.includes(tid));

      const docTagNames = tags
        .filter((t) => doc.tagIds.includes(t.id))
        .map((t) => t.name.toLowerCase());

      const matchesQuery =
        !normalizedQuery ||
        doc.name.toLowerCase().includes(normalizedQuery) ||
        doc.property.toLowerCase().includes(normalizedQuery) ||
        doc.excerptTitle.toLowerCase().includes(normalizedQuery) ||
        docTagNames.some((n) => n.includes(normalizedQuery)) ||
        doc.tags.some((t) => t.toLowerCase().includes(normalizedQuery));

      return matchesFolder && matchesTags && matchesQuery;
    });

    const dir = archiveSortOrder === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      if (archiveSortBy === 'name') {
        return a.name.localeCompare(b.name, 'it') * dir;
      }

      if (archiveSortBy === 'expirationDate') {
        const aExp = a.expirationDate ?? null;
        const bExp = b.expirationDate ?? null;
        if (!aExp && !bExp) return a.name.localeCompare(b.name, 'it');
        if (!aExp) return 1; // Always push null/undefined to the bottom
        if (!bExp) return -1;
        return aExp.localeCompare(bExp) * dir;
      }

      // Default: archivedAt
      const aArch = a.archivedAt || '';
      const bArch = b.archivedAt || '';
      return aArch.localeCompare(bArch) * dir;
    });
  }, [
    documents,
    tags,
    activeFolderId,
    activeTagFilterIds,
    normalizedQuery,
    isGlobalFilterActive,
    archiveSortBy,
    archiveSortOrder,
  ]);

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

  const handleChatSubmit = (text: string) => {
    navigateTo('/chat/trovare-informazione', 'Trovare un’informazione', 'chat');
    sendChatMessage('trovare-informazione', text);
  };

  const handlePrintSelected = () => {
    if (selectedDocumentIds.length === 0) return;
    triggerPrintDocument(selectedDocumentIds[0]);
  };

  return (
    <div className="flex-1 flex flex-col justify-between relative overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-6 pt-5 pb-3 border-b border-[#f0f0f0] space-y-3 shrink-0 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Back + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigateTo('/', 'Home', 'home')}
              className="w-8 h-8 rounded-full border border-[#d6d6d6] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer shrink-0"
              title="Torna alla Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            {/* Interactive Drop-Target Breadcrumb */}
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
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[13.5px] font-semibold transition-all cursor-pointer ${
                  dropTargetId === 'ROOT'
                    ? 'ring-2 ring-[#0f6b52] bg-[#def0e5] text-[#0f6b52]'
                    : activeFolderId === null
                      ? 'bg-[#f2f2f2] text-[#141414]'
                      : 'text-[#616161] hover:bg-[#f5f5f5] hover:text-[#141414]'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                Archivio
              </button>

              {breadcrumb.map((crumb, idx) => {
                const isLast = idx === breadcrumb.length - 1;
                return (
                  <React.Fragment key={crumb.id}>
                    <ChevronRight className="w-3.5 h-3.5 text-[#a0a0a0] shrink-0" />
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
                      className={`px-2.5 py-1 rounded-full text-[13.5px] font-semibold transition-all cursor-pointer truncate max-w-[180px] ${
                        dropTargetId === crumb.id
                          ? 'ring-2 ring-[#0f6b52] bg-[#def0e5] text-[#0f6b52]'
                          : isLast
                            ? 'bg-[#def0e5] text-[#0f6b52]'
                            : 'text-[#616161] hover:bg-[#f5f5f5] hover:text-[#141414]'
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          {/* Right: Actions + Search + Sort */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetUploadFlow();
                navigateTo('/carica', 'Caricare documenti', 'upload');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#0f6b52] text-white text-[13px] font-semibold shadow-2xs cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload
            </button>

            <button
              type="button"
              onClick={() => setFolderModal({ kind: 'create', parentId: activeFolderId })}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white border border-[#dcdcdc] hover:bg-[#f7f7f7] text-[13px] font-semibold text-[#141414] cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#0f6b52]" />
              Nuova cartella
            </button>

            <button
              type="button"
              onClick={openTagManager}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white border border-[#dcdcdc] hover:bg-[#f7f7f7] text-[13px] font-semibold text-[#141414] cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5 text-[#0f6b52]" />
              Gestisci tag
            </button>

            {/* Search */}
            <div className="flex items-center gap-2 h-9 w-[200px] sm:w-[220px] rounded-full bg-[#f0f0f0] px-3.5">
              <Search className="w-4 h-4 text-[#616161] shrink-0" />
              <input
                type="text"
                value={librarySearchQuery}
                onChange={(e) => setLibrarySearchQuery(e.target.value)}
                placeholder="Cerca file o tag..."
                className="flex-1 bg-transparent outline-none text-[13.5px] text-[#191919] placeholder:text-[#191919]/50 min-w-0"
              />
              {librarySearchQuery && (
                <button
                  type="button"
                  onClick={() => setLibrarySearchQuery('')}
                  className="text-[#616161] hover:text-black cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Selector + Asc/Desc Toggle */}
            <div className="flex items-center h-9 rounded-full bg-[#f5f5f5] border border-[#e5e5e5] pl-3 pr-1 gap-1">
              <select
                value={archiveSortBy}
                onChange={(e) => setArchiveSortBy(e.target.value as ArchiveSortBy)}
                aria-label="Ordina archivio per"
                className="bg-transparent outline-none text-[12.5px] font-semibold text-[#141414] cursor-pointer pr-1"
              >
                <option value="archivedAt">Data archiviazione</option>
                <option value="expirationDate">Data scadenza</option>
                <option value="name">Nome (A–Z)</option>
              </select>
              <button
                type="button"
                onClick={toggleArchiveSortOrder}
                className="w-7 h-7 rounded-full bg-white hover:bg-[#eaeaea] flex items-center justify-center text-[#0f6b52] cursor-pointer shadow-2xs"
                title={
                  archiveSortOrder === 'asc'
                    ? 'Ordine crescente (clicca per decrescente)'
                    : 'Ordine decrescente (clicca per crescente)'
                }
                aria-label="Inverti ordine"
              >
                {archiveSortOrder === 'asc' ? (
                  <ArrowUpNarrowWide className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownWideNarrow className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Quick Tag Filter Bar */}
        {tags.length > 0 && (
          <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
            <span className="text-[11.5px] font-semibold uppercase tracking-wide text-[#8c8c8c] mr-1">
              Tag:
            </span>
            {tags.map((tag) => {
              const active = activeTagFilterIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTagFilter(tag.id)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded-full transition-all cursor-pointer border"
                  style={
                    active
                      ? {
                          backgroundColor: tag.color,
                          borderColor: tag.color,
                          color: '#ffffff',
                        }
                      : {
                          backgroundColor: `${tag.color}12`,
                          borderColor: `${tag.color}30`,
                          color: tag.color,
                        }
                  }
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: active ? '#ffffff' : tag.color }}
                  />
                  {tag.name}
                </button>
              );
            })}
            {activeTagFilterIds.length > 0 && (
              <button
                type="button"
                onClick={clearTagFilters}
                className="text-[12px] font-semibold text-[#616161] hover:text-[#141414] px-2 py-1 cursor-pointer underline"
              >
                Azzera filtri
              </button>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Archive Content */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-10 lg:px-14 pb-36 pt-6 space-y-8">
        {/* Folders Section (always grouped before documents) */}
        {visibleFolders.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold uppercase tracking-wider text-[#8a8a8a]">
                Cartelle ({visibleFolders.length})
              </h2>
              <span className="text-[12px] text-[#8a8a8a]">
                Trascina file o cartelle sopra una cartella per spostarli
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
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

        {/* Documents Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold uppercase tracking-wider text-[#8a8a8a]">
              Documenti ({visibleDocs.length})
            </h2>
            {isGlobalFilterActive && (
              <span className="text-[12px] font-medium text-[#0f6b52] bg-[#def0e5] px-2.5 py-0.5 rounded-full">
                Ricerca in tutto l’archivio
              </span>
            )}
          </div>

          {visibleDocs.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
              {visibleDocs.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  assignedTags={tags.filter((t) => doc.tagIds.includes(t.id))}
                  selected={selectedDocumentIds.includes(doc.id)}
                  existingChatCount={documentChatThreads[doc.id]?.length ?? 0}
                  onToggleSelect={() => toggleSelectDocument(doc.id)}
                  onOpen={() => openDocumentModal(doc.id)}
                  onOpenChat={() => openDocumentChat(doc.id)}
                  onToggleFavorite={() => toggleFavoriteDocument(doc.id)}
                  onMove={() =>
                    setFolderModal({
                      kind: 'move',
                      itemType: 'document',
                      itemIds: [doc.id],
                      itemLabel: doc.name,
                    })
                  }
                  onShare={() => openShareModal([doc.id])}
                  onPrint={() => triggerPrintDocument(doc.id)}
                  onDragStart={handleDragStartItem({ type: 'document', id: doc.id })}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-[24px] border border-dashed border-[#dcdcdc] bg-[#fafafa] py-12 px-6 text-center space-y-2">
              <p className="text-[15px] font-medium text-[#444]">
                {isGlobalFilterActive
                  ? 'Nessun documento corrisponde ai filtri attivi.'
                  : 'Questa cartella non contiene ancora documenti.'}
              </p>
              <p className="text-[13px] text-[#777]">
                Trascina un file dal computer oppure sposta qui un documento dall’archivio.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Contextual Multi-Select Action Bar */}
      {selectedDocumentIds.length > 0 && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 animate-modal-in">
          <div className="flex items-center gap-2 bg-[#141414] text-white rounded-full px-4 py-2 shadow-[0_14px_40px_rgba(0,0,0,0.28)]">
            <span className="text-[13px] font-semibold px-2">
              {selectedDocumentIds.length}{' '}
              {selectedDocumentIds.length === 1 ? 'selezionato' : 'selezionati'}
            </span>
            <div className="w-px h-5 bg-white/20" />
            <button
              type="button"
              onClick={() => openShareModal(selectedDocumentIds)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/15 text-[13px] font-medium cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Condividi
            </button>
            <button
              type="button"
              onClick={handlePrintSelected}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/15 text-[13px] font-medium cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Stampa
            </button>
            <button
              type="button"
              onClick={() =>
                setFolderModal({
                  kind: 'move',
                  itemType: 'document',
                  itemIds: selectedDocumentIds,
                  itemLabel: `${selectedDocumentIds.length} documenti selezionati`,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-white/15 text-[13px] font-medium cursor-pointer"
            >
              <FolderInput className="w-3.5 h-3.5" />
              Sposta in...
            </button>
            <button
              type="button"
              onClick={clearSelectedDocuments}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-[12.5px] font-semibold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Deseleziona
            </button>
          </div>
        </div>
      )}

      {/* Folder CRUD Modals */}
      <FolderModals modal={folderModal} onClose={() => setFolderModal(null)} />

      {/* Soft bottom gradient + floating chat bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white via-white/90 to-transparent" />
      <div className="absolute inset-x-0 bottom-5 px-6">
        <ChatInputBar onSubmit={handleChatSubmit} />
      </div>
    </div>
  );
};
