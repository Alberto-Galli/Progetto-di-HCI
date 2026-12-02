# ARCHITECTURE.md — HomeDoc AI-Ready Web App

Guida architetturale per sviluppatori e agenti AI che mantengono o estendono questo prototipo React + TypeScript, predisposto per **Client Tool Calling** da parte di un assistente vocale agentico.

---

## 1. Struttura delle cartelle

```text
├── index.html                        # Entry HTML + Google Fonts (Inter, Pacifico)
├── vite.config.ts                    # Vite + React + @tailwindcss/vite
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
    │   └── AppStateContext.tsx       # Stato mutabile globale centralizzato + bridge verso agent tools
    ├── agent/
    │   ├── audioManager.ts           # Cattura microfono 16kHz (AudioWorklet) + playback 24kHz gapless
    │   ├── contextSnapshot.ts        # getAgentContext(state): snapshot JSON compatto per LLM
    │   ├── documentAnalyzer.ts       # Estrazione metadati + analisi opzionale Gemini su file caricati
    │   └── tools.ts                  # createAgentTools(): registro centralizzato dei Client Tools
    ├── hooks/
    │   └── useVoiceAgent.ts          # Client Gemini Live API (gemini-3.8-live), tool calling e sync contesto
    ├── components/
    │   ├── AppShell.tsx              # Layout principale + modali globali + overlay agente
    │   ├── ChromeTabBar.tsx          # Tab bar stile Google Chrome (curve concave, shrink, D&D, Alt+T/W)
    │   ├── ChatInputBar.tsx          # Barra flottante "Ask anything..." + voce + invio
    │   ├── DocumentPreviewModal.tsx  # Anteprima documento con clausola evidenziata
    │   ├── NewEventModal.tsx         # Modale Nuovo appuntamento / Nuova scadenza
    │   ├── FilePickerModal.tsx       # Esplora file dimostrativo + selezione file reale
    │   ├── FileDropZone.tsx          # Dropzone riutilizzabile drag & drop + selettore file (.pdf, img, .txt)
    │   ├── GlobalDropOverlay.tsx     # Listener dragover/drop globale a livello window con overlay animato
    │   ├── ToastContainer.tsx        # Notifiche toast globali per azioni in-page (UI e tool vocali)
    │   ├── AgentStatusBadge.tsx      # Pillola flottante stato agente + modalità vocale "House"
    │   └── AgentDebugDrawer.tsx      # Pannello debug (Ctrl+Shift+D): Context JSON, Tools, Log
    └── pages/
        ├── HomePage.tsx              # Dashboard con 4 percorsi, anteprima calendario e chat bar
        ├── LibraryPage.tsx           # Libreria documenti, ricerca live e filtro cartelle
        ├── CalendarPage.tsx          # Calendario mensile + sidebar "In programma"
        ├── ChatFlowPage.tsx          # Percorsi chat AI + sidebar Source
        ├── UploadPage.tsx            # Flusso caricamento + scelta OCR + verifica/correzione manuale
        └── VoiceChatPage.tsx         # Chat vocale (ascolto, risposta "In breve", riproduzione)
```

---

## 2. Mappa delle rotte

| Rotta | Pagina | Scopo |
| :--- | :--- | :--- |
| `/` | `HomePage` | Homepage con i 4 percorsi principali, anteprima calendario e barra chat |
| `/library` | `LibraryPage` | Archivio documenti (`Recents`, `Favorite`), cartelle e ricerca |
| `/calendario` | `CalendarPage` | Vista mensile navigabile, agenda laterale e creazione/eliminazione eventi |
| `/carica` | `UploadPage` | Caricamento JPEG/PDF, scelta OCR, verifica parole incerte e correzione manuale |
| `/chat/capire-contratto` | `ChatFlowPage` | Analisi clausole contratto con sidebar `Source` |
| `/chat/trovare-informazione` | `ChatFlowPage` | Domande sui documenti con card estratto evidenziato e pulsante `Open file` |
| `/chat/verificare-documenti` | `ChatFlowPage` | Verifica incrociata documenti subentro (Matteo Rossi / Luca Bianchi) + riverifica |
| `/voce` | `VoiceChatPage` | Interfaccia vocale (`Parla, ti ascolto`, risposta con card `In breve`, riproduzione) |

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
| `change_calendar_month` | `direction` (`previous` \| `next` \| `today`) | Cambia mese nel Calendario o torna a Novembre 2026 |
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

---

## 4. Integrazione Vocale Gemini Live API (`gemini-3.8-live`)

### Flusso audio, Wake/Stop-word "House" e WebSocket
1. **Modalità vocale e Wake-word `"House"`**: cliccando **Modalità vocale** in `AgentStatusBadge`, il listener locale Web Speech API entra in standby (`Di’ «House»...`). Quando viene rilevata la parola `"House"` (incluse varianti fonetiche `/\b(house|haus|aus|hause|how'?s)\b/i`), parte un segnale acustico e `useVoiceAgent()` avvia `AudioManager.startCapture()` (16 kHz PCM base64) e apre la sessione `@google/genai` `ai.live.connect()` su `gemini-3.8-live` con `Modality.AUDIO` e `realtimeInputConfig.activityHandling = NO_INTERRUPTION`.
2. **Contesto iniziale e sincronizzazione silenziosa**: all’apertura e ad ogni interazione manuale dell’utente sulla UI, `useVoiceAgent` invia lo snapshot `getAgentContext()` tramite `sendClientContent(..., turnComplete: false)` senza forzare una risposta vocale.
3. **Gating microfono e Stop-word `"House"`**: mentre l’assistente parla (`agentStatus === 'speaking'`), l’invio dei chunk PCM verso Gemini viene messo in pausa (`isMicGated = true`) così rumori ambientali o voci di sottofondo non possono mai interromperlo. Contemporaneamente il listener locale ascolta solo la stop-word `"House"`: se pronunciata, ferma subito la coda audio (`clearPlaybackQueue()`), riabilita il microfono e torna in `'listening'`.
4. **Auto-stop su silenzio e politica linguistica**: dopo 2,5 s di silenzio al termine della risposta dell’assistente (o 4,5 s senza comando iniziale), la sessione si chiude automaticamente e torna in standby `"House"`. La `systemInstruction` impone una politica rigorosa **solo Italiano** (risponde sempre ed esclusivamente in italiano naturale, anche se interpellata in altre lingue).
5. **Client Tool Calling**: alla ricezione di `toolCall.functionCalls`, `useVoiceAgent` imposta `agentStatus = 'acting'`, esegue ogni tool tramite `executeAgentTool()` (aggiornando UI e `toolHistory`), e risponde con `sendToolResponse()` includendo sia il risultato `{ ok, message, data }` sia lo snapshot aggiornato `getAgentContext()`.

### Debug & User Testing

- **Badge di stato (`AgentStatusBadge`)**: pillola flottante in basso a destra che mostra `agentStatus`, gestisce l’avvio/arresto della sessione Gemini Live, segnala l’eventuale assenza di `VITE_GEMINI_API_KEY` o errori di permesso microfono, e apre il pannello debug.
- **Debug Drawer (`AgentDebugDrawer`)**: attivabile in qualsiasi momento con **`Ctrl+Shift+D`** (o dal badge). Mostra lo stato WebSocket (`Disconnesso` / `Connessione...` / `WS Connesso` / `Errore WS`), il log in tempo reale degli eventi Live API (**Live**), i pulsanti rapidi per invocare manualmente ogni tool (**Tools**), lo snapshot `getAgentContext()` (**Context**) e lo storico chiamate (**Log**).

---

## 5. Regole per future modifiche (per sviluppatori e agenti AI)

1. **Single Source of Truth**: tutto lo stato mutabile dell’app deve vivere in `src/context/AppStateContext.tsx`. Non duplicare stato di dominio o logica di business dentro `src/pages/` o `src/components/`.
2. **Tipi centralizzati**: ogni nuovo tipo condiviso va aggiunto in `src/types/app.ts` (evitare definizioni inline sparse).
3. **Parità UI ↔ Agent Tools**: ogni nuova azione utente aggiunta in `AppStateContext` deve essere esposta anche come tool in `src/agent/tools.ts` con `description`, schema `parameters`, `sampleArgs` e ritorno `{ ok, message, data? }`.
4. **Aggiornare `contextSnapshot.ts`**: se viene introdotto un nuovo filtro, modale o elenco visibile rilevante per l’assistente vocale, aggiungerlo in `getAgentContext()` mantenendo il JSON compatto.
5. **Verifica obbligatoria**: dopo ogni modifica eseguire sempre `npm run build` (`tsc -b && vite build`) per garantire assenza di errori TypeScript e di import.
