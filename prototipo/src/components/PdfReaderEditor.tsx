import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Bookmark,
  Check,
  FileWarning,
  Highlighter,
  Loader2,
  LocateFixed,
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

/**
 * Merges adjacent or overlapping rects on the same visual line into smooth continuous
 * highlighter bands while keeping wide gaps (table columns, 2-column headers) separate.
 */
function mergeHighlightRects(rects: PdfHighlightRect[]): PdfHighlightRect[] {
  if (rects.length <= 1) return rects;

  const sorted = [...rects]
    .filter((r) => r.w > 0.15 && r.h > 0.15)
    .sort((a, b) => {
      const aMidY = a.y + a.h / 2;
      const bMidY = b.y + b.h / 2;
      const avgH = Math.max(0.6, (a.h + b.h) / 2);
      if (Math.abs(aMidY - bMidY) > avgH * 0.55) {
        return aMidY - bMidY;
      }
      return a.x - b.x;
    });

  const merged: PdfHighlightRect[] = [];
  for (const r of sorted) {
    const prev = merged[merged.length - 1];
    if (!prev) {
      merged.push({ ...r });
      continue;
    }

    const prevMidY = prev.y + prev.h / 2;
    const currMidY = r.y + r.h / 2;
    const minH = Math.min(prev.h, r.h);
    const sameLine = Math.abs(prevMidY - currMidY) <= Math.max(0.45, minH * 0.65);
    const prevRight = prev.x + prev.w;
    const horizGap = r.x - prevRight;

    // Merge if same visual line and touching / within a normal word-space gap (<= 1.4% page width)
    if (sameLine && horizGap <= 1.4) {
      const left = Math.min(prev.x, r.x);
      const top = Math.min(prev.y, r.y);
      const right = Math.max(prevRight, r.x + r.w);
      const bottom = Math.max(prev.y + prev.h, r.y + r.h);
      prev.x = left;
      prev.y = top;
      prev.w = right - left;
      prev.h = bottom - top;
    } else {
      merged.push({ ...r });
    }
  }

  return merged;
}

function getCharOffsetRangeInTextNode(
  textNode: Text,
  minX: number,
  maxX: number
): { start: number; end: number; rect: DOMRect; text: string } | null {
  const value = textNode.nodeValue ?? '';
  if (!value.length) return null;

  const range = document.createRange();
  let start = -1;
  let end = -1;
  let minLeft = Infinity;
  let maxRight = -Infinity;
  let minTop = Infinity;
  let maxBottom = -Infinity;

  for (let i = 0; i < value.length; i++) {
    range.setStart(textNode, i);
    range.setEnd(textNode, i + 1);
    const rect = range.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;

    // Match character if its horizontal box overlaps the drag span (with tiny generous edge)
    const charMidX = rect.left + rect.width / 2;
    if (rect.right >= minX && rect.left <= maxX && charMidX >= minX - rect.width * 0.35 && charMidX <= maxX + rect.width * 0.35) {
      if (start === -1) start = i;
      end = i + 1;
      minLeft = Math.min(minLeft, rect.left);
      maxRight = Math.max(maxRight, rect.right);
      minTop = Math.min(minTop, rect.top);
      maxBottom = Math.max(maxBottom, rect.bottom);
    }
  }

  range.detach?.();
  if (start === -1 || end <= start || !Number.isFinite(minLeft)) return null;

  const sliceText = value.slice(start, end);
  if (!sliceText.trim()) return null;

  return {
    start,
    end,
    rect: new DOMRect(minLeft, minTop, maxRight - minLeft, maxBottom - minTop),
    text: sliceText,
  };
}

/**
 * Pure geometric highlighter engine over PDF.js TextLayer spans.
 * Unlike native DOM selection, dragging past the end of a line or slightly off-line
 * NEVER jumps into unrelated columns, headers, or subsequent paragraphs.
 */
function computeSnappedTextHighlight(
  textLayerEl: HTMLElement | null,
  pageRect: DOMRect,
  startClient: { x: number; y: number },
  endClient: { x: number; y: number }
): { rects: PdfHighlightRect[]; text: string } | null {
  if (!textLayerEl || pageRect.width <= 0 || pageRect.height <= 0) return null;

  const spanInfos: Array<{
    node: Text;
    rect: DOMRect;
    midY: number;
    text: string;
  }> = [];

  const spans = textLayerEl.querySelectorAll('span');
  for (const span of spans) {
    if (span.getAttribute('role') === 'img') continue;
    const first = span.firstChild;
    if (!first || first.nodeType !== Node.TEXT_NODE) continue;
    const txt = first.nodeValue ?? '';
    if (!txt.trim()) continue;
    const r = span.getBoundingClientRect();
    if (r.width <= 1 || r.height < 4 || r.height > pageRect.height * 0.12) continue;
    spanInfos.push({ node: first as Text, rect: r, midY: r.top + r.height / 2, text: txt });
  }

  if (spanInfos.length === 0) return null;

  // Group spans into visual horizontal lines by Y center
  const lines: Array<{ midY: number; height: number; top: number; bottom: number; spans: typeof spanInfos }> = [];
  for (const info of spanInfos) {
    let matched: (typeof lines)[number] | null = null;
    let bestDist = Infinity;
    for (const line of lines) {
      const tol = Math.max(4, Math.min(line.height, info.rect.height) * 0.55);
      const dist = Math.abs(line.midY - info.midY);
      if (dist <= tol && dist < bestDist) {
        bestDist = dist;
        matched = line;
      }
    }
    if (matched) {
      matched.spans.push(info);
      matched.top = Math.min(matched.top, info.rect.top);
      matched.bottom = Math.max(matched.bottom, info.rect.bottom);
      matched.height = matched.bottom - matched.top;
      matched.midY = (matched.top + matched.bottom) / 2;
    } else {
      lines.push({
        midY: info.midY,
        height: info.rect.height,
        top: info.rect.top,
        bottom: info.rect.bottom,
        spans: [info],
      });
    }
  }

  lines.sort((a, b) => a.midY - b.midY);
  for (const line of lines) {
    line.spans.sort((a, b) => a.rect.left - b.rect.left);
  }

  // Find anchor line closest to drag start Y
  let startLineIdx = -1;
  let bestStartLineDist = Infinity;
  lines.forEach((line, idx) => {
    const dist =
      startClient.y >= line.top - 4 && startClient.y <= line.bottom + 4
        ? 0
        : Math.abs(line.midY - startClient.y);
    if (dist < bestStartLineDist) {
      bestStartLineDist = dist;
      startLineIdx = idx;
    }
  });

  if (startLineIdx === -1) return null;
  const startLine = lines[startLineIdx];
  const maxVerticalSnap = Math.max(22, startLine.height * 2.2);
  if (bestStartLineDist > maxVerticalSnap) {
    // User started dragging in empty margin or image area far from any text line
    return null;
  }

  const verticalDelta = Math.abs(endClient.y - startClient.y);
  const isSingleLine = verticalDelta <= Math.max(12, startLine.height * 1.15);

  const rawRects: PdfHighlightRect[] = [];
  const textParts: string[] = [];

  const pushDomRect = (r: DOMRect) => {
    const padY = Math.max(1, r.height * 0.1);
    const padX = 1.5;
    rawRects.push({
      x: clampPercent(((r.left - padX - pageRect.left) / pageRect.width) * 100, 0, 100),
      y: clampPercent(((r.top - padY - pageRect.top) / pageRect.height) * 100, 0, 100),
      w: clampPercent(((r.width + padX * 2) / pageRect.width) * 100, 0.25, 100),
      h: clampPercent(((r.height + padY * 2) / pageRect.height) * 100, 0.4, 100),
    });
  };

  if (isSingleLine) {
    const minX = Math.min(startClient.x, endClient.x);
    const maxX = Math.max(startClient.x, endClient.x);
    if (maxX - minX < 3) return null;

    // Detect column clusters on this line (gap > 28px = distinct column) so dragging past one column
    // stops cleanly at that column's last letter and does NOT spill into a neighbor column!
    const clusters: Array<(typeof spanInfos)> = [];
    for (const sp of startLine.spans) {
      const prevCluster = clusters[clusters.length - 1];
      if (!prevCluster) {
        clusters.push([sp]);
        continue;
      }
      const prevRight = prevCluster[prevCluster.length - 1].rect.right;
      if (sp.rect.left - prevRight > Math.max(26, startLine.height * 2.4)) {
        clusters.push([sp]);
      } else {
        prevCluster.push(sp);
      }
    }

    // Lock to the column cluster where the drag STARTED (or nearest to startClient.x)
    let activeCluster = clusters[0];
    let bestClusterDist = Infinity;
    for (const cluster of clusters) {
      const cLeft = cluster[0].rect.left;
      const cRight = cluster[cluster.length - 1].rect.right;
      const dist =
        startClient.x >= cLeft - 10 && startClient.x <= cRight + 10
          ? 0
          : Math.min(Math.abs(startClient.x - cLeft), Math.abs(startClient.x - cRight));
      if (dist < bestClusterDist) {
        bestClusterDist = dist;
        activeCluster = cluster;
      }
    }

    for (const sp of activeCluster) {
      if (sp.rect.right < minX || sp.rect.left > maxX) continue;
      if (sp.rect.left >= minX - 2 && sp.rect.right <= maxX + 2) {
        pushDomRect(sp.rect);
        textParts.push(sp.text.trim());
      } else {
        const sliced = getCharOffsetRangeInTextNode(sp.node, minX, maxX);
        if (sliced) {
          pushDomRect(sliced.rect);
          textParts.push(sliced.text.trim());
        }
      }
    }
  } else {
    // Multi-line geometric band selection between start and end
    const goingDown = endClient.y >= startClient.y;
    const topPt = goingDown ? startClient : endClient;
    const botPt = goingDown ? endClient : startClient;

    // Identify target line range
    let topIdx = startLineIdx;
    let botIdx = startLineIdx;
    lines.forEach((line, idx) => {
      if (line.bottom >= topPt.y - 2 && line.top <= botPt.y + 2) {
        if (topIdx === startLineIdx && line.midY < lines[topIdx].midY) topIdx = idx;
        if (idx < topIdx) topIdx = idx;
        if (idx > botIdx) botIdx = idx;
      }
    });

    const minXBound = Math.min(topPt.x, botPt.x);
    const maxXBound = Math.max(topPt.x, botPt.x);
    const lineH = startLine.height;

    // Bound multi-line sweep horizontally if user clearly stayed within a single narrow column
    const restrictColumn =
      maxXBound - minXBound < pageRect.width * 0.48 &&
      lines.slice(topIdx, botIdx + 1).some((l) =>
        l.spans.some((sp, idx, arr) => idx > 0 && sp.rect.left - arr[idx - 1].rect.right > lineH * 2.5)
      );

    for (let idx = topIdx; idx <= botIdx; idx++) {
      const line = lines[idx];
      const lineLeft = idx === topIdx ? topPt.x : restrictColumn ? minXBound - 24 : -Infinity;
      const lineRight = idx === botIdx ? botPt.x : restrictColumn ? maxXBound + 24 : Infinity;
      const lineChunks: string[] = [];

      for (const sp of line.spans) {
        if (sp.rect.right < lineLeft || sp.rect.left > lineRight) continue;
        if (sp.rect.left >= lineLeft - 2 && sp.rect.right <= lineRight + 2) {
          pushDomRect(sp.rect);
          lineChunks.push(sp.text.trim());
        } else {
          const sliced = getCharOffsetRangeInTextNode(sp.node, lineLeft, lineRight);
          if (sliced) {
            pushDomRect(sliced.rect);
            lineChunks.push(sliced.text.trim());
          }
        }
      }

      if (lineChunks.length > 0) {
        textParts.push(lineChunks.join(' '));
      }
    }
  }

  if (rawRects.length === 0) return null;

  return {
    rects: mergeHighlightRects(rawRects),
    text: textParts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 320),
  };
}

export interface PdfSpotlightTarget {
  page?: number;
  quotes: string[];
  nonce: number;
}

function normalizeForSpotlight(str: string): string {
  return str
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ');
}

/**
 * Finds exact character-level bounding boxes in a rendered PDF.js TextLayer
 * matching any temporary spotlight quote/value (never persisted to annotations).
 */
function findSpotlightRectsInTextLayer(
  textLayerEl: HTMLElement | null,
  pageRect: DOMRect,
  quotes: string[]
): PdfHighlightRect[] {
  if (!textLayerEl || quotes.length === 0 || pageRect.width <= 0 || pageRect.height <= 0) {
    return [];
  }

  const normalizedQuotes = quotes
    .map((q) => normalizeForSpotlight(q).trim())
    .filter((q) => q.length >= 2);
  if (normalizedQuotes.length === 0) return [];

  const spans = Array.from(textLayerEl.querySelectorAll('span')).filter((s) => {
    if (s.getAttribute('role') === 'img') return false;
    const node = s.firstChild;
    return Boolean(node && node.nodeType === Node.TEXT_NODE && (node.nodeValue ?? '').trim());
  });

  if (spans.length === 0) return [];

  // Build concatenated text map across spans so phrases spanning adjacent PDF.js spans still match
  let fullNorm = '';
  const segments: Array<{ node: Text; raw: string; normStart: number; normEnd: number }> = [];
  for (let i = 0; i < spans.length; i++) {
    const node = spans[i].firstChild as Text;
    const raw = node.nodeValue ?? '';
    const norm = normalizeForSpotlight(raw);
    const start = fullNorm.length;
    fullNorm += norm;
    segments.push({ node, raw, normStart: start, normEnd: start + norm.length });
    if (i < spans.length - 1) fullNorm += ' ';
  }

  const rawRects: PdfHighlightRect[] = [];
  const pushRangeRects = (matchStart: number, matchEnd: number) => {
    for (const seg of segments) {
      if (seg.normEnd <= matchStart || seg.normStart >= matchEnd) continue;
      const localStart = Math.max(0, Math.min(seg.raw.length, matchStart - seg.normStart));
      const localEnd = Math.max(localStart, Math.min(seg.raw.length, matchEnd - seg.normStart));
      if (localEnd <= localStart) continue;
      try {
        const range = document.createRange();
        range.setStart(seg.node, localStart);
        range.setEnd(seg.node, localEnd);
        for (const cr of Array.from(range.getClientRects())) {
          if (cr.width <= 1.5 || cr.height <= 2 || cr.height > pageRect.height * 0.14) continue;
          const padY = Math.max(1.5, cr.height * 0.18);
          const padX = 2.5;
          rawRects.push({
            x: clampPercent(((cr.left - padX - pageRect.left) / pageRect.width) * 100, 0, 100),
            y: clampPercent(((cr.top - padY - pageRect.top) / pageRect.height) * 100, 0, 100),
            w: clampPercent(((cr.width + padX * 2) / pageRect.width) * 100, 0.35, 100),
            h: clampPercent(((cr.height + padY * 2) / pageRect.height) * 100, 0.5, 100),
          });
        }
        range.detach?.();
      } catch {
        // Ignore invalid range edges
      }
    }
  };

  for (const q of normalizedQuotes) {
    const isCodeLike = /[\d\-\/]/.test(q) && !/\s/.test(q);
    const boundaryChar = isCodeLike ? /[a-zà-ÿ0-9\-\/]/i : /[a-zà-ÿ0-9]/i;
    const needsLeft = boundaryChar.test(q[0] ?? '');
    const needsRight = boundaryChar.test(q[q.length - 1] ?? '');
    let from = 0;
    let hits = 0;
    while (from <= fullNorm.length - q.length && hits < 8) {
      const idx = fullNorm.indexOf(q, from);
      if (idx === -1) break;
      const leftOk = !needsLeft || idx === 0 || !boundaryChar.test(fullNorm[idx - 1]);
      const rightIdx = idx + q.length;
      const rightOk =
        !needsRight || rightIdx >= fullNorm.length || !boundaryChar.test(fullNorm[rightIdx]);
      if (leftOk && rightOk) {
        pushRangeRects(idx, rightIdx);
        hits++;
      }
      from = idx + 1;
    }
  }

  const merged = mergeHighlightRects(rawRects);
  if (merged.length === 0) return merged;

  // Coherence rule 1: if a spotlight hits part of a section heading line (e.g. "Canone di locazione"
  // inside "Art. 3 — Canone di locazione e spese condominiali"), expand that band to cover the WHOLE title!
  // Coherence rule 2: if a spotlight hits a value cell in a table row (e.g. "IT001E12345678"),
  // also highlight its row label column ("Codice POD fornitura elettrica") for immediate context!
  const lineGroups: Array<{
    top: number;
    bottom: number;
    left: number;
    right: number;
    height: number;
    text: string;
    items: Array<{ left: number; right: number; top: number; bottom: number; text: string }>;
  }> = [];
  for (const s of spans) {
    const r = s.getBoundingClientRect();
    if (r.width <= 1 || r.height < 4 || r.height > pageRect.height * 0.12) continue;
    const midY = r.top + r.height / 2;
    let group = lineGroups.find(
      (g) => Math.abs((g.top + g.bottom) / 2 - midY) <= Math.max(4, Math.min(g.height, r.height) * 0.55)
    );
    const txt = (s.firstChild?.nodeValue ?? '').trim();
    const item = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: txt };
    if (group) {
      group.left = Math.min(group.left, r.left);
      group.right = Math.max(group.right, r.right);
      group.top = Math.min(group.top, r.top);
      group.bottom = Math.max(group.bottom, r.bottom);
      group.height = group.bottom - group.top;
      group.text = `${group.text} ${txt}`.trim();
      group.items.push(item);
    } else {
      lineGroups.push({
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        height: r.height,
        text: txt,
        items: [item],
      });
    }
  }

  for (const g of lineGroups) {
    g.items.sort((a, b) => a.left - b.left);
  }

  // Median line height on the page helps recognize larger section headings
  const sortedHeights = lineGroups.map((g) => g.height).sort((a, b) => a - b);
  const medianH = sortedHeights[Math.floor(sortedHeights.length / 2)] ?? 10;

  const isSectionHeadingLine = (g: (typeof lineGroups)[number]) => {
    const trimmed = g.text.replace(/\s+/g, ' ').trim();
    if (!trimmed || trimmed.length > 90) return false;
    // Never treat table rows (with wide multi-column text/amounts) as section headings
    if (/€|\d{1,2}\/\d{1,2}\/\d{4}/.test(trimmed)) return false;
    // Never treat two-column rows (e.g. side-by-side signature boxes) as a single heading
    const colGap = Math.max(28, g.height * 2.2);
    for (let i = 1; i < g.items.length; i++) {
      if (g.items[i].left - g.items[i - 1].right > colGap) return false;
    }
    if (/^art\.\s*\d+\s*[—–\-:]/i.test(trimmed)) return true;
    if (g.height >= medianH * 1.18 && trimmed.length <= 75) return true;
    return false;
  };

  const toRectPct = (left: number, top: number, right: number, bottom: number): PdfHighlightRect => {
    const h = bottom - top;
    const padY = Math.max(1.5, h * 0.18);
    const padX = 2.5;
    return {
      x: clampPercent(((left - padX - pageRect.left) / pageRect.width) * 100, 0, 100),
      y: clampPercent(((top - padY - pageRect.top) / pageRect.height) * 100, 0, 100),
      w: clampPercent(((right - left + padX * 2) / pageRect.width) * 100, 0.35, 100),
      h: clampPercent(((h + padY * 2) / pageRect.height) * 100, 0.5, 100),
    };
  };

  const expanded: PdfHighlightRect[] = [];
  const addedLabelLines = new Set<(typeof lineGroups)[number]>();

  for (const mr of merged) {
    const mrLeftPx = pageRect.left + (mr.x / 100) * pageRect.width;
    const mrTopPx = pageRect.top + (mr.y / 100) * pageRect.height;
    const mrBotPx = mrTopPx + (mr.h / 100) * pageRect.height;
    const mrMidY = (mrTopPx + mrBotPx) / 2;

    const line = lineGroups.find((g) => mrMidY >= g.top - 2 && mrMidY <= g.bottom + 2);
    if (line && isSectionHeadingLine(line)) {
      expanded.push(toRectPct(line.left, line.top, line.right, line.bottom));
      continue;
    }

    expanded.push(mr);

    // Check if this line is a multi-column table row where the spotlight hit a value column
    if (line && line.items.length >= 2 && !addedLabelLines.has(line)) {
      const colGapThreshold = Math.max(24, line.height * 2.2);
      const clusters: Array<{ left: number; right: number; top: number; bottom: number; text: string }> = [];
      for (const it of line.items) {
        const prev = clusters[clusters.length - 1];
        if (!prev || it.left - prev.right > colGapThreshold) {
          clusters.push({ left: it.left, right: it.right, top: it.top, bottom: it.bottom, text: it.text });
        } else {
          prev.right = Math.max(prev.right, it.right);
          prev.top = Math.min(prev.top, it.top);
          prev.bottom = Math.max(prev.bottom, it.bottom);
          prev.text = `${prev.text} ${it.text}`.trim();
        }
      }

      if (clusters.length >= 2) {
        const labelCluster = clusters[0];
        const hitOutsideLabel = mrLeftPx > labelCluster.right + colGapThreshold * 0.4;
        const labelText = labelCluster.text.replace(/\s+/g, ' ').trim();
        // A genuine table row label is plain descriptive text — never a key:value field
        // ("IBAN: IT60...", "CF: ...", "Residente in: ..."), contact info, amount, date, or address
        // from an adjacent side-by-side card column.
        const looksLikeRowLabel =
          labelText.length >= 3 &&
          labelText.length <= 64 &&
          /[a-zà-ÿ]{3}/i.test(labelText) &&
          !/[:@€·]|(?:\+\d)|(?:\d{1,2}\/\d{1,2}\/\d{2,4})|(?:\d{4,})/.test(labelText) &&
          !/^(dott\.?|sig\.?(?:ra)?|via|corso|viale|piazza|nata\s+a|nato\s+a|residente)\b/i.test(
            labelText
          );
        // Also skip if the hit cluster already carries its own inline "Key: value" label
        // (e.g. "Email: ... · Tel: +39 348 512 9044" or "Data stipula: 02/12/2026").
        const targetCluster = clusters
          .slice(1)
          .find((c) => mrLeftPx >= c.left - 4 && mrLeftPx <= c.right + 4);
        const targetHasOwnInlineLabel = Boolean(
          targetCluster && /[a-zà-ÿ]{2,}\s*:/i.test(targetCluster.text)
        );
        // Skip row-label expansion when the left column already contains its own spotlight match
        // (e.g. side-by-side signature boxes "Lorenzo Ferretti" / "Chiara Conti").
        const labelAlreadyMatched = merged.some((other) => {
          const oLeft = pageRect.left + (other.x / 100) * pageRect.width;
          const oRight = oLeft + (other.w / 100) * pageRect.width;
          const oMidY = pageRect.top + ((other.y + other.h / 2) / 100) * pageRect.height;
          return (
            oMidY >= labelCluster.top - 2 &&
            oMidY <= labelCluster.bottom + 2 &&
            oLeft < labelCluster.right &&
            oRight > labelCluster.left
          );
        });
        if (hitOutsideLabel && looksLikeRowLabel && !targetHasOwnInlineLabel && !labelAlreadyMatched) {
          addedLabelLines.add(line);
          expanded.push(
            toRectPct(labelCluster.left, labelCluster.top, labelCluster.right, labelCluster.bottom)
          );
        }
      }
    }
  }

  return mergeHighlightRects(expanded);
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
  spotlight?: PdfSpotlightTarget | null;
  onSpotlightRects?: (page: number, rects: PdfHighlightRect[]) => void;
  onSelectNote: (noteId: string | null) => void;
  onStartEditNote: (noteId: string | null) => void;
  onSelectHighlight: (highlightId: string | null) => void;
  onCreateTextHighlight: (
    page: number,
    rects: PdfHighlightRect[],
    selectedText?: string
  ) => void;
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
  spotlight,
  onSpotlightRects,
  onSelectNote,
  onStartEditNote,
  onSelectHighlight,
  onCreateTextHighlight,
  onCreateStickyNote,
  onUpdateStickyNote,
  onDeleteStickyNote,
  onDeleteHighlight,
  registerPageRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const [baseDimensions, setBaseDimensions] = useState<{ width: number; height: number }>({
    width: 595.28,
    height: 841.89,
  });
  const displayWidth = baseDimensions.width * scale;
  const displayHeight = baseDimensions.height * scale;
  const [dragPreviewRects, setDragPreviewRects] = useState<PdfHighlightRect[]>([]);
  const [spotlightRects, setSpotlightRects] = useState<PdfHighlightRect[]>([]);
  const [textLayerVersion, setTextLayerVersion] = useState<number>(0);
  const dragStartClientRef = useRef<{ x: number; y: number } | null>(null);
  const dragPreviewDataRef = useRef<{ rects: PdfHighlightRect[]; text?: string } | null>(null);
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

        const baseViewport = page.getViewport({ scale: 1 });
        setBaseDimensions((prev) =>
          Math.abs(prev.width - baseViewport.width) < 0.5 &&
          Math.abs(prev.height - baseViewport.height) < 0.5
            ? prev
            : { width: baseViewport.width, height: baseViewport.height }
        );

        const viewport = page.getViewport({ scale });
        const deviceDpr = window.devicePixelRatio || 1;
        // Supersample canvas backing store for razor-sharp text even on 1x/1.25x displays,
        // capped at 4096px max edge so high zoom stays fast and memory-safe.
        const desiredScale = Math.min(Math.max(deviceDpr * 2, 2.5), 4);
        const maxEdge = Math.max(viewport.width, viewport.height);
        const maxSafeScale = maxEdge > 0 ? 4096 / maxEdge : desiredScale;
        const outputScale = Math.max(1, Math.min(desiredScale, maxSafeScale));

        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = Math.floor(viewport.width * outputScale);
          canvas.height = Math.floor(viewport.height * outputScale);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;

          const ctx = canvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            renderTask = page.render({
              canvas,
              canvasContext: ctx,
              viewport,
              ...(outputScale !== 1
                ? { transform: [outputScale, 0, 0, outputScale, 0, 0] }
                : {}),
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

          // Official PDF.js anti-selection-jump guard for native Leggi mode selection
          if (!textLayerEl.querySelector('.endOfContent')) {
            const endDiv = document.createElement('div');
            endDiv.className = 'endOfContent';
            textLayerEl.appendChild(endDiv);
          }

          setTextLayerVersion((v) => v + 1);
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

  // Recompute temporary violet spotlight overlays whenever spotlight target or zoom/text layer changes
  useEffect(() => {
    if (
      !spotlight ||
      !spotlight.quotes.length ||
      !textLayerRef.current ||
      !pageContainerRef.current ||
      (spotlight.page && spotlight.page !== pageNumber)
    ) {
      setSpotlightRects([]);
      onSpotlightRects?.(pageNumber, []);
      return;
    }
    const found = findSpotlightRectsInTextLayer(
      textLayerRef.current,
      pageContainerRef.current.getBoundingClientRect(),
      spotlight.quotes
    );
    setSpotlightRects(found);
    onSpotlightRects?.(pageNumber, found);
  }, [spotlight, textLayerVersion, pageNumber, onSpotlightRects]);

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
    if (toolMode === 'read') {
      textLayerRef.current?.classList.add('selecting');
      return;
    }
    if (toolMode === 'highlight') {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      dragStartClientRef.current = { x: e.clientX, y: e.clientY };
      dragPreviewDataRef.current = null;
      setDragPreviewRects([]);
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (toolMode === 'sticky') {
      e.preventDefault();
      const pt = toRelativePercent(e.clientX, e.clientY);
      if (!pt) return;
      onCreateStickyNote(pageNumber, clampPercent(pt.x, 4, 96), clampPercent(pt.y, 4, 96));
    }
  };

  const handlePagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (toolMode !== 'highlight' || !dragStartClientRef.current) return;
    const pageEl = pageContainerRef.current;
    if (!pageEl) return;
    const pageRect = pageEl.getBoundingClientRect();

    // Primary: precision geometric text-line snapping (immune to DOM-order jumps!)
    const snapped = computeSnappedTextHighlight(
      textLayerRef.current,
      pageRect,
      dragStartClientRef.current,
      { x: e.clientX, y: e.clientY }
    );

    if (snapped && snapped.rects.length > 0) {
      dragPreviewDataRef.current = snapped;
      setDragPreviewRects(snapped.rects);
      return;
    }

    // Fallback for scanned/image regions with no text layer underneath
    const sx = clampPercent(((dragStartClientRef.current.x - pageRect.left) / pageRect.width) * 100, 0, 100);
    const sy = clampPercent(((dragStartClientRef.current.y - pageRect.top) / pageRect.height) * 100, 0, 100);
    const ex = clampPercent(((e.clientX - pageRect.left) / pageRect.width) * 100, 0, 100);
    const ey = clampPercent(((e.clientY - pageRect.top) / pageRect.height) * 100, 0, 100);
    const fallbackRect: PdfHighlightRect = {
      x: Math.min(sx, ex),
      y: Math.min(sy, ey),
      w: Math.abs(ex - sx),
      h: Math.abs(ey - sy),
    };
    if (fallbackRect.w >= 1.2 && fallbackRect.h >= 0.8) {
      dragPreviewDataRef.current = { rects: [fallbackRect] };
      setDragPreviewRects([fallbackRect]);
    } else {
      dragPreviewDataRef.current = null;
      setDragPreviewRects([]);
    }
  };

  const handlePagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (toolMode === 'read') {
      textLayerRef.current?.classList.remove('selecting');
      return;
    }
    if (toolMode !== 'highlight' || !dragStartClientRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }

    const pageEl = pageContainerRef.current;
    let finalData = dragPreviewDataRef.current;
    if (pageEl) {
      const snapped = computeSnappedTextHighlight(
        textLayerRef.current,
        pageEl.getBoundingClientRect(),
        dragStartClientRef.current,
        { x: e.clientX, y: e.clientY }
      );
      if (snapped && snapped.rects.length > 0) {
        finalData = snapped;
      }
    }

    dragStartClientRef.current = null;
    dragPreviewDataRef.current = null;
    setDragPreviewRects([]);

    if (finalData && finalData.rects.length > 0) {
      onCreateTextHighlight(pageNumber, finalData.rects, finalData.text);
    }
  };

  return (
    <div
      ref={(el) => {
        pageContainerRef.current = el;
        registerPageRef(pageNumber, el);
      }}
      data-pdf-page={pageNumber}
      style={{ width: displayWidth, height: displayHeight }}
      onPointerDown={handlePagePointerDown}
      onPointerMove={handlePagePointerMove}
      onPointerUp={handlePagePointerUp}
      className={`relative mx-auto bg-white rounded-[8px] shadow-[0_4px_20px_rgba(0,0,0,0.09)] border border-[#dfe5e2] select-text ${
        toolMode === 'highlight'
          ? 'cursor-text select-none'
          : toolMode === 'sticky'
            ? 'cursor-cell select-none'
            : 'cursor-text'
      }`}
    >
      {/* Rendered PDF Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block w-full h-full rounded-[8px] pointer-events-none"
      />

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
                  tabIndex={toolMode === 'read' && rIdx === 0 ? 0 : -1}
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
                  className={`${
                    toolMode === 'read' ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                  } absolute rounded-[4px] transition-shadow ${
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

        {/* Temporary AI Answer Spotlight Overlay (distinct violet tint, never saved) */}
        {spotlightRects.map((sr, idx) => (
          <div
            key={`spotlight-${idx}`}
            data-spotlight-highlight
            data-spotlight-first={idx === 0 ? 'true' : undefined}
            style={{
              left: `${sr.x}%`,
              top: `${sr.y}%`,
              width: `${sr.w}%`,
              height: `${sr.h}%`,
              backgroundColor: 'rgba(124, 58, 237, 0.24)',
              mixBlendMode: 'multiply',
            }}
            className="absolute rounded-[5px] ring-2 ring-[#7c3aed]/75 pointer-events-none transition-all duration-300"
          />
        ))}

        {/* Live Snapped Highlighter Preview Bands */}
        {dragPreviewRects.map((dr, idx) => (
          <div
            key={`preview-${idx}`}
            style={{
              left: `${dr.x}%`,
              top: `${dr.y}%`,
              width: `${dr.w}%`,
              height: `${dr.h}%`,
              backgroundColor: COLOR_STYLES[activeColor].highlightBg,
              mixBlendMode: 'multiply',
            }}
            className="absolute rounded-[4px] pointer-events-none"
          />
        ))}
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
                          aria-pressed={note.color === c}
                          className={`w-6 h-6 rounded-full cursor-pointer border ${
                            note.color === c ? 'border-[#141414] scale-105' : 'border-black/15'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[12px] text-[#5c6663]">
                        {formatNoteTime(note.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectNote(null);
                          onStartEditNote(null);
                        }}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[#5c6663] hover:bg-black/10 cursor-pointer"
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
                        aria-label="Testo della nota sticky"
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
                        className="w-full rounded-[10px] bg-white/85 border border-[#8a9490] px-2.5 py-2 text-[13px] leading-relaxed text-[#141414] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6b52] focus:border-[#0f6b52] resize-y"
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
  spotlight?: PdfSpotlightTarget | null;
  onClearSpotlight?: () => void;
  className?: string;
}

export const PdfReaderEditor: React.FC<PdfReaderEditorProps> = ({
  doc,
  focusPage,
  spotlight,
  onClearSpotlight,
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
  const pendingZoomAnchorRef = useRef<{
    pageNum: number;
    relX: number;
    relY: number;
    viewportOffsetX: number;
    viewportOffsetY: number;
  } | null>(null);

  const captureZoomAnchor = useCallback((anchorClientX?: number, anchorClientY?: number) => {
    const container = scrollAreaRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const targetClientX = anchorClientX ?? containerRect.left + containerRect.width / 2;
    const targetClientY = anchorClientY ?? containerRect.top + containerRect.height / 2;

    let bestPage = 1;
    let bestDist = Infinity;
    let bestRect: DOMRect | null = null;

    for (const [pKey, pageEl] of Object.entries(pageRefs.current)) {
      if (!pageEl) continue;
      const pNum = Number(pKey);
      const r = pageEl.getBoundingClientRect();
      if (targetClientY >= r.top && targetClientY <= r.bottom) {
        bestPage = pNum;
        bestRect = r;
        bestDist = 0;
        break;
      }
      const dist =
        targetClientY < r.top ? r.top - targetClientY : targetClientY - r.bottom;
      if (dist < bestDist) {
        bestDist = dist;
        bestPage = pNum;
        bestRect = r;
      }
    }

    if (!bestRect) return;
    pendingZoomAnchorRef.current = {
      pageNum: bestPage,
      relX: (targetClientX - bestRect.left) / Math.max(1, bestRect.width),
      relY: (targetClientY - bestRect.top) / Math.max(1, bestRect.height),
      viewportOffsetX: targetClientX - containerRect.left,
      viewportOffsetY: targetClientY - containerRect.top,
    };
  }, []);

  const applyZoomDelta = useCallback(
    (delta: number, anchorClientX?: number, anchorClientY?: number) => {
      setScale((prev) => {
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + delta).toFixed(2))));
        if (next === prev) return prev;
        if (!pendingZoomAnchorRef.current) {
          captureZoomAnchor(anchorClientX, anchorClientY);
        }
        return next;
      });
    },
    [captureZoomAnchor]
  );

  // Restore exact reading point synchronously after zoom resize (before paint — zero page jump!)
  useLayoutEffect(() => {
    const anchor = pendingZoomAnchorRef.current;
    if (!anchor) return;
    pendingZoomAnchorRef.current = null;

    const container = scrollAreaRef.current;
    const pageEl = pageRefs.current[anchor.pageNum];
    if (!container || !pageEl) return;

    const containerRect = container.getBoundingClientRect();
    const newPageRect = pageEl.getBoundingClientRect();
    const pageLeftInScroll = newPageRect.left - containerRect.left + container.scrollLeft;
    const pageTopInScroll = newPageRect.top - containerRect.top + container.scrollTop;

    const nextScrollLeft =
      pageLeftInScroll + anchor.relX * newPageRect.width - anchor.viewportOffsetX;
    const nextScrollTop =
      pageTopInScroll + anchor.relY * newPageRect.height - anchor.viewportOffsetY;

    container.scrollLeft = Math.max(0, nextScrollLeft);
    container.scrollTop = Math.max(0, nextScrollTop);
  }, [scale]);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [selectedHighlightId, setSelectedHighlightId] = useState<string | null>(null);
  const [annotationsMenuOpen, setAnnotationsMenuOpen] = useState<boolean>(false);
  const [spotlightCounts, setSpotlightCounts] = useState<Record<number, number>>({});
  const lastScrolledNonceRef = useRef<number | null>(null);

  const handleSpotlightRects = useCallback(
    (pageNum: number, rects: PdfHighlightRect[]) => {
      setSpotlightCounts((prev) =>
        prev[pageNum] === rects.length ? prev : { ...prev, [pageNum]: rects.length }
      );
      if (
        spotlight &&
        rects.length > 0 &&
        lastScrolledNonceRef.current !== spotlight.nonce &&
        (!spotlight.page || spotlight.page === pageNum)
      ) {
        lastScrolledNonceRef.current = spotlight.nonce;
        window.requestAnimationFrame(() => {
          const pageEl = pageRefs.current[pageNum];
          const firstSpot = pageEl?.querySelector('[data-spotlight-first="true"]') as HTMLElement | null;
          (firstSpot ?? pageEl)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    },
    [spotlight]
  );

  useEffect(() => {
    if (!spotlight) {
      setSpotlightCounts({});
      lastScrolledNonceRef.current = null;
    }
  }, [spotlight]);

  const totalSpotlightMatches = useMemo(
    () => Object.values(spotlightCounts).reduce((sum, n) => sum + n, 0),
    [spotlightCounts]
  );

  // Floating bar shown when user selects text in Leggi mode
  const [pendingSelection, setPendingSelection] = useState<{
    page: number;
    rects: PdfHighlightRect[];
    text: string;
    x: number;
    y: number;
    placement: 'above' | 'below';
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

      applyZoomDelta(step, e.clientX, e.clientY);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [applyZoomDelta, isPdf]);

  // Dismiss open popovers with Escape + Google Drive PDF viewer shortcuts (+, -, 0, 1/2/3)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingSelection) {
          setPendingSelection(null);
        } else if (annotationsMenuOpen) {
          setAnnotationsMenuOpen(false);
        } else if (openNoteId || editingNoteId) {
          setOpenNoteId(null);
          setEditingNoteId(null);
        } else if (selectedHighlightId) {
          setSelectedHighlightId(null);
        } else if (spotlight && onClearSpotlight) {
          onClearSpotlight();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditing = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (isEditing || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        applyZoomDelta(0.15);
      } else if (e.key === '-') {
        e.preventDefault();
        applyZoomDelta(-0.15);
      } else if (e.key === '0') {
        e.preventDefault();
        applyZoomDelta(1.05 - scale);
      } else if (e.key === '1') {
        e.preventDefault();
        setToolMode('read');
      } else if (e.key === '2') {
        e.preventDefault();
        setToolMode('highlight');
        setPendingSelection(null);
      } else if (e.key === '3') {
        e.preventDefault();
        setToolMode('sticky');
        setPendingSelection(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pendingSelection,
    annotationsMenuOpen,
    openNoteId,
    editingNoteId,
    selectedHighlightId,
    spotlight,
    onClearSpotlight,
    applyZoomDelta,
    scale,
  ]);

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
      (r) => r.width > 1.5 && r.height > 1.5 && r.height < pageRect.height * 0.14
    );
    if (clientRects.length === 0) return;

    const rawRects: PdfHighlightRect[] = clientRects.map((r) => {
      const padY = Math.max(1, r.height * 0.1);
      return {
        x: clampPercent(((r.left - pageRect.left) / pageRect.width) * 100, 0, 100),
        y: clampPercent(((r.top - padY - pageRect.top) / pageRect.height) * 100, 0, 100),
        w: clampPercent((r.width / pageRect.width) * 100, 0.35, 100),
        h: clampPercent(((r.height + padY * 2) / pageRect.height) * 100, 0.4, 100),
      };
    });

    const rects = mergeHighlightRects(rawRects);
    const selLeft = Math.min(...clientRects.map((r) => r.left));
    const selRight = Math.max(...clientRects.map((r) => r.right));
    const selTop = Math.min(...clientRects.map((r) => r.top));
    const selBottom = Math.max(...clientRects.map((r) => r.bottom));
    const centerX = Math.max(120, Math.min(window.innerWidth - 120, (selLeft + selRight) / 2));
    const viewerTop = scrollAreaRef.current?.getBoundingClientRect().top ?? 0;
    const CLEARANCE_PX = 28;
    const spaceAbove = selTop - viewerTop;
    const placement: 'above' | 'below' = spaceAbove >= 64 ? 'above' : 'below';

    setPendingSelection({
      page: pageNum,
      rects,
      text: text.slice(0, 320),
      x: centerX,
      y: placement === 'above' ? selTop - CLEARANCE_PX : selBottom + CLEARANCE_PX,
      placement,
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

  const handleCreateTextHighlight = (
    page: number,
    rects: PdfHighlightRect[],
    selectedText?: string
  ) => {
    addPdfHighlight(doc.id, {
      page,
      color: activeColor,
      rects,
      ...(selectedText ? { selectedText } : {}),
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
    } else {
      setOpenNoteId(null);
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
              title="Leggi e seleziona testo (1)"
              aria-pressed={toolMode === 'read'}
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
              style={
                toolMode === 'highlight'
                  ? {
                      backgroundColor: COLOR_STYLES[activeColor].pinBg,
                      color: COLOR_STYLES[activeColor].pinText,
                    }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                toolMode === 'highlight'
                  ? 'shadow-2xs'
                  : 'text-[#55605c] hover:text-[#141414]'
              }`}
              title="Trascina sul documento per evidenziare a mano (2)"
              aria-pressed={toolMode === 'highlight'}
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
              title="Clicca un punto qualsiasi del PDF per inserire una nota sticky (3)"
              aria-pressed={toolMode === 'sticky'}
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
                aria-pressed={activeColor === c}
                className={`w-6 h-6 rounded-full cursor-pointer transition-transform border ${
                  activeColor === c
                    ? 'border-[#141414] scale-110 ring-2 ring-[#0f6b52]/25'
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
              onClick={() => applyZoomDelta(-0.15)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#4a524f] hover:bg-white cursor-pointer"
              title="Riduci zoom (-)"
              aria-label="Riduci zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span
              title="Ripristina zoom predefinito (0)"
              className="text-[11.5px] font-semibold text-[#141414] px-1.5 min-w-[40px] text-center"
            >
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => applyZoomDelta(0.15)}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#4a524f] hover:bg-white cursor-pointer"
              title="Aumenta zoom (+)"
              aria-label="Aumenta zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAnnotationsMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full border text-[12px] font-semibold cursor-pointer transition-colors ${
                annotationsMenuOpen
                  ? 'bg-[#edf5f1] border-[#cde2d8] text-[#0f6b52]'
                  : 'bg-white border-[#dbe2df] text-[#55605c] hover:bg-[#f2f5f4]'
              }`}
              title="Elenco evidenziazioni e note"
              aria-label="Elenco evidenziazioni e note"
              aria-expanded={annotationsMenuOpen}
            >
              <Bookmark className="w-3.5 h-3.5" />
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

      {/* Temporary AI Spotlight Banner */}
      {spotlight && spotlight.quotes.length > 0 && (
        <div
          data-spotlight-banner
          role="status"
          aria-live="polite"
          className="px-3.5 py-1.5 bg-[#f5f3ff] border-b border-[#ddd6fe] text-[#5b21b6] text-[12px] flex items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <LocateFixed className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
            <span className="font-semibold shrink-0">Evidenziazione temporanea</span>
            <span className="truncate text-[#6d28d9]">
              {spotlight.quotes.slice(0, 2).map((q) => `«${q}»`).join(' · ')}
            </span>
            {totalSpotlightMatches > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#ede9fe] text-[#5b21b6] text-[12px] font-bold shrink-0">
                {totalSpotlightMatches} {totalSpotlightMatches === 1 ? 'punto' : 'punti'}
              </span>
            )}
          </div>
          {onClearSpotlight && (
            <button
              type="button"
              onClick={onClearSpotlight}
              className="text-[11.5px] font-semibold underline cursor-pointer shrink-0 hover:text-[#4c1d95]"
            >
              Chiudi
            </button>
          )}
        </div>
      )}

      {/* Multi-Page Scrollable PDF Canvas */}
      <div
        ref={scrollAreaRef}
        data-pdf-scroll-area
        style={{ overflowAnchor: 'none' }}
        onMouseUp={handleMouseUpOnViewer}
        onClick={() => {
          setSelectedHighlightId(null);
          setOpenNoteId(null);
          setEditingNoteId(null);
          if (annotationsMenuOpen) setAnnotationsMenuOpen(false);
          if (spotlight && onClearSpotlight) onClearSpotlight();
        }}
        className="flex-1 min-h-0 overflow-auto prompt-textarea-scroll p-4 space-y-5"
      >
        {isLoading ? (
          <div
            role="status"
            aria-live="polite"
            className="h-full min-h-[260px] flex flex-col items-center justify-center gap-2.5 text-[#55605c]"
          >
            <Loader2 className="w-6 h-6 animate-spin text-[#0f6b52]" aria-hidden="true" />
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
              spotlight={spotlight}
              onSpotlightRects={handleSpotlightRects}
              onSelectNote={setOpenNoteId}
              onStartEditNote={setEditingNoteId}
              onSelectHighlight={setSelectedHighlightId}
              onCreateTextHighlight={handleCreateTextHighlight}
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

      {/* Floating Color Bar rendered in document.body portal so ancestor transforms never shift fixed coordinates */}
      {pendingSelection &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-selection-color-bar
            data-placement={pendingSelection.placement}
            style={{
              left: pendingSelection.x,
              top: pendingSelection.y,
              transform:
                pendingSelection.placement === 'above'
                  ? 'translate(-50%, -100%)'
                  : 'translate(-50%, 0)',
            }}
            className="fixed z-50 pointer-events-auto"
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className="bg-[#141414] text-white rounded-full px-2.5 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.28)] flex items-center gap-1.5 animate-modal-in">
              <span className="text-[11px] font-semibold px-1 text-white/85">Evidenzia</span>
              {COLOR_ORDER.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleSaveTextSelection(c)}
                  style={{ backgroundColor: COLOR_STYLES[c].swatch }}
                  title={`Evidenzia in ${COLOR_STYLES[c].label.toLowerCase()}`}
                  aria-label={`Evidenzia in ${COLOR_STYLES[c].label}`}
                  className="w-6 h-6 rounded-full cursor-pointer hover:scale-110 transition-transform border border-white/40"
                />
              ))}
              <button
                type="button"
                onClick={() => setPendingSelection(null)}
                className="w-6 h-6 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                aria-label="Chiudi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
