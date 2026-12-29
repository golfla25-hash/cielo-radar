/* Invia l'email dei nuovi alert: solo quanti sono e il link, nessun dato dei clienti. Gira su Supabase (Edge Function "avvisi") e la chiama il controllo automatico.
   La chiave del servizio email sta nei segreti di Supabase, mai in questo file. */
const BASE = Deno.env.get("SUPABASE_URL")!, SERVIZIO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LINK = "https://golfla25-hash.github.io/cielo-radar/?pilota#avvisi";

async function db(funzione: string, corpo: unknown) {
  const r = await fetch(`${BASE}/rest/v1/rpc/${funzione}`, {
    method: "POST", headers: { apikey: SERVIZIO, Authorization: `Bearer ${SERVIZIO}`, "Content-Type": "application/json" }, body: JSON.stringify(corpo)
  });
  if (!r.ok) throw Object.assign(new Error(`${funzione}: ${r.status}`), { stato: r.status });
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// Testo dell'avviso: si cambia qui.
function email(n: number) {
  const titolo = `Cielo Radar: ${n === 1 ? "1 nuovo alert" : `${n} nuovi alert`}`;
  return { titolo, testo: `${titolo}\n\nAprilo qui: ${LINK}\n` };
}

Deno.serve(async (req) => {
  const esci = (stato: number, esito: string) => Response.json({ esito }, { status: stato });
  if (req.method !== "POST") return esci(405, "metodo non ammesso");
  let dati: { destinatari: string[]; ids: number[] };
  try { dati = await db("avvisi_da_inviare", { chiave: req.headers.get("x-chiave") || "" }); }
  catch (e) { return esci((e as { stato?: number }).stato === 403 ? 403 : 500, "non autorizzato"); }
  const { destinatari, ids } = dati;
  if (!ids.length || !destinatari.length) return esci(200, "niente da inviare");

  const chiave = Deno.env.get("RESEND_API_KEY");
  if (!chiave) { await db("avvisi_inviati", { ids: [], stato: "da attivare" }); return esci(200, "servizio email da attivare"); }
  const { titolo, testo } = email(ids.length);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    // La stessa richiesta ripetuta non genera una seconda email.
    headers: { Authorization: `Bearer ${chiave}`, "Content-Type": "application/json", "Idempotency-Key": `avvisi-${ids.length}-${Math.max(...ids)}` },
    body: JSON.stringify({ from: Deno.env.get("MITTENTE") || "Cielo Radar <onboarding@resend.dev>", to: destinatari, subject: titolo, text: testo })
  });
  if (!r.ok) { console.error("Resend", r.status, await r.text()); await db("avvisi_inviati", { ids: [], stato: "errore" }); return esci(502, "invio non riuscito"); }
  await db("avvisi_inviati", { ids, stato: "attiva" });
  return esci(200, "inviata");
});
