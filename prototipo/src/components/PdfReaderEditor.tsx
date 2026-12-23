import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  BookOpen,
  Check,
  FileWarning,
  Highlighter,
  Loader2,
  MousePointer,
  Pencil,
  StickyNote,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { loadDocumentBlob } from '../agent/pdfBlobStore';
import type {
  DocumentItem,
  PdfHighlight,
  PdfHighlightColor,
  PdfHighlightRect,
  PdfStickyNote,
} from '../types/app';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfToolMode = 'read' | 'highlight' | 'sticky';

export function isPdfDocument(doc: DocumentItem | null | undefined): boolean {
  if (!doc) return false;
  if (doc.format === 'PDF') return true;
  if (doc.mimeType?.toLowerCase() === 'application/pdf') return true;
  if (doc.name?.toLowerCase().endsWith('.pdf')) return true;
  if (doc.fileUrl?.toLowerCase().endsWith('.pdf')) return true;
  return false;
}

const COLOR_STYLES: Record<
  PdfHighlightColor,
  {
    label: string;
    swatch: string;
    highlightBg: string;
    pinBg: string;
    pinBorder: string;
    pinText: string;
    cardBg: string;
    cardBorder: string;
  }
> = {
  yellow: {
    label: 'Giallo',
    swatch: '#facc15',
    highlightBg: 'rgba(254, 240, 138, 0.58)',
    pinBg: '#fef08a',
    pinBorder: '#ca8a04',
    pinText: '#713f12',
    cardBg: '#fefce8',
    cardBorder: '#eab308',
  },
  green: {
    label: 'Verde',
    swatch: '#34d399',
    highlightBg: 'rgba(110, 231, 183, 0.52)',
    pinBg: '#a7f3d0',
    pinBorder: '#059669',
    pinText: '#064e3b',
    cardBg: '#ecfdf5',
    cardBorder: '#10b981',
  },
  blue: {
    label: 'Azzurro',
    swatch: '#60a5fa',
    highlightBg: 'rgba(147, 197, 253, 0.55)',
    pinBg: '#bfdbfe',
    pinBorder: '#2563eb',
    pinText: '#1e3a8a',
    cardBg: '#eff6ff',
    cardBorder: '#3b82f6',
  },
  pink: {
    label: 'Rosa',
    swatch: '#f472b6',
    highlightBg: 'rgba(249, 168, 212, 0.55)',
    pinBg: '#fbcfe8',
    pinBorder: '#db2777',
    pinText: '#831843',
    cardBg: '#fdf2f8',
    cardBorder: '#ec4899',
  },
};

const COLOR_ORDER: PdfHighlightColor[] = ['yellow', 'green', 'blue', 'pink'];
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 2.0;

function clampPercent(val: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, val));
}

function formatNoteTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  toolMode: PdfToolMode;
  activeColor: PdfHighlightColor;
  highlights: PdfHighlight[];
  stickyNotes: PdfStickyNote[];
  openNoteId: string | null;
  editingNoteId: string | null;
  selectedHighlightId: string | null;
  onSelectNote: (noteId: string | null) => void;
  onStartEditNote: (noteId: string | null) => void;
  onSelectHighlight: (highlightId: string | null) => void;
  onCreateDragHighlight: (page: number, rect: PdfHighlightRect) => void;
  onCreateStickyNote: (page: number, xPct: number, yPct: number) => void;
  onUpdateStickyNote: (
    noteId: string,
    updates: Partial<Pick<PdfStickyNote, 'text' | 'color'>>
  ) => void;
  onDeleteStickyNote: (noteId: string) => void;
  onDeleteHighlight: (highlightId: string) => void;
  registerPageRef: (page: number, el: HTMLDivElement | null) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  toolMode,
  activeColor,
  highlights,
  stickyNotes,
  openNoteId,
  editingNoteId,
  selectedHighlightId,
  onSelectNote,
  onStartEditNote,
  onSelectHighlight,
  onCreateDragHighlight,
  onCreateStickyNote,
  onUpdateStickyNote,
  onDeleteStickyNote,
  onDeleteHighlight,
  registerPageRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 612 * scale,
    height: 792 * scale,
  });
  const [dragRect, setDragRect] = useState<PdfHighlightRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [noteDraftText, setNoteDraftText] = useState<string>('');

  const openNote = useMemo(
    () => stickyNotes.find((n) => n.id === openNoteId) ?? null,
    [stickyNotes, openNoteId]
  );

  useEffect(() => {
    if (openNote && editingNoteId === openNote.id) {
      setNoteDraftText(openNote.text);
    }
  }, [openNote, editingNoteId]);

  // Render PDF page onto crisp canvas + official PDF.js TextLayer for exact glyph alignment
  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let textLayer: pdfjsLib.TextLayer | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        setDimensions({ width: viewport.width, height: viewport.height });

        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, viewport.width, viewport.height);
            renderTask = page.render({
              canvas,
              canvasContext: ctx,
              viewport,
            });
            await renderTask.promise;
          }
        }

        if (cancelled) return;

        const textLayerEl = textLayerRef.current;
        if (textLayerEl) {
          const textContent = await page.getTextContent();
          if (cancelled) return;

          textLayerEl.innerHTML = '';
          textLayerEl.style.setProperty('--total-scale-factor', String(scale));
          textLayerEl.style.setProperty('--scale-round-x', '1px');
          textLayerEl.style.setProperty('--scale-round-y', '1px');
          pdfjsLib.setLayerDimensions(textLayerEl, viewport);

          textLayer = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textLayerEl,
            viewport,
          });
          await textLayer.render();
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'RenderingCancelledException') return;
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
      if (textLayer) {
        textLayer.cancel();
      }
    };
  }, [pdfDoc, pageNumber, scale]);

  const toRelativePercent = useCallback((clientX: number, clientY: number) => {
    const el = pageContainerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clampPercent(((clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clampPercent(((clientY - rect.top) / rect.height) * 100, 0, 100),
    };
  }, []);

  const handlePagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (toolMode === 'highlight') {
      e.preventDefault();
      const pt = toRelativePercent(e.clientX, e.clientY);
      if (!pt) return;
      dragStartRef.current = pt;
      setDragRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (toolMode === 'sticky') {
      e.preventDefault();
      const pt = toRelativePercent(e.clientX, e.clientY);
      if (!pt) return;
      onCreateStickyNote(pageNumber, clampPercent(pt.x, 4, 96), clampPercent(pt.y, 4, 96));
    }
  };

  const handlePagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (toolMode !== 'highlight' || !dragStartRef.current) return;
    const pt = toRelativePercent(e.clientX, e.clientY);
    if (!pt) return;
    const sx = dragStartRef.current.x;
    const sy = dragStartRef.current.y;
    setDragRect({
      x: Math.min(sx, pt.x),
      y: Math.min(sy, pt.y),
      w: Math.abs(pt.x - sx),
      h: Math.abs(pt.y - sy),
    });
  };

  const handlePagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (toolMode !== 'highlight' || !dragStartRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
    const endPt = toRelativePercent(e.clientX, e.clientY);
    const sx = dragStartRef.current.x;
    const sy = dragStartRef.current.y;
    const finalRect = endPt
      ? {
          x: Math.min(sx, endPt.x),
          y: Math.min(sy, endPt.y),
          w: Math.abs(endPt.x - sx),
          h: Math.abs(endPt.y - sy),
        }
      : dragRect;
    dragStartRef.current = null;
    setDragRect(null);
    if (finalRect && finalRect.w >= 1.2 && finalRect.h >= 0.8) {
      onCreateDragHighlight(pageNumber, finalRect);
    }
  };

  return (
    <div
      ref={(el) => {
        pageContainerRef.current = el;
        registerPageRef(pageNumber, el);
      }}
      data-pdf-page={pageNumber}
      style={{ width: dimensions.width, height: dimensions.height }}
      onPointerDown={handlePagePointerDown}
      onPointerMove={handlePagePointerMove}
      onPointerUp={handlePagePointerUp}
      className={`relative mx-auto bg-white rounded-[8px] shadow-[0_4px_20px_rgba(0,0,0,0.09)] border border-[#dfe5e2] select-text ${
        toolMode === 'highlight'
          ? 'cursor-crosshair select-none'
          : toolMode === 'sticky'
            ? 'cursor-cell select-none'
            : 'cursor-text'
      }`}
    >
      {/* Rendered PDF Canvas */}
      <canvas ref={canvasRef} className="block rounded-[8px] pointer-events-none" />

      {/* Selectable Text Layer (official PDF.js TextLayer, active in Leggi mode) */}
      <div
        ref={textLayerRef}
        className={`pdf-text-layer rounded-[8px] ${
          toolMode === 'read' ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        aria-hidden="false"
      />

      {/* Saved Highlights Overlay */}
      <div className="absolute inset-0 pointer-events-none rounded-[8px]">
        {highlights.map((hl) => {
          const style = COLOR_STYLES[hl.color];
          const isSelected = selectedHighlightId === hl.id;
          const anchor = hl.rects[0];
          return (
            <React.Fragment key={hl.id}>
              {hl.rects.map((r, rIdx) => (
                <button
                  key={`${hl.id}-r-${rIdx}`}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNote(null);
                    onSelectHighlight(isSelected ? null : hl.id);
                  }}
                  style={{
                    left: `${r.x}%`,
                    top: `${r.y}%`,
                    width: `${r.w}%`,
                    height: `${r.h}%`,
                    backgroundColor: style.highlightBg,
                    mixBlendMode: 'multiply',
                  }}
                  title={hl.selectedText ? `«${hl.selectedText.slice(0, 80)}» — Clicca per opzioni` : 'Evidenziazione — Clicca per rimuovere'}
                  aria-label="Evidenziazione testo"
                  className={`pointer-events-auto absolute rounded-[3px] cursor-pointer transition-shadow ${
                    isSelected ? 'ring-2 ring-[#0f6b52]' : 'hover:ring-1 hover:ring-black/25'
                  }`}
                />
              ))}

              {isSelected && anchor && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: `${clampPercent(anchor.x, 4, 64)}%`,
                    top: `${clampPercent(anchor.y + anchor.h + 1.5, 4, 86)}%`,
                  }}
                  className="pointer-events-auto absolute z-30 w-[230px] bg-white rounded-[14px] border border-[#dce3e0] shadow-[0_12px_30px_rgba(0,0,0,0.16)] p-3 space-y-2 animate-modal-in"
                >
                  {hl.selectedText && (
                    <p className="text-[12px] text-[#3a4240] leading-snug line-clamp-3 italic">
                      «{hl.selectedText}»
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteHighlight(hl.id);
                        onSelectHighlight(null);
                      }}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-red-50 hover:bg-red-100 text-red-700 text-[11.5px] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Elimina evidenziazione
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectHighlight(null)}
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[#6b7270] hover:bg-[#f1f3f2] cursor-pointer"
                      aria-label="Chiudi"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {/* Live Drag Highlight Preview */}
        {dragRect && dragRect.w > 0 && dragRect.h > 0 && (
          <div
            style={{
              left: `${dragRect.x}%`,
              top: `${dragRect.y}%`,
              width: `${dragRect.w}%`,
              height: `${dragRect.h}%`,
              backgroundColor: COLOR_STYLES[activeColor].highlightBg,
              mixBlendMode: 'multiply',
            }}
            className="absolute rounded-[3px] border border-[#0f6b52]/50"
          />
        )}
      </div>

      {/* Sticky Notes Pins & Openable Cards */}
      <div className="absolute inset-0 pointer-events-none">
        {stickyNotes.map((note) => {
          const style = COLOR_STYLES[note.color];
          const isOpen = openNoteId === note.id;
          const isEditingThis = editingNoteId === note.id;
          const placeCardLeft = note.x > 58;
          const placeCardAbove = note.y > 72;

          return (
            <div
              key={note.id}
              style={{ left: `${note.x}%`, top: `${note.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-auto"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectHighlight(null);
                  if (isOpen) {
                    onSelectNote(null);
                    onStartEditNote(null);
                  } else {
                    onSelectNote(note.id);
                    onStartEditNote(note.text.trim() ? null : note.id);
                  }
                }}
                style={{
                  backgroundColor: style.pinBg,
                  borderColor: style.pinBorder,
                  color: style.pinText,
                }}
                title={note.text ? `Nota: ${note.text.slice(0, 60)}` : 'Apri nota sticky'}
                aria-label={`Apri nota sticky pagina ${pageNumber}`}
                className={`w-7 h-7 rounded-[9px] border-2 shadow-[0_3px_10px_rgba(0,0,0,0.18)] flex items-center justify-center cursor-pointer transition-transform ${
                  isOpen ? 'scale-110 ring-2 ring-[#0f6b52]/50' : 'hover:scale-110'
                }`}
              >
                <StickyNote className="w-3.5 h-3.5" />
              </button>

              {isOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    backgroundColor: style.cardBg,
                    borderColor: style.cardBorder,
                  }}
                  className={`absolute z-40 w-[260px] rounded-[16px] border shadow-[0_16px_38px_rgba(0,0,0,0.2)] p-3 space-y-2.5 animate-modal-in ${
                    placeCardLeft ? 'right-8' : 'left-8'
                  } ${placeCardAbove ? 'bottom-0' : 'top-0'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {COLOR_ORDER.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onUpdateStickyNote(note.id, { color: c })}
                          style={{ backgroundColor: COLOR_STYLES[c].swatch }}
                          aria-label={`Colore nota ${COLOR_STYLES[c].label}`}
                          className={`w-4 h-4 rounded-full cursor-pointer border ${
                            note.color === c ? 'border-[#141414] scale-110' : 'border-black/15'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10.5px] text-[#5c6663]">
                        {formatNoteTime(note.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectNote(null);
                          onStartEditNote(null);
                        }}
                        className="w-5 h-5 rounded-full flex items-center justify-center text-[#5c6663] hover:bg-black/10 cursor-pointer"
                        aria-label="Chiudi nota"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditingThis ? (
                    <div className="space-y-2">
                      <textarea
                        value={noteDraftText}
                        onChange={(e) => setNoteDraftText(e.target.value)}
                        rows={4}
                        autoFocus
                        placeholder="Scrivi qui la tua nota sul passaggio…"
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            if (!note.text.trim()) {
                              onDeleteStickyNote(note.id);
                              onSelectNote(null);
                            }
                            onStartEditNote(null);
                          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                            e.preventDefault();
                            onUpdateStickyNote(note.id, { text: noteDraftText.trim() });
                            onStartEditNote(null);
                          }
                        }}
                        className="w-full rounded-[10px] bg-white/85 border border-black/15 px-2.5 py-2 text-[13px] leading-relaxed text-[#141414] focus:outline-none focus:border-[#0f6b52] resize-y"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteStickyNote(note.id);
                            onSelectNote(null);
                            onStartEditNote(null);
                          }}
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-full text-red-700 hover:bg-red-100/70 text-[11.5px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Elimina
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!note.text.trim()) {
                                onDeleteStickyNote(note.id);
                                onSelectNote(null);
                              }
                              onStartEditNote(null);
                            }}
                            className="h-7 px-2.5 rounded-full bg-white/80 hover:bg-white text-[11.5px] font-semibold text-[#4a524f] cursor-pointer"
                          >
                            Annulla
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const cleaned = noteDraftText.trim();
                              if (!cleaned) {
                                onDeleteStickyNote(note.id);
                                onSelectNote(null);
                              } else {
                                onUpdateStickyNote(note.id, { text: cleaned });
                              }
                              onStartEditNote(null);
                            }}
                            className="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[11.5px] font-semibold cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            Salva
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-[13.5px] leading-relaxed text-[#1a1a1a] whitespace-pre-wrap break-words">
                        {note.text || 'Nota vuota.'}
                      </p>
                      <div className="flex items-center justify-between pt-1 border-t border-black/10">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteStickyNote(note.id);
                            onSelectNote(null);
                          }}
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-full text-red-700 hover:bg-red-100/70 text-[11.5px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNoteDraftText(note.text);
                            onStartEditNote(note.id);
                          }}
                          className="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-white/90 hover:bg-white border border-black/10 text-[#141414] text-[11.5px] font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Modifica
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Subtle page number badge */}
      <span className="pointer-events-none absolute bottom-2 right-2.5 px-2 py-0.5 rounded-full bg-black/55 text-white text-[10.5px] font-semibold">
        Pag. {pageNumber}
      </span>
    </div>
  );
};

export interface PdfReaderEditorProps {
  doc: DocumentItem;
  focusPage?: number;
  className?: string;
}

export const PdfReaderEditor: React.FC<PdfReaderEditorProps> = ({
  doc,
  focusPage,
  className = '',
}) => {
  const {
    pdfAnnotations,
    addPdfHighlight,
    deletePdfHighlight,
    addPdfStickyNote,
    updatePdfStickyNote,
    deletePdfStickyNote,
    reattachDocumentFile,
  } = useAppState();

  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [needsReattach, setNeedsReattach] = useState<boolean>(false);
  const reattachInputRef = useRef<HTMLInputElement | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [toolMode, setToolMode] = useState<PdfToolMode>('read');
  const [activeColor, setActiveColor] = useState<PdfHighlightColor>('yellow');
  const [scale, setScale] = useState<number>(1.05);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [selectedHighlightId, setSelectedHighlightId] = useState<string | null>(null);
  const [annotationsMenuOpen, setAnnotationsMenuOpen] = useState<boolean>(false);

  // Floating bar shown when user selects text in Leggi mode
  const [pendingSelection, setPendingSelection] = useState<{
    page: number;
    rects: PdfHighlightRect[];
    text: string;
    x: number;
    y: number;
  } | null>(null);

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const registerPageRef = useCallback((page: number, el: HTMLDivElement | null) => {
    pageRefs.current[page] = el;
  }, []);

  const isPdf = isPdfDocument(doc);

  const bundle = pdfAnnotations[doc.id] ?? { highlights: [], stickyNotes: [] };
  const totalAnnotations = bundle.highlights.length + bundle.stickyNotes.length;

  // Load PDF bytes reliably: rawFile -> IndexedDB blob store -> fetch(fileUrl)
  useEffect(() => {
    setOpenNoteId(null);
    setEditingNoteId(null);
    setSelectedHighlightId(null);
    setPendingSelection(null);
    setAnnotationsMenuOpen(false);
    setNeedsReattach(false);

    if (!isPdf) {
      setPdfProxy(null);
      setNumPages(0);
      setLoadError(null);
      return;
    }

    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    setIsLoading(true);
    setLoadError(null);

    const loadPdfBytes = async () => {
      try {
        let buffer: ArrayBuffer | null = null;

        // 1. Live browser File reference (fastest, same session)
        if (doc.rawFile) {
          buffer = await doc.rawFile.arrayBuffer();
        }

        // 2. Persistent IndexedDB binary store (survives reloads forever)
        if (!buffer) {
          const storedBlob = await loadDocumentBlob(doc.id);
          if (storedBlob) {
            buffer = await storedBlob.arrayBuffer();
          }
        }

        // 3. Built-in public URL (/documents/*.pdf) or still-live blob URL
        if (!buffer && doc.fileUrl) {
          const res = await fetch(doc.fileUrl);
          if (res.ok) {
            buffer = await res.arrayBuffer();
          }
        }

        if (cancelled) return;

        if (!buffer || buffer.byteLength === 0) {
          setPdfProxy(null);
          setNumPages(0);
          setNeedsReattach(true);
          setLoadError('Il file PDF locale non è più in memoria dopo un ricaricamento precedente.');
          setIsLoading(false);
          return;
        }

        const dataCopy = new Uint8Array(buffer.slice(0));
        activeTask = pdfjsLib.getDocument({ data: dataCopy });
        const loaded = await activeTask.promise;

        if (cancelled) {
          void activeTask.destroy();
          return;
        }
        setPdfProxy(loaded);
        setNumPages(loaded.numPages);
        setNeedsReattach(false);
        setIsLoading(false);
      } catch {
        if (cancelled) return;
        setPdfProxy(null);
        setNumPages(0);
        setNeedsReattach(true);
        setLoadError('Il file PDF locale non è più in memoria dopo un ricaricamento precedente.');
        setIsLoading(false);
      }
    };

    void loadPdfBytes();

    return () => {
      cancelled = true;
      if (activeTask) {
        void activeTask.destroy();
      }
    };
  }, [isPdf, doc.id, doc.fileUrl, doc.rawFile, reloadTick]);

  const handleReattachSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await reattachDocumentFile(doc.id, file);
    setReloadTick((t) => t + 1);
  };

  // Smooth scroll to cited page when requested
  useEffect(() => {
    if (!focusPage || focusPage < 1 || focusPage > numPages) return;
    const el = pageRefs.current[focusPage];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusPage, numPages]);

  // Intercept Ctrl + wheel / Win (Meta) + wheel over the PDF reader so zoom applies to the reader instead of Chrome
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.deltaY === 0) return;

      const absDelta = Math.abs(e.deltaY);
      const step =
        absDelta >= 40
          ? e.deltaY < 0
            ? 0.1
            : -0.1
          : Math.sign(-e.deltaY) * Math.max(0.03, Math.min(0.1, absDelta * 0.006));

      setScale((prev) =>
        Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + step).toFixed(2))))
      );
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [isPdf]);

  // Capture native text selection in Leggi mode
  const handleMouseUpOnViewer = () => {
    if (toolMode !== 'read') return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setPendingSelection(null);
      return;
    }
    const text = sel.toString().trim();
    if (!text) {
      setPendingSelection(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const startEl =
      range.startContainer instanceof HTMLElement
        ? range.startContainer
        : range.startContainer.parentElement;
    const pageEl = startEl?.closest('[data-pdf-page]') as HTMLElement | null;
    if (!pageEl) {
      setPendingSelection(null);
      return;
    }

    const pageNum = parseInt(pageEl.dataset.pdfPage ?? '1', 10);
    const pageRect = pageEl.getBoundingClientRect();
    if (pageRect.width <= 0 || pageRect.height <= 0) return;

    const clientRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 2 && r.height > 2
    );
    if (clientRects.length === 0) return;

    const rects: PdfHighlightRect[] = clientRects.map((r) => ({
      x: clampPercent(((r.left - pageRect.left) / pageRect.width) * 100, 0, 100),
      y: clampPercent(((r.top - pageRect.top) / pageRect.height) * 100, 0, 100),
      w: clampPercent((r.width / pageRect.width) * 100, 0.5, 100),
      h: clampPercent((r.height / pageRect.height) * 100, 0.5, 100),
    }));

    const first = clientRects[0];
    setPendingSelection({
      page: pageNum,
      rects,
      text: text.slice(0, 320),
      x: first.left + first.width / 2,
      y: Math.max(16, first.top - 10),
    });
  };

  const handleSaveTextSelection = (color: PdfHighlightColor) => {
    if (!pendingSelection) return;
    addPdfHighlight(doc.id, {
      page: pendingSelection.page,
      color,
      rects: pendingSelection.rects,
      selectedText: pendingSelection.text,
    });
    window.getSelection()?.removeAllRanges();
    setPendingSelection(null);
  };

  const handleCreateDragHighlight = (page: number, rect: PdfHighlightRect) => {
    addPdfHighlight(doc.id, {
      page,
      color: activeColor,
      rects: [rect],
    });
  };

  const handleCreateStickyNote = (page: number, x: number, y: number) => {
    const created = addPdfStickyNote(doc.id, {
      page,
      x,
      y,
      color: activeColor,
      text: '',
    });
    setOpenNoteId(created.id);
    setEditingNoteId(created.id);
    setToolMode('read');
  };

  const jumpToPageAndNote = (page: number, noteId?: string) => {
    setAnnotationsMenuOpen(false);
    const el = pageRefs.current[page];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (noteId) {
      setSelectedHighlightId(null);
      setOpenNoteId(noteId);
      setEditingNoteId(null);
    }
  };

  if (!isPdfDocument(doc)) {
    return (
      <div
        className={`flex-1 flex flex-col items-center justify-center text-center p-8 bg-[#f4f6f5] text-[#4a524f] ${className}`}
      >
        <div className="w-12 h-12 rounded-2xl bg-white border border-[#dfe5e2] flex items-center justify-center text-[#0f6b52] mb-3 shadow-2xs">
          <FileWarning className="w-6 h-6" />
        </div>
        <h3 className="text-[16px] font-semibold text-[#141414]">
          Lettore ed evidenziatore disponibile solo per file PDF
        </h3>
        <p className="text-[13.5px] text-[#6b7270] max-w-[360px] mt-1.5 leading-relaxed">
          {`«${doc.name}» è in formato ${doc.format}. Per evidenziare passaggi e inserire note sticky, apri un documento PDF.`}
        </p>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full min-h-0 overflow-hidden bg-[#edf1ef] relative ${className}`}>
      {/* Permanently Fixed Top Interactive Toolbar */}
      <div className="sticky top-0 z-30 px-3 py-2 bg-white border-b border-[#e3e8e6] flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
        {/* Left Group: Tool Modes + Color Swatches slightly offset */}
        <div className="inline-flex flex-wrap items-center gap-3.5">
          {/* Tool Modes */}
          <div className="inline-flex items-center gap-1 bg-[#f2f5f4] p-1 rounded-full">
            <button
              type="button"
              onClick={() => {
                setToolMode('read');
                setPendingSelection(null);
              }}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                toolMode === 'read'
                  ? 'bg-white text-[#0f6b52] shadow-2xs'
                  : 'text-[#55605c] hover:text-[#141414]'
              }`}
              title="Leggi e seleziona testo"
            >
              <MousePointer className="w-3.5 h-3.5" />
              <span>Leggi</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setToolMode('highlight');
                setPendingSelection(null);
              }}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                toolMode === 'highlight'
                  ? 'bg-[#fef08a] text-[#713f12] shadow-2xs'
                  : 'text-[#55605c] hover:text-[#141414]'
              }`}
              title="Trascina sul documento per evidenziare a mano"
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span>Evidenzia</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setToolMode('sticky');
                setPendingSelection(null);
              }}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                toolMode === 'sticky'
                  ? 'bg-[#0f6b52] text-white shadow-2xs'
                  : 'text-[#55605c] hover:text-[#141414]'
              }`}
              title="Clicca un punto qualsiasi del PDF per inserire una nota sticky"
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span>Nota sticky</span>
            </button>
          </div>

          {/* Color Swatches */}
          <div className="inline-flex items-center gap-1.5" aria-label="Colore evidenziatore e note">
            {COLOR_ORDER.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setActiveColor(c)}
                style={{ backgroundColor: COLOR_STYLES[c].swatch }}
                title={COLOR_STYLES[c].label}
                aria-label={`Colore ${COLOR_STYLES[c].label}`}
                className={`w-5 h-5 rounded-full cursor-pointer transition-transform border ${
                  activeColor === c
                    ? 'border-[#141414] scale-115 ring-2 ring-[#0f6b52]/25'
                    : 'border-black/15 hover:scale-105'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Zoom & Annotations Menu */}
        <div className="inline-flex items-center gap-1.5">
          <div className="inline-flex items-center bg-[#f2f5f4] rounded-full p-0.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(MIN_ZOOM, Number((s - 0.15).toFixed(2))))}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#4a524f] hover:bg-white cursor-pointer"
              title="Riduci zoom (Ctrl / Win + rotella)"
              aria-label="Riduci zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11.5px] font-semibold text-[#141414] px-1.5 min-w-[40px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(MAX_ZOOM, Number((s + 0.15).toFixed(2))))}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#4a524f] hover:bg-white cursor-pointer"
              title="Aumenta zoom (Ctrl / Win + rotella)"
              aria-label="Aumenta zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAnnotationsMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full border text-[12px] font-semibold cursor-pointer ${
                annotationsMenuOpen || totalAnnotations > 0
                  ? 'bg-[#edf5f1] border-[#cde2d8] text-[#0f6b52]'
                  : 'bg-white border-[#dbe2df] text-[#55605c]'
              }`}
              title="Elenco evidenziazioni e note"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{totalAnnotations}</span>
            </button>

            {annotationsMenuOpen && (
              <div className="absolute right-0 top-9 z-40 w-[280px] max-h-[340px] overflow-y-auto prompt-textarea-scroll bg-white rounded-[16px] border border-[#dce3e0] shadow-[0_14px_38px_rgba(0,0,0,0.16)] p-3 space-y-2.5 animate-modal-in">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-[#6b7270]">
                    Annotazioni ({totalAnnotations})
                  </span>
                  <button
                    type="button"
                    onClick={() => setAnnotationsMenuOpen(false)}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[#6b7270] hover:bg-[#f2f5f4] cursor-pointer"
                    aria-label="Chiudi annotazioni"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {totalAnnotations === 0 ? (
                  <p className="text-[12.5px] text-[#6b7270] py-3 text-center">
                    Nessuna evidenziazione o nota sticky ancora salvata su questo PDF.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {bundle.stickyNotes.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-[12px] p-2 border border-[#e6ebe9] hover:bg-[#f7faf8] flex items-start justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => jumpToPageAndNote(n.page, n.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0f6b52]">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: COLOR_STYLES[n.color].swatch }}
                            />
                            <span>Nota · Pag. {n.page}</span>
                          </div>
                          <p className="text-[12.5px] text-[#1f1f1f] truncate mt-0.5">
                            {n.text || 'Nota vuota'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePdfStickyNote(doc.id, n.id)}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[#7c8582] hover:bg-red-50 hover:text-red-600 cursor-pointer shrink-0"
                          aria-label="Elimina nota"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}

                    {bundle.highlights.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-[12px] p-2 border border-[#e6ebe9] hover:bg-[#f7faf8] flex items-start justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            jumpToPageAndNote(h.page);
                            setSelectedHighlightId(h.id);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#55605c]">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: COLOR_STYLES[h.color].swatch }}
                            />
                            <span>Evidenziazione · Pag. {h.page}</span>
                          </div>
                          <p className="text-[12px] text-[#3a4240] truncate italic mt-0.5">
                            {h.selectedText ? `«${h.selectedText}»` : 'Passaggio evidenziato a mano'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePdfHighlight(doc.id, h.id)}
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[#7c8582] hover:bg-red-50 hover:text-red-600 cursor-pointer shrink-0"
                          aria-label="Elimina evidenziazione"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Contextual Mode Hint Strip */}
      {toolMode !== 'read' && (
        <div className="sticky top-0 z-20 px-3.5 py-1.5 bg-[#0f6b52] text-white text-[12px] font-medium flex items-center justify-between gap-2 shrink-0">
          <span>
            {toolMode === 'highlight'
              ? 'Trascina con il mouse sopra un passaggio del PDF per evidenziarlo a mano.'
              : 'Clicca un punto qualsiasi della pagina PDF per apporre una nota sticky.'}
          </span>
          <button
            type="button"
            onClick={() => setToolMode('read')}
            className="text-[11.5px] font-semibold underline cursor-pointer shrink-0"
          >
            Fine
          </button>
        </div>
      )}

      {/* Multi-Page Scrollable PDF Canvas */}
      <div
        ref={scrollAreaRef}
        onMouseUp={handleMouseUpOnViewer}
        onClick={() => {
          setSelectedHighlightId(null);
          if (annotationsMenuOpen) setAnnotationsMenuOpen(false);
        }}
        className="flex-1 min-h-0 overflow-auto prompt-textarea-scroll p-4 space-y-5"
      >
        {isLoading ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center gap-2.5 text-[#55605c]">
            <Loader2 className="w-6 h-6 animate-spin text-[#0f6b52]" />
            <p className="text-[13.5px] font-medium">Caricamento PDF in corso…</p>
          </div>
        ) : loadError ? (
          <div className="max-w-[700px] mx-auto space-y-4 py-4">
            <div className="bg-white rounded-[20px] border border-amber-200 p-6 flex flex-col items-center text-center gap-3 shadow-2xs">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <FileWarning className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-[460px]">
                <p className="text-[15px] font-semibold text-[#141414]">{loadError}</p>
                <p className="text-[13px] text-[#6b7270] leading-relaxed">
                  Ricollega una sola volta il file PDF originale per salvarlo in modo permanente nel browser (IndexedDB) e attivare il lettore interattivo, l’evidenziatore e le note sticky.
                </p>
              </div>
              {needsReattach && (
                <>
                  <input
                    ref={reattachInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => void handleReattachSelected(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => reattachInputRef.current?.click()}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold cursor-pointer shadow-xs"
                  >
                    <Upload className="w-4 h-4" />
                    Ricollega file PDF
                  </button>
                </>
              )}
            </div>

            {(doc.extractedText || doc.summary || doc.excerptBody) && (
              <div className="bg-white rounded-[20px] border border-[#dfe5e2] p-5 sm:p-6 space-y-2 shadow-2xs">
                <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#0f6b52]">
                  Testo estratto disponibile
                </p>
                <div className="text-[14px] leading-[1.75] text-[#222] whitespace-pre-wrap">
                  {doc.extractedText || doc.summary || doc.excerptBody}
                </div>
              </div>
            )}
          </div>
        ) : pdfProxy ? (
          Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => (
            <PdfPageCanvas
              key={`${doc.id}-page-${pageNum}`}
              pdfDoc={pdfProxy}
              pageNumber={pageNum}
              scale={scale}
              toolMode={toolMode}
              activeColor={activeColor}
              highlights={bundle.highlights.filter((h) => h.page === pageNum)}
              stickyNotes={bundle.stickyNotes.filter((n) => n.page === pageNum)}
              openNoteId={openNoteId}
              editingNoteId={editingNoteId}
              selectedHighlightId={selectedHighlightId}
              onSelectNote={setOpenNoteId}
              onStartEditNote={setEditingNoteId}
              onSelectHighlight={setSelectedHighlightId}
              onCreateDragHighlight={handleCreateDragHighlight}
              onCreateStickyNote={handleCreateStickyNote}
              onUpdateStickyNote={(noteId, updates) =>
                updatePdfStickyNote(doc.id, noteId, updates)
              }
              onDeleteStickyNote={(noteId) => deletePdfStickyNote(doc.id, noteId)}
              onDeleteHighlight={(highlightId) => deletePdfHighlight(doc.id, highlightId)}
              registerPageRef={registerPageRef}
            />
          ))
        ) : null}
      </div>

      {/* Floating Color Bar after Selecting Text in Leggi Mode */}
      {pendingSelection && (
        <div
          style={{ left: pendingSelection.x, top: pendingSelection.y }}
          className="fixed z-50 -translate-x-1/2 -translate-y-full bg-[#141414] text-white rounded-full px-2.5 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.28)] flex items-center gap-1.5 animate-modal-in"
          onMouseDown={(e) => e.preventDefault()}
        >
          <span className="text-[11px] font-semibold px-1 text-white/85">Evidenzia</span>
          {COLOR_ORDER.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => handleSaveTextSelection(c)}
              style={{ backgroundColor: COLOR_STYLES[c].swatch }}
              title={`Evidenzia in ${COLOR_STYLES[c].label.toLowerCase()}`}
              className="w-5 h-5 rounded-full cursor-pointer hover:scale-115 transition-transform border border-white/40"
            />
          ))}
          <button
            type="button"
            onClick={() => setPendingSelection(null)}
            className="w-5 h-5 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
            aria-label="Chiudi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
