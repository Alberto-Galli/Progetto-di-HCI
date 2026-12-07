import type {
  CalendarEvent,
  ChatFlowId,
  ChatMessage,
  ChatSourceItem,
  DocumentItem,
  FolderItem,
  OcrIssueItem,
  PendingUploadFile,
  TagItem,
  VoiceExchange,
} from '../types/app';

export const MONTH_NAMES_IT = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
] as const;

export const COLOR_PRESETS = [
  '#0f6b52',
  '#28b28d',
  '#13a10e',
  '#eab308',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
  '#0ea5e9',
  '#64748b',
] as const;

export const INITIAL_TAGS: TagItem[] = [];

export const SAMPLE_LOCAL_FILES: PendingUploadFile[] = [
  { name: 'Contratto di Locazione ad Uso Abitativo.pdf', format: 'PDF', size: '213 KB' },
  { name: 'Bolletta Energia Elettrica.pdf', format: 'PDF', size: '78 KB' },
  { name: 'Rapporto Manutenzione Caldaia.pdf', format: 'PDF', size: '85 KB' },
];

export const INITIAL_FOLDERS: FolderItem[] = [
  {
    id: 'folder-affitto',
    name: 'Affitto',
    parentId: null,
    color: '#0f6b52',
    createdAt: '2026-12-01',
  },
  {
    id: 'folder-bollette',
    name: 'Bollette',
    parentId: 'folder-affitto',
    color: '#eab308',
    createdAt: '2026-12-01',
  },
  {
    id: 'folder-manutenzione',
    name: 'Manutenzione',
    parentId: null,
    color: '#0ea5e9',
    createdAt: '2026-12-04',
  },
];

export const INITIAL_DOCUMENTS: DocumentItem[] = [
  {
    id: 'doc-contratto-locazione',
    name: 'Contratto di Locazione ad Uso Abitativo.pdf',
    format: 'PDF',
    size: '213 KB',
    folderId: 'folder-affitto',
    property: 'Via Antonio Gramsci 114, Milano',
    category: 'Contratto di locazione',
    updatedAt: '02 Dic 2026',
    archivedAt: '2026-12-02',
    expirationDate: '2030-12-31',
    expiryDate: '2030-12-31',
    tagIds: [],
    isRecent: true,
    isFavorite: true,
    ocrApplied: true,
    fileUrl: '/documents/contratto-locazione-abitativo.pdf',
    mimeType: 'application/pdf',
    excerptTitle: 'Contratto di locazione 4+4 – Via Antonio Gramsci 114, Milano',
    summary:
      'Contratto di locazione ad uso abitativo (Legge 431/1998) stipulato il 2 dicembre 2026 tra Dott. Lorenzo Ferretti (Locatore) e Sig.ra Chiara Conti (Conduttore) per l’appartamento di Via Antonio Gramsci 114, Scala B, Piano 3, Int. 12, Milano (72 mq, Classe Energetica C). Durata 4+4 anni dal 1° gennaio 2027 al 31 dicembre 2030. Canone mensile € 1.150,00 più € 150,00 di acconto spese condominiali (€ 1.300,00 totali entro il giorno 5 di ogni mese) in regime di cedolare secca. Deposito cauzionale € 3.450,00 (3 mensilità). Preavviso disdetta 6 mesi.',
    excerptBody:
      'Contratto di locazione ad uso abitativo stipulato a Milano il 2 dicembre 2026 tra Dott. Lorenzo Ferretti (Locatore) e Sig.ra Chiara Conti (Conduttore).\nImmobile: Via Antonio Gramsci n. 114, Scala B, Piano 3, Interno 12, 20162 Milano (72 mq, 4,5 vani, APE Classe C valido fino al 18/04/2034).\nDurata: 4 anni dal 1° gennaio 2027 al 31 dicembre 2030, con rinnovo automatico di ulteriori 4 anni fino al 31 dicembre 2034 (disdetta con raccomandata A/R o PEC almeno 6 mesi prima, entro il 30 giugno 2030).\nCanone e spese: € 1.150,00/mese di canone + € 150,00/mese acconto spese condominiali = € 1.300,00 entro il giorno 5 di ogni mese via bonifico SEPA (IBAN IT60 X054 2811 1010 0000 0123 456). Regime fiscale: Cedolare Secca (esente bollo e registro, nessun aggiornamento ISTAT).\nDeposito cauzionale: € 3.450,00 (3 mensilità).\nScadenze chiave: voltura luce e gas entro il 16 gennaio 2027; dichiarazione TARI entro il 31 marzo 2027; conguaglio condominiale entro il 30 aprile; revisione annuale caldaia entro il 31 ottobre.\nContatti: Amministratore Studio Amministrazioni Rossi & Associati (+39 02 00112233); Tecnico caldaia TermoService Milano S.r.l. (+39 02 00445566).',
    extractedText:
      'CONTRATTO DI LOCAZIONE AD USO ABITATIVO (Legge 431/1998). Stipulato a Milano il 2 dicembre 2026. Locatore: Dott. Lorenzo Ferretti. Conduttore: Sig.ra Chiara Conti. Immobile: Milano, Via Antonio Gramsci n. 114, Scala B, Piano 3, Interno 12, CAP 20162, 72 mq, APE n. 15146-004921/24 Classe C valido fino al 18/04/2034. Durata: 4 anni dal 1° gennaio 2027 al 31 dicembre 2030, rinnovo automatico fino al 31 dicembre 2034, preavviso 6 mesi (entro 30 giugno 2030). Canone annuo € 13.800,00 (€ 1.150,00/mese) + € 150,00/mese acconto oneri accessori = € 1.300,00 entro il giorno 5 di ogni mese su IBAN IT60 X054 2811 1010 0000 0123 456. Deposito cauzionale: € 3.450,00 (3 mensilità). Regime fiscale: Cedolare Secca (nessun aggiornamento ISTAT). Manutenzione annuale caldaia a carico del conduttore entro il 31 ottobre di ogni anno. Voltura luce e gas entro il 16 gennaio 2027. Dichiarazione TARI entro il 31 marzo 2027. Animali domestici piccola/media taglia consentiti (art. 1138 c.c.). Divieto di sublocazione e affitti brevi/B&B. Recesso anticipato conduttore con preavviso di 6 mesi. Foro competente: Milano.',
    highlightedClause:
      'Canone + spese: € 1.300,00 entro il 5 di ogni mese · Scadenza prima durata: 31/12/2030 (disdetta entro 30/06/2030) · Deposito cauzionale: € 3.450,00 · Cedolare Secca.',
    status: 'ok',
    tags: ['contratto', 'locazione', 'affitto', 'gramsci', 'canone', 'scadenza'],
  },
  {
    id: 'doc-bolletta-luce',
    name: 'Bolletta Energia Elettrica.pdf',
    format: 'PDF',
    size: '78 KB',
    folderId: 'folder-bollette',
    property: 'Via Roma 42, Milano',
    category: 'Utenze e Bollette',
    updatedAt: '01 Dic 2026',
    archivedAt: '2026-12-01',
    expirationDate: '2026-12-21',
    expiryDate: '2026-12-21',
    tagIds: [],
    isRecent: true,
    isFavorite: false,
    ocrApplied: true,
    fileUrl: '/documents/bolletta-energia-elettrica.pdf',
    mimeType: 'application/pdf',
    excerptTitle: 'Fattura Elettra Energia n. 2026/0048291 – € 118,45',
    summary:
      'Bolletta bimestrale di energia elettrica emessa da Elettra Energia S.p.A. il 01/12/2026 (periodo 01/10/2026 – 30/11/2026) intestata a Mario Rossi per Via Roma 42, Milano (POD IT001E12345678). Totale da pagare € 118,45 (€ 100,45 energia elettrica + € 18,00 canone TV) con scadenza il 21/12/2026. Consumo rilevato: 390 kWh. Pagamento tramite PagoPA o bonifico bancario (nessuna domiciliazione SEPA attiva).',
    excerptBody:
      'Fornitore: Elettra Energia S.p.A. (Mercato Libero) — Fattura n. 2026/0048291 emessa il 01/12/2026.\nPeriodo di riferimento: 01/10/2026 – 30/11/2026 (Bimestrale).\nIntestatario: Mario Rossi · Indirizzo: Via Roma 42, 20121 Milano · Codice Cliente: 904518273 · POD: IT001E12345678 · Potenza: 3,0 kW.\nImporti: Materia energia € 54,20; Trasporto e contatore € 21,85; Oneri di sistema € 9,40; Accise € 5,86; IVA 10% € 9,14; Totale energia € 100,45 + Canone TV (Ott/Nov 2026) € 18,00 = TOTALE DA PAGARE € 118,45 entro il 21/12/2026.\nConsumi effettivi teleletti: 390 kWh (F1: 125 kWh, F2: 110 kWh, F3: 155 kWh).\nPagamento: Avviso PagoPA 3010 0000 0123 4567 89 oppure Bonifico IBAN IT60 X054 2811 1010 0000 0123 456 (nessuna domiciliazione SEPA attiva). Pagamenti precedenti regolari.',
    extractedText:
      'ELETTRA ENERGIA S.p.A. Bolletta Sintetica Energia Elettrica. Numero Fattura: 2026/0048291. Data di Emissione: 01/12/2026. Periodo: 01/10/2026 - 30/11/2026 (Bimestrale). Data di Scadenza: 21/12/2026. Totale da Pagare: € 118,45 (€ 100,45 bolletta energia + € 18,00 canone TV 2 rate Ott/Nov 2026). Stato pagamenti precedenti: Regolare. Intestatario: Mario Rossi (CF RSSMRA85M15F205X), Via Roma 42, 20121 Milano. Codice Cliente: 904518273. Codice POD: IT001E12345678. Potenza impegnata: 3,0 kW / disponibile 3,3 kW. Dettaglio importi: materia energia € 54,20, trasporto e contatore € 21,85, oneri di sistema € 9,40, accise € 5,86, IVA 10% € 9,14. Consumi totali fatturati: 390 kWh (F1 125 kWh, F2 110 kWh, F3 155 kWh, lettura teleletta effettiva). Metodo pagamento: Avviso PagoPA 3010 0000 0123 4567 89 o Bonifico IBAN IT60 X054 2811 1010 0000 0123 456 (nessuna domiciliazione SEPA). Servizio Clienti: 800 000 123. Guasti 24/7: 803 500.',
    highlightedClause:
      'Totale da pagare: € 118,45 entro il 21/12/2026 · Consumo bimestrale: 390 kWh · PagoPA / Bonifico (nessuna domiciliazione SEPA).',
    status: 'ok',
    tags: ['bolletta', 'luce', 'energia elettrica', 'elettra', 'scadenza', 'pagopa'],
  },
  {
    id: 'doc-manutenzione-caldaia',
    name: 'Rapporto Manutenzione Caldaia.pdf',
    format: 'PDF',
    size: '85 KB',
    folderId: 'folder-manutenzione',
    property: 'Via Roma 42, Int. 4, Milano',
    category: 'Manutenzione impianti',
    updatedAt: '04 Dic 2026',
    archivedAt: '2026-12-04',
    expirationDate: '2027-12-04',
    expiryDate: '2027-12-04',
    tagIds: [],
    isRecent: true,
    isFavorite: false,
    ocrApplied: true,
    fileUrl: '/documents/rapporto-manutenzione-caldaia.pdf',
    mimeType: 'application/pdf',
    excerptTitle: 'Rapporto RCEE-2026-0842 – Manutenzione Caldaia Vaillant',
    summary:
      'Rapporto di controllo efficienza energetica (RCEE-2026-0842, CURIT 0014829510) eseguito il 04/12/2026 da Termoidraulica Milano S.r.l. (tecnico Luca Bianchi) sulla caldaia Vaillant ecoTEC plus VMW 26CS/1-5 in Via Roma 42, Int. 4, Milano. Esito POSITIVO (rendimento 97,8%, CO 28 ppm). Totale corrisposto € 121,00. Prossima manutenzione ordinaria entro il 04/12/2027; prossimo controllo fumi (Bollino Blu) entro il 04/12/2028.',
    excerptBody:
      'Azienda: Termoidraulica Milano S.r.l. · Rapporto n. RCEE-2026-0842 · Codice CURIT: 0014829510.\nData intervento: 04/12/2026 · Tipologia: Manutenzione ordinaria annuale + Analisi fumi (Bollino Blu).\nEsito controllo: POSITIVO — Impianto conforme e sicuro.\nScadenze future: Prossima Manutenzione Ordinaria 04/12/2027 · Prossimo Controllo Fumi (Bollino Blu) 04/12/2028.\nImpianto: Caldaia a condensazione Vaillant ecoTEC plus VMW 26CS/1-5 (24,0 kW, Gas Metano, installata 2021) presso Via Roma 42, Int. 4, Milano (Responsabile Mario Rossi).\nAnalisi combustione: Rendimento 97,8% (limite ≥ 91,0%), CO corretto 28 ppm (limite < 1.000 ppm), Temperatura fumi 62,4 °C, O2 4,8%, CO2 9,1%.\nCosti: € 85,00 manutenzione + € 25,00 analisi fumi e bollino + € 11,00 IVA 10% = € 121,00 pagati con POS (Ricevuta n. 412/2026).\nOsservazioni tecnico (Luca Bianchi): mantenere pressione a freddo tra 1,2 e 1,5 bar e prenotare prossima manutenzione entro il 04/12/2027.',
    extractedText:
      'TERMOIDRAULICA MILANO S.r.l. Rapporto di Controllo di Efficienza Energetica Tipo 1 (Manutenzione Caldaia). Numero Rapporto: RCEE-2026-0842. Codice CURIT: 0014829510. Data Intervento: 04/12/2026. Tipologia: Manutenzione ordinaria annuale + Analisi fumi (Bollino Blu). Esito Controllo: POSITIVO — Impianto conforme e sicuro. Prossima Manutenzione Ordinaria: 04/12/2027. Prossimo Controllo Fumi (Bollino): 04/12/2028. Responsabile: Mario Rossi (CF RSSMRA85M15F205X), Via Roma 42, Interno 4, 20121 Milano. Generatore: Vaillant ecoTEC plus VMW 26CS/1-5 (a condensazione), Matricola 21243800100349120001, Anno 2021, Gas Metano 24,0 kW. Verifiche tutte regolari e conformi (pressione vaso espansione 1,2 bar, tenuta gas positiva, scarico condensa pulito, libretto aggiornato). Analisi fumi: temperatura fumi 62,4 °C, O2 4,8%, CO2 9,1%, CO 28 ppm, rendimento combustione 97,8%. Costi: manutenzione € 85,00 + analisi fumi/bollino € 25,00 + IVA 10% € 11,00 = Totale € 121,00 (pagato POS, ricevuta 412/2026). Tecnico esecutore: Luca Bianchi (Patentino MI-99812). Osservazioni: mantenere pressione a freddo tra 1,2 e 1,5 bar.',
    highlightedClause:
      'Esito POSITIVO (rendimento 97,8%) · Prossima manutenzione ordinaria: 04/12/2027 · Prossimo Bollino Blu: 04/12/2028 · Pagato € 121,00.',
    status: 'ok',
    tags: ['caldaia', 'manutenzione', 'vaillant', 'bollino blu', 'termoidraulica', 'scadenza'],
  },
];

export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'ev-1',
    title: 'Manutenzione caldaia',
    shortTitle: 'Manutenzione caldaia',
    subtitle: 'Via Roma 42 · Termoidraulica Milano',
    description: 'Manutenzione ordinaria annuale e analisi fumi (Bollino Blu) caldaia Vaillant.',
    date: '2026-12-04',
    isAllDay: false,
    startTime: '11:00',
    endTime: '12:30',
    time: '11:00 AM – 12:30 PM',
    color: '#2563eb',
    location: 'Via Roma 42, Int. 4, Milano',
    attachments: [
      {
        id: 'att-1',
        name: 'Rapporto Manutenzione Caldaia.pdf',
        documentId: 'doc-manutenzione-caldaia',
        size: '85 KB',
      },
    ],
    reminder: '1 giorno prima',
    type: 'appuntamento',
  },
  {
    id: 'ev-2',
    title: 'Incontro con l’amministratore',
    shortTitle: 'Amministratore condominio',
    subtitle: 'Studio Amministrazioni Rossi & Associati',
    description: 'Confronto su regolamento condominiale e acconto spese Via Antonio Gramsci 114.',
    date: '2026-12-07',
    isAllDay: false,
    startTime: '15:00',
    endTime: '16:00',
    time: '3:00 PM – 4:00 PM',
    color: '#0f6b52',
    location: 'Via Antonio Gramsci 114, Milano',
    reminder: '1 ora prima',
    type: 'appuntamento',
  },
  {
    id: 'ev-3',
    title: 'Scadenza Bolletta Energia Elettrica',
    shortTitle: 'Bolletta Elettra Energia',
    subtitle: 'Elettra Energia · € 118,45 (PagoPA)',
    description:
      'Saldo fattura n. 2026/0048291 (periodo Ott–Nov 2026, 390 kWh) tramite PagoPA o bonifico bancario.',
    date: '2026-12-21',
    isAllDay: true,
    color: '#eab308',
    linkedPractice: 'Bollette',
    attachments: [
      {
        id: 'att-2',
        name: 'Bolletta Energia Elettrica.pdf',
        documentId: 'doc-bolletta-luce',
        size: '78 KB',
      },
    ],
    reminder: '1 giorno prima',
    type: 'scadenza',
  },
  {
    id: 'ev-4',
    title: 'Consegna chiavi locazione Gramsci 114',
    shortTitle: 'Consegna chiavi affitto',
    subtitle: 'Decorrenza contratto · Chiara Conti',
    description:
      'Consegna dei 2 mazzi di chiavi, lettura iniziale contatori e decorrenza contratto 4+4.',
    date: '2027-01-01',
    isAllDay: false,
    startTime: '10:00',
    endTime: '11:00',
    time: '10:00 AM – 11:00 AM',
    color: '#ea580c',
    location: 'Via Antonio Gramsci 114, Milano',
    attachments: [
      {
        id: 'att-3',
        name: 'Contratto di Locazione ad Uso Abitativo.pdf',
        documentId: 'doc-contratto-locazione',
        size: '213 KB',
      },
    ],
    reminder: '1 giorno prima',
    type: 'appuntamento',
  },
];

export const INITIAL_CHAT_THREADS: Record<ChatFlowId, ChatMessage[]> = {
  'capire-contratto': [],
  'trovare-informazione': [],
  'verificare-documenti': [],
};

export const INITIAL_VOICE_EXCHANGE: VoiceExchange = {
  question: 'Quando scade la bolletta della luce e quanto devo pagare?',
  answer:
    'La bolletta di Elettra Energia scade il 21 dicembre 2026 e l’importo totale da pagare è 118,45 euro, comprensivo di 18 euro di canone TV.',
  summary: [
    {
      id: 'vs-1',
      label: 'Totale da pagare: € 118,45 (consumo 390 kWh)',
      docId: 'doc-bolletta-luce',
    },
    {
      id: 'vs-2',
      label: 'Scadenza pagamento: 21 dicembre 2026',
      docId: 'doc-bolletta-luce',
    },
    {
      id: 'vs-3',
      label: 'Metodo: PagoPA o bonifico (nessuna domiciliazione SEPA)',
      docId: 'doc-bolletta-luce',
    },
  ],
};

export const INITIAL_OCR_ISSUES: OcrIssueItem[] = [
  {
    id: 'ocr-1',
    pageLabel: 'PAGINA 1 · RIGA 8',
    detectedText: 'docurnento',
    reason: 'Caratteri simili: “rn” oppure “m”',
    proposal: 'documento',
    correctedValue: 'documento',
    status: 'pending',
    contextBefore: 'Il conduttore dichiara di aver ricevuto copia del presente',
    contextAfter: 'unitamente all’attestato di prestazione energetica (APE).',
  },
  {
    id: 'ocr-2',
    pageLabel: 'PAGINA 1 · RIGA 16',
    detectedText: 'dichiarazlone',
    reason: 'Carattere confuso: “l” oppure “i”',
    proposal: 'dichiarazione',
    correctedValue: 'dichiarazione',
    status: 'pending',
    contextBefore: 'Con la sottoscrizione del presente atto, si allega la',
    contextAfter: 'di conformità degli impianti elettrico e termoidraulico.',
  },
  {
    id: 'ocr-3',
    pageLabel: 'PAGINA 1 · RIGA 24',
    detectedText: '[illeggibile]',
    reason: 'Testo troppo sfocato per una proposta',
    proposal: null,
    correctedValue: '',
    status: 'pending',
    contextBefore: 'Il deposito cauzionale pari a tre mensilità verrà restituito al termine',
    contextAfter: 'previa verifica dello stato dei locali in Via Gramsci 114.',
  },
];

export const INITIAL_SOURCE_DOC_IDS: Record<ChatFlowId, string[]> = {
  'capire-contratto': ['doc-contratto-locazione'],
  'trovare-informazione': ['doc-contratto-locazione', 'doc-bolletta-luce', 'doc-manutenzione-caldaia'],
  'verificare-documenti': ['doc-contratto-locazione', 'doc-bolletta-luce', 'doc-manutenzione-caldaia'],
};

export const DEMO_CHAT_SOURCES: ChatSourceItem[] = [
  {
    id: 'doc-bolletta-luce',
    name: 'Bolletta Energia Elettrica.pdf',
    size: '78 KB',
    format: 'PDF',
    isInArchive: true,
    docId: 'doc-bolletta-luce',
    isActive: true,
  },
];

export const DEMO_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'demo-msg-1-user',
    role: 'user',
    content: 'Quanto devo pagare per la bolletta della luce e quando scade?',
    attachments: [
      {
        id: 'doc-bolletta-luce',
        name: 'Bolletta Energia Elettrica.pdf',
        size: '78 KB',
        format: 'PDF',
      },
    ],
    timestamp: '10:12',
    modality: 'text',
  },
  {
    id: 'demo-msg-1-ai',
    role: 'assistant',
    content:
      'Ecco i dettagli della tua **Bolletta Energia Elettrica** (Fattura n. 2026/0048291):\n\n- **Totale da pagare:** **€ 118,45** (di cui € 100,45 di energia elettrica e € 18,00 di canone TV)\n- **Fornitore e periodo:** **Elettra Energia S.p.A.** · bimestre **01/10/2026 – 30/11/2026** (consumo rilevato: **390 kWh**)\n- **Scadenza:** **21/12/2026**\n- **Modalità di pagamento:** tramite **PagoPA** o **bonifico bancario** (nessuna domiciliazione SEPA attiva)',
    timestamp: '10:12',
    sourceBadge: 'Bolletta Energia Elettrica.pdf',
    modality: 'text',
  },
  {
    id: 'demo-msg-2-user',
    role: 'user',
    content:
      "Aggiungi un evento nel calendario 'Pagare bolletta luce' per il 21 dicembre 2026 alle 10:00.",
    timestamp: '10:13',
    modality: 'text',
  },
  {
    id: 'demo-msg-2-ai',
    role: 'assistant',
    content:
      "Fatto! Ho aggiunto l'evento **Pagare bolletta luce** al tuo calendario per il **21 dicembre 2026 alle 10:00**, collegandolo alla Bolletta Energia Elettrica (€ 118,45).",
    timestamp: '10:13',
    executedActions: [
      {
        summary: 'Evento creato: Pagare bolletta luce (21/12/2026 · 10:00)',
        ctaType: 'calendar',
      },
    ],
    actionLinks: [
      {
        label: 'Mostra nel Calendario',
        type: 'calendar',
        date: '2026-12-21',
      },
    ],
    modality: 'text',
  },
  {
    id: 'demo-msg-3-user',
    role: 'user',
    content:
      "Crea una nuova cartella chiamata 'Da pagare' nell'archivio e sposta lì la bolletta della luce.",
    timestamp: '10:14',
    modality: 'text',
  },
  {
    id: 'demo-msg-3-ai',
    role: 'assistant',
    content:
      "Fatto! Ho creato la cartella **Da pagare** nella root dell'Archivio e vi ho spostato dentro la **Bolletta Energia Elettrica**.",
    timestamp: '10:14',
    executedActions: [
      {
        summary: 'Cartella creata: Da pagare (Archivio)',
        ctaType: 'library',
      },
      {
        summary: 'Spostato: Bolletta Energia Elettrica.pdf → Da pagare',
        ctaType: 'doc',
        docId: 'doc-bolletta-luce',
      },
    ],
    actionLinks: [
      {
        label: 'Mostra in Archivio',
        type: 'archive',
        folderId: null,
      },
    ],
    modality: 'text',
  },
];
