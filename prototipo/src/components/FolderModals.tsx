import React, { useState, useEffect, useMemo } from 'react';
import { X, Folder, FolderPlus, FolderInput, Trash2, Copy, Check } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { COLOR_PRESETS } from '../data/mockData';
import type { FolderItem } from '../types/app';

export type FolderModalState =
  | { kind: 'create'; parentId: string | null }
  | { kind: 'rename'; folder: FolderItem }
  | { kind: 'delete'; folder: FolderItem }
  | { kind: 'move'; itemType: 'folder' | 'document'; itemIds: string[]; itemLabel: string }
  | null;

interface FolderModalsProps {
  modal: FolderModalState;
  onClose: () => void;
}

export const FolderModals: React.FC<FolderModalsProps> = ({ modal, onClose }) => {
  const {
    folders,
    documents,
    createFolder,
    renameFolder,
    deleteFolder,
    moveFolder,
    moveDocument,
    clearSelectedDocuments,
  } = useAppState();

  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(COLOR_PRESETS[0]);
  const [selectedDestId, setSelectedDestId] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const [copiedName, setCopiedName] = useState(false);

  useEffect(() => {
    if (!modal) return;
    if (modal.kind === 'create') {
      setName('');
      setColor(COLOR_PRESETS[0]);
    } else if (modal.kind === 'rename') {
      setName(modal.folder.name);
    } else if (modal.kind === 'move') {
      setSelectedDestId(null);
    } else if (modal.kind === 'delete') {
      setConfirmName('');
      setCopiedName(false);
    }
  }, [modal]);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, onClose]);

  const deleteScope = useMemo(() => {
    if (!modal || modal.kind !== 'delete') return { subfolderCount: 0, docCount: 0 };
    const toRemove = new Set<string>([modal.folder.id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of folders) {
        if (f.parentId && toRemove.has(f.parentId) && !toRemove.has(f.id)) {
          toRemove.add(f.id);
          changed = true;
        }
      }
    }
    return {
      subfolderCount: toRemove.size - 1,
      docCount: documents.filter((d) => d.folderId && toRemove.has(d.folderId)).length,
    };
  }, [documents, folders, modal]);

  const handleCopyFolderName = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore fallback copy failure
      }
      document.body.removeChild(textarea);
    }
    setCopiedName(true);
    window.setTimeout(() => setCopiedName(false), 1800);
  };

  if (!modal) return null;

  const isDescendant = (folderId: string, candidateParentId: string | null): boolean => {
    let cursor = candidateParentId;
    while (cursor) {
      if (cursor === folderId) return true;
      cursor = folders.find((f) => f.id === cursor)?.parentId ?? null;
    }
    return false;
  };

  const renderFolderTree = (parentId: string | null, depth = 0): React.ReactNode => {
    const children = folders.filter((f) => f.parentId === parentId);
    return children.map((f) => {
      const disabled =
        modal.kind === 'move' &&
        modal.itemType === 'folder' &&
        (modal.itemIds.includes(f.id) ||
          modal.itemIds.some((movingId) => isDescendant(movingId, f.id)));

      return (
        <React.Fragment key={f.id}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setSelectedDestId(f.id)}
            style={{ paddingLeft: `${14 + depth * 18}px` }}
            className={`w-full flex items-center gap-2.5 py-2 pr-3 rounded-[10px] text-left text-[14px] ${
              disabled
                ? 'opacity-40 cursor-not-allowed'
                : selectedDestId === f.id
                  ? 'bg-[#def0e5] text-[#0f6b52] font-semibold cursor-pointer'
                  : 'hover:bg-[#f5f5f5] text-[#141414] cursor-pointer'
            }`}
          >
            <Folder className="w-4 h-4 shrink-0" style={{ color: f.color }} />
            <span className="truncate">{f.name}</span>
          </button>
          {renderFolderTree(f.id, depth + 1)}
        </React.Fragment>
      );
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] bg-white rounded-[32px] border border-[#e6e6e6] shadow-[0px_20px_72px_0px_rgba(0,0,0,0.18)] overflow-hidden animate-modal-in p-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* CREATE FOLDER */}
        {modal.kind === 'create' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              createFolder(name.trim(), modal.parentId, color);
              onClose();
            }}
            className="space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FolderPlus className="w-5 h-5 text-[#0f6b52]" />
                <h3 className="text-[20px] font-semibold text-[#141414]">Nuova cartella</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#f5f5f5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome cartella (es. Bollette 2026)"
                className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[15px] text-[#141414] outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full cursor-pointer ${
                      color === c ? 'ring-2 ring-offset-2 ring-[#141414]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-full border border-[#e0e0e0] bg-white text-[14px] font-semibold cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                className="h-10 px-6 rounded-full bg-[#0f6b52] text-white text-[14px] font-semibold cursor-pointer"
              >
                Crea cartella
              </button>
            </div>
          </form>
        )}

        {/* RENAME FOLDER */}
        {modal.kind === 'rename' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              renameFolder(modal.folder.id, name.trim());
              onClose();
            }}
            className="space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[20px] font-semibold text-[#141414]">Rinomina cartella</h3>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#f5f5f5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-12 bg-[#f7f7f7] rounded-[12px] px-4 text-[15px] text-[#141414] outline-none"
            />
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-full border border-[#e0e0e0] bg-white text-[14px] font-semibold cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                className="h-10 px-6 rounded-full bg-[#0f6b52] text-white text-[14px] font-semibold cursor-pointer"
              >
                Salva nome
              </button>
            </div>
          </form>
        )}

        {/* MOVE TO FOLDER TREE */}
        {modal.kind === 'move' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <FolderInput className="w-5 h-5 text-[#0f6b52] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-[19px] font-semibold text-[#141414]">Sposta in...</h3>
                  <p className="text-[12.5px] text-[#616161] truncate">{modal.itemLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#f5f5f5] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[260px] overflow-y-auto border border-[#efefef] rounded-[16px] p-2 space-y-1">
              <button
                type="button"
                onClick={() => setSelectedDestId(null)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-left text-[14px] cursor-pointer ${
                  selectedDestId === null
                    ? 'bg-[#def0e5] text-[#0f6b52] font-semibold'
                    : 'hover:bg-[#f5f5f5] text-[#141414]'
                }`}
              >
                <Folder className="w-4 h-4 text-[#616161]" />
                Archivio (principale)
              </button>
              {renderFolderTree(null, 1)}
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-full border border-[#e0e0e0] bg-white text-[14px] font-semibold cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={() => {
                  if (modal.itemType === 'folder') {
                    modal.itemIds.forEach((id) => moveFolder(id, selectedDestId));
                  } else {
                    modal.itemIds.forEach((id) => moveDocument(id, selectedDestId));
                    clearSelectedDocuments();
                  }
                  onClose();
                }}
                className="h-10 px-6 rounded-full bg-[#0f6b52] text-white text-[14px] font-semibold cursor-pointer"
              >
                Sposta qui
              </button>
            </div>
          </div>
        )}

        {/* DELETE FOLDER CONFIRMATION (type folder name + Copy button) */}
        {modal.kind === 'delete' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (confirmName.trim() !== modal.folder.name) return;
              deleteFolder(modal.folder.id);
              onClose();
            }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-red-600">
                <Trash2 className="w-5 h-5" />
                <h3 className="text-[20px] font-semibold">Conferma eliminazione cartella</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-[#f5f5f5] hover:bg-[#e8e8e8] flex items-center justify-center cursor-pointer"
                aria-label="Chiudi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[14px] text-[#444] leading-relaxed">
              Verrà eliminata la cartella e tutto il suo contenuto
              {deleteScope.docCount > 0 || deleteScope.subfolderCount > 0
                ? ` (${deleteScope.docCount} ${deleteScope.docCount === 1 ? 'documento' : 'documenti'}${deleteScope.subfolderCount > 0 ? ` e ${deleteScope.subfolderCount} ${deleteScope.subfolderCount === 1 ? 'sottocartella' : 'sottocartelle'}` : ''})`
                : ' (attualmente vuota)'}
              . Potrai comunque annullare l’operazione entro 5 secondi.
            </p>

            {/* Folder name display with adjacent Copy button */}
            <div className="space-y-1.5">
              <span className="block text-[12px] font-semibold uppercase tracking-wider text-[#6b7270]">
                Nome della cartella da scrivere
              </span>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[12px] bg-[#f7f7f7] border border-[#e3e7e5]">
                <span className="text-[14.5px] font-semibold text-[#141414] truncate select-all">
                  {modal.folder.name}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyFolderName(modal.folder.name)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer shrink-0 ${
                    copiedName
                      ? 'bg-[#def0e5] text-[#0f6b52]'
                      : 'bg-white hover:bg-[#edf5f1] border border-[#d6dedb] text-[#141414]'
                  }`}
                  title="Copia il nome della cartella"
                  aria-label="Copia nome cartella"
                >
                  {copiedName ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copiato</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copia nome</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-folder-delete-input"
                className="block text-[12.5px] font-medium text-[#55605c]"
              >
                Per confermare, scrivi o incolla il nome esatto della cartella:
              </label>
              <input
                id="confirm-folder-delete-input"
                type="text"
                autoFocus
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder="Scrivi o incolla il nome della cartella"
                className="w-full h-11 bg-[#f7f7f7] rounded-[12px] border border-[#dce3e0] focus:bg-white focus:border-red-500 px-3.5 text-[14.5px] text-[#141414] outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-full border border-[#e0e0e0] bg-white hover:bg-[#f7f7f7] text-[14px] font-semibold cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={confirmName.trim() !== modal.folder.name}
                className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-red-600 hover:bg-red-700 disabled:bg-red-200 disabled:text-white/80 disabled:cursor-not-allowed text-white text-[14px] font-semibold cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Elimina cartella
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
