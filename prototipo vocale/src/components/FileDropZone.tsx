import React, { useRef, useState } from 'react';
import { UploadCloud, Loader2, FileText } from 'lucide-react';

interface FileDropZoneProps {
  onFileSelected: (file: File) => void | Promise<void>;
  isLoading?: boolean;
  compact?: boolean;
  secondaryAction?: React.ReactNode;
}

export const FileDropZone: React.FC<FileDropZoneProps> = ({
  onFileSelected,
  isLoading = false,
  compact = false,
  secondaryAction,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void onFileSelected(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void onFileSelected(file);
    }
    e.target.value = '';
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-[32px] border-2 border-dashed text-center transition-all ${
        compact ? 'py-8 px-6 space-y-3' : 'py-12 px-8 space-y-4'
      } ${
        isDragging
          ? 'bg-[#def0e5]/75 border-[#0f6b52] scale-[1.01]'
          : 'bg-[#f7f7f7] border-[#d8d8d8] hover:border-[#28b28d]/70'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
        onChange={handleInputChange}
        className="hidden"
      />

      <div className="w-14 h-14 rounded-full bg-white shadow-xs flex items-center justify-center mx-auto text-[#0f6b52]">
        {isLoading ? (
          <Loader2 className="w-7 h-7 animate-spin" />
        ) : (
          <UploadCloud className="w-7 h-7" />
        )}
      </div>

      <div className="space-y-1.5">
        <h2 className={`${compact ? 'text-[20px]' : 'text-[26px]'} font-semibold text-[#0f0f0f]`}>
          {isLoading
            ? 'Analisi documento in corso...'
            : isDragging
              ? 'Rilascia qui il tuo file'
              : 'Trascina qui un documento o selezionalo dal PC'}
        </h2>
        <p className={`${compact ? 'text-[14px]' : 'text-[18px]'} text-[#616161]`}>
          Formati supportati: .pdf, immagini (.png, .jpg, .jpeg, .webp) e .txt
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          disabled={isLoading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 h-[52px] px-10 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] disabled:opacity-50 text-white text-[17px] font-semibold cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          Sfoglia dal PC
        </button>

        {secondaryAction}
      </div>
    </div>
  );
};
