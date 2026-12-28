# Customer Reactivation Radar

Demo cliccabile del Team 3 (corso di Cambiamento Organizzativo) sul caso Cielo Aviation. Aiuta i broker a capire chi ricontattare, partendo da clienti inattivi e preventivi in sospeso, e raccoglie esiti, motivi e feedback.

**Tutti i dati sono simulati.** Clienti, importi e risposte sono inventati. Non inserire mai dati reali: il repository è pubblico.

## Aprire la demo

Scarica il progetto e apri `index.html` con un doppio clic. Non serve installare niente.

## Cosa contiene

| Sezione | Cosa fa |
|---|---|
| Radar | 15 clienti inattivi e 10 preventivi in sospeso in ordine di priorità, con filtri, ricerca e motivo della segnalazione |
| Scheda cliente | Ultimo volo, preventivo, broker, storico, bozza email da modificare e copiare, registrazione dell'esito |
| Test pilota | 18 contatti preselezionati, finestra di osservazione configurabile (7 giorni), KPI ed esportazione CSV |
| Feedback e motivi | I 4 KPI, i motivi di mancata conferma, la soddisfazione post-volo e le azioni decise |
| Info | Cosa funziona e cosa è simulato, e il pulsante per azzerare la demo |

Le modifiche restano nel browser di chi usa la demo. "Carica un esempio" riempie il test con esiti inventati, utili per una presentazione: non sono risultati del pilota.

## Modificare

- `data.js`: contatti, soglie di priorità, motivi, storico simulato, esempio
- `app.js`: regole e schermate
- `style.css`: colori e layout

Il font Montserrat arriva da Google Fonts: senza internet la demo usa quello del computer.
