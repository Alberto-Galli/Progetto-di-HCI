import React, { useState, useEffect } from 'react';
import { ArrowLeft, Check, Loader2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FileDropZone } from '../components/FileDropZone';

export const UploadPage: React.FC = () => {
  const {
    uploadStep,
    pendingUploadFile,
    uploadUsedOcr,
    ocrIssues,
    activeOcrIssueId,
    ocrConfirmedCheckbox,
    isAnalyzingUpload,
    openFilePickerModal,
    addUploadedDocument,
    startUploadWithOcr,
    uploadWithoutOcr,
    confirmOcrIssue,
    openOcrManualCorrection,
    saveOcrManualCorrection,
    returnToOcrIssueList,
    setOcrConfirmedCheckbox,
    completeOcrUpload,
    resetUploadFlow,
    navigateTo,
    goBack,
  } = useAppState();

  const activeIssue = ocrIssues.find((i) => i.id === activeOcrIssueId) ?? null;
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (activeIssue) {
      setManualText(activeIssue.correctedValue || activeIssue.proposal || '');
    }
  }, [activeIssue]);

  const allOcrVerified = ocrIssues.every((i) => i.status !== 'pending');
  const canCompleteOcr = allOcrVerified && ocrConfirmedCheckbox;
  const displayFile = pendingUploadFile ?? {
    name: 'Contratto_affitto.pdf',
    format: 'PDF' as const,
    size: '1,2 MB',
  };

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col px-6 sm:px-10 lg:px-14 pt-5 pb-10 overflow-y-auto prompt-textarea-scroll">
      {/* Back arrow */}
      <div className="mb-4">
        <button
          type="button"
          onClick={() => {
            if (uploadStep === 'ocr-manual') {
              returnToOcrIssueList();
            } else if (uploadStep === 'ocr-review' || uploadStep === 'ocr-choice') {
              resetUploadFlow();
            } else {
              goBack();
            }
          }}
          className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
          title="Indietro"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* STEP 1: Select file (88:18) */}
      {uploadStep === 'select' && (
        <div className="max-w-[1040px] w-full mx-auto my-auto space-y-8">
          <div className="space-y-2">
            <p className="text-[15px] font-semibold tracking-wide text-[#616161] uppercase">
              NUOVA SCHEDA · DOCUMENTI
            </p>
            <h1 className="text-[38px] sm:text-[46px] font-semibold text-[#0f0f0f] leading-tight">
              Caricare nuovi documenti
            </h1>
            <p className="text-[20px] text-[#616161]">
              Aggiungi un documento salvato sul tuo PC. Decidi tu se renderne ricercabile il testo
              con OCR.
            </p>
          </div>

          <FileDropZone
            isLoading={isAnalyzingUpload}
            onFileSelected={async (file) => {
              await addUploadedDocument(file, { openPreview: true });
            }}
            secondaryAction={
              <button
                type="button"
                disabled={isAnalyzingUpload}
                onClick={openFilePickerModal}
                className="h-[52px] px-8 rounded-full bg-white border border-[#ccc] hover:bg-[#f0f0f0] text-[#0f0f0f] text-[16px] font-semibold cursor-pointer"
              >
                File dimostrativi (OCR)
              </button>
            }
          />

          <div className="space-y-1.5">
            <h3 className="text-[22px] font-semibold text-[#0f0f0f]">
              La scansione OCR è facoltativa
            </h3>
            <p className="text-[19px] text-[#616161]">
              Dopo la scelta del file, ti chiederò se vuoi riconoscere il testo prima di completare
              il caricamento.
            </p>
          </div>
        </div>
      )}

      {/* STEP 2: OCR Choice (88:128) */}
      {uploadStep === 'ocr-choice' && (
        <div className="max-w-[1040px] w-full mx-auto my-auto space-y-7">
          <div className="space-y-2">
            <p className="text-[15px] font-semibold tracking-wide text-[#616161] uppercase">
              PRIMA DI CARICARE
            </p>
            <h1 className="text-[38px] sm:text-[46px] font-semibold text-[#0f0f0f] leading-tight">
              Vuoi effettuare una scansione OCR?
            </h1>
            <p className="text-[20px] text-[#616161]">
              La scelta è disponibile sia per i documenti JPEG sia per i PDF.
            </p>
          </div>

          <div className="bg-[#f7f7f7] rounded-[24px] p-6 flex items-center gap-5">
            <div className="w-[68px] h-[68px] rounded-[12px] bg-white flex items-center justify-center shrink-0">
              <span className="text-[16px] font-semibold text-[#616161]">FILE</span>
            </div>
            <div>
              <p className="text-[22px] font-semibold text-[#0f0f0f]">{displayFile.name}</p>
              <p className="text-[17px] text-[#616161]">
                {displayFile.format} · {displayFile.size}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-[26px] font-semibold text-[#0f0f0f]">
              Rendi il testo del documento ricercabile
            </h2>
            <p className="text-[20px] text-[#616161] leading-relaxed">
              Con OCR riconosco il testo delle pagine scansionate e delle immagini.
              <br />
              Il documento originale viene conservato in entrambi i casi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={startUploadWithOcr}
              className="h-[56px] px-9 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[18px] font-semibold transition-colors cursor-pointer"
            >
              Avvia scansione OCR
            </button>
            <button
              type="button"
              onClick={uploadWithoutOcr}
              className="h-[56px] px-9 rounded-full bg-white border border-[#ccc] hover:bg-[#f7f7f7] text-[#0f0f0f] text-[18px] font-semibold transition-colors cursor-pointer"
            >
              Carica senza OCR
            </button>
            <button
              type="button"
              onClick={openFilePickerModal}
              className="h-[56px] px-8 rounded-full bg-white border border-[#ccc] hover:bg-[#f7f7f7] text-[#0f0f0f] text-[18px] font-semibold transition-colors cursor-pointer"
            >
              Cambia documento
            </button>
          </div>

          <p className="text-[16px] text-[#616161]">
            Il file non è ancora stato caricato sulla piattaforma.
          </p>
        </div>
      )}

      {/* STEP 3: Processing (88:238) */}
      {uploadStep === 'processing' && (
        <div className="max-w-[640px] w-full mx-auto my-auto text-center space-y-5 py-16">
          <div className="w-16 h-16 rounded-full bg-[#def0e5] flex items-center justify-center mx-auto">
            <Loader2 className="w-8 h-8 text-[#0f6b52] animate-spin" />
          </div>
          <h2 className="text-[30px] font-semibold text-[#0f0f0f]">
            {uploadUsedOcr ? 'Scansione OCR in corso...' : 'Caricamento in corso...'}
          </h2>
          <p className="text-[18px] text-[#616161]">
            Stiamo elaborando <strong>{displayFile.name}</strong>. Attendi qualche istante.
          </p>
        </div>
      )}

      {/* STEP 4: OCR Review Uncertain Words (117:143) */}
      {uploadStep === 'ocr-review' && (
        <div className="max-w-[1140px] w-full mx-auto space-y-6">
          <div>
            <h1 className="text-[32px] font-semibold text-[#0f0f0f]">
              Verifica il testo riconosciuto
            </h1>
            <p className="text-[20px] font-semibold text-[#0f0f0f] mt-1">{displayFile.name}</p>
            <p className="text-[17px] text-[#616161] mt-1">
              3 elementi richiedono una verifica · controlla la parola e la sua posizione nel
              documento.
            </p>
          </div>

          <div className="space-y-4">
            {ocrIssues.map((item) => {
              const isVerified = item.status !== 'pending';
              return (
                <div
                  key={item.id}
                  className={`rounded-[18px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isVerified ? 'bg-[#def0e5]/60 border border-[#0f6b52]/20' : 'bg-[#f7f7f7]'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                    <div>
                      <p className="text-[13px] font-semibold text-[#616161] uppercase">
                        {item.pageLabel}
                      </p>
                      <p className="text-[20px] font-semibold text-[#0f0f0f] mt-1">
                        Testo OCR: {item.detectedText}
                      </p>
                      <p className="text-[14px] text-[#616161] mt-1">{item.reason}</p>
                    </div>

                    <div>
                      <p className="text-[13px] text-[#616161]">
                        {item.proposal ? 'Proposta' : 'Correzione manuale'}
                      </p>
                      <p className="text-[20px] font-semibold text-[#0f0f0f] mt-1">
                        {item.status !== 'pending'
                          ? item.correctedValue
                          : (item.proposal ?? 'Da inserire')}
                      </p>
                      <p
                        className={`text-[14px] mt-1 font-medium ${
                          isVerified ? 'text-[#0f6b52]' : 'text-[#616161]'
                        }`}
                      >
                        {isVerified ? 'Verificato ✓' : 'Da verificare'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {item.proposal && (
                      <button
                        type="button"
                        onClick={() => confirmOcrIssue(item.id)}
                        className={`h-12 px-6 rounded-full border text-[16px] font-semibold transition-colors cursor-pointer ${
                          item.status === 'confirmed'
                            ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                            : 'bg-white border-[#c7c7c7] text-[#0f0f0f] hover:bg-[#f0f0f0]'
                        }`}
                      >
                        È corretto
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openOcrManualCorrection(item.id)}
                      className={`h-12 px-8 rounded-full border text-[16px] font-semibold transition-colors cursor-pointer ${
                        item.status === 'corrected'
                          ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                          : 'bg-white border-[#c7c7c7] text-[#0f0f0f] hover:bg-[#f0f0f0]'
                      }`}
                    >
                      Correggi
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 space-y-4">
            <p className="text-[17px] font-semibold text-[#0f0f0f]">
              {allOcrVerified
                ? 'Tutti e tre gli elementi sono stati verificati.'
                : 'Prima di proseguire devi verificare tutti e tre gli elementi.'}
            </p>

            <label className="flex items-center gap-3.5 cursor-pointer select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={ocrConfirmedCheckbox}
                onClick={() => setOcrConfirmedCheckbox(!ocrConfirmedCheckbox)}
                className={`w-7 h-7 rounded-[6px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  ocrConfirmedCheckbox
                    ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                    : 'bg-white border-[#666]'
                }`}
              >
                {ocrConfirmedCheckbox && <Check className="w-4 h-4" />}
              </button>
              <span className="text-[17px] text-[#0f0f0f]">
                Ho verificato il testo estratto e confermo che i dati sono corretti.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3">
              <button
                type="button"
                onClick={resetUploadFlow}
                className="h-12 px-8 rounded-full bg-white border border-[#c7c7c7] hover:bg-[#f7f7f7] text-[17px] font-semibold text-[#0f0f0f] cursor-pointer"
              >
                Annulla caricamento
              </button>

              <button
                type="button"
                disabled={!canCompleteOcr}
                onClick={completeOcrUpload}
                className={`h-12 px-10 rounded-full text-[17px] font-semibold transition-all ${
                  canCompleteOcr
                    ? 'bg-[#0f6b52] hover:bg-[#0c5944] text-white cursor-pointer'
                    : 'bg-white border border-[#c7c7c7] text-[#0f0f0f] opacity-40 cursor-not-allowed'
                }`}
              >
                Conferma e completa il caricamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 5: OCR Manual Correction (117:189) */}
      {uploadStep === 'ocr-manual' && activeIssue && (
        <div className="max-w-[1140px] w-full mx-auto space-y-6">
          <div>
            <h1 className="text-[32px] font-semibold text-[#0f0f0f]">
              Correggi il testo non riconosciuto
            </h1>
            <p className="text-[20px] font-semibold text-[#0f0f0f] mt-1">{displayFile.name}</p>
            <p className="text-[17px] text-[#616161] mt-0.5">{activeIssue.pageLabel}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-8 items-start">
            {/* Left input column */}
            <div className="space-y-5">
              <div className="bg-[#f7f7f7] rounded-[16px] p-5">
                <p className="text-[15px] text-[#616161]">Testo OCR rilevato</p>
                <p className="text-[24px] font-semibold text-[#0f0f0f] mt-1">
                  {activeIssue.detectedText}
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-[19px] font-semibold text-[#0f0f0f]">
                  Inserisci il testo corretto
                </label>
                <input
                  type="text"
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="Scrivi la parola corretta..."
                  className="w-full h-[60px] bg-white border-2 border-[#146e54] rounded-[12px] px-4 text-[21px] text-[#0f0f0f] outline-none"
                />
              </div>

              <p className="text-[15px] text-[#616161] leading-relaxed">
                La correzione sostituisce solo questo elemento del testo estratto.
                <br />
                Il documento originale non viene modificato.
              </p>
            </div>

            {/* Right visual context & minimap */}
            <div className="bg-[#f7f7f7] rounded-[16px] p-6 space-y-4">
              <div>
                <h2 className="text-[20px] font-semibold text-[#0f0f0f]">Dettaglio della pagina</h2>
                <p className="text-[16px] text-[#616161]">{activeIssue.pageLabel}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-5 items-center">
                {/* Zoomed crop */}
                <div className="bg-white border-3 border-[#0f6b52] rounded-[10px] p-6 shadow-[inset_0_0_20px_rgba(15,107,82,0.12)] space-y-3">
                  <p className="text-[15px] leading-[1.8] text-[#222]">
                    {activeIssue.contextBefore}{' '}
                    <span className="inline-block bg-[#ffe891] border border-[#c27005] rounded-[4px] px-2 py-0.5 font-semibold text-[#52380d]">
                      {activeIssue.detectedText}
                    </span>{' '}
                    {activeIssue.contextAfter}
                  </p>
                  <p className="text-[12px] text-[#616161]">
                    Area evidenziata · poche righe di contesto
                  </p>
                </div>

                {/* Page Minimap */}
                <div className="bg-white border border-[#ccc] rounded-[6px] h-[200px] p-3 relative flex flex-col justify-between">
                  <div className="space-y-1.5 opacity-35">
                    <div className="h-2 bg-[#444] rounded w-2/3" />
                    <div className="h-1.5 bg-[#666] rounded w-full" />
                    <div className="h-1.5 bg-[#666] rounded w-5/6" />
                    <div className="h-1.5 bg-[#666] rounded w-full" />
                  </div>
                  {/* Highlighted crop zone */}
                  <div className="bg-[#0f6b52]/12 border border-[#0f6b52] rounded-[3px] p-2">
                    <div className="h-1.5 bg-[#ffbf26] border border-[#c27005] rounded w-1/2 mx-auto" />
                  </div>
                  <div className="space-y-1.5 opacity-35">
                    <div className="h-1.5 bg-[#666] rounded w-full" />
                    <div className="h-1.5 bg-[#666] rounded w-4/5" />
                    <div className="h-1.5 bg-[#666] rounded w-2/3" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4">
            <button
              type="button"
              onClick={returnToOcrIssueList}
              className="h-12 px-8 rounded-full bg-white border border-[#c7c7c7] hover:bg-[#f7f7f7] text-[17px] font-semibold text-[#0f0f0f] cursor-pointer"
            >
              Torna all’elenco
            </button>

            <button
              type="button"
              onClick={() => saveOcrManualCorrection(activeIssue.id, manualText)}
              className="h-12 px-10 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-[17px] font-semibold text-white cursor-pointer"
            >
              Salva correzione
            </button>
          </div>
        </div>
      )}

      {/* STEP 6: Completed (88:348) */}
      {uploadStep === 'completed' && (
        <div className="max-w-[1040px] w-full mx-auto my-auto space-y-7">
          <div className="space-y-2">
            <p className="text-[15px] font-semibold tracking-wide text-[#616161] uppercase">
              I TUOI DOCUMENTI
            </p>
            <h1 className="text-[38px] sm:text-[46px] font-semibold text-[#0f0f0f] leading-tight">
              Documento caricato
            </h1>
            <p className="text-[20px] text-[#616161]">
              Il documento è disponibile sulla piattaforma. Il file originale è stato conservato.
            </p>
          </div>

          <div className="bg-[#f7f7f7] rounded-[24px] p-6 space-y-4">
            <div className="flex items-center gap-5">
              <div className="w-[68px] h-[68px] rounded-[12px] bg-white flex items-center justify-center shrink-0">
                <span className="text-[16px] font-semibold text-[#616161]">FILE</span>
              </div>
              <div>
                <p className="text-[22px] font-semibold text-[#0f0f0f]">{displayFile.name}</p>
                <p className="text-[17px] text-[#616161]">
                  {displayFile.format} · {displayFile.size}
                </p>
              </div>
            </div>
            <p className="text-[18px] font-semibold text-[#13a10e]">
              {uploadUsedOcr
                ? 'Documento caricato con scansione OCR verificata'
                : 'Documento caricato senza scansione OCR'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={resetUploadFlow}
              className="h-[56px] px-10 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-white text-[18px] font-semibold transition-colors cursor-pointer"
            >
              Carica un altro documento
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/library', 'Library', 'library')}
              className="h-[56px] px-9 rounded-full bg-white border border-[#ccc] hover:bg-[#f7f7f7] text-[#0f0f0f] text-[18px] font-semibold transition-colors cursor-pointer"
            >
              Apri nella Libreria
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/', 'Home', 'home')}
              className="h-[56px] px-9 rounded-full bg-white border border-[#ccc] hover:bg-[#f7f7f7] text-[#0f0f0f] text-[18px] font-semibold transition-colors cursor-pointer"
            >
              Torna alla Home
            </button>
          </div>

          <p className="text-[19px] text-[#616161]">
            Puoi tornare alla scheda Home oppure aggiungere un altro documento.
          </p>
        </div>
      )}
    </div>
  );
};
