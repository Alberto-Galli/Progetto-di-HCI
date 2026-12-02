// Prototype dataset extracted from Figma file "01-ALBERTO-SPERIMENTALE"
// Includes realistic Italian document content so real Gemini API prompts work accurately!

window.PROTOTYPE_DATA = {
  user: {
    name: 'Frédéric Vasseur',
    role: 'Team Principal',
    initial: 'M'
  },

  documents: [
    {
      id: 'contratto-affitto-via-verdi',
      name: 'Contratto_affitto_via_Verdi.pdf',
      category: 'recent',
      favorite: true,
      size: '1,2 MB',
      type: 'PDF',
      ocrStatus: 'Testo ricercabile (OCR)',
      excerptTitle: 'Art. 3 — Durata, scadenza e rinnovo',
      excerptBefore:
        'L’unità abitativa sita in via Verdi 18, Venezia (VE) è concessa esclusivamente per uso abitativo. Il conduttore si impegna a utilizzarla con diligenza e a rispettare le disposizioni del regolamento condominiale.',
      excerptHighlight:
        'Il contratto ha avuto decorrenza dal 1° gennaio 2020 e una prima scadenza al 31 dicembre 2023. In seguito al rinnovo per ulteriori quattro anni, la prossima scadenza è fissata al 31 dicembre 2027.\n\nAlla scadenza del 31 dicembre 2027, in assenza di una comunicazione di disdetta o di proposta di rinnovo a nuove condizioni inviata nei termini previsti, il contratto si rinnova tacitamente alle medesime condizioni. L’eventuale comunicazione deve essere trasmessa con un preavviso di almeno 6 mesi rispetto alla scadenza (indicativamente entro il 30 giugno 2027). Per il rinnovo tacito non è necessario inviare alcuna comunicazione.',
      excerptAfter:
        'Art. 4 — Canone di locazione: Il canone concordato è pari a € 900,00 mensili, da corrispondere entro il giorno 5 di ogni mese.',
      fullText: `CONTRATTO DI LOCAZIONE AD USO ABITATIVO — CASA IN VIA VERDI 18, VENEZIA (VE)
Art. 1 — Oggetto: Unità abitativa sita in via Verdi 18, Venezia (VE), concessa esclusivamente per uso abitativo.
Art. 3 — Durata, scadenza e rinnovo: Il contratto ha avuto decorrenza dal 1° gennaio 2020 e una prima scadenza al 31 dicembre 2023. In seguito al rinnovo per ulteriori quattro anni, la prossima scadenza è fissata al 31 dicembre 2027. Alla scadenza del 31 dicembre 2027, il contratto si rinnova automaticamente (tacitamente) per altri 4 anni alle medesime condizioni, salvo disdetta o proposta di rinnovo a nuove condizioni da comunicare con un preavviso di almeno 6 mesi (entro il 30 giugno 2027).
Art. 4 — Canone di locazione: € 900,00 mensili, da corrispondere entro il giorno 5 di ogni mese.
Art. 6 — Spese condominiali: Spese ordinarie a carico del conduttore (€ 120/mese salvo conguaglio); spese straordinarie a carico del locatore.`
    },
    {
      id: 'contratto-affitto-matteo',
      name: 'Contratto-affitto-matteo.pdf',
      category: 'recent',
      favorite: true,
      size: '1,4 MB',
      type: 'PDF',
      ocrStatus: 'Testo ricercabile',
      excerptTitle: 'Art. 3, 6, 8 e 11 — Clausole principali',
      excerptBefore:
        'Contratto di locazione abitativa 4+4 stipulato tra il Locatore e la Conduttrice.',
      excerptHighlight:
        'Durata: 4 anni, dal 1° gennaio 2027 al 31 dicembre 2030, con rinnovo per ulteriori 4 anni salvo disdetta secondo i termini di legge. Recesso anticipato della conduttrice per gravi motivi con preavviso scritto di almeno 6 mesi.\nSpese: la conduttrice sostiene spese condominiali ordinarie (120 € mensili salvo conguaglio), utenze e manutenzione ordinaria; il locatore sostiene spese straordinarie e riparazioni di sua competenza.',
      excerptAfter:
        'Art. 12 — Deposito cauzionale: pari a due mensilità del canone.',
      fullText: `CONTRATTO-AFFITTO-MATTEO.PDF
Art. 3 — Durata e rinnovo: Durata di 4 anni, dal 1° gennaio 2027 al 31 dicembre 2030. È previsto il rinnovo per ulteriori 4 anni, salvo disdetta secondo le modalità e i termini di legge.
Art. 6 — Recesso anticipato: Per il recesso anticipato della conduttrice per gravi motivi è richiesto un preavviso scritto di almeno 6 mesi tramite raccomandata A/R o PEC.
Art. 8 — Ripartizione delle spese: La conduttrice sostiene le spese condominiali ordinarie (120 € mensili, salvo conguaglio), le utenze domestiche e la manutenzione ordinaria.
Art. 11 — Manutenzione straordinaria: Il locatore sostiene le spese straordinarie e le riparazioni strutturali di sua competenza.`
    },
    {
      id: 'polizza-via-verdi',
      name: 'Polizza_assicurazione_via_Verdi.pdf',
      category: 'favorite',
      favorite: true,
      size: '980 KB',
      type: 'PDF',
      ocrStatus: 'Testo ricercabile',
      excerptTitle: 'Art. 7 — Denuncia del sinistro e garanzie coperte',
      excerptBefore:
        'Polizza assicurativa abitazione — Immobile di via Verdi 18, Venezia.',
      excerptHighlight:
        'La polizza copre incendi, danni da acqua e furto. In caso di sinistro, l’assicurato deve presentare denuncia scritta alla compagnia entro 3 giorni dall’evento o dal momento in cui ne è venuto a conoscenza.',
      excerptAfter:
        'Art. 8 — Franchigia: € 250 per danni da acqua condotta.',
      fullText: `POLIZZA ASSICURAZIONE CASA IN VIA VERDI
Garanzie coperte: Incendi, danni da acqua e furto.
Art. 7 — Denuncia del sinistro: La denuncia va presentata entro 3 giorni dall'evento allegando documentazione fotografica e descrizione dei danni.`
    },
    {
      id: 'subentro-matteo',
      name: 'Contratto_subentro_Matteo_Rossi.pdf',
      category: 'recent',
      favorite: false,
      size: '1,1 MB',
      type: 'PDF',
      ocrStatus: 'Testo ricercabile',
      fullText: `CONTRATTO DI SUBENTRO — MATTEO ROSSI
Dati anagrafici verificati: Matteo Rossi, CF RSSMTT92A15L736K. Documento d'identità valido fino al 15/05/2031. Delega firmata correttamente. Nessuna incongruenza rilevata.`
    },
    {
      id: 'allegati-matteo',
      name: 'Allegati_Matteo_Rossi.pdf',
      category: 'recent',
      favorite: false,
      size: '1,8 MB',
      type: 'PDF',
      ocrStatus: 'Testo ricercabile',
      fullText: `ALLEGATI MATTEO ROSSI
Carta d'identità n. CA48291AA, scadenza 15/05/2031 (valido). Codice fiscale allegato. Delega firmata dal delegante in data 10/11/2026.`
    },
    {
      id: 'subentro-luca',
      name: 'Contratto_subentro_Luca_Bianchi.pdf',
      category: 'recent',
      favorite: false,
      size: '1,0 MB',
      type: 'PDF',
      ocrStatus: 'Testo ricercabile',
      fullText: `CONTRATTO DI SUBENTRO — LUCA BIANCHI
Dati anagrafici: Luca Bianchi, CF BNCLCU90C22F205X. Richiesti: documento identificativo in corso di validità e delega firmata dal delegante.`
    },
    {
      id: 'allegati-luca',
      name: 'Allegati_Luca_Bianchi.pdf',
      category: 'recent',
      favorite: false,
      size: '1,9 MB',
      type: 'PDF',
      ocrStatus: 'Testo ricercabile',
      fullText: `ALLEGATI LUCA BIANCHI (VERSIONE INIZIALE)
1) Documento identificativo: carta d'identità con data di scadenza 10/10/2026 (SCADUTO rispetto a novembre 2026).
2) Delega di subentro: campo firma del delegante VUOTO (firma mancante).`
    }
  ],

  explorerDemoFiles: [
    { name: 'Contratto_affitto.pdf', type: 'PDF', size: '1,2 MB' },
    { name: 'Documento_identita.jpeg', type: 'JPEG', size: '640 KB' },
    { name: 'Planimetria.pdf', type: 'PDF', size: '2,4 MB' },
    { name: 'Ricevuta_affitto.jpeg', type: 'JPEG', size: '410 KB' },
    { name: 'Regolamento_condominio.pdf', type: 'PDF', size: '3,1 MB' },
    { name: 'Verbale_consegna.jpeg', type: 'JPEG', size: '890 KB' }
  ],

  ocrInitialItems: [
    {
      id: 'ocr-1',
      location: 'PAGINA 1 · RIGA 8',
      detected: 'docurnento',
      reason: 'Caratteri simili: “rn” oppure “m”',
      proposalLabel: 'Proposta',
      proposal: 'documento',
      canAcceptProposal: true,
      status: 'pending', // 'pending' | 'verified'
      finalValue: 'documento',
      contextSnippet: 'Il presente [docurnento] costituisce parte integrante del contratto di locazione.'
    },
    {
      id: 'ocr-2',
      location: 'PAGINA 1 · RIGA 16',
      detected: 'dichiarazlone',
      reason: 'Carattere confuso: “l” oppure “i”',
      proposalLabel: 'Proposta',
      proposal: 'dichiarazione',
      canAcceptProposal: true,
      status: 'pending',
      finalValue: 'dichiarazione',
      contextSnippet: 'Con la presente [dichiarazlone] le parti confermano la consegna delle chiavi.'
    },
    {
      id: 'ocr-3',
      location: 'PAGINA 1 · RIGA 24',
      detected: '[illeggibile]',
      reason: 'Testo troppo sfocato per una proposta',
      proposalLabel: 'Correzione manuale',
      proposal: 'Da inserire',
      canAcceptProposal: false,
      status: 'pending',
      finalValue: '',
      contextSnippet: 'Importo deposito cauzionale pari a € [illeggibile] versato tramite bonifico.'
    }
  ],

  // Initial calendar events (Year: 2026, Month: 10 = November in 0-indexed JS Date)
  initialCalendarEvents: [
    {
      id: 'ev-1',
      year: 2026,
      month: 10,
      day: 6,
      dateLabel: '6 NOV',
      title: 'Pagamento Affitto',
      subtitle: '550€ · Scadenza mensile',
      shortTitle: 'Pagamento Affitto',
      kind: 'scadenza',
      color: 'blue'
    },
    {
      id: 'ev-2',
      year: 2026,
      month: 10,
      day: 12,
      dateLabel: '12 NOV',
      title: 'Pagamento Bollette',
      subtitle: 'Utenze · Scadenza mensile',
      shortTitle: 'Pagamento Bollette',
      kind: 'scadenza',
      color: 'blue'
    },
    {
      id: 'ev-3',
      year: 2026,
      month: 10,
      day: 18,
      dateLabel: '18 NOV',
      title: 'Verifica documenti subentro',
      subtitle: 'Due nuovi inquilini',
      shortTitle: 'Verifica subentro',
      kind: 'appuntamento',
      color: 'yellow'
    },
    {
      id: 'ev-4',
      year: 2026,
      month: 10,
      day: 19,
      dateLabel: '19 NOV',
      title: 'Manutenzione caldaia',
      subtitle: 'Venezia',
      shortTitle: 'Manutenzione caldaia',
      kind: 'appuntamento',
      color: 'green'
    },
    {
      id: 'ev-5',
      year: 2026,
      month: 10,
      day: 20,
      dateLabel: '20 NOV · 10:00',
      title: 'Incontro con l’inquilino',
      subtitle: 'Via Verdi · 10:00–11:00',
      shortTitle: '10:00 Incontro inquilino',
      kind: 'appuntamento',
      color: 'green'
    },
    {
      id: 'ev-6',
      year: 2026,
      month: 10,
      day: 24,
      dateLabel: '24 NOV',
      title: 'Scadenza registrazione subentro',
      subtitle: 'Agenzia delle Entrate',
      shortTitle: 'Registrazione subentro',
      kind: 'scadenza',
      color: 'yellow'
    },
    {
      id: 'ev-7',
      year: 2026,
      month: 10,
      day: 25,
      dateLabel: '25 NOV',
      title: 'Controllo impianti',
      subtitle: 'Casa in Toscana',
      shortTitle: 'Controllo impianti',
      kind: 'appuntamento',
      color: 'green'
    },
    {
      id: 'ev-8',
      year: 2026,
      month: 10,
      day: 27,
      dateLabel: '27 NOV',
      title: 'Inviare documenti aggiornati',
      subtitle: 'Pratica di subentro · Tutto il giorno',
      shortTitle: 'Inviare documenti',
      kind: 'scadenza',
      color: 'yellow'
    },
    {
      id: 'ev-9',
      year: 2026,
      month: 11,
      day: 6,
      dateLabel: '6 DIC',
      title: 'Pagamento Affitto',
      subtitle: '550€',
      shortTitle: 'Pagamento Affitto',
      kind: 'scadenza',
      color: 'blue'
    },
    {
      id: 'ev-10',
      year: 2026,
      month: 11,
      day: 12,
      dateLabel: '12 DIC',
      title: 'Pagamento Bollette',
      subtitle: 'Vedi resoconto novembre',
      shortTitle: 'Pagamento Bollette',
      kind: 'scadenza',
      color: 'blue'
    }
  ]
};
