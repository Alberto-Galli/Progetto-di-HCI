// Google AI Studio — Gemini Interactions API client for "House · Spazio Documenti"
// Stores the user's API key only in localStorage and calls generativelanguage.googleapis.com/v1/interactions.

window.GeminiClient = (() => {
  const KEY_STORAGE = 'prototipo_gemini_api_key';
  const MODEL_STORAGE = 'prototipo_gemini_model';
  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const SUPPORTED_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
    'gemini-4-argon',
    'gemini-4-neon'
  ];

  // ===== FILTRO CHIAMATE API (DOCUMENTI, CASA & TERMINI LEGALI/COSTITUZIONE) =====
  const DOCUMENT_KEYWORDS = [
    'contratto', 'contratti', 'documento', 'documenti', 'file', 'pdf', 'jpeg',
    'polizza', 'assicuraz', 'allegat', 'subentro', 'clausol', 'scadenz',
    'rinnovo', 'rinnov', 'preavviso', 'canone', 'delega', 'firma', 'firmat',
    'planimetria', 'regolamento', 'verbale', 'ricevuta', 'identit', 'ocr',
    'verifica', 'verific', 'incongruenz', 'controlla', 'riassumi', 'riepilogo',
    'estrai', 'passaggio', 'pratica', 'libreria', 'via verdi', 'matteo',
    'luca', 'rossi', 'bianchi', 'toscana', 'venezia'
  ];

  const HOUSE_KEYWORDS = [
    'casa', 'case', 'abitazion', 'appartament', 'immobil', 'condomini',
    'affitt', 'locazion', 'inquilin', 'proprietari', 'locatore', 'conduttor',
    'affittuari', 'padrone di casa', 'caldaia', 'riscaldament', 'impiant',
    'manutenzion', 'ristrutturazion', 'bonus', 'ecobonus', 'superbonus',
    'detrazion', 'classe energetica', 'certificazion', 'agibilit', 'abitabilit',
    'trasloc', 'residenz', 'domicili', 'utenz', 'bollett', 'luce', 'gas',
    'acqua', 'voltur', 'spese', 'lavori', 'vicini', 'rumor', 'animal',
    'balcon', 'terrazz', 'garage', 'box', 'cantin', 'tetto', 'facciat',
    'ascensor', 'infiltrazion', 'muffa', 'umidit', 'incendi', 'furto',
    'allagament', 'chiavi', 'serratur', 'arred', 'stanze', 'stanza', 'cucina',
    'bagno', 'giardino', 'cortile', 'parcheggio', 'portiere', 'amministratore',
    'millesim', 'assemblea', 'ape'
  ];

  const LEGAL_KEYWORDS = [
    'costituzion', 'repubblica', 'statuto', 'parlamento', 'governo', 'cittadin',
    'art.', 'articolo', 'articoli', 'comma', 'legge', 'leggi', 'legale',
    'legali', 'giuridic', 'normativ', 'norma', 'codice civile', 'codice penale',
    'codice', 'decreto', 'd.lgs', 'dlgs', 'dpr', 'cassazione', 'sentenz',
    'giurisprudenz', 'diritto', 'diritti', 'obblig', 'recesso', 'disdetta',
    'sfratto', 'morosit', 'cedolare', 'registrazione', 'agenzia delle entrate',
    'imposta di registro', 'imposta', 'tassa', 'tasse', 'imu', 'tari', 'tasi',
    'irpef', 'caparra', 'deposito cauzionale', 'cauzion', 'usufrutto',
    'nuda propriet', 'usucapione', 'prelazione', 'servit', 'comodato',
    'ipoteca', 'mutuo', 'rogito', 'notaio', 'preliminare', 'compromesso',
    'catasto', 'visura', 'fideiussione', 'fideiussori', 'sinistro', 'franchigia',
    'procura', 'responsabilit', 'garanzia', 'vessatori', 'prescrizione',
    'diffida', 'messa in mora', 'sublocazione', 'avvocato', 'tribunale',
    'canone concordato', '4+4', '3+2', 'transitorio', 'tribut', 'fiscale',
    'bollo', 'pec', 'raccomandata', 'tutela', 'indennit', 'risarcimento',
    'inadempimento', 'risoluzione', 'rescissione', 'nullit', 'annullabilit',
    'penale', 'solidale', 'successione', 'eredit', 'testamento', 'donazione',
    'pignoramento', 'ingiuntivo', 'mediazione', 'conciliazione', 'arbitrato',
    'mandato', 'appalto', 'quietanza', 'permuta', 'evizione', 'vizi',
    'locatario', 'subentrante'
  ];

  const CALENDAR_KEYWORDS = [
    'calendario', 'appuntament', 'impegn', 'agenda', 'evento', 'eventi',
    'promemoria', 'programma', 'segna', 'fissa', 'aggiungi', 'rimuovi',
    'cancella', 'elimina', 'sposta', 'preferit', 'apri', 'novembre',
    'dicembre', 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio',
    'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'settimana',
    'mese', 'oggi', 'domani'
  ];

  const IDENTITY_KEYWORDS = [
    'chi sei', 'come ti chiami', 'cosa fai', 'cosa puoi fare', 'presentati', 'house'
  ];

  function classifyPromptScope(prompt, documents = [], attachedIds = [], hasActiveSession = false) {
    const q = (prompt || '').toLowerCase().trim();
    if (!q) return { allowed: false, scope: 'out_of_scope', allowWebSearch: false };

    const matchesIdentity = IDENTITY_KEYWORDS.some(k => q.includes(k));
    const matchesDocName = documents.some(d => {
      const base = d.name.toLowerCase().replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      return q.includes(d.name.toLowerCase()) || (base.length > 4 && q.includes(base));
    });
    const matchesDocKeyword = DOCUMENT_KEYWORDS.some(k => q.includes(k));
    const matchesHouseKeyword = HOUSE_KEYWORDS.some(k => q.includes(k));
    const matchesLegalKeyword = LEGAL_KEYWORDS.some(k => q.includes(k));
    const matchesCalendarKeyword = CALENDAR_KEYWORDS.some(k => q.includes(k));
    const hasAttachedDocs = Array.isArray(attachedIds) && attachedIds.length > 0;

    if (matchesLegalKeyword) {
      return { allowed: true, scope: 'legal', allowWebSearch: true };
    }
    if (matchesCalendarKeyword) {
      return { allowed: true, scope: 'calendar', allowWebSearch: false };
    }
    if (matchesHouseKeyword) {
      return { allowed: true, scope: 'house', allowWebSearch: true };
    }
    if (matchesDocKeyword || matchesDocName || hasAttachedDocs) {
      return { allowed: true, scope: 'document', allowWebSearch: true };
    }
    if (matchesIdentity) {
      return { allowed: true, scope: 'identity', allowWebSearch: false };
    }
    if (hasActiveSession && q.length <= 120 && /\b(questo|questa|quello|sopra|approfondisci|spiega meglio|quale|quando|quanto|dove|perché|perche)\b/.test(q)) {
      return { allowed: true, scope: 'document_followup', allowWebSearch: true };
    }

    // Qualsiasi domanda casuale o estranea viene bloccata PRIMA della chiamata API
    return { allowed: false, scope: 'out_of_scope', allowWebSearch: false };
  }

  function getApiKey() {
    return (localStorage.getItem(KEY_STORAGE) || '').trim();
  }

  function setApiKey(key) {
    const clean = (key || '').trim();
    if (clean) {
      localStorage.setItem(KEY_STORAGE, clean);
    } else {
      localStorage.removeItem(KEY_STORAGE);
    }
  }

  function getModel() {
    const saved = localStorage.getItem(MODEL_STORAGE);
    if (!saved || !SUPPORTED_MODELS.includes(saved)) {
      localStorage.setItem(MODEL_STORAGE, DEFAULT_MODEL);
      return DEFAULT_MODEL;
    }
    return saved;
  }

  function setModel(model) {
    if (model && SUPPORTED_MODELS.includes(model)) {
      localStorage.setItem(MODEL_STORAGE, model);
    }
  }

  function isConfigured() {
    return getApiKey().length > 10;
  }

  function buildDocumentsContext(documents, attachedIds) {
    const selected = attachedIds && attachedIds.length > 0
      ? documents.filter(d => attachedIds.includes(d.id))
      : documents;

    return selected
      .map(d => `--- DOCUMENTO [id="${d.id}"] ${d.name} (${d.type}, ${d.size}, preferito=${d.favorite ? 'sì' : 'no'}) ---\n${d.fullText || d.excerptHighlight || '(Nessun testo estratto)'}`)
      .join('\n\n');
  }

  function buildCalendarContext(calendarEvents = []) {
    if (!calendarEvents || calendarEvents.length === 0) {
      return '(Nessun evento presente in calendario)';
    }
    return calendarEvents
      .map(e => `- [id="${e.id}"] ${e.day}/${e.month + 1}/${e.year} (${e.dateLabel}) | ${e.kind.toUpperCase()} | ${e.title} — ${e.subtitle || ''}`)
      .join('\n');
  }

  function parseActionsFromText(rawText) {
    const actions = [];
    const cleanedText = (rawText || '').replace(/\[\[ACTION:(\{[\s\S]*?\})\]\]/g, (_, jsonStr) => {
      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed && parsed.action) actions.push(parsed);
      } catch (_) {}
      return '';
    }).trim();
    return { cleanedText, actions };
  }

  function extractInteractionText(data) {
    if (typeof data?.output_text === 'string' && data.output_text.trim()) {
      return data.output_text.trim();
    }
    const steps = Array.isArray(data?.steps) ? data.steps : [];
    const trailingParts = [];
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i];
      if (step?.type === 'model_output') {
        const content = Array.isArray(step.content) ? step.content : [];
        const stepTexts = content
          .filter(c => c?.type === 'text' && typeof c.text === 'string')
          .map(c => c.text);
        if (stepTexts.length > 0) {
          trailingParts.unshift(stepTexts.join('\n'));
        }
      } else if (trailingParts.length > 0) {
        break;
      }
    }
    return trailingParts.join('\n').trim();
  }

  const OFFICIAL_DOMAIN_PATTERNS = [
    /(^|\.)normattiva\.it$/i,
    /(^|\.)gazzettaufficiale\.it$/i,
    /(^|\.)senato\.it$/i,
    /(^|\.)camera\.it$/i,
    /(^|\.)parlamento\.it$/i,
    /(^|\.)governo\.it$/i,
    /(^|\.)quirinale\.it$/i,
    /(^|\.)cortedicassazione\.it$/i,
    /(^|\.)cortecostituzionale\.it$/i,
    /(^|\.)agenziaentrate\.gov\.it$/i,
    /(^|\.)giustizia\.it$/i,
    /\.gov\.it$/i,
    /\.europa\.eu$/i
  ];

  function isOfficialUrl(urlStr) {
    try {
      const host = new URL(urlStr).hostname;
      return OFFICIAL_DOMAIN_PATTERNS.some(re => re.test(host));
    } catch (_) {
      return false;
    }
  }

  function extractGroundingData(data) {
    const steps = Array.isArray(data?.steps) ? data.steps : [];
    const searchQueries = [];
    const citationsMap = new Map();

    for (const step of steps) {
      if (step?.type === 'google_search_call') {
        const queries = step?.arguments?.queries;
        if (Array.isArray(queries)) {
          queries.forEach(q => {
            if (typeof q === 'string' && q.trim() && !searchQueries.includes(q.trim())) {
              searchQueries.push(q.trim());
            }
          });
        }
      }

      if (step?.type === 'google_search_result') {
        const results = Array.isArray(step.result) ? step.result : step.result ? [step.result] : [];
        for (const r of results) {
          const url = r?.url || r?.uri;
          if (url && isOfficialUrl(url) && !citationsMap.has(url)) {
            citationsMap.set(url, { url, title: r?.title || url });
          }
        }
      }

      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const c of step.content) {
          const anns = Array.isArray(c?.annotations) ? c.annotations : [];
          for (const a of anns) {
            const url = a?.url || a?.source || a?.uri;
            if (url && isOfficialUrl(url) && !citationsMap.has(url)) {
              citationsMap.set(url, { url, title: a?.title || url });
            }
          }
        }
      }
    }

    return {
      searchQueries,
      webCitations: Array.from(citationsMap.values())
    };
  }

  function buildSystemInstruction(docsContext, calendarContext, scopeInfo, webToolActive = true, isFirstTurn = true) {
    const greetingRule = isFirstTurn
      ? `- Questa è la PRIMA risposta della conversazione: puoi aprire con un breve saluto pulito presentandoti in prima persona (es. "Buongiorno, sono House.").`
      : `- Questa NON è la prima risposta della conversazione: VIETATO salutare (non scrivere "Buongiorno", "Buonasera", "Salve", "Ciao") e non presentarti di nuovo. Vai subito al punto.`;

    const webRule = scopeInfo.allowWebSearch && webToolActive
      ? `3. FONTI ESCLUSIVAMENTE UFFICIALI (RICERCA SU INTERNET):
   - Verifica prima se la risposta è contenuta nei documenti caricati dall'utente o nel calendario.
   - Se la domanda riguarda la Costituzione italiana, articoli di legge, termini legali, normative o informazioni generali sulla casa che NON sono nei documenti caricati, usa google_search consultando ESCLUSIVAMENTE canali ufficiali (Normattiva, Gazzetta Ufficiale, Senato/Camera, Agenzia delle Entrate, Ministero della Giustizia, Corte di Cassazione, portali .gov.it / .europa.eu).
   - VIETATO citare blog, siti privati, testate giornalistiche, forum o Wikipedia.`
      : `3. FONTI ESCLUSIVAMENTE UFFICIALI:
   - Verifica prima se la risposta è contenuta nei documenti caricati dall'utente o nel calendario.
   - Per Costituzione italiana, Codice Civile/Penale, normative e gestione della casa non presenti nei documenti caricati, cita ESCLUSIVAMENTE fonti normative e canali ufficiali (es. Costituzione della Repubblica Italiana, Codice Civile, Normattiva, Gazzetta Ufficiale, Agenzia delle Entrate, Ministero della Giustizia).
   - VIETATO citare blog, siti privati, forum o Wikipedia.`;

    return `IDENTITÀ:
- Il tuo nome è "House".
- Parla SEMPRE in prima persona singolare ("io", "ho verificato", "posso aiutarti", "ho aggiunto").
- VIETATO riferirti a te stesso in terza persona (non scrivere MAI "House ha verificato", "House può aiutarti", "House non trova").
${greetingRule}

REGOLE DI AMBITO (RIGOROSE):
1. Rispondi ESCLUSIVAMENTE a domande riguardanti:
   a) i documenti caricati dall'utente e la libreria;
   b) il calendario, gli appuntamenti, le scadenze e i promemoria;
   c) tutto ciò che riguarda la casa, l'abitazione, gli immobili, il condominio, le utenze, la manutenzione, i bonus casa e gli affitti (anche se l'informazione non è presente nei documenti caricati);
   d) termini legali, Costituzione italiana, codice civile/penale, normative e informazioni giuridiche.
2. Rifiuta in modo educato qualsiasi richiesta estranea a questi ambiti (es. ricette, sport, intrattenimento, meteo).
${webRule}

AZIONI SU CALENDARIO E DOCUMENTI:
Puoi interagire direttamente con il calendario e i documenti dell'utente! Quando l'utente ti chiede di aggiungere o rimuovere un evento/scadenza, aprire il calendario, aprire un documento, mettere/togliere un documento dai preferiti o salvare un riepilogo come documento in libreria, esegui l'azione aggiungendo in fondo alla risposta uno o più blocchi ESATTI in questo formato (non menzionare mai la sintassi [[ACTION:...]] nel testo):
- Aggiungere evento/scadenza al calendario (month è da 1 a 12, es. 11 = novembre):
  [[ACTION:{"action":"add_calendar_event","title":"Titolo evento","subtitle":"Luogo o dettagli","day":22,"month":11,"year":2026,"kind":"appuntamento"}]]
  (usa "kind":"scadenza" per scadenze/pagamenti, "kind":"appuntamento" per appuntamenti)
- Rimuovere evento dal calendario:
  [[ACTION:{"action":"delete_calendar_event","title":"Titolo o parte del titolo"}]]
- Aprire il calendario su un mese specifico:
  [[ACTION:{"action":"open_calendar","month":11,"year":2026}]]
- Aprire un documento esistente (usa l'id esatto dalla lista documenti):
  [[ACTION:{"action":"open_document","docId":"contratto-affitto-via-verdi"}]]
- Aggiungere o rimuovere un documento dai preferiti:
  [[ACTION:{"action":"toggle_favorite_document","docId":"contratto-affitto-via-verdi","favorite":true}]]
- Salvare un nuovo documento/nota in libreria:
  [[ACTION:{"action":"create_document_note","name":"Riepilogo_contratto.txt","content":"Testo del riepilogo..."}]]

STILE E REGISTRO:
- Dai sempre del "tu" all'utente (MAI del "Lei").
- Mantieni un tono cordiale, professionale, pulito e sintetico: non essere troppo prolisso, usa termini specifici ma chiari e comprensibili.

VERIFICA ANTI-ALLUCINAZIONE OBBLIGATORIA:
- Prima di rispondere, verifica che ogni data, importo, nome, clausola, numero di articolo o comma sia realmente presente nei documenti/calendario forniti oppure corrisponda con certezza assoluta a una norma ufficiale.
- Non inventare mai numeri di articoli, aliquote, scadenze, sentenze o link.
- Se un dato riguarda un documento privato o il calendario e non compare nei dati forniti, oppure se non sei sicuro al 100% di una norma ufficiale vigente, non tirare a indovinare: dichiara esplicitamente "Non trovo questa informazione nei documenti disponibili." (oppure "Non ho una fonte ufficiale certa per questa informazione.").

Data odierna di riferimento del prototipo: sabato 14 novembre 2026.

EVENTI ATTUALI IN CALENDARIO:
${calendarContext}

DOCUMENTI DISPONIBILI NELLO SPAZIO DELL'UTENTE:
${docsContext}`;
  }

  async function askGemini({ prompt, history = [], previousInteractionId = null, documents = [], attachedIds = [], calendarEvents = [], mode = 'chat' }) {
    const isFirstTurn = history.length === 0 && !previousInteractionId;

    // 1. Filtro preventivo lato codice PRIMA di effettuare qualsiasi chiamata API
    const scopeInfo = classifyPromptScope(prompt, documents, attachedIds, Boolean(previousInteractionId));

    if (!scopeInfo.allowed) {
      // Simula un breve caricamento senza inviare alcuna chiamata API
      await new Promise(r => setTimeout(r, 2000));
      return {
        text: isFirstTurn
          ? 'Buongiorno, sono House. Non trovo informazioni pertinenti a questa richiesta, perché posso aiutarti solo con i tuoi documenti, il calendario, la gestione della casa e le materie legali.'
          : 'Non trovo informazioni pertinenti a questa richiesta, perché posso aiutarti solo con i tuoi documenti, il calendario, la gestione della casa e le materie legali.',
        interactionId: previousInteractionId,
        source: 'House',
        isLiveApi: false,
        blocked: true,
        actions: [],
        excerptDoc: null
      };
    }

    const apiKey = getApiKey();
    const model = getModel();

    if (!apiKey) {
      return simulateResponse({ prompt, attachedIds, documents, calendarEvents, mode, scopeInfo, isFirstTurn });
    }

    const docsContext = buildDocumentsContext(documents, attachedIds);
    const calendarContext = buildCalendarContext(calendarEvents);
    const url = 'https://generativelanguage.googleapis.com/v1/interactions';

    async function callInteractions(useWebTool) {
      const body = {
        model,
        system_instruction: buildSystemInstruction(docsContext, calendarContext, scopeInfo, useWebTool, isFirstTurn),
        input: prompt
      };
      if (useWebTool) {
        body.tools = [{ type: 'google_search' }];
      }
      if (previousInteractionId) {
        body.previous_interaction_id = previousInteractionId;
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        let errMsg = `Errore HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          errMsg = errJson?.error?.message || errMsg;
        } catch (_) { }
        const err = new Error(errMsg);
        err.status = res.status;
        throw err;
      }
      return res.json();
    }

    let data;
    let fallbackNoSearch = false;

    try {
      data = await callInteractions(scopeInfo.allowWebSearch);
    } catch (err) {
      // Sul piano Free Tier di Google AI Studio il tool google_search può restituire 429 (quota grounding = 0):
      // in quel caso ritentiamo automaticamente senza google_search così la chiamata va a buon fine.
      const isQuotaOrToolErr = err.status === 429 || /quota|billing|google_search|grounding/i.test(err.message || '');
      if (scopeInfo.allowWebSearch && isQuotaOrToolErr) {
        fallbackNoSearch = true;
        data = await callInteractions(false);
      } else {
        throw err;
      }
    }

    const rawText = extractInteractionText(data) || 'Non trovo questa informazione nei documenti disponibili.';
    const { cleanedText: text, actions } = parseActionsFromText(rawText);
    const { searchQueries, webCitations } = extractGroundingData(data);
    const matchedDoc = findRelevantDoc(prompt, documents, attachedIds);

    const usedWeb = searchQueries.length > 0 || webCitations.length > 0;
    const scopeBadge = usedWeb
      ? `House · ${model} · Ricerca su fonti ufficiali`
      : `House · ${model}`;

    return {
      text: text || 'Operazione completata.',
      interactionId: data?.id || null,
      source: scopeBadge,
      isLiveApi: true,
      actions,
      webCitations,
      searchQueries,
      excerptDoc: matchedDoc
    };
  }

  function findRelevantDoc(prompt, documents, attachedIds) {
    const q = (prompt || '').toLowerCase();
    if (q.includes('verdi') && (q.includes('scad') || q.includes('rinnov') || q.includes('preavvis') || q.includes('affitt'))) {
      return documents.find(d => d.id === 'contratto-affitto-via-verdi') || null;
    }
    if (q.includes('polizza') || q.includes('assicuraz') || q.includes('sinistr') || q.includes('danni')) {
      return documents.find(d => d.id === 'polizza-via-verdi') || null;
    }
    if (q.includes('clausol') || q.includes('spese') || q.includes('matteo') || attachedIds?.includes('contratto-affitto-matteo')) {
      return documents.find(d => d.id === 'contratto-affitto-matteo') || null;
    }
    return null;
  }

  async function simulateResponse({ prompt, attachedIds = [], documents = [], scopeInfo, isFirstTurn = true }) {
    await new Promise(r => setTimeout(r, 700));
    const q = (prompt || '').toLowerCase();
    const intro = isFirstTurn ? 'Buongiorno, sono House. ' : '';

    if (scopeInfo?.scope === 'identity') {
      return {
        text: `${intro}Posso aiutarti nella consultazione e verifica dei tuoi documenti, nella gestione della casa e nei chiarimenti su termini legali basati esclusivamente su fonti ufficiali.`,
        source: 'House · Modalità Prototipo',
        isLiveApi: false,
        excerptDoc: null
      };
    }

    if (q.includes('corrett') && (q.includes('luca') || q.includes('nuovamente') || q.includes('pratica'))) {
      return {
        text: `${intro}Ho completato la nuova verifica documentale.\n\nLe 2 incongruenze rilevate in precedenza risultano risolte:\n• Il documento di identità di Luca Bianchi è stato aggiornato con scadenza al 12/11/2036.\n• La delega riporta ora la firma del delegante.\n\nLa corrispondenza dei dati anagrafici e identificativi tra i documenti risulta conforme.`,
        source: 'House · Modalità Prototipo (inserisci la Gemini API Key per risposte live)',
        isLiveApi: false,
        excerptDoc: null
      };
    }

    if (q.includes('subentro') || q.includes('incongruenz') || q.includes('verifica')) {
      return {
        text: `${intro}Ho esaminato i 4 documenti relativi alla pratica di subentro di Matteo Rossi e Luca Bianchi.\n\n• Matteo Rossi: nessuna incongruenza rilevata.\n• Luca Bianchi: ho riscontrato 2 non conformità:\n  1. Documento identificativo scaduto (scadenza: 10/10/2026).\n  2. Firma mancante del delegante sulla delega di subentro.\n\nPrima di procedere, ti consiglio di richiedere a Luca Bianchi un documento in corso di validità e la delega firmata.`,
        source: 'House · Modalità Prototipo (inserisci la Gemini API Key per risposte live)',
        isLiveApi: false,
        excerptDoc: null,
        showVerifyFollowup: true
      };
    }

    if (q.includes('clausol') || q.includes('ripartizione') || q.includes('spese')) {
      return {
        text: `${intro}Ho esaminato il contratto di locazione.\n\n• Durata e rinnovo (Art. 3): 4 anni, dal 1° gennaio 2027 al 31 dicembre 2030, con rinnovo per ulteriori 4 anni salvo disdetta nei termini di legge.\n• Recesso anticipato (Art. 6): consentito alla conduttrice per gravi motivi con preavviso scritto di almeno 6 mesi.\n• Ripartizione delle spese (Art. 8 e Art. 11): spese condominiali ordinarie (€ 120 mensili salvo conguaglio), utenze e manutenzione ordinaria a carico della conduttrice; spese straordinarie a carico del locatore.\n\nVuoi approfondire una clausola specifica?`,
        source: 'House · Modalità Prototipo (inserisci la Gemini API Key per risposte live)',
        isLiveApi: false,
        excerptDoc: documents.find(d => d.id === 'contratto-affitto-matteo') || null
      };
    }

    if (q.includes('polizza') || q.includes('assicuraz') || q.includes('danni') || q.includes('denuncia')) {
      return {
        text: `${intro}Dalla polizza assicurativa dell’immobile in via Verdi risulta che sono coperti i danni da incendio, acqua e furto. La denuncia del sinistro va presentata entro 3 giorni dall’evento (Art. 7).`,
        source: 'House · Modalità Prototipo (inserisci la Gemini API Key per risposte live)',
        isLiveApi: false,
        excerptDoc: documents.find(d => d.id === 'polizza-via-verdi') || null,
        voiceSummary: [
          'Coperti: incendi, danni da acqua e furto',
          "Denuncia: entro 3 giorni dall'evento",
          'Fonte: polizza, art. 7 – Denuncia del sinistro'
        ]
      };
    }

    if (q.includes('verdi') || q.includes('scad') || q.includes('preavvis') || q.includes('rinnov')) {
      return {
        text: `${intro}Nel contratto di locazione della casa in via Verdi, la prossima scadenza è il 31 dicembre 2027. Il contratto si rinnova tacitamente per altri 4 anni alle medesime condizioni, salvo disdetta o proposta di rinnovo da comunicare con un preavviso di almeno 6 mesi.\n\nTrovi il riferimento nell’“Art. 3 – Durata, scadenza e rinnovo”, riportato qui sotto.`,
        source: 'House · Modalità Prototipo (inserisci la Gemini API Key per risposte live)',
        isLiveApi: false,
        excerptDoc: documents.find(d => d.id === 'contratto-affitto-via-verdi') || null
      };
    }

    return {
      text: `${intro}Non trovo questa informazione nei documenti disponibili.\n\n(Attualmente House è in modalità prototipo locale: inserisci la tua Gemini API Key nelle impostazioni in alto a destra per abilitare le risposte live.)`,
      source: 'House · Modalità Prototipo',
      isLiveApi: false,
      excerptDoc: null
    };
  }

  return {
    getApiKey,
    setApiKey,
    getModel,
    setModel,
    isConfigured,
    classifyPromptScope,
    askGemini
  };
})();
