# ARCHITECTURE.md — HomeDoc AI-Ready Web App

Guida architetturale per sviluppatori e agenti AI che mantengono o estendono questo prototipo React + TypeScript, predisposto per **Client Tool Calling** da parte di un assistente vocale agentico.

---

## 1. Struttura delle cartelle

```text
├── index.html                        # Entry HTML + Google Fonts (Inter, Pacifico, Merriweather, Caveat)
├── vite.config.ts                    # Vite + React + @tailwindcss/vite
├── public/
│   └── documents/                    # 15 PDF nativi di esempio (Chiara Conti: Via dei Colli 27 Bologna & Via Antonio Gramsci 114 Milano)
├── api/
│   ├── chat.ts                       # Vercel Serverless Function per agente testuale (usa GEMINI_API_KEY server-side)
│   ├── analyze-document.ts           # Pipeline AI 2 stadi (gemini-decision-2 + estrazione multimodale con tabelle Markdown)
│   └── live-token.ts                 # Endpoint token effimero (ai.authTokens.create v1alpha) per Gemini Live API
├── ARCHITECTURE.md                   # Questa documentazione
└── src/
    ├── main.tsx                      # Mount React
    ├── App.tsx                       # Router principale + AppStateProvider + AppShell
    ├── index.css                     # Design tokens Tailwind v4 (@theme) e animazioni
    ├── types/
    │   └── app.ts                    # Unica fonte di verità per tutti i tipi TypeScript
    ├── data/
    │   └── mockData.ts               # Dati mock realistici (documenti, cartelle, eventi, chat, OCR)
    ├── context/
    │   ├── AppStateContext.tsx       # Stato mutabile globale centralizzato + bridge verso agent tools
    │   └── VoiceAgentContext.tsx     # Provider globale stato vocale, Live API, TTS, micVolume e Captions
    ├── agent/
    │   ├── audioManager.ts           # Cattura 16kHz (AudioWorklet), AnalyserNode micVolume + playback 24kHz
    │   ├── ttsManager.ts             # Gestore Text-to-Speech italiano (Web Speech API) con mutua esclusione
    │   ├── textAgent.ts              # Agente testuale unificato (scope classifier, Gemini, grounding ufficiale, tools, timeout 45s)
    │   ├── contextSnapshot.ts        # getAgentContext(state): snapshot JSON compatto per LLM
    │   ├── clientDocumentExtractor.ts # Estrazione testo/layout lato client con PDF.js prima dell'analisi AI
    │   ├── pdfBlobStore.ts           # Persistenza binari PDF/immagini in IndexedDB (homedoc_pdf_blobs_v1)
    │   ├── documentAnalyzer.ts       # Estrazione metadati + analisi opzionale Gemini su file caricati
    │   ├── printDocument.ts          # Stampa reale PDF/immagini/TXT o layout HTML formattato via iframe
    │   ├── calendarUtils.ts          # Formattazione 24h italiana, validazione date ISO/orari, palette colori, contrasto automatico, ricorrenze
    │   └── tools.ts                  # createAgentTools(): registro centralizzato dei Client Tools
    ├── components/
    │   ├── AppShell.tsx              # Layout principale + modali globali + VoiceCaptionsOverlay + DebugDrawer
    │   ├── ChromeTabBar.tsx          # Tab bar stile Google Chrome (ARIA tablist/tab, D&D, Alt+T/W, popover profilo Chiara Conti + Ripristina dati demo)
    │   ├── PromptBar.tsx             # Barra comandi condivisa Home/Chat/Calendario (max 5 righe, popover + verso l'alto, allegati multipli, dettatura STT verde, stop neutro in elaborazione AI)
    │   ├── FloatingHousePrompt.tsx   # Pillola "House" (Pacifico) in basso in Calendario e Archivio espandibile su clic in PromptBar
    │   ├── VoiceCaptionsOverlay.tsx  # Barra sottotitoli live (Captions), stato HCI e chip suggeriti contestuali
    │   ├── DocumentPreviewModal.tsx  # Modale dettaglio documento (Riepilogo AI stile Google + modifica metadati + salto a Documento completo)
    │   ├── PdfReaderEditor.tsx       # Lettore PDF (pdfjs-dist) con toolbar fissa, zoom, evidenziatore, note sticky e spotlight AI temporaneo
    │   ├── ChatDocumentDiffPanel.tsx # Diff visuale inline (Prima → Dopo) e verifica a fianco per modifiche AI ai documenti
    │   ├── DocumentTypeIcon.tsx      # Iconografia tipo file (Contratti/Legali con sigillo, Documenti d'Identità, Generici stile Docs)
    │   ├── HomeUploadModal.tsx       # Modale riepilogo upload dalla Home con scelta cartella destinazione (default Archivio) e creazione rapida cartella
    │   ├── FolderModals.tsx          # Modali CRUD cartelle (Crea, Rinomina, Sposta albero, Elimina con copia nome)
    │   ├── ShareDocumentModal.tsx    # Condivisione link, invito email e Web Share API
    │   ├── NewEventModal.tsx         # Scheda creazione/modifica evento (24h, Appuntamento/Scadenza, colori, allegati, ricorrenze, conferma scarto)
    │   ├── FilePickerModal.tsx       # Esplora file dimostrativo + selezione file reale
    │   ├── FileDropZone.tsx          # Dropzone riutilizzabile drag & drop + selettore file (.pdf, img, .txt)
    │   ├── GlobalDropOverlay.tsx     # Listener dragover/drop globale multi-file (isolato dal D&D interno archivio/tab)
    │   ├── ToastContainer.tsx        # Notifiche toast globali con aria-live per azioni in-page (UI e tool vocali)
    │   ├── UndoToast.tsx             # Toast Undo globale in basso a sinistra (5s, pausa hover/focus, Ctrl+Z)
    │   ├── HoldToDeleteButton.tsx    # Pulsante distruttivo: hold 3s via pointer + conferma 2 step via tastiera (Enter/Space)
    │   └── AgentDebugDrawer.tsx      # Pannello debug (Ctrl+Shift+D): Context JSON, Tools, Log
    └── pages/
        ├── HomePage.tsx              # Homepage Housedoc centrata responsive in flex-flow (intestazione, 4 azioni rapide, PromptBar)
        ├── LibraryPage.tsx           # Archivio a 5 livelli (Breadcrumb, Controlli, Ricerca globale cartelle+doc, Preferiti, Drag & Drop)
        ├── DocumentViewerPage.tsx    # Lettore/editor documento a schermo intero in nuova scheda interna (/document/:docId)
        ├── CalendarPage.tsx          # Calendario Settimana / Mese responsive + overlap multi-colonna + sidebar "In programma"
        ├── ChatFlowPage.tsx          # Percorsi chat AI con split-view 50/50 PDF, titolo modificabile e drawer Fonti laterale
        ├── ChatHistoryPage.tsx       # Schermata dedicata Cronologia chat (/chat/cronologia) con ricerca, archivio e selezione multipla
        ├── UploadPage.tsx            # Flusso caricamento + scelta OCR + verifica/correzione manuale
        └── VoiceLivePage.tsx         # Schermata dedicata modalità vocale espansa (/voce-live) reattiva a micVolume
```

---

## 2. Mappa delle rotte

| Rotta | Pagina | Scopo |
| :--- | :--- | :--- |
| `/` | `HomePage` | Homepage Housedoc con intestazione, 4 pulsanti rapidi (Calendario, Archivio, Upload, Cronologia) e `PromptBar` |
| `/archive` *(alias `/library`)* | `LibraryPage` | Archivio documenti a 5 livelli (breadcrumb, ordinamento, ricerca globale, cartelle, documenti) |
| `/archive/folder/:folderId` | `LibraryPage` | Archivio aperto direttamente dentro una cartella specifica |
| `/archive/document/:docId` | `LibraryPage` + `DocumentPreviewModal` | Visualizzazione diretta di un documento con pannello dettaglio **Riepilogo AI** e modifica metadati (fallback a `/archive` se inesistente) |
| `/document/:docId` | `DocumentViewerPage` | Lettore/editor documento a schermo intero aperto in una **nuova scheda interna** del prototipo (toolbar PDF fissata in alto, evidenziazioni e note sticky) |
| `/calendar` *(alias `/calendario`)* | `CalendarPage` | Vista settimanale/mensile navigabile e agenda laterale "In programma" |
| `/calendar/new` *(supporta `?date=YYYY-MM-DD`)* | `CalendarPage` + `NewEventModal` | Scheda dedicata di creazione nuovo evento sul Calendario |
| `/carica` | `UploadPage` | Caricamento JPEG/PDF, scelta OCR, verifica parole incerte e correzione manuale |
| `/chat/demo` | `ChatFlowPage` (`demoMode`) | Chat testuale precompilata con 3 scambi realistici sulla Bolletta Energia Elettrica, pulsanti `Mostra` e pannello `Sources` (funzionante a freddo anche con `localStorage` vuoto) |
| `/chat/capire-contratto` | `ChatFlowPage` | Analisi clausole contratto con sidebar `Source` |
| `/chat/trovare-informazione` | `ChatFlowPage` | Domande sui documenti con card estratto evidenziato e pulsante `Open file` |
| `/chat/doc/:docId` | `ChatFlowPage` | Chat dedicata a un singolo documento con apertura automatica split-view (su viewport ≥ 1024px) |
| `/chat/verificare-documenti` | `ChatFlowPage` | Verifica incrociata documenti e coerenza dati (Chiara Conti — Milano / Bologna) |
| `/chat/cronologia` | `ChatHistoryPage` | Schermata dedicata alla cronologia delle chat con ricerca, archivio, selezione multipla e riapertura conversazioni |
| `/voce` | Redirect → `/voce-live` | Reindirizzamento automatico alla schermata vocale live unificata |
| `/voce-live` | `VoiceLivePage` | Modalità vocale live espansa centrata con visualizzatore reattivo al `micVolume` e trascrizione live |

---

## 3. Layer Agentico (`src/agent/`)

### `getAgentContext(state)` — `src/agent/contextSnapshot.ts`
Restituisce un oggetto JSON compatto e serializzabile (`AgentContextSnapshot`) contenente:
- `currentDateTime` e `todayIso` (data, giorno della settimana e ora attuale in italiano)
- `currentRoute`, `screenTitle`, `activeTabTitle`, `agentStatus`, `openTabs`
- `visibleContent` (riassunto strutturato e compatto dei contenuti realmente renderizzati nella schermata attiva e dell’eventuale modale aperto)
- `activeFilters` (ricerca libreria, cartella attiva, mese/giorno calendario)
- `openModals` (documento aperto, modale evento, file picker)
- `uploadState` (step corrente, file selezionato, elementi OCR pendenti)
- `voiceState` (modalità vocale, ultima domanda)
- `visibleItems` (liste sintetiche con `id` e `title`/`name` di documenti, cartelle, eventi e issue OCR)

### Registro Client Tools — `src/agent/tools.ts`
Ogni tool rispetta il contratto `AgentToolDefinition` (`name`, `description`, `parameters`, `sampleArgs`, `execute`) e restituisce sempre `{ ok: boolean; success: boolean; message: string; data?: unknown; actionLink?: ActionLink }`. Tutti i tool operano **silenziosamente in background** senza mai uscire dalla chat e persistono immediatamente su `localStorage` (`homedoc_shared_state_v3`, con sincronizzazione cross-tab tramite evento `storage`, affiancato da `homedoc_chat_state_v1`, `homedoc_pdf_annotations_v1` e IndexedDB `homedoc_pdf_blobs_v1`), allegando un `actionLink` per il pulsante **"Mostra"** in nuova scheda.

| Tool Name | Parametri principali | Descrizione |
| :--- | :--- | :--- |
| `get_current_screen_info` | *(nessuno)* | Restituisce lo snapshot completo dello stato attuale (data/ora, cartelle, documenti, calendario, sources chat) |
| `create_folder` | `name`, `parentFolderId?`, `color?` | Crea una nuova cartella nell’Archivio (root o sottocartella) |
| `rename_folder` | `folderId`, `newName` | Rinomina una cartella esistente |
| `move_folder` | `folderId`, `targetParentFolderId?` | Sposta una cartella (con protezione anti-ciclo) |
| `delete_folder` | `folderId`, `confirmed` | Elimina ricorsivamente la cartella e il suo contenuto solo dopo conferma esplicita (`confirmed: true`); senza conferma restituisce il riepilogo ricorsivo di documenti e sottocartelle |
| `search_documents` | `query` | Cerca documenti in tutto l’Archivio per titolo, contenuto, categoria o metadati |
| `read_document_details` | `docId` | Legge testo estratto completo, metadati, scadenza, preferito e AI Overview attuale |
| `move_documents` | `docIds[]`, `targetFolderId?` | Sposta uno o più documenti in un’altra cartella o nella root `Archivio` |
| `rename_document` | `docId`, `newTitle` | Rinomina un documento |
| `update_document_metadata` | `docId`, `expirationDate?`, `category?`, `iconType?`, `issueDate?` | Aggiorna metadati del documento (`contract` \| `identity` \| `generic`, scadenza, categoria) |
| `toggle_favorite_document` | `docId`, `isFavorite?` | Aggiunge o rimuove la stella Preferiti dal documento |
| `delete_documents` | `docIds[]` | Elimina uno o più documenti allegando al messaggio AI uno snapshot recuperabile in chat per il turno corrente + 1 prompt successivo (poi eliminato definitivamente) |
| `update_document_overview` | `docId`, `newOverview` | Riscrive/aggiorna l’AI Overview del documento su richiesta dell’utente |
| `add_chat_sources` | `docIds[]` | Aggiunge uno o più documenti dell’Archivio al pannello laterale destro `Sources` della chat attiva |
| `list_calendar_events` | `fromDate?`, `toDate?`, `query?` | Legge e filtra gli eventi in programma nel Calendario |
| `create_calendar_event` | `title`, `date`, `startTime?`, `endTime?`, `description?`, `location?`, `color?`, `linkedDocIds?` | Crea un nuovo evento o scadenza nel Calendario |
| `update_calendar_event` | `eventId`, `title?`, `date?`, `startTime?`, `endTime?`, `description?`, `location?`, `color?` | Modifica qualsiasi campo di un evento esistente |
| `delete_calendar_event` | `eventId` | Elimina un evento dal Calendario (con Undo) |

### Pulsante "Mostra" in nuova scheda interna del prototipo
Le risposte dell’AI che eseguono azioni sull’app includono il pulsante **"Mostra"** che chiama `openActionLinkInNewTab(link)` in `AppStateContext`:
- Mantiene aperta e intatta la scheda corrente della Chat nella `ChromeTabBar` interna.
- Crea e attiva una nuova scheda interna direttamente sul punto di destinazione:
  - `type: 'calendar'` → nuova scheda **Calendario** sulla data dell’evento, aprendo subito la modale dell’evento se presente.
  - `type: 'archive'` → nuova scheda **Archivio** già posizionata dentro `folderId` (o root).
  - `type: 'document'` → nuova scheda **Archivio** nella cartella del documento con il pannello dettaglio già aperto (mostrando subito l’AI Overview aggiornata).

---

## 4. Integrazione Vocale Unificata (`VoiceAgentContext` + `ttsManager`)

### Architettura vocale e Text-to-Speech
1. **`VoiceAgentProvider` (`src/context/VoiceAgentContext.tsx`)**: avvolge l’intera app in `App.tsx` ed espone un unico stato globale: `agentStatus`, `isConnected`, `isSpeaking`, `isTtsSpeaking`, `ttsSourceId`, `micVolume` (`0..1` calcolato in tempo reale con `AnalyserNode` in `AudioManager`), `liveTranscript` (`user`, `assistant`, `actionLabel`), `startVoiceSession()`, `stopVoiceSession()`, `toggleVoiceSession()`, `interruptAgent()`, `speakText()`, `stopSpeaking()` e `sendPromptToVoice()`.
2. **Text-to-Speech italiano femminile uniforme (`src/agent/ttsManager.ts`)**: `getConsistentFemaleItalianVoice()` seleziona e blocca in cache una sola voce femminile `it-IT` (con priorità esplicita ed esclusione delle voci maschili, gestendo `voiceschanged`) con `FIXED_TTS_RATE` e `FIXED_TTS_PITCH` costanti, e condivide `GEMINI_LIVE_FEMALE_VOICE_NAME` (`Aoede`) con la Live API. Garantisce **esclusione reciproca** con la coda audio Live API e funge da **fallback automatico** se la Live API non è raggiungibile.
3. **Feedback HCI (`VoiceCaptionsOverlay.tsx`)**: sostituisce il vecchio badge flottante ridondante con una barra sottotitoli live non invasiva (attivabile/nascondibile), micro-barre animate dal `micVolume` reale, etichette trasparenti di stato/azione (`Sto ordinando l'archivio...`, `Dì «House» o clicca per fermare`) e chip contestuali cliccabili per la schermata corrente.
4. **Gating microfono, Stop-word `"House"` e politica solo Italiano**: invariati — `ActivityHandling.NO_INTERRUPTION`, gating PCM lato client mentre parla, interruzione solo con `"House"` o clic manuale, risposta sempre ed esclusivamente in italiano.
5. **Agente Testuale Unificato (`src/agent/textAgent.ts` + `api/chat.ts`)**: integrato nella stessa architettura Single Source of Truth:
   - Usa `getAgentContext(state)` + tutti i Client Tools condivisi di `src/agent/tools.ts` (registrando chiamate in `toolHistory`, Toast ed eventi `'text'`/`'tool'` in `AgentDebugDrawer`).
   - Include il classificatore preventivo di ambito (`classifyPromptScope`), coda sequenziale per chat parallele, ricerca Google grounding filtrata su fonti ufficiali italiane (`.gov.it`, `normattiva.it`, `agenziaentrate.gov.it`, `.europa.eu`), fallback automatico su 429 e modalità locale offline se manca la chiave.
   - In produzione (Vercel) chiama `/api/chat` con `process.env.GEMINI_API_KEY` lato server; su `localhost` (`vite dev`) effettua fallback automatico su `import.meta.env.VITE_GEMINI_API_KEY`.
   - **Sinergia Testo + Voce:** l’invio di un messaggio testuale in `PromptBar` interrompe pulitamente l’eventuale audio vocale/TTS in corso (`interruptAgent()`), e ogni risposta testuale integra il pulsante **Ascolta** (`ttsManager`), le pillole delle azioni eseguite con CTA dirette e la card delle fonti ufficiali.
6. **Debug Drawer (`AgentDebugDrawer`)**: sempre accessibile tramite **`Ctrl+Shift+D`** per ispezionare eventi Live API e Agente Testuale, Client Tools, snapshot `getAgentContext()` e log.

---

## 5. Regole per future modifiche (per sviluppatori e agenti AI)

1. **Single Source of Truth**: tutto lo stato mutabile dell’app deve vivere in `src/context/AppStateContext.tsx`. Non duplicare stato di dominio o logica di business dentro `src/pages/` o `src/components/`.
2. **Tipi centralizzati**: ogni nuovo tipo condiviso va aggiunto in `src/types/app.ts` (evitare definizioni inline sparse).
3. **Parità UI ↔ Agent Tools**: ogni nuova azione utente aggiunta in `AppStateContext` deve essere esposta anche come tool in `src/agent/tools.ts` con `description`, schema `parameters`, `sampleArgs` e ritorno `{ ok, message, data? }`.
4. **Aggiornare `contextSnapshot.ts`**: se viene introdotto un nuovo filtro, modale o elenco visibile rilevante per l’assistente vocale, aggiungerlo in `getAgentContext()` mantenendo il JSON compatto.
5. **Verifica obbligatoria**: dopo ogni modifica eseguire sempre `npm run build` (`tsc -b && vite build`) per garantire assenza di errori TypeScript e di import.

---

## 6. Aggiornamenti Post-Valutazione Euristica & Feedback Docente

1. **Pipeline AI Documentale a 2 Stadi (`api/analyze-document.ts` + `src/agent/documentAnalyzer.ts`)**:
   - **Stage 1 (`gemini-decision-2` via `api_version: 'v1beta'`)**: screening rapido su leggibilità (`is_readable`), difetti di scansione/OCR, presenza di tabelle, dati mancanti/anomali, scadenze/clausole critiche e categoria del documento.
   - **Stage 2 (estrazione multimodale completa)**: trascrizione integrale con marcatori `[PAGINA N]`, intestazioni di sezione, **tabelle Markdown fedeli**, `expiryLabel` specifico e lista `scanReport.issues`. Include compressione client-side `<canvas>` per immagini > 1,4 MB, limite 3,5 MB e timeout 25 s.
2. **Editing Diretto & Verifica In-Context (`DocumentPreviewModal.tsx` + `ChatDocumentDiffPanel.tsx`)**:
   - Modifica deterministica diretta di titolo, categoria, tipo/data scadenza, immobile, **Riepilogo AI**, passaggio chiave e testo completo (con Undo 5 s).
   - Quando House modifica un documento, la chat mostra un **diff visuale inline (`Prima → Dopo`)** con **`Ripristina prima`** e **`Verifica a fianco`** (pannello split-view affiancato senza cambiare scheda né perdere contesto).
3. **Affidabilità Chat, Fonti & Continuità (`ChatFlowPage.tsx`, `ChatHistoryPage.tsx`, `textAgent.ts`)**:
   - Isolamento stretto delle **Fonti** attive (rispetta il selettore attiva/escludi e non usa mai altri file dell’Archivio al posto di un allegato illeggibile).
   - Citazioni cliccabili (`Documento · Pag. N · Sezione`), stato onesto sulle pillole azione (`success` / `warning` / `error`), messaggi di errore chiari con pulsante **`Riprova`**, modifica/rigenera ed elimina messaggio utente.
   - Proposte Calendario di House con card inline **`Conferma`** / **`Annulla`**.
   - Cronologia chat persistita in `localStorage` (`homedoc_chat_state_v1`) con **ricerca**, **rinomina inline** ed **eliminazione 1 clic + Annulla**.
4. **Calendario, Archivio & Coerenza UX (`CalendarPage.tsx`, `NewEventModal.tsx`, `LibraryPage.tsx`, `ShareDocumentModal.tsx`)**:
   - Formato **24 ore** e date italiane estese in tutta l’app; etichette italiane coerenti (**`Fonti`**, **`Riepilogo AI`**, **`Documento completo`**).
   - Clic su evento in *"In programma"* → navigazione al giorno + evidenziazione + apertura **sola lettura** (con pulsante `Modifica`).
   - Validazione `endTime > startTime`, date ISO reali (`isValidIsoDate`), campi obbligatori `*`, switch accessibile per *"Tutto il giorno"*, eventi ricorrenti **`Ripeti`** (`weekly` / `monthly` / `yearly`).
   - Filtro rapido **`Preferiti`** in Archivio, ricerca globale estesa a cartelle e documenti, `Esc` gestito a layer (capture-phase in `ShareDocumentModal`), `HoldToDeleteButton` con hold 3 s via pointer + conferma 2 step via tastiera e `UndoToast` 5 s (pausa hover/focus e `Ctrl+Z`).
   - Profilo **Chiara Conti** nella barra superiore con riepilogo dei 2 immobili (**Via dei Colli 27, Bologna** e **Via Antonio Gramsci 114, Milano**) e pulsante **`Ripristina dati demo`** per azzerare `localStorage` e IndexedDB.
5. **Nuova Pagina Chat Split-View 50/50, Titolo Modificabile, `Fonti` Laterale & Lettore PDF (`ChatFlowPage.tsx`, `PdfReaderEditor.tsx`)**:
   - **Titolo modificabile inline:** cliccando il nome della chat a sinistra si rinomina direttamente la sessione (`renameActiveChatSession`, persistito in `customChatTitles` + sincronizzato con Cronologia e barra schede).
   - **Split-view automatico 50/50:** discutendo un documento PDF in chat (o cliccando una citazione / fonte PDF su viewport ≥ 1024px), la pagina si divide a metà: **editor/lettore PDF a sinistra**, **conversazione e `PromptBar` centrati a destra**. Include un pannello **`Dati & Modifiche`** (`ChatDocumentDiffPanel`) richiamabile dal diff inline.
   - **Lettore PDF, Evidenziatore & Note Sticky (`PdfReaderEditor.tsx`, basato su `pdfjs-dist`):** disponibile esclusivamente per file PDF (con worker locale bundled offline via `?url`), supporta zoom, selezione testo nativa + barra colori flottante, strumento **`Evidenzia`** a trascinamento libero e **`Nota sticky`** cliccabile in qualsiasi punto della pagina con card apribile/leggibile/modificabile. Persistenza automatica in `localStorage` (`homedoc_pdf_annotations_v1`) e riutilizzo in `DocumentPreviewModal`.
   - **Finestra `Fonti` compatta laterale:** sostituisce la sidebar fissa con un pulsante compatto nell’header (`Fonti X/Y`) che apre un drawer laterale a scomparsa da destra (chiusura con `Esc`, `X` o clic esterno).
