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
  { name: 'Contratto di Locazione Gramsci 114.pdf', format: 'PDF', size: '65 KB' },
  { name: 'Bolletta Energia Elettrica – Dicembre 2026.pdf', format: 'PDF', size: '38 KB' },
  { name: 'Polizza Casa Chiara Conti.pdf', format: 'PDF', size: '62 KB' },
  { name: 'Rapporto Manutenzione Caldaia Gramsci 114.pdf', format: 'PDF', size: '59 KB' },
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
    id: 'folder-assicurazioni',
    name: 'Assicurazioni',
    parentId: null,
    color: '#8b5cf6',
    createdAt: '2026-12-10',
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
    name: 'Contratto di Locazione Gramsci 114.pdf',
    format: 'PDF',
    size: '65 KB',
    folderId: 'folder-affitto',
    property: 'Via Antonio Gramsci 114, Milano',
    category: 'Contratto di locazione',
    updatedAt: '02 Dic 2026',
    archivedAt: '2026-12-02',
    expirationDate: '2030-12-31',
    expirationLabel: 'Fine prima durata contratto',
    expiryDate: '2030-12-31',
    pageCount: 2,
    readStatus: 'ok',
    tagIds: [],
    isRecent: true,
    isFavorite: true,
    ocrApplied: true,
    fileUrl: '/documents/contratto-locazione-gramsci114.pdf',
    mimeType: 'application/pdf',
    excerptTitle: 'Contratto 4+4 – Via Antonio Gramsci 114, Milano',
    summary:
      'Contratto di locazione ad uso abitativo (Legge 431/1998) stipulato il 02/12/2026 tra Dott. Lorenzo Ferretti (Locatore, FRRLNZ74C22F205W) e Sig.ra Chiara Conti (Conduttrice, CNTCHR91E54A944K, nata a Bologna il 14/05/1991) per Via Antonio Gramsci 114, Scala B, Piano 3, Int. 12, 20162 Milano (72 mq, 4,5 vani, Foglio 184, Part. 292, Sub. 18, APE Classe C). Durata 01/01/2027 – 31/12/2030, preavviso 6 mesi. Canone € 1.150,00 + € 150,00 spese = € 1.300,00/mese entro il 5. Revisione caldaia obbligatoria entro il 31 ottobre di ogni anno. Documento completo e firmato da entrambe le parti.',
    excerptBody:
      'Locatore: Dott. Lorenzo Ferretti (FRRLNZ74C22F205W) · Conduttrice: Chiara Conti (CNTCHR91E54A944K).\nImmobile: Via Antonio Gramsci 114, Sc. B, P. 3, Int. 12, 20162 Milano (72 mq, Foglio 184, Part. 292, Sub. 18, APE Classe C).\nDurata: 01/01/2027 – 31/12/2030 (rinnovo automatico fino al 31/12/2034, disdetta 6 mesi prima entro il 30/06/2030).\nCanone: € 1.150,00 + € 150,00 spese = € 1.300,00 entro il 5 del mese (Cedolare Secca, IBAN IT60 X054 2811 1010 0000 0123 456).\nScadenze: voltura luce/gas 16/01/2027 · TARI 31/03/2027 · revisione caldaia 31 ottobre di ogni anno.',
    extractedText:
      '[PAGINA 1]\nArt. 1 — Oggetto e identificazione dell’immobile\nLocatore: Dott. Lorenzo Ferretti (CF FRRLNZ74C22F205W, IBAN IT60 X054 2811 1010 0000 0123 456).\nConduttrice: Sig.ra Chiara Conti (nata a Bologna il 14/05/1991, CF CNTCHR91E54A944K, chiara.conti@email.it, +39 348 512 9044).\nImmobile: Via Antonio Gramsci n. 114, Scala B, Piano 3, Interno 12, 20162 Milano (MI).\n| Parametro | Dettaglio |\n| :--- | :--- |\n| Superficie / vani | 72 mq · 4,5 vani (Cat. A/3) |\n| Dati catastali | Foglio 184 · Particella 292 · Subalterno 18 |\n| APE | Classe C · n. 15146-004921/24 (valido fino al 18/04/2034) |\n| POD elettrico | IT001E12345678 (3,0 kW) |\n| Caldaia | Vaillant ecoTEC plus VMW 26CS/1-5 · CURIT 0014829510 |\n\nArt. 2 — Durata e preavviso\nDurata 4+4: dal 01/01/2027 al 31/12/2030 (rinnovo automatico fino al 31/12/2034). Preavviso di disdetta: 6 mesi (entro il 30/06/2030). Consegna chiavi: 01/01/2027 ore 10:00.\n\n[PAGINA 2]\nArt. 3 — Canone e spese\n| Voce | Importo mensile | Termine |\n| :--- | :--- | :--- |\n| Canone di locazione (Cedolare Secca) | € 1.150,00 | Entro il giorno 5 |\n| Acconto spese condominiali | € 150,00 | Entro il giorno 5 |\n| **Totale mensile dovuto** | **€ 1.300,00** | Bonifico SEPA |\n\nArt. 4 — Deposito cauzionale e scadenze obbligatorie\nDeposito cauzionale: € 3.450,00 (3 mensilità). Voltura utenze luce/gas entro il 16/01/2027. Dichiarazione TARI entro il 31/03/2027. Manutenzione ordinaria annuale caldaia entro il 31 ottobre di ogni anno (prima scadenza: 31/10/2027).\n\nArt. 5 — Sottoscrizioni\nFirmato da Dott. Lorenzo Ferretti e da Sig.ra Chiara Conti in data 02/12/2026.',
    highlightedClause:
      'Canone + spese: € 1.300,00 entro il 5 del mese · Prima scadenza: 31/12/2030 · Caldaia entro il 31 ottobre.',
    status: 'ok',
    scanReport: {
      scanner: 'gemini-decision-2',
      scannedAt: '2026-12-02T10:00:00.000Z',
      isReadable: true,
      readabilityScore: 0.99,
      hasScanOrOcrIssues: false,
      hasTables: true,
      hasMissingOrAnomalousData: false,
      hasUrgentDeadlineOrCriticalClause: false,
      detectedCategory: 'contratto_locazione',
      issues: [],
    },
    tags: ['contratto', 'locazione', 'affitto', 'gramsci', 'chiara conti'],
  },
  {
    id: 'doc-bolletta-luce',
    name: 'Bolletta Energia Elettrica – Dicembre 2026.pdf',
    format: 'PDF',
    size: '38 KB',
    folderId: 'folder-bollette',
    property: 'Via Antonio Gramsci 114, Milano',
    category: 'Utenze e Bollette',
    updatedAt: '05 Dic 2026',
    archivedAt: '2026-12-05',
    expirationDate: '2026-12-28',
    expirationLabel: 'Scadenza pagamento',
    expiryDate: '2026-12-28',
    pageCount: 1,
    readStatus: 'warning',
    tagIds: [],
    isRecent: true,
    isFavorite: false,
    ocrApplied: true,
    fileUrl: '/documents/bolletta-luce-dicembre-2026.pdf',
    mimeType: 'application/pdf',
    excerptTitle: 'Fattura Elettra Energia n. 2026/0048291 – Verifica totale',
    summary:
      'Bolletta bimestrale di energia elettrica emessa da Elettra Energia S.p.A. il 05/12/2026 (periodo 01/10/2026 – 30/11/2026, 390 kWh) intestata a Chiara Conti (CF CNTCHR91E54A944K) per Via Antonio Gramsci 114, Sc. B, P. 3, Int. 12, Milano (POD IT001E12345678). ATTENZIONE: rilevati 2 errori — il totale dichiarato (€ 148,45) supera di € 30,00 la somma reale delle voci (€ 118,45), e nel riquadro pagamento compare una scadenza incoerente (28/11/2026, prima dell’emissione) rispetto al 28/12/2026 in intestazione.',
    excerptBody:
      'Intestataria: Chiara Conti (CNTCHR91E54A944K) · Via Antonio Gramsci 114, Sc. B, P. 3, Int. 12, Milano.\nPOD: IT001E12345678 · Emissione: 05/12/2026 · Periodo: 01/10/2026 – 30/11/2026 · Consumo: 390 kWh.\nSomma voci reali: € 100,45 energia + € 18,00 canone TV = € 118,45.\nTotale indicato in fattura: € 148,45 (+€ 30,00 di anomalia).\nScadenza intestazione: 28/12/2026 · Scadenza riquadro pagamento: 28/11/2026 (anteriore all’emissione).',
    extractedText:
      '[PAGINA 1]\nSintesi fattura e anomalie\nELETTRA ENERGIA S.p.A. Bolletta Sintetica Energia Elettrica.\nFattura n.: 2026/0048291 | Emissione: 05/12/2026 | Periodo: 01/10/2026 – 30/11/2026 | Scadenza (intestazione): 28/12/2026.\nIntestataria: Chiara Conti (CF CNTCHR91E54A944K), Via Antonio Gramsci 114, Scala B, Piano 3, Int. 12, 20162 Milano | Codice Cliente: 904518273 | POD: IT001E12345678 | Potenza: 3,0 kW.\n\n| Voce di spesa | Importo |\n| :--- | :--- |\n| Materia energia (390 kWh) | € 54,20 |\n| Trasporto e gestione contatore | € 21,85 |\n| Oneri di sistema | € 9,40 |\n| Imposte ed accise | € 5,86 |\n| IVA 10% | € 9,14 |\n| Subtotale energia elettrica | € 100,45 |\n| Canone TV (Ott/Nov 2026) | € 18,00 |\n| **TOTALE DA PAGARE (dichiarato in fattura)** | **€ 148,45** |\n\nConsumi rilevati\n| Fascia | Consumo |\n| :--- | :--- |\n| F1 | 125 kWh |\n| F2 | 110 kWh |\n| F3 | 155 kWh |\n| **Totale bimestre** | **390 kWh** |\n\nModalità e termini di pagamento: € 148,45 entro il 28/11/2026 tramite PagoPA 3010 0000 0123 4567 89 o bonifico (nessuna domiciliazione SEPA attiva).',
    highlightedClause:
      'Anomalia importo: somma reale € 118,45 vs totale dichiarato € 148,45 (+€ 30,00) · Scadenza discordante: 28/12/2026 vs 28/11/2026.',
    status: 'issue',
    scanReport: {
      scanner: 'gemini-decision-2',
      scannedAt: '2026-12-05T09:15:00.000Z',
      isReadable: true,
      readabilityScore: 0.98,
      hasScanOrOcrIssues: false,
      hasTables: true,
      hasMissingOrAnomalousData: true,
      hasUrgentDeadlineOrCriticalClause: true,
      detectedCategory: 'bolletta_utenza',
      issues: [
        {
          kind: 'inconsistency',
          severity: 'error',
          page: 1,
          message:
            'Errore di calcolo grave: la somma delle voci in tabella è € 118,45 (€ 100,45 energia + € 18,00 canone TV), ma il Totale da pagare riportato è € 148,45 (+€ 30,00 non giustificati).',
        },
        {
          kind: 'deadline',
          severity: 'warning',
          page: 1,
          message:
            'Data di scadenza incoerente: in intestazione è indicata il 28/12/2026, mentre nel riquadro di pagamento risulta 28/11/2026 (anteriore alla data di emissione 05/12/2026).',
        },
      ],
    },
    tags: ['bolletta', 'luce', 'elettra', 'anomalia', 'chiara conti'],
  },
  {
    id: 'doc-polizza-casa',
    name: 'Polizza Casa Chiara Conti.pdf',
    format: 'PDF',
    size: '62 KB',
    folderId: 'folder-assicurazioni',
    property: 'Via Antonio Gramsci 114, Milano',
    category: 'Polizza assicurativa',
    updatedAt: '10 Dic 2026',
    archivedAt: '2026-12-10',
    expirationDate: '2027-12-31',
    expirationLabel: 'Scadenza copertura annuale',
    expiryDate: '2027-12-31',
    pageCount: 2,
    readStatus: 'warning',
    tagIds: [],
    isRecent: true,
    isFavorite: false,
    ocrApplied: true,
    fileUrl: '/documents/polizza-casa-chiara-conti.pdf',
    mimeType: 'application/pdf',
    excerptTitle: 'Polizza POL-2026-884120 – Aurora Assicurazioni',
    summary:
      'Polizza Casa Protetta Inquilino di Aurora Assicurazioni S.p.A. (01/01/2027 – 31/12/2027, premio annuo € 216,00, RC € 500.000,00) intestata a Chiara Conti (CNTCHR91E54A944K) per Via Antonio Gramsci 114, Sc. B, P. 3, Int. 12, Milano. ATTENZIONE: rilevati 2 errori — manca la firma della Contraente a pagina 2 e la superficie dichiarata a pagina 1 (52 mq) non coincide con i 72 mq reali del contratto.',
    excerptBody:
      'Contraente: Chiara Conti (CNTCHR91E54A944K) · Indirizzo: Via Antonio Gramsci 114, Sc. B, P. 3, Int. 12, Milano.\nPolizza n.: POL-2026-884120 · Validità: 01/01/2027 – 31/12/2027 · Premio annuo: € 216,00.\nGaranzie: RC Famiglia € 500.000 · Incendio € 150.000 · Danni acqua € 25.000 · Tutela legale € 10.000.\nAnomalie: firma della Contraente mancante a pag. 2; superficie dichiarata 52 mq invece di 72 mq.',
    extractedText:
      '[PAGINA 1]\nDati dell’immobile assicurato\nAURORA ASSICURAZIONI S.p.A. — Polizza Casa Protetta Inquilino n. POL-2026-884120.\nEmissione: 10/12/2026 | Decorrenza: 01/01/2027 – 31/12/2027.\nContraente: Chiara Conti (nata a Bologna il 14/05/1991, CF CNTCHR91E54A944K, chiara.conti@email.it, +39 348 512 9044).\nIndirizzo: Via Antonio Gramsci n. 114, Scala B, Piano 3, Int. 12, 20162 Milano (Foglio 184, Part. 292, Sub. 18, APE Classe C).\nSuperficie commerciale dichiarata: 52 mq (4,5 vani).\n\n| Garanzia | Massimale | Franchigia | Premio annuo |\n| :--- | :--- | :--- | :--- |\n| RC Famiglia e conduzione locali | € 500.000,00 | € 150,00 | € 92,00 |\n| Incendio e rischio locativo | € 150.000,00 | € 200,00 | € 64,00 |\n| Danni da acqua e ricerca guasto | € 25.000,00 | € 250,00 | € 42,00 |\n| Tutela legale inquilino | € 10.000,00 | Nessuna | € 18,00 |\n| **Totale premio annuo** | — | — | **€ 216,00** |\n\n[PAGINA 2]\nCondizioni e sottoscrizioni\nPremio annuo € 216,00 pagabile entro il 01/01/2027. Tacito rinnovo salvo disdetta 30 giorni prima.\nFirma per la Compagnia: M. De Santis — Dir. Agenzia (PRESENTE).\nFirma della Contraente (Chiara Conti): [CAMPO VUOTO — NON FIRMATO].',
    highlightedClause:
      'Firma Contraente mancante (Pag. 2) · Superficie dichiarata 52 mq invece di 72 mq reali (Pag. 1).',
    status: 'issue',
    scanReport: {
      scanner: 'gemini-decision-2',
      scannedAt: '2026-12-10T11:20:00.000Z',
      isReadable: true,
      readabilityScore: 0.99,
      hasScanOrOcrIssues: false,
      hasTables: true,
      hasMissingOrAnomalousData: true,
      hasUrgentDeadlineOrCriticalClause: true,
      detectedCategory: 'polizza_assicurazione',
      issues: [
        {
          kind: 'missing_data',
          severity: 'error',
          page: 2,
          message:
            'Firma obbligatoria mancante: il riquadro "Firma della Contraente — Chiara Conti" a pagina 2 è vuoto. Senza firma la polizza non è pienamente efficace.',
        },
        {
          kind: 'inconsistency',
          severity: 'info',
          page: 1,
          message:
            'Incoerenza lieve sulla metratura: la polizza riporta 52 mq, mentre il Contratto di Locazione e i dati catastali (Foglio 184, Part. 292, Sub. 18) indicano 72 mq.',
        },
      ],
    },
    tags: ['polizza', 'assicurazione', 'casa', 'firma', 'chiara conti'],
  },
  {
    id: 'doc-manutenzione-caldaia',
    name: 'Rapporto Manutenzione Caldaia Gramsci 114.pdf',
    format: 'PDF',
    size: '59 KB',
    folderId: 'folder-manutenzione',
    property: 'Via Antonio Gramsci 114, Milano',
    category: 'Manutenzione impianti',
    updatedAt: '04 Dic 2026',
    archivedAt: '2026-12-04',
    expirationDate: '2027-10-31',
    expirationLabel: 'Prossima revisione caldaia',
    expiryDate: '2027-10-31',
    pageCount: 1,
    readStatus: 'warning',
    tagIds: [],
    isRecent: true,
    isFavorite: false,
    ocrApplied: true,
    fileUrl: '/documents/rapporto-caldaia-gramsci114.pdf',
    mimeType: 'application/pdf',
    excerptTitle: 'Rapporto RCEE-2026-0842 – Caldaia Vaillant',
    summary:
      'Rapporto di controllo efficienza energetica (RCEE-2026-0842, CURIT 0014829510) del 04/12/2026 sulla caldaia Vaillant ecoTEC plus VMW 26CS/1-5 in Via Antonio Gramsci 114, Sc. B, P. 3, Int. 12, Milano. Esito POSITIVO (rendimento 97,8%, CO 28 ppm, € 121,00 pagati POS). ATTENZIONE: rilevati 2 errori — scadenza consigliata dal tecnico (04/12/2027) in conflitto con il contratto (31/10/2027) e refuso nel Codice Fiscale (CNTCHR91E54A944R anziché ...944K).',
    excerptBody:
      'Termoidraulica Milano S.r.l. · Tecnico: Luca Bianchi · Rapporto: RCEE-2026-0842 · CURIT: 0014829510.\nResponsabile: Chiara Conti · CF indicato: CNTCHR91E54A944R (refuso, corretto CNTCHR91E54A944K).\nImmobile: Via Antonio Gramsci 114, Sc. B, P. 3, Int. 12, Milano · Esito: POSITIVO (97,8%, CO 28 ppm).\nTotale pagato: € 121,00 (POS). Prossima manutenzione sul rapporto: 04/12/2027 (contratto: 31/10/2027).',
    extractedText:
      '[PAGINA 1]\nDati intervento e scadenze\nTERMOIDRAULICA MILANO S.r.l. Rapporto RCEE-2026-0842 | CURIT: 0014829510 | Data intervento: 04/12/2026 | Esito: POSITIVO.\nResponsabile: Chiara Conti | CF indicato: CNTCHR91E54A944R | Via Antonio Gramsci 114, Scala B, Piano 3, Int. 12, 20162 Milano | Tel: +39 348 512 9044.\nGeneratore: Vaillant ecoTEC plus VMW 26CS/1-5 (Condensazione, Metano, 24,0 kW, Anno 2021). Tecnico: Luca Bianchi (Patentino MI-99812).\n\n| Parametro | Valore | Limite |\n| :--- | :--- | :--- |\n| Rendimento combustione | 97,8% | ≥ 91,0% |\n| CO corretto | 28 ppm | < 1.000 ppm |\n| Temperatura fumi / O2 / CO2 | 62,4 °C / 4,8% / 9,1% | — |\n\n| Voce costo | Importo |\n| :--- | :--- |\n| Manutenzione ordinaria | € 85,00 |\n| Analisi fumi e Bollino Blu | € 25,00 |\n| IVA 10% | € 11,00 |\n| **Totale pagato (POS, ric. 412/2026)** | **€ 121,00** |\n\nProssime scadenze consigliate dal tecnico: manutenzione ordinaria 04/12/2027 · Bollino Blu 04/12/2028.',
    highlightedClause:
      'Scadenza rapporto (04/12/2027) in conflitto con il contratto (31/10/2027) · Refuso CF: CNTCHR91E54A944R invece di CNTCHR91E54A944K.',
    status: 'warning',
    scanReport: {
      scanner: 'gemini-decision-2',
      scannedAt: '2026-12-04T15:30:00.000Z',
      isReadable: true,
      readabilityScore: 0.99,
      hasScanOrOcrIssues: false,
      hasTables: true,
      hasMissingOrAnomalousData: true,
      hasUrgentDeadlineOrCriticalClause: true,
      detectedCategory: 'manutenzione',
      issues: [
        {
          kind: 'deadline',
          severity: 'warning',
          page: 1,
          message:
            'Conflitto di scadenza con il Contratto di Locazione: il tecnico consiglia la prossima manutenzione entro il 04/12/2027, ma l’Art. 4 del contratto la impone entro il 31/10/2027.',
        },
        {
          kind: 'inconsistency',
          severity: 'info',
          page: 1,
          message:
            'Refuso lieve nel Codice Fiscale: nel rapporto compare CNTCHR91E54A944R invece del codice corretto CNTCHR91E54A944K presente negli altri documenti.',
        },
      ],
    },
    tags: ['caldaia', 'manutenzione', 'vaillant', 'bollino blu', 'chiara conti'],
  },
];

export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'ev-1',
    title: 'Scadenza Bolletta Energia Elettrica',
    shortTitle: 'Bolletta Elettra Energia',
    subtitle: 'Verifica importo € 118,45 vs € 148,45',
    description:
      'Verifica e saldo fattura n. 2026/0048291 (POD IT001E12345678, 390 kWh) — controllare anomalia +€ 30,00 prima del pagamento.',
    date: '2026-12-28',
    isAllDay: true,
    color: '#eab308',
    linkedPractice: 'Bollette',
    attachments: [
      {
        id: 'att-bolletta',
        name: 'Bolletta Energia Elettrica – Dicembre 2026.pdf',
        documentId: 'doc-bolletta-luce',
        size: '38 KB',
      },
    ],
    reminder: '1 giorno prima',
    type: 'scadenza',
  },
  {
    id: 'ev-2',
    title: 'Consegna chiavi locazione Gramsci 114',
    shortTitle: 'Consegna chiavi affitto',
    subtitle: 'Decorrenza contratto & polizza · Chiara Conti',
    description:
      'Consegna chiavi, lettura iniziale contatori e decorrenza contratto 4+4 e polizza casa (firmare copia polizza).',
    date: '2027-01-01',
    isAllDay: false,
    startTime: '10:00',
    endTime: '11:00',
    time: '10:00 – 11:00',
    color: '#0f6b52',
    location: 'Via Antonio Gramsci 114, Milano',
    attachments: [
      {
        id: 'att-contratto',
        name: 'Contratto di Locazione Gramsci 114.pdf',
        documentId: 'doc-contratto-locazione',
        size: '65 KB',
      },
      {
        id: 'att-polizza',
        name: 'Polizza Casa Chiara Conti.pdf',
        documentId: 'doc-polizza-casa',
        size: '62 KB',
      },
    ],
    reminder: '1 giorno prima',
    type: 'appuntamento',
  },
  {
    id: 'ev-3',
    title: 'Manutenzione caldaia (scadenza contratto)',
    shortTitle: 'Revisione caldaia',
    subtitle: 'Art. 4 Contratto · Via Gramsci 114',
    description:
      'Termine contrattuale per la revisione ordinaria annuale della caldaia Vaillant ecoTEC plus (CURIT 0014829510).',
    date: '2027-10-31',
    isAllDay: true,
    color: '#0ea5e9',
    location: 'Via Antonio Gramsci 114, Int. 12, Milano',
    attachments: [
      {
        id: 'att-caldaia',
        name: 'Rapporto Manutenzione Caldaia Gramsci 114.pdf',
        documentId: 'doc-manutenzione-caldaia',
        size: '59 KB',
      },
    ],
    reminder: '1 settimana prima',
    type: 'scadenza',
  },
];

export const INITIAL_CHAT_THREADS: Record<ChatFlowId, ChatMessage[]> = {
  'capire-contratto': [],
  'trovare-informazione': [],
  'verificare-documenti': [],
};

export const INITIAL_VOICE_EXCHANGE: VoiceExchange = {
  question: 'Ci sono errori o scadenze critiche nei documenti di Via Gramsci 114?',
  answer:
    'Il contratto di locazione è regolare. Ho invece rilevato due errori nella bolletta della luce (totale dichiarato 148,45 euro invece di 118,45 euro e scadenza incoerente), la firma mancante e la metratura errata nella polizza casa, e un conflitto di data più un refuso sul codice fiscale nel rapporto della caldaia.',
  summary: [
    {
      id: 'vs-1',
      label: 'Bolletta luce: € 148,45 vs € 118,45 reali (+€ 30)',
      docId: 'doc-bolletta-luce',
    },
    {
      id: 'vs-2',
      label: 'Polizza casa: firma mancante e 52 mq vs 72 mq',
      docId: 'doc-polizza-casa',
    },
    {
      id: 'vs-3',
      label: 'Caldaia: scadenza 04/12 vs 31/10 e refuso CF',
      docId: 'doc-manutenzione-caldaia',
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
  'trovare-informazione': [
    'doc-contratto-locazione',
    'doc-bolletta-luce',
    'doc-polizza-casa',
    'doc-manutenzione-caldaia',
  ],
  'verificare-documenti': [
    'doc-contratto-locazione',
    'doc-bolletta-luce',
    'doc-polizza-casa',
    'doc-manutenzione-caldaia',
  ],
};

export const DEMO_CHAT_SOURCES: ChatSourceItem[] = [
  {
    id: 'doc-bolletta-luce',
    name: 'Bolletta Energia Elettrica – Dicembre 2026.pdf',
    size: '38 KB',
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
    content: 'Quanto devo pagare per la bolletta della luce e quando scade? Ci sono anomalie?',
    attachments: [
      {
        id: 'doc-bolletta-luce',
        name: 'Bolletta Energia Elettrica – Dicembre 2026.pdf',
        size: '38 KB',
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
      'Ho controllato la tua **Bolletta Energia Elettrica – Dicembre 2026.pdf** (Pag. 1) e ho individuato **2 errori**:\n\n- **Errore di calcolo (Grave):** la somma reale delle voci in tabella è **€ 118,45** (€ 100,45 energia elettrica + € 18,00 canone TV), ma il **Totale da pagare** dichiarato riporta **€ 148,45** (+€ 30,00 non giustificati).\n- **Scadenza incoerente (Media):** in intestazione risulta il **28 dicembre 2026**, mentre nel riquadro di pagamento in basso compare **28 novembre 2026** (anteriore alla data di emissione 5 dicembre 2026).\n- **Consumo rilevato:** **390 kWh** (POD `IT001E12345678`, Via Antonio Gramsci 114, Int. 12). Ti consiglio di contattare il fornitore prima di pagare.',
    timestamp: '10:12',
    sourceBadge: 'Bolletta Energia Elettrica – Dicembre 2026.pdf',
    citations: [
      {
        docId: 'doc-bolletta-luce',
        docName: 'Bolletta Energia Elettrica – Dicembre 2026.pdf',
        page: 1,
        section: 'Sintesi fattura e anomalie',
      },
    ],
    modality: 'text',
  },
  {
    id: 'demo-msg-2-user',
    role: 'user',
    content:
      "Aggiungi un evento nel calendario 'Verificare bolletta luce' per il 28 dicembre 2026 alle 10:00.",
    timestamp: '10:13',
    modality: 'text',
  },
  {
    id: 'demo-msg-2-ai',
    role: 'assistant',
    content:
      "Fatto! Ho preparato l'evento **Verificare bolletta luce** per il **28 dicembre 2026 alle 10:00**, collegato alla bolletta con l'anomalia di € 30,00.",
    timestamp: '10:13',
    executedActions: [
      {
        summary: 'Evento creato: Verificare bolletta luce (28 dic 2026 · 10:00)',
        ctaType: 'calendar',
        status: 'success',
      },
    ],
    actionLinks: [
      {
        label: 'Mostra nel Calendario',
        type: 'calendar',
        date: '2026-12-28',
      },
    ],
    modality: 'text',
  },
  {
    id: 'demo-msg-3-user',
    role: 'user',
    content:
      "Crea una nuova cartella chiamata 'Da verificare' nell'archivio e sposta lì la bolletta della luce.",
    timestamp: '10:14',
    modality: 'text',
  },
  {
    id: 'demo-msg-3-ai',
    role: 'assistant',
    content:
      "Fatto! Ho creato la cartella **Da verificare** nella root dell'Archivio e vi ho spostato dentro **Bolletta Energia Elettrica – Dicembre 2026.pdf**.",
    timestamp: '10:14',
    executedActions: [
      {
        summary: 'Cartella creata: Da verificare (Archivio)',
        ctaType: 'library',
        status: 'success',
      },
      {
        summary: 'Spostato: Bolletta Energia Elettrica – Dicembre 2026.pdf → Da verificare',
        ctaType: 'doc',
        docId: 'doc-bolletta-luce',
        status: 'success',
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
