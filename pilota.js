/* Versione pilota: parte vuota e usa i contatti inseriti da Cielo.
   I contatti stanno in un database protetto, mai in questi file: il repository è pubblico. */
(function () {
  "use strict";
  if (!new URLSearchParams(location.search).has("pilota")) return; // senza ?pilota nell'indirizzo si apre la demo
  const D = window.CIELO_DATA;
  Object.assign(D, { contatti: [], brokers: [], risposte: [], esempio: {} });

  const LIBERO = "Da assegnare";
  const COLONNE = [
    ["nome", "Cliente", ["cliente", "azienda", "nome", "ragionesociale"]],
    ["tipo", "Tipo", ["tipo", "segmento"]],
    ["email", "Email", ["email", "mail"]],
    ["broker", "Broker", ["broker"]],
    ["consenso", "Consenso", ["consenso", "ricontattoconsentito"]],
    ["ultimoVolo", "Data ultimo volo", ["dataultimovolo", "ultimovolo"]],
    ["ultimaTratta", "Ultima tratta", ["ultimatratta"]],
    ["voliAnno", "Voli in un anno", ["voliinunanno", "voliannui", "voliallanno", "volianno"]],
    ["voli", "Voli totali", ["volitotali", "volifatti", "voli", "numerovoli"]],
    ["codice", "Codice preventivo", ["codicepreventivo", "preventivo", "codice"]],
    ["inviato", "Preventivo inviato il", ["preventivoinviatoil", "datapreventivo", "inviatoil"]],
    ["tratta", "Tratta richiesta", ["trattarichiesta", "tratta"]],
    ["partenza", "Data partenza", ["datapartenza", "partenza"]],
    ["passeggeri", "Passeggeri", ["passeggeri", "pax"]],
    ["importo", "Importo", ["importo", "prezzo"]]
  ];
  const semplice = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const testo = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);

  // Accetta 28/12/2026, 28-12-26 e 2026-12-28. Restituisce null se la data non esiste.
  function leggiData(v) {
    const s = testo(v, 30).replace(/[ T]\d{1,2}[:.]\d{2}.*$/, "");
    if (!s) return "";
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), a, b, c;
    if (m) [, a, b, c] = m;
    else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/))) { [, c, b, a] = m; if (a.length === 2) a = "20" + a; }
    else return null;
    const iso = `${a}-${b.padStart(2, "0")}-${c.padStart(2, "0")}`, d = new Date(iso + "T12:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === iso ? iso : null;
  }
  // Accetta 12500, 12.500, 12.500,50 e € 12500.
  function leggiNumero(v) {
    const s = testo(v, 30).replace(/[€\s]|eur$/gi, "");
    if (!s) return "";
    const n = Number(/,/.test(s) ? s.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  }

  /* Controlla un contatto, da modulo, file o copia di sicurezza. */
  function controlla(x) {
    const errori = [], tipo = semplice(x.tipo || "");
    const preventivo = tipo.startsWith("prev");
    const data = (k, nome) => { const d = leggiData(x[k]); if (d === null) errori.push(`${nome} non valida`); return d || ""; };
    const num = (k, nome) => { const n = leggiNumero(x[k]); if (n === null) errori.push(`${nome} non valido`); return n || ""; };
    const c = {
      nome: testo(x.nome, 120), preventivo, email: testo(x.email, 160), broker: testo(x.broker, 60) || LIBERO,
      contattabile: x.consenso === true || ["si", "s", "yes", "true", "1", "x"].includes(semplice(x.consenso || "")),
      stagionale: x.stagionale === true,
      ultimoVolo: data("ultimoVolo", "Data ultimo volo"), ultimaTratta: testo(x.ultimaTratta, 120), voliAnno: num("voliAnno", "Numero di voli in un anno"), voli: num("voli", "Numero di voli"),
      codice: testo(x.codice, 40), inviato: data("inviato", "Data del preventivo"), tratta: testo(x.tratta, 120),
      partenza: data("partenza", "Data di partenza"), passeggeri: num("passeggeri", "Numero di passeggeri"), importo: num("importo", "Importo")
    };
    if (!c.nome) errori.push("manca il cliente");
    if (!preventivo && !tipo.includes("inattiv")) errori.push('il tipo deve essere "Inattivo" o "Preventivo"');
    else if (preventivo) {
      if (!c.inviato && !errori.length) errori.push("manca la data del preventivo");
      if (!c.tratta) errori.push("manca la tratta richiesta");
    } else if (!c.ultimoVolo && !errori.length) errori.push("manca la data dell'ultimo volo");
    if (c.ultimoVolo > D.oggi || c.inviato > D.oggi) errori.push("una data passata è nel futuro");
    return { c, errori };
  }

  const giorniDa = (iso) => Math.round((Date.parse(D.oggi) - Date.parse(iso)) / 864e5);
  function deriva(c) {
    let mesi = 0;
    if (c.ultimoVolo) {
      const [a, m, g] = D.oggi.split("-").map(Number), [a2, m2, g2] = c.ultimoVolo.split("-").map(Number);
      mesi = Math.max(0, (a - a2) * 12 + m - m2 - (g < g2 ? 1 : 0));
    }
    return { ...c, campione: true, mesi, attesa: c.inviato ? giorniDa(c.inviato) : 0 };
  }
  const chiave = (c) => [c.nome, c.preventivo, c.codice, c.preventivo ? c.tratta : ""].map((x) => semplice(x)).join("|");

  // Legge un CSV (; o ,) oppure righe copiate da Excel (tabulazioni), con campi tra virgolette.
  function righeDi(t) {
    t = t.replace(/^\ufeff/, "");
    const prima = t.split(/\r?\n/, 1)[0], sep = ["\t", ";", ","].sort((a, b) => prima.split(b).length - prima.split(a).length)[0];
    const righe = []; let riga = [], campo = "", dentro = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (dentro) { if (ch !== '"') campo += ch; else if (t[i + 1] === '"') { campo += '"'; i++; } else dentro = false; }
      else if (ch === '"' && !campo) dentro = true;
      else if (ch === sep) { riga.push(campo); campo = ""; }
      else if (ch === "\n") { riga.push(campo); righe.push(riga); riga = []; campo = ""; }
      else if (ch !== "\r") campo += ch;
    }
    riga.push(campo); righe.push(riga);
    return righe;
  }
  function leggiTabella(t, presenti) {
    const righe = righeDi(t), testa = (righe[0] || []).map(semplice);
    const posto = COLONNE.map(([k, , alias]) => [k, testa.findIndex((h) => alias.includes(h))]).filter(([, i]) => i >= 0);
    if (!["nome", "tipo"].every((k) => posto.some(([p]) => p === k))) return { errore: 'Nella prima riga servono i titoli delle colonne, almeno "Cliente" e "Tipo". Scarica il modello per averli già pronti.' };
    const visti = new Set(presenti.map(chiave)), buoni = [], scarti = [];
    let doppi = 0;
    righe.slice(1).forEach((r, i) => {
      if (!r.some((v) => v.trim())) return;
      const { c, errori } = controlla(Object.fromEntries(posto.map(([k, p]) => [k, r[p] || ""])));
      if (errori.length) scarti.push(`Riga ${i + 2}${c.nome ? `, ${c.nome}` : ""}: ${errori.join(", ")}`);
      else if (visti.has(chiave(c))) doppi++;
      else { visti.add(chiave(c)); buoni.push(c); }
    });
    return { buoni, scarti, doppi };
  }

  /* Ciò che arriva dal database passa dagli stessi controlli: si tengono solo i campi conosciuti. */
  const ESITI = ["Preventivo confermato", "Modifica del volo", "Nuova richiesta", "Feedback utile", "Preventivo non confermato", "Non interessato", "Nessuna risposta"];
  const gg = (v) => leggiData(v) || "", uno = (v, voci) => (voci.includes(v) ? v : "");
  const pulisciContatto = (x) => controlla({ ...x, tipo: x.preventivo ? "Preventivo" : "Inattivo", consenso: x.contattabile === true }).c;
  const pulisciScheda = (r, c) => ({
    broker: testo(r.broker, 60) || c.broker, campione: r.campione !== false, contatto: gg(r.contatto), esito: uno(r.esito, ESITI), risposta: gg(r.risposta),
    minuti: String(leggiNumero(r.minuti) || ""), motivo: uno(r.motivo, D.motivi), commento: testo(r.commento, 700), preferenza: testo(r.preferenza, 180), gap: testo(r.gap, 180), recuperato: r.recuperato === true && r.esito === "Preventivo non confermato", note: String(r.note || "").slice(0, 600), oggetto: String(r.oggetto || "").slice(0, 300), testo: String(r.testo || "").slice(0, 6000),
    scartato: r.scartato === true, esempio: false, storia: (Array.isArray(r.storia) ? r.storia : []).slice(0, 100).map((e) => ({ quando: gg(e.quando) || D.oggi, cosa: testo(e.cosa, 200) }))
  });
  function pulisciRegole(r) {
    const ok = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
    return r && r.alta && r.media && r.bassa && ok(r.alta.voli, 365) && ok(r.media.voli, 365) && r.alta.voli > r.media.voli && [r.alta, r.media, r.bassa].every((x) => ok(x.mesi, 60))
      ? { alta: { voli: r.alta.voli, mesi: r.alta.mesi }, media: { voli: r.media.voli, mesi: r.media.mesi }, bassa: { mesi: r.bassa.mesi } } : structuredClone(D.regole);
  }
  const voto = (v) => Math.min(10, Math.max(1, Math.round(+v * 10) / 10 || 1));
  const pulisciFeedback = (f) => {
    const base = { tipo: uno(f.tipo, ["volo", "preventivo", "confronto"]) || "volo", id: testo(f.id, 40), data: gg(f.data) || D.oggi };
    if (base.tipo === "confronto") return { ...base, partecipante: testo(f.partecipante, 40), caso: testo(f.caso, 40), titolo: testo(f.titolo, 300), prima: String(f.prima || "").slice(0, 700), dopo: String(f.dopo || "").slice(0, 700) };
    const c = { ...base, cliente: testo(f.cliente, 120), tratta: testo(f.tratta, 120), commento: testo(f.commento, 700), preferenza: testo(f.preferenza, 180), gap: testo(f.gap, 180) };
    return c.tipo === "volo" ? { ...c, voto: voto(f.voto), aree: D.aree.map((_, i) => voto((f.aree || [])[i])) } : { ...c, motivo: uno(f.motivo, D.motivi) || D.motivi[4], recuperato: f.recuperato === true };
  };
  const pulisciAzione = (a) => ({ chiave: testo(a.chiave, 20), testo: testo(a.testo, 160), team: testo(a.team, 40), stato: uno(a.stato, ["Da valutare", "In lavorazione", "Completata"]) || "Da valutare", data: gg(a.data) || D.oggi });

  /* ---------- Accesso e database ----------
     Indirizzo e chiave pubblica possono stare qui: da soli non danno accesso a niente.
     Le regole del database lasciano leggere e scrivere solo gli utenti autorizzati che hanno fatto l'accesso. */
  const BASE = "https://shoomdpkzjyuhusdnewq.supabase.co", CHIAVE = "sb_publishable_L_4yng5WYXF7ey1pak-wXQ_17AEx3E0", SESSIONE = "cielo-radar-sessione";
  let sessione = null, rinnovo = null;
  try { sessione = JSON.parse(sessionStorage.getItem(SESSIONE)); } catch (e) { /* si rifà l'accesso */ }
  function ricorda(s) {
    sessione = s && { access: s.access_token, refresh: s.refresh_token, scade: Date.now() + (s.expires_in || 3600) * 1000, email: s.user ? s.user.email : "" };
    try { sessione ? sessionStorage.setItem(SESSIONE, JSON.stringify(sessione)) : sessionStorage.removeItem(SESSIONE); } catch (e) { /* resta in memoria */ }
  }
  async function chiama(via, metodo, corpo, extra) {
    const r = await fetch(BASE + via, { method: metodo, headers: { apikey: CHIAVE, "Content-Type": "application/json", ...extra }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const t = await r.text();
    let j = null;
    try { j = t ? JSON.parse(t) : null; } catch (e) { /* risposta non JSON */ }
    if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { stato: r.status, codice: j && (j.error_code || j.code) });
    return j;
  }
  const scaduta = () => Object.assign(new Error("sessione"), { accesso: true });
  function rinnova() {
    if (!sessione) return Promise.reject(scaduta());
    rinnovo = rinnovo || chiama("/auth/v1/token?grant_type=refresh_token", "POST", { refresh_token: sessione.refresh })
      .then(ricorda, (e) => { if (e.stato >= 400 && e.stato < 500 && e.stato !== 429) { ricorda(null); throw scaduta(); } throw e; })
      .finally(() => { rinnovo = null; });
    return rinnovo;
  }
  async function api(via, metodo = "GET", corpo, extra) {
    if (!sessione) throw scaduta();
    if (sessione.scade - Date.now() < 60000) await rinnova();
    const vai = () => chiama(via, metodo, corpo, { Authorization: "Bearer " + sessione.access, ...extra });
    try { return await vai(); } catch (e) { if (e.stato !== 401) throw e; await rinnova(); return vai(); }
  }
  const RITORNA = { Prefer: "return=representation" };
  async function tutte(tabella) {
    const righe = [];
    for (let da = 0; ; da += 500) {
      const p = await api(`/rest/v1/${tabella}?select=*&order=id.asc&limit=500&offset=${da}`);
      righe.push(...p);
      if (p.length < 500) return righe;
    }
  }

  /* ---------- Schermate ---------- */
  window.CIELO_PILOTA = (A) => {
    const { $, esc, mostra, testata, toast, scaricaFile, dlg } = A;
    const campo = (k, nome, val, attr = "") => `<div class="field"><label for="c-${k}">${nome}</label><input id="c-${k}" value="${esc(val == null ? "" : val)}" ${attr || 'type="text" maxlength="120"'}></div>`;

    function allinea() {
      D.contatti = A.stato.contatti.map(deriva);
      D.contatti.forEach((c) => { A.stato.schede[c.id] = Object.assign(A.nuovo(c), A.stato.schede[c.id]); });
      D.brokers = [...new Set([...D.contatti.map((c) => A.stato.schede[c.id].broker), LIBERO])].sort((a, b) => (a === LIBERO) - (b === LIBERO) || a.localeCompare(b, "it"));
    }

    function modulo(id) {
      const c = A.stato.contatti.find((x) => x.id === id) || { preventivo: false }, oggi = `type="date" max="${D.oggi}"`, n = 'type="number" min="0" step="1" inputmode="numeric"';
      const broker = id ? A.stato.schede[id].broker : "";
      mostra(`${testata(id ? "Modifica contatto" : "Nuovo contatto", "Lo vedranno tutti i broker autorizzati")}<div class="work"><form class="stack" id="fc" novalidate>
        <fieldset><legend>Perché ricontattarlo?</legend>${A.scelte("tipo", ["Cliente inattivo", "Preventivo in sospeso"], c.preventivo ? "Preventivo in sospeso" : "Cliente inattivo")}</fieldset>
        <div class="cols due">${campo("nome", "Cliente", c.nome)}${campo("email", "Email (facoltativa)", c.email, 'type="email" maxlength="160"')}</div>
        <div class="field"><label for="c-broker">Broker assegnato</label><input type="text" id="c-broker" list="lbroker" maxlength="60" value="${esc(broker === LIBERO ? "" : broker)}"><datalist id="lbroker">${D.brokers.filter((b) => b !== LIBERO).map((b) => `<option value="${esc(b)}">`).join("")}</datalist></div>
        <div id="gprev" class="stack"><div class="cols">${campo("codice", "Codice preventivo", c.codice, 'type="text" maxlength="40"')}${campo("inviato", "Inviato il", c.inviato, oggi)}${campo("importo", "Importo in euro", c.importo, n)}</div>
          <div class="cols">${campo("tratta", "Tratta richiesta", c.tratta)}${campo("partenza", "Data partenza", c.partenza, 'type="date"')}${campo("passeggeri", "Passeggeri", c.passeggeri, n)}</div></div>
        <div class="cols">${campo("ultimoVolo", "Data ultimo volo", c.ultimoVolo, oggi)}${campo("ultimaTratta", "Ultima tratta", c.ultimaTratta)}${campo("voli", "Voli totali (facoltativo)", c.voli, n)}</div>
        <div class="field" id="gvoli"><label for="c-voliAnno">Voli nei 12 mesi prima dell'ultimo volo, compreso l'ultimo</label><input id="c-voliAnno" value="${esc(c.voliAnno || "")}" ${n} aria-describedby="aiutovoli"><p class="small muted" id="aiutovoli">Serve a calcolare la priorità del cliente e quando parte l'alert.</p></div>
        <label class="check" id="gstag"><input type="checkbox" id="c-stagionale" ${c.stagionale ? "checked" : ""}> Di solito viaggia in questo periodo</label>
        <label class="check"><input type="checkbox" id="c-consenso" ${c.contattabile ? "checked" : ""}> Il cliente ha dato il consenso a essere ricontattato</label>
        <p class="error" role="alert" hidden></p>
        <div class="btns"><button class="btn">${id ? "Salva modifiche" : "Aggiungi contatto"}</button>${id ? `<button type="button" class="btn alt" id="elimina">Elimina contatto</button>` : ""}</div></form></div>`, true);
      const f = $("#fc"), prev = () => $("input[name=tipo]:checked", f).value.startsWith("Prev");
      const mostraCampi = () => { $("#gprev").hidden = !prev(); $("#gstag").hidden = $("#gvoli").hidden = prev(); $(".error", f).hidden = true; };
      mostraCampi(); f.onchange = mostraCampi;
      f.onsubmit = async (e) => {
        e.preventDefault();
        const x = { tipo: prev() ? "Preventivo" : "Inattivo", consenso: $("#c-consenso").checked, stagionale: !prev() && $("#c-stagionale").checked };
        COLONNE.forEach(([k]) => { const el = $("#c-" + k); if (el && el.type !== "checkbox") x[k] = el.value; });
        if (!prev()) ["codice", "inviato", "importo", "tratta", "partenza", "passeggeri"].forEach((k) => { x[k] = ""; });
        const { c: nuovo, errori } = controlla(x);
        const nonLetto = [...f.elements].some((el) => el.validity && el.validity.badInput);
        if (!errori.length && A.stato.contatti.some((y) => y.id !== id && chiave(y) === chiave(nuovo))) errori.push("questo contatto è già in lista");
        if (nonLetto) errori.push("una data o un numero non è completo");
        if (errori.length) { const p = $(".error", f), t = errori.join(", "); p.textContent = t[0].toUpperCase() + t.slice(1) + "."; p.hidden = false; return; }
        if (id) {
          A.stato.contatti = A.stato.contatti.map((y) => (y.id === id ? { ...nuovo, id } : y)); A.stato.schede[id].broker = nuovo.broker;
          salva(); A.rifai(); A.apri(id); toast("Contatto aggiornato"); return;
        }
        const b = $(".btn:not(.light)", f); b.disabled = true;
        try { const [n] = await crea([nuovo]); A.rifai(); A.apri(n); toast("Contatto aggiunto"); }
        catch (x2) { b.disabled = false; guasto(x2, $(".error", f)); }
      };
      if (id) $("#elimina").onclick = async (e) => {
        const b = e.target;
        if (!b.dataset.sicuro) { b.dataset.sicuro = "1"; b.textContent = "Conferma: elimina per tutti contatto, esiti e motivo"; return; }
        b.disabled = true;
        try { await api(`/rest/v1/contatti?id=eq.${id}`, "DELETE"); togli(id); A.rifai(); dlg.close(); toast("Contatto eliminato"); }
        catch (x) { b.disabled = false; guasto(x, $(".error", f)); }
      };
    }

    function importa() {
      mostra(`${testata("Importa contatti", "Da un file CSV o copiando le righe da Excel")}<div class="work"><div class="stack">
        <p>Parti dal modello, compila una riga per cliente e carica il file. Puoi anche copiare le celle da Excel, titoli compresi, e incollarle qui sotto.</p>
        <div class="btns"><button class="btn alt" id="modello">Scarica il modello</button></div>
        <div class="field"><label for="file">File CSV</label><input type="file" id="file" accept=".csv,.txt,text/csv"></div>
        <div class="field"><label for="incolla">Oppure incolla le righe</label><textarea id="incolla"></textarea></div>
        <div id="esitoimp" class="stack" role="status"></div>
        <details><summary>Come compilare le colonne</summary><p>Tipo: "Inattivo" oppure "Preventivo". Per gli inattivi serve la data dell'ultimo volo, per i preventivi servono la data di invio e la tratta richiesta. Le date vanno scritte come 28/12/2026.</p><p>Voli in un anno: i voli fatti nei 12 mesi prima dell'ultimo volo, compreso l'ultimo. Decide la priorità del cliente e quando parte l'alert.</p><p>Consenso: scrivi "Sì" solo se il cliente ha accettato di essere ricontattato. Se manca, il contatto entra in lista ma resta bloccato.</p></details></div></div>`, true);
      $("#modello").onclick = () => scaricaFile("modello-contatti-cielo.csv", "\ufeff" + COLONNE.map((c) => c[1]).join(";") + "\r\n", "text/csv;charset=utf-8");
      const leggi = (t) => {
        const box = $("#esitoimp");
        if (!t.trim()) { box.innerHTML = ""; return; }
        const r = leggiTabella(t, A.stato.contatti);
        if (r.errore) { box.innerHTML = `<p class="error">${esc(r.errore)}</p>`; return; }
        const bloccati = r.buoni.filter((c) => !c.contattabile).length;
        box.innerHTML = `<p class="msg">Pronti da importare: ${r.buoni.length}.${bloccati ? ` Senza consenso, quindi bloccati: ${bloccati}.` : ""}${r.doppi ? ` Già presenti, saltati: ${r.doppi}.` : ""}${r.scarti.length ? ` Da correggere, non importati: ${r.scarti.length}.` : ""}</p>
          ${r.scarti.length ? `<ul class="hist">${r.scarti.slice(0, 20).map((s) => `<li>${esc(s)}</li>`).join("")}${r.scarti.length > 20 ? `<li>e altri ${r.scarti.length - 20}</li>` : ""}</ul>` : ""}
          ${r.buoni.length ? `<div class="btns"><button class="btn" id="conferma">Importa nella lista</button></div>` : ""}`;
        if (r.buoni.length) $("#conferma").onclick = async (e) => {
          e.target.disabled = true;
          try { await crea(r.buoni); A.rifai(); dlg.close(); toast("Contatti importati: " + r.buoni.length); }
          catch (x) { e.target.disabled = false; box.insertAdjacentHTML("beforeend", `<p class="error"></p>`); guasto(x, box.lastElementChild); }
        };
      };
      $("#incolla").oninput = (e) => leggi(e.target.value);
      $("#file").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const b = await f.arrayBuffer();
        let t; // Excel in italiano può salvare i CSV in Windows-1252
        try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch (x) { t = new TextDecoder("windows-1252").decode(b); }
        leggi(t);
      };
    }

    /* ---------- Lista condivisa ---------- */
    // Per ogni contatto si ricorda l'ultima versione vista: se nel frattempo un collega l'ha cambiata, il database rifiuta la modifica.
    const viste = new Map(), inviati = new WeakMap(); // feedback e azioni: riga del database e ultima versione salvata
    const regolazioni = () => JSON.stringify({ finestra: A.stato.finestra, regole: A.stato.regole });
    let regolazioniViste = JSON.stringify({ finestra: D.finestra, regole: D.regole }), timer = 0, invio = null, fallito = false, abilitato = false;
    const foto = (c) => { const { id, ...dati } = c; return JSON.stringify({ dati, scheda: A.stato.schede[id] }); };
    const cambiati = () => A.stato.contatti.filter((c) => viste.has(c.id) && viste.get(c.id).foto !== foto(c));
    const sospesi = () => cambiati().length > 0 || regolazioni() !== regolazioniViste || [...A.stato.feedback, ...A.stato.azioni].some((x) => inviati.get(x)?.foto !== JSON.stringify(x));
    const segnale = (t) => { const s = $("#salvataggio"); s.textContent = t; s.classList.toggle("avviso", t.startsWith("Modifiche")); };
    function togli(id) { A.stato.contatti = A.stato.contatti.filter((c) => c.id !== id); delete A.stato.schede[id]; viste.delete(id); }
    function accogli(riga) {
      const c = { ...pulisciContatto(riga.dati), id: riga.id }, i = A.stato.contatti.findIndex((x) => x.id === c.id);
      if (i < 0) A.stato.contatti.push(c); else A.stato.contatti[i] = c;
      A.stato.schede[c.id] = pulisciScheda(riga.scheda || {}, c);
      viste.set(c.id, { versione: riga.versione, foto: foto(c) });
      return c.id;
    }
    function guasto(e, dove) {
      if (e.accesso) { if (dlg.open) dlg.close(); vistaAccesso("La sessione è scaduta. Accedi di nuovo: le ultime modifiche verranno salvate."); return; }
      const t = e.stato === 403 ? "Il tuo account non è abilitato a modificare la lista." : "Non riesco a collegarmi. Controlla la connessione e riprova.";
      if (dove) { dove.textContent = t; dove.hidden = false; } else toast(t);
    }
    async function crea(nuovi) {
      const righe = await api("/rest/v1/contatti", "POST", nuovi.map((c) => ({ dati: c, scheda: { ...A.nuovo(c), campione: true } })), RITORNA);
      return righe.map(accogli);
    }
    function salva() { if (sospesi()) { segnale("Salvataggio…"); clearTimeout(timer); timer = setTimeout(spingi, 600); } }
    function spingi() {
      clearTimeout(timer);
      invio = invio || (async () => {
        try {
          while (sospesi()) {
            for (const c of cambiati()) {
              const v = viste.get(c.id), f = foto(c);
              const [riga] = await api(`/rest/v1/contatti?id=eq.${c.id}&versione=eq.${v.versione}`, "PATCH", JSON.parse(f), RITORNA);
              if (riga) { viste.set(c.id, { versione: riga.versione, foto: f }); continue; }
              const [altra] = await api(`/rest/v1/contatti?id=eq.${c.id}&select=*`);
              if (altra) accogli(altra); else togli(c.id);
              A.rifai();
              if (dlg.open && dlg.dataset.id === String(c.id)) { if (altra) A.apri(c.id); else dlg.close(); }
              toast(altra ? `Un collega ha appena modificato ${c.nome}. Ora vedi la sua versione: ripeti la tua modifica.` : `Un collega ha eliminato ${c.nome}.`);
            }
            if (regolazioni() !== regolazioniViste) { const n = regolazioni(); await api("/rest/v1/impostazioni?id=eq.1", "PATCH", JSON.parse(n)); regolazioniViste = n; }
            for (const [t, voci] of [["feedback", A.stato.feedback], ["azioni", [...A.stato.azioni].reverse()]])
              for (const x of voci) {
                const f = JSON.stringify(x), v = inviati.get(x);
                if (v?.foto === f) continue;
                const [riga] = v ? await api(`/rest/v1/${t}?id=eq.${v.id}`, "PATCH", { dati: JSON.parse(f) }, RITORNA) : await api("/rest/v1/" + t, "POST", { dati: JSON.parse(f) }, RITORNA);
                if (riga) inviati.set(x, { id: riga.id, foto: f });
                else { A.stato[t] = A.stato[t].filter((y) => y !== x); toast("Un collega l'ha appena eliminato."); A.vai(); } // la riga non c'è più
              }
          }
          fallito = false; segnale("Salvato");
        } catch (e) {
          segnale("Modifiche non salvate");
          if (e.accesso || !fallito) guasto(e);
          fallito = true;
          if (!e.accesso) timer = setTimeout(spingi, 10000);
        } finally { invio = null; }
      })();
      return invio;
    }
    async function leggi() {
      const [imp, contatti, feedback, azioni, avvisi, controlli] = await Promise.all([...["impostazioni", "contatti", "feedback", "azioni", "avvisi"].map(tutte), api("/rest/v1/controlli?select=*&order=id.desc&limit=1")]);
      abilitato = imp.length > 0;
      if (!abilitato || sospesi() || invio) return false; // nel frattempo l'utente ha modificato qualcosa: vince il salvataggio
      const prima = JSON.stringify(A.stato), s = A.vuoto();
      A.sostituisci(s); viste.clear();
      s.finestra = D.finestre.includes(imp[0].finestra) ? imp[0].finestra : D.finestra; s.regole = pulisciRegole(imp[0].regole); regolazioniViste = regolazioni();
      contatti.forEach(accogli);
      const ricorda2 = (pulisci) => (r) => { const x = pulisci(r.dati); inviati.set(x, { id: r.id, foto: JSON.stringify(x) }); return x; };
      s.feedback = feedback.map(ricorda2(pulisciFeedback)); s.azioni = azioni.map(ricorda2(pulisciAzione)).reverse();
      s.avvisi = avvisi.map((a) => ({ id: a.id, contatto: a.contatto_id, motivo: testo(a.motivo, 200), quando: giornoLocale(a.creato_il), letto: !!a.letto_il }));
      s.controllo = controlli[0] ? { quando: controlli[0].eseguito_il, controllati: controlli[0].controllati } : null;
      s.destinatari = imp[0].destinatari || []; s.emailStato = imp[0].email_stato || "";
      allinea();
      return prima !== JSON.stringify(A.stato);
    }
    const regoleInCorso = () => [...document.querySelectorAll("#fr input, #fconf textarea, #faz input")].some((i) => i.value !== i.defaultValue);
    const occupato = () => dlg.open || regoleInCorso() || document.hidden || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    async function aggiorna() {
      if (!sessione || !abilitato || occupato() || sospesi() || invio) return;
      if (D.giorno(0) !== D.oggi) { location.reload(); return; }
      try { if (await leggi() && !occupato()) { const y = scrollY; A.vai(); scrollTo(0, y); } } catch (e) { if (e.accesso) guasto(e); }
    }
    setInterval(aggiorna, 20000);
    document.addEventListener("visibilitychange", aggiorna);
    addEventListener("beforeunload", (e) => { if (sessione && sospesi()) e.preventDefault(); });

    async function entra() {
      A.app.innerHTML = `<div class="wrap"><p class="empty">Carico la lista…</p></div>`;
      try {
        if (sospesi()) await spingi();
        await leggi();
        if (!abilitato) { vistaAccesso("Questo account non è ancora abilitato. Chiedi al Team 3 di autorizzare il tuo indirizzo."); return; }
        document.body.classList.remove("fuori"); if (!sospesi()) segnale("Salvato"); A.vai();
      } catch (e) {
        if (e.accesso) { vistaAccesso(); return; }
        A.app.innerHTML = `<div class="wrap"><div class="empty stack" style="justify-items:center"><p>Non riesco a caricare la lista. Controlla la connessione.</p><button class="btn" id="riprova">Riprova</button></div></div>`;
        $("#riprova").onclick = entra;
      }
    }
    function vistaAccesso(messaggio) {
      document.body.classList.add("fuori"); segnale("Lista condivisa");
      A.app.innerHTML = `<div class="wrap"><form class="panel stack accesso" id="fa" novalidate><h1>Accedi al Radar</h1><p class="muted">Riservato ai broker autorizzati da Cielo Aviation.</p>
        ${messaggio ? `<p class="msg">${esc(messaggio)}</p>` : ""}
        <div class="field"><label for="aemail">Email</label><input type="email" id="aemail" autocomplete="username" required></div>
        <div class="field"><label for="apass">Password</label><input type="password" id="apass" autocomplete="current-password" required></div>
        <p class="error" role="alert" hidden></p><div class="btns"><button class="btn">Accedi</button></div></form></div>`;
      const f = $("#fa"), err = $(".error", f);
      f.onsubmit = async (e) => {
        e.preventDefault();
        const email = $("#aemail").value.trim(), password = $("#apass").value, b = $(".btn", f);
        if (!email || !password) { err.textContent = "Inserisci email e password."; err.hidden = false; return; }
        b.disabled = true;
        try { ricorda(await chiama("/auth/v1/token?grant_type=password", "POST", { email, password })); }
        catch (x) {
          b.disabled = false; err.hidden = false;
          err.textContent = x.stato === 429 ? "Troppi tentativi. Riprova tra qualche minuto." : x.stato >= 400 && x.stato < 500 ? "Email o password non corretti." : "Non riesco a collegarmi. Controlla la connessione e riprova.";
          return;
        }
        entra();
      };
    }

    function vistaInfo(piede) {
      A.app.innerHTML = `<div class="wrap"><div class="plain"><h1>Dati e accesso</h1><p>Chi vede i contatti, dove sono salvati e come gestire il tuo accesso.</p></div>
        <section class="panel stack"><h2>Dove sono i dati</h2>
          <p>La lista è condivisa: tutti i broker autorizzati vedono e aggiornano gli stessi contatti. Le modifiche dei colleghi compaiono entro mezzo minuto.</p>
          <p>I dati sono in un database nell'Unione Europea, a Francoforte. Chi apre questa pagina senza accesso non vede nessun contatto.</p>
          <p>Inserisci solo i dati che servono per il ricontatto. Nelle note evita informazioni delicate, per esempio sulla salute.</p></section>
        <section class="panel stack"><h2>Copia della lista</h2><p>Scarica tutti i contatti in un file che si apre con Excel e si può importare di nuovo. Contiene dati personali: conservalo in una cartella aziendale protetta. Feedback e motivi si esportano dalla loro pagina.</p>
          <div class="btns"><button class="btn alt" id="copialista">Scarica i contatti</button></div></section>
        <section class="panel stack"><h2>Il tuo accesso</h2><p class="muted">Sei collegato come ${esc(sessione ? sessione.email : "")}</p>
          <form class="stack" id="fp" novalidate><div class="field accesso"><label for="npass">Nuova password (almeno 12 caratteri)</label><input type="password" id="npass" autocomplete="new-password" minlength="12"></div>
          <p class="error" role="alert" hidden></p><div class="btns"><button class="btn alt">Cambia password</button><button type="button" class="btn alt" id="esci">Esci</button></div></form></section></div>${piede}`;
      $("#copialista").onclick = () => {
        const righe = [COLONNE.map((c) => c[1]), ...A.stato.contatti.map((c) => COLONNE.map(([k]) => k === "tipo" ? (c.preventivo ? "Preventivo" : "Inattivo") : k === "consenso" ? (c.contattabile ? "Sì" : "No") : k === "broker" ? A.stato.schede[c.id].broker : c[k]))];
        scaricaFile(`cielo-radar-contatti-${D.oggi}.csv`, "\ufeff" + righe.map((r) => r.map(A.cellaCsv).join(";")).join("\r\n"), "text/csv;charset=utf-8");
      };
      $("#fp").onsubmit = async (e) => {
        e.preventDefault();
        const err = $(".error", e.target), p = $("#npass").value;
        err.hidden = true;
        if (p.length < 12) { err.textContent = "Usa almeno 12 caratteri."; err.hidden = false; return; }
        try { await api("/auth/v1/user", "PUT", { password: p }); $("#npass").value = ""; toast("Password cambiata"); }
        catch (x) { if (x.stato === 422) { err.textContent = "Password non accettata: scegline una diversa e più lunga."; err.hidden = false; } else guasto(x, err); }
      };
      $("#esci").onclick = async () => {
        if (sospesi()) await spingi();
        if (sospesi()) return;
        try { await api("/auth/v1/logout?scope=local", "POST"); } catch (x) { /* la sessione locale si chiude comunque */ }
        ricorda(null); abilitato = false; A.sostituisci(A.vuoto()); viste.clear(); regolazioniViste = regolazioni(); vistaAccesso();
      };
    }

    /* ---------- Avvisi e controllo automatico ---------- */
    const giornoLocale = (iso) => new Date(iso).toLocaleDateString("sv-SE");
    async function prova(f) { try { return await f(); } catch (e) { guasto(e); return null; } }
    const segnaLetti = (ids) => prova(async () => {
      await api(`/rest/v1/avvisi?id=in.(${ids.join(",")})`, "PATCH", { letto_il: new Date().toISOString() });
      A.stato.avvisi.forEach((x) => { if (ids.includes(x.id)) x.letto = true; });
      return true;
    });
    const controllaOra = () => prova(async () => {
      if (sospesi()) await spingi(); // il controllo deve vedere anche le ultime modifiche
      const nuovi = await api("/rest/v1/rpc/controlla_ora", "POST", {});
      await leggi();
      return nuovi;
    });
    const salvaDestinatari = (lista) => prova(async () => { await api("/rest/v1/impostazioni?id=eq.1", "PATCH", { destinatari: lista }); A.stato.destinatari = lista; return true; });

    async function elimina(tabella, x) {
      try { if (invio) await invio; if (inviati.has(x)) await api(`/rest/v1/${tabella}?id=eq.${inviati.get(x).id}`, "DELETE"); return true; }
      catch (e) { guasto(e); return false; }
    }

    return { segnaLetti, controllaOra, salvaDestinatari, elimina, allinea, modulo, importa, vistaInfo, salva, dentro: () => !!sessione && abilitato, avvia: () => (sessione ? entra() : vistaAccesso()) };
  };
})();
