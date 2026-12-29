# Cielo Radar: Customer Reactivation & Feedback

Strumento del Team 3 (corso di Cambiamento Organizzativo) sul caso Cielo Aviation. Aiuta i broker a capire chi ricontattare, partendo da clienti silenti e preventivi in sospeso, e raccoglie esiti, motivi e feedback.

Ci sono due versioni nella stessa pagina. Si passa dall'una all'altra con il pulsante in alto a destra:

| | Demo | Pilota |
|---|---|---|
| Indirizzo | `index.html` | `index.html?pilota` |
| Dati | Simulati e inventati | Contatti inseriti da Cielo |
| Accesso | Libero | Solo utenti autorizzati, con password |
| Dove si salva | Nel browser di chi la usa | In un database protetto e condiviso tra i broker |

**Non scrivere mai dati reali o password in questi file: il repository è pubblico.** I contatti veri si inseriscono solo dalla pagina del pilota, dopo l'accesso.

## Aprire la demo

Scarica il progetto e apri `index.html` con un doppio clic. Non serve installare niente.

## Cosa contiene

| Sezione | Cosa fa |
|---|---|
| Alert | I clienti silenti sono divisi in priorità alta, media e bassa in base ai voli in un anno, calcolati dallo storico. L'alert parte dopo 1, 3 o 12 mesi senza volare. I preventivi in sospeso hanno regole proprie: l'alert parte dopo 14 giorni senza risposta o se la partenza è entro 14 giorni. Valori provvisori, modificabili dalla pagina |
| Avvisi | Chi supera la soglia compare tra gli avvisi, con il numero in alto nel menu. Nella pilota un controllo automatico rilegge tutti i contatti ogni mattina e può mandare un'email breve ("Cielo Radar: 1 nuovo alert") senza dati dei clienti. Nella demo il controllo si simula |
| Radar | 15 clienti silenti e 10 preventivi in sospeso, i più urgenti in alto, con filtri, ricerca e motivo della segnalazione. "In osservazione" mostra chi non ha ancora superato la soglia |
| Scheda cliente | Ultimo volo, preventivo, broker, storico, bozza email da modificare e copiare, registrazione dell'esito e cosa il cliente ha già detto |
| Andamento dei ricontatti | Risultati su tutti i contatti in lista, finestra di osservazione configurabile (7 giorni), KPI ed esportazione CSV |
| Feedback e motivi | Feedback post-volo (voti da 1 a 10) e motivi dei preventivi non confermati, sugli stessi clienti del Radar: grafici ad anello, elenco dei casi, recuperi, insight e azioni, confronto prima e dopo, CSV |
| Info | Cosa funziona e cosa è simulato, e il pulsante per azzerare la demo |

Nella demo "Carica un esempio" riempie l'andamento con esiti inventati, utili per una presentazione: non sono risultati veri.

## Modificare

- Collegamento al CRM: non c'è ancora. Il database ha già la funzione che riceverà i clienti (`importa_dal_crm` in `avvisi.sql`): bastano un codice cliente e le date dei voli, ultimo volo e priorità si calcolano da soli
- `data.js`: contatti, regole iniziali degli alert, motivi, storico simulato, esempio
- `app.js`: regole e schermate, comuni alle due versioni
- `feedback.js`: pagina Feedback e motivi e suoi collegamenti con il Radar
- `avvisi.js`: avvisi nel sito e simulazione del controllo nella demo
- `avvisi.sql`: controllo automatico nel database della pilota
- `avvisi.ts`: email dei nuovi alert, testo compreso
- `pilota.js`: accesso, lista condivisa e importazione dei contatti
- `style.css`: colori e layout

Il font Montserrat arriva da Google Fonts: senza internet la demo usa quello del computer.
