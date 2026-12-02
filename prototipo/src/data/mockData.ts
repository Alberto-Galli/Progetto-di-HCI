import type {
  CalendarEvent,
  ChatFlowId,
  ChatMessage,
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

export const INITIAL_TAGS: TagItem[] = [
  { id: 'tag-urgente', name: 'Urgente', color: '#ef4444' },
  { id: 'tag-fiscale', name: 'Fiscale', color: '#f59e0b' },
  { id: 'tag-casa', name: 'Casa', color: '#0f6b52' },
  { id: 'tag-pagare', name: 'Da pagare', color: '#8b5cf6' },
  { id: 'tag-subentro', name: 'Subentro', color: '#0ea5e9' },
];

export const SAMPLE_LOCAL_FILES: PendingUploadFile[] = [
  { name: 'Contratto_affitto.pdf', format: 'PDF', size: '1,2 MB' },
  { name: 'Documento_identita_Luca_Bianchi.jpeg', format: 'JPEG', size: '2,4 MB' },
  { name: 'Polizza_casa_via_Verdi_2026.pdf', format: 'PDF', size: '980 KB' },
  { name: 'Ricevuta_manutenzione_caldaia.jpeg', format: 'JPEG', size: '1,6 MB' },
];

export const INITIAL_FOLDERS: FolderItem[] = [
  {
    id: 'folder-verdi',
    name: 'Casa Via Verdi',
    parentId: null,
    color: '#eab308',
    createdAt: '2026-10-01',
    section: 'recents',
  },
  {
    id: 'folder-verdi-contratti',
    name: 'Contratti',
    parentId: 'folder-verdi',
    color: '#0f6b52',
    createdAt: '2026-10-05',
  },
  {
    id: 'folder-subentri',
    name: 'Pratiche Subentro',
    parentId: null,
    color: '#13a10e',
    createdAt: '2026-10-20',
    section: 'favorite',
  },
  {
    id: 'folder-polizze',
    name: 'Polizze e Impianti',
    parentId: null,
    color: '#0ea5e9',
    createdAt: '2026-11-01',
    section: 'favorite',
  },
];

export const INITIAL_DOCUMENTS: DocumentItem[] = [
  {
    id: 'doc-contratto-matteo',
    name: 'Contratto-affitto-matteo.pdf',
    format: 'PDF',
    size: '1,2 MB',
    folderId: 'folder-verdi',
    property: 'Casa in via Verdi',
    updatedAt: '12 Nov 2026',
    archivedAt: '2026-11-12',
    expirationDate: '2027-12-31',
    expiryDate: '2027-12-31',
    tagIds: ['tag-casa', 'tag-fiscale'],
    isRecent: true,
    isFavorite: true,
    ocrApplied: true,
    excerptTitle: 'Art. 3 – Durata, scadenza e rinnovo',
    excerptBody:
      'Il presente contratto di locazione ad uso abitativo ha la durata di anni 4 (quattro), con decorrenza dal 1° gennaio 2027 e scadenza al 31 dicembre 2030. Alla prima scadenza il contratto si rinnova automaticamente per ulteriori 4 anni, salvo disdetta o proposta di rinnovo a nuove condizioni da comunicare con preavviso scritto di almeno 6 mesi.',
    highlightedClause:
      'Scadenza: 31 dicembre 2027 (prossimo rinnovo intermedio) · Preavviso richiesto: 6 mesi · Spese condominiali ordinarie: 120 €/mese salvo conguaglio.',
    status: 'ok',
    tags: ['contratto', 'affitto', 'via verdi', 'durata', 'rinnovo', 'spese'],
  },
  {
    id: 'doc-polizza-verdi',
    name: 'Polizza_assicurazione_via_Verdi.pdf',
    format: 'PDF',
    size: '840 KB',
    folderId: 'folder-polizze',
    property: 'Casa in via Verdi',
    updatedAt: '10 Nov 2026',
    archivedAt: '2026-11-10',
    expirationDate: '2027-06-30',
    expiryDate: '2027-06-30',
    tagIds: ['tag-casa', 'tag-pagare'],
    isRecent: true,
    isFavorite: true,
    ocrApplied: true,
    excerptTitle: 'Art. 7 – Denuncia del sinistro e garanzie',
    excerptBody:
      'La copertura assicurativa per l’immobile sito in Via Verdi comprende i danni diretti causati da incendi, danni da acqua condotta e furto con scasso. In caso di sinistro, il contraente è tenuto a presentare denuncia scritta entro 3 giorni dall’evento o dal momento in cui ne ha avuto conoscenza.',
    highlightedClause:
      'Coperti: incendi, danni da acqua e furto · Denuncia: entro 3 giorni dall’evento.',
    status: 'ok',
    tags: ['polizza', 'assicurazione', 'danni', 'denuncia', 'via verdi'],
  },
  {
    id: 'doc-subentro-matteo',
    name: 'Contratto_subentro_Matteo_Rossi.pdf',
    format: 'PDF',
    size: '1,4 MB',
    folderId: 'folder-subentri',
    property: 'Casa in via Verdi',
    updatedAt: '13 Nov 2026',
    archivedAt: '2026-11-13',
    expirationDate: '2026-11-24',
    expiryDate: '2026-11-24',
    tagIds: ['tag-subentro', 'tag-casa'],
    isRecent: true,
    isFavorite: false,
    ocrApplied: true,
    excerptTitle: 'Subentro conduttore – Matteo Rossi',
    excerptBody:
      'Dati anagrafici, codice fiscale e sottoscrizione verificati. Nessuna incongruenza rilevata rispetto al contratto principale di locazione.',
    status: 'ok',
    tags: ['subentro', 'matteo rossi', 'verifica'],
  },
  {
    id: 'doc-allegati-matteo',
    name: 'Allegati_Matteo_Rossi.pdf',
    format: 'PDF',
    size: '920 KB',
    folderId: 'folder-subentri',
    property: 'Casa in via Verdi',
    updatedAt: '13 Nov 2026',
    archivedAt: '2026-11-13',
    expirationDate: '2031-06-04',
    expiryDate: '2031-06-04',
    tagIds: ['tag-subentro'],
    isRecent: true,
    isFavorite: false,
    ocrApplied: true,
    excerptTitle: 'Documenti allegati – Matteo Rossi',
    excerptBody:
      'Carta d’identità in corso di validità fino al 04/06/2031, codice fiscale e delega debitamente firmata.',
    status: 'ok',
    tags: ['allegati', 'matteo rossi', 'subentro'],
  },
  {
    id: 'doc-subentro-luca',
    name: 'Contratto_subentro_Luca_Bianchi.pdf',
    format: 'PDF',
    size: '1,5 MB',
    folderId: 'folder-subentri',
    property: 'Casa in via Verdi',
    updatedAt: '13 Nov 2026',
    archivedAt: '2026-11-14',
    expirationDate: '2026-11-24',
    expiryDate: '2026-11-24',
    tagIds: ['tag-subentro', 'tag-urgente'],
    isRecent: false,
    isFavorite: true,
    ocrApplied: true,
    excerptTitle: 'Subentro conduttore – Luca Bianchi',
    excerptBody:
      'Dati del contratto coerenti con la pratica di subentro. Richiesta verifica degli allegati identificativi e della delega.',
    status: 'warning',
    tags: ['subentro', 'luca bianchi', 'verifica'],
  },
  {
    id: 'doc-allegati-luca',
    name: 'Allegati_Luca_Bianchi.pdf',
    format: 'PDF',
    size: '1,1 MB',
    folderId: 'folder-subentri',
    property: 'Casa in via Verdi',
    updatedAt: '13 Nov 2026',
    archivedAt: '2026-11-14',
    expirationDate: '2026-10-10',
    expiryDate: '2026-10-10',
    tagIds: ['tag-subentro', 'tag-urgente'],
    isRecent: false,
    isFavorite: true,
    ocrApplied: true,
    excerptTitle: 'Anomalie rilevate – Allegati Luca Bianchi',
    excerptBody:
      '1) Documento identificativo scaduto: la scadenza riportata è il 10/10/2026.\n2) Firma mancante: la delega non risulta firmata dal delegante.',
    highlightedClause:
      'Scadenza documento: 10/10/2026 (SCADUTO) · Campo firma delegante: VUOTO.',
    status: 'issue',
    tags: ['allegati', 'luca bianchi', 'incongruenze', 'subentro'],
  },
  {
    id: 'doc-caldaia-venezia',
    name: 'Libretto_caldaia_Venezia.pdf',
    format: 'PDF',
    size: '620 KB',
    folderId: 'folder-polizze',
    property: 'Appartamento Venezia',
    updatedAt: '08 Nov 2026',
    archivedAt: '2026-11-08',
    expirationDate: null,
    expiryDate: null,
    tagIds: ['tag-casa'],
    isRecent: false,
    isFavorite: false,
    ocrApplied: true,
    excerptTitle: 'Controllo annuale caldaia – Venezia',
    excerptBody:
      'Prossima manutenzione programmata per il 19 novembre 2026. Ultimo controllo fumi eseguito con esito positivo.',
    status: 'ok',
    tags: ['caldaia', 'manutenzione', 'venezia'],
  },
];

export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'ev-1',
    title: 'Verifica documenti subentro',
    shortTitle: 'Verifica subentro',
    subtitle: 'Due nuovi inquilini',
    date: '2026-11-18',
    linkedPractice: 'Pratica di subentro',
    reminder: '1 giorno prima',
    type: 'scadenza',
  },
  {
    id: 'ev-2',
    title: 'Manutenzione caldaia',
    shortTitle: 'Manutenzione caldaia',
    subtitle: 'Venezia',
    date: '2026-11-19',
    time: '09:30 – 11:00',
    location: 'Venezia',
    reminder: '1 giorno prima',
    type: 'appuntamento',
  },
  {
    id: 'ev-3',
    title: 'Scadenza registrazione subentro',
    shortTitle: 'Registrazione subentro',
    subtitle: 'Agenzia dell’entrate',
    date: '2026-11-24',
    linkedPractice: 'Pratica di subentro',
    reminder: '2 giorni prima',
    type: 'scadenza',
  },
  {
    id: 'ev-4',
    title: 'Controllo impianti',
    shortTitle: 'Controllo impianti',
    subtitle: 'Casa in Toscana',
    date: '2026-11-25',
    time: '15:00 – 16:30',
    location: 'Casa in Toscana',
    reminder: '1 giorno prima',
    type: 'appuntamento',
  },
  {
    id: 'ev-5',
    title: 'Pagamento Affitto',
    shortTitle: 'Pagamento Affitto',
    subtitle: '550€',
    date: '2026-12-06',
    linkedPractice: 'Locazione Via Verdi',
    reminder: '3 giorni prima',
    type: 'scadenza',
  },
  {
    id: 'ev-6',
    title: 'Pagamento Bollette',
    shortTitle: 'Pagamento Bollette',
    subtitle: 'Vedi resoconto novembre',
    date: '2026-12-12',
    linkedPractice: 'Utenze domestiche',
    reminder: '1 giorno prima',
    type: 'scadenza',
  },
];

export const INITIAL_CHAT_THREADS: Record<ChatFlowId, ChatMessage[]> = {
  'capire-contratto': [
    {
      id: 'm-cc-1',
      role: 'user',
      content:
        'Mi spieghi le clausole principali, soprattutto durata, rinnovo, preavviso e ripartizione delle spese?',
      timestamp: '09:10',
    },
    {
      id: 'm-cc-2',
      role: 'assistant',
      content:
        'Ho esaminato il contratto. La durata indicata è di **4 anni**, dal 1° gennaio 2027 al 31 dicembre 2030; è previsto il **rinnovo per ulteriori 4 anni**, salvo disdetta secondo le modalità e i termini di legge. Per il recesso anticipato della conduttrice per gravi motivi è richiesto un **preavviso scritto di almeno 6 mesi**.\n\nLe spese sono ripartite così: la conduttrice sostiene le **spese condominiali ordinarie (120 € mensili, salvo conguaglio)**, le utenze e la manutenzione ordinaria; il locatore sostiene le spese straordinarie e le riparazioni di sua competenza.\nI passaggi relativi a ciascun punto si trovano negli **articoli 3, 6, 8 e 11** del contratto.\nVuoi che approfondisca una clausola?',
      timestamp: '09:10',
    },
  ],
  'trovare-informazione': [
    {
      id: 'm-ti-1',
      role: 'user',
      content:
        'Nel contratto d’affitto della casa in via Verdi, quando scade il contratto e qual è il preavviso richiesto per il rinnovo?',
      timestamp: '09:12',
    },
    {
      id: 'm-ti-2',
      role: 'assistant',
      content:
        'Nel contratto della casa in via Verdi, la prossima scadenza è il **31 dicembre 2027**. Il contratto si rinnova automaticamente per altri 4 anni, salvo disdetta o proposta di rinnovo a nuove condizioni, da comunicare con un **preavviso di almeno 6 mesi**.\n\nHo trovato queste informazioni nella sezione **“Art. 3 – Durata, scadenza e rinnovo”**, vedi qui sotto il passaggio evidenziato.',
      highlightDocId: 'doc-contratto-matteo',
      highlightTitle: 'Art. 3 – Durata, scadenza e rinnovo',
      highlightExcerpt:
        'Il contratto ha durata di anni 4 con prima scadenza fissata al 31 dicembre 2027. Alla scadenza il contratto si rinnova tacitamente per un ulteriore quadriennio, salvo disdetta da comunicarsi mediante lettera raccomandata con preavviso di almeno 6 mesi.',
      timestamp: '09:12',
    },
  ],
  'verificare-documenti': [
    {
      id: 'm-vd-1',
      role: 'user',
      content:
        'Controlla questi documenti per la pratica di subentro e verifica che le informazioni corrispondano tra loro. Segnalami eventuali dati mancanti o incongruenze e indicami in quale documento le hai trovate.',
      timestamp: '09:15',
    },
    {
      id: 'm-vd-2',
      role: 'assistant',
      content:
        'Ho analizzato i 4 documenti relativi al subentro di Matteo Rossi e Luca Bianchi.\n\n**Matteo Rossi:** nessuna incongruenza rilevata.\n**Luca Bianchi:** ho individuato 2 problemi:\n- **Documento identificativo scaduto:** la scadenza riportata è il 10/10/2026.\n- **Firma mancante:** la delega non risulta firmata dal delegante.\n\nHo evidenziato i passaggi interessati nei rispettivi documenti.\nPrima di procedere, ti consiglio di richiedere a Luca un documento identificativo aggiornato e la delega firmata.',
      timestamp: '09:15',
    },
  ],
};

export const INITIAL_VOICE_EXCHANGE: VoiceExchange = {
  question:
    "Nella polizza dell'assicurazione della casa in via Verdi, quali danni sono coperti e entro quanto devo fare la denuncia?",
  answer:
    "La polizza copre incendi, danni da acqua e furto. La denuncia va presentata entro 3 giorni dall'evento.",
  summary: [
    {
      id: 'vs-1',
      label: 'Coperti: incendi, danni da acqua e furto',
      docId: 'doc-polizza-verdi',
    },
    {
      id: 'vs-2',
      label: "Denuncia: entro 3 giorni dall'evento",
      docId: 'doc-polizza-verdi',
    },
    {
      id: 'vs-3',
      label: 'Fonte: polizza, art. 7 – Denuncia del sinistro',
      docId: 'doc-polizza-verdi',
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
    contextBefore: 'Il deposito cauzionale pari a due mensilità verrà restituito al termine',
    contextAfter: 'previa verifica dello stato dei locali in via Verdi 14.',
  },
];

export const INITIAL_SOURCE_DOC_IDS: Record<ChatFlowId, string[]> = {
  'capire-contratto': ['doc-contratto-matteo'],
  'trovare-informazione': ['doc-contratto-matteo', 'doc-polizza-verdi'],
  'verificare-documenti': [
    'doc-subentro-matteo',
    'doc-allegati-matteo',
    'doc-subentro-luca',
    'doc-allegati-luca',
  ],
};
