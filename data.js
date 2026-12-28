/* Dati SIMULATI. Clienti, importi e risposte sono inventati: qui non vanno mai inseriti dati reali.
   Le date sono calcolate rispetto a oggi, così la demo è sempre attuale. */
(function () {
  const pad = (n) => String(n).padStart(2, "0");
  const giorno = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  // Mese "n mesi fa", nel formato 2026-12
  const mese = (n) => {
    const d = new Date();
    d.setDate(1); d.setMonth(d.getMonth() - n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  };

  const nomi = ["Aster Studio", "Vela Partners", "Nordline Group", "Orbite Design", "Lario Consulting", "Selva Events", "Aria Capital", "Riva Collection", "Alta Motori", "Linea Verde", "Mareli Studio", "Borea Hospitality", "Estro Media", "Solea Travel", "Cobalto Works", "Nexa Advisory", "Alba Touring", "Meridiana Studio", "Levante Office", "Folium Design", "Quarzo Group", "Atlantide Events", "Velario Lab", "Onda Partners", "Aurea Retail", "Monte Sereno", "Faro Digital", "Ulivo Capital"];
  const tratte = ["Milano Linate – Nizza", "Bologna – Parigi Le Bourget", "Roma Ciampino – Ginevra", "Verona – Ibiza", "Firenze – Olbia", "Venezia – Londra Luton", "Torino – Barcellona"];

  // Clienti senza preventivo: [voli nei 12 mesi prima dell'ultimo volo, mesi senza volare].
  // I primi 15 hanno superato la soglia dell'alert, gli ultimi 3 (dal numero 26) non ancora.
  const abitudini = { 0: [7, 2], 1: [4, 5], 2: [9, 3], 3: [1, 14], 4: [5, 3], 5: [6, 1], 6: [3, 7], 7: [3, 8], 8: [2, 12], 9: [8, 4], 10: [4, 4], 11: [1, 19], 12: [2, 16], 13: [5, 6], 14: [6, 2], 25: [7, 0], 26: [4, 2], 27: [2, 9] };
  // Dal 16 al 25 ci sono i preventivi in sospeso (3–26 giorni).
  const contatti = nomi.map((nome, i) => {
    const preventivo = !abitudini[i], [voliAnno, mesi] = abitudini[i] || [1 + (i * 3) % 8, 0], attesa = 3 + (i * 7) % 24;
    const fermo = Math.ceil(mesi * 30.5) + 5, voli = voliAnno + (i * 3) % 11;
    return {
      id: i + 1, nome, preventivo, attesa, mesi,
      stagionale: i < 15 && i % 6 === 2,
      // Un cliente ha chiesto di non ricevere proposte: il Radar blocca il ricontatto.
      contattabile: i !== 12,
      ultimaTratta: tratte[(i + 2) % 7],
      ultimoVolo: giorno(preventivo ? -(8 + (i * 23) % 150) : -fermo),
      voli,
      // Date di tutti i voli, dal più recente: da qui l'app calcola la priorità. In futuro arriveranno dal CRM.
      storico: Array.from({ length: voli }, (_, k) => giorno(-(preventivo ? 8 + (i * 23) % 150 : fermo) - (k < voliAnno ? Math.round(k * 350 / voliAnno) : 380 + (k - voliAnno) * 45))),
      codice: "CA-" + (1001 + i),
      tratta: tratte[i % 7],
      inviato: giorno(-attesa),
      partenza: giorno(6 + (i * 9) % 57),
      importo: 7400 + (i * 1350) % 24000,
      passeggeri: 2 + i % 6,
      broker: i % 2 ? "Broker 2" : "Broker 1",
      campione: i < 10 || (i >= 15 && i < 23)
    };
  });

  /* Storico simulato di feedback post-volo e preventivi non confermati, sugli stessi clienti del Radar.
     Negli ultimi sei mesi: 42 feedback e 28 preventivi non confermati, di cui 5 poi recuperati. */
  const motivi = ["Prezzo percepito alto", "Disponibilità e operatività", "Cambio di programmi", "Preferenza per altro operatore", "Altre motivazioni"];
  const diVolo = [
    ["Partenza puntuale e assistenza ottima. Il cambio di orario è stato difficile da concordare.", "Maggiore flessibilità sugli orari", "Cambio di orario più semplice"],
    ["Cabina confortevole ed equipaggio disponibile.", "Cabina adatta al lavoro", ""],
    ["Servizio puntuale. Avevamo chiesto più opzioni vegetariane.", "Menu vegetariano", "Opzioni vegetariane a bordo"],
    ["Il team ha gestito bene il transfer. Vorremmo un orario più flessibile al ritorno.", "Transfer coordinato e orario flessibile", ""],
    ["Assistenza rapida, ritorno da programmare il mese prossimo.", "Proposta per il volo di ritorno", ""]
  ];
  const diPreventivo = [
    ["La proposta supera il budget. Possiamo valutare un aereo più piccolo.", "Alternativa entro budget"],
    ["La fascia richiesta non era disponibile.", "Partenza nella prima fascia mattutina"],
    ["L'evento è stato rinviato.", "Ricontatto dopo la nuova data"],
    ["L'altro operatore ha offerto un orario più adatto.", "Più opzioni di partenza"],
    ["Le condizioni di cambio non erano compatibili con il programma.", "Condizioni di modifica più chiare"]
  ];
  // I feedback partono dai voli veri della demo: prima gli ultimi voli di ogni cliente, poi i precedenti.
  const voliFatti = contatti.flatMap((c) => c.storico.map((data, k) => ({ c, k, data }))).sort((a, b) => a.k - b.k || a.c.id - b.c.id);
  const tra = (da, a) => voliFatti.filter((v) => v.data >= giorno(-da) && v.data <= giorno(-a));
  const recenti = tra(183, 3).slice(0, 42);
  const votati = [...recenti, ...tra(366, 184).slice(0, 34), ...voliFatti.filter((v) => !v.k && v.data < giorno(-366))];
  const risposte = votati.map(({ c, k, data }, i) => {
    const [commento, preferenza, gap] = diVolo[i % 5];
    const umore = [.4, -.9, .5, .4, -.4, .3, .4][i % 7];
    const aree = [9.6, 9.3, 8.9, 8.8, 9.4].map((v, j) => Math.round(Math.min(10, v - .08 + umore + [-.6, -.2, 0, .2, .6][(i + j) % 5] - (i >= recenti.length ? .4 : 0)) * 10) / 10);
    return { tipo: "volo", id: "CL-" + (101 + i), cliente: c.nome, tratta: tratte[(c.id + 1 + k) % 7], data, voto: Math.round(aree.reduce((a, b) => a + b) * 2) / 10, aree, commento, preferenza, gap };
  });
  const ordineMotivi = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 4];
  const recuperi = [0, 0];
  for (let i = 0; i < 52; i++) {
    const c = contatti[(i * 5 + 3) % 28], m = i < 28 ? ordineMotivi[(i * 9) % 28] : i % 5, prima = i < 28 ? 0 : 1;
    const data = giorno(-(i < 28 ? 4 + Math.round(i * 6.3) : 188 + (i - 28) * 7));
    // Un preventivo può risultare recuperato solo se il cliente ha volato dopo.
    const recuperato = c.ultimoVolo > data && recuperi[prima] < [5, 3][prima];
    if (recuperato) recuperi[prima]++;
    risposte.push({ tipo: "preventivo", id: "CA-" + (990 - i), cliente: c.nome, tratta: tratte[(i * 3) % 7], data, motivo: motivi[m], commento: diPreventivo[m][0], preferenza: diPreventivo[m][1], gap: "", recuperato });
  }

  window.CIELO_DATA = {
    oggi: giorno(0), giorno, contatti,
    brokers: ["Broker 1", "Broker 2"],
    finestre: [3, 5, 7, 10, 14], finestra: 7,

    // Priorità del cliente in base ai voli in un anno, e mesi senza volare dopo cui parte l'alert.
    // Valori iniziali PROVVISORI, da confermare con Cielo: si cambiano anche dalla pagina.
    regole: { alta: { voli: 6, mesi: 1 }, media: { voli: 3, mesi: 3 }, bassa: { mesi: 12 } },

    // Quando un preventivo in sospeso ha priorità alta
    urgenza: { preventivoGiorni: 14, partenzaGiorni: 14 },

    motivi, aree: ["Puntualità", "Comfort a bordo", "Catering", "Flessibilità", "Assistenza"],

    // Una frase da tenere presente prima di preparare una nuova offerta, per ogni motivo
    consigli: ["Proponi anche un'alternativa entro budget.", "Conferma subito la disponibilità e offri una seconda fascia oraria.", "Chiedi se le nuove date sono state fissate.", "Offri più opzioni di partenza e spiega cosa è incluso.", "Chiarisci fin dall'inizio le condizioni di modifica."],
    risposte,

    // "Carica un esempio" riempie il test con questi esiti inventati.
    // Giorni rispetto a oggi: contatto, risposta. Senza esito il contatto è ancora aperto.
    esempio: {
      1: { contatto: -9, esito: "Nuova richiesta", risposta: -6, minuti: 8 },
      2: { contatto: -9, esito: "Nessuna risposta", minuti: 6 },
      3: { contatto: -8, minuti: 7 },
      4: { contatto: -8, esito: "Nessuna risposta", minuti: 9 },
      5: { contatto: -3, minuti: 11 },
      6: { contatto: -2, minuti: 7 },
      7: { contatto: -9, esito: "Non interessato", risposta: -7, minuti: 12 },
      8: { contatto: -9, esito: "Nessuna risposta", minuti: 5 },
      9: { contatto: -8, esito: "Nessuna risposta", minuti: 8 },
      16: { contatto: -9, esito: "Preventivo confermato", risposta: -8, minuti: 10 },
      17: { contatto: -9, esito: "Preventivo non confermato", risposta: -6, motivo: "Prezzo percepito alto", commento: "La proposta supera il budget.", preferenza: "Aereo più piccolo", minuti: 9 },
      18: { contatto: -8, minuti: 6 },
      19: { contatto: -7, esito: "Modifica del volo", risposta: -4, minuti: 14 },
      20: { contatto: -7, esito: "Preventivo non confermato", risposta: -5, motivo: "Preferenza per altro operatore", commento: "Hanno scelto un orario più comodo.", preferenza: "Più opzioni di partenza", minuti: 7 },
      21: { contatto: -2, minuti: 8 }
    }
  };
})();
