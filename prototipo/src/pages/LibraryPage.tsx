import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Share2,
  Printer,
  Check,
  ArrowUpNarrowWide,
  ArrowDownWideNarrow,
  Calendar,
  Clock,
  FolderOpen,
  Loader2,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FolderModals, type FolderModalState } from '../components/FolderModals';
import { DocumentTypeIcon } from '../components/DocumentTypeIcon';
import { FloatingHousePrompt } from '../components/FloatingHousePrompt';
import { HoldToDeleteButton } from '../components/HoldToDeleteButton';
import { HomeUploadModal } from '../components/HomeUploadModal';
import type { ArchiveSortBy, DocumentItem, FolderItem } from '../types/app';

const ARCHIVE_DND_MIME = 'application/x-housedoc-item';

type DragPayload =
  | { type: 'documents'; ids: string[]; clearSelection: boolean }
  | { type: 'folder'; id: string };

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

function readDragPayload(e: React.DragEvent, fallback: DragPayload | null): DragPayload | null {
  const raw = e.dataTransfer.getData(ARCHIVE_DND_MIME);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DragPayload;
      if (parsed.type === 'documents' && Array.isArray(parsed.ids) && parsed.ids.length > 0) {
        return parsed;
      }
      if (parsed.type === 'folder' && parsed.id) {
        return parsed;
      }
    } catch {
      // fall through to ref fallback
    }
  }
  return fallback;
}

function createMultiDragGhost(label: string): HTMLDivElement {
  const ghost = document.createElement('div');
  ghost.textContent = label;
  ghost.style.position = 'fixed';
  ghost.style.top = '-9999px';
  ghost.style.left = '-9999px';
  ghost.style.padding = '8px 14px';
  ghost.style.borderRadius = '999px';
  ghost.style.backgroundColor = '#0f6b52';
  ghost.style.color = '#ffffff';
  ghost.style.fontFamily = 'Inter, sans-serif';
  ghost.style.fontSize = '13px';
  ghost.style.fontWeight = '600';
  ghost.style.boxShadow = '0 8px 24px rgba(15, 107, 82, 0.35)';
  ghost.style.pointerEvents = 'none';
  ghost.style.whiteSpace = 'nowrap';
  document.body.appendChild(ghost);
  return ghost;
}

interface FolderCardProps {
  folder: FolderItem;
  itemCount: number;
  isEmpty?: boolean;
  countUnit?: { singular: string; plural: string };
  highlighted?: boolean;
  highlightBadge?: string;
  isDropTarget: boolean;
  dropBadgeLabel?: string;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onOpen: () => void;
  onRename: () => void;
  onMove: () => void;
  onDelete: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

const FolderCard: React.FC<FolderCardProps> = ({
  folder,
  itemCount,
  isEmpty = false,
  countUnit = { singular: 'elemento', plural: 'elementi' },
  highlighted = false,
  highlightBadge = 'Aggiornata',
  isDropTarget,
  dropBadgeLabel = 'Rilascia qui',
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onOpen,
  onRename,
  onMove,
  onDelete,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Clean click-outside & Escape handler without any full-screen overlay div
  useEffect(() => {
    if (!isMenuOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (!menuContainerRef.current?.contains(e.target as Node)) {
        onCloseMenu();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMenu();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, onCloseMenu]);

  return (
    <div
      id={`archive-folder-${folder.id}`}
      data-highlighted={highlighted ? 'true' : 'false'}
      draggable={!isMenuOpen}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`group relative rounded-[18px] px-3.5 py-3 flex items-center gap-3 cursor-pointer transition-all select-none ${
        isMenuOpen ? 'z-30' : 'z-0'
      } ${
        isDropTarget
          ? 'ring-2 ring-[#0f6b52] bg-[#def0e5]/75 scale-[1.01] shadow-sm'
          : highlighted
            ? 'bg-[#e3f4ec] border-2 border-[#0f6b52] shadow-[0_6px_20px_rgba(15,107,82,0.18)]'
            : 'bg-white/85 backdrop-blur-[2px] border border-[#e5eae7] hover:border-[#cfd8d5] hover:bg-white'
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
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="text-[14px] font-semibold text-[#141414] truncate">{folder.name}</p>
          {highlighted && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#0f6b52] text-white text-[10px] font-semibold shrink-0">
              {highlightBadge}
            </span>
          )}
        </div>
        <p className="text-[12px] text-[#737373]">
          {itemCount} {itemCount === 1 ? countUnit.singular : countUnit.plural}
        </p>
      </div>

      {/* Folder options (no full-screen overlay — uses document click-outside) */}
      <div
        ref={menuContainerRef}
        className="relative shrink-0"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onDragStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <button
          type="button"
          onClick={onToggleMenu}
          className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
            isMenuOpen
              ? 'bg-black/10 text-[#141414]'
              : 'hover:bg-black/8 text-[#737373] hover:text-[#141414]'
          }`}
          aria-label={`Azioni per cartella ${folder.name}`}
          aria-expanded={isMenuOpen}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {isMenuOpen && (
          <div className="absolute right-0 top-8 z-40 w-[200px] bg-white rounded-[14px] border border-[#e5e5e5] shadow-[0_12px_32px_rgba(0,0,0,0.14)] p-1.5 space-y-0.5 animate-modal-in">
            <button
              type="button"
              onClick={() => {
                onCloseMenu();
                onOpen();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer text-left"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#616161]" />
              Apri
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseMenu();
                onRename();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer text-left"
            >
              <Pencil className="w-3.5 h-3.5 text-[#616161]" />
              Rinomina
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseMenu();
                onMove();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] text-[#141414] hover:bg-[#f5f5f5] cursor-pointer text-left"
            >
              <FolderInput className="w-3.5 h-3.5 text-[#616161]" />
              Sposta in...
            </button>
            <div className="my-1 border-t border-[#f0f2f1]" />
            {isEmpty ? (
              <button
                type="button"
                onClick={() => {
                  onCloseMenu();
                  onDelete();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] text-[13px] font-medium text-red-600 hover:bg-red-50 cursor-pointer text-left"
                title="Elimina cartella vuota"
                aria-label={`Elimina la cartella vuota ${folder.name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Elimina
              </button>
            ) : (
              <HoldToDeleteButton
                variant="menu"
                durationMs={3000}
                idleLabel="Elimina (tieni 3s)"
                title="Tieni premuto 3 secondi per procedere all'eliminazione della cartella"
                ariaLabel={`Tieni premuto 3 secondi per eliminare la cartella ${folder.name}`}
                onComplete={() => {
                  onCloseMenu();
                  onDelete();
                }}
              />
            )}
          </div>
        )}
      </div>

      {isDropTarget && (
        <div className="pointer-events-none absolute inset-0 rounded-[18px] flex items-center justify-center bg-[#0f6b52]/10">
          <span className="px-2.5 py-0.5 rounded-full bg-[#0f6b52] text-white text-[11.5px] font-semibold shadow-sm">
            {dropBadgeLabel}
          </span>
        </div>
      )}
    </div>
  );
};

interface DocumentRowCardProps {
  doc: DocumentItem;
  selected: boolean;
  isDragging?: boolean;
  highlighted?: boolean;
  highlightBadge?: string;
  parentFolderName?: string;
  showInFolderAction?: () => void;
  onToggleSelect: () => void;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}

const DocumentRowCard: React.FC<DocumentRowCardProps> = ({
  doc,
  selected,
  isDragging = false,
  highlighted = false,
  highlightBadge = 'Nuovo',
  parentFolderName,
  showInFolderAction,
  onToggleSelect,
  onOpen,
  onToggleFavorite,
  onDragStart,
  onDragEnd,
}) => {
  const archivedLabel = formatShortItalianDate(doc.archivedAt);
  const expiryLabel = formatShortItalianDate(doc.expirationDate ?? doc.expiryDate);
  const expirationPrefix = doc.expirationLabel || 'Scadenza';

  return (
    <div
      id={`archive-doc-${doc.id}`}
      data-highlighted={highlighted ? 'true' : 'false'}
      draggable={true}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`group relative rounded-[18px] px-4 py-3 flex items-center gap-3.5 cursor-pointer transition-all border select-none ${
        isDragging ? 'opacity-55 scale-[0.99]' : ''
      } ${
        highlighted
          ? 'bg-[#e3f4ec] border-[#0f6b52] ring-2 ring-[#0f6b52]/40 shadow-[0_4px_18px_rgba(15,107,82,0.16)]'
          : selected
            ? 'bg-[#eff8f4] border-[#0f6b52] shadow-[0_2px_10px_rgba(15,107,82,0.08)]'
            : 'bg-white/90 border-[#e5eae7] hover:border-[#cfd9d5] hover:bg-white hover:shadow-[0_2px_8px_rgba(0,0,0,0.04)]'
      }`}
    >
      {/* 1. Left Selection Checkbox */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect();
        }}
        className={`w-6 h-6 rounded-[7px] border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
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
          {parentFolderName && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#edf5f1] text-[#0f6b52] font-semibold text-[11px]">
              <FolderOpen className="w-3 h-3 shrink-0" />
              {parentFolderName}
            </span>
          )}
          {doc.readStatus === 'unreadable' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200/80 text-red-700 font-semibold text-[11px]">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Illeggibile
            </span>
          )}
          {doc.readStatus === 'too_large' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 font-semibold text-[11px]">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Troppo grande
            </span>
          )}
          {highlighted && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0f6b52] text-white font-semibold text-[11px]">
              {highlightBadge}
            </span>
          )}
          {expiryLabel && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff5d6] text-[#8a6100] font-semibold text-[11px]">
              <Calendar className="w-3 h-3" />
              {expirationPrefix}: {expiryLabel}
            </span>
          )}
        </div>
      </div>

      {/* 4. Optional "Mostra nella cartella" action in global search results + Favorite Star */}
      <div className="flex items-center gap-1.5 shrink-0">
        {showInFolderAction && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showInFolderAction();
            }}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] border border-[#cde3d8] text-[#0f6b52] text-[12px] font-semibold cursor-pointer transition-colors"
            title="Mostra nella cartella"
            aria-label={`Mostra ${doc.name} nella cartella`}
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">Mostra nella cartella</span>
          </button>
        )}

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
    archiveFavoritesOnly: showFavoritesOnly,
    highlightedArchiveDocIds,
    highlightedArchiveFolderIds,
    highlightedArchiveBadge,
    clearHighlightedArchiveItems,
    selectedDocumentIds,
    setLibrarySearchQuery,
    setActiveFolderId,
    setArchiveFavoritesOnly: setShowFavoritesOnly,
    openDocumentModal,
    toggleFavoriteDocument,
    deleteFolder,
    deleteDocuments,
    moveFolder,
    moveDocument,
    setArchiveSortBy,
    toggleArchiveSortOrder,
    toggleSelectDocument,
    clearSelectedDocuments,
    openShareModal,
    goBack,
    triggerPrintDocument,
    getFolderBreadcrumb,
    showToast,
  } = useAppState();

  const [folderModal, setFolderModal] = useState<FolderModalState>(null);
  const [openMenuFolderId, setOpenMenuFolderId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | 'ROOT' | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[]>([]);
  const [highlightedDocId, setHighlightedDocId] = useState<string | null>(null);
  const [draggingDocIds, setDraggingDocIds] = useState<string[]>([]);
  const activeDragPayloadRef = useRef<DragPayload | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Keep highlighted documents/folders visible until the user clicks outside the floating House bar (or presses Escape)
  useEffect(() => {
    if (highlightedArchiveDocIds.length === 0 && highlightedArchiveFolderIds.length === 0) return;

    const scrollRaf = window.requestAnimationFrame(() => {
      const targetId =
        highlightedArchiveFolderIds.length > 0
          ? `archive-folder-${highlightedArchiveFolderIds[0]}`
          : `archive-doc-${highlightedArchiveDocIds[0]}`;
      const firstEl = document.getElementById(targetId);
      firstEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    let attached = false;
    const handleClearOnInteraction = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-floating-house-prompt="true"]')) return;
      clearHighlightedArchiveItems();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearHighlightedArchiveItems();
      }
    };

    const armTimer = window.setTimeout(() => {
      attached = true;
      window.addEventListener('pointerdown', handleClearOnInteraction, true);
      window.addEventListener('keydown', handleKeyDown, true);
    }, 250);

    return () => {
      window.cancelAnimationFrame(scrollRaf);
      window.clearTimeout(armTimer);
      if (attached) {
        window.removeEventListener('pointerdown', handleClearOnInteraction, true);
        window.removeEventListener('keydown', handleKeyDown, true);
      }
    };
  }, [highlightedArchiveDocIds, highlightedArchiveFolderIds, clearHighlightedArchiveItems]);

  // Recursive favorite document count per folder (includes descendant subfolders, cycle-safe)
  const favoriteCountByFolder = useMemo(() => {
    const directFavs = new Map<string, number>();
    documents.forEach((doc) => {
      if (doc.isFavorite && doc.folderId) {
        directFavs.set(doc.folderId, (directFavs.get(doc.folderId) ?? 0) + 1);
      }
    });

    const childrenByParent = new Map<string, string[]>();
    folders.forEach((folder) => {
      if (folder.parentId) {
        const list = childrenByParent.get(folder.parentId) ?? [];
        list.push(folder.id);
        childrenByParent.set(folder.parentId, list);
      }
    });

    const totals = new Map<string, number>();
    const countSubtree = (folderId: string, visiting: Set<string>): number => {
      if (totals.has(folderId)) return totals.get(folderId)!;
      if (visiting.has(folderId)) return 0;
      visiting.add(folderId);
      let count = directFavs.get(folderId) ?? 0;
      const children = childrenByParent.get(folderId) ?? [];
      for (const childId of children) {
        count += countSubtree(childId, visiting);
      }
      visiting.delete(folderId);
      totals.set(folderId, count);
      return count;
    };

    folders.forEach((folder) => {
      countSubtree(folder.id, new Set<string>());
    });

    return totals;
  }, [folders, documents]);

  const normalizedQuery = librarySearchQuery.trim().toLowerCase();
  const isSearching = Boolean(normalizedQuery);

  const favoritesCount = useMemo(() => {
    if (isSearching || activeFolderId === null) {
      return documents.filter((d) => d.isFavorite).length;
    }
    return favoriteCountByFolder.get(activeFolderId) ?? 0;
  }, [documents, activeFolderId, favoriteCountByFolder, isSearching]);

  // Clear cross-folder multi-selection only when folder, filter, or search changes while mounted (preserving restored tab selections)
  const prevSelectionScopeRef = useRef<{
    folderId: string | null;
    favoritesOnly: boolean;
    searching: boolean;
  }>({
    folderId: activeFolderId,
    favoritesOnly: showFavoritesOnly,
    searching: isSearching,
  });

  useEffect(() => {
    const prev = prevSelectionScopeRef.current;
    if (
      prev.folderId !== activeFolderId ||
      prev.favoritesOnly !== showFavoritesOnly ||
      prev.searching !== isSearching
    ) {
      prevSelectionScopeRef.current = {
        folderId: activeFolderId,
        favoritesOnly: showFavoritesOnly,
        searching: isSearching,
      };
      clearSelectedDocuments();
    }
  }, [activeFolderId, showFavoritesOnly, isSearching, clearSelectedDocuments]);
  const breadcrumb = useMemo(
    () => getFolderBreadcrumb(activeFolderId),
    [getFolderBreadcrumb, activeFolderId]
  );

  // Back arrow navigates up one folder level, or back to last valid screen if at archive root
  const handleBackNavigation = () => {
    if (activeFolderId) {
      const currentFolder = folders.find((f) => f.id === activeFolderId);
      setActiveFolderId(currentFolder?.parentId ?? null);
    } else {
      goBack();
    }
  };

  // Navigate directly to a searched document's folder, clear query, and briefly highlight it
  const handleShowInFolder = (doc: DocumentItem) => {
    setShowFavoritesOnly(false);
    setActiveFolderId(doc.folderId);
    setLibrarySearchQuery('');
    setHighlightedDocId(doc.id);

    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedDocId(null);
      highlightTimerRef.current = null;
    }, 1800);

    window.requestAnimationFrame(() => {
      const el = document.getElementById(`archive-doc-${doc.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  // Sub-folders in current folder (or matching globally during search; when filtering favorites, hide folders with 0 favorite docs in subtree)
  const visibleFolders = useMemo(() => {
    const base = folders.filter((f) => {
      if (isSearching) {
        if (!f.name.toLowerCase().includes(normalizedQuery)) return false;
      } else {
        if (f.parentId !== activeFolderId) return false;
      }
      if (showFavoritesOnly && (favoriteCountByFolder.get(f.id) ?? 0) === 0) {
        return false;
      }
      return true;
    });

    return [...base].sort((a, b) => {
      const cmp = a.name.localeCompare(b.name, 'it');
      return archiveSortBy === 'name' && archiveSortOrder === 'desc' ? -cmp : cmp;
    });
  }, [
    folders,
    activeFolderId,
    isSearching,
    normalizedQuery,
    showFavoritesOnly,
    favoriteCountByFolder,
    archiveSortBy,
    archiveSortOrder,
  ]);

  // Global document search across all folders; otherwise strictly scoped to current folder (and filtered by favorites when active)
  const visibleDocs = useMemo(() => {
    const filtered = documents.filter((doc) => {
      if (showFavoritesOnly && !doc.isFavorite) {
        return false;
      }
      if (isSearching) {
        return (
          doc.name.toLowerCase().includes(normalizedQuery) ||
          doc.property.toLowerCase().includes(normalizedQuery) ||
          (doc.category ?? '').toLowerCase().includes(normalizedQuery) ||
          doc.format.toLowerCase().includes(normalizedQuery) ||
          doc.excerptTitle.toLowerCase().includes(normalizedQuery)
        );
      }
      return doc.folderId === activeFolderId;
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
  }, [
    documents,
    activeFolderId,
    isSearching,
    showFavoritesOnly,
    normalizedQuery,
    archiveSortBy,
    archiveSortOrder,
  ]);

  const countFolderItems = (folderId: string) =>
    folders.filter((f) => f.parentId === folderId).length +
    documents.filter((d) => d.folderId === folderId).length;

  const isArchiveDragEvent = (e: React.DragEvent): boolean => {
    if (activeDragPayloadRef.current) return true;
    return Array.from(e.dataTransfer.types).some(
      (t) => t.toLowerCase() === ARCHIVE_DND_MIME
    );
  };

  const handleDragStartDocument = (doc: DocumentItem) => (e: React.DragEvent) => {
    const isPartOfSelection = selectedDocumentIds.includes(doc.id);
    const idsToDrag = isPartOfSelection ? [...selectedDocumentIds] : [doc.id];
    const payload: DragPayload = {
      type: 'documents',
      ids: idsToDrag,
      clearSelection: isPartOfSelection,
    };

    activeDragPayloadRef.current = payload;
    setDraggingDocIds(idsToDrag);
    e.dataTransfer.setData(ARCHIVE_DND_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', idsToDrag.join(','));
    e.dataTransfer.effectAllowed = 'move';

    if (idsToDrag.length > 1) {
      const ghost = createMultiDragGhost(`${idsToDrag.length} documenti`);
      e.dataTransfer.setDragImage(ghost, 24, 18);
      window.requestAnimationFrame(() => ghost.remove());
    }
  };

  const handleDragStartFolder = (folder: FolderItem) => (e: React.DragEvent) => {
    const payload: DragPayload = { type: 'folder', id: folder.id };
    activeDragPayloadRef.current = payload;
    setDraggingDocIds([]);
    e.dataTransfer.setData(ARCHIVE_DND_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', folder.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEndItem = () => {
    activeDragPayloadRef.current = null;
    setDraggingDocIds([]);
    setDropTargetId(null);
  };

  const handleDropOnTarget = (targetFolderId: string | null) => (e: React.DragEvent) => {
    if (!isArchiveDragEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);

    const payload = readDragPayload(e, activeDragPayloadRef.current);
    activeDragPayloadRef.current = null;
    setDraggingDocIds([]);
    if (!payload) return;

    if (payload.type === 'documents') {
      const movableIds = payload.ids.filter((id) => {
        const doc = documents.find((d) => d.id === id);
        return doc && doc.folderId !== targetFolderId;
      });

      if (movableIds.length > 0) {
        const multi = movableIds.length > 1;
        movableIds.forEach((id) => moveDocument(id, targetFolderId, { silentToast: multi }));
        if (multi) {
          const destName = targetFolderId
            ? (folders.find((f) => f.id === targetFolderId)?.name ?? 'cartella')
            : 'Archivio';
          showToast(`${movableIds.length} documenti spostati in «${destName}»`, 'success');
        }
      }

      if (payload.clearSelection) {
        clearSelectedDocuments();
      }
    } else if (payload.type === 'folder' && payload.id !== targetFolderId) {
      moveFolder(payload.id, targetFolderId);
    }
  };

  const handleUploadFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    setPendingUploadFiles(files);
  };

  const handlePrintSelected = () => {
    if (selectedDocumentIds.length === 0) return;
    selectedDocumentIds.forEach((docId) => triggerPrintDocument(docId));
  };

  // Google Drive-style keyboard shortcuts:
  // / or Ctrl+K (search), Shift+F (new folder), Shift+U (upload), S (favorites filter),
  // Ctrl+A (select all visible docs), Ctrl+P (print selected), Backspace (parent folder), Esc (clear selection)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (isEditing) return;
      if (folderModal || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'a') {
        if (visibleDocs.length > 0) {
          e.preventDefault();
          const allSelected = visibleDocs.every((d) => selectedDocumentIds.includes(d.id));
          if (allSelected) {
            clearSelectedDocuments();
          } else {
            visibleDocs.forEach((d) => {
              if (!selectedDocumentIds.includes(d.id)) toggleSelectDocument(d.id);
            });
          }
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'p') {
        if (selectedDocumentIds.length > 0) {
          e.preventDefault();
          selectedDocumentIds.forEach((docId) => triggerPrintDocument(docId));
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.shiftKey && key === 'f') {
        e.preventDefault();
        setFolderModal({ kind: 'create', parentId: activeFolderId });
      } else if (e.shiftKey && key === 'u') {
        e.preventDefault();
        uploadInputRef.current?.click();
      } else if (!e.shiftKey && key === 's') {
        e.preventDefault();
        setShowFavoritesOnly((v) => !v);
      } else if (e.key === 'Backspace' && activeFolderId) {
        e.preventDefault();
        const currentFolder = folders.find((f) => f.id === activeFolderId);
        setActiveFolderId(currentFolder?.parentId ?? null);
      } else if (e.key === 'Escape' && selectedDocumentIds.length > 0) {
        e.preventDefault();
        clearSelectedDocuments();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeFolderId,
    clearSelectedDocuments,
    folderModal,
    folders,
    selectedDocumentIds,
    setActiveFolderId,
    setShowFavoritesOnly,
    toggleSelectDocument,
    triggerPrintDocument,
    visibleDocs,
  ]);

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col relative overflow-hidden bg-transparent">
      <h1 className="sr-only">Archivio documenti</h1>
      {/* Hidden native file input for Upload file button */}
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
        onChange={(e) => void handleUploadFiles(e)}
        className="hidden"
      />

      {/* Top Single-Row Control Bar: Back Arrow · Sort · Global Search · Nuova cartella · Carica */}
      <div className="px-6 sm:px-10 lg:px-14 py-3.5 border-b border-[#0f6b52]/10 shrink-0 bg-transparent">
        <div className="flex flex-wrap md:flex-nowrap items-center gap-2.5 sm:gap-3">
          {/* 0. Back Arrow aligned on the exact same horizontal row */}
          <button
            type="button"
            onClick={handleBackNavigation}
            className="w-10 h-10 rounded-full bg-white/85 backdrop-blur-xs border border-[#d6e0dc] flex items-center justify-center text-[#4a524f] hover:bg-white transition-colors cursor-pointer shrink-0 shadow-2xs"
            title={activeFolderId ? 'Torna alla cartella precedente (Backspace)' : 'Indietro (Alt+←)'}
            aria-label={activeFolderId ? 'Torna alla cartella precedente' : 'Torna indietro'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* 1. Sort Dropdown + Direction Toggle */}
          <div className="flex items-center h-10 rounded-full bg-white/85 backdrop-blur-xs border border-[#d8e2de] pl-3.5 pr-1.5 gap-1.5 shrink-0 shadow-2xs">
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
              className="w-7 h-7 rounded-full bg-white hover:bg-[#e9efec] flex items-center justify-center text-[#0f6b52] cursor-pointer shadow-2xs shrink-0"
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

          {/* 1b. Quick Preferiti Filter Pill */}
          <button
            type="button"
            data-ripple="amber"
            onClick={() => setShowFavoritesOnly((prev) => !prev)}
            aria-pressed={showFavoritesOnly}
            className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border text-[13px] font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              showFavoritesOnly
                ? 'bg-[#fff5d6] border-[#e5c14d] text-[#8a6100] shadow-2xs'
                : 'bg-[#f5f7f6] border-[#e3e8e6] text-[#4a524f] hover:bg-[#eef2f0] hover:text-[#141414]'
            }`}
            title={
              showFavoritesOnly
                ? 'Mostra tutti i documenti e le cartelle in questo percorso (S)'
                : 'Filtra solo i documenti preferiti in questo percorso (S)'
            }
          >
            <Star
              className={`w-3.5 h-3.5 shrink-0 ${
                showFavoritesOnly ? 'fill-current text-[#d98a00]' : 'text-[#8c9491]'
              }`}
            />
            <span>Preferiti</span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                showFavoritesOnly
                  ? 'bg-[#f2dc8d] text-[#6d4c00]'
                  : 'bg-[#e5eae8] text-[#505754]'
              }`}
            >
              {favoritesCount}
            </span>
          </button>

          {/* 2. Global Archive Search Bar (flex-1 on the exact same row) */}
          <div
            title="Cerca in tutto l’archivio (/)"
            className="flex-1 min-w-[180px] flex items-center gap-2.5 h-10 rounded-full bg-white/85 backdrop-blur-xs border border-[#d8e2de] shadow-2xs focus-within:bg-white focus-within:border-[#28b28d]/60 focus-within:shadow-[0_4px_16px_rgba(15,107,82,0.08)] px-4 transition-all"
          >
            <Search className="w-4 h-4 text-[#737b78] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={librarySearchQuery}
              onChange={(e) => setLibrarySearchQuery(e.target.value)}
              placeholder="Cerca in tutto l’archivio..."
              aria-label="Cerca documenti in tutto l’archivio"
              className="flex-1 bg-transparent outline-none text-[14px] text-[#141414] placeholder:text-[#8c9491] min-w-0"
            />
            {librarySearchQuery && (
              <button
                type="button"
                onClick={() => setLibrarySearchQuery('')}
                className="w-6 h-6 rounded-full hover:bg-[#e5eae8] flex items-center justify-center text-[#616161] hover:text-[#141414] cursor-pointer shrink-0"
                aria-label="Cancella ricerca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 3. Nuova cartella */}
          <button
            type="button"
            data-ripple="emerald"
            onClick={() => setFolderModal({ kind: 'create', parentId: activeFolderId })}
            title="Nuova cartella (Shift+F)"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] border border-[#cde3d8] text-[#0f6b52] text-[13.5px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 shrink-0" />
            <span>Nuova cartella</span>
          </button>

          {/* 4. Carica */}
          <button
            type="button"
            data-ripple="light"
            onClick={() => uploadInputRef.current?.click()}
            disabled={isUploading}
            title="Carica documenti (Shift+U)"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold shadow-xs cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap"
          >
            {isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Upload className="w-4 h-4 shrink-0" />
            )}
            <span>{isUploading ? 'Caricamento...' : 'Carica'}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body: Breadcrumb directly below demarcation line + Folders + Documents */}
      <div
        className={`flex-1 overflow-y-auto px-6 sm:px-10 lg:px-14 pt-3.5 space-y-5 ${
          visibleDocs.length > 0 ? 'pb-28' : 'pb-16'
        }`}
      >
        {/* Interactive Drop-Target Breadcrumb (Archivio > ...) */}
        <nav aria-label="Percorso cartelle" className="flex items-center flex-wrap gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setActiveFolderId(null)}
            onDragOver={(e) => {
              if (!isArchiveDragEvent(e)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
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
                    if (!isArchiveDragEvent(e)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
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

        {/* LEVEL 4: Sub-Folders Grid (Compact Icons, Drag & Drop preserved) */}
        {visibleFolders.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold uppercase tracking-wider text-[#59635f]">
                Cartelle ({visibleFolders.length})
              </h2>
              <span className="text-[12px] text-[#59635f] hidden sm:inline">
                Trascina file o cartelle su una cartella per spostarli
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {visibleFolders.map((folder) => (
                <FolderCard
                  key={folder.id}
                  folder={folder}
                  highlighted={highlightedArchiveFolderIds.includes(folder.id)}
                  highlightBadge={highlightedArchiveBadge}
                  isEmpty={countFolderItems(folder.id) === 0}
                  itemCount={
                    showFavoritesOnly
                      ? (favoriteCountByFolder.get(folder.id) ?? 0)
                      : countFolderItems(folder.id)
                  }
                  countUnit={
                    showFavoritesOnly
                      ? { singular: 'documento', plural: 'documenti' }
                      : undefined
                  }
                  isDropTarget={dropTargetId === folder.id}
                  dropBadgeLabel={
                    draggingDocIds.length > 1
                      ? `Sposta ${draggingDocIds.length} documenti qui`
                      : 'Rilascia qui'
                  }
                  isMenuOpen={openMenuFolderId === folder.id}
                  onToggleMenu={() =>
                    setOpenMenuFolderId((curr) => (curr === folder.id ? null : folder.id))
                  }
                  onCloseMenu={() => setOpenMenuFolderId(null)}
                  onOpen={() => {
                    setOpenMenuFolderId(null);
                    if (isSearching) {
                      setLibrarySearchQuery('');
                    }
                    setActiveFolderId(folder.id);
                  }}
                  onRename={() => setFolderModal({ kind: 'rename', folder })}
                  onMove={() =>
                    setFolderModal({
                      kind: 'move',
                      itemType: 'folder',
                      itemIds: [folder.id],
                      itemLabel: folder.name,
                    })
                  }
                  onDelete={() => {
                    if (countFolderItems(folder.id) === 0) {
                      deleteFolder(folder.id);
                    } else {
                      setFolderModal({ kind: 'delete', folder });
                    }
                  }}
                  onDragStart={handleDragStartFolder(folder)}
                  onDragEnd={handleDragEndItem}
                  onDragOver={(e) => {
                    if (!isArchiveDragEvent(e)) return;
                    const payload = activeDragPayloadRef.current;
                    if (payload?.type === 'folder' && payload.id === folder.id) return;
                    if (payload?.type === 'documents') {
                      const hasMovable = payload.ids.some((id) => {
                        const doc = documents.find((d) => d.id === id);
                        return doc && doc.folderId !== folder.id;
                      });
                      if (!hasMovable) return;
                    }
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
        {!(showFavoritesOnly && !isSearching && visibleDocs.length === 0 && visibleFolders.length > 0) && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold uppercase tracking-wider text-[#59635f]">
                Documenti ({visibleDocs.length})
              </h2>
            </div>

            {visibleDocs.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {visibleDocs.map((doc) => {
                  const parentFolderName = isSearching
                    ? doc.folderId
                      ? folders.find((f) => f.id === doc.folderId)?.name ?? 'Archivio'
                      : 'Archivio'
                    : undefined;
                  return (
                    <DocumentRowCard
                      key={doc.id}
                      doc={doc}
                      selected={selectedDocumentIds.includes(doc.id)}
                      isDragging={draggingDocIds.includes(doc.id)}
                      highlighted={
                        highlightedDocId === doc.id ||
                        highlightedArchiveDocIds.includes(doc.id)
                      }
                      highlightBadge={
                        highlightedArchiveDocIds.includes(doc.id)
                          ? highlightedArchiveBadge
                          : 'Trovato'
                      }
                      parentFolderName={parentFolderName}
                      showInFolderAction={
                        isSearching ? () => handleShowInFolder(doc) : undefined
                      }
                      onToggleSelect={() => toggleSelectDocument(doc.id)}
                      onOpen={() => openDocumentModal(doc.id)}
                      onToggleFavorite={() => toggleFavoriteDocument(doc.id)}
                      onDragStart={handleDragStartDocument(doc)}
                      onDragEnd={handleDragEndItem}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[20px] border border-dashed border-[#d7dfdb] bg-white/60 backdrop-blur-[2px] py-8 px-6 text-center space-y-2">
                {showFavoritesOnly && !isSearching ? (
                  <>
                    <p className="text-[15px] font-medium text-[#3d4441]">
                      {activeFolderId
                        ? 'Nessun documento preferito in questa cartella.'
                        : 'Nessun documento nei preferiti.'}
                    </p>
                    <p className="text-[13px] text-[#7a827f]">
                      Clicca sulla stella accanto a un documento per aggiungerlo ai tuoi preferiti e ritrovarlo subito qui.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowFavoritesOnly(false)}
                      className="mt-2 inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] text-[#0f6b52] text-[13px] font-semibold cursor-pointer transition-colors"
                    >
                      Mostra tutti gli elementi
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[15px] font-medium text-[#3d4441]">
                      {isSearching
                        ? showFavoritesOnly
                          ? 'Nessun documento preferito trovato per questa ricerca.'
                          : 'Nessun documento trovato nell’archivio per questa ricerca.'
                        : 'Questa cartella non contiene ancora documenti.'}
                    </p>
                    <p className="text-[13px] text-[#7a827f]">
                      {isSearching
                        ? 'Prova a cercare con un altro termine oppure cancella la ricerca.'
                        : 'Carica un file con «Carica» oppure trascinalo qui dal computer.'}
                    </p>
                    {isSearching && showFavoritesOnly ? (
                      <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowFavoritesOnly(false)}
                          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] text-[#0f6b52] text-[13px] font-semibold cursor-pointer transition-colors"
                        >
                          Disattiva filtro Preferiti
                        </button>
                        <button
                          type="button"
                          onClick={() => setLibrarySearchQuery('')}
                          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white hover:bg-[#f4f6f5] border border-[#d6ddd9] text-[#3d4441] text-[13px] font-semibold cursor-pointer transition-colors"
                        >
                          Cancella ricerca
                        </button>
                      </div>
                    ) : !isSearching && !showFavoritesOnly ? (
                      <button
                        type="button"
                        onClick={() => uploadInputRef.current?.click()}
                        className="mt-2 inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold cursor-pointer transition-colors shadow-2xs"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Carica documento</span>
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Contextual Multi-Select Toolbar (Positioned cleanly above the bottom "House" pill) */}
      {selectedDocumentIds.length > 0 && (
        <div className="fixed bottom-[72px] left-1/2 -translate-x-1/2 z-40 animate-modal-in">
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
              title="Stampa selezionati (Ctrl+P)"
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

            <HoldToDeleteButton
              variant="compact"
              durationMs={3000}
              idleLabel="Elimina (tieni 3s)"
              title="Tieni premuto 3 secondi per eliminare i documenti selezionati"
              ariaLabel="Tieni premuto 3 secondi per eliminare i documenti selezionati"
              onComplete={() => deleteDocuments(selectedDocumentIds)}
            />

            <button
              type="button"
              onClick={clearSelectedDocuments}
              className="w-8 h-8 rounded-full hover:bg-[#f1f3f2] flex items-center justify-center text-[#6b7270] hover:text-[#141414] cursor-pointer ml-0.5"
              title="Deseleziona tutto (Esc)"
              aria-label="Deseleziona tutto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Centered "House" Pill expanding into in-place Archive AI bar */}
      <FloatingHousePrompt mode="archive" />

      {/* Folder CRUD Modals */}
      <FolderModals modal={folderModal} onClose={() => setFolderModal(null)} />

      {/* Archive Upload Modal with Folder Selection & AI Overview Opt-out Switch */}
      {pendingUploadFiles.length > 0 && (
        <HomeUploadModal
          files={pendingUploadFiles}
          initialFolderId={activeFolderId}
          onRemoveFile={(idx) =>
            setPendingUploadFiles((prev) => prev.filter((_, i) => i !== idx))
          }
          onCancel={() => {
            setPendingUploadFiles([]);
            setIsUploading(false);
          }}
          onCompleted={() => {
            setPendingUploadFiles([]);
            setIsUploading(false);
          }}
        />
      )}
    </div>
  );
};
