// Main interactive engine for "H · Spazio Documenti" HTML Prototype
// Faithfully implements all screens, tabs, flows, variables, and modals from Figma
// + real editable prompt input & Google AI Studio Gemini API integration.

(() => {
  const DATA = window.PROTOTYPE_DATA;
  const Gemini = window.GeminiClient;

  // ===== APPLICATION STATE =====
  const state = {
    tabs: [
      { id: 'home', type: 'home', title: 'Home', closable: false }
    ],
    activeTabId: 'home',
    history: [],
    documents: DATA.documents.map(d => ({ ...d })),
    calendarEvents: DATA.initialCalendarEvents.map(e => ({ ...e })),
    calendarMonth: 10, // November (0-indexed)
    calendarYear: 2026,

    // Prompt bar state
    attachedDocIds: [],
    homePromptReady: false,
    drafts: {},

    // Active chat sessions per tabId
    chats: {},
    chatCounter: 0,

    // Library state
    librarySearch: '',
    librarySelectedIds: [],
    libraryIntent: null, // null | 'contratto' | 'verifica'

    // Upload & OCR flow state
    uploadFlow: {
      step: 'pick', // 'pick' | 'ocr-choice' | 'processing' | 'done'
      file: null,
      usedOcr: false,
      ocrItems: [],
      ocrConfirmedCheck: false,
      editingOcrId: null
    },

    // Voice chat state
    voice: {
      step: 'listening', // 'listening' | 'transcription' | 'thinking' | 'response' | 'speaking'
      transcript: "Nel contratto d’affitto della casa in via Verdi, quando scade il contratto e qual è il preavviso richiesto per il rinnovo?",
      lastQuestion: "Nella polizza dell'assicurazione della casa in via Verdi, quali danni sono coperti e entro quanto devo fare la denuncia?",
      lastAnswer: "La polizza copre incendi, danni da acqua e furto. La denuncia va presentata entro 3 giorni dall'evento.",
      summaryBullets: [
        'Coperti: incendi, danni da acqua e furto',
        "Denuncia: entro 3 giorni dall'evento",
        'Fonte: polizza, art. 7 – Denuncia del sinistro'
      ],
      isRecording: false
    }
  };

  // DOM References
  const elTabsStrip = document.getElementById('tabs-strip');
  const elViewport = document.getElementById('screen-viewport');
  const elPromptWrapper = document.getElementById('prompt-bar-wrapper');
  const elPromptForm = document.getElementById('prompt-form');
  const elPromptInput = document.getElementById('prompt-input');
  const elAttachedChips = document.getElementById('attached-chips');
  const elModalBackdrop = document.getElementById('modal-backdrop');
  const elModalContainer = document.getElementById('modal-container');
  const elToast = document.getElementById('toast');
  const elNativeFile = document.getElementById('native-file-input');
  const elApiDot = document.getElementById('api-dot');
  const elApiStatusLabel = document.getElementById('api-status-label');
  const elAvatarLetter = document.getElementById('user-avatar-letter');

  const MONTH_NAMES = [
    'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
  ];
  const MONTH_SHORT = [
    'GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU',
    'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'
  ];

  // ===== HIDDEN SEQUENTIAL API QUEUE (APPARENT PARALLELISM ACROSS TABS) =====
  const apiQueue = [];
  let isProcessingApiQueue = false;

  function enqueueApiCall(jobFn) {
    return new Promise((resolve, reject) => {
      apiQueue.push({ jobFn, resolve, reject });
      drainApiQueue();
    });
  }

  async function drainApiQueue() {
    if (isProcessingApiQueue) return;
    isProcessingApiQueue = true;
    while (apiQueue.length > 0) {
      const { jobFn, resolve, reject } = apiQueue.shift();
      try {
        const res = await jobFn();
        resolve(res);
      } catch (err) {
        reject(err);
      }
    }
    isProcessingApiQueue = false;
  }

  function buildShortChatTitle(promptText, fallback = 'Nuova chat') {
    const clean = (promptText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return fallback;
    return clean.length > 28 ? `${clean.slice(0, 28).trim()}…` : clean;
  }

  function createNewChatTab({ title = 'Nuova chat', mode = 'trova', sourceDocIds = [] } = {}) {
    state.chatCounter += 1;
    const chatId = `chat-${state.chatCounter}-${Date.now()}`;
    state.chats[chatId] = {
      messages: [],
      sourceDocIds: [...sourceDocIds],
      loading: false,
      unread: false,
      lastInteractionId: null
    };
    openOrFocusTab({ id: chatId, type: 'chat', title, mode, closable: true });
    elPromptInput.focus();
    return chatId;
  }

  // ===== UTILITIES =====
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.add('hidden'), 3200);
  }

  function updateApiBadge() {
    if (Gemini.isConfigured()) {
      elApiDot.classList.add('connected');
      elApiStatusLabel.textContent = `Gemini · ${Gemini.getModel()}`;
    } else {
      elApiDot.classList.remove('connected');
      elApiStatusLabel.textContent = 'Gemini API (Demo)';
    }
  }

  function getActiveTab() {
    return state.tabs.find(t => t.id === state.activeTabId) || state.tabs[0];
  }

  function openOrFocusTab(tabConfig) {
    const prev = state.activeTabId;
    if (prev) {
      state.drafts[prev] = elPromptInput.value;
    }
    if (prev && prev !== tabConfig.id) {
      state.history.push(prev);
    }
    const existing = state.tabs.find(t => t.id === tabConfig.id);
    if (existing) {
      Object.assign(existing, tabConfig);
    } else {
      state.tabs.push(tabConfig);
    }
    state.activeTabId = tabConfig.id;
    if (state.chats[tabConfig.id]) {
      state.chats[tabConfig.id].unread = false;
    }
    elPromptInput.value = state.drafts[tabConfig.id] || '';
    render();
  }

  function closeTab(tabId) {
    const idx = state.tabs.findIndex(t => t.id === tabId);
    if (idx === -1) return;
    if (state.tabs.length === 1) {
      state.tabs = [{ id: 'home', type: 'home', title: 'Home', closable: false }];
      state.activeTabId = 'home';
      render();
      return;
    }
    state.tabs.splice(idx, 1);
    if (state.activeTabId === tabId) {
      const next = state.tabs[Math.max(0, idx - 1)];
      state.activeTabId = next.id;
    }
    render();
  }

  function goBack() {
    while (state.history.length > 0) {
      const prevId = state.history.pop();
      if (state.tabs.some(t => t.id === prevId) && prevId !== state.activeTabId) {
        state.activeTabId = prevId;
        render();
        return;
      }
    }
    openOrFocusTab({ id: 'home', type: 'home', title: 'Home', closable: false });
  }

  // ===== TAB BAR RENDER =====
  function getTabIconSvg(type) {
    if (type === 'home') {
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
    }
    if (type === 'library') {
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" stroke-width="2"/><path d="M3 10H21M9 4V20" stroke="currentColor" stroke-width="1.8"/></svg>`;
    }
    if (type === 'calendar') {
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="3" y="5" width="18" height="16" rx="3" stroke="currentColor" stroke-width="2"/><path d="M3 10H21M8 3V6M16 3V6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    }
    if (type === 'voice') {
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="5" y="10" width="2.5" height="4" rx="1" fill="currentColor"/><rect x="10.75" y="5" width="2.5" height="14" rx="1" fill="currentColor"/><rect x="16.5" y="8" width="2.5" height="8" rx="1" fill="currentColor"/></svg>`;
    }
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 4h8l4 4v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" stroke="currentColor" stroke-width="2"/><path d="M9 12h6M9 16h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  }

  function renderTabs() {
    elTabsStrip.innerHTML = state.tabs
      .map(tab => {
        const isActive = tab.id === state.activeTabId;
        const chat = tab.type === 'chat' ? state.chats[tab.id] : null;
        const statusIndicator = chat?.loading
          ? '<span class="tab-status-spinner" title="Elaborazione in corso"></span>'
          : chat?.unread && !isActive
            ? '<span class="tab-status-unread" title="Nuova risposta pronta"></span>'
            : '';
        return `
          <div class="tab-item ${isActive ? 'active' : ''}" data-tab-id="${esc(tab.id)}">
            <span class="tab-icon">${statusIndicator || getTabIconSvg(tab.type)}</span>
            <span class="tab-title">${esc(tab.title)}</span>
            <button class="tab-close" data-close-tab="${esc(tab.id)}" title="Chiudi scheda">×</button>
          </div>
        `;
      })
      .join('');

    elTabsStrip.querySelectorAll('.tab-item').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target.closest('.tab-close')) return;
        const id = el.dataset.tabId;
        if (id !== state.activeTabId) {
          state.drafts[state.activeTabId] = elPromptInput.value;
          state.history.push(state.activeTabId);
          state.activeTabId = id;
          if (state.chats[id]) state.chats[id].unread = false;
          elPromptInput.value = state.drafts[id] || '';
          render();
        }
      });
    });

    elTabsStrip.querySelectorAll('.tab-close').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        closeTab(btn.dataset.closeTab);
      });
    });
  }

  // ===== PROMPT BAR RENDER =====
  function renderAttachedChips() {
    if (state.attachedDocIds.length === 0) {
      elAttachedChips.innerHTML = '';
      return;
    }
    elAttachedChips.innerHTML = state.attachedDocIds
      .map(id => {
        const doc = state.documents.find(d => d.id === id);
        if (!doc) return '';
        return `
          <span class="attached-chip">
            <span class="pdf-badge">${esc(doc.type)}</span>
            <span>${esc(doc.name)}</span>
            <button type="button" data-remove-attach="${esc(id)}" title="Rimuovi allegato">×</button>
          </span>
        `;
      })
      .join('');

    elAttachedChips.querySelectorAll('[data-remove-attach]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.attachedDocIds = state.attachedDocIds.filter(x => x !== btn.dataset.removeAttach);
        renderAttachedChips();
      });
    });
  }

  function updatePromptBarVisibility(tab) {
    const hideOn = ['calendar', 'upload', 'voice'];
    if (hideOn.includes(tab.type)) {
      elPromptWrapper.classList.add('hidden');
    } else {
      elPromptWrapper.classList.remove('hidden');
      renderAttachedChips();
    }
  }

  // ===== MAIN RENDER DISPATCH =====
  function render() {
    const tab = getActiveTab();
    renderTabs();
    updatePromptBarVisibility(tab);
    updateApiBadge();

    // Avatar letter matches Figma (M on home/library/calendar/upload, P on chat/voice, R on verify)
    if (tab.type === 'chat' && tab.mode === 'verifica') elAvatarLetter.textContent = 'R';
    else if (tab.type === 'chat' || tab.type === 'voice') elAvatarLetter.textContent = 'P';
    else elAvatarLetter.textContent = 'M';

    if (tab.type === 'home') renderHome();
    else if (tab.type === 'chat') renderChat(tab);
    else if (tab.type === 'library') renderLibrary();
    else if (tab.type === 'calendar') renderCalendar();
    else if (tab.type === 'upload') renderUploadFlow();
    else if (tab.type === 'voice') renderVoiceFlow();
  }

  // ===== SCREEN 1: HOMEPAGE =====
  function renderHome() {
    const upcoming = state.calendarEvents
      .filter(e => e.year === 2026 && ((e.month === 10 && e.day >= 18) || e.month > 10))
      .slice(0, 2);

    elViewport.innerHTML = `
      <div class="home-container">
        <div class="home-hero">
          <h1>Come posso aiutarti?</h1>
          <p>Un unico spazio per capire, trovare e verificare i tuoi documenti.</p>
        </div>

        <div class="home-cards-grid">
          <button class="action-card" id="card-contratto">
            <div>
              <h2>Capire il contratto</h2>
              <p>Esplora le clausole, la durata, il rinnovo e la ripartizione delle spese.</p>
            </div>
            <span class="action-card-cta">Apri la libreria →</span>
          </button>

          <button class="action-card" id="card-trova">
            <div>
              <h2>Trovare un’informazione</h2>
              <p>Fai una domanda e trova la risposta nei documenti già presenti.</p>
            </div>
            <span class="action-card-cta">Fai una domanda →</span>
          </button>

          <button class="action-card" id="card-verifica">
            <div>
              <h2>Verificare i documenti</h2>
              <p>Confronta più documenti e individua dati mancanti o incongruenze.</p>
            </div>
            <span class="action-card-cta">Seleziona i documenti →</span>
          </button>

          <button class="action-card" id="card-carica">
            <div>
              <h2>Caricare nuovi documenti</h2>
              <p>Aggiungi dal tuo PC un documento JPEG o PDF, con scansione OCR facoltativa.</p>
            </div>
            <span class="action-card-cta">Carica un documento →</span>
          </button>
        </div>

        <div class="home-section-header">
          <h3>Il tuo calendario</h3>
          <button class="text-link-green" id="btn-home-library-link">La tua libreria →</button>
        </div>

        <div class="home-calendar-widget" id="home-calendar-widget">
          <div class="cal-today-box">
            <span class="day-name">SABATO</span>
            <span class="day-num">14</span>
            <span class="month-name">NOVEMBRE</span>
          </div>
          <div class="cal-widget-events">
            ${upcoming
              .map(
                ev => `
              <div class="cal-event-strip ${esc(ev.color)}">
                <span class="cal-event-date">${esc(ev.dateLabel)}</span>
                <div>
                  <div class="cal-event-title">${esc(ev.title)}</div>
                  <div class="cal-event-sub">${esc(ev.subtitle)}</div>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
          <div class="cal-widget-cta">
            <h4>Tutti i tuoi impegni, qui.</h4>
            <p>Aggiungi appuntamenti e scadenze.</p>
            <span>Apri calendario →</span>
          </div>
        </div>

        ${
          state.homePromptReady
            ? `
          <div class="demo-suggestions-bar">
            <span style="font-size:13px;color:#616161;font-weight:500;">Prompt rapido dal prototipo:</span>
            <button class="demo-chip" id="chip-demo-verdi">
              Nel contratto d’affitto della casa in via Verdi, quando scade il contratto e qual è il preavviso richiesto per il rinnovo?
            </button>
          </div>
        `
            : ''
        }
      </div>
    `;

    document.getElementById('card-contratto').addEventListener('click', () => {
      state.libraryIntent = 'contratto';
      state.librarySelectedIds = ['contratto-affitto-matteo'];
      openOrFocusTab({ id: 'library', type: 'library', title: 'Library', closable: true });
    });

    document.getElementById('card-trova').addEventListener('click', () => {
      state.homePromptReady = true;
      renderHome();
      elPromptInput.value =
        'Nel contratto d’affitto della casa in via Verdi, quando scade il contratto e qual è il preavviso richiesto per il rinnovo?';
      elPromptInput.focus();
      elPromptInput.select();
    });

    document.getElementById('card-verifica').addEventListener('click', () => {
      state.libraryIntent = 'verifica';
      state.librarySelectedIds = ['subentro-matteo', 'allegati-matteo', 'subentro-luca', 'allegati-luca'];
      openOrFocusTab({ id: 'library', type: 'library', title: 'Library', closable: true });
    });

    document.getElementById('card-carica').addEventListener('click', () => {
      state.uploadFlow.step = 'pick';
      state.uploadFlow.file = null;
      openOrFocusTab({ id: 'upload', type: 'upload', title: 'Caricare documenti', closable: true });
    });

    document.getElementById('btn-home-library-link').addEventListener('click', () => {
      state.libraryIntent = null;
      state.librarySelectedIds = [];
      openOrFocusTab({ id: 'library', type: 'library', title: 'Library', closable: true });
    });

    document.getElementById('home-calendar-widget').addEventListener('click', () => {
      openOrFocusTab({ id: 'calendar', type: 'calendar', title: 'Calendario', closable: true });
    });

    const demoChip = document.getElementById('chip-demo-verdi');
    if (demoChip) {
      demoChip.addEventListener('click', () => {
        submitPrompt(demoChip.textContent.trim());
      });
    }
  }

  // ===== SCREEN 2: CHAT / AI ANALYSIS (Trovare un'informazione, Capire il contratto, Verificare i documenti) =====
  function renderChat(tab) {
    const chat = state.chats[tab.id] || { messages: [], sourceDocIds: [], loading: false };
    const sourceDocs = chat.sourceDocIds
      .map(id => state.documents.find(d => d.id === id))
      .filter(Boolean);

    elViewport.innerHTML = `
      <div class="sub-nav-row" style="justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:12px;">
          <button class="back-circle-btn" id="btn-screen-back" title="Indietro">←</button>
          <span class="context-pill">${esc(tab.title)}</span>
        </div>
        <button class="btn-outline-pill" id="btn-inline-new-chat" style="padding:7px 14px;font-size:13.5px;">+ Nuova chat</button>
      </div>

      <div class="chat-layout">
        ${
          chat.messages.length === 0 && !chat.loading
            ? `
          <div class="chat-empty-state">
            <h2>Nuova chat con House</h2>
            <p>Scrivi qui sotto una domanda sui tuoi documenti, sul calendario, sulla casa o su una norma legale. Puoi aprire più chat contemporaneamente usando il pulsante <strong>+</strong> in alto.</p>
          </div>
        `
            : ''
        }
        ${
          sourceDocs.length > 0
            ? `
          <div class="chat-source-bar">
            <span class="chat-source-label">Source</span>
            ${sourceDocs
              .map(
                d => `
              <button class="source-file-pill" data-open-doc="${esc(d.id)}">
                <span class="pdf-badge">${esc(d.type)}</span>
                <span>${esc(d.name)}</span>
              </button>
            `
              )
              .join('')}
          </div>
        `
            : ''
        }

        <div class="chat-messages" id="chat-messages">
          ${chat.messages
            .map(m => {
              if (m.role === 'user') {
                return `
                  <div class="msg-user-wrap">
                    ${
                      m.attachmentLabel
                        ? `<div class="msg-user-attachment"><span class="pdf-badge">PDF</span> <span>${esc(m.attachmentLabel)}</span></div>`
                        : ''
                    }
                    <div class="msg-user-bubble">${esc(m.text)}</div>
                  </div>
                `;
              }
              return `
                <div class="msg-ai-block">
                  <p>${esc(m.text)}</p>
                  ${
                    m.excerptDoc && m.excerptDoc.excerptHighlight
                      ? `
                    <div class="doc-excerpt-card">
                      ${m.excerptDoc.excerptBefore ? `<div class="doc-excerpt-faded">${esc(m.excerptDoc.excerptBefore)}</div>` : ''}
                      <div class="doc-excerpt-title">${esc(m.excerptDoc.excerptTitle)}</div>
                      <div class="doc-excerpt-highlight">${esc(m.excerptDoc.excerptHighlight).replace(/\n/g, '<br/>')}</div>
                      ${m.excerptDoc.excerptAfter ? `<div class="doc-excerpt-faded">${esc(m.excerptDoc.excerptAfter)}</div>` : ''}
                      <div class="doc-excerpt-footer">
                        <button class="btn-outline-pill" data-open-doc="${esc(m.excerptDoc.id)}">Open file</button>
                        <span style="font-size:12px;color:#777;">${esc(m.excerptDoc.name)}</span>
                      </div>
                    </div>
                  `
                      : ''
                  }
                  ${
                    m.showVerifyFollowup && !chat.followupDone
                      ? `
                    <div class="verify-followup-banner">
                      <div>
                        <div style="font-weight:600;font-size:15px;">Hai ricevuto i documenti aggiornati da Luca Bianchi?</div>
                        <div style="font-size:13.5px;color:#616161;">Carica <strong>Allegati_Luca_Bianchi_CORRETTI.pdf</strong> per ripetere la verifica.</div>
                      </div>
                      <button class="btn-primary-pill" id="btn-verify-followup">Allega e riverifica →</button>
                    </div>
                  `
                      : ''
                  }
                  ${
                    m.executedActions && m.executedActions.length > 0
                      ? `
                    <div class="executed-actions-list">
                      ${m.executedActions
                        .map(
                          act => `
                        <div class="executed-action-pill">
                          <span>✓ ${esc(act.summary)}</span>
                          ${
                            act.ctaType === 'calendar'
                              ? `<button type="button" class="text-link-green" style="font-size:13px;" data-go-calendar="${act.month ?? ''}" data-go-year="${act.year ?? ''}">Apri calendario →</button>`
                              : act.ctaType === 'doc'
                                ? `<button type="button" class="text-link-green" style="font-size:13px;" data-open-doc="${esc(act.docId)}">Apri documento →</button>`
                                : act.ctaType === 'library'
                                  ? `<button type="button" class="text-link-green" style="font-size:13px;" data-go-library>Apri libreria →</button>`
                                  : ''
                          }
                        </div>
                      `
                        )
                        .join('')}
                    </div>
                  `
                      : ''
                  }
                  ${
                    (m.webCitations && m.webCitations.length > 0) || (m.searchQueries && m.searchQueries.length > 0)
                      ? `
                    <div class="web-sources-card">
                      <div class="web-sources-title">Fonti ufficiali consultate online</div>
                      ${
                        m.searchQueries && m.searchQueries.length > 0
                          ? `<div class="web-sources-queries">Ricerca eseguita: ${m.searchQueries.map(q => `<span>“${esc(q)}”</span>`).join(', ')}</div>`
                          : ''
                      }
                      ${
                        m.webCitations && m.webCitations.length > 0
                          ? `<div class="web-sources-links">
                              ${m.webCitations
                                .map(
                                  c => `<a class="web-source-link" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.title)} ↗</a>`
                                )
                                .join('')}
                            </div>`
                          : ''
                      }
                    </div>
                  `
                      : ''
                  }
                  ${m.source ? `<div class="msg-ai-meta">✦ ${esc(m.source)}</div>` : ''}
                </div>
              `;
            })
            .join('')}

          ${
            chat.loading
              ? `
            <div class="analyzing-pill">
              <span class="spinner"></span>
              <span>House sta elaborando la richiesta…</span>
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    document.getElementById('btn-screen-back').addEventListener('click', goBack);
    const btnInlineNewChat = document.getElementById('btn-inline-new-chat');
    if (btnInlineNewChat) {
      btnInlineNewChat.addEventListener('click', () => createNewChatTab());
    }

    elViewport.querySelectorAll('[data-open-doc]').forEach(btn => {
      btn.addEventListener('click', () => openDocumentModal(btn.dataset.openDoc));
    });

    elViewport.querySelectorAll('[data-go-calendar]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.goCalendar !== '' && !Number.isNaN(Number(btn.dataset.goCalendar))) {
          state.calendarMonth = Number(btn.dataset.goCalendar);
        }
        if (btn.dataset.goYear && !Number.isNaN(Number(btn.dataset.goYear))) {
          state.calendarYear = Number(btn.dataset.goYear);
        }
        openOrFocusTab({ id: 'calendar', type: 'calendar', title: 'Calendario', closable: true });
      });
    });

    elViewport.querySelectorAll('[data-go-library]').forEach(btn => {
      btn.addEventListener('click', () => {
        openOrFocusTab({ id: 'library', type: 'library', title: 'Library', closable: true });
      });
    });

    const followupBtn = document.getElementById('btn-verify-followup');
    if (followupBtn) {
      followupBtn.addEventListener('click', () => {
        chat.followupDone = true;
        // Add corrected doc to library & chat sources
        const correctedId = 'allegati-luca-corretti';
        if (!state.documents.some(d => d.id === correctedId)) {
          state.documents.unshift({
            id: correctedId,
            name: 'Allegati_Luca_Bianchi_CORRETTI.pdf',
            category: 'recent',
            favorite: false,
            size: '2 MB',
            type: 'PDF',
            ocrStatus: 'Verificato',
            fullText: `ALLEGATI LUCA BIANCHI (VERSIONE CORRETTA)
1) Documento identificativo aggiornato: scadenza 12/11/2036 (valido).
2) Delega di subentro: firmata dal delegante. Dati anagrafici e identificativi coerenti con il contratto di subentro.`
          });
        }
        if (!chat.sourceDocIds.includes(correctedId)) {
          chat.sourceDocIds.push(correctedId);
        }
        sendMessageInChat(
          tab.id,
          'Ho ricevuto i documenti corretti da Luca e li ho caricati. Puoi verificare nuovamente la pratica e controllare se ci sono ancora incongruenze?',
          'Allegati_Luca_Bianchi_CORRETTI.pdf · 2MB'
        );
      });
    }

    elViewport.scrollTop = elViewport.scrollHeight;
  }

  async function submitPrompt(rawText) {
    const text = (rawText || '').trim();
    if (!text) return;

    const currentTab = getActiveTab();
    let targetTabId = currentTab.id;

    if (currentTab.type !== 'chat') {
      const attached = state.attachedDocIds.length > 0
        ? [...state.attachedDocIds]
        : state.librarySelectedIds.length > 0
          ? [...state.librarySelectedIds]
          : [];

      let chatTitle = buildShortChatTitle(text, 'Nuova chat');
      let mode = 'trova';

      if (state.libraryIntent === 'contratto' || attached.includes('contratto-affitto-matteo')) {
        chatTitle = 'Capire il contratto';
        mode = 'contratto';
      } else if (state.libraryIntent === 'verifica' || attached.length >= 2) {
        chatTitle = 'Verificare i documenti';
        mode = 'verifica';
      }

      state.attachedDocIds = [];
      state.homePromptReady = false;
      state.libraryIntent = null;
      targetTabId = createNewChatTab({ title: chatTitle, mode, sourceDocIds: attached });
    } else {
      const chat = state.chats[targetTabId];
      if (state.attachedDocIds.length > 0) {
        chat.sourceDocIds = Array.from(new Set([...chat.sourceDocIds, ...state.attachedDocIds]));
        state.attachedDocIds = [];
      }
      if (currentTab.title === 'Nuova chat') {
        currentTab.title = buildShortChatTitle(text, 'Nuova chat');
      }
    }

    elPromptInput.value = '';
    state.drafts[targetTabId] = '';
    sendMessageInChat(targetTabId, text);
  }

  function executeHouseActions(actions = []) {
    const executed = [];
    for (const act of actions) {
      if (!act || !act.action) continue;

      if (act.action === 'add_calendar_event') {
        const day = Math.min(31, Math.max(1, Number(act.day) || 14));
        const month = Math.min(11, Math.max(0, (Number(act.month) || 11) - 1));
        const year = Number(act.year) || 2026;
        const kind = act.kind === 'scadenza' ? 'scadenza' : 'appuntamento';
        const title = String(act.title || 'Nuovo impegno').trim();
        const subtitle = String(act.subtitle || '').trim();
        const dateLabel = `${day} ${MONTH_SHORT[month]}`;

        state.calendarEvents.push({
          id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          year,
          month,
          day,
          dateLabel,
          title,
          subtitle: subtitle || (kind === 'scadenza' ? 'Scadenza' : 'Appuntamento'),
          shortTitle: title,
          kind,
          color: kind === 'scadenza' ? 'yellow' : 'green'
        });

        executed.push({
          summary: `Aggiunto al calendario: ${title} (${dateLabel} ${year})`,
          ctaType: 'calendar',
          month,
          year
        });
        showToast(`Evento aggiunto al calendario: ${title}`);
      } else if (act.action === 'delete_calendar_event') {
        const needle = String(act.title || '').toLowerCase().trim();
        if (needle) {
          const idx = state.calendarEvents.findIndex(e => e.title.toLowerCase().includes(needle));
          if (idx !== -1) {
            const [removed] = state.calendarEvents.splice(idx, 1);
            executed.push({
              summary: `Rimosso dal calendario: ${removed.title} (${removed.dateLabel})`,
              ctaType: 'calendar',
              month: removed.month,
              year: removed.year
            });
            showToast(`Evento rimosso: ${removed.title}`);
          }
        }
      } else if (act.action === 'open_calendar') {
        const month = act.month ? Math.min(11, Math.max(0, Number(act.month) - 1)) : state.calendarMonth;
        const year = Number(act.year) || state.calendarYear;
        state.calendarMonth = month;
        state.calendarYear = year;
        executed.push({
          summary: `Calendario pronto su ${MONTH_NAMES[month]} ${year}`,
          ctaType: 'calendar',
          month,
          year
        });
      } else if (act.action === 'open_document') {
        const doc = state.documents.find(d => d.id === act.docId || d.name.toLowerCase() === String(act.docId || '').toLowerCase());
        if (doc) {
          executed.push({
            summary: `Documento aperto: ${doc.name}`,
            ctaType: 'doc',
            docId: doc.id
          });
          setTimeout(() => openDocumentModal(doc.id), 250);
        }
      } else if (act.action === 'toggle_favorite_document') {
        const doc = state.documents.find(d => d.id === act.docId || d.name.toLowerCase() === String(act.docId || '').toLowerCase());
        if (doc) {
          doc.favorite = Boolean(act.favorite);
          executed.push({
            summary: doc.favorite ? `Aggiunto ai preferiti: ${doc.name}` : `Rimosso dai preferiti: ${doc.name}`,
            ctaType: 'library'
          });
          showToast(doc.favorite ? `${doc.name} aggiunto ai preferiti.` : `${doc.name} rimosso dai preferiti.`);
        }
      } else if (act.action === 'create_document_note') {
        const name = String(act.name || `Nota_House_${Date.now()}.txt`).trim();
        const content = String(act.content || '').trim();
        const newId = `note-${Date.now()}`;
        state.documents.unshift({
          id: newId,
          name,
          category: 'recent',
          favorite: false,
          size: `${Math.max(1, Math.ceil(content.length / 1024))} KB`,
          type: name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'TXT',
          ocrStatus: 'Creato da House',
          fullText: content
        });
        executed.push({
          summary: `Documento salvato in libreria: ${name}`,
          ctaType: 'doc',
          docId: newId
        });
        showToast(`Salvato in libreria: ${name}`);
      }
    }
    return executed;
  }

  async function sendMessageInChat(tabId, text, attachmentLabel = null) {
    if (!state.chats[tabId]) {
      state.chats[tabId] = { messages: [], sourceDocIds: [], loading: false, unread: false, lastInteractionId: null };
    }
    const chat = state.chats[tabId];
    const historyBefore = chat.messages.map(m => ({ role: m.role, text: m.text }));

    chat.messages.push({ role: 'user', text, attachmentLabel });
    chat.loading = true;
    render();

    try {
      // Le chiamate API vengono eseguite sequenzialmente in coda invisibile,
      // mentre tutte le chat mostrano il proprio stato di caricamento in parallelo.
      const reply = await enqueueApiCall(() =>
        Gemini.askGemini({
          prompt: text,
          history: historyBefore,
          previousInteractionId: chat.lastInteractionId || null,
          documents: state.documents,
          attachedIds: chat.sourceDocIds,
          calendarEvents: state.calendarEvents,
          mode: 'chat'
        })
      );
      chat.loading = false;
      if (reply.interactionId) {
        chat.lastInteractionId = reply.interactionId;
      }
      const executedActions = executeHouseActions(reply.actions || []);
      chat.messages.push({
        role: 'assistant',
        text: reply.text,
        source: reply.source,
        executedActions,
        webCitations: reply.webCitations || [],
        searchQueries: reply.searchQueries || [],
        excerptDoc: reply.excerptDoc || null,
        showVerifyFollowup: Boolean(reply.showVerifyFollowup)
      });
    } catch (err) {
      chat.loading = false;
      chat.messages.push({
        role: 'assistant',
        text: `Errore nella chiamata a Gemini API: ${err.message}\nVerifica la tua API Key nelle impostazioni "Gemini API" in alto a destra.`,
        source: 'Errore API'
      });
    }

    if (state.activeTabId === tabId) {
      render();
    } else {
      chat.unread = true;
      renderTabs();
    }
  }

  // ===== SCREEN 3: LIBRARY =====
  function renderLibrary() {
    const q = state.librarySearch.toLowerCase();
    const recents = state.documents.filter(d => !q || d.name.toLowerCase().includes(q));
    const favorites = state.documents.filter(d => d.favorite && (!q || d.name.toLowerCase().includes(q)));

    // Pre-fill prompt input if coming from Capire il contratto or Verificare i documenti
    if (state.libraryIntent === 'contratto' && !elPromptInput.value) {
      elPromptInput.value =
        'Mi spieghi le clausole principali, soprattutto durata, rinnovo, preavviso e ripartizione delle spese?';
    } else if (state.libraryIntent === 'verifica' && !elPromptInput.value) {
      elPromptInput.value =
        'Controlla questi documenti per la pratica di subentro e verifica che le informazioni corrispondano tra loro. Segnalami eventuali dati mancanti o incongruenze e indicami in quale documento le hai trovate.';
    }

    elViewport.innerHTML = `
      <div class="sub-nav-row">
        <button class="back-circle-btn" id="btn-screen-back" title="Indietro">←</button>
      </div>

      <div class="library-container">
        <div class="library-toolbar">
          <button class="upload-pill-btn" id="btn-lib-upload">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" stroke="#141414" stroke-width="1.8"/>
              <path d="M12 16V8M12 8L8.5 11.5M12 8L15.5 11.5" stroke="#141414" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span>Upload</span>
          </button>
          <div class="library-search-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <circle cx="11" cy="11" r="7" stroke="#666" stroke-width="2"/>
              <path d="M20 20L16.5 16.5" stroke="#666" stroke-width="2" stroke-linecap="round"/>
            </svg>
            <input type="text" id="lib-search-input" placeholder="Search" value="${esc(state.librarySearch)}" />
          </div>
        </div>

        ${
          state.librarySelectedIds.length > 0
            ? `
          <div class="library-selection-bar">
            <div>
              <strong>${state.librarySelectedIds.length} document${state.librarySelectedIds.length === 1 ? 'o selezionato' : 'i selezionati'}</strong>
              <span style="color:#616161;font-size:14px;margin-left:8px;">Scrivi un prompt qui sotto oppure avvia subito l'analisi.</span>
            </div>
            <div style="display:flex;gap:10px;">
              <button class="btn-outline-pill" id="btn-lib-clear">Deseleziona</button>
              <button class="btn-primary-pill" id="btn-lib-analyze">Invia richiesta →</button>
            </div>
          </div>
        `
            : ''
        }

        <div>
          <div class="library-section-title">Recents</div>
          <div class="library-grid">
            <div class="folder-card" data-folder="Contratti">
              <svg class="folder-svg" viewBox="0 0 180 140" fill="none">
                <path d="M12 26C12 18 18 12 26 12H64L78 26H154C162 26 168 32 168 40V116C168 124 162 130 154 130H26C18 130 12 124 12 116V26Z" fill="#FFD600"/>
                <rect x="18" y="34" width="144" height="88" rx="12" fill="#FFE64D"/>
              </svg>
              <span class="folder-label">Contratti</span>
            </div>
            ${recents.map(d => renderDocCard(d)).join('')}
          </div>
        </div>

        <div>
          <div class="library-section-title">Favorite</div>
          <div class="library-grid">
            <div class="folder-card" data-folder="Immobili">
              <svg class="folder-svg" viewBox="0 0 180 140" fill="none">
                <path d="M12 26C12 18 18 12 26 12H64L78 26H154C162 26 168 32 168 40V116C168 124 162 130 154 130H26C18 130 12 124 12 116V26Z" fill="#00A800"/>
                <rect x="18" y="34" width="144" height="88" rx="12" fill="#00C400"/>
              </svg>
              <span class="folder-label">Immobili</span>
            </div>
            <div class="folder-card" data-folder="Pratiche Subentro">
              <svg class="folder-svg" viewBox="0 0 180 140" fill="none">
                <path d="M12 26C12 18 18 12 26 12H64L78 26H154C162 26 168 32 168 40V116C168 124 162 130 154 130H26C18 130 12 124 12 116V26Z" fill="#0070F3"/>
                <rect x="18" y="34" width="144" height="88" rx="12" fill="#0084FF"/>
              </svg>
              <span class="folder-label">Pratiche Subentro</span>
            </div>
            ${favorites.map(d => renderDocCard(d)).join('')}
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-screen-back').addEventListener('click', goBack);
    const btnInlineNewChat = document.getElementById('btn-inline-new-chat');
    if (btnInlineNewChat) {
      btnInlineNewChat.addEventListener('click', () => createNewChatTab());
    }

    document.getElementById('btn-lib-upload').addEventListener('click', () => {
      openFileExplorerModal('library');
    });

    const searchInput = document.getElementById('lib-search-input');
    searchInput.addEventListener('input', e => {
      state.librarySearch = e.target.value;
      renderLibrary();
      const ref = document.getElementById('lib-search-input');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    });

    elViewport.querySelectorAll('.doc-card').forEach(card => {
      card.addEventListener('click', e => {
        const id = card.dataset.docId;
        if (e.target.closest('.doc-preview-trigger')) {
          openDocumentModal(id);
          return;
        }
        if (state.librarySelectedIds.includes(id)) {
          state.librarySelectedIds = state.librarySelectedIds.filter(x => x !== id);
        } else {
          state.librarySelectedIds.push(id);
        }
        renderLibrary();
      });
    });

    const clearBtn = document.getElementById('btn-lib-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.librarySelectedIds = [];
        state.libraryIntent = null;
        elPromptInput.value = '';
        renderLibrary();
      });
    }

    const analyzeBtn = document.getElementById('btn-lib-analyze');
    if (analyzeBtn) {
      analyzeBtn.addEventListener('click', () => {
        const defaultPrompt =
          elPromptInput.value.trim() ||
          (state.librarySelectedIds.length > 1
            ? 'Controlla questi documenti e segnalami eventuali dati mancanti o incongruenze.'
            : 'Riassumi i punti principali di questo documento.');
        submitPrompt(defaultPrompt);
      });
    }
  }

  function renderDocCard(doc) {
    const isSelected = state.librarySelectedIds.includes(doc.id);
    return `
      <div class="doc-card ${isSelected ? 'selected' : ''}" data-doc-id="${esc(doc.id)}">
        ${isSelected ? '<span class="doc-card-check">✓</span>' : ''}
        <div class="doc-card-preview">${esc(doc.fullText || doc.excerptHighlight || '')}</div>
        <div class="doc-card-footer">
          <span class="pdf-badge">${esc(doc.type)}</span>
          <span class="doc-card-name" title="${esc(doc.name)}">${esc(doc.name)}</span>
          <button type="button" class="doc-preview-trigger" style="border:none;background:transparent;cursor:pointer;font-size:12px;color:#0f6b52;font-weight:600;" title="Anteprima">Apri</button>
        </div>
      </div>
    `;
  }

  // ===== SCREEN 4: CALENDAR =====
  function renderCalendar() {
    const year = state.calendarYear;
    const month = state.calendarMonth;
    const prevMonth = month === 0 ? 11 : month - 1;
    const nextMonth = month === 11 ? 0 : month + 1;
    const isCurrentNov2026 = year === 2026 && month === 10;

    // Build Monday-first 42-day grid
    const firstDayOfMonth = new Date(year, month, 1);
    const startWeekday = (firstDayOfMonth.getDay() + 6) % 7; // 0 = Mon
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells = [];
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const m = month === 0 ? 11 : month - 1;
      const y = month === 0 ? year - 1 : year;
      cells.push({ year: y, month: m, day: d, other: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ year, month, day: d, other: false });
    }
    while (cells.length < 42) {
      const d = cells.length - (startWeekday + daysInMonth) + 1;
      const m = month === 11 ? 0 : month + 1;
      const y = month === 11 ? year + 1 : year;
      cells.push({ year: y, month: m, day: d, other: true });
    }

    const monthEvents = state.calendarEvents
      .filter(e => e.year === year && e.month === month)
      .sort((a, b) => a.day - b.day);

    elViewport.innerHTML = `
      <div class="sub-nav-row">
        <button class="back-circle-btn" id="btn-screen-back" title="Indietro">←</button>
      </div>

      <div class="calendar-container">
        <div class="calendar-header">
          <div>
            <h1>Calendario</h1>
            <p>Appuntamenti e scadenze, in un unico posto.</p>
          </div>
          <div class="calendar-header-actions">
            <button class="btn-outline-pill" id="btn-cal-today">Oggi</button>
            <button class="btn-primary-pill" id="btn-cal-new">+ Nuovo evento</button>
          </div>
        </div>

        <div class="calendar-month-bar">
          <button class="btn-outline-pill" id="btn-cal-prev">← ${MONTH_NAMES[prevMonth]}</button>
          <div class="month-title-group">
            <h2>${MONTH_NAMES[month]}</h2>
            <span class="year-label">${year}</span>
            ${isCurrentNov2026 ? '<span class="month-current-tag">Mese attuale</span>' : ''}
          </div>
          <button class="btn-outline-pill" id="btn-cal-next">${MONTH_NAMES[nextMonth]} →</button>
        </div>

        <div class="calendar-body">
          <div class="calendar-grid-card">
            <div class="calendar-weekdays">
              <div>Lun</div><div>Mar</div><div>Mer</div><div>Gio</div><div>Ven</div><div>Sab</div><div>Dom</div>
            </div>
            <div class="calendar-days-grid">
              ${cells
                .map(c => {
                  const isToday = c.year === 2026 && c.month === 10 && c.day === 14;
                  const evs = state.calendarEvents.filter(
                    e => e.year === c.year && e.month === c.month && e.day === c.day
                  );
                  return `
                    <div class="cal-day-cell ${c.other ? 'other-month' : ''} ${isToday ? 'is-today' : ''}" data-cal-day="${c.day}" data-cal-month="${c.month}" data-cal-year="${c.year}">
                      <span class="cal-day-num">${c.day}</span>
                      ${evs
                        .slice(0, 2)
                        .map(ev => `<div class="cal-day-pill ${esc(ev.color)}" title="${esc(ev.title)}">${esc(ev.shortTitle || ev.title)}</div>`)
                        .join('')}
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>

          <aside class="agenda-panel">
            <h3>${isCurrentNov2026 ? 'In programma' : `Appuntamenti di ${MONTH_NAMES[month]}`}</h3>
            ${
              monthEvents.length === 0
                ? `<p style="color:#616161;font-size:14px;">Nessun evento in questo mese. Clicca su "+ Nuovo evento" per aggiungerne uno.</p>`
                : monthEvents
                    .map(
                      ev => `
                <div class="agenda-item ${esc(ev.color)}">
                  <span class="agenda-item-date">${esc(ev.dateLabel)}</span>
                  <span class="agenda-item-title">${esc(ev.title)}</span>
                  <span class="agenda-item-sub">${esc(ev.subtitle)}</span>
                </div>
              `
                    )
                    .join('')
            }
          </aside>
        </div>
      </div>
    `;

    document.getElementById('btn-screen-back').addEventListener('click', goBack);
    const btnInlineNewChat = document.getElementById('btn-inline-new-chat');
    if (btnInlineNewChat) {
      btnInlineNewChat.addEventListener('click', () => createNewChatTab());
    }

    document.getElementById('btn-cal-today').addEventListener('click', () => {
      state.calendarYear = 2026;
      state.calendarMonth = 10;
      renderCalendar();
    });

    document.getElementById('btn-cal-prev').addEventListener('click', () => {
      if (state.calendarMonth === 0) {
        state.calendarMonth = 11;
        state.calendarYear--;
      } else {
        state.calendarMonth--;
      }
      renderCalendar();
    });

    document.getElementById('btn-cal-next').addEventListener('click', () => {
      if (state.calendarMonth === 11) {
        state.calendarMonth = 0;
        state.calendarYear++;
      } else {
        state.calendarMonth++;
      }
      renderCalendar();
    });

    document.getElementById('btn-cal-new').addEventListener('click', () => openNewEventModal('appuntamento'));

    elViewport.querySelectorAll('.cal-day-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const d = Number(cell.dataset.calDay);
        const m = Number(cell.dataset.calMonth);
        const y = Number(cell.dataset.calYear);
        openNewEventModal('appuntamento', `${d} ${MONTH_NAMES[m].toLowerCase()} ${y}`, d, m, y);
      });
    });
  }

  // ===== SCREEN 5: UPLOAD & OCR FLOW =====
  function renderUploadFlow() {
    const uf = state.uploadFlow;
    let bodyHtml = '';

    if (uf.step === 'pick') {
      bodyHtml = `
        <span class="eyebrow-label">NUOVA SCHEDA · DOCUMENTI</span>
        <h1 class="flow-title">Caricare nuovi documenti</h1>
        <p class="flow-subtitle">Aggiungi un documento salvato sul tuo PC. Decidi tu se renderne ricercabile il testo con OCR.</p>

        <div class="upload-dropzone">
          <div style="font-size:22px;font-weight:600;color:#0f0f0f;">Seleziona un documento dal tuo PC</div>
          <div style="font-size:16px;color:#616161;">Formati supportati: .jpeg e .pdf</div>
          <div class="flow-actions-row" style="justify-content:center;">
            <button class="btn-primary-pill" id="btn-browse-demo">Sfoglia file</button>
            <button class="btn-outline-pill" id="btn-browse-real">Carica file reale dal PC</button>
          </div>
        </div>

        <div style="margin-top:12px;">
          <div style="font-size:20px;font-weight:600;">La scansione OCR è facoltativa</div>
          <p class="flow-footnote">Dopo la scelta del file, ti chiederò se vuoi riconoscere il testo prima di completare il caricamento.</p>
        </div>
      `;
    } else if (uf.step === 'ocr-choice') {
      const f = uf.file || DATA.explorerDemoFiles[0];
      bodyHtml = `
        <span class="eyebrow-label">PRIMA DI CARICARE</span>
        <h1 class="flow-title">Vuoi effettuare una scansione OCR?</h1>
        <p class="flow-subtitle">La scelta è disponibile sia per i documenti JPEG sia per i PDF.</p>

        <div class="selected-file-card">
          <div class="file-type-box">FILE</div>
          <div>
            <div class="selected-file-name">${esc(f.name)}</div>
            <div class="selected-file-meta">${esc(f.type)} · ${esc(f.size)}</div>
          </div>
        </div>

        <div style="margin-top:8px;">
          <div style="font-size:24px;font-weight:600;margin-bottom:6px;">Rendi il testo del documento ricercabile</div>
          <p class="flow-subtitle" style="font-size:18px;">Con OCR riconosco il testo delle pagine scansionate e delle immagini.<br/>Il documento originale viene conservato in entrambi i casi.</p>
        </div>

        <div class="flow-actions-row">
          <button class="btn-primary-pill" id="btn-start-ocr">Avvia scansione OCR</button>
          <button class="btn-outline-pill" id="btn-upload-no-ocr">Carica senza OCR</button>
        </div>
        <div class="flow-actions-row">
          <button class="btn-outline-pill" id="btn-change-doc">Cambia documento</button>
        </div>
        <p class="flow-footnote">Il file non è ancora stato caricato sulla piattaforma.</p>
      `;
    } else if (uf.step === 'processing') {
      const f = uf.file || DATA.explorerDemoFiles[0];
      bodyHtml = `
        <span class="eyebrow-label">CARICAMENTO</span>
        <h1 class="flow-title">Caricamento del documento…</h1>
        <div class="selected-file-card">
          <div class="file-type-box"><span class="spinner"></span></div>
          <div>
            <div class="selected-file-name">${esc(f.name)}</div>
            <div class="selected-file-meta">Attendi qualche istante. Il file apparirà tra i documenti della piattaforma.</div>
          </div>
        </div>
      `;
    } else if (uf.step === 'done') {
      const f = uf.file || DATA.explorerDemoFiles[0];
      bodyHtml = `
        <span class="eyebrow-label">I TUOI DOCUMENTI</span>
        <h1 class="flow-title">Documento caricato</h1>
        <p class="flow-subtitle">Il documento è disponibile sulla piattaforma. Il file originale è stato conservato.</p>

        <div class="selected-file-card">
          <div class="file-type-box">FILE</div>
          <div>
            <div class="selected-file-name">${esc(f.name)}</div>
            <div class="selected-file-meta">${esc(f.type)} · ${esc(f.size)}</div>
          </div>
        </div>

        <div class="status-badge-success">
          ✓ ${uf.usedOcr ? 'Documento caricato con testo OCR verificato' : 'Documento caricato senza scansione OCR'}
        </div>

        <div class="flow-actions-row" style="margin-top:16px;">
          <button class="btn-primary-pill" id="btn-upload-another">Carica un altro documento</button>
          <button class="btn-outline-pill" id="btn-upload-home">Torna alla Home</button>
          <button class="btn-outline-pill" id="btn-upload-to-lib">Vai alla Libreria →</button>
        </div>
        <p class="flow-footnote">Puoi tornare alla scheda Home oppure aggiungere un altro documento.</p>
      `;
    }

    elViewport.innerHTML = `
      <div class="sub-nav-row">
        <button class="back-circle-btn" id="btn-screen-back" title="Indietro">←</button>
      </div>
      <div class="upload-flow-container">${bodyHtml}</div>
    `;

    document.getElementById('btn-screen-back').addEventListener('click', () => {
      if (uf.step === 'ocr-choice') {
        uf.step = 'pick';
        renderUploadFlow();
      } else {
        goBack();
      }
    });

    const btnBrowseDemo = document.getElementById('btn-browse-demo');
    if (btnBrowseDemo) btnBrowseDemo.addEventListener('click', () => openFileExplorerModal('upload'));

    const btnBrowseReal = document.getElementById('btn-browse-real');
    if (btnBrowseReal) {
      btnBrowseReal.addEventListener('click', () => {
        elNativeFile.dataset.target = 'upload';
        elNativeFile.click();
      });
    }

    const btnStartOcr = document.getElementById('btn-start-ocr');
    if (btnStartOcr) {
      btnStartOcr.addEventListener('click', () => {
        uf.usedOcr = true;
        uf.ocrItems = DATA.ocrInitialItems.map(i => ({ ...i }));
        uf.ocrConfirmedCheck = false;
        uf.step = 'processing';
        renderUploadFlow();
        setTimeout(() => {
          openOcrVerifyModal();
        }, 900);
      });
    }

    const btnNoOcr = document.getElementById('btn-upload-no-ocr');
    if (btnNoOcr) {
      btnNoOcr.addEventListener('click', () => {
        uf.usedOcr = false;
        uf.step = 'processing';
        renderUploadFlow();
        setTimeout(() => {
          finalizeUploadedDocument();
        }, 1000);
      });
    }

    const btnChange = document.getElementById('btn-change-doc');
    if (btnChange) btnChange.addEventListener('click', () => openFileExplorerModal('upload'));

    const btnAnother = document.getElementById('btn-upload-another');
    if (btnAnother) {
      btnAnother.addEventListener('click', () => {
        uf.step = 'pick';
        uf.file = null;
        renderUploadFlow();
      });
    }

    const btnHome = document.getElementById('btn-upload-home');
    if (btnHome) btnHome.addEventListener('click', () => openOrFocusTab({ id: 'home', type: 'home', title: 'Home', closable: false }));

    const btnToLib = document.getElementById('btn-upload-to-lib');
    if (btnToLib) btnToLib.addEventListener('click', () => openOrFocusTab({ id: 'library', type: 'library', title: 'Library', closable: true }));
  }

  function finalizeUploadedDocument() {
    const f = state.uploadFlow.file || DATA.explorerDemoFiles[0];
    const newId = `uploaded-${Date.now()}`;
    state.documents.unshift({
      id: newId,
      name: f.name,
      category: 'recent',
      favorite: false,
      size: f.size,
      type: f.type,
      ocrStatus: state.uploadFlow.usedOcr ? 'OCR verificato' : 'Senza OCR',
      fullText: f.realText || `Documento caricato: ${f.name} (${f.type}, ${f.size}). Stato OCR: ${state.uploadFlow.usedOcr ? 'Testo estratto e verificato' : 'Non scansionato'}.`
    });
    state.uploadFlow.step = 'done';
    renderUploadFlow();
    showToast(`${f.name} aggiunto alla libreria.`);
  }

  // ===== SCREEN 6: VOICE CHAT FLOW =====
  function renderVoiceFlow() {
    const v = state.voice;
    let bodyHtml = '';

    if (v.step === 'listening') {
      bodyHtml = `
        <div class="voice-center-stage">
          <h1>Parla, ti ascolto.</h1>
          <p>Chiedi qualcosa sui tuoi documenti, a voce.</p>
          <button class="voice-orb" id="btn-voice-orb" title="Clicca per terminare o simulare la dettatura">
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
          </button>
          <p style="font-weight:600;color:#0f6b52;">In ascolto…</p>
          <div class="flow-actions-row" style="justify-content:center;margin-top:8px;">
            <button class="btn-outline-pill" id="btn-voice-to-transcript">Simula trascrizione da inviare</button>
            <button class="btn-primary-pill" id="btn-voice-direct-answer">Chiedi sulla polizza (Demo)</button>
          </div>
        </div>
      `;
    } else if (v.step === 'transcription') {
      bodyHtml = `
        <div class="chat-layout" style="margin-top:24px;">
          <h2 style="font-size:28px;font-weight:600;">Trascrizione vocale pronta</h2>
          <p style="color:#616161;">Puoi modificare il testo trascritto prima di inviarlo all'assistente.</p>
          <div class="form-field">
            <textarea id="voice-transcript-edit" rows="4">${esc(v.transcript)}</textarea>
          </div>
          <div class="flow-actions-row">
            <button class="btn-primary-pill" id="btn-voice-send-text">Invia richiesta →</button>
            <button class="btn-outline-pill" id="btn-voice-retry">Registra di nuovo</button>
          </div>
        </div>
      `;
    } else if (v.step === 'thinking') {
      bodyHtml = `
        <div class="voice-center-stage">
          <h1>Sto preparando la risposta.</h1>
          <p>Cerco nei tuoi documenti.</p>
          <div class="analyzing-pill" style="margin-top:16px;">
            <span class="spinner"></span>
            <span>Sto rispondendo…</span>
          </div>
        </div>
      `;
    } else if (v.step === 'response') {
      bodyHtml = `
        <div class="chat-layout" style="margin-top:16px;">
          <div class="msg-user-wrap">
            <div class="msg-user-bubble">${esc(v.lastQuestion)}</div>
          </div>

          <div class="msg-ai-block">
            <p>${esc(v.lastAnswer)}</p>
          </div>

          <div class="in-breve-card">
            <h3>In breve</h3>
            ${v.summaryBullets
              .map(
                b => `
              <div class="in-breve-row">
                <div class="in-breve-bullet">
                  <span class="in-breve-dot"></span>
                  <span>${esc(b)}</span>
                </div>
                <button class="text-link-green" style="font-size:15px;" data-voice-open-doc>Apri documento →</button>
              </div>
            `
              )
              .join('')}
          </div>

          <button class="listen-bar-btn" id="btn-voice-listen">
            <span>Ascolta la risposta</span>
            <span class="listen-circle">
              <span style="height:10px;"></span>
              <span style="height:18px;"></span>
              <span style="height:24px;"></span>
              <span style="height:14px;"></span>
            </span>
          </button>
        </div>
      `;
    } else if (v.step === 'speaking') {
      bodyHtml = `
        <div class="voice-center-stage">
          <h1>L'assistente sta parlando.</h1>
          <p>Ascolta la risposta sui tuoi documenti.</p>
          <div class="voice-orb" style="cursor:default;">
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
            <span class="voice-bar"></span>
          </div>
          <button class="btn-outline-pill" id="btn-voice-back-resp">← Torna alla risposta</button>
        </div>
      `;
    }

    elViewport.innerHTML = `
      <div class="sub-nav-row">
        <button class="back-circle-btn" id="btn-screen-back" title="Indietro">←</button>
        <span class="context-pill">Chat vocale</span>
      </div>
      ${bodyHtml}
    `;

    document.getElementById('btn-screen-back').addEventListener('click', () => {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      if (v.step === 'speaking') {
        v.step = 'response';
        renderVoiceFlow();
      } else {
        goBack();
      }
    });

    const orb = document.getElementById('btn-voice-orb');
    if (orb) {
      orb.addEventListener('click', () => {
        // Try real Web Speech API if available, otherwise move to transcription
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRec && !v.isRecording) {
          try {
            const rec = new SpeechRec();
            rec.lang = 'it-IT';
            v.isRecording = true;
            showToast('Microfono attivo: parla ora...');
            rec.onresult = ev => {
              v.isRecording = false;
              v.transcript = ev.results[0][0].transcript;
              v.step = 'transcription';
              renderVoiceFlow();
            };
            rec.onerror = () => {
              v.isRecording = false;
              v.step = 'transcription';
              renderVoiceFlow();
            };
            rec.start();
            return;
          } catch (_) {}
        }
        v.step = 'transcription';
        renderVoiceFlow();
      });
    }

    const btnToTranscript = document.getElementById('btn-voice-to-transcript');
    if (btnToTranscript) {
      btnToTranscript.addEventListener('click', () => {
        v.step = 'transcription';
        renderVoiceFlow();
      });
    }

    const btnDirectAnswer = document.getElementById('btn-voice-direct-answer');
    if (btnDirectAnswer) {
      btnDirectAnswer.addEventListener('click', async () => {
        v.lastQuestion =
          "Nella polizza dell'assicurazione della casa in via Verdi, quali danni sono coperti e entro quanto devo fare la denuncia?";
        v.step = 'thinking';
        renderVoiceFlow();
        try {
          const reply = await Gemini.askGemini({
            prompt: v.lastQuestion,
            documents: state.documents,
            mode: 'voice'
          });
          v.lastAnswer = reply.text;
          if (reply.voiceSummary) v.summaryBullets = reply.voiceSummary;
        } catch (err) {
          v.lastAnswer = `Errore Gemini API: ${err.message}`;
        }
        v.step = 'response';
        renderVoiceFlow();
      });
    }

    const btnVoiceSendText = document.getElementById('btn-voice-send-text');
    if (btnVoiceSendText) {
      btnVoiceSendText.addEventListener('click', () => {
        const edited = document.getElementById('voice-transcript-edit').value.trim();
        if (!edited) return;
        v.transcript = edited;
        submitPrompt(edited);
      });
    }

    const btnVoiceRetry = document.getElementById('btn-voice-retry');
    if (btnVoiceRetry) {
      btnVoiceRetry.addEventListener('click', () => {
        v.step = 'listening';
        renderVoiceFlow();
      });
    }

    elViewport.querySelectorAll('[data-voice-open-doc]').forEach(btn => {
      btn.addEventListener('click', () => openDocumentModal('polizza-via-verdi'));
    });

    const btnListen = document.getElementById('btn-voice-listen');
    if (btnListen) {
      btnListen.addEventListener('click', () => {
        v.step = 'speaking';
        renderVoiceFlow();
        if (window.speechSynthesis) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(v.lastAnswer);
          utter.lang = 'it-IT';
          utter.onend = () => {
            if (state.voice.step === 'speaking') {
              state.voice.step = 'response';
              renderVoiceFlow();
            }
          };
          window.speechSynthesis.speak(utter);
        }
      });
    }

    const btnBackResp = document.getElementById('btn-voice-back-resp');
    if (btnBackResp) {
      btnBackResp.addEventListener('click', () => {
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        v.step = 'response';
        renderVoiceFlow();
      });
    }
  }

  // ===== MODALS =====
  function openModal(html, sizeClass = '') {
    elModalContainer.className = `modal-container ${sizeClass}`;
    elModalContainer.innerHTML = html;
    elModalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    elModalBackdrop.classList.add('hidden');
    elModalContainer.innerHTML = '';
  }

  // Modal 1: New Calendar Event / Deadline (Figma 37:162 & 37:167)
  function openNewEventModal(kind = 'appuntamento', prefillDate = null, day = 20, month = 10, year = 2026) {
    const isScadenza = kind === 'scadenza';
    const defaultDateStr = prefillDate || (isScadenza ? '27 novembre 2026' : '20 novembre 2026');
    const defaultDay = prefillDate ? day : isScadenza ? 27 : 20;

    openModal(
      `
      <div class="modal-header">
        <div>
          <h2>Nuovo evento</h2>
          <p>Aggiungi un impegno al tuo calendario.</p>
        </div>
        <button class="modal-close-btn" id="m-close">×</button>
      </div>

      <div class="segmented-tabs">
        <button class="segmented-tab ${!isScadenza ? 'active' : ''}" id="m-tab-app">Appuntamento</button>
        <button class="segmented-tab ${isScadenza ? 'active' : ''}" id="m-tab-scad">Scadenza</button>
      </div>

      <form class="form-grid" id="m-event-form">
        <div class="form-field">
          <label>Titolo</label>
          <input type="text" id="ev-title" required value="${isScadenza ? 'Inviare documenti aggiornati' : 'Incontro con l’inquilino'}" />
        </div>
        <div class="form-field">
          <label>Data</label>
          <input type="text" id="ev-date" value="${esc(defaultDateStr)}" />
        </div>
        <div class="form-field">
          <label>${isScadenza ? 'Durata' : 'Orario'}</label>
          <input type="text" id="ev-time" value="${isScadenza ? 'Tutto il giorno' : '10:00 – 11:00'}" />
        </div>
        <div class="form-field">
          <label>${isScadenza ? 'Pratica collegata' : 'Luogo'}</label>
          <input type="text" id="ev-loc" value="${isScadenza ? 'Pratica di subentro' : 'Casa in via Verdi'}" />
        </div>
        <div class="form-field">
          <label>Promemoria</label>
          <select id="ev-rem">
            <option selected>1 giorno prima</option>
            <option>2 ore prima</option>
            <option>1 settimana prima</option>
          </select>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn-outline-pill" id="m-cancel">Annulla</button>
          <button type="submit" class="btn-primary-pill">${isScadenza ? 'Salva scadenza' : 'Salva appuntamento'}</button>
        </div>
      </form>
    `,
      'modal-sm'
    );

    document.getElementById('m-close').addEventListener('click', closeModal);
    document.getElementById('m-cancel').addEventListener('click', closeModal);
    document.getElementById('m-tab-app').addEventListener('click', () => openNewEventModal('appuntamento', prefillDate, day, month, year));
    document.getElementById('m-tab-scad').addEventListener('click', () => openNewEventModal('scadenza', prefillDate, day, month, year));

    document.getElementById('m-event-form').addEventListener('submit', e => {
      e.preventDefault();
      const title = document.getElementById('ev-title').value.trim();
      const dateStr = document.getElementById('ev-date').value.trim();
      const timeStr = document.getElementById('ev-time').value.trim();
      const locStr = document.getElementById('ev-loc').value.trim();

      // Parse day number if edited
      const dayMatch = dateStr.match(/\d{1,2}/);
      const parsedDay = dayMatch ? Math.min(31, Math.max(1, Number(dayMatch[0]))) : defaultDay;

      state.calendarEvents.push({
        id: `ev-${Date.now()}`,
        year: state.calendarYear,
        month: state.calendarMonth,
        day: parsedDay,
        dateLabel: `${parsedDay} ${MONTH_SHORT[state.calendarMonth]}`,
        title,
        subtitle: `${locStr}${timeStr ? ' · ' + timeStr : ''}`,
        shortTitle: title,
        kind,
        color: isScadenza ? 'yellow' : 'green'
      });

      closeModal();
      showToast(isScadenza ? 'Scadenza salvata nel calendario.' : 'Appuntamento salvato nel calendario.');
      render();
    });
  }

  // Modal 2: File Explorer (Figma 88:581)
  function openFileExplorerModal(source = 'upload') {
    let selectedFile = DATA.explorerDemoFiles[0];

    const renderExplorer = () => {
      openModal(
        `
        <div class="modal-header">
          <div>
            <h2>Esplora file · scegli JPEG o PDF</h2>
            <p>JPEG e PDF (*.jpeg; *.pdf) · Oggi</p>
          </div>
          <button class="modal-close-btn" id="m-close">×</button>
        </div>

        <div class="explorer-list">
          ${DATA.explorerDemoFiles
            .map(
              f => `
            <button type="button" class="explorer-file-item ${selectedFile.name === f.name ? 'selected' : ''}" data-exp-file="${esc(f.name)}">
              <span class="pdf-badge">${esc(f.type)}</span>
              <div>
                <div style="font-weight:600;font-size:14px;">${esc(f.name)}</div>
                <div style="font-size:12px;color:#616161;">${esc(f.size)}</div>
              </div>
            </button>
          `
            )
            .join('')}
        </div>

        <div class="modal-footer">
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn-outline-pill" id="m-cancel">Annulla</button>
            <button type="button" class="btn-outline-pill" id="m-real-disk">Scegli dal tuo PC…</button>
          </div>
          <button type="button" class="btn-primary-pill" id="m-open-file">Apri</button>
        </div>
      `,
        'modal-md'
      );

      document.getElementById('m-close').addEventListener('click', closeModal);
      document.getElementById('m-cancel').addEventListener('click', closeModal);

      elModalContainer.querySelectorAll('[data-exp-file]').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedFile = DATA.explorerDemoFiles.find(x => x.name === btn.dataset.expFile) || selectedFile;
          renderExplorer();
        });
      });

      document.getElementById('m-real-disk').addEventListener('click', () => {
        closeModal();
        elNativeFile.dataset.target = source;
        elNativeFile.click();
      });

      document.getElementById('m-open-file').addEventListener('click', () => {
        closeModal();
        if (source === 'upload') {
          state.uploadFlow.file = { ...selectedFile };
          state.uploadFlow.step = 'ocr-choice';
          renderUploadFlow();
        } else if (source === 'attach') {
          const newId = `attached-${Date.now()}`;
          state.documents.unshift({
            id: newId,
            name: selectedFile.name,
            category: 'recent',
            favorite: false,
            size: selectedFile.size,
            type: selectedFile.type,
            fullText: `File allegato: ${selectedFile.name}`
          });
          state.attachedDocIds.push(newId);
          renderAttachedChips();
          showToast(`${selectedFile.name} allegato al prompt.`);
        } else {
          state.uploadFlow.file = { ...selectedFile };
          state.uploadFlow.step = 'ocr-choice';
          openOrFocusTab({ id: 'upload', type: 'upload', title: 'Caricare documenti', closable: true });
        }
      });
    };

    renderExplorer();
  }

  // Modal 3: OCR Verification (Figma 117:143)
  function openOcrVerifyModal() {
    const uf = state.uploadFlow;
    const f = uf.file || DATA.explorerDemoFiles[0];
    const allVerified = uf.ocrItems.every(i => i.status === 'verified');
    const canComplete = allVerified && uf.ocrConfirmedCheck;

    openModal(`
      <div class="modal-header">
        <div>
          <h2>Verifica il testo riconosciuto</h2>
          <p><strong>${esc(f.name)}</strong> · 3 elementi richiedono una verifica · controlla la parola e la sua posizione nel documento.</p>
        </div>
        <button class="modal-close-btn" id="m-close">×</button>
      </div>

      <div>
        ${uf.ocrItems
          .map(
            item => `
          <div class="ocr-item-row ${item.status === 'verified' ? 'verified' : ''}">
            <div>
              <div class="ocr-loc">${esc(item.location)}</div>
              <div class="ocr-word">Testo OCR: ${esc(item.detected)}</div>
              <div class="ocr-hint">${esc(item.reason)}</div>
            </div>
            <div>
              <div class="ocr-hint">${esc(item.proposalLabel)}</div>
              <div class="ocr-word">${esc(item.status === 'verified' ? item.finalValue : item.proposal)}</div>
              <div class="ocr-status-tag ${item.status === 'verified' ? 'ok' : ''}">
                ${item.status === 'verified' ? '✓ Verificato' : 'Da verificare'}
              </div>
            </div>
            <div class="ocr-row-actions">
              ${
                item.canAcceptProposal
                  ? `<button type="button" class="btn-outline-pill" data-ocr-ok="${esc(item.id)}">È corretto</button>`
                  : ''
              }
              <button type="button" class="btn-outline-pill" data-ocr-edit="${esc(item.id)}">Correggi</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>

      <p style="font-size:15px;font-weight:600;margin-top:16px;color:${allVerified ? '#13a10e' : '#0f0f0f'};">
        ${
          allVerified
            ? '✓ Tutti e tre gli elementi sono stati verificati.'
            : 'Prima di proseguire devi verificare tutti e tre gli elementi.'
        }
      </p>

      <label class="ocr-checkbox-row">
        <input type="checkbox" id="ocr-confirm-check" ${uf.ocrConfirmedCheck ? 'checked' : ''} />
        <span>Ho verificato il testo estratto e confermo che i dati sono corretti.</span>
      </label>

      <div class="modal-footer">
        <button type="button" class="btn-outline-pill" id="btn-ocr-cancel">Annulla caricamento</button>
        <button type="button" class="btn-primary-pill" id="btn-ocr-complete" ${canComplete ? '' : 'disabled'}>Conferma e completa il caricamento</button>
      </div>
    `);

    const cancelToChoice = () => {
      closeModal();
      uf.step = 'ocr-choice';
      renderUploadFlow();
    };

    document.getElementById('m-close').addEventListener('click', cancelToChoice);
    document.getElementById('btn-ocr-cancel').addEventListener('click', cancelToChoice);

    elModalContainer.querySelectorAll('[data-ocr-ok]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = uf.ocrItems.find(x => x.id === btn.dataset.ocrOk);
        if (item) {
          item.status = 'verified';
          item.finalValue = item.proposal;
        }
        openOcrVerifyModal();
      });
    });

    elModalContainer.querySelectorAll('[data-ocr-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        openOcrManualEditModal(btn.dataset.ocrEdit);
      });
    });

    document.getElementById('ocr-confirm-check').addEventListener('change', e => {
      uf.ocrConfirmedCheck = e.target.checked;
      openOcrVerifyModal();
    });

    document.getElementById('btn-ocr-complete').addEventListener('click', () => {
      if (!canComplete) return;
      closeModal();
      finalizeUploadedDocument();
    });
  }

  // Modal 4: OCR Manual Correction (Figma 117:189)
  function openOcrManualEditModal(itemId) {
    const uf = state.uploadFlow;
    const f = uf.file || DATA.explorerDemoFiles[0];
    const item = uf.ocrItems.find(x => x.id === itemId);
    if (!item) return;

    openModal(
      `
      <div class="modal-header">
        <div>
          <h2>Correggi il testo non riconosciuto</h2>
          <p>${esc(f.name)} · ${esc(item.location)}</p>
        </div>
        <button class="modal-close-btn" id="m-back-list">×</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start;">
        <div class="form-grid">
          <div class="form-field">
            <label>Testo OCR rilevato</label>
            <input type="text" value="${esc(item.detected)}" disabled style="background:#f7f7f7;" />
          </div>
          <div class="form-field">
            <label>Inserisci il testo corretto</label>
            <input type="text" id="ocr-manual-input" value="${esc(item.finalValue || (item.canAcceptProposal ? item.proposal : ''))}" placeholder="Scrivi la parola corretta..." />
          </div>
          <p style="font-size:13.5px;color:#616161;line-height:1.5;">
            La correzione sostituisce solo questo elemento del testo estratto.<br/>Il documento originale non viene modificato.
          </p>
        </div>

        <div style="background:#f7f7f7;border-radius:18px;padding:18px;">
          <div style="font-size:13px;font-weight:700;color:#616161;margin-bottom:6px;">DETTAGLIO DELLA PAGINA · ${esc(item.location)}</div>
          <div style="background:#fff;border-radius:12px;padding:16px;border:1px solid #e5e5e5;font-size:14px;line-height:1.6;">
            ${esc(item.contextSnippet)}
          </div>
          <div style="font-size:12px;color:#777;margin-top:8px;">Area OCR dimostrativa · poche righe di contesto</div>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn-outline-pill" id="btn-ocr-back">Torna all’elenco</button>
        <button type="button" class="btn-primary-pill" id="btn-ocr-save">Salva correzione</button>
      </div>
    `,
      'modal-md'
    );

    const inputEl = document.getElementById('ocr-manual-input');
    inputEl.focus();

    document.getElementById('m-back-list').addEventListener('click', openOcrVerifyModal);
    document.getElementById('btn-ocr-back').addEventListener('click', openOcrVerifyModal);
    document.getElementById('btn-ocr-save').addEventListener('click', () => {
      const val = inputEl.value.trim();
      if (!val) {
        showToast('Inserisci un valore valido prima di salvare.');
        return;
      }
      item.finalValue = val;
      item.status = 'verified';
      openOcrVerifyModal();
    });
  }

  // Modal 5: Document Preview Modal
  function openDocumentModal(docId) {
    const doc = state.documents.find(d => d.id === docId);
    if (!doc) return;

    openModal(
      `
      <div class="modal-header">
        <div>
          <h2>${esc(doc.name)}</h2>
          <p>${esc(doc.type)} · ${esc(doc.size)} · ${esc(doc.ocrStatus || 'Disponibile')}</p>
        </div>
        <button class="modal-close-btn" id="m-close">×</button>
      </div>

      <div style="background:#f9f9f9;border:1px solid #e6e6e6;border-radius:18px;padding:22px;white-space:pre-line;font-size:15px;line-height:1.65;color:#222;max-height:55vh;overflow-y:auto;">
        ${esc(doc.fullText || doc.excerptHighlight || 'Nessun contenuto testuale.')}
      </div>

      <div class="modal-footer">
        <button type="button" class="btn-outline-pill" id="m-close-2">Chiudi</button>
        <button type="button" class="btn-primary-pill" id="m-ask-doc">Fai una domanda su questo documento →</button>
      </div>
    `,
      'modal-md'
    );

    document.getElementById('m-close').addEventListener('click', closeModal);
    document.getElementById('m-close-2').addEventListener('click', closeModal);
    document.getElementById('m-ask-doc').addEventListener('click', () => {
      closeModal();
      if (!state.attachedDocIds.includes(doc.id)) {
        state.attachedDocIds.push(doc.id);
      }
      if (getActiveTab().type === 'voice' || getActiveTab().type === 'calendar' || getActiveTab().type === 'upload') {
        openOrFocusTab({ id: 'home', type: 'home', title: 'Home', closable: false });
      } else {
        renderAttachedChips();
      }
      elPromptInput.focus();
      showToast(`${doc.name} allegato al prompt.`);
    });
  }

  // Modal 6: Gemini API Settings (Google AI Studio)
  function openApiSettingsModal() {
    const currentKey = Gemini.getApiKey();
    const currentModel = Gemini.getModel();

    openModal(
      `
      <div class="modal-header">
        <div>
          <h2>Configurazione Gemini API</h2>
          <p>Collega la tua API Key di Google AI Studio per inviare prompt reali direttamente dal prototipo HTML.</p>
        </div>
        <button class="modal-close-btn" id="m-close">×</button>
      </div>

      <form class="form-grid" id="m-api-form">
        <div class="form-field">
          <label>Google AI Studio API Key</label>
          <input type="password" id="api-key-input" placeholder="AIzaSy..." value="${esc(currentKey)}" autocomplete="off" />
          <span style="font-size:12.5px;color:#616161;">Salvata solo in locale nel tuo browser (localStorage). Lascia vuoto per usare la modalità simulazione prototipo.</span>
        </div>

        <div class="form-field">
          <label>Modello Gemini</label>
          <select id="api-model-select">
            <option value="gemini-3.5-flash-lite" ${currentModel === 'gemini-3.5-flash-lite' ? 'selected' : ''}>gemini-3.5-flash-lite (Consigliato · Free Tier 500/g)</option>
            <option value="gemini-3.8-flash" ${currentModel === 'gemini-3.8-flash' ? 'selected' : ''}>gemini-3.8-flash (Free Tier 20/g · più accurato)</option>
            <option value="gemini-4-hydrogen" ${currentModel === 'gemini-4-hydrogen' ? 'selected' : ''}>gemini-4-hydrogen (Gemini 4 · piano a pagamento)</option>
            <option value="gemini-4-argon" ${currentModel === 'gemini-4-argon' ? 'selected' : ''}>gemini-4-argon (Ragionamento avanzato)</option>
            <option value="gemini-4-neon" ${currentModel === 'gemini-4-neon' ? 'selected' : ''}>gemini-4-neon (Massima qualità)</option>
          </select>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn-outline-pill" id="m-api-clear">Rimuovi Key</button>
          <button type="submit" class="btn-primary-pill">Salva configurazione</button>
        </div>
      </form>
    `,
      'modal-sm'
    );

    document.getElementById('m-close').addEventListener('click', closeModal);
    document.getElementById('m-api-clear').addEventListener('click', () => {
      Gemini.setApiKey('');
      updateApiBadge();
      closeModal();
      showToast('API Key rimossa. Attiva modalità simulazione.');
    });

    document.getElementById('m-api-form').addEventListener('submit', e => {
      e.preventDefault();
      const key = document.getElementById('api-key-input').value.trim();
      const model = document.getElementById('api-model-select').value;
      Gemini.setApiKey(key);
      Gemini.setModel(model);
      updateApiBadge();
      closeModal();
      showToast(key ? `Gemini API attiva (${model}).` : 'Modalità simulazione attiva.');
    });
  }

  // ===== GLOBAL EVENT LISTENERS =====
  document.getElementById('btn-logo-home').addEventListener('click', () => {
    openOrFocusTab({ id: 'home', type: 'home', title: 'Home', closable: false });
  });

  document.getElementById('btn-new-tab').addEventListener('click', () => {
    createNewChatTab();
  });

  document.getElementById('btn-top-library').addEventListener('click', () => {
    state.libraryIntent = null;
    openOrFocusTab({ id: 'library', type: 'library', title: 'Library', closable: true });
  });

  document.getElementById('btn-api-settings').addEventListener('click', openApiSettingsModal);

  document.getElementById('btn-notifications').addEventListener('click', () => {
    showToast('2 scadenze in arrivo: 18 NOV Verifica subentro, 19 NOV Manutenzione caldaia.');
  });

  document.getElementById('btn-user-profile').addEventListener('click', () => {
    showToast(`${DATA.user.name} · ${DATA.user.role}`);
  });

  // Bottom Prompt Bar Submit
  elPromptForm.addEventListener('submit', e => {
    e.preventDefault();
    submitPrompt(elPromptInput.value);
  });

  document.getElementById('btn-prompt-attach').addEventListener('click', () => {
    openFileExplorerModal('attach');
  });

  document.getElementById('btn-prompt-voice').addEventListener('click', () => {
    state.voice.step = 'listening';
    openOrFocusTab({ id: 'voice', type: 'voice', title: 'Chat vocale', closable: true });
  });

  // Native local file upload handler (reads .txt/.md content so Gemini can analyze real uploaded files!)
  elNativeFile.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = (file.name.split('.').pop() || 'FILE').toUpperCase();
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const sizeStr = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    let realText = '';
    if (file.type.startsWith('text/') || file.name.endsWith('.md') || file.name.endsWith('.txt')) {
      try {
        realText = await file.text();
      } catch (_) {}
    }

    const fileObj = { name: file.name, type: ext, size: sizeStr, realText };
    const target = elNativeFile.dataset.target || 'upload';
    elNativeFile.value = '';

    if (target === 'attach') {
      const newId = `local-${Date.now()}`;
      state.documents.unshift({
        id: newId,
        name: fileObj.name,
        category: 'recent',
        favorite: false,
        size: fileObj.size,
        type: fileObj.type,
        fullText: realText || `File locale caricato: ${fileObj.name} (${fileObj.size}).`
      });
      state.attachedDocIds.push(newId);
      renderAttachedChips();
      showToast(`${fileObj.name} allegato al prompt.`);
    } else {
      state.uploadFlow.file = fileObj;
      state.uploadFlow.step = 'ocr-choice';
      openOrFocusTab({ id: 'upload', type: 'upload', title: 'Caricare documenti', closable: true });
    }
  });

  // Close modal on backdrop click or Escape
  elModalBackdrop.addEventListener('click', e => {
    if (e.target === elModalBackdrop) closeModal();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !elModalBackdrop.classList.contains('hidden')) {
      closeModal();
    }
  });

  // Initial Render
  render();
})();
