import React, { useState } from 'react';
import { X, Plus, Trash2, Check, Tag as TagIcon } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { COLOR_PRESETS } from '../data/mockData';

export const TagManagerModal: React.FC = () => {
  const {
    isTagManagerOpen,
    closeTagManager,
    tags,
    createTag,
    updateTag,
    deleteTag,
  } = useAppState();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(COLOR_PRESETS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#0f6b52');

  if (!isTagManagerOpen) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createTag(newName.trim(), newColor);
    setNewName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={closeTagManager}
    >
      <div
        className="w-full max-w-[560px] bg-white rounded-[32px] border border-[#e6e6e6] shadow-[0px_20px_72px_0px_rgba(0,0,0,0.18)] overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-7 py-5 border-b border-[#efefef]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[#def0e5] text-[#0f6b52] flex items-center justify-center">
              <TagIcon className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[20px] font-semibold text-[#141414]">Gestisci tag</h3>
              <p className="text-[13px] text-[#616161]">
                Crea, modifica o rimuovi tag personalizzati per i tuoi documenti.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeTagManager}
            className="w-9 h-9 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] flex items-center justify-center cursor-pointer"
            aria-label="Chiudi gestione tag"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {/* Create new tag form */}
          <form onSubmit={handleCreate} className="bg-[#f7f7f7] rounded-[20px] p-4 space-y-3">
            <p className="text-[13px] font-semibold text-[#141414]">Nuovo tag</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome tag (es. Assicurazione, 2026...)"
                className="flex-1 h-10 bg-white rounded-[12px] px-3.5 text-[14px] text-[#141414] border border-[#e5e5e5] outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#0f6b52] text-white text-[13.5px] font-semibold cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Crea
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                    newColor === c ? 'ring-2 ring-offset-2 ring-[#141414] scale-110' : ''
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
              <label className="inline-flex items-center gap-1.5 text-[12px] text-[#616161] ml-1 cursor-pointer">
                <span>Altro:</span>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>
          </form>

          {/* Existing tags list */}
          <div className="space-y-2">
            <p className="text-[13px] font-semibold text-[#616161]">
              Tag esistenti ({tags.length})
            </p>
            {tags.map((tag) => {
              const isEditing = editingId === tag.id;
              return (
                <div
                  key={tag.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#fafafa] border border-[#efefef]"
                >
                  {isEditing ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="color"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                      />
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 h-9 bg-white rounded-[10px] px-3 text-[14px] border border-[#dcdcdc] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (editName.trim()) {
                            updateTag(tag.id, { name: editName.trim(), color: editColor });
                          }
                          setEditingId(null);
                        }}
                        className="w-8 h-8 rounded-full bg-[#0f6b52] text-white flex items-center justify-center cursor-pointer"
                        title="Salva"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(tag.id);
                          setEditName(tag.name);
                          setEditColor(tag.color);
                        }}
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[13px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: `${tag.color}1f`,
                          color: tag.color,
                          border: `1px solid ${tag.color}44`,
                        }}
                        title="Clicca per modificare"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: tag.color }}
                        />
                        {tag.name}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(tag.id);
                            setEditName(tag.name);
                            setEditColor(tag.color);
                          }}
                          className="text-[12px] px-2.5 py-1 rounded-full bg-white border border-[#e0e0e0] text-[#444] cursor-pointer"
                        >
                          Modifica
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTag(tag.id)}
                          className="w-8 h-8 rounded-full hover:bg-red-50 text-[#616161] hover:text-red-600 flex items-center justify-center cursor-pointer"
                          title="Elimina tag"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
