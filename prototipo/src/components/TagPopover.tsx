import React, { useState } from 'react';
import { Plus, Check, Search } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { COLOR_PRESETS } from '../data/mockData';

interface TagPopoverProps {
  docId: string;
  assignedTagIds: string[];
  align?: 'left' | 'right';
}

export const TagPopover: React.FC<TagPopoverProps> = ({
  docId,
  assignedTagIds,
  align = 'left',
}) => {
  const { tags, toggleTagOnDocument, createTag } = useAppState();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [quickColor, setQuickColor] = useState<string>(COLOR_PRESETS[2]);

  const filtered = tags.filter((t) =>
    t.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const exactMatch = tags.some(
    (t) => t.name.toLowerCase() === query.trim().toLowerCase()
  );

  const handleQuickCreate = () => {
    const cleaned = query.trim();
    if (!cleaned) return;
    const created = createTag(cleaned, quickColor);
    toggleTagOnDocument(docId, created.id);
    setQuery('');
  };

  return (
    <div
      className="relative inline-block"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-dashed border-[#c4c4c4] hover:border-[#0f6b52] text-[#616161] hover:text-[#0f6b52] cursor-pointer"
        title="Assegna o rimuovi tag"
      >
        <Plus className="w-3 h-3" />
        Tag
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
          />
          <div
            className={`absolute z-40 mt-1.5 w-[240px] bg-white rounded-[16px] border border-[#e5e5e5] shadow-[0_14px_40px_rgba(0,0,0,0.14)] p-2.5 space-y-2 animate-modal-in ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            <div className="flex items-center gap-1.5 bg-[#f5f5f5] rounded-[10px] px-2.5 h-8">
              <Search className="w-3.5 h-3.5 text-[#616161] shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cerca o crea tag..."
                className="flex-1 bg-transparent outline-none text-[12.5px] text-[#141414] min-w-0"
                autoFocus
              />
            </div>

            <div className="max-h-[160px] overflow-y-auto space-y-1">
              {filtered.map((tag) => {
                const checked = assignedTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTagOnDocument(docId, tag.id)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[10px] hover:bg-[#f5f5f5] cursor-pointer text-left"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: tag.color }}
                      />
                      <span className="text-[12.5px] font-medium text-[#141414] truncate">
                        {tag.name}
                      </span>
                    </span>
                    <span
                      className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                          : 'border-[#c4c4c4] bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {query.trim() && !exactMatch && (
              <div className="pt-1.5 border-t border-[#efefef] space-y-1.5">
                <div className="flex items-center gap-1">
                  {COLOR_PRESETS.slice(0, 6).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setQuickColor(c)}
                      className={`w-4 h-4 rounded-full cursor-pointer ${
                        quickColor === c ? 'ring-2 ring-offset-1 ring-[#141414]' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleQuickCreate}
                  className="w-full flex items-center justify-center gap-1.5 h-8 rounded-full bg-[#0f6b52] text-white text-[12px] font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Crea “{query.trim()}”
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
