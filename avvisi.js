/* Avvisi: chi ha appena superato la soglia dell'alert.
   Nel pilota li crea il database con un controllo ogni mattina (vedi avvisi.sql), nella demo si calcolano qui. */
window.CIELO_AVVISI = (A) => {
  "use strict";
  const { PILOTA, dlg, $, $$, esc, giorni, piu, data, scheda, mostra, testata, toast, soglia, classe, tagClasse, abitudine, mesiTesto, nuovoAlert, urgente } = A;
  const D = window.CIELO_DATA, U = D.urgenza;
  const titolo = (n) => `Cielo Radar: ${n === 1 ? "1 nuovo alert" : `${n} nuovi alert`}`; // stesso testo nell'email: vedi avvisi.ts
  const spostaMesi = (iso, n) => {
    const [a, m, g] = iso.split("-").map(Number), ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
    return new Date(Date.UTC(a, m - 1 + n, Math.min(g, ultimo))).toISOString().slice(0, 10);
  };

  /* ---------- Demo: il giorno in cui ogni cliente ha superato la soglia ---------- */
  function quandoDemo(c) {
    const q = !c.preventivo ? spostaMesi(c.ultimoVolo, soglia(c)) : [piu(c.inviato, U.preventivoGiorni), [c.inviato, piu(c.partenza, -U.partenzaGiorni)].sort()[1]].sort()[0];
    return q > D.oggi ? D.oggi : q;
  }
  const motivoDemo = (c) => c.preventivo ? `Preventivo senza risposta da ${c.attesa} giorni` : `Non vola da ${mesiTesto(c.mesi)}, di solito ${abitudine(c)}`;
  function voci() {
    const v = PILOTA
      ? A.stato.avvisi.map((x) => ({ ...x, c: D.contatti.find((c) => c.id === x.contatto) })).filter((x) => x.c)
      : D.contatti.filter((c) => c.contattabile && (c.preventivo ? urgente(c) : c.mesi >= soglia(c))).map((c) => {
        const quando = quandoDemo(c), chiave = `${c.id} ${c.ultimoVolo}`;
        return { id: chiave, c, quando, motivo: motivoDemo(c), letto: chiave in A.stato.letti || giorni(D.oggi, quando) > 7 };
      });
    return v.sort((a, b) => a.letto - b.letto || b.quando.localeCompare(a.quando));
  }
  const daLeggere = () => voci().filter((v) => !v.letto && nuovoAlert(scheda(v.c)));

  /* ---------- Demo: il prossimo cliente supera la soglia, come se passassero i giorni ---------- */
  const originali = new Map(D.contatti.map((c) => [c.id, { mesi: c.mesi, ultimoVolo: c.ultimoVolo, storico: c.storico }]));
  function applica() {
    if (PILOTA) return;
    D.contatti.forEach((c) => {
      const o = originali.get(c.id), s = A.stato.simulati[c.id];
      Object.assign(c, o);
      if (s) { const g = giorni(o.ultimoVolo, s.ultimoVolo); Object.assign(c, { ...s, storico: o.storico.map((x) => piu(x, -g)) }); }
    });
  }
  function simula() {
    const c = D.contatti.filter((x) => !x.preventivo && x.contattabile && x.mesi < soglia(x)).sort((a, b) => soglia(a) - soglia(b))[0];
    if (!c) { toast("Tutti i clienti hanno già superato la soglia. Per ripartire azzera la demo."); return; }
    A.stato.simulati[c.id] = { ultimoVolo: spostaMesi(D.oggi, -soglia(c)), mesi: soglia(c) };
    applica(); A.salva(); A.ridisegna(); apri();
  }

  /* ---------- Avviso nel sito ---------- */
  let prima = null;
  const titoloPagina = document.title;
  function campana() {
    const n = daLeggere().length, b = $("#avvisi");
    b.innerHTML = `Avvisi${n ? ` <b>${n}</b>` : ""}`; b.setAttribute("aria-label", n ? titolo(n) : "Avvisi, nessuno nuovo");
    document.title = (n ? `(${n}) ` : "") + (PILOTA ? "Customer Reactivation Radar – versione pilota" : titoloPagina);
    if (prima !== null && n > prima) toast(titolo(n - prima));
    prima = n;
  }
  const ora = (iso) => new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const ultimo = () => { const k = A.stato.controllo; return k ? `Ultimo controllo: ${ora(k.quando)}, clienti controllati: ${k.controllati}.` : "Il primo controllo parte domani mattina."; };
  function riga(el) {
    const n = daLeggere().length;
    el.innerHTML = `<div class="msg avviso-nuovo ${n ? "due" : ""}"><p><b>${n ? titolo(n) : "Nessun nuovo alert"}</b><br>${PILOTA ? `Clienti e preventivi vengono ricontrollati ogni mattina. ${ultimo()}` : "Nella pilota clienti e preventivi vengono ricontrollati da soli ogni mattina."}</p><button type="button" class="btn ${n ? "light" : "alt"}" id="vediavvisi">${n ? "Vedi" : "Apri gli avvisi"}</button></div>`;
    $("#vediavvisi").onclick = apri;
  }
  async function segna(v) {
    v = v.filter((x) => !x.letto);
    if (!v.length) return true;
    if (PILOTA) { if (!(await A.pilota().segnaLetti(v.map((x) => x.id)))) return false; }
    else { v.forEach((x) => { A.stato.letti[x.id] = 1; }); A.salva(); }
    A.ridisegna(); return true;
  }

  const EMAIL = { "attiva": "L'invio funziona.", "errore": "L'ultimo invio non è riuscito.", "da attivare": "L'invio delle email non è ancora attivo. Gli avvisi nel sito funzionano già." };
  function apri() {
    const v = voci(), nuovi = daLeggere(), vicini = Math.max(4, v.filter((x) => !x.letto).length);
    const elenco = (da, a) => `<ul class="avvisi">${v.slice(da, a).map((x, i) => `<li class="${x.letto ? "" : "nuovo"}"><div><button class="name" data-avviso="${da + i}">${esc(x.c.nome)}</button>${x.letto ? "" : ` <span class="tag due">Nuovo</span>`}<p>${esc(x.motivo)}</p><p class="small muted">Segnalato il ${data(x.quando)}</p></div>${tagClasse(x.c, "Priorità ")}</li>`).join("")}</ul>`;
    mostra(`${testata("Avvisi", nuovi.length ? titolo(nuovi.length) : "Nessun nuovo alert")}<div class="work"><div class="stack">
        ${v.length ? elenco(0, vicini) : `<p class="muted">Quando un cliente o un preventivo supera la soglia, compare qui.</p>`}
        ${v.length > vicini ? `<details><summary>Avvisi precedenti (${v.length - vicini})</summary>${elenco(vicini, 200)}</details>` : ""}
        ${nuovi.length ? `<div class="btns"><button class="btn alt" id="letti">Segna tutti come letti</button></div>` : ""}</div>
      <div class="stack"><h3>Controllo automatico</h3><p>${PILOTA ? `Ogni mattina il Radar ricontrolla clienti e preventivi e avvisa quando scatta un nuovo alert. ${ultimo()}` : "Nella versione pilota il controllo parte da solo ogni mattina. Qui puoi vedere cosa succede quando un altro cliente supera la soglia."}</p>
        <div class="btns"><button class="btn" id="controlla">${PILOTA ? "Controlla adesso" : "Simula il prossimo controllo"}</button></div></div>
      <div class="stack"><h3>Avviso via email</h3><p>Se ci sono nuovi alert parte una sola email, senza dati dei clienti:</p><p class="msg"><b>${titolo(nuovi.length || 1)}</b><br>Aprilo qui: link al Radar</p>
        ${PILOTA ? `<form class="stack" id="fdest" novalidate><div class="field"><label for="dest">Chi la riceve (fino a 5 indirizzi, separati da una virgola)</label><input type="text" id="dest" inputmode="email" autocomplete="off" maxlength="600" value="${esc(A.stato.destinatari.join(", "))}"></div>
          <p class="small muted">${EMAIL[A.stato.emailStato] || EMAIL["da attivare"]}</p><p class="error" role="alert" hidden></p><div class="btns"><button class="btn alt">Salva</button></div></form>` : `<p class="small muted">La demo non invia email.</p>`}</div></div>`, true);
    dlg.scrollTop = 0;
    $$("[data-avviso]", dlg).forEach((b) => b.onclick = async () => { const x = v[b.dataset.avviso]; await segna([x]); A.apri(x.c.id); });
    if (nuovi.length) $("#letti").onclick = async () => { if (await segna(voci())) { apri(); toast("Avvisi segnati come letti"); } };
    $("#controlla").onclick = async (e) => {
      if (!PILOTA) { simula(); return; }
      e.target.disabled = true;
      const n = await A.pilota().controllaOra();
      if (n === null) { e.target.disabled = false; return; }
      A.ridisegna(); apri(); if (!n) toast("Controllo fatto: nessun nuovo alert. Chi è già stato ricontattato non viene segnalato.");
    };
    if (PILOTA) $("#fdest").onsubmit = async (e) => {
      e.preventDefault();
      const err = $(".error", e.target), lista = [...new Set($("#dest").value.split(/[\s,;]+/).filter(Boolean).map((x) => x.toLowerCase()))];
      err.hidden = true;
      if (lista.length > 5 || lista.some((x) => !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(x))) { err.textContent = lista.length > 5 ? "Puoi inserire al massimo 5 indirizzi." : "Controlla gli indirizzi: uno non è valido."; err.hidden = false; return; }
      if (await A.pilota().salvaDestinatari(lista)) toast(lista.length ? "Destinatari salvati" : "Nessuno riceverà l'email");
    };
  }
  $("#avvisi").onclick = apri;
  applica();
  return { apri, campana, riga, applica };
};
