(function () {
  "use strict";
  const D = window.CIELO_DATA;
  const KEY = "cielo-radar-v3";
  const PILOTA = !!window.CIELO_PILOTA; // la versione pilota aggiunge accesso e lista condivisa
  const app = document.getElementById("app"), dlg = document.getElementById("dlg");
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Stato: nella demo resta nel browser, nel pilota sta nel database ---------- */
  const nuovo = (c) => ({ broker: c.broker, campione: c.campione, contatto: "", esito: "", risposta: "", minuti: "", motivo: "", note: "", oggetto: "", testo: "", scartato: false, esempio: false, storia: [] });
  const vuoto = () => ({ finestra: D.finestra, regole: structuredClone(D.regole), schede: {}, feedback: [], azioni: [], ...(PILOTA && { contatti: [] }) });
  let stato = vuoto(), salvabile = true;
  if (!PILOTA) try { stato = Object.assign(vuoto(), JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* si parte da zero */ }
  D.contatti.forEach((c) => { stato.schede[c.id] = Object.assign(nuovo(c), stato.schede[c.id]); });
  const salva = () => { if (PILOTA) { PIL.salva(); return; } try { localStorage.setItem(KEY, JSON.stringify(stato)); } catch (e) { salvabile = false; } };
  const ui = { filtro: "Tutti", broker: "", classe: "", cerca: "" };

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
  const nomeStato = (r) => r.scartato ? "Non ricontattato" : r.esito || (daSeguire(r) ? "Follow-up da fare" : r.contatto ? "In attesa di risposta" : "Da valutare");
  const tagStato = (r) => `<span class="tag ${r.scartato ? "" : UTILI.includes(r.esito) ? "ok" : daSeguire(r) ? "due" : r.contatto && !r.esito ? "blu" : ""}">${esc(nomeStato(r))}</span>`;
  const ordine = (c) => { const r = scheda(c); return daSeguire(r) ? 0 : nuovoAlert(r) ? 1 : r.esito || r.scartato ? 3 : 2; };

  const FILTRI = {
    "Tutti": inLista,
    "Alert attivi": (c) => !c.preventivo && c.contattabile && inLista(c) && nuovoAlert(scheda(c)),
    "Clienti inattivi": (c) => !c.preventivo && inLista(c),
    "Preventivi in sospeso": (c) => c.preventivo,
    "Follow-up da fare": (c) => daSeguire(scheda(c)),
    "Campione": (c) => scheda(c).campione && inLista(c),
    "In osservazione": (c) => !inLista(c)
  };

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
    const pilota = lista.map(scheda).filter((r) => r.campione && !r.scartato);
    const avviati = pilota.filter((r) => r.contatto);
    const inFinestra = (r) => r.risposta && giorni(r.risposta, r.contatto) <= stato.finestra;
    const utili = avviati.filter((r) => UTILI.includes(r.esito) && inFinestra(r));
    const tempi = avviati.filter((r) => r.minuti).map((r) => +r.minuti);
    const prev = lista.filter((c) => c.preventivo).map(scheda), inatt = lista.filter((c) => !c.preventivo).map(scheda);
    const motivi = { ...D.storicoMotivi };
    prev.forEach((r) => { if (r.esito === "Preventivo non confermato") motivi[r.motivo]++; });
    const mesi = D.storicoFeedback.map((f) => ({ ...f, aree: [...f.aree] }));
    stato.feedback.forEach((f) => {
      const u = PILOTA ? mesi.find((m) => f.data.startsWith(m.mese)) : mesi[mesi.length - 1];
      if (!u) return; // più vecchio di sei mesi
      const media = (v, x) => (v * u.n + x) / (u.n + 1);
      u.voto = media(u.voto, f.voto); u.aree = u.aree.map((v, i) => media(v, f.aree[i])); u.n++;
    });
    const n = mesi.reduce((t, m) => t + m.n, 0);
    return {
      pilota, avviati, utili, inFinestra,
      aperti: avviati.filter((r) => !r.esito && !daSeguire(r)).length,
      minuti: tempi.length ? tempi.reduce((a, b) => a + b, 0) / tempi.length : 0,
      prevContattati: prev.filter((r) => r.contatto).length,
      prevConfermati: prev.filter((r) => r.esito === "Preventivo confermato").length,
      riattivati: inatt.filter((r) => r.esito === "Nuova richiesta").length,
      inattContattati: inatt.filter((r) => r.contatto).length,
      segnalati: lista.length,
      gestiti: [...prev, ...inatt].filter((r) => !nuovoAlert(r)).length,
      motivi, mesi, n, aree: D.aree.map((_, i) => mesi.reduce((t, m) => t + m.aree[i] * m.n, 0) / (n || 1))
    };
  }

  /* ---------- Pagina Radar ---------- */
  const PIEDE = `<footer class="wrap">${PILOTA ? "Progetto universitario del Team 3 con Cielo Aviation. Versione pilota." : "Progetto universitario del Team 3. Clienti e numeri sono inventati."}</footer>`;

  function vistaRadar() {
    app.innerHTML = `
      <section class="hero"><div class="wrap"><div><h1>Customer Reactivation Radar</h1><p>Individua chi ricontattare, riparti dallo storico e registra l'esito.</p></div>
        ${PILOTA ? `<div class="btns"><button class="btn light" id="aggiungi">Aggiungi contatto</button><button class="btn scuro" id="importa">Importa contatti</button></div>` : `<button class="btn light" id="esporta">Esporta CSV</button>`}</div></section>
      <div class="wrap">
        <div class="strip up" id="conti"></div>
        <section class="panel stack" id="alert" aria-labelledby="ha"></section>
        <section class="panel" aria-labelledby="hl">
          <div class="phead"><div><h2 id="hl">Contatti prioritari</h2><p class="muted" id="quanti"></p></div>
            <div class="tools"><input type="search" id="cerca" placeholder="Cerca cliente o tratta" aria-label="Cerca cliente o tratta" value="${esc(ui.cerca)}">
            <select id="fclasse" aria-label="Filtra per priorità"><option value="">Tutte le priorità</option>${[...CLASSI, "Da definire"].map((k) => `<option ${k === ui.classe ? "selected" : ""}>${k}</option>`).join("")}</select>
            <select id="fbroker" aria-label="Filtra per broker"><option value="">Tutti i broker</option>${opzioni(D.brokers, ui.broker)}</select></div></div>
          <div class="chips" role="group" aria-label="Filtri" id="filtri"></div>
          <table class="list"><thead><tr><th scope="col">Cliente</th><th scope="col">Perché è in lista</th><th scope="col">Priorità</th><th scope="col">Stato</th><th scope="col">Broker</th><th scope="col"><span hidden>Apri</span></th></tr></thead><tbody id="righe"></tbody></table>
          <p class="empty" id="vuoto" hidden>Nessun contatto corrisponde ai filtri.</p>
        </section>
        <section class="panel stack" id="test" aria-labelledby="ht"></section>
      </div>${PIEDE}`;
    if (PILOTA) { $("#aggiungi").onclick = () => PIL.modulo(); $("#importa").onclick = PIL.importa; } else $("#esporta").onclick = apriCsv;
    $("#cerca").oninput = (e) => { ui.cerca = e.target.value; lista(); };
    $("#fclasse").onchange = (e) => { ui.classe = e.target.value; lista(); };
    $("#fbroker").onchange = (e) => { ui.broker = e.target.value; lista(); };
    aggiorna();
  }

  function aggiorna() {
    if (!$("#righe")) return;
    const tutte = D.contatti.filter(inLista).map(scheda);
    const cella = (f, t, n) => `<button class="cell" data-f="${f}"><span>${t}</span><b>${n}</b></button>`;
    $("#conti").innerHTML = cella("Clienti inattivi", "Clienti inattivi", D.contatti.filter(FILTRI["Clienti inattivi"]).length)
      + cella("Preventivi in sospeso", "Preventivi in sospeso", D.contatti.filter((c) => c.preventivo).length)
      + cella("Tutti", "Da valutare", tutte.filter(nuovoAlert).length)
      + cella("Follow-up da fare", "Follow-up da fare", tutte.filter(daSeguire).length);
    $$("#conti [data-f]").forEach((b) => b.onclick = () => { ui.filtro = b.dataset.f; ui.classe = $("#fclasse").value = ""; lista(); $("#hl").scrollIntoView({ block: "start" }); });
    pannelloAlert(); lista(); test();
  }

  /* ---------- Alert in base alla priorità del cliente ---------- */
  function pannelloAlert() {
    const R = stato.regole, aperto = !!$("#alert details[open]");
    const nuovi = D.contatti.filter(FILTRI["Alert attivi"]);
    const voli = { Alta: `almeno ${R.alta.voli} voli in un anno`, Media: R.alta.voli - 1 > R.media.voli ? `da ${R.media.voli} a ${R.alta.voli - 1} voli in un anno` : `${R.media.voli} voli in un anno`, Bassa: `meno di ${R.media.voli} voli in un anno` };
    const senza = nuovi.filter((c) => classe(c) === "Da definire").length;
    // Solo demo: due clienti a confronto, per mostrare che conta l'abitudine e non solo il tempo passato.
    const frequente = PILOTA ? null : [...nuovi].sort((a, b) => a.mesi - b.mesi)[0];
    const raro = frequente && D.contatti.filter(FILTRI["In osservazione"]).sort((a, b) => b.mesi - a.mesi)[0];
    const confronto = raro && raro.mesi > frequente.mesi ? `<p class="msg">Esempio: ${esc(frequente.nome)} fa ${abitudine(frequente)} e viene segnalato già dopo ${mesiTesto(frequente.mesi)}. ${esc(raro.nome)} ne fa ${voliAnno(raro)}: è fermo da ${mesiTesto(raro.mesi)}, ma per le sue abitudini è ancora presto.</p>` : "";
    const campo = (id, nome, val, max) => `<div class="field"><label for="${id}">${nome}</label><input type="number" id="${id}" min="1" max="${max}" step="1" inputmode="numeric" value="${val}"></div>`;
    $("#alert").innerHTML = `<div><h2 id="ha">Alert per il Marketing</h2><p class="muted">Clienti silenti che non volano da troppo tempo rispetto alle loro abitudini</p></div>
      <div class="strip">${CLASSI.map((k) => `<button class="cell" data-classe="${k}"><span>Priorità ${k.toLowerCase()}</span><b>${nuovi.filter((c) => classe(c) === k).length}</b><small>${voli[k]}</small><small>alert dopo ${mesiTesto(R[k.toLowerCase()].mesi)} senza volare</small></button>`).join("")}</div>
      ${senza ? `<p class="msg">Clienti senza numero di voli: ${senza}. Aggiungilo dalla loro scheda per calcolare la priorità.</p>` : ""}
      ${confronto}
      <details ${aperto ? "open" : ""}><summary>Modifica le regole degli alert</summary><form class="stack regole" id="fr" novalidate>
        <p class="muted">Valori provvisori, da confermare con Cielo. Si contano i voli nei 12 mesi prima dell'ultimo volo: così anche chi è fermo da un anno mantiene la sua priorità.</p>
        <div class="cols"><fieldset class="stack"><legend>Priorità alta</legend>${campo("r-av", "Voli in un anno, almeno", R.alta.voli, 365)}${campo("r-am", "Alert dopo quanti mesi", R.alta.mesi, 60)}</fieldset>
          <fieldset class="stack"><legend>Priorità media</legend>${campo("r-mv", "Voli in un anno, almeno", R.media.voli, 365)}${campo("r-mm", "Alert dopo quanti mesi", R.media.mesi, 60)}</fieldset>
          <fieldset class="stack"><legend>Priorità bassa</legend><div class="field"><span class="etichetta">Voli in un anno</span><p class="fisso">Tutti gli altri clienti</p></div>${campo("r-bm", "Alert dopo quanti mesi", R.bassa.mesi, 60)}</fieldset></div>
        <p class="error" role="alert" hidden></p><div class="btns"><button class="btn">Salva regole</button><button type="button" class="btn alt" id="r-base">Torna ai valori iniziali</button></div></form></details>`;
    $$("[data-classe]").forEach((b) => b.onclick = () => { ui.filtro = "Alert attivi"; ui.classe = $("#fclasse").value = b.dataset.classe; lista(); $("#hl").scrollIntoView({ block: "start" }); });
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
    $("#filtri").innerHTML = Object.keys(FILTRI).map((f) => `<button data-filtro="${f}" aria-pressed="${f === ui.filtro}">${f} (${base.filter(FILTRI[f]).length})</button>`).join("");
    $$("[data-filtro]").forEach((b) => b.onclick = () => { ui.filtro = b.dataset.filtro; lista(); $(`[data-filtro="${ui.filtro}"]`).focus(); });
    $("#quanti").textContent = ui.filtro === "In osservazione" ? `${righe.length} clienti che non hanno ancora superato la soglia dell'alert` : `${righe.length} di ${D.contatti.filter(inLista).length} contatti, i più urgenti in alto`;
    $("#righe").innerHTML = righe.map((c) => { const r = scheda(c); return `<tr>
      <td><button class="name" data-id="${c.id}">${esc(c.nome)}</button><small>${c.preventivo ? `Preventivo ${esc(c.codice)}` : inLista(c) ? "Cliente inattivo" : "Cliente attivo"}</small></td>
      <td>${perche(c)}<small>${esc(dettaglioPerche(c))}</small></td>
      <td>${tagClasse(c)}</td>
      <td>${c.contattabile || r.scartato ? inLista(c) ? tagStato(r) : `<span class="tag">Nessun alert</span><small>Parte dopo ${mesiTesto(soglia(c))}</small>` : `<span class="tag">Bloccato</span>`}${r.contatto && !r.esito && !daSeguire(r) ? `<small>Verifica dal ${breve(verifica(r))}</small>` : ""}</td>
      <td>${esc(r.broker)}</td><td><button class="open" data-id="${c.id}" aria-label="Apri scheda ${esc(c.nome)}">Apri scheda</button></td></tr>`; }).join("");
    $("#vuoto").hidden = !!righe.length;
    $("#vuoto").textContent = D.contatti.length ? "Nessun contatto corrisponde ai filtri." : "La lista è vuota. Aggiungi un contatto o importa un file per cominciare.";
    $$("#righe [data-id]").forEach((b) => b.onclick = () => apri(+b.dataset.id));
  }

  function test() {
    const n = numeri(), tot = n.pilota.length;
    const cella = (t, v, s) => `<div><span>${t}</span><b>${v}</b><small>${s}</small></div>`;
    const esempio = Object.values(stato.schede).some((r) => r.esempio);
    $("#test").innerHTML = `<div class="phead" style="margin:0"><div><h2 id="ht">Andamento dei ricontatti</h2><p class="muted">Campione di ${tot} contatti. Obiettivi: almeno 15% di risposte utili, meno di 10 minuti per contatto.</p></div>
        <label class="inline">Finestra di osservazione <select id="finestra">${D.finestre.map((g) => `<option value="${g}" ${g === stato.finestra ? "selected" : ""}>${g} giorni</option>`).join("")}</select></label></div>
      <div class="strip">${cella("Ricontatti avviati", `${n.avviati.length} / ${tot}`, n.aperti ? `${n.aperti} ancora in attesa` : "sul campione")}
        ${cella("Risposte nella finestra", n.avviati.filter(n.inFinestra).length, `entro ${stato.finestra} giorni`)}
        ${cella("Nuove richieste o modifiche", n.utili.filter((r) => r.esito !== "Feedback utile" && r.esito !== "Preventivo confermato").length, "nella finestra")}
        ${cella("Risposte utili", perc(n.utili.length, n.avviati.length), `${n.utili.length} su ${n.avviati.length} ricontatti`)}
        ${cella("Tempo per contatto", n.minuti ? `${Math.round(n.minuti)} min` : "–", "media segnata dai broker")}</div>
      ${D.contatti.length && (tot < 15 || tot > 20) ? `<p class="msg">Il campione ha ${tot} contatti: ne sono previsti da 15 a 20. Puoi includerli o toglierli dalla loro scheda.</p>` : ""}
      ${esempio ? `<p class="msg">Stai vedendo un esempio con esiti inventati, non risultati veri.</p>` : ""}
      <div class="btns">${PILOTA ? "" : `<button class="btn alt" id="esempio">${esempio ? "Togli l'esempio" : "Carica un esempio"}</button>`}<button class="btn alt" id="csv2">Esporta CSV</button></div>
      <details><summary>Come si calcolano priorità e KPI</summary>
        <p>Clienti silenti: la priorità dipende dai voli fatti nei 12 mesi prima dell'ultimo volo e decide dopo quanti mesi senza volare parte l'alert. Le regole si modificano nel riquadro degli alert.</p>
        <p>Preventivi in sospeso: priorità alta se sono senza risposta da almeno ${U.preventivoGiorni} giorni o se la partenza è entro ${U.partenzaGiorni}, altrimenti media.</p>
        <p>In lista vengono prima i follow-up scaduti, poi i contatti da valutare. A parità di priorità è più in alto chi ha superato di più la propria soglia.</p>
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
    if (r.scartato) {
      lavoro = `<div class="stack"><h3>Non ricontattato</h3><p class="msg">Tolto dalla lista${r.motivo ? `. Motivo: ${esc(r.motivo)}` : ""}.${r.note ? ` ${esc(r.note)}` : ""}</p><div class="btns"><button class="btn alt" id="ripristina">Rimetti in lista</button></div></div>`;
    } else if (!c.contattabile) {
      lavoro = `<div class="stack"><h3>Ricontatto bloccato</h3><p class="msg due">${PILOTA ? "Non risulta il consenso del cliente a essere ricontattato. Se lo ha dato, segnalo in Modifica contatto." : "Questo cliente ha chiesto di non ricevere proposte commerciali."}</p><div class="btns"><button class="btn alt" id="togli">Togli dalla lista</button></div></div>`;
    } else if (!r.contatto) {
      lavoro = `<div class="stack"><h3>Scrivi al cliente</h3>${email}
          <div class="btns"><button class="btn" id="copia">Copia email</button><button class="btn alt" id="registra">Registra ricontatto</button><button class="btn alt" id="scarta">Non ricontattare</button></div>
          <p class="small muted">Copia l'email, inviala dalla tua posta e poi registra il ricontatto. ${PILOTA ? "Il Radar" : "La demo"} non invia messaggi.</p>
          <form id="fscarta" class="stack" hidden novalidate>${motivo("Perché non lo ricontatti?")}<p class="error" role="alert" hidden></p><div class="btns"><button class="btn">Conferma</button></div></form></div>`;
    } else {
      lavoro = `<form class="stack" id="fesito" novalidate><h3>Registra l'esito</h3>
          ${chiuso ? `<p class="msg ok">Esito salvato: ${esc(r.esito)}${r.motivo ? `, motivo ${esc(r.motivo.toLowerCase())}` : ""}.</p>` : daSeguire(r) ? `<p class="msg due">Sono passati ${giorni(D.oggi, r.contatto)} giorni senza risposta. Risenti il cliente, oppure segna "Nessuna risposta".</p>` : `<p class="msg">In attesa di risposta. Se non arriva, il follow-up parte dal ${breve(verifica(r))}.</p>`}
          <fieldset><legend>Come ha risposto?</legend>${scelte("esito", esiti(c), r.esito)}</fieldset>
          <div id="boxmotivo" ${r.esito === "Preventivo non confermato" ? "" : "hidden"}>${motivo("Perché non ha confermato?")}</div>
          <div class="cols"><div class="field"><label for="contatto">Data ricontatto</label><input type="date" id="contatto" max="${D.oggi}" value="${r.contatto}"></div>
            <div class="field" id="boxrisposta"><label for="risposta">Data risposta</label><input type="date" id="risposta" max="${D.oggi}" value="${r.risposta || D.oggi}"></div>
            <div class="field"><label for="minuti">Minuti impiegati</label><input type="number" id="minuti" min="1" max="240" inputmode="numeric" value="${esc(r.minuti)}"></div></div>
          <div class="field"><label for="note">Note del broker</label><textarea id="note" maxlength="600" placeholder="Esigenze, modifiche richieste o prossimo passo">${esc(r.note)}</textarea></div>
          <p class="error" role="alert" hidden></p>
          <div class="btns"><button class="btn">Salva esito</button><button type="button" class="btn alt" id="annulla">Annulla il ricontatto</button></div></form>
        <details><summary>Rivedi l'email</summary><div class="stack" style="margin-top:14px">${email}<div class="btns"><button class="btn alt" id="copia">Copia email</button></div></div></details>`;
    }
    mostra(`${testata(c.nome, perche(c))}<div class="dbody"><aside class="side">
        <div class="btns">${tagClasse(c, "Priorità ")}${c.contattabile ? inLista(c) ? tagStato(r) : `<span class="tag">Nessun alert</span>` : `<span class="tag">Bloccato</span>`}</div>
        <dl>${c.preventivo ? voce(`Preventivo ${esc(c.codice)}`, `${c.importo ? `${euro(c.importo)}, ` : ""}inviato il ${data(c.inviato)}`) + voce("Volo richiesto", [esc(c.tratta), c.partenza && data(c.partenza), c.passeggeri && `${c.passeggeri} passeggeri`].filter(Boolean).join(", ")) : c.stagionale ? voce("Abitudini", "Di solito viaggia in questo periodo") : ""}
          ${c.ultimoVolo ? voce("Ultimo volo", `${c.ultimaTratta ? `${esc(c.ultimaTratta)}, ` : ""}${data(c.ultimoVolo)}`) : ""}${c.preventivo ? "" : (voliAnno(c) ? voce("Voli nei 12 mesi prima dell'ultimo volo", voliAnno(c)) : "") + voce("Alert", `Dopo ${mesiTesto(soglia(c))} senza volare`)}${c.voli ? voce("Voli totali con Cielo", c.voli) : ""}${c.email ? voce("Email", esc(c.email)) : ""}</dl>
        ${PILOTA ? `<div class="btns"><button class="btn alt" id="modifica">Modifica contatto</button></div>` : ""}
        <div class="field"><label for="sbroker">Broker assegnato</label><select id="sbroker">${opzioni(D.brokers, r.broker)}</select></div>
        <label class="check"><input type="checkbox" id="campione" ${r.campione ? "checked" : ""}> Includi nel campione</label>
        <div class="stack"><h3>Storico</h3><ul class="hist">${r.storia.length ? r.storia.map((s) => `<li><span class="muted">${data(s.quando)}</span><br>${esc(s.cosa)}</li>`).join("") : `<li class="muted">Ancora nessun ricontatto.</li>`}</ul></div>
      </aside><div class="work">${lavoro}</div></div>`);

    dlg.dataset.id = id;
    const su = (sel, ev, fn) => { const el = $(sel, dlg); if (el) el[ev] = fn; };
    const scrivi = (cosa, msg) => { if (cosa) r.storia.unshift({ quando: D.oggi, cosa }); salva(); aggiorna(); apri(id); dlg.scrollTop = 0; toast(salvabile ? msg : msg + ". Il browser non permette di salvare dopo la chiusura."); };
    const errore = (f, t) => { const p = $(".error", f); p.textContent = t; p.hidden = false; };
    const pulisci = { contatto: "", esito: "", risposta: "", minuti: "", motivo: "", scartato: false, esempio: false };

    su("#sbroker", "onchange", (e) => {
      // La firma segue il broker finché il testo non è stato personalizzato.
      r.broker = e.target.value; scrivi("Assegnato a " + r.broker, "Broker aggiornato"); $("#sbroker").focus();
    });
    su("#modifica", "onclick", () => PIL.modulo(id));
    su("#campione", "onchange", (e) => { r.campione = e.target.checked; salva(); aggiorna(); });
    su("#oggetto", "oninput", (e) => { r.oggetto = e.target.value; salva(); });
    su("#testo", "oninput", (e) => { r.testo = e.target.value; salva(); });
    su("#copia", "onclick", () => copia($("#testo"), "Email copiata"));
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
      Object.assign(r, { contatto, esito, risposta, motivo: m, minuti, note: $("#note").value.trim() });
      scrivi(esito + (m ? `: ${m}` : ""), "Esito salvato");
    });
  }

  /* ---------- CSV ---------- */
  function apriCsv() {
    const righe = [["ID", "Cliente", "Segmento", "Priorità", "Broker", "Primo ricontatto", "Verifica dal", "Stato", "Risposta", "Motivo", "Minuti", "Finestra (giorni)", "Risposta utile nella finestra", "Note", "Origine"]];
    D.contatti.filter(FILTRI.Campione).forEach((c) => {
      const r = scheda(c);
      righe.push([c.id, c.nome, c.preventivo ? "Preventivo in sospeso" : "Cliente inattivo", classe(c), r.broker, r.contatto, r.contatto ? verifica(r) : "", nomeStato(r), r.risposta, r.motivo, r.minuti, stato.finestra,
        UTILI.includes(r.esito) && giorni(r.risposta, r.contatto) <= stato.finestra ? "Sì" : "No", r.note, r.esempio ? "Esempio inventato" : PILOTA ? "Pilota" : "Inserito nella demo"]);
    });
    const csv = righe.map((x) => x.map(cellaCsv).join(";")).join("\r\n");
    // Dentro un riquadro (per esempio l'anteprima di Claude) il browser blocca i download: resta la copia.
    const incorniciata = window.self !== window.top;
    mostra(`${testata("Esporta i ricontatti", `${righe.length - 1} contatti del campione`)}<div class="work"><div class="stack">
      <div class="field"><label for="csv">Contenuto del CSV</label><textarea id="csv" readonly>${esc(csv)}</textarea></div>
      <div class="btns">${incorniciata ? "" : `<button class="btn" id="scarica">Scarica CSV</button>`}<button class="btn ${incorniciata ? "" : "alt"}" id="copiacsv">Copia</button></div>
      ${incorniciata ? `<p class="small muted">In questa anteprima il download è bloccato: copia il testo e incollalo in un foglio.</p>` : ""}</div></div>`, true);
    $("#copiacsv").onclick = () => copia($("#csv"), "CSV copiato");
    if (!incorniciata) $("#scarica").onclick = () => scaricaFile("cielo-radar-ricontatti.csv", "\ufeff" + csv, "text/csv;charset=utf-8");
  }

  /* ---------- Feedback e motivi ---------- */
  function torta(m) {
    const tot = D.motivi.reduce((t, k) => t + m[k], 0);
    if (!tot) return `<p class="muted">Ancora nessun motivo registrato. Compaiono qui quando un preventivo non viene confermato.</p>`;
    const C = 2 * Math.PI * 70;
    let da = 0;
    const archi = D.motivi.map((k, i) => {
      if (!m[k]) return "";
      const l = (m[k] / tot) * C, el = `<circle cx="100" cy="100" r="70" fill="none" stroke="var(--s${i + 1})" stroke-width="34" stroke-dasharray="${Math.max(l - 2, 1)} ${C}" stroke-dashoffset="${-da}" transform="rotate(-90 100 100)" data-tip="${esc(k)}: ${m[k]} (${perc(m[k], tot)})"/>`;
      da += l; return el;
    }).join("");
    return `<div class="donut"><svg viewBox="0 0 200 200" role="img" aria-label="Motivi di mancata conferma, valori nella tabella accanto">${archi}<text x="100" y="101" text-anchor="middle" font-size="32" font-weight="700" fill="var(--ink)">${tot}</text><text x="100" y="121" text-anchor="middle" font-size="14" fill="var(--ink2)">risposte</text></svg>
      <table class="nums"><thead><tr><th scope="col">Motivo</th><th scope="col">N.</th><th scope="col">%</th></tr></thead><tbody>${D.motivi.map((k, i) => `<tr><th scope="row"><span class="sw" style="background:var(--s${i + 1})"></span>${esc(k)}</th><td>${m[k]}</td><td>${perc(m[k], tot)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function linea(mesi) {
    const W = innerWidth < 760 ? 340 : 1140, H = 230, l = 28, r = 16, t = 20, b = 30;
    const x = (i) => l + 24 + (i * (W - l - r - 48)) / (mesi.length - 1), y = (v) => t + ((5 - v) * (H - t - b)) / 4;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Voto medio per mese, valori nella tabella sotto">
      ${[1, 2, 3, 4, 5].map((v) => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${l - 10}" y="${y(v) + 4}" text-anchor="end" font-size="13" fill="var(--ink2)">${v}</text>`).join("")}
      <polyline points="${mesi.map((m, i) => (m.n ? `${x(i)},${y(m.voto)}` : "")).join(" ")}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/>
      ${mesi.map((m, i) => `${m.n ? `<circle cx="${x(i)}" cy="${y(m.voto)}" r="5" fill="var(--s1)" stroke="#fff" stroke-width="2"/>` : ""}<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="13" fill="var(--ink2)">${mese(m.mese)}</text>
        <rect x="${x(i) - 25}" y="${t}" width="50" height="${H - t - b}" fill="transparent" data-tip="${mese(m.mese)}: ${m.n ? `${dec(m.voto)} su 5 (${m.n} risposte)` : "nessuna risposta"}"/>`).join("")}
      ${[...new Set([mesi.findIndex((m) => m.n), mesi.findLastIndex((m) => m.n)])].filter((i) => i >= 0).map((i) => `<text x="${x(i)}" y="${y(mesi[i].voto) - 12}" text-anchor="middle" font-size="14" font-weight="600" fill="var(--ink)">${dec(mesi[i].voto)}</text>`).join("")}</svg>`;
  }

  function vistaFeedback() {
    const n = numeri(), liberi = D.voli.filter((v) => !stato.feedback.some((f) => f.volo === v.id));
    const cella = (t, v, s, o) => `<div><span>${t}</span><b>${v}</b><small>${s}</small><small>${o}</small></div>`;
    app.innerHTML = `<div class="wrap"><div class="plain phead" style="margin-bottom:24px"><div><h1>Feedback e motivi</h1><p>Perché i clienti non confermano e come è andato il volo. Le risposte restano in azienda e guidano l'offerta successiva.</p></div>
        <button class="btn" id="questionario" ${PILOTA || liberi.length ? "" : "disabled hidden"}>${PILOTA ? "Registra un questionario" : "Prova il questionario post-volo"}</button></div>
      <div class="strip" role="group" aria-label="I quattro KPI">
        ${cella("Preventivi recuperati", perc(n.prevConfermati, n.prevContattati), `${n.prevConfermati} su ${n.prevContattati} ricontattati`, "Obiettivo da fissare con Cielo")}
        ${cella("Clienti riattivati", n.riattivati, `su ${n.inattContattati} ricontattati`, "Ipotesi: almeno 2")}
        ${cella("Adozione dei broker", perc(n.gestiti, n.segnalati), `${n.gestiti} segnalazioni gestite su ${n.segnalati}`, "Ipotesi: almeno 70%")}
        ${cella("Azioni decise", stato.azioni.length, "a partire dai grafici", "Ipotesi: almeno 2")}</div>
      <div class="grid">
        <section class="panel"><div><h2>Perché non confermano</h2><p class="muted small">${PILOTA ? "Dagli esiti registrati nel Radar" : "Storico simulato più gli esiti registrati nel Radar"}</p></div>${torta(n.motivi)}</section>
        <section class="panel"><div><h2>Soddisfazione per area</h2><p class="muted small">Voto medio da 1 a 5, ${n.n} risposte in sei mesi</p></div>
          ${!n.n ? `<p class="muted">Ancora nessuna risposta. Registra il primo questionario.</p>` : D.aree.map((k, i) => `<div class="hbar"><span>${esc(k)}</span><div class="track" data-tip="${esc(k)}: ${dec(n.aree[i])} su 5"><i style="width:${(n.aree[i] / 5) * 100}%"></i></div><b>${dec(n.aree[i])}</b></div>`).join("")}</section>
        <section class="panel wide"><div><h2>Soddisfazione mese per mese</h2><p class="muted small">Voto complessivo medio da 1 a 5</p></div>${!n.n ? `<p class="muted">Ancora nessuna risposta.</p>` : linea(n.mesi) + `
          <details><summary>Vedi i numeri</summary><table class="nums"><thead><tr><th scope="col">Mese</th><th scope="col">Voto</th><th scope="col">Risposte</th></tr></thead><tbody>${n.mesi.map((m) => `<tr><th scope="row">${mese(m.mese)}</th><td>${m.n ? dec(m.voto) : "–"}</td><td>${m.n}</td></tr>`).join("")}</tbody></table></details>`}</section>
        <section class="panel wide"><div><h2>Cosa cambiamo</h2><p class="muted small">Le azioni che il Marketing decide leggendo i grafici</p></div>
          <ul class="actions">${stato.azioni.length ? stato.azioni.map((a) => `<li>${esc(a.testo)} <span class="small muted">(da ${esc(a.da.toLowerCase())}, ${data(a.data)})</span></li>`).join("") : `<li class="muted">Ancora nessuna azione. Esempio: proporre un aereo più piccolo quando il motivo è il prezzo.</li>`}</ul>
          <form class="addrow" id="fa"><div class="field"><label for="atesto">Nuova azione</label><input type="text" id="atesto" maxlength="160" required></div>
          <div class="field"><label for="ada">Nasce da</label><select id="ada"><option>Motivi</option><option>Feedback</option></select></div><button class="btn">Aggiungi</button></form></section>
      </div></div>${PIEDE}`;
    $("#questionario").onclick = () => questionario(liberi);
    $("#fa").onsubmit = (e) => {
      e.preventDefault();
      const testo = $("#atesto").value.trim();
      if (!testo) return;
      stato.azioni.unshift({ testo, da: $("#ada").value, data: D.oggi });
      salva(); vistaFeedback(); $("#atesto").focus({ preventScroll: true }); toast("Azione aggiunta");
    };
  }

  function questionario(liberi) {
    const voti = (nome, testo) => `<fieldset class="rate"><legend>${testo}</legend>${scelte(nome, ["1", "2", "3", "4", "5"])}</fieldset>`;
    mostra(`${testata("Com'è andato il volo?", PILOTA ? "Riporta le risposte del cliente" : "Il questionario che riceve il cliente")}<div class="work"><form class="stack" id="ff" novalidate>
      <div class="field"><label for="volo">Volo</label>${PILOTA ? `<input type="text" id="volo" maxlength="160" placeholder="Per esempio Milano – Nizza, 12 gennaio">` : `<select id="volo">${liberi.map((v) => `<option value="${v.id}">${esc(v.cliente)}, ${esc(v.tratta)}</option>`).join("")}</select>`}</div>
      <p class="small muted">Da 1 (per niente soddisfatto) a 5 (molto soddisfatto)</p>
      ${voti("voto", "Voto complessivo")}${D.aree.map((x, i) => voti("area" + i, x)).join("")}
      <div class="field"><label for="fcomm">Commento (facoltativo)</label><textarea id="fcomm" maxlength="400"></textarea></div>
      <p class="error" role="alert" hidden></p><div class="btns"><button class="btn">Invia risposte</button></div></form></div>`, true);
    const f = $("#ff");
    f.onchange = () => { $(".error", f).hidden = true; };
    f.onsubmit = (e) => {
      e.preventDefault();
      const v = ["voto", ...D.aree.map((_, i) => "area" + i)].map((x) => +scelto(x, f));
      if (v.includes(0)) { const p = $(".error", f); p.textContent = "Dai un voto a tutte le voci."; p.hidden = false; return; }
      stato.feedback.push({ volo: $("#volo").value.trim(), data: D.oggi, voto: v[0], aree: v.slice(1), commento: $("#fcomm").value.trim() });
      salva(); dlg.close(); vistaFeedback(); toast("Risposte aggiunte ai grafici");
    };
  }

  /* ---------- Info ---------- */
  function vistaInfo() {
    if (PILOTA) { PIL.vistaInfo(PIEDE); return; }
    const r = (a, b, c) => `<tr><th scope="row">${a}</th><td>${b}</td><td class="muted">${c}</td></tr>`;
    app.innerHTML = `<div class="wrap"><div class="plain"><h1>Cosa funziona e cosa è simulato</h1><p>La demo serve a provare il processo, non a gestire clienti veri.</p></div>
      <section class="panel"><table class="info"><thead><tr><th scope="col">Parte</th><th scope="col">Funziona nella demo</th><th scope="col">Simulato o escluso</th></tr></thead><tbody>
        ${r("Lista e alert", "Priorità dei clienti, alert, filtri e follow-up sono calcolati davvero.", "I contatti sono inventati e non c'è collegamento al CRM. L'alert compare qui, non arriva via email.")}
        ${r("Email", "Il broker modifica e copia il testo.", "La bozza parte da un modello fisso. L'invio è manuale.")}
        ${r("Consenso", "Chi non vuole proposte è bloccato.", "È un dato di prova, non una gestione GDPR completa.")}
        ${r("Andamento dei ricontatti", "I KPI si aggiornano con gli esiti e si esportano in CSV.", "Ogni valore viene dalla demo, non da un test con clienti veri.")}
        ${r("Grafici", "Motivi e voti registrati entrano nei grafici.", "Lo storico di partenza è inventato.")}
      </tbody></table></section>
      <section class="panel stack"><h2>Ricomincia da capo</h2><p class="muted">Cancella tutto quello che hai inserito in questo browser.</p><div class="btns"><button class="btn alt" id="azzera">Azzera la demo</button></div></section></div>${PIEDE}`;
    $("#azzera").onclick = () => { stato = vuoto(); D.contatti.forEach((c) => { stato.schede[c.id] = nuovo(c); }); salva(); toast("Demo azzerata"); };
  }

  /* ---------- Navigazione ---------- */
  // Demo e pilota sono la stessa pagina ricaricata: i dati dell'una non entrano mai nell'altra.
  $(PILOTA ? "#vpilota" : "#vdemo").setAttribute("aria-current", "true");
  if (PILOTA) { document.title = "Customer Reactivation Radar – versione pilota"; $("nav a[href='#info']").textContent = "Dati"; }
  // Nell'anteprima di Claude il database non è raggiungibile: il pilota si apre dal link pubblico.
  if (window.self !== window.top) Object.assign($("#vpilota"), { href: "https://golfla25-hash.github.io/cielo-radar/?pilota", target: "_blank", rel: "noopener" });
  const viste = { radar: vistaRadar, test: vistaRadar, feedback: vistaFeedback, info: vistaInfo };
  function vai() {
    if (PILOTA && !PIL.dentro()) return;
    const v = viste[location.hash.slice(1)] ? location.hash.slice(1) : "radar";
    if (dlg.open) dlg.close();
    $$("nav a").forEach((a) => a.hash === "#" + v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    viste[v]();
    if (v === "test") $("#test").scrollIntoView(); else scrollTo(0, 0);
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
  const PIL = PILOTA && window.CIELO_PILOTA({
    app, dlg, $, esc, mostra, testata, toast, scaricaFile, cellaCsv, scelte, nuovo, vuoto, apri, vai,
    get stato() { return stato; }, sostituisci(s) { stato = s; },
    rifai() { PIL.allinea(); if ($("#righe")) vistaRadar(); else if (dlg.open === false) vai(); }
  });
  if (PILOTA) PIL.avvia(); else vai();
})();
