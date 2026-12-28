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
      ultimoVolo: giorno(preventivo ? -(40 + (i * 23) % 260) : -fermo),
      voli,
      // Date di tutti i voli, dal più recente: da qui l'app calcola la priorità. In futuro arriveranno dal CRM.
      storico: preventivo ? null : Array.from({ length: voli }, (_, k) => giorno(-fermo - (k < voliAnno ? Math.round(k * 350 / voliAnno) : 380 + (k - voliAnno) * 45))),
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

  window.CIELO_DATA = {
    oggi: giorno(0), giorno, contatti,
    brokers: ["Broker 1", "Broker 2"],
    finestre: [3, 5, 7, 10, 14], finestra: 7,

    // Priorità del cliente in base ai voli in un anno, e mesi senza volare dopo cui parte l'alert.
    // Valori iniziali PROVVISORI, da confermare con Cielo: si cambiano anche dalla pagina.
    regole: { alta: { voli: 6, mesi: 1 }, media: { voli: 3, mesi: 3 }, bassa: { mesi: 12 } },

    // Quando un preventivo in sospeso ha priorità alta
    urgenza: { preventivoGiorni: 14, partenzaGiorni: 14 },

    motivi: ["Prezzo", "Disponibilità aereo", "Tempistiche", "Altro operatore", "Esigenza annullata", "Altro"],
    aree: ["Puntualità", "Comfort", "Catering", "Assistenza"],

    voli: [
      { id: "v1", cliente: "Atelier Marenco", tratta: "Milano Linate – Parigi Le Bourget", data: giorno(-10) },
      { id: "v2", cliente: "Famiglia Rovati", tratta: "Roma Ciampino – Innsbruck", data: giorno(-8) },
      { id: "v3", cliente: "Delmas Consulting", tratta: "Torino – Londra Farnborough", data: giorno(-6) }
    ],

    // Storico simulato dei grafici: motivi raccolti e voti post-volo degli ultimi sei mesi
    storicoMotivi: { "Prezzo": 11, "Disponibilità aereo": 6, "Tempistiche": 5, "Altro operatore": 7, "Esigenza annullata": 4, "Altro": 2 },
    storicoFeedback: [
      { mese: mese(5), n: 9, voto: 3.9, aree: [3.6, 4.2, 3.7, 4.3] },
      { mese: mese(4), n: 12, voto: 3.7, aree: [3.2, 4.1, 3.6, 4.2] },
      { mese: mese(3), n: 8, voto: 4.0, aree: [3.9, 4.3, 3.6, 4.4] },
      { mese: mese(2), n: 7, voto: 4.1, aree: [4.0, 4.3, 3.8, 4.5] },
      { mese: mese(1), n: 6, voto: 4.3, aree: [4.2, 4.4, 3.9, 4.6] },
      { mese: mese(0), n: 5, voto: 4.2, aree: [4.1, 4.5, 3.8, 4.6] }
    ],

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
      17: { contatto: -9, esito: "Preventivo non confermato", risposta: -6, motivo: "Prezzo", minuti: 9 },
      18: { contatto: -8, minuti: 6 },
      19: { contatto: -7, esito: "Modifica del volo", risposta: -4, minuti: 14 },
      20: { contatto: -7, esito: "Preventivo non confermato", risposta: -5, motivo: "Altro operatore", minuti: 7 },
      21: { contatto: -2, minuti: 8 }
    }
  };
})();
