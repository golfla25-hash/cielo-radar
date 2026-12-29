(function () {
  "use strict";
  const D = window.CIELO_DATA;
  const KEY = "cielo-radar-v4";
  const PILOTA = !!window.CIELO_PILOTA; // la versione pilota aggiunge accesso e lista condivisa
  const app = document.getElementById("app"), dlg = document.getElementById("dlg");
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Stato: nella demo resta nel browser, nel pilota sta nel database ---------- */
  const nuovo = (c) => ({ broker: c.broker, contatto: "", esito: "", risposta: "", minuti: "", motivo: "", commento: "", preferenza: "", gap: "", recuperato: false, note: "", oggetto: "", testo: "", scartato: false, esempio: false, storia: [] });
  const vuoto = () => ({ finestra: D.finestra, regole: structuredClone(D.regole), schede: {}, feedback: [], azioni: [], recuperi: {}, ...(PILOTA ? { contatti: [], avvisi: [], controllo: null, destinatari: [], emailStato: "" } : { letti: {}, simulati: {} }) });
  let stato = vuoto(), salvabile = true;
  if (!PILOTA) try { stato = Object.assign(vuoto(), JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* si parte da zero */ }
  D.contatti.forEach((c) => { stato.schede[c.id] = Object.assign(nuovo(c), stato.schede[c.id]); });
  const salva = () => { if (PILOTA) { PIL.salva(); return; } try { localStorage.setItem(KEY, JSON.stringify(stato)); } catch (e) { salvabile = false; } };
  const PRIMI = 10; // righe mostrate prima di "Mostra tutti"
  const ui = { tutte: false, filtro: "Tutti", broker: "", classe: "", cerca: "" };

  /* ---------- Utilità ---------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ms = (iso) => Date.parse(iso + "T12:00:00Z");
  const giorni = (a, b) => Math.round((ms(a) - ms(b)) / 864e5);
  const piu = (iso, n) => new Date(ms(iso) + n * 864e5).toISOString().slice(0, 10);
  const fmt = (iso, o) => new Date(ms(iso)).toLocaleDateString("it-IT", { timeZone: "UTC", ...o });
  const data = (iso) => fmt(iso, { day: "numeric", month: "short", year: "numeric" });
  const breve = (iso) => fmt(iso, { day: "numeric", month: "long" });
  const mese = (m) => fmt(m + "-01", { month: "short" });
  const euro = (n) => n.toLocaleString("it-IT", { useGrouping: "always" }) + " €";
  const dec = (n) => n.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const perc = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  const scheda = (c) => stato.schede[c.id];
  const scelte = (nome, voci, val) => `<div class="choices">${voci.map((v) => `<label><input type="radio" name="${nome}" value="${esc(v)}" ${v === val ? "checked" : ""}><span>${esc(v)}</span></label>`).join("")}</div>`;
  const scelto = (n, r) => { const i = $(`input[name=${n}]:checked`, r); return i ? i.value : ""; };
  // Le celle che iniziano con = + - @ potrebbero diventare formule in Excel: si neutralizzano.
  const cellaCsv = (v) => { const s = String(v); return '"' + (/^\s*[=+\-@]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"'; };
  function scaricaFile(nome, contenuto, tipo) {
    const url = URL.createObjectURL(new Blob([contenuto], { type: tipo }));
    const a = document.createElement("a"); a.href = url; a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const opzioni = (voci, val) => voci.map((v) => `<option ${v === val ? "selected" : ""}>${esc(v)}</option>`).join("");
  const toastEl = document.getElementById("toast");
  let timer;
  function toast(t) {
    toastEl.textContent = t;
    // Il popover resta visibile anche sopra la scheda aperta.
    try { toastEl.hidePopover(); toastEl.showPopover(); } catch (e) { /* browser senza popover */ }
    clearTimeout(timer); timer = setTimeout(() => { try { toastEl.hidePopover(); } catch (e) { /* idem */ } }, 3000);
  }
  async function copia(campo, ok) {
    try { await navigator.clipboard.writeText(campo.value); toast(ok); }
    catch (e) { campo.focus(); campo.select(); toast("Testo selezionato: premi Ctrl+C o ⌘C"); }
  }

  /* ---------- Regole del Radar ---------- */
  const UTILI = ["Preventivo confermato", "Feedback utile", "Nuova richiesta", "Modifica del volo"];
  const esiti = (c) => c.preventivo
    ? ["Preventivo confermato", "Modifica del volo", "Nuova richiesta", "Feedback utile", "Preventivo non confermato", "Nessuna risposta"]
    : ["Nuova richiesta", "Feedback utile", "Non interessato", "Nessuna risposta"];
  const U = D.urgenza;
  const mesiTesto = (n) => `${n} ${n === 1 ? "mese" : "mesi"}`;
  /* Clienti silenti: la priorità dipende da quanti voli hanno fatto nei 12 mesi PRIMA dell'ultimo volo.
     Contando i 12 mesi da oggi, chi è fermo da un anno risulterebbe sempre a zero.
     Con lo storico (c.storico, le date dei voli) il conto è automatico; altrimenti vale il numero inserito.
     Un collegamento al CRM dovrà solo riempire c.storico. Preventivi: priorità alta o media, con le loro regole. */
  const voliAnno = (c) => c.storico ? c.storico.filter((g) => giorni(c.ultimoVolo, g) < 365).length : c.voliAnno;
  const CLASSI = ["Alta", "Media", "Bassa"];
  const classe = (c) => { const n = voliAnno(c), R = stato.regole; return c.preventivo ? (urgente(c) ? "Alta" : "Media") : !n ? "Da definire" : n >= R.alta.voli ? "Alta" : n >= R.media.voli ? "Media" : "Bassa"; };
  // Senza il numero di voli vale la soglia più breve, così il cliente non viene dimenticato.
  const soglia = (c) => { const r = stato.regole, k = classe(c).toLowerCase(); return r[k] ? r[k].mesi : Math.min(r.alta.mesi, r.media.mesi, r.bassa.mesi); };
  const tagClasse = (c, prima = "") => { const k = classe(c); return `<span class="tag ${k === "Alta" ? "alta" : k === "Media" ? "blu" : ""}">${prima}${prima ? k.toLowerCase() : k}</span>`; };
  const traGiorni = (c) => { const g = c.partenza ? giorni(c.partenza, D.oggi) : -1; return g < 0 ? Infinity : g; }; // partenza assente o passata: non è urgente
  const urgente = (c) => c.preventivo && c.contattabile && (c.attesa >= U.preventivoGiorni || traGiorni(c) <= U.partenzaGiorni);
  // Entra in lista chi ha un preventivo in sospeso, chi ha superato la soglia dell'alert e chi è già stato gestito.
  const inLista = (c) => { const r = scheda(c); return c.preventivo || c.mesi >= soglia(c) || !!r.contatto || r.scartato; };
  const peso = (c) => ({ Alta: 0, Media: 1 }[classe(c)] ?? 2);
  const ritardo = (c) => c.preventivo ? c.attesa / U.preventivoGiorni : c.mesi / soglia(c);
  const perche = (c) => c.preventivo ? `Preventivo senza risposta da ${c.attesa} giorni` : (c.mesi ? `Non vola da ${mesiTesto(c.mesi)}` : "Ha volato nell'ultimo mese");
  const abitudine = (c) => { const n = voliAnno(c); return n ? `${n} ${n === 1 ? "volo" : "voli"} in un anno` : ""; };
  const dettaglioPerche = (c) => c.preventivo
    ? (traGiorni(c) <= U.partenzaGiorni ? `Parte tra ${traGiorni(c)} giorni, ${c.tratta}` : c.tratta)
    : [abitudine(c), c.stagionale ? "di solito viaggia in questo periodo" : c.ultimaTratta ? `ultima tratta ${c.ultimaTratta}` : ""].filter(Boolean).join(", ").replace(/^./, (x) => x.toUpperCase());
  const verifica = (r) => piu(r.contatto, stato.finestra);
  const daSeguire = (r) => !!r.contatto && !r.esito && !r.scartato && giorni(D.oggi, r.contatto) >= stato.finestra;
  const nuovoAlert = (r) => !r.contatto && !r.scartato;
  const nomeStato = (r) => r.scartato ? "Non ricontattato" : r.recuperato ? "Recuperato" : r.esito || (daSeguire(r) ? "Follow-up da fare" : r.contatto ? "In attesa di risposta" : "Da ricontattare");
  const tagStato = (r) => `<span class="tag ${r.scartato ? "" : UTILI.includes(r.esito) || r.recuperato ? "ok" : daSeguire(r) ? "due" : r.contatto && !r.esito ? "blu" : ""}">${esc(nomeStato(r))}</span>`;
  const ordine = (c) => { const r = scheda(c); return daSeguire(r) ? 0 : nuovoAlert(r) ? 1 : r.esito || r.scartato ? 3 : 2; };

  const FILTRI = {
    "Tutti": inLista,
    "Alert clienti silenti": (c) => !c.preventivo && c.contattabile && inLista(c) && nuovoAlert(scheda(c)),
    "Alert preventivi": (c) => urgente(c) && nuovoAlert(scheda(c)),
    "Clienti silenti": (c) => !c.preventivo && inLista(c),
    "Preventivi in sospeso": (c) => c.preventivo,
    "Follow-up da fare": (c) => daSeguire(scheda(c)),
    "In osservazione": (c) => !inLista(c)
  };
  // Si aprono dalle caselle del riquadro degli alert: non hanno un pulsante tra i filtri.
  const DAGLI_ALERT = { "Alert clienti silenti": "clienti silenti con alert attivo", "Alert preventivi": "preventivi con alert attivo" };

  const firma = (c) => scheda(c).broker === "Da assegnare" ? "[il tuo nome]" : scheda(c).broker;
  function bozza(c) {
    return c.preventivo ? {
      oggetto: `Il vostro volo ${c.tratta}`,
      testo: `Buongiorno,\n\nvi scrivo per il preventivo${c.codice ? ` ${c.codice},` : " del"} volo ${c.tratta}${c.partenza ? ` del ${breve(c.partenza)}` : ""}${c.passeggeri ? ` per ${c.passeggeri} passeggeri` : ""}.\n\nLa proposta va ancora bene? Se orario, aereo o importo non sono quelli giusti, ditemi cosa preferite e preparo un'alternativa.\n\nUn cordiale saluto,\n${firma(c)}\nCielo Aviation`
    } : {
      oggetto: "I vostri prossimi voli",
      testo: `Buongiorno,\n\nl'ultima volta abbiamo volato insieme ${c.ultimaTratta ? `sulla tratta ${c.ultimaTratta}, ` : ""}il ${data(c.ultimoVolo)}.\n\n${c.stagionale ? "So che di solito viaggiate in questo periodo. " : ""}Avete già in mente qualche spostamento per i prossimi mesi? Con date e destinazione vi preparo una proposta partendo da come avete volato finora.\n\nUn cordiale saluto,\n${firma(c)}\nCielo Aviation`
    };
  }

  /* ---------- Numeri ---------- */
  function numeri() {
    const lista = D.contatti.filter(inLista);
    const pilota = lista.map(scheda).filter((r) => !r.scartato);
    const avviati = pilota.filter((r) => r.contatto);
    const inFinestra = (r) => r.risposta && giorni(r.risposta, r.contatto) <= stato.finestra;
    const utili = avviati.filter((r) => UTILI.includes(r.esito) && inFinestra(r));
    const tempi = avviati.filter((r) => r.minuti).map((r) => +r.minuti);
    const prev = lista.filter((c) => c.preventivo).map(scheda), inatt = lista.filter((c) => !c.preventivo).map(scheda);
    return {
      pilota, avviati, utili, inFinestra,
      aperti: avviati.filter((r) => !r.esito && !daSeguire(r)).length,
      minuti: tempi.length ? tempi.reduce((a, b) => a + b, 0) / tempi.length : 0,
      prevContattati: prev.filter((r) => r.contatto).length,
      prevConfermati: prev.filter((r) => r.esito === "Preventivo confermato" || r.recuperato).length,
      riattivati: inatt.filter((r) => r.esito === "Nuova richiesta").length,
      inattContattati: inatt.filter((r) => r.contatto).length,
      segnalati: lista.length,
      gestiti: [...prev, ...inatt].filter((r) => !nuovoAlert(r)).length
    };
  }

  /* ---------- Pagina Radar ---------- */
  const PIEDE = `<footer class="wrap">${PILOTA ? "Progetto universitario del Team 3 con Cielo Aviation. Versione pilota." : "Progetto universitario del Team 3. Clienti e numeri sono inventati."}</footer>`;

  function vistaRadar() {
    app.innerHTML = `
      <section class="hero"><div class="wrap"><div><h1 id="titolo"></h1><p>Il Radar segnala chi non vola da troppo tempo e i preventivi rimasti senza risposta.</p></div>
        ${PILOTA ? `<div class="btns"><button class="btn light" id="aggiungi">Aggiungi contatto</button><button class="btn scuro" id="importa">Importa contatti</button></div>` : `<ol class="passi"><li>Scegli un cliente dalla lista</li><li>Copia l'email già pronta e inviala</li><li>Registra come ha risposto</li></ol>`}</div></section>
      <div class="wrap">
        <section class="panel stack up" id="alert" aria-labelledby="ha"></section>
        <section class="panel" aria-labelledby="hl">
          <div class="phead"><div><h2 id="hl">Contatti prioritari</h2><p class="muted" id="quanti"></p></div>
            <div class="tools"><input type="search" id="cerca" placeholder="Cerca cliente o tratta" aria-label="Cerca cliente o tratta" value="${esc(ui.cerca)}">
            <select id="fclasse" aria-label="Filtra per priorità"><option value="">Tutte le priorità</option>${[...CLASSI, "Da definire"].map((k) => `<option ${k === ui.classe ? "selected" : ""}>${k}</option>`).join("")}</select>
            <select id="fbroker" aria-label="Filtra per broker"><option value="">Tutti i broker</option>${opzioni(D.brokers, ui.broker)}</select></div></div>
          <div class="chips" role="group" aria-label="Filtri" id="filtri"></div>
          <table class="list"><thead><tr><th scope="col">Cliente</th><th scope="col">Perché è in lista</th><th scope="col">Priorità</th><th scope="col">Stato</th><th scope="col">Broker</th><th scope="col"><span hidden>Apri</span></th></tr></thead><tbody id="righe"></tbody></table>
          <p class="empty" id="vuoto" hidden>Nessun contatto corrisponde ai filtri.</p>
          <div class="btns altri"><button class="btn alt" id="altri" hidden></button></div>
        </section>
        <section class="panel stack" id="test" aria-labelledby="ht"></section>
      </div>${PIEDE}`;
    if (PILOTA) { $("#aggiungi").onclick = () => PIL.modulo(); $("#importa").onclick = PIL.importa; }
    $("#cerca").oninput = (e) => { ui.cerca = e.target.value; lista(); };
    $("#fclasse").onchange = (e) => { ui.classe = e.target.value; lista(); };
    $("#fbroker").onchange = (e) => { ui.broker = e.target.value; lista(); };
    aggiorna();
  }

  function aggiorna() {
    if (!$("#righe")) return;
    const quanti = (f, uno, piu) => { const n = D.contatti.filter(FILTRI[f]).length; return n ? `${n} ${n === 1 ? uno : piu}` : ""; };
    const chi = [quanti("Alert clienti silenti", "cliente", "clienti"), quanti("Alert preventivi", "preventivo", "preventivi")].filter(Boolean);
    $("#titolo").textContent = chi.length ? `${chi.join(" e ")} da ricontattare` : D.contatti.length ? "Nessuno da ricontattare, per ora" : "Aggiungi i primi contatti";
    pannelloAlert(); AV.riga($("#novita"), $("#ultimo")); AV.campana(); lista(); test();
  }

  /* ---------- Alert in base alla priorità del cliente ---------- */
  function pannelloAlert() {
    const R = stato.regole, aperto = !!$("#alert details[open]");
    const nuovi = D.contatti.filter(FILTRI["Alert clienti silenti"]), fermi = D.contatti.filter(FILTRI["Alert preventivi"]).length;
    const voli = { Alta: `almeno ${R.alta.voli} voli in un anno`, Media: R.alta.voli - 1 > R.media.voli ? `da ${R.media.voli} a ${R.alta.voli - 1} voli in un anno` : `${R.media.voli} voli in un anno`, Bassa: `meno di ${R.media.voli} voli in un anno` };
    const senza = nuovi.filter((c) => classe(c) === "Da definire").length;
    // Solo demo: due clienti a confronto, per mostrare che conta l'abitudine e non solo il tempo passato.
    const frequente = PILOTA ? null : [...nuovi].sort((a, b) => a.mesi - b.mesi)[0];
    const raro = frequente && D.contatti.filter(FILTRI["In osservazione"]).sort((a, b) => b.mesi - a.mesi)[0];
    const confronto = raro && raro.mesi > frequente.mesi ? `<p class="msg">Esempio: ${esc(frequente.nome)} fa ${abitudine(frequente)} e viene segnalato già dopo ${mesiTesto(frequente.mesi)}. ${esc(raro.nome)} ne fa ${voliAnno(raro)}: è fermo da ${mesiTesto(raro.mesi)}, ma per le sue abitudini è ancora presto.</p>` : "";
    const campo = (id, nome, val, max) => `<div class="field"><label for="${id}">${nome}</label><input type="number" id="${id}" min="1" max="${max}" step="1" inputmode="numeric" value="${val}"></div>`;
    $("#alert").innerHTML = `<div class="phead"><div><h2 id="ha">Alert per il Marketing</h2><p class="muted">Clienti silenti che non volano da troppo tempo rispetto alle loro abitudini e preventivi in sospeso senza risposta</p></div><div id="novita"></div></div>
      <div class="gruppi"><div><h3>Clienti silenti</h3><div class="caselle">${CLASSI.map((k) => `<button class="cell ${k.toLowerCase()}" data-classe="${k}"><span>Priorità ${k.toLowerCase()}</span><b>${nuovi.filter((c) => classe(c) === k).length}</b><small>${voli[k]}</small><small>fermi da almeno ${mesiTesto(R[k.toLowerCase()].mesi)}</small></button>`).join("")}</div></div>
      <div><h3>Preventivi in sospeso</h3><div class="caselle"><button class="cell alta" id="fermi"><span>Priorità alta</span><b>${fermi}</b><small>fermi da almeno ${U.preventivoGiorni} giorni</small><small>o partenza entro ${U.partenzaGiorni} giorni</small></button></div></div></div>
      <p class="small muted" id="ultimo"></p>
      ${senza ? `<p class="msg">Clienti senza numero di voli: ${senza}. Aggiungilo dalla loro scheda per calcolare la priorità.</p>` : ""}
      <details ${aperto ? "open" : ""}><summary>Come nasce un alert e come cambiare le regole</summary>${confronto}<form class="stack regole" id="fr" novalidate>
        <p class="muted">Valori provvisori, da confermare con Cielo. Si contano i voli nei 12 mesi prima dell'ultimo volo: così anche chi è fermo da un anno mantiene la sua priorità. Queste regole valgono per i clienti silenti: per i preventivi i giorni sono fissi.</p>
        <div class="cols"><fieldset class="stack"><legend>Priorità alta</legend>${campo("r-av", "Voli in un anno, almeno", R.alta.voli, 365)}${campo("r-am", "Alert dopo quanti mesi", R.alta.mesi, 60)}</fieldset>
          <fieldset class="stack"><legend>Priorità media</legend>${campo("r-mv", "Voli in un anno, almeno", R.media.voli, 365)}${campo("r-mm", "Alert dopo quanti mesi", R.media.mesi, 60)}</fieldset>
          <fieldset class="stack"><legend>Priorità bassa</legend><div class="field"><span class="etichetta">Voli in un anno</span><p class="fisso">Tutti gli altri clienti</p></div>${campo("r-bm", "Alert dopo quanti mesi", R.bassa.mesi, 60)}</fieldset></div>
        <p class="error" role="alert" hidden></p><div class="btns"><button class="btn">Salva regole</button><button type="button" class="btn alt" id="r-base">Torna ai valori iniziali</button></div></form></details>`;
    const vedi = (filtro, k) => { ui.filtro = filtro; ui.classe = $("#fclasse").value = k; lista(); $("#hl").scrollIntoView({ block: "start" }); };
    $$("[data-classe]").forEach((b) => b.onclick = () => vedi("Alert clienti silenti", b.dataset.classe));
    $("#fermi").onclick = () => vedi("Alert preventivi", "");
    const cambia = (r, msg) => { stato.regole = r; salva(); aggiorna(); toast(msg); };
    $("#r-base").onclick = () => cambia(structuredClone(D.regole), "Valori iniziali ripristinati");
    $("#fr").onsubmit = (e) => {
      e.preventDefault();
      const [av, am, mv, mm, bm] = ["av", "am", "mv", "mm", "bm"].map((k) => +$("#r-" + k).value);
      const err = $(".error", e.target), no = (t) => { err.textContent = t; err.hidden = false; };
      if ([av, am, mv, mm, bm].some((x) => !Number.isInteger(x) || x < 1) || Math.max(av, mv) > 365 || Math.max(am, mm, bm) > 60) return no("Usa numeri interi: voli da 1 a 365, mesi da 1 a 60.");
      if (av <= mv) return no("Per la priorità alta servono più voli che per la media.");
      cambia({ alta: { voli: av, mesi: am }, media: { voli: mv, mesi: mm }, bassa: { mesi: bm } }, "Regole salvate");
    };
  }

  function lista() {
    const q = ui.cerca.trim().toLowerCase();
    const base = D.contatti.filter((c) => (!ui.broker || scheda(c).broker === ui.broker) && (!ui.classe || classe(c) === ui.classe) && [c.nome, c.preventivo ? c.codice + " " + c.tratta : c.ultimaTratta].join(" ").toLowerCase().includes(q));
    const righe = base.filter(FILTRI[ui.filtro]).sort((a, b) => ordine(a) - ordine(b) || peso(a) - peso(b) || ritardo(b) - ritardo(a) || a.id - b.id);
    $("#filtri").innerHTML = Object.keys(FILTRI).filter((f) => !DAGLI_ALERT[f]).map((f) => `<button data-filtro="${f}" aria-pressed="${f === ui.filtro}">${f} (${base.filter(FILTRI[f]).length})</button>`).join("");
    $$("[data-filtro]").forEach((b) => b.onclick = () => { if (DAGLI_ALERT[ui.filtro]) ui.classe = $("#fclasse").value = ""; ui.filtro = b.dataset.filtro; lista(); $(`[data-filtro="${ui.filtro}"]`).focus(); });
    $("#quanti").textContent = DAGLI_ALERT[ui.filtro] ? `${righe.length} ${DAGLI_ALERT[ui.filtro]}. Premi "Tutti" per rivedere la lista intera` : ui.filtro === "In osservazione" ? `${righe.length} clienti che non hanno ancora superato la soglia dell'alert` : `${righe.length} di ${D.contatti.filter(inLista).length} contatti, i più urgenti in alto`;
    const corta = !ui.tutte && righe.length > PRIMI + 2;
    $("#altri").hidden = !corta; $("#altri").textContent = `Mostra tutti i ${righe.length} contatti`;
    $("#altri").onclick = () => { ui.tutte = true; lista(); $$("#righe .name")[PRIMI].focus(); };
    $("#righe").innerHTML = (corta ? righe.slice(0, PRIMI) : righe).map((c) => { const r = scheda(c); return `<tr>
      <td><button class="name" data-id="${c.id}">${esc(c.nome)}</button><small>${c.preventivo ? `Preventivo ${esc(c.codice)}` : inLista(c) ? "Cliente silente" : "Cliente attivo"}</small></td>
      <td>${perche(c)}<small>${esc(dettaglioPerche(c))}</small></td>
      <td>${tagClasse(c)}</td>
      <td>${c.contattabile || r.scartato ? inLista(c) ? tagStato(r) : `<span class="tag">Nessun alert</span><small>Parte dopo ${mesiTesto(soglia(c))}</small>` : `<span class="tag">Bloccato</span>`}${r.contatto && !r.esito && !daSeguire(r) ? `<small>Verifica dal ${breve(verifica(r))}</small>` : ""}</td>
      <td>${esc(r.broker)}</td><td><button class="open" data-id="${c.id}" aria-label="Apri scheda ${esc(c.nome)}">Apri scheda</button></td></tr>`; }).join("");
    $("#vuoto").hidden = !!righe.length;
    $("#vuoto").textContent = D.contatti.length ? "Nessun contatto corrisponde ai filtri." : "La lista è vuota. Aggiungi un contatto o importa un file per cominciare.";
    $$("#righe tr").forEach((r) => r.onclick = () => { if (!String(getSelection())) apri(+$(".name", r).dataset.id); });
  }

  function test() {
    const n = numeri(), tot = n.pilota.length;
    const cella = (t, v, s) => `<div><span>${t}</span><b>${v}</b><small>${s}</small></div>`;
    const meta = (v, m) => `</small><i class="meta"><i style="width:${Math.min(100, 100 * (v || 0))}%"></i><i style="left:${100 * m}%"></i></i><small>Obiettivo ${100 * m}%`; // la tacca segna l'obiettivo
    const esempio = Object.values(stato.schede).some((r) => r.esempio);
    $("#test").innerHTML = `<div class="phead" style="margin:0"><div><h2 id="ht">Andamento dei ricontatti</h2><p class="muted">Calcolato su tutti i contatti in lista</p></div>
        <label class="inline">Finestra di osservazione <select id="finestra">${D.finestre.map((g) => `<option value="${g}" ${g === stato.finestra ? "selected" : ""}>${g} giorni</option>`).join("")}</select></label></div>
      ${n.avviati.length ? "" : `<p class="msg">I numeri compaiono qui appena registri il primo ricontatto.${PILOTA ? "" : " Per vedere come diventa, carica un esempio."}</p>`}
      <div class="stack" ${n.avviati.length ? "" : "hidden"}><div class="strip">${cella("Ricontatti avviati", `${n.avviati.length} / ${tot}`, n.aperti ? `${n.aperti} ancora in attesa` : "contatti in lista")}
        ${cella("Risposte nella finestra", n.avviati.filter(n.inFinestra).length, `entro ${stato.finestra} giorni`)}
        ${cella("Nuove richieste o modifiche", n.utili.filter((r) => r.esito !== "Feedback utile" && r.esito !== "Preventivo confermato").length, "nella finestra")}
        ${cella("Risposte utili", perc(n.utili.length, n.avviati.length), `${n.utili.length} su ${n.avviati.length} ricontatti` + meta(n.utili.length / n.avviati.length, .15))}
        ${cella("Tempo per contatto", n.minuti ? `${Math.round(n.minuti)} min` : "–", "obiettivo: meno di 10 minuti")}</div>
      <div class="strip">${cella("Preventivi recuperati", perc(n.prevConfermati, n.prevContattati), `${n.prevConfermati} su ${n.prevContattati} ricontattati`)}
        ${cella("Clienti riattivati", n.riattivati, `su ${n.inattContattati} ricontattati. Ipotesi: almeno 2`)}
        ${cella("Adozione dei broker", perc(n.gestiti, n.segnalati), `${n.gestiti} segnalazioni gestite su ${n.segnalati}` + meta(n.gestiti / n.segnalati, .7))}</div></div>
      ${esempio ? `<p class="msg">Stai vedendo un esempio con esiti inventati, non risultati veri.</p>` : ""}
      <div class="btns">${PILOTA ? "" : `<button class="btn alt" id="esempio">${esempio ? "Togli l'esempio" : "Carica un esempio"}</button>`}<button class="btn alt" id="csv2">Esporta CSV</button></div>
      <details><summary>Come si calcolano priorità e KPI</summary>
        <p>Clienti silenti: la priorità dipende dai voli fatti nei 12 mesi prima dell'ultimo volo e decide dopo quanti mesi senza volare parte l'alert. Le regole si modificano nel riquadro degli alert.</p>
        <p>Preventivi in sospeso: priorità alta se sono senza risposta da almeno ${U.preventivoGiorni} giorni o se la partenza è entro ${U.partenzaGiorni}, altrimenti media.</p>
        <p>In lista vengono prima i follow-up scaduti, poi i contatti da ricontattare. A parità di priorità è più in alto chi ha superato di più la propria soglia.</p>
        <p>Risposte utili: preventivi confermati, nuove richieste, modifiche al volo e feedback utili arrivati nella finestra, divisi per i ricontatti avviati. Il valore è provvisorio finché ci sono contatti in attesa.</p></details>`;
    $("#finestra").onchange = (e) => { stato.finestra = +e.target.value; salva(); aggiorna(); $("#finestra").focus(); };
    $("#csv2").onclick = apriCsv;
    if (!PILOTA) $("#esempio").onclick = () => {
      if (esempio) D.contatti.forEach((c) => { if (scheda(c).esempio) stato.schede[c.id] = nuovo(c); });
      else Object.entries(D.esempio).forEach(([id, e]) => {
        const r = stato.schede[id];
        if (!nuovoAlert(r)) return; // non sovrascrive ciò che è già stato registrato
        const contatto = D.giorno(e.contatto), risposta = e.risposta ? D.giorno(e.risposta) : "";
        Object.assign(r, { contatto, esito: e.esito || "", risposta, minuti: e.minuti, motivo: e.motivo || "", esempio: true });
        r.storia.unshift({ quando: contatto, cosa: "Ricontattato via email (esempio)" });
        if (e.esito) r.storia.unshift({ quando: risposta || D.oggi, cosa: e.esito + " (esempio)" });
      });
      salva(); aggiorna(); $("#esempio").focus({ preventScroll: true }); toast(esempio ? "Esempio tolto" : "Esempio caricato");
    };
  }

  /* ---------- Scheda cliente ---------- */
  const testata = (titolo, sotto) => `<div class="dhead"><div><h2 id="dtitle" tabindex="-1">${esc(titolo)}</h2><p>${esc(sotto)}</p></div><button class="btn light" id="chiudi">Chiudi</button></div>`;
  function mostra(html, piccolo) {
    dlg.className = piccolo ? "piccolo" : "";
    dlg.innerHTML = html; delete dlg.dataset.id;
    $("#chiudi").onclick = () => dlg.close();
    if (!dlg.open) dlg.showModal();
    $("#dtitle").focus({ preventScroll: true });
  }
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  function apri(id) {
    const c = D.contatti.find((x) => x.id === id), r = scheda(c), b = bozza(c);
    const voce = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
    const chiuso = r.esito || r.scartato;
    const email = `<div class="field"><label for="oggetto">Oggetto</label><input type="text" id="oggetto" value="${esc(r.oggetto || b.oggetto)}"></div>
      <div class="field"><label for="testo">Testo</label><textarea id="testo">${esc(r.testo || b.testo)}</textarea></div>`;
    const motivo = (titolo) => `<fieldset><legend>${titolo}</legend>${scelte("motivo", D.motivi, r.motivo)}</fieldset>`;
    let lavoro;
    const fase = !r.contatto ? 0 : !r.esito ? 1 : 2;
    const passi = r.scartato || !c.contattabile ? "" : `<ol class="tappe">${["Scrivi al cliente", "Registra la risposta", "Concluso"].map((t, i) => `<li class="${i < fase ? "fatta" : ""}" ${i === fase ? `aria-current="step"` : ""}>${t}</li>`).join("")}</ol>`;
    if (r.scartato) {
      lavoro = `<div class="stack"><h3>Non ricontattato</h3><p class="msg">Tolto dalla lista${r.motivo ? `. Motivo: ${esc(r.motivo)}` : ""}.${r.note ? ` ${esc(r.note)}` : ""}</p><div class="btns"><button class="btn alt" id="ripristina">Rimetti in lista</button></div></div>`;
    } else if (!c.contattabile) {
      lavoro = `<div class="stack"><h3>Ricontatto bloccato</h3><p class="msg due">${PILOTA ? "Non risulta il consenso del cliente a essere ricontattato. Se lo ha dato, segnalo in Modifica contatto." : "Questo cliente ha chiesto di non ricevere proposte commerciali."}</p><div class="btns"><button class="btn alt" id="togli">Togli dalla lista</button></div></div>`;
    } else if (!r.contatto) {
      lavoro = `<div class="stack"><h3>Scrivi al cliente</h3>${email}
          <div class="btns"><button class="btn" id="copia">Copia email</button><button class="btn alt" id="registra">Ho inviato l'email</button><button class="btn testo" id="scarta">Non ricontattare</button></div>
          <p class="small muted">Copia il testo, invialo dalla tua posta e poi premi "Ho inviato l'email". ${PILOTA ? "Il Radar" : "La demo"} non invia messaggi.</p>
          <form id="fscarta" class="stack" hidden novalidate>${motivo("Perché non lo ricontatti?")}<p class="error" role="alert" hidden></p><div class="btns"><button class="btn">Conferma</button></div></form></div>`;
    } else {
      lavoro = `<form class="stack" id="fesito" novalidate><h3>Registra la risposta</h3>
          ${chiuso ? `<p class="msg ok">Esito salvato: ${esc(r.esito)}${r.motivo ? `, motivo ${esc(r.motivo.toLowerCase())}` : ""}.</p>` : daSeguire(r) ? `<p class="msg due">Sono passati ${giorni(D.oggi, r.contatto)} giorni senza risposta. Risenti il cliente, oppure segna "Nessuna risposta".</p>` : `<p class="msg">In attesa di risposta. Se non arriva, il follow-up parte dal ${breve(verifica(r))}.</p>`}
          <fieldset><legend>Come ha risposto?</legend>${scelte("esito", esiti(c), r.esito)}</fieldset>
          <div id="boxmotivo" class="stack" ${r.esito === "Preventivo non confermato" ? "" : "hidden"}>${motivo("Perché non ha confermato?")}
            <div class="cols due"><div class="field"><label for="commento">Cosa ha detto il cliente</label><input type="text" id="commento" maxlength="700" value="${esc(r.commento)}"></div>
              <div class="field"><label for="preferenza">Preferenza o esigenza futura</label><input type="text" id="preferenza" maxlength="180" value="${esc(r.preferenza)}"></div></div></div>
          <div class="cols"><div class="field"><label for="contatto">Data ricontatto</label><input type="date" id="contatto" max="${D.oggi}" value="${r.contatto}"></div>
            <div class="field" id="boxrisposta"><label for="risposta">Data risposta</label><input type="date" id="risposta" max="${D.oggi}" value="${r.risposta || D.oggi}"></div>
            <div class="field"><label for="minuti">Minuti impiegati</label><input type="number" id="minuti" min="1" max="240" inputmode="numeric" value="${esc(r.minuti)}"></div></div>
          <div class="field"><label for="note">Note del broker</label><textarea id="note" maxlength="600" placeholder="Esigenze, modifiche richieste o prossimo passo">${esc(r.note)}</textarea></div>
          <p class="error" role="alert" hidden></p>
          <div class="btns"><button class="btn">Salva esito</button><button type="button" class="btn alt" id="annulla">Annulla il ricontatto</button>${r.esito === "Preventivo non confermato" ? `<button type="button" class="btn alt" id="recupera">${r.recuperato ? "Annulla il recupero" : "Registra il recupero"}</button>` : ""}</div></form>
        <details><summary>Rivedi l'email</summary><div class="stack" style="margin-top:14px">${email}<div class="btns"><button class="btn alt" id="copia">Copia email</button></div></div></details>`;
    }
    mostra(`${testata(c.nome, perche(c))}<div class="dbody"><aside class="side">
        <div class="btns">${tagClasse(c, "Priorità ")}${c.contattabile ? inLista(c) ? tagStato(r) : `<span class="tag">Nessun alert</span>` : `<span class="tag">Bloccato</span>`}</div>
        <dl>${c.preventivo ? voce(`Preventivo ${esc(c.codice)}`, `${c.importo ? `${euro(c.importo)}, ` : ""}inviato il ${data(c.inviato)}`) + voce("Volo richiesto", [esc(c.tratta), c.partenza && data(c.partenza), c.passeggeri && `${c.passeggeri} passeggeri`].filter(Boolean).join(", ")) : c.stagionale ? voce("Abitudini", "Di solito viaggia in questo periodo") : ""}
          ${c.ultimoVolo ? voce("Ultimo volo", `${c.ultimaTratta ? `${esc(c.ultimaTratta)}, ` : ""}${data(c.ultimoVolo)}`) : ""}${c.preventivo ? "" : (voliAnno(c) ? voce("Voli nei 12 mesi prima dell'ultimo volo", voliAnno(c)) : "") + voce("Alert", `Dopo ${mesiTesto(soglia(c))} senza volare`)}${c.voli ? voce("Voli totali con Cielo", c.voli) : ""}${c.email ? voce("Email", esc(c.email)) : ""}</dl>
        ${PILOTA ? `<div class="btns"><button class="btn alt" id="modifica">Modifica contatto</button></div>` : ""}
        <div class="field"><label for="sbroker">Broker assegnato</label><select id="sbroker">${opzioni(D.brokers, r.broker)}</select></div>
        <div class="btns"><button class="btn alt" id="nuovofb">Registra feedback</button></div>
        <div class="stack"><h3>Storico dei ricontatti</h3><ul class="hist">${r.storia.length ? r.storia.map((s) => `<li><span class="muted">${data(s.quando)}</span><br>${esc(s.cosa)}</li>`).join("") : `<li class="muted">Ancora nessun ricontatto.</li>`}</ul></div>
      </aside><div class="work">${passi}${FB.detto(c)}${lavoro}</div></div>`);

    dlg.dataset.id = id;
    const su = (sel, ev, fn) => { const el = $(sel, dlg); if (el) el[ev] = fn; };
    const scrivi = (cosa, msg) => { if (cosa) r.storia.unshift({ quando: D.oggi, cosa }); salva(); aggiorna(); apri(id); dlg.scrollTop = 0; toast(salvabile ? msg : msg + ". Il browser non permette di salvare dopo la chiusura."); };
    const errore = (f, t) => { const p = $(".error", f); p.textContent = t; p.hidden = false; };
    const pulisci = { contatto: "", esito: "", risposta: "", minuti: "", motivo: "", commento: "", preferenza: "", gap: "", recuperato: false, scartato: false, esempio: false };

    su("#sbroker", "onchange", (e) => {
      // La firma segue il broker finché il testo non è stato personalizzato.
      r.broker = e.target.value; scrivi("Assegnato a " + r.broker, "Broker aggiornato"); $("#sbroker").focus();
    });
    su("#modifica", "onclick", () => PIL.modulo(id));
    su("#oggetto", "oninput", (e) => { r.oggetto = e.target.value; salva(); });
    su("#testo", "oninput", (e) => { r.testo = e.target.value; salva(); });
    su("#copia", "onclick", () => copia($("#testo"), "Email copiata"));
    su("#nuovofb", "onclick", () => FB.registra("volo", c));
    su("#recupera", "onclick", () => { r.recuperato = !r.recuperato; scrivi(r.recuperato ? "Preventivo recuperato" : "Recupero annullato", r.recuperato ? "Recupero registrato" : "Recupero annullato"); });
    su("#registra", "onclick", () => { r.contatto = D.oggi; scrivi("Ricontattato via email", "Ricontatto registrato"); });
    su("#annulla", "onclick", () => { Object.assign(r, pulisci); scrivi("Ricontatto annullato", "Ricontatto annullato"); });
    su("#ripristina", "onclick", () => { Object.assign(r, pulisci); scrivi("Rimesso in lista", "Rimesso in lista"); });
    su("#togli", "onclick", () => { r.scartato = true; scrivi("Tolto dalla lista", "Tolto dalla lista"); });
    // Per un preventivo il motivo del mancato ricontatto è obbligatorio, come nel processo TO-BE.
    su("#scarta", "onclick", () => {
      if (!c.preventivo) { r.scartato = true; return scrivi("Non ricontattato", "Tolto dalla lista"); }
      $("#fscarta").hidden = false; $("#fscarta input").focus();
    });
    su("#fscarta", "onsubmit", (e) => {
      e.preventDefault();
      const m = scelto("motivo", dlg);
      if (!m) return errore(e.target, "Scegli un motivo.");
      Object.assign(r, { scartato: true, motivo: m }); scrivi("Non ricontattato: " + m, "Motivo salvato");
    });
    const allinea = () => {
      const v = scelto("esito", dlg);
      $("#boxmotivo").hidden = v !== "Preventivo non confermato"; $("#boxrisposta").hidden = v === "Nessuna risposta";
      $(".error", dlg).hidden = true;
    };
    if ($("#fesito")) allinea();
    su("#fesito", "onchange", allinea);
    su("#fesito", "onsubmit", (e) => {
      e.preventDefault();
      const f = e.target, esito = scelto("esito", f), m = esito === "Preventivo non confermato" ? scelto("motivo", f) : "";
      const contatto = $("#contatto").value, risposta = esito === "Nessuna risposta" ? "" : $("#risposta").value, minuti = $("#minuti").value;
      if (!esito) return errore(f, "Scegli come ha risposto il cliente.");
      if (esito === "Preventivo non confermato" && !m) return errore(f, "Scegli il motivo della mancata conferma.");
      if (!contatto || contatto > D.oggi || risposta > D.oggi) return errore(f, "Usa date fino a oggi.");
      if (esito !== "Nessuna risposta" && (!risposta || risposta < contatto)) return errore(f, "La risposta non può essere prima del ricontatto.");
      if (minuti && !(+minuti >= 1 && +minuti <= 240)) return errore(f, "I minuti vanno da 1 a 240.");
      const perso = esito === "Preventivo non confermato";
      Object.assign(r, { contatto, esito, risposta, motivo: m, commento: perso ? $("#commento").value.trim() : "", preferenza: perso ? $("#preferenza").value.trim() : "", gap: perso ? r.gap : "", recuperato: perso && r.recuperato, minuti, note: $("#note").value.trim() });
      scrivi(esito + (m ? `: ${m}` : ""), "Esito salvato");
    });
  }

  /* ---------- CSV ---------- */
  function apriCsv() {
    const righe = [["ID", "Cliente", "Segmento", "Priorità", "Broker", "Primo ricontatto", "Verifica dal", "Stato", "Risposta", "Motivo", "Commento", "Preferenza", "Minuti", "Finestra (giorni)", "Risposta utile nella finestra", "Note", "Origine"]];
    D.contatti.filter(inLista).forEach((c) => {
      const r = scheda(c);
      righe.push([c.id, c.nome, c.preventivo ? "Preventivo in sospeso" : "Cliente silente", classe(c), r.broker, r.contatto, r.contatto ? verifica(r) : "", nomeStato(r), r.risposta, r.motivo, r.commento, r.preferenza, r.minuti, stato.finestra,
        UTILI.includes(r.esito) && giorni(r.risposta, r.contatto) <= stato.finestra ? "Sì" : "No", r.note, r.esempio ? "Esempio inventato" : PILOTA ? "Pilota" : "Inserito nella demo"]);
    });
    esporta("Esporta i ricontatti", `${righe.length - 1} contatti in lista`, "cielo-radar-ricontatti.csv", righe);
  }
  function esporta(titolo, sotto, nome, righe) {
    const csv = righe.map((x) => x.map(cellaCsv).join(";")).join("\r\n");
    // Dentro un riquadro (per esempio l'anteprima di Claude) il browser blocca i download: resta la copia.
    const incorniciata = window.self !== window.top;
    mostra(`${testata(titolo, sotto)}<div class="work"><div class="stack">
      <div class="field"><label for="csv">Contenuto del CSV</label><textarea id="csv" readonly>${esc(csv)}</textarea></div>
      <div class="btns">${incorniciata ? "" : `<button class="btn" id="scarica">Scarica CSV</button>`}<button class="btn ${incorniciata ? "" : "alt"}" id="copiacsv">Copia</button></div>
      ${incorniciata ? `<p class="small muted">In questa anteprima il download è bloccato: copia il testo e incollalo in un foglio.</p>` : ""}</div></div>`, true);
    $("#copiacsv").onclick = () => copia($("#csv"), "CSV copiato");
    if (!incorniciata) $("#scarica").onclick = () => scaricaFile(nome, "\ufeff" + csv, "text/csv;charset=utf-8");
  }

  /* ---------- Info ---------- */
  function vistaInfo() {
    if (PILOTA) { PIL.vistaInfo(PIEDE); return; }
    const r = (a, b, c) => `<tr><th scope="row">${a}</th><td>${b}</td><td class="muted">${c}</td></tr>`;
    app.innerHTML = `<div class="wrap"><div class="plain"><h1>Cosa funziona e cosa è simulato</h1><p>La demo serve a provare il processo, non a gestire clienti veri.</p></div>
      <section class="panel"><table class="info"><thead><tr><th scope="col">Parte</th><th scope="col">Funziona nella demo</th><th scope="col">Simulato o escluso</th></tr></thead><tbody>
        ${r("Lista e alert", "Priorità dei clienti, alert, filtri e follow-up sono calcolati davvero.", "I contatti sono inventati e non c'è collegamento al CRM.")}
        ${r("Avvisi", "Chi supera la soglia compare tra gli avvisi. Puoi simulare il controllo successivo.", "Nella pilota il controllo parte da solo ogni mattina e può inviare un'email. La demo non invia niente.")}
        ${r("Email", "Il broker modifica e copia il testo.", "La bozza parte da un modello fisso. L'invio è manuale.")}
        ${r("Consenso", "Chi non vuole proposte è bloccato.", "È un dato di prova, non una gestione GDPR completa.")}
        ${r("Andamento dei ricontatti", "I KPI si aggiornano con gli esiti e si esportano in CSV.", "Ogni valore viene dalla demo, non da un test con clienti veri.")}
        ${r("Feedback e motivi", "Voti, motivi e recuperi registrati entrano nei grafici e nella scheda del cliente.", "Lo storico di partenza è inventato. I questionari non partono da soli: il testo si copia e si invia a mano.")}
        ${r("Insight e azioni", "Le proposte si aggiornano con i dati del periodo scelto.", "Seguono regole fisse, non un'intelligenza artificiale.")}
      </tbody></table></section>
      <section class="panel stack"><h2>Ricomincia da capo</h2><p class="muted">Cancella tutto quello che hai inserito in questo browser.</p><div class="btns"><button class="btn alt" id="azzera">Azzera la demo</button></div></section></div>${PIEDE}`;
    $("#azzera").onclick = () => { stato = vuoto(); D.contatti.forEach((c) => { stato.schede[c.id] = nuovo(c); }); AV.applica(); salva(); AV.campana(); toast("Demo azzerata"); };
  }

  /* ---------- Navigazione ---------- */
  // Demo e pilota sono la stessa pagina ricaricata: i dati dell'una non entrano mai nell'altra.
  $(PILOTA ? "#vpilota" : "#vdemo").setAttribute("aria-current", "true");
  if (PILOTA) { document.title = "Cielo Radar – versione pilota"; $("nav a[href='#info']").textContent = "Dati"; }
  // Nell'anteprima di Claude il database non è raggiungibile: il pilota si apre dal link pubblico.
  if (window.self !== window.top) Object.assign($("#vpilota"), { href: "https://golfla25-hash.github.io/cielo-radar/?pilota", target: "_blank", rel: "noopener" });
  const viste = { radar: vistaRadar, test: vistaRadar, avvisi: vistaRadar, feedback: () => FB.vista(), info: vistaInfo };
  function vai(resta) {
    if (PILOTA && !PIL.dentro()) return;
    const v = viste[location.hash.slice(1)] ? location.hash.slice(1) : "radar";
    if (dlg.open && resta !== true) dlg.close();
    $$("nav a").forEach((a) => a.hash === "#" + (viste[v] === vistaRadar ? "radar" : v) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    viste[v](); AV.campana();
    if (resta === true) return;
    if (v === "test") $("#test").scrollIntoView(); else scrollTo(0, 0);
    if (v === "avvisi") { history.replaceState(null, "", "#radar"); AV.apri(); } // il link nell'email arriva qui
  }
  addEventListener("hashchange", () => { vai(); app.focus({ preventScroll: true }); });

  const tip = document.getElementById("tip");
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest && e.target.closest("[data-tip]");
    tip.style.opacity = el ? 1 : 0;
    if (!el) return;
    tip.textContent = el.dataset.tip;
    tip.style.left = Math.max(8, Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = Math.max(8, e.clientY - 40) + "px";
  });
  const FB = window.CIELO_FEEDBACK({
    PILOTA, PIEDE, app, dlg, $, $$, esc, giorni, piu, data, mese, dec, perc, scelte, scelto, opzioni, scheda, mostra, testata, toast, copia, esporta, apri, salva,
    get stato() { return stato; }, ridisegna() { if ($("#righe")) vistaRadar(); else vai(true); },
    elimina(tabella, x) { return PILOTA ? PIL.elimina(tabella, x) : Promise.resolve(true); }
  });
  const AV = window.CIELO_AVVISI({
    PILOTA, dlg, $, $$, esc, giorni, piu, data, scheda, mostra, testata, toast, soglia, classe, tagClasse, abitudine, mesiTesto, nuovoAlert, urgente, apri, salva,
    get stato() { return stato; }, ridisegna() { if ($("#righe")) vistaRadar(); else vai(true); }, pilota: () => PIL
  });
  const PIL = PILOTA && window.CIELO_PILOTA({
    app, dlg, $, esc, mostra, testata, toast, scaricaFile, cellaCsv, scelte, nuovo, vuoto, apri, vai,
    get stato() { return stato; }, sostituisci(s) { stato = s; },
    rifai() { PIL.allinea(); if ($("#righe")) vistaRadar(); else if (dlg.open === false) vai(); }
  });
  if (PILOTA) PIL.avvia(); else vai();
})();
