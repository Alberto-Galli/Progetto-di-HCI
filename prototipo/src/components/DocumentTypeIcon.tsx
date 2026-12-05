import React from 'react';
import type { DocumentItem } from '../types/app';

export type DocumentVisualKind = 'legal' | 'identity' | 'generic';

export function classifyDocumentVisualKind(
  doc: Pick<DocumentItem, 'name' | 'category' | 'property' | 'excerptTitle' | 'tags' | 'iconType'>
): DocumentVisualKind {
  if (doc.iconType === 'contract') return 'legal';
  if (doc.iconType === 'identity') return 'identity';
  if (doc.iconType === 'generic') return 'generic';

  const haystack = [
    doc.name,
    doc.category ?? '',
    doc.property ?? '',
    doc.excerptTitle ?? '',
    ...(doc.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();

  if (
    haystack.includes('identit') ||
    haystack.includes('carta d') ||
    haystack.includes('passaport') ||
    haystack.includes('patente') ||
    haystack.includes('codice fiscale') ||
    haystack.includes('tessera') ||
    haystack.includes('anagraf') ||
    haystack.includes('allegati_luca') ||
    haystack.includes('documento identificativo')
  ) {
    return 'identity';
  }

  if (
    haystack.includes('contratt') ||
    haystack.includes('locazion') ||
    haystack.includes('polizz') ||
    haystack.includes('assicurazion') ||
    haystack.includes('subentr') ||
    haystack.includes('delega') ||
    haystack.includes('verbale') ||
    haystack.includes('legale') ||
    haystack.includes('atto') ||
    haystack.includes('regolamento')
  ) {
    return 'legal';
  }

  return 'generic';
}

interface DocumentTypeIconProps {
  doc: Pick<DocumentItem, 'name' | 'category' | 'property' | 'excerptTitle' | 'tags' | 'iconType'>;
  size?: 'sm' | 'md' | 'lg';
}

export const DocumentTypeIcon: React.FC<DocumentTypeIconProps> = ({ doc, size = 'md' }) => {
  const kind = classifyDocumentVisualKind(doc);

  const boxClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-12 h-12 rounded-2xl'
        : 'w-11 h-11 rounded-[14px]';

  const svgClass = size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-7 h-7' : 'w-6 h-6';

  if (kind === 'legal') {
    return (
      <div
        className={`${boxClass} bg-[#edf7f2] border border-[#cde8dc] flex items-center justify-center shrink-0`}
        title="Contratto / Documento legale"
      >
        {/* Paper sheet with official seal/stamp */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={svgClass}
          aria-hidden="true"
        >
          <path
            d="M6 3.5h8.5L19 8v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-14.5A1.5 1.5 0 0 1 6.5 3.5Z"
            fill="#ffffff"
            stroke="#0f6b52"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M14.5 3.5V8H19"
            stroke="#0f6b52"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M8 10h6M8 13h4"
            stroke="#0f6b52"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Official seal / ribbon */}
          <circle cx="15" cy="15.5" r="2.75" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
          <path
            d="M13.8 17.8 13 21l2-1 2 1-.8-3.2"
            fill="#f59e0b"
            stroke="#b45309"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (kind === 'identity') {
    return (
      <div
        className={`${boxClass} bg-[#eef4ff] border border-[#d2e2ff] flex items-center justify-center shrink-0`}
        title="Documento d'identità"
      >
        {/* Stylized ID Card */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={svgClass}
          aria-hidden="true"
        >
          <rect
            x="2.5"
            y="5"
            width="19"
            height="14"
            rx="2.5"
            fill="#ffffff"
            stroke="#2563eb"
            strokeWidth="1.6"
          />
          <rect x="2.5" y="5" width="19" height="3.2" rx="1.5" fill="#2563eb" fillOpacity="0.16" />
          {/* Avatar portrait on card */}
          <circle cx="8" cy="11.6" r="1.7" fill="#2563eb" />
          <path
            d="M5.2 16.3c.4-1.5 1.5-2.3 2.8-2.3s2.4.8 2.8 2.3"
            stroke="#2563eb"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Personal details lines */}
          <path
            d="M13 11.2h5.5M13 13.8h5.5M13 16.3h3.5"
            stroke="#3b82f6"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${boxClass} bg-[#f2f6fc] border border-[#d9e5f5] flex items-center justify-center shrink-0`}
      title="Documento generico"
    >
      {/* Google Docs style paper sheet with horizontal lines */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={svgClass}
        aria-hidden="true"
      >
        <path
          d="M6.5 3.5h8L19 8v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-14.5A1.5 1.5 0 0 1 6.5 3.5Z"
          fill="#ffffff"
          stroke="#3b82f6"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 3.5V8H19"
          fill="#dbeafe"
          stroke="#3b82f6"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M8.2 11.5h7.6M8.2 14.5h7.6M8.2 17.5h4.8"
          stroke="#3b82f6"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
