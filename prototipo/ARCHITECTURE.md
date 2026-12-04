# ARCHITECTURE.md — HomeDoc AI-Ready Web App

Guida architetturale per sviluppatori e agenti AI che mantengono o estendono questo prototipo React + TypeScript, predisposto per **Client Tool Calling** da parte di un assistente vocale agentico.

---

## 1. Struttura delle cartelle

```text
├── index.html                        # Entry HTML + Google Fonts (Inter, Pacifico, Merriweather, Caveat)
├── vite.config.ts                    # Vite + React + @tailwindcss/vite
├── public/
│   └── documents/                    # PDF reali serviti staticamente (affitto, bolletta luce, manutenzione caldaia)
├── api/
│   └── chat.ts                       # Vercel Serverless Function per agente testuale (usa GEMINI_API_KEY server-side)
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
    │   ├── textAgent.ts              # Agente testuale unificato (scope classifier, Gemini, grounding ufficiale, tools)
    │   ├── contextSnapshot.ts        # getAgentContext(state): snapshot JSON compatto per LLM
    │   ├── documentAnalyzer.ts       # Estrazione metadati + analisi opzionale Gemini su file caricati
    │   ├── printDocument.ts          # Stampa reale PDF/immagini/TXT o layout HTML formattato via iframe
    │   ├── calendarUtils.ts          # Formattazione AM-PM, palette colori, contrasto automatico, calcoli settimana/mese
    │   └── tools.ts                  # createAgentTools(): registro centralizzato dei Client Tools
    ├── components/
    │   ├── AppShell.tsx              # Layout principale + modali globali + VoiceCaptionsOverlay + DebugDrawer
    │   ├── ChromeTabBar.tsx          # Tab bar stile Google Chrome (curve concave, shrink, D&D, Alt+T/W)
    │   ├── ChatInputBar.tsx          # Barra flottante "Ask anything..." per le schermate chat interne
    │   ├── PromptBar.tsx             # Barra comandi condivisa Home/Chat/Calendario (max 5 righe, popover + verso l'alto, allegati multipli, dettatura STT verde, stop neutro in elaborazione AI)
    │   ├── FloatingHousePrompt.tsx   # Pillola "House" (Pacifico) in basso in Calendario e Archivio che si espande su hover-intent (300ms) in PromptBar con persistenza durante la scrittura
    │   ├── VoiceCaptionsOverlay.tsx  # Barra sottotitoli live (Captions), stato HCI e chip suggeriti contestuali
    │   ├── DocumentPreviewModal.tsx  # Modale dettaglio documento (Overview + Documento completo, barra superiore Ascolta/Condividi/Stampa)
    │   ├── DocumentTypeIcon.tsx      # Iconografia tipo file (Contratti/Legali con sigillo, Documenti d'Identità, Generici stile Docs)
    │   ├── HomeUploadModal.tsx       # Modale riepilogo upload dalla Home con scelta cartella destinazione (default Archivio) e creazione rapida cartella
    │   ├── FolderModals.tsx          # Modali CRUD cartelle (Crea, Rinomina, Sposta albero, Elimina)
    │   ├── ShareDocumentModal.tsx    # Condivisione link, invito email e Web Share API
    │   ├── NewEventModal.tsx         # Scheda creazione/modifica evento (colori, AM-PM con memoria, allegati, conferma scarto)
    │   ├── FilePickerModal.tsx       # Esplora file dimostrativo + selezione file reale
    │   ├── FileDropZone.tsx          # Dropzone riutilizzabile drag & drop + selettore file (.pdf, img, .txt)
    │   ├── GlobalDropOverlay.tsx     # Listener dragover/drop globale (isolato dal D&D interno archivio/tab)
    │   ├── ToastContainer.tsx        # Notifiche toast globali per azioni in-page (UI e tool vocali)
    │   ├── UndoToast.tsx             # Toast Undo globale in basso a sinistra (5s con barra decrescente) per documenti, cartelle ricorsive ed eventi calendario
    │   ├── HoldToDeleteButton.tsx    # Pulsante distruttivo con pressione prolungata 3 secondi e barra di riempimento progressiva
    │   └── AgentDebugDrawer.tsx      # Pannello debug (Ctrl+Shift+D): Context JSON, Tools, Log
    └── pages/
        ├── HomePage.tsx              # Homepage Housedoc centrata (intestazione, 3 pulsanti rapidi, HomePromptBar a ~3/4)
        ├── LibraryPage.tsx           # Archivio a 5 livelli (Breadcrumb, Controlli, Ricerca centrata, Cartelle compatte, Documenti con stella e barra contestuale)
        ├── CalendarPage.tsx          # Calendario Settimana (scroll 8 AM) / Mese + sidebar "In programma" virtualizzata
        ├── ChatFlowPage.tsx          # Percorsi chat AI con PromptBar unificata, 2 icone in alto a destra (Nuova chat, Cronologia chat) e sidebar Sources con accumulo e salvataggio + da PC
        ├── ChatHistoryPage.tsx       # Schermata dedicata Cronologia chat (/chat/cronologia) con container centrale scorrevole su più righe
        ├── UploadPage.tsx            # Flusso caricamento + scelta OCR + verifica/correzione manuale
        ├── VoiceChatPage.tsx         # Chat vocale (ascolto, risposta "In breve", riproduzione)
        └── VoiceLivePage.tsx         # Schermata dedicata modalità vocale espansa (/voce-live) reattiva a micVolume
```

---

## 2. Mappa delle rotte

| Rotta | Pagina | Scopo |
| :--- | :--- | :--- |
| `/` | `HomePage` | Homepage Housedoc con intestazione, 3 pulsanti rapidi (Calendario, Archivio, Upload) e `HomePromptBar` a ~3/4 |
| `/library` | `LibraryPage` | Archivio documenti a 5 livelli (breadcrumb, ordinamento/upload/nuova cartella, ricerca centrata, cartelle compatte, documenti con preferiti e selezione multipla) |
| `/calendario` | `CalendarPage` | Vista mensile navigabile, agenda laterale e creazione/eliminazione eventi |
| `/carica` | `UploadPage` | Caricamento JPEG/PDF, scelta OCR, verifica parole incerte e correzione manuale |
| `/chat/capire-contratto` | `ChatFlowPage` | Analisi clausole contratto con sidebar `Source` |
| `/chat/trovare-informazione` | `ChatFlowPage` | Domande sui documenti con card estratto evidenziato e pulsante `Open file` |
| `/chat/verificare-documenti` | `ChatFlowPage` | Verifica incrociata documenti subentro (Matteo Rossi / Luca Bianchi) + riverifica |
| `/chat/cronologia` | `ChatHistoryPage` | Schermata dedicata alla cronologia delle chat con container centrale scorrevole e riapertura conversazioni con relative sources |
| `/voce` | `VoiceChatPage` | Interfaccia vocale (`Parla, ti ascolto`, risposta con card `In breve`, riproduzione) |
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
Ogni tool rispetta il contratto `AgentToolDefinition` (`name`, `description`, `parameters`, `sampleArgs`, `execute`) e restituisce sempre `{ ok: boolean; message: string; data?: unknown }`.

| Tool Name | Parametri principali | Descrizione |
| :--- | :--- | :--- |
| `get_current_screen_info` | *(nessuno)* | Restituisce lo snapshot dettagliato di dove si trova l’utente e cosa è mostrato a schermo |
| `get_calendar_events` | `date?` (`YYYY-MM-DD`), `range?` (`today` \| `tomorrow` \| `week` \| `all`) | Legge gli eventi e le scadenze dal Calendario (default: oggi) |
| `open_last_uploaded_document` | *(nessuno)* | Apre nella modale di anteprima l’ultimo documento caricato via drag & drop / PC |
| `get_document_summary` | `documentId?` (ID, nome o `"latest"`) | Legge titolo, categoria, scadenza, riassunto e testo estratto di un documento |
| `navigate_to_page` | `path` (enum rotte) | Naviga verso una schermata aggiornando la scheda attiva |
| `open_new_tab` | `route?` (default `"/"`) | Apre una nuova scheda (default Home) e la seleziona come attiva |
| `switch_tab` | `tabId` (ID o titolo) | Passa a una scheda già aperta nella tab bar |
| `close_tab` | `tabId?` (default attiva) | Chiude una scheda (o la scheda attiva se omesso) |
| `search_documents` | `query` | Imposta la ricerca in Libreria e apre `/library` |
| `filter_documents_by_folder` | `folderId` (nullable) | Filtra la Libreria per cartella o azzera il filtro |
| `open_document` | `documentId` | Apre la modale di anteprima di un documento (per ID o nome parziale) |
| `close_document` | *(nessuno)* | Chiude la modale di anteprima documento |
| `toggle_favorite_document` | `documentId` | Aggiunge o rimuove un documento dai Preferiti |
| `send_chat_message` | `flowId`, `text` | Invia una domanda in un percorso chat AI e apre quella schermata |
| `toggle_source_document` | `flowId`, `documentId` | Attiva/disattiva un documento nella sidebar `Source` |
| `upload_corrected_subentro` | *(nessuno)* | Carica `Allegati_Luca_Bianchi_CORRETTI.pdf` e avvia la riverifica |
| `change_calendar_month` | `direction` (`previous` \| `next` \| `today`) | Cambia mese nel Calendario o torna a Oggi |
| `change_calendar_view` | `view` (`week` \| `month`) | Cambia la vista del Calendario tra Settimana e Mese |
| `open_new_event_modal` | `type?`, `date?` | Apre la modale Nuovo evento (Appuntamento o Scadenza) |
| `create_calendar_event` | `title`, `date`, `type`, `time?`, `location?`, `linkedPractice?`, `reminder?` | Crea direttamente un nuovo evento nel Calendario |
| `delete_calendar_event` | `eventId` | Elimina un evento dal Calendario |
| `select_upload_file` | `name`, `format?`, `size?` | Seleziona un file in `/carica` e passa allo step scelta OCR |
| `choose_upload_ocr_mode` | `mode` (`with_ocr` \| `without_ocr`) | Avvia la scansione OCR o il caricamento diretto senza OCR |
| `confirm_ocr_issue` | `issueId` | Conferma la parola proposta dall’OCR per un elemento incerto |
| `correct_ocr_issue` | `issueId`, `correctedText` | Salva una correzione manuale per un elemento OCR |
| `complete_ocr_upload` | *(nessuno)* | Conferma il checkbox e completa il caricamento OCR in libreria |
| `ask_voice_assistant` | `question` | Invia una domanda vocale alla vista `/voce` |
| `toggle_voice_playback` | *(nessuno)* | Avvia o mette in pausa la lettura audio della risposta in `/voce` |
| `set_agent_status` | `status` (`idle` \| `listening` \| `thinking` \| `acting` \| `speaking`) | Aggiorna lo stato visivo dell’agente |
| `create_folder` | `name`, `parentId?`, `color?` | Crea una nuova cartella nell’Archivio (root o sottocartella) |
| `move_archive_item` | `itemType` (`document` \| `folder`), `itemId`, `targetFolderId?` | Sposta un documento o una cartella in un’altra cartella (con protezione anti-ciclo) |
| `sort_archive` | `sortBy` (`archivedAt` \| `expirationDate` \| `name`), `order?` (`asc` \| `desc`) | Ordina l’Archivio mantenendo le cartelle prima dei documenti e scadenze nulle in fondo |
| `share_document` | `documentId` | Apre la modale di condivisione per un documento |
| `print_document` | `documentId` | Avvia la stampa di un documento tramite finestra di stampa del browser |
| `create_document_note` | `name`, `content` | Salva un riepilogo o nota testuale generata dall’AI come documento `.txt` nell’Archivio |

---

## 4. Integrazione Vocale Unificata (`VoiceAgentContext` + `ttsManager`)

### Architettura vocale e Text-to-Speech
1. **`VoiceAgentProvider` (`src/context/VoiceAgentContext.tsx`)**: avvolge l’intera app in `App.tsx` ed espone un unico stato globale: `agentStatus`, `isConnected`, `isSpeaking`, `isTtsSpeaking`, `ttsSourceId`, `micVolume` (`0..1` calcolato in tempo reale con `AnalyserNode` in `AudioManager`), `liveTranscript` (`user`, `assistant`, `actionLabel`), `startVoiceSession()`, `stopVoiceSession()`, `toggleVoiceSession()`, `interruptAgent()`, `speakText()`, `stopSpeaking()` e `sendPromptToVoice()`.
2. **Text-to-Speech italiano (`src/agent/ttsManager.ts`)**: usa `window.speechSynthesis` selezionando automaticamente la migliore voce `it-IT` (preferendo voci Google/Natural su Chrome). Garantisce **esclusione reciproca** con la coda audio Live API: avviare il TTS ferma subito la Live API e viceversa; dire `"House"` o cliccare Stop cancella entrambi. Funge anche da **fallback automatico** (insieme alla Web Speech Recognition locale) se la Live API non è raggiungibile o manca la API key.
3. **Feedback HCI (`VoiceCaptionsOverlay.tsx`)**: sostituisce il vecchio badge flottante ridondante con una barra sottotitoli live non invasiva (attivabile/nascondibile), micro-barre animate dal `micVolume` reale, etichette trasparenti di stato/azione (`Sto ordinando l'archivio...`, `Dì «House» o clicca per fermare`) e chip contestuali cliccabili per la schermata corrente.
4. **Gating microfono, Stop-word `"House"` e politica solo Italiano**: invariati — `ActivityHandling.NO_INTERRUPTION`, gating PCM lato client mentre parla, interruzione solo con `"House"` o clic manuale, risposta sempre ed esclusivamente in italiano.
5. **Agente Testuale Unificato (`src/agent/textAgent.ts` + `api/chat.ts`)**: integrato nella stessa architettura Single Source of Truth:
   - Usa `getAgentContext(state)` + tutti i Client Tools condivisi di `src/agent/tools.ts` (registrando chiamate in `toolHistory`, Toast ed eventi `'text'`/`'tool'` in `AgentDebugDrawer`).
   - Include il classificatore preventivo di ambito (`classifyPromptScope`), coda sequenziale per chat parallele, ricerca Google grounding filtrata su fonti ufficiali italiane (`.gov.it`, `normattiva.it`, `agenziaentrate.gov.it`, `.europa.eu`), fallback automatico su 429 e modalità locale offline se manca la chiave.
   - In produzione (Vercel) chiama `/api/chat` con `process.env.GEMINI_API_KEY` lato server; su `localhost` (`vite dev`) effettua fallback automatico su `import.meta.env.VITE_GEMINI_API_KEY`.
   - **Sinergia Testo + Voce:** l’invio di un messaggio testuale in `ChatInputBar` interrompe pulitamente l’eventuale audio vocale/TTS in corso (`interruptAgent()`), e ogni risposta testuale integra il pulsante **Ascolta** (`ttsManager`), le pillole delle azioni eseguite con CTA dirette e la card delle fonti ufficiali.
6. **Debug Drawer (`AgentDebugDrawer`)**: sempre accessibile tramite **`Ctrl+Shift+D`** per ispezionare eventi Live API e Agente Testuale, Client Tools, snapshot `getAgentContext()` e log.

---

## 5. Regole per future modifiche (per sviluppatori e agenti AI)

1. **Single Source of Truth**: tutto lo stato mutabile dell’app deve vivere in `src/context/AppStateContext.tsx`. Non duplicare stato di dominio o logica di business dentro `src/pages/` o `src/components/`.
2. **Tipi centralizzati**: ogni nuovo tipo condiviso va aggiunto in `src/types/app.ts` (evitare definizioni inline sparse).
3. **Parità UI ↔ Agent Tools**: ogni nuova azione utente aggiunta in `AppStateContext` deve essere esposta anche come tool in `src/agent/tools.ts` con `description`, schema `parameters`, `sampleArgs` e ritorno `{ ok, message, data? }`.
4. **Aggiornare `contextSnapshot.ts`**: se viene introdotto un nuovo filtro, modale o elenco visibile rilevante per l’assistente vocale, aggiungerlo in `getAgentContext()` mantenendo il JSON compatto.
5. **Verifica obbligatoria**: dopo ogni modifica eseguire sempre `npm run build` (`tsc -b && vite build`) per garantire assenza di errori TypeScript e di import.
