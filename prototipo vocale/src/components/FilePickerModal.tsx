import React, { useRef } from 'react';
import { X, FileText, Image as ImageIcon, Upload } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { SAMPLE_LOCAL_FILES } from '../data/mockData';

export const FilePickerModal: React.FC = () => {
  const { isFilePickerOpen, closeFilePickerModal, selectFileForUpload } = useAppState();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isFilePickerOpen) return null;

  const handleRealFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1).replace('.', ',');
    selectFileForUpload({
      name: file.name,
      format: isPdf ? 'PDF' : 'JPEG',
      size: `${sizeMb} MB`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={closeFilePickerModal}
    >
      <div
        className="w-full max-w-[680px] bg-white rounded-[28px] border border-[#e6e6e6] shadow-[0_24px_72px_rgba(0,0,0,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-7 py-5 border-b border-[#efefef]">
          <div>
            <h3 className="text-[22px] font-semibold text-[#141414]">
              Esplora file · scegli JPEG o PDF
            </h3>
            <p className="text-[14px] text-[#616161]">
              Seleziona uno dei file dimostrativi o carica un file reale dal tuo computer.
            </p>
          </div>
          <button
            type="button"
            onClick={closeFilePickerModal}
            className="w-9 h-9 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {SAMPLE_LOCAL_FILES.map((file) => (
            <button
              key={file.name}
              type="button"
              onClick={() => selectFileForUpload(file)}
              className="w-full flex items-center justify-between p-4 rounded-[18px] bg-[#f7f7f7] hover:bg-[#def0e5]/60 border border-transparent hover:border-[#0f6b52]/30 transition-all cursor-pointer text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-[12px] bg-white flex items-center justify-center shrink-0">
                  {file.format === 'PDF' ? (
                    <FileText className="w-5 h-5 text-[#0f6b52]" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-[#28b28d]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold text-[#141414] truncate">{file.name}</p>
                  <p className="text-[13px] text-[#616161]">
                    {file.format} · {file.size}
                  </p>
                </div>
              </div>
              <span className="text-[14px] font-semibold text-[#0f6b52] shrink-0">
                Seleziona →
              </span>
            </button>
          ))}
        </div>

        <div className="px-6 py-4 bg-[#f7f7f7] border-t border-[#efefef] flex items-center justify-between">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg"
            onChange={handleRealFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-white border border-[#d4d4d4] hover:bg-[#fafafa] text-[14px] font-semibold text-[#141414] cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Scegli dal PC...
          </button>

          <button
            type="button"
            onClick={closeFilePickerModal}
            className="h-10 px-5 rounded-full text-[14px] font-semibold text-[#616161] hover:text-[#141414] cursor-pointer"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
};
