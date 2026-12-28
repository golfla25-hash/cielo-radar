/* Feedback e motivi: voli già fatti e preventivi non confermati, sugli stessi clienti del Radar. */
window.CIELO_FEEDBACK = (A) => {
  "use strict";
  const { PILOTA, app, dlg, $, $$, esc, giorni, piu, data, mese, dec, perc, scelte, scelto, opzioni, scheda, mostra, testata, toast } = A;
  const D = window.CIELO_DATA, PERSO = "Preventivo non confermato";
  const SCHEDE = [["", "Panoramica"], ["voli", "Feedback post-volo"], ["preventivi", "Preventivi non confermati"], ["azioni", "Insight e azioni"], ["confronto", "Prima e dopo"]];
  const PERIODI = [["3", "Ultimi 3 mesi", 92], ["6", "Ultimi 6 mesi", 183], ["12", "Ultimi 12 mesi", 366], ["", "Tutto lo storico", 0]];
  const STATI = ["Da valutare", "In lavorazione", "Completata"], TEAM = ["Marketing", "Account Management", "Operazioni"];
  const PARTECIPANTI = ["Account Manager 1", "Account Manager 2", "Account Manager 3", "Marketing"];
  const ui = { scheda: "", periodo: "6", cerca: "", categoria: "", partecipante: PARTECIPANTI[0], caso: "" };
  const pulito = (s) => String(s).trim().toLowerCase();
  const nuovoId = () => "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const voto = (v) => (v == null ? "–" : dec(v));

  /* ---------- Archivio: storico, esiti registrati nel Radar e questionari ---------- */
  function tutti() {
    const { feedback, recuperi } = A.stato;
    return [
      ...D.risposte.map((x) => (x.id in recuperi ? { ...x, recuperato: recuperi[x.id] } : x)),
      ...D.contatti.filter((c) => scheda(c).esito === PERSO).map((c) => { const r = scheda(c); return { tipo: "preventivo", id: "c" + c.id, contatto: c.id, codice: c.codice, cliente: c.nome, tratta: c.tratta, data: r.risposta || r.contatto, motivo: r.motivo, commento: r.commento, preferenza: r.preferenza, gap: r.gap, recuperato: r.recuperato }; }),
      ...feedback.filter((x) => x.tipo !== "confronto")
    ].sort((a, b) => b.data.localeCompare(a.data));
  }
  const rif = (x) => x.codice || (D.risposte.some((y) => y.id === x.id) ? x.id : "");
  function periodo(precedente) {
    const g = PERIODI.find((p) => p[0] === ui.periodo)[2];
    if (!g) return precedente ? [] : tutti();
    const da = piu(D.oggi, -g), prima = piu(D.oggi, -2 * g);
    return tutti().filter((x) => (precedente ? x.data >= prima && x.data < da : x.data >= da));
  }
  function conti(righe) {
    const voli = righe.filter((x) => x.tipo === "volo"), prev = righe.filter((x) => x.tipo === "preventivo");
    return {
      voli, prev, voto: media(voli.map((x) => x.voto)), aree: D.aree.map((_, i) => media(voli.map((x) => x.aree[i]))),
      motivi: D.motivi.map((m) => prev.filter((x) => x.motivo === m).length), recuperati: prev.filter((x) => x.recuperato).length
    };
  }
  const primo = (v, scegli) => v.indexOf(scegli(...v));

  /* ---------- Grafici ad anello ---------- */
  function anello(parti, centro, sotto, nome) {
    const tot = parti.reduce((t, p) => t + p[0], 0), C = 2 * Math.PI * 70;
    let da = 0;
    const archi = parti.map(([n, colore, tip]) => {
      if (!n) return "";
      const l = (n / tot) * C, el = `<circle cx="100" cy="100" r="70" fill="none" stroke="${colore}" stroke-width="22" stroke-dasharray="${Math.max(l - 2, 1)} ${C}" stroke-dashoffset="${-da}" transform="rotate(-90 100 100)" ${tip ? `data-tip="${esc(tip)}"` : ""}/>`;
      da += l; return el;
    }).join("");
    return `<svg viewBox="0 0 200 200" role="img" aria-label="${esc(nome)}">${archi}<text x="100" y="103" text-anchor="middle" font-size="34" font-weight="700" fill="var(--ink)">${centro}</text><text x="100" y="123" text-anchor="middle" font-size="13" fill="var(--ink2)">${sotto}</text></svg>`;
  }
  function linea(righe) {
    const n = +ui.periodo || 12, oggi = new Date(D.oggi + "T12:00:00Z");
    const mesi = Array.from({ length: n }, (_, i) => {
      const m = new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() - (n - 1 - i), 1)).toISOString().slice(0, 7), v = righe.filter((x) => x.data.startsWith(m));
      return { mese: m, n: v.length, voto: media(v.map((x) => x.voto)) };
    });
    const W = innerWidth < 760 ? 340 : 1140, H = 230, l = 28, r = 16, t = 20, b = 30;
    // L'asse parte da 1 come la scala dei voti; i mesi senza risposte restano vuoti.
    const x = (i) => l + 24 + (i * (W - l - r - 48)) / (n - 1), y = (v) => t + ((10 - v) * (H - t - b)) / 9, pieni = mesi.map((m, i) => (m.n ? i : -1)).filter((i) => i >= 0);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Voto medio per mese, valori nella tabella sotto">
      ${[1, 4, 7, 10].map((v) => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${l - 10}" y="${y(v) + 4}" text-anchor="end" font-size="13" fill="var(--ink2)">${v}</text>`).join("")}
      <polyline points="${pieni.map((i) => `${x(i)},${y(mesi[i].voto)}`).join(" ")}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/>
      ${mesi.map((m, i) => `${m.n ? `<circle cx="${x(i)}" cy="${y(m.voto)}" r="5" fill="var(--s1)" stroke="#fff" stroke-width="2"/>` : ""}<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="${W < 400 && n > 6 ? 10 : 13}" fill="var(--ink2)">${mese(m.mese)}</text>
        <rect x="${x(i) - 12}" y="${t}" width="24" height="${H - t - b}" fill="transparent" data-tip="${mese(m.mese)}: ${m.n ? `${dec(m.voto)} su 10 (${m.n === 1 ? "1 risposta" : m.n + " risposte"})` : "nessuna risposta"}"/>`).join("")}
      ${[...new Set([pieni[0], pieni[pieni.length - 1]])].filter((i) => i >= 0).map((i) => `<text x="${x(i)}" y="${y(mesi[i].voto) + 24}" text-anchor="middle" font-size="14" font-weight="600" fill="var(--ink)">${dec(mesi[i].voto)}</text>`).join("")}</svg>
      <details><summary>Vedi i numeri</summary><table class="nums"><thead><tr><th scope="col">Mese</th><th scope="col">Voto</th><th scope="col">Risposte</th></tr></thead><tbody>${mesi.map((m) => `<tr><th scope="row">${mese(m.mese)}</th><td>${voto(m.voto)}</td><td>${m.n}</td></tr>`).join("")}</tbody></table></details>`;
  }

  /* ---------- Proposte: regole fisse sui dati del periodo ---------- */
  function proposte(s) {
    const casi = (n) => (n === 1 ? "1 caso" : `${n} casi`), p = [];
    if (s.motivi[0]) p.push(["prezzo", "Proporre una variante entro budget", TEAM[1], `${casi(s.motivi[0])} con il prezzo come motivo. Valutare un aereo alternativo o una fascia oraria più conveniente.`]);
    if (s.motivi[1]) p.push(["fasce", "Verificare le fasce di disponibilità", TEAM[2], `${casi(s.motivi[1])} per disponibilità e operatività. Verificare le fasce richieste e comunicare alternative.`]);
    if (s.voli.length) {
      p.push(["valore", "Valorizzare il servizio nelle comunicazioni", TEAM[0], `La voce più apprezzata è ${D.aree[primo(s.aree, Math.max)].toLowerCase()} (${dec(Math.max(...s.aree))}). Citarla nelle comunicazioni ai clienti che l'hanno premiata.`]);
      p.push(["voce", "Rivedere la voce con il voto più basso", TEAM[1], `È ${D.aree[primo(s.aree, Math.min)].toLowerCase()} (${dec(Math.min(...s.aree))}). Leggere i commenti e concordare delle alternative.`]);
    }
    return p.map(([chiave, testo, team, perche]) => ({ chiave, testo, team, perche, stato: (A.stato.azioni.find((a) => a.chiave === chiave) || {}).stato || STATI[0] }));
  }
  function insight(s) {
    const r = [];
    if (s.voli.length) r.push(`${D.aree[primo(s.aree, Math.max)]} è la voce più apprezzata (${dec(Math.max(...s.aree))} su 10).`, `${D.aree[primo(s.aree, Math.min)]} ha il voto più basso (${dec(Math.min(...s.aree))} su 10).`);
    if (s.prev.length) r.push(`Prezzo e disponibilità spiegano il ${perc(s.motivi[0] + s.motivi[1], s.prev.length)} dei preventivi non confermati.`);
    return r;
  }

  /* ---------- Pagina ---------- */
  function vista() {
    const s = conti(periodo()), p = conti(periodo(true)), c0 = p.voli.length && p.prev.length;
    const diff = (a, b, unita = "", d = 0) => { if (!c0 || a == null || b == null) return "Nessun periodo precedente"; const v = Math.round((a - b) * 10 ** d) / 10 ** d; return `${v > 0 ? "+" : v < 0 ? "−" : ""}${d ? dec(Math.abs(v)) : Math.abs(v)}${unita} sul periodo precedente`; };
    const tasso = (x) => (x.prev.length ? (100 * x.recuperati) / x.prev.length : null);
    const cella = (t, v, d) => `<div><span>${t}</span><b>${v}</b><small>${d}</small></div>`;
    app.innerHTML = `<div class="wrap"><div class="plain phead" style="margin-bottom:24px"><div><h1>Feedback e motivi</h1><p>Come è andato il volo e perché un preventivo non è stato confermato. Le risposte restano in azienda e guidano l'offerta successiva.</p></div>
        <div class="btns"><label class="inline">Periodo <select id="periodo" style="width:auto">${PERIODI.map(([v, t]) => `<option value="${v}" ${v === ui.periodo ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <button class="btn alt" id="fcsv">Esporta CSV</button><button class="btn" id="questionario">Registra feedback</button></div></div>
      <div class="strip" role="group" aria-label="Numeri del periodo">
        ${cella("Feedback post-volo", s.voli.length, diff(s.voli.length, p.voli.length))}
        ${cella("Preventivi non confermati", s.prev.length, diff(s.prev.length, p.prev.length))}
        ${cella("Soddisfazione media", s.voto == null ? "–" : `${dec(s.voto)} / 10`, diff(s.voto, p.voto, "", 1))}
        ${cella("Tasso di riconversione", perc(s.recuperati, s.prev.length), diff(tasso(s), tasso(p), " punti", 1))}</div>
      <div class="schede" role="group" aria-label="Viste">${SCHEDE.map(([k, t]) => `<button data-scheda="${k}" ${k === ui.scheda ? `aria-current="true"` : ""}>${t}</button>`).join("")}</div>
      <div id="contenuto"></div></div>${A.PIEDE}`;
    $$("[data-scheda]").forEach((b) => b.onclick = () => { apriScheda(b.dataset.scheda); $(`[data-scheda="${ui.scheda}"]`).focus({ preventScroll: true }); });
    $("#periodo").onchange = (e) => { ui.periodo = e.target.value; vista(); $("#periodo").focus(); };
    $("#questionario").onclick = () => registra(ui.scheda === "preventivi" ? "preventivo" : "volo");
    $("#fcsv").onclick = () => esportaVista(s);
    ({ "": panoramica, voli: elenco, preventivi: elenco, azioni, confronto })[ui.scheda](s);
  }
  function apriScheda(k, categoria = "") { const y = scrollY; Object.assign(ui, { scheda: k, categoria, cerca: "" }); vista(); scrollTo(0, y); }

  function panoramica(s) {
    const v = s.voto || 0, vuoto = (t) => `<p class="muted">${t}</p>`;
    $("#contenuto").innerHTML = `<div class="grid">
      <section class="panel"><div><h2>Feedback post-volo</h2><p class="muted small">Soddisfazione e voti per voce, da 1 a 10</p></div>
        ${!s.voli.length ? vuoto("Ancora nessun feedback in questo periodo.") : `<div class="donut">${anello([[v * .3, "var(--f1)", `Voto medio: ${dec(v)} su 10`], [v * .7, "var(--f2)", `Voto medio: ${dec(v)} su 10`], [10 - v, "var(--f3)"]], dec(v), "media su 10", `Soddisfazione media ${dec(v)} su 10`)}
          <div class="voci">${D.aree.map((k, i) => `<div class="hbar"><span>${esc(k)}</span><b>${dec(s.aree[i])}</b><div class="track" data-tip="${esc(k)}: ${dec(s.aree[i])} su 10"><i style="width:${s.aree[i] * 10}%"></i></div></div>`).join("")}</div></div>`}</section>
      <section class="panel"><div><h2>Preventivi non confermati</h2><p class="muted small">Scegli un motivo per vedere i casi</p></div>
        ${!s.prev.length ? vuoto("Ancora nessun motivo in questo periodo. Compaiono qui quando un preventivo non viene confermato.") : `<div class="donut">${anello(s.motivi.map((n, i) => [n, `var(--m${i + 1})`, `${D.motivi[i]}: ${n} (${perc(n, s.prev.length)})`]), s.prev.length, "preventivi", "Motivi di mancata conferma, valori nell'elenco accanto")}
          <div class="motivi">${D.motivi.map((k, i) => `<button data-motivo="${i}"><i class="sw" style="background:var(--m${i + 1})"></i><span>${esc(k)}</span><small>${s.motivi[i]}</small><b>${perc(s.motivi[i], s.prev.length)}</b></button>`).join("")}</div></div>`}</section>
      <section class="panel"><h2>Cosa emerge</h2>${insight(s).length ? `<ul class="punti">${insight(s).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : vuoto("Servono le prime risposte.")}</section>
      <section class="panel"><h2>Azioni suggerite</h2>${proposte(s).length ? `<ul class="punti">${proposte(s).slice(0, 3).map((a) => `<li>${esc(a.testo)} <span class="small muted">(${esc(a.team)})</span></li>`).join("")}</ul>
        <div class="btns"><button class="btn alt" id="apriazioni">Apri le azioni</button></div>` : vuoto("Compaiono con i primi feedback.")}</section>
      <section class="panel wide"><div><h2>Soddisfazione mese per mese</h2><p class="muted small">Voto complessivo medio, da 1 a 10</p></div>${s.voli.length ? linea(s.voli) : vuoto("Ancora nessun feedback in questo periodo.")}</section>
      <details class="panel wide"><summary>Come si leggono gli indicatori</summary><dl>
        <div><dt>Periodo</dt><dd>Conta i giorni all'indietro da oggi. Il confronto è con lo stesso numero di giorni subito prima.</dd></div>
        <div><dt>Soddisfazione media</dt><dd>La media dei voti complessivi dati dopo il volo, da 1 a 10.</dd></div>
        <div><dt>Tasso di riconversione</dt><dd>I preventivi prima non confermati e poi recuperati, sul totale dei non confermati nel periodo. Il recupero si registra caso per caso.</dd></div>
        <div><dt>Motivi</dt><dd>La quota di ogni motivo sui preventivi non confermati nel periodo. Le percentuali sono arrotondate.</dd></div></dl></details></div>`;
    $$("[data-motivo]").forEach((b) => b.onclick = () => apriScheda("preventivi", D.motivi[b.dataset.motivo]));
    if ($("#apriazioni")) $("#apriazioni").onclick = () => apriScheda("azioni");
  }

  function filtrate(s) {
    const q = pulito(ui.cerca), k = ui.categoria;
    return (ui.scheda === "voli" ? s.voli : s.prev).filter((x) => pulito([rif(x), x.cliente, x.tratta].join(" ")).includes(q) && (!k || (x.tipo === "volo" ? (k === "Voto sotto 9" ? x.voto < 9 : x.voto >= 9) : x.motivo === k)));
  }
  function elenco(s) {
    const volo = ui.scheda === "voli";
    $("#contenuto").innerHTML = `<section class="panel"><div class="phead"><div><h2>${volo ? "Feedback post-volo" : "Preventivi non confermati"}</h2><p class="muted" id="fquanti" role="status"></p></div>
      <div class="tools"><input type="search" id="fcerca" placeholder="Cerca cliente o tratta" aria-label="Cerca cliente o tratta" value="${esc(ui.cerca)}"><select id="fcat" aria-label="Filtra">${`<option value="">${volo ? "Tutti i voti" : "Tutti i motivi"}</option>`}${opzioni(volo ? ["Voto sotto 9", "Voto da 9 in su"] : D.motivi, ui.categoria)}</select></div></div>
      <table class="risp"><thead><tr><th scope="col">Cliente</th><th scope="col">Tratta</th><th scope="col">Data</th><th scope="col">${volo ? "Voto" : "Motivo"}</th><th scope="col">Preferenza</th>${volo ? "" : `<th scope="col">Riconversione</th>`}</tr></thead><tbody id="frighe"></tbody></table><p class="empty" id="fvuoto" hidden>Nessun caso corrisponde ai filtri.</p></section>`;
    const righe = () => {
      const r = filtrate(s);
      $("#fquanti").textContent = r.length === 1 ? "1 caso" : `${r.length} casi`; $("#fvuoto").hidden = !!r.length;
      $("#frighe").innerHTML = r.map((x) => `<tr><td><button class="name" data-caso="${esc(x.id)}">${esc(x.cliente)}</button><small>${esc(rif(x))}</small></td><td>${esc(x.tratta)}</td><td>${data(x.data)}</td>
        <td>${volo ? `<b>${dec(x.voto)}</b> / 10` : esc(x.motivo)}</td><td>${esc(x.preferenza || "–")}</td>${volo ? "" : `<td><span class="tag ${x.recuperato ? "ok" : ""}">${x.recuperato ? "Recuperato" : "Da recuperare"}</span></td>`}</tr>`).join("");
      $$("[data-caso]").forEach((b) => b.onclick = () => caso(b.dataset.caso));
    };
    righe();
    $("#fcerca").oninput = (e) => { ui.cerca = e.target.value; righe(); };
    $("#fcat").onchange = (e) => { ui.categoria = e.target.value; righe(); };
  }

  /* ---------- Scheda di un feedback ---------- */
  const cliente = (x) => D.contatti.find((y) => (x.contatto ? y.id === x.contatto : pulito(y.nome) === pulito(x.cliente)));
  const voce = (t, v) => (v ? `<div><dt>${t}</dt><dd>${v}</dd></div>` : "");
  const prova = (x) => `<dl>${voce("Cosa ha detto", esc(x.commento))}${voce("Preferenza o esigenza futura", esc(x.preferenza))}${voce("Aspettativa non soddisfatta", esc(x.gap))}
    ${x.tipo === "volo" ? voce("Voto complessivo", `${dec(x.voto)} su 10`) + voce("Voti per voce", D.aree.map((a, i) => `${esc(a)} ${dec(x.aree[i])}`).join(", ")) : voce("Motivo", esc(x.motivo))}</dl>`;
  function caso(id) {
    const x = tutti().find((y) => y.id === id);
    if (!x) return;
    const c = cliente(x), mio = A.stato.feedback.includes(x);
    mostra(`${testata(x.cliente, [rif(x), x.tratta, data(x.data)].filter(Boolean).join(", "))}<div class="work"><div class="stack">
      ${x.tipo === "preventivo" ? `<div><span class="tag ${x.recuperato ? "ok" : ""}">${x.recuperato ? "Recuperato" : "Da recuperare"}</span></div>` : ""}${prova(x)}</div>
      <div class="btns">${x.tipo === "preventivo" ? `<button class="btn" id="frec">${x.recuperato ? "Annulla il recupero" : "Registra il recupero"}</button>` : ""}${c ? `<button class="btn alt" id="fcliente">Apri scheda cliente</button>` : ""}${mio ? `<button class="btn alt" id="fvia">Elimina feedback</button>` : ""}</div></div>`, true);
    if (c) $("#fcliente").onclick = () => A.apri(c.id);
    if ($("#frec")) $("#frec").onclick = () => {
      const si = !x.recuperato;
      if (x.contatto) { const r = scheda(c); r.recuperato = si; r.storia.unshift({ quando: D.oggi, cosa: si ? "Preventivo recuperato" : "Recupero annullato" }); }
      else if (mio) x.recuperato = si; else A.stato.recuperi[x.id] = si;
      A.salva(); A.ridisegna(); caso(id); toast(si ? "Recupero registrato" : "Recupero annullato");
    };
    if (mio) $("#fvia").onclick = (e) => { conferma(e.target, "Conferma: elimina il feedback", "feedback", x, () => dlg.close()); };
  }
  async function conferma(b, testo, tabella, x, poi) {
    if (!b.dataset.sicuro) { b.dataset.sicuro = "1"; b.textContent = testo; return; }
    b.disabled = true;
    if (!(await A.elimina(tabella, x))) { b.disabled = false; return; }
    A.stato[tabella] = A.stato[tabella].filter((y) => y !== x);
    A.salva(); if (poi) poi(); A.ridisegna(); toast("Eliminato");
  }

  /* ---------- Registrazione ---------- */
  const RICHIESTE = {
    volo: () => `Buongiorno,\n\ncom'è andato il vostro ultimo volo? Bastano pochi secondi: rispondete con un voto da 1 a 10 per ogni voce.\n\nVoto complessivo:\n${D.aree.map((a) => a + ":").join("\n")}\n\nC'è qualcosa che possiamo migliorare o che preferite per la prossima volta?\n\nGrazie,\nCielo Aviation`,
    preventivo: () => `Buongiorno,\n\nabbiamo visto che il preventivo non è stato confermato. Ci aiutate a capire il motivo?\n\n${D.motivi.map((m) => "- " + m).join("\n")}\n\nSe volete, aggiungete cosa vi avrebbe fatto scegliere la nostra proposta.\n\nGrazie,\nCielo Aviation`
  };
  function registra(tipo, c) {
    const aperti = D.contatti.filter((x) => x.preventivo && !scheda(x).scartato && !["Preventivo confermato", PERSO].includes(scheda(x).esito));
    const dati = { cliente: c ? c.nome : "", tratta: "", data: D.oggi };
    const disegna = () => {
      const volo = tipo === "volo";
      mostra(`${testata("Registra feedback", "Riporta le risposte del cliente")}<div class="work"><form class="stack" id="ff" novalidate>
        <fieldset><legend>Tipo</legend>${scelte("ftipo", ["Feedback post-volo", PERSO], volo ? "Feedback post-volo" : PERSO)}</fieldset>
        ${volo ? "" : `<div class="field"><label for="fprev">Preventivo</label><select id="fprev"><option value="">Non è nella lista del Radar</option>${aperti.map((x) => `<option value="${x.id}" ${c && x.id === c.id ? "selected" : ""}>${esc(x.nome)}, ${esc(x.tratta)}${x.codice ? ` (${esc(x.codice)})` : ""}</option>`).join("")}</select></div>`}
        <div class="cols due" id="fchi"><div class="field"><label for="fcli">Cliente</label><input type="text" id="fcli" list="lclienti" maxlength="120" autocomplete="off" value="${esc(dati.cliente)}"><datalist id="lclienti">${[...new Set(D.contatti.map((x) => x.nome))].map((n) => `<option value="${esc(n)}">`).join("")}</datalist></div>
          <div class="field"><label for="ftratta">Tratta</label><input type="text" id="ftratta" maxlength="120" value="${esc(dati.tratta)}"></div></div>
        <div class="field"><label for="fdata">${volo ? "Data del volo" : "Data della risposta"}</label><input type="date" id="fdata" max="${D.oggi}" value="${dati.data}"></div>
        ${volo ? `<fieldset><legend>Voti da 1 a 10</legend><div class="voti">${["Voto complessivo", ...D.aree].map((a, i) => `<div class="field"><label for="fv${i}">${esc(a)}</label><input type="number" id="fv${i}" min="1" max="10" step="0.1" inputmode="decimal"></div>`).join("")}</div></fieldset>`
          : `<fieldset><legend>Perché non ha confermato?</legend>${scelte("fmotivo", D.motivi)}</fieldset>`}
        <div class="field"><label for="fcomm">Cosa ha detto il cliente</label><textarea id="fcomm" maxlength="700"></textarea></div>
        <div class="cols due"><div class="field"><label for="fpref">Preferenza o esigenza futura</label><input type="text" id="fpref" maxlength="180"></div><div class="field"><label for="fgap">Aspettativa non soddisfatta</label><input type="text" id="fgap" maxlength="180"></div></div>
        <p class="error" role="alert" hidden></p><div class="btns"><button class="btn">Salva feedback</button></div></form>
        <details><summary>Chiedilo al cliente via email</summary><div class="stack" style="margin-top:14px"><div class="field"><label for="frich">Testo da copiare e inviare dalla tua posta</label><textarea id="frich" style="min-height:220px">${esc(RICHIESTE[tipo]())}</textarea></div><div class="btns"><button class="btn alt" id="fcopia">Copia il testo</button></div></div></details></div>`, true);
      const f = $("#ff"), err = $(".error", f), scelta = () => (volo ? null : aperti.find((x) => String(x.id) === $("#fprev").value));
      const proponi = () => { const x = volo && D.contatti.find((y) => pulito(y.nome) === pulito($("#fcli").value)); if (x && x.ultimoVolo && !$("#ftratta").value) { $("#ftratta").value = x.ultimaTratta || ""; $("#fdata").value = x.ultimoVolo; } };
      proponi(); $("#fcli").onchange = proponi;
      if (!volo) { const chi = () => { $("#fchi").hidden = !!scelta(); }; chi(); $("#fprev").addEventListener("change", chi); }
      $$("input[name=ftipo]", f).forEach((r) => r.onchange = () => { Object.assign(dati, { cliente: $("#fcli").value, tratta: "", data: D.oggi }); tipo = scelto("ftipo", f) === PERSO ? "preventivo" : "volo"; disegna(); $("input[name=ftipo]:checked").focus(); });
      $("#fcopia").onclick = () => A.copia($("#frich"), "Testo copiato");
      f.oninput = () => { err.hidden = true; };
      f.onsubmit = (e) => {
        e.preventDefault();
        const no = (t) => { err.textContent = t; err.hidden = false; }, val = (id) => $(id).value.trim();
        const x = scelta(), quando = $("#fdata").value, extra = { commento: val("#fcomm"), preferenza: val("#fpref"), gap: val("#fgap") };
        if (!x && (!val("#fcli") || !val("#ftratta"))) return no("Scrivi cliente e tratta.");
        if (!quando || quando > D.oggi) return no("Usa una data fino a oggi.");
        let id = nuovoId();
        const base = { tipo, id, cliente: val("#fcli"), tratta: val("#ftratta"), data: quando, ...extra };
        if (volo) {
          const v = ["Voto complessivo", ...D.aree].map((_, i) => +$("#fv" + i).value);
          if (v.some((n) => !(n >= 1 && n <= 10))) return no("Dai a tutte le voci un voto da 1 a 10.");
          A.stato.feedback.push({ ...base, voto: v[0], aree: v.slice(1) });
        } else {
          const motivo = scelto("fmotivo", f);
          if (!motivo) return no("Scegli il motivo.");
          if (x) {
            const r = scheda(x);
            if (r.contatto && quando < r.contatto) return no("La risposta non può essere prima del ricontatto.");
            Object.assign(r, { contatto: r.contatto || quando, risposta: quando, esito: PERSO, motivo, ...extra, recuperato: false, esempio: false });
            r.storia.unshift({ quando: D.oggi, cosa: `${PERSO}: ${motivo}` }); id = "c" + x.id;
          } else A.stato.feedback.push({ ...base, motivo, recuperato: false });
        }
        const g = PERIODI.find((p) => p[0] === ui.periodo)[2];
        if (g && quando < piu(D.oggi, -g)) ui.periodo = ""; // altrimenti il feedback appena inserito non si vedrebbe
        A.salva(); A.ridisegna(); caso(id); toast("Feedback salvato: è nei grafici e nella scheda del cliente");
      };
    };
    disegna();
  }

  /* ---------- Insight e azioni ---------- */
  function azioni(s) {
    const pr = proposte(s), mie = A.stato.azioni.filter((a) => !a.chiave);
    const stato = (attr, val, nome) => `<label class="inline">Stato <select ${attr} aria-label="Stato: ${esc(nome)}">${opzioni(STATI, val)}</select></label>`;
    $("#contenuto").innerHTML = `<div class="grid">${pr.map((a) => `<section class="panel"><div><p class="small muted">${esc(a.team)}</p><h2>${esc(a.testo)}</h2></div><p>${esc(a.perche)}</p>${stato(`data-proposta="${a.chiave}"`, a.stato, a.testo)}</section>`).join("")}
      ${mie.map((a, i) => `<section class="panel"><div><p class="small muted">${esc(a.team)}, aggiunta il ${data(a.data)}</p><h2>${esc(a.testo)}</h2></div><div class="btns">${stato(`data-mia="${i}"`, a.stato, a.testo)}<button class="btn alt" data-via="${i}">Elimina</button></div></section>`).join("")}
      <section class="panel wide"><div><h2>Aggiungi un'azione</h2><p class="muted small">${pr.length ? "Le proposte qui sopra cambiano con i dati del periodo. Qui aggiungi quelle decise dal team." : "Le proposte automatiche compaiono con i primi feedback."}</p></div>
        <form class="addrow" id="faz"><div class="field"><label for="atesto">Azione</label><input type="text" id="atesto" maxlength="160" required></div><div class="field"><label for="ateam">Chi se ne occupa</label><select id="ateam">${opzioni(TEAM)}</select></div><button class="btn">Aggiungi</button></form></section></div>`;
    const salva = (t) => { const y = scrollY; A.salva(); vista(); scrollTo(0, y); toast(t); };
    $$("[data-proposta]").forEach((e) => e.onchange = () => {
      const p = pr.find((x) => x.chiave === e.dataset.proposta), a = A.stato.azioni.find((x) => x.chiave === p.chiave);
      if (a) a.stato = e.value; else A.stato.azioni.unshift({ chiave: p.chiave, testo: p.testo, team: p.team, stato: e.value, data: D.oggi });
      salva("Stato aggiornato"); $(`[data-proposta="${p.chiave}"]`).focus({ preventScroll: true });
    });
    $$("[data-mia]").forEach((e) => e.onchange = () => { mie[e.dataset.mia].stato = e.value; salva("Stato aggiornato"); });
    $$("[data-via]").forEach((b) => b.onclick = () => conferma(b, "Conferma", "azioni", mie[b.dataset.via]));
    $("#faz").onsubmit = (e) => {
      e.preventDefault();
      const testo = $("#atesto").value.trim();
      if (!testo) return;
      A.stato.azioni.unshift({ chiave: "", testo, team: $("#ateam").value, stato: STATI[0], data: D.oggi });
      salva("Azione aggiunta"); $("#atesto").focus({ preventScroll: true });
    };
  }

  /* ---------- Prima e dopo: la decisione cambia leggendo il feedback? ---------- */
  function confronto() {
    const t = tutti(), casi = [...t.filter((x) => x.tipo === "volo").slice(0, 4), ...t.filter((x) => x.tipo === "preventivo").slice(0, 4)];
    const nome = (x) => `${x.tipo === "volo" ? "Volo" : "Preventivo"}: ${x.cliente}, ${x.tratta}, ${data(x.data)}`;
    const x = casi.find((y) => y.id === ui.caso) || casi[0], fatti = A.stato.feedback.filter((y) => y.tipo === "confronto"), finiti = fatti.filter((y) => y.dopo);
    const r = x && fatti.find((y) => y.partecipante === ui.partecipante && y.caso === x.id);
    const c = x && cliente(x);
    $("#contenuto").innerHTML = `<section class="panel stack"><div><h2>Il feedback cambia la decisione?</h2><p class="muted">Da provare con 2 o 3 Account Manager e un referente Marketing, su un volo completato e su un preventivo non confermato. Prima scrivi la proposta con i soli dati commerciali, poi leggi il feedback e annota cosa cambieresti.</p></div>
      ${!x ? `<p class="muted">Serve almeno un feedback registrato.</p>` : `<form class="stack" id="fconf" novalidate><div class="cols due"><div class="field"><label for="fpart">Partecipante</label><select id="fpart">${opzioni(PARTECIPANTI, ui.partecipante)}</select></div>
        <div class="field"><label for="fcaso">Caso</label><select id="fcaso">${casi.map((y) => `<option value="${esc(y.id)}" ${y === x ? "selected" : ""}>${esc(nome(y))}</option>`).join("")}</select></div></div>
        <div class="msg"><dl id="commerciali">${voce("Cliente", esc(x.cliente))}${voce("Riferimento", esc(rif(x)))}${voce(x.tipo === "volo" ? "Volo completato" : PERSO, `${esc(x.tratta)}, ${data(x.data)}`)}${c ? voce("Broker", esc(scheda(c).broker)) + voce("Ultimo volo", c.ultimoVolo ? data(c.ultimoVolo) : "") : ""}</dl></div>
        <div class="field"><label for="fprima">Cosa proporresti con i soli dati commerciali</label><textarea id="fprima" maxlength="700" ${r ? "readonly" : ""}>${esc(r ? r.prima : "")}</textarea></div>
        ${r ? `<div class="msg">${prova(x)}</div><div class="field"><label for="fdopo">Criticità emersa e azione rivista</label><textarea id="fdopo" maxlength="700">${esc(r.dopo)}</textarea></div>` : ""}
        <p class="error" role="alert" hidden></p><div class="btns"><button class="btn">${r ? "Salva" : "Salva e mostra il feedback"}</button></div></form>`}</section>
      ${finiti.length ? `<section class="panel stack"><h2>Confronti completati: ${finiti.length}</h2>${finiti.map((y, i) => `<details><summary>${esc(y.partecipante)}. ${esc(y.titolo)}</summary><p><b>Prima:</b> ${esc(y.prima)}</p><p><b>Dopo:</b> ${esc(y.dopo)}</p><p><button class="btn alt" data-canc="${i}">Elimina</button></p></details>`).join("")}</section>` : ""}`;
    $$("[data-canc]").forEach((b) => b.onclick = () => conferma(b, "Conferma", "feedback", finiti[b.dataset.canc]));
    if (!x) return;
    $("#fpart").onchange = (e) => { ui.partecipante = e.target.value; confronto(); $("#fpart").focus(); };
    $("#fcaso").onchange = (e) => { ui.caso = e.target.value; confronto(); $("#fcaso").focus(); };
    $("#fconf").onsubmit = (e) => {
      e.preventDefault();
      const testo = $(r ? "#fdopo" : "#fprima").value.trim();
      if (!testo) { const p = $(".error", e.target); p.textContent = r ? "Scrivi la criticità emersa e l'azione rivista." : "Scrivi prima la tua proposta."; p.hidden = false; return; }
      ui.caso = x.id;
      if (r) r.dopo = testo; else A.stato.feedback.push({ tipo: "confronto", id: nuovoId(), data: D.oggi, partecipante: ui.partecipante, caso: x.id, titolo: nome(x), prima: testo, dopo: "" });
      A.salva(); confronto(); toast(r ? "Confronto salvato" : "Proposta salvata: ora leggi il feedback"); if (!r) $("#fdopo").focus();
    };
  }

  /* ---------- CSV della vista aperta ---------- */
  function esportaVista(s) {
    const nome = SCHEDE.find((x) => x[0] === ui.scheda)[1], file = `cielo-feedback-${ui.scheda || "panoramica"}.csv`;
    let righe;
    if (ui.scheda === "azioni") righe = [["Azione", "Team", "Perché", "Stato"], ...proposte(s).map((a) => [a.testo, a.team, a.perche, a.stato]), ...A.stato.azioni.filter((a) => !a.chiave).map((a) => [a.testo, a.team, "Aggiunta dal team", a.stato])];
    else if (ui.scheda === "confronto") righe = [["Partecipante", "Caso", "Prima", "Dopo"], ...A.stato.feedback.filter((x) => x.tipo === "confronto").map((x) => [x.partecipante, x.titolo, x.prima, x.dopo])];
    else righe = [["Tipo", "Riferimento", "Cliente", "Tratta", "Data", "Voto", ...D.aree, "Motivo", "Recuperato", "Preferenza", "Aspettativa non soddisfatta", "Cosa ha detto"],
      ...(ui.scheda ? filtrate(s) : [...s.voli, ...s.prev]).map((x) => { const v = x.tipo === "volo"; return [v ? "Post-volo" : "Preventivo", rif(x), x.cliente, x.tratta, x.data, v ? dec(x.voto) : "", ...D.aree.map((_, i) => (v ? dec(x.aree[i]) : "")), v ? "" : x.motivo, v ? "" : x.recuperato ? "Sì" : "No", x.preferenza, x.gap, x.commento]; })];
    A.esporta("Esporta: " + nome, righe.length === 2 ? "1 riga" : `${righe.length - 1} righe`, file, righe);
  }

  /* ---------- Collegamenti con il Radar ---------- */
  function riepilogo(el) {
    const p = ui.periodo; ui.periodo = "6";
    const s = conti(periodo()); ui.periodo = p;
    const max = Math.max(...s.motivi), k = s.motivi.indexOf(max);
    el.innerHTML = `<div><h2 id="hv">Cosa dicono i clienti</h2><p class="muted">Ultimi 6 mesi</p></div>
      <dl><div><dt>Soddisfazione dopo il volo</dt><dd>${s.voto == null ? "Nessun feedback" : `${dec(s.voto)} su 10`}</dd></div><div><dt>Primo motivo di mancata conferma</dt><dd>${max ? `${esc(D.motivi[k])} (${perc(max, s.prev.length)})` : "Nessun motivo"}</dd></div></dl>
      <a class="btn alt" href="#feedback" style="text-decoration:none">Vedi feedback e motivi</a>`;
  }
  // Nella scheda cliente: cosa ha già detto, da leggere prima di preparare una nuova offerta.
  function detto(c) {
    const r = tutti().filter((x) => pulito(x.cliente) === pulito(c.nome));
    if (!r.length) return "";
    const perso = r.find((x) => x.tipo === "preventivo");
    return `<div class="detto"><h3>Cosa ci ha già detto</h3>
      <ul class="hist">${r.slice(0, 3).map((x) => `<li><b>${x.tipo === "volo" ? `Volo, ${dec(x.voto)} su 10` : `${esc(x.motivo)}${x.recuperato ? ", poi recuperato" : ""}`}</b> <span class="muted">${esc(x.tratta)}, ${data(x.data)}</span>${x.commento ? `<br>${esc(x.commento)}` : ""}${x.preferenza ? `<br><span class="muted">Preferenza:</span> ${esc(x.preferenza)}` : ""}${x.gap ? `<br><span class="muted">Aspettativa non soddisfatta:</span> ${esc(x.gap)}` : ""}</li>`).join("")}</ul>
      ${r.length > 3 ? `<p class="small muted">Altri ${r.length - 3} nella pagina Feedback e motivi.</p>` : ""}
      ${perso ? `<p class="msg">Per la nuova offerta: ${esc(D.consigli[D.motivi.indexOf(perso.motivo)] || "")}</p>` : ""}</div>`;
  }

  return { vista, registra, riepilogo, detto };
};
