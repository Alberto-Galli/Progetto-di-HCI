import React, { useEffect, useState } from 'react';
import { X, Share2, Link2, Check, Mail, Send } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export const ShareDocumentModal: React.FC = () => {
  const { shareDocumentIds, closeShareModal, documents, showToast } = useAppState();
  const [email, setEmail] = useState('');
  const [copied, setCopied] = useState(false);

  // Capture-phase Escape handler so only ShareDocumentModal closes (Problema 15)
  useEffect(() => {
    if (!shareDocumentIds || shareDocumentIds.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeShareModal();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [shareDocumentIds, closeShareModal]);

  if (!shareDocumentIds || shareDocumentIds.length === 0) return null;

  const targetDocs = documents.filter((d) => shareDocumentIds.includes(d.id));
  const shareUrl = `${window.location.origin}/archive?share=${shareDocumentIds.join(',')}`;
  const titleText =
    targetDocs.length === 1
      ? targetDocs[0].name
      : `${targetDocs.length} documenti selezionati`;

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast('Link di condivisione copiato negli appunti', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Link pronto: ' + shareUrl, 'info');
    }
  };

  const handleSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    showToast(`Invito inviato a ${email.trim()} per ${titleText}`, 'success');
    setEmail('');
    closeShareModal();
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: `Housedoc · ${titleText}`,
        text: `Condivisione documento da Housedoc: ${titleText}`,
        url: shareUrl,
      });
      showToast('Condivisione completata', 'success');
    } catch {
      // User canceled native share dialog
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop-in"
      onClick={closeShareModal}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="w-full max-w-[540px] bg-white rounded-[32px] border border-[#e6e6e6] shadow-[0px_20px_72px_0px_rgba(0,0,0,0.18)] overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-7 py-5 border-b border-[#efefef]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-[#def0e5] text-[#0f6b52] flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 id="share-modal-title" className="text-[20px] font-semibold text-[#141414]">Condividi</h3>
              <p className="text-[13px] text-[#616161] truncate">{titleText}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeShareModal}
            className="w-9 h-9 rounded-full bg-[#f5f5f5] hover:bg-[#eaeaea] flex items-center justify-center cursor-pointer"
            aria-label="Chiudi condivisione"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Copy shareable link */}
          <div className="space-y-2">
            <p className="block text-[13px] font-semibold text-[#141414]">
              Link condivisibile
            </p>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-11 bg-[#f7f7f7] rounded-[12px] px-3.5 flex items-center gap-2 min-w-0">
                <Link2 className="w-4 h-4 text-[#616161] shrink-0" />
                <span className="text-[13px] text-[#444] truncate font-mono">{shareUrl}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-[#0f6b52] text-white text-[13.5px] font-semibold cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                {copied ? 'Copiato' : 'Copia link'}
              </button>
            </div>
          </div>

          {/* Send via Email */}
          <form onSubmit={handleSendEmail} className="space-y-2">
            <label htmlFor="share-email-input" className="block text-[13px] font-semibold text-[#141414]">
              Invia tramite email
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-11 bg-[#f7f7f7] border border-[#8a9490] focus-within:border-[#0f6b52] focus-within:ring-2 focus-within:ring-[#0f6b52]/40 rounded-[12px] px-3.5 flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#616161] shrink-0" />
                <input
                  id="share-email-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@esempio.it"
                  className="flex-1 bg-transparent outline-none text-[14px] text-[#141414]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 h-11 px-5 rounded-full bg-white border border-[#8a9490] text-[#141414] text-[13.5px] font-semibold cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Invia
              </button>
            </div>
          </form>

          {/* Native Share (if supported) */}
          {canNativeShare && (
            <div className="pt-2 border-t border-[#efefef] flex justify-end">
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#def0e5] text-[#0f6b52] text-[13.5px] font-semibold cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Condividi con app di sistema...
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
