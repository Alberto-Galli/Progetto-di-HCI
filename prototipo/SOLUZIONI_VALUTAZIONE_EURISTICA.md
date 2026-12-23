# Soluzioni alla Valutazione Euristica & Nuova Pipeline AI Documentale — House DOC

Documento di analisi tecnica e proposte mirate per risolvere **tutti i 21 problemi** individuati nella *Valutazione euristica di gruppo (Gruppo SIMPLE)*, integrando la **prima scannerizzazione automatica con Google AI Studio (`gemini-decision-2`)** e l'**estrazione multimodale completa con supporto tabelle**.

---

## Sintesi esecutiva

- **Violazioni analizzate:** 21 / 21 (1 di gravità 4, 7 di gravità 3, 9 di gravità 2, 4 di gravità 1).
- **Causa radice dei problemi più gravi (Problemi 1, 2, 3 + lettura tabelle):**
  1. Il file serverless `api/analyze-document.ts` è attualmente **vuoto (0 byte)**, quindi in produzione su Vercel la chiamata fallisce sempre e ricade sul fallback locale.
  2. `src/agent/documentAnalyzer.ts` chiede al modello solo `{ title, category, summary, expiryDate }` e **scarta interamente il testo estratto e le tabelle** (`extractedText: fallback.extractedText`, che per PDF e immagini è `undefined`).
  3. Di conseguenza, la chat riceve solo una stringa generica (`"Documento PDF caricato dal dispositivo locale"`), portando House a dichiarare il file vuoto (Problema 3) oppure a rispondere usando un altro documento dell'Archivio (Problema 2).

---

## Parte I — Nuova Pipeline Documentale a 2 Stadi (Gemini Decision 2 + Estrazione Tabelle)

```mermaid
flowchart LR
    A[Upload / Allegato<br/>PDF, Immagine, TXT] --> B{Immagine grande?}
    B -- Sì --> C[Compressione client<br/>Canvas JPEG ≤ 1.8 MB]
    B -- No --> D{Dimensione ≤ 3.5 MB?}
    C --> D
    D -- No --> E[Avviso chiaro utente:<br/>file troppo grande + suggerimenti]
    D -- Sì --> F[Stage 1: Gemini Decision 2<br/>ai.decisions.create v1beta<br/>~150–200 ms · 0 output token]
    F --> G{Leggibile?}
    G -- No --> H[Blocco trasparente:<br/>badge errore + guida rimedio<br/>MAI fallback su altri file]
    G -- Sì --> I[Stage 2: Estrazione Multimodale<br/>Page-by-Page + Tabelle Markdown<br/>+ Anomalie/Scadenze]
    I --> J[Salvataggio strutturato:<br/>extractedText con PAGINA N,<br/>tabelle Markdown, scanReport]
```

### Stage 1 — Screening rapido con `gemini-decision-2` (Google AI Studio Decisions API)
Eseguito lato server in `api/analyze-document.ts` (con fallback locale via `VITE_GEMINI_API_KEY`) usando `@google/genai` (`apiVersion: 'v1beta'`, `ai.decisions.create`, modello `gemini-decision-2`):
- **Latenza ~150–200 ms, costo output \$0.00**, valutazione nativa su PDF/immagini senza pre-OCR.
- Domande strutturate (`noul` / `choice`) eseguite in un'unica chiamata:
  1. `is_readable` (`noul`): il documento è leggibile (non vuoto, non corrotto, non gravemente sfocato)?
  2. `has_layout_or_scan_issues` (`noul`): ci sono pagine tagliate, capovolte, coperte o testo illeggibile/OCR incerto?
  3. `has_tables` (`noul`): il documento contiene tabelle, griglie tariffarie o layout multicolonna?
  4. `has_missing_or_anomalous_data` (`noul`): mancano firme, date, dati anagrafici obbligatori o ci sono importi/date incoerenti?
  5. `has_urgent_deadline_or_critical_clause` (`noul`): sono presenti scadenze imminenti/passate o clausole/penali critiche?
  6. `document_category` (`choice`): `contratto_locazione` | `bolletta_utenza` | `manutenzione` | `polizza_assicurazione` | `documento_identita` | `fiscale_tributi` | `altro`.

### Stage 2 — Estrazione multimodale completa page-by-page + tabelle Markdown
- **Attivato solo se `is_readable` supera la soglia di confidenza** (altrimenti il documento viene marcato `status: 'error'` / `readStatus: 'unreadable'` con messaggio esplicito all'utente).
- Invia il PDF/immagine nativo (`inlineData`) al modello multimodale Gemini con timeout esteso a **25 secondi** e prompt dedicato che impone:
  - **Marcatura esplicita delle pagine** (`[PAGINA 1]`, `[PAGINA 2]`, ...) e dei titoli di sezione/articolo (`Art. 4`, `Dettaglio importi`, ecc.).
  - **Trascrizione fedele di tutte le tabelle in formato Markdown** (`| Voce | Consumo | Importo | ...`), preservando ogni riga, colonna, subtotale, totale, codice POD/PDR, IBAN, codice PagoPA e nota a piè di pagina.
  - Estrazione di `expiryDate` **e** `expiryLabel` (es. `"Scadenza pagamento"`, `"Fine prima durata contratto"`, `"Prossima revisione caldaia"` — risolve il Problema 17).
  - Estrazione dei **problemi concreti rilevati** (`scanIssues[]`: tipo, gravità, descrizione in italiano, pagina di riferimento) quando Stage 1 segnala anomalie.
- In chat, `textAgent.ts` riceve l'intero testo strutturato con tabelle Markdown e marcatori `[PAGINA N]`, eliminando la perdita di dati nelle tabelle e garantendo citazioni esatte e ripetibili.

---

## Parte II — Soluzioni mirate ai 21 problemi della Valutazione Euristica

### Area A — Affidabilità delle risposte AI, Lettura Documenti e Fonti (H1, H7, H9)

| # | Problema (Euristica · Gravità) | Causa nel codice attuale | Soluzione mirata |
| :--- | :--- | :--- | :--- |
| **1** | **Fonti delle risposte mancanti o incoerenti** (H1 · Sev 3) | `textAgent.ts` non impone citazioni strutturate per documento/pagina/sezione e `extractedText` non contiene marcatori di pagina. | 1) Aggiungere marcatori `[PAGINA N]` + sezioni nei documenti mock e in Stage 2.<br>2) Restituire `citations: DocumentCitation[]` (`docId`, `docName`, `page`, `section`) in ogni risposta basata su documenti.<br>3) Mostrare sempre un riquadro **Fonti citate** coerente sotto la risposta e allineare automaticamente il pannello **Fonti** a destra. |
| **2** | **Se l'allegato non si legge, House usa un altro documento senza dirlo** (H1 · Sev 3) | Quando `extractedText` è vuoto, `buildTextSystemInstruction` include comunque `otherArchiveDocs` e il modello pesca un altro contratto (es. Via Gramsci 114 invece di Via San Gregorio 19). | 1) Se un documento allegato ha `readStatus === 'unreadable'` o `extractedText` vuoto, **bloccare l'uso silenzioso di altri file**.<br>2) Rispondere esplicitamente: *"Non sono riuscito a leggere il contenuto di «NomeFile.pdf»..."* con cause e azioni (ricarica file più nitido / formato supportato) e chiedere conferma prima di consultare altri documenti dell'Archivio.<br>3) Quando esistono fonti attive in chat, isolare rigidamente il contesto solo a quelle fonti (non esporre altri file dell'Archivio salvo richiesta esplicita). |
| **3** | **Bolletta caricata non letta ed errore non chiaro (spunta verde su "Nessun documento trovato")** (H1 · Sev 4 — **Critico**) | `api/analyze-document.ts` vuoto + `documentAnalyzer.ts` senza estrazione testo/tabelle + pillole `executedActions` renderizzate sempre con spunta verde `Check` anche quando `ok: false`. | 1) Implementare `/api/analyze-document.ts` con la pipeline a 2 stadi (`gemini-decision-2` + estrazione completa con tabelle Markdown).<br>2) Aggiungere campo `status: 'success' \| 'warning' \| 'error'` alle pillole `ExecutedActionPill`: usare icona **AlertTriangle / XCircle** ambra o rossa quando la lettura fallisce o non trova documenti (mai spunta verde su errori).<br>3) Mostrare in Chat e Anteprima un banner di stato lettura chiaro per ogni allegato con esito Decision 2. |
| **4** | **I selettori in Sources non hanno effetto** (H1 · Sev 3) | `toggleChatSource` aggiorna `isActive`, ma `sendChatMessage` passa all'agente tutti gli ID o ricade sull'intero Archivio quando le fonti attive sono 0. | 1) Passare a `runTextAgent` **esclusivamente** le fonti con `isActive === true`.<br>2) Distinguere il caso *"nessuna fonte mai aggiunta"* (può consultare l'Archivio) dal caso *"fonti presenti ma tutte disattivate"* (escludere i documenti disattivati e mostrare un badge `"Fonti disattivate"`).<br>3) Rendere evidente visivamente lo stato attivo/escluso (opacità ridotta + etichetta `Escluso` quando deselezionato). |
| **5** | **I riferimenti ai documenti non sono cliccabili** (H7 · Sev 1) | Il badge `sourceBadge` sotto la risposta AI in `ChatFlowPage.tsx` è un semplice `<span>` statico. | Trasformare ogni citazione sotto la risposta AI in un **pulsante/chip cliccabile** (`Documento · Pag. X · Sezione`) che apre direttamente `DocumentPreviewModal` posizionato su quel documento (e relativo estratto/pagina). |
| **6** | **Messaggio di errore tecnico per sviluppatori e senza "Riprova"** (H9 · Sev 3) | `textAgent.ts` espone stringhe grezze (`GEMINI_API_KEY non configurata`, codici HTTP) e `ChatMessage` non ha stato `isError` / retry. | 1) Mappare tutti gli errori API/rete in messaggi chiari in italiano per l'utente finale (es. *"Al momento non riesco a raggiungere il servizio di analisi. Controlla la connessione o riprova tra qualche secondo."*).<br>2) Aggiungere `isError?: boolean` e `retryPayload` al messaggio AI con pulsante primario **`Riprova`** che reinvia automaticamente l'ultimo turno senza riscriverlo. |

---

### Area B — Controllo Utente in Chat, Continuità e Cronologia (H3, H9)

| # | Problema (Euristica · Gravità) | Causa nel codice attuale | Soluzione mirata |
| :--- | :--- | :--- | :--- |
| **7** | **Non si può modificare un messaggio inviato** (H9 · Sev 2) | I messaggi utente in `ChatFlowPage.tsx` non offrono azioni di modifica o eliminazione. | Aggiungere controlli discreti al passaggio/focus su ogni messaggio utente: **Modifica** (apre textarea inline, tronca le risposte successive e rigenera la risposta AI aggiornata) ed **Elimina** (rimuove il turno e la relativa risposta con opzione Annulla). |
| **8** | **Le modifiche di House al calendario non si confermano né si annullano** (H3 · Sev 2) | Il tool `create_calendar_event` / `update_calendar_event` esegue subito il salvataggio senza anteprima né undo in chat. | Implementare una **card inline di anteprima + Conferma / Annulla** direttamente nel messaggio di House per creazione e modifica eventi (mostrando titolo, data formattata in italiano, orario 24h, ricorrenza e allegati). Solo al clic su **`Conferma`** l'evento viene salvato (con toast `Annulla` sempre disponibile); cliccando **`Annulla`** la bozza viene scartata senza toccare il Calendario. |
| **9** | **Cambiando schermata si perde il punto in cui si era (5 sottocasi)** (H3 · Sev 3) | 1) `openNewTab` / URL sync sovrascrive titolo/rotta delle altre schede.<br>2) Il logo `H` chiama `navigateTo('/')` senza preservare la possibilità di tornare indietro in modo ovvio.<br>3) Il pulsante House in Archivio apre una chat nuova invece di riprendere quella attiva.<br>4) `chatHistory`, `chatThreads` e `chatSources` non sono salvati in `localStorage`.<br>5) Lo streaming si interrompe o perde lo stato al cambio rotta. | 1) **Schede indipendenti:** salvare `route`, `title`, `icon` e stato per `tabId` ed evitare che l'`useEffect` di sync URL sovrascriva una scheda appena aperta con `+` (che apre sempre `Home` indipendente).<br>2) **Logo Home:** mantenere correttamente la rotta precedente nello stack `tabHistoryRef` e mostrare un pulsante/toast rapido `Torna a ...` oppure assicurarsi che `Indietro` ripristini sempre la schermata precedente.<br>3) **Pulsante House in Archivio/Calendario:** se esiste una conversazione in corso, riaprire quella chat (con pulsante `Nuova chat` in alto se l'utente ne vuole una vuota).<br>4) **Persistenza `localStorage`:** salvare e ripristinare `chatHistory`, `chatThreads` e `chatSources` (escludendo solo eventuali `rawFile` binari).<br>5) **Risposte in background:** mantenere la promise di `sendChatMessage` nel provider `AppStateContext` legata a `sessionId`, così cambiando pagina e tornando dalla Cronologia la risposta arriva comunque e viene salvata nella sessione corretta. |
| **21** | **Le chat non si possono eliminare, rinominare o cercare** (H3 · Sev 2) | `ChatHistoryPage.tsx` renderizza solo una lista statica cliccabile. | Aggiungere in `ChatHistoryPage.tsx`:<br>- **Barra di ricerca** in tempo reale (cerca in titolo e messaggi).<br>- Pulsante **Rinomina** inline per modificare il titolo della conversazione.<br>- Pulsante **Elimina** (1 clic + toast **Annulla** 5s, coerente col Problema 19). |

---

### Area C — Calendario (H1, H4, H5, H7)

| # | Problema (Euristica · Gravità) | Causa nel codice attuale | Soluzione mirata |
| :--- | :--- | :--- | :--- |
| **10** | **Un evento in "In programma" non porta al suo giorno e apre subito la modifica** (H7 · Sev 2) | Cliccare un evento in `CalendarPage.tsx` chiama subito `openEditEventModal(ev.id)` senza spostare la vista calendario. | 1) Al clic su un evento in "In programma", **navigare automaticamente il calendario alla settimana/mese di quell'evento** evidenziandolo.<br>2) Aprire un **riepilogo in sola lettura** (`EventDetailPopover` / vista dettaglio in `NewEventModal`) con pulsante esplicito **`Modifica`** ed **`Elimina`**, prevenendo modifiche accidentali. |
| **11** | **Si può salvare un evento che finisce prima di iniziare** (H5 · Sev 2) | `NewEventModal.tsx` non blocca il salvataggio se `timeToMinutes(endTime) <= timeToMinutes(startTime)`. | 1) Validare `endTime > startTime` in tempo reale con messaggio di errore inline chiaro (*"L'orario di fine deve essere successivo all'orario di inizio"*) e disabilitare il salvataggio.<br>2) Quando l'utente cambia `startTime`, adeguare automaticamente `endTime` (+1 ora) se diventerebbe precedente o uguale. |
| **12** | **I campi obbligatori non sono segnalati** (H5 · Sev 2) | Nessun asterisco `*`, nessuna legenda né validazione custom visibile prima del submit. | Segnalare chiaramente i campi obbligatori (**Titolo \***, **Data \***) con asterisco rosso discreto, nota `"* Campi obbligatori"` e validazione inline personalizzata (sostituendo il tooltip nativo del browser `"Compila questo campo"`). |
| **13** | **"Tutto il giorno" non sembra disattivabile** (H1 · Sev 1) | Renderizzato come pulsante pillola verde senza affordance di interruttore. | Sostituire il pulsante con un vero **interruttore toggle (`role="switch"`)** con etichetta chiara e micro-testo di stato (*"Attivo — disattiva per scegliere gli orari"* / *"Disattivo"*). |
| **14** | **Non si possono creare eventi periodici** (H7 · Sev 2) | `CalendarEvent` e `NewEventModal` non supportano alcuna regola di ricorrenza. | 1) Aggiungere `recurrence?: { frequency: 'none' \| 'weekly' \| 'monthly' \| 'yearly'; until?: string; count?: number }` e `recurrenceGroupId?: string` a `CalendarEvent`.<br>2) Aggiungere il selettore **`Ripeti`** (`Mai`, `Ogni settimana`, `Ogni mese`, `Ogni anno`) + fine opzionale (data o numero occorrenze) in `NewEventModal`.<br>3) Esporre il parametro `recurrence` nel tool `create_calendar_event` di House così l'assistente crea l'intera serie in un solo passaggio. |

---

### Area D — Archivio, Coerenza Eliminazione, Scorciatoie e Lingua (H1, H2, H4, H7)

| # | Problema (Euristica · Gravità) | Causa nel codice attuale | Soluzione mirata |
| :--- | :--- | :--- | :--- |
| **15** | **Scorciatoie da tastiera incoerenti (`Canc` ed `Esc`)** (H4 · Sev 2) | `NewEventModal` associa `Canc` ad Annulla in creazione e ad Elimina in modifica, non gestisce `Esc`; `ShareDocumentModal` non intercetta `Esc`, che cade sul listener di `DocumentPreviewModal` sottostante. | 1) Standardizzare **`Esc`** per chiudere sempre e solo la modale più in alto (usando uno stack/guardia: se `ShareDocumentModal` è aperta, intercetta `Esc` e fa `stopImmediatePropagation()`, non chiudendo `DocumentPreviewModal`).<br>2) Rimuovere `Canc` come scorciatoia per chiudere/annullare una modale.<br>3) Aggiungere gestione coerente di `Esc` anche in `NewEventModal` e `FolderModals`. |
| **16** | **I preferiti non si ritrovano da nessuna parte** (H7 · Sev 3) | `isFavorite` esiste su `DocumentItem`, ma `LibraryPage.tsx` non ha né filtro né vista dedicata. | Aggiungere un **filtro rapido `Preferiti` (con icona stella e contatore)** nella barra superiore dell'Archivio che filtra i documenti preferiti da tutte le cartelle (con indicazione della cartella di appartenenza su ogni card) e un'opzione di ordinamento dedicata. |
| **17** | **Non è chiaro a cosa si riferisce "Scadenza"** (H2 · Sev 1) | `DocumentItem` memorizza solo la data `expirationDate` senza una descrizione contestuale. | Aggiungere `expirationLabel?: string` a `DocumentItem` (popolato nei documenti iniziali e da Stage 2 AI, es. *"Scadenza pagamento"*, *"Fine contratto"*, *"Prossima revisione caldaia"*) e mostrarlo al posto del generico `"Scad."` sia nelle card dell'Archivio sia nell'anteprima. |
| **18** | **La ricerca resta attiva e nasconde le cartelle** (H1 · Sev 2) | `librarySearchQuery` vive in `AppStateContext` e non viene azzerato quando si esce da `/archive`. | 1) Azzerare automaticamente `librarySearchQuery` (e i filtri temporanei) al cambio schermata fuori da `/archive`.<br>2) Finché la ricerca è attiva in Archivio, mostrare un **banner compatto ben visibile** (*"Risultati per «...» · Cartelle nascoste"*) con pulsante **`Cancella ricerca`**. |
| **19** | **Eliminare funziona in tre modi diversi** (H4 · Sev 3) | 1 clic in selezione multipla Archivio, pressione prolungata 3s (`HoldToDeleteButton`) in anteprima e cartelle, modale conferma in Calendario. | Uniformare **ovunque** allo stesso schema raccomandato dalla valutazione: **1 clic → eliminazione immediata + toast `Annulla` (5 secondi)** per documenti, cartelle, eventi calendario e chat nella cronologia. Rimuovere il pattern "tieni premuto 3 secondi" e le modali di conferma ridondanti. |
| **20** | **Lingua e formati non coerenti** (H4 · Sev 1) | `calendarUtils.ts` usa `AM/PM`, le conferme mostrano date ISO (`2027-12-04`), e varie etichette UI sono in inglese (`Overview`, `Sources`, `Open file`). | 1) Convertire tutto il Calendario (`calendarUtils.ts`, `CalendarPage.tsx`, `NewEventModal.tsx`) al **formato 24 ore** (`09:00 – 10:00`, asse orario `00:00`–`23:00`).<br>2) Formattare tutte le date visibili in **italiano esteso/leggibile** (`21 dicembre 2026` o `21 dic 2026`, mai `YYYY-MM-DD` in UI o conferme).<br>3) Tradurre tutte le etichette residue in italiano: `Sources` → **`Fonti`**, `Overview` / `AI Overview` → **`Riepilogo AI`**, `Open file` → **`Apri file`**. |

---

## Parte III — Feedback del Docente (Task Difficile: Determinismo, Editing Diretto e Verifica In-Context)

Feedback ricevuto dal docente:
- *Task semplice:* OK.
- *Task medio:* OK.
- *Task difficile:*
  1. **Mancanza di editing diretto del documento:** al momento la pratica è completabile solo tramite prompting; per preservare determinismo e autonomia, l'utente deve poter eseguire modifiche semplici direttamente a mano e delegare all'AI solo gli interventi più corposi.
  2. **Perdita di contesto nella verifica delle modifiche di House:** attualmente House mostra un elenco testuale delle modifiche e un pulsante che fa cambiare scheda/finestra per aprire il documento, facendo perdere il contesto della conversazione.

| # | Esigenza (Feedback Docente) | Limite nel codice attuale | Soluzione mirata |
| :--- | :--- | :--- | :--- |
| **P1** | **Editing diretto e deterministico del documento** | `DocumentPreviewModal.tsx` è interamente in sola lettura (nessun editor per titolo, metadati, riepilogo o testo del documento). | Aggiungere la modalità **`Modifica documento`** direttamente in `DocumentPreviewModal.tsx` (e nel pannello laterale in chat):<br>- Modifica diretta di **Titolo**, **Categoria**, **Etichetta e Data di scadenza**, **Immobile/Indirizzo**, **Riepilogo AI** e **Contenuto/Testo estratto**.<br>- Pulsanti espliciti **`Salva modifiche`** e **`Annulla`** (con toast `Annulla` 5s dopo il salvataggio) e persistenza immediata su `AppStateContext` + `localStorage`. |
| **P2** | **Verifica immediata delle modifiche di House senza cambiare finestra (no perdita di contesto)** | I tool `rename_document`, `update_document_metadata`, `update_document_overview` restituiscono solo un testo + `actionLink` che apre una nuova scheda (`openActionLinkInNewTab`), allontanando l'utente dalla chat. | Introdurre una **strategia di verifica in-context a due livelli** dentro `ChatFlowPage.tsx`:<br>1. **Diff visuale inline (`Prima → Dopo`)** direttamente nella risposta di House (testo rimosso barrato in rosso morbido, testo nuovo evidenziato in verde, campo per campo) con pulsante **`Ripristina versione precedente`** per annullare in 1 clic.<br>2. **Pannello Split-View affiancato in Chat (`Apri a fianco`)**: al posto di cambiare scheda/finestra, il pulsante apre un pannello laterale destro integrato nella stessa schermata Chat che mostra il documento con le parti modificate evidenziate e permette anche l'**editing diretto** affiancato alla conversazione (mantenendo sempre la chat visibile). |

---

## Nota sul README / Documenti di test (Premessa della Valutazione)
Aggiorneremo anche la documentazione/README del prototipo chiarendo dove si trovano i documenti di test, come funzionano i 3 scenari e come la nuova pipeline AI analizza in automatico qualsiasi PDF o immagine caricata dal PC.
