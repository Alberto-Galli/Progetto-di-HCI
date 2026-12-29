import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { UploadCloud } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

/**
 * Window-level Drag & Drop overlay so dragging one or more files from the desktop over
 * any screen shows a clean drop target and prevents the browser from opening them fullscreen.
 */
export const GlobalDropOverlay: React.FC = () => {
  const { addUploadedDocument, activeFolderId } = useAppState();
  const location = useLocation();
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragCounterRef = useRef(0);

  useEffect(() => {
    const hasFiles = (e: DragEvent) => {
      const types = Array.from(e.dataTransfer?.types ?? []);
      if (
        types.includes('application/x-homedoc-tab') ||
        types.includes('application/x-housedoc-item')
      ) {
        return false;
      }
      return types.includes('Files');
    };

    const handleDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setIsDraggingFile(true);
    };

    const handleDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);

      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) return;

      const targetFolderId = location.pathname.startsWith('/archive') ? activeFolderId : null;
      const openPreview = files.length === 1;
      void (async () => {
        for (const file of files) {
          await addUploadedDocument(file, { folderId: targetFolderId, openPreview });
        }
      })();
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [activeFolderId, addUploadedDocument, location.pathname]);

  if (!isDraggingFile) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-[#0f6b52]/25 backdrop-blur-[4px] flex items-center justify-center p-6 pointer-events-none animate-backdrop-in">
      <div className="bg-white/95 border-3 border-dashed border-[#0f6b52] rounded-[32px] px-12 py-10 shadow-[0_24px_72px_rgba(0,0,0,0.2)] text-center space-y-3 animate-modal-in max-w-[520px]">
        <div className="w-16 h-16 rounded-full bg-[#def0e5] text-[#0f6b52] flex items-center justify-center mx-auto">
          <UploadCloud className="w-8 h-8" />
        </div>
        <h2 className="text-[24px] font-semibold text-[#141414]">
          Rilascia i file qui per caricarli
        </h2>
        <p className="text-[15px] text-[#616161]">
          PDF, immagini (.png, .jpg, .jpeg, .webp) o file di testo (.txt)
        </p>
      </div>
    </div>
  );
};
