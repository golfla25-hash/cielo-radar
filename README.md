# Customer Reactivation Radar

Strumento del Team 3 (corso di Cambiamento Organizzativo) sul caso Cielo Aviation. Aiuta i broker a capire chi ricontattare, partendo da clienti inattivi e preventivi in sospeso, e raccoglie esiti, motivi e feedback.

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
| Radar | 15 clienti inattivi e 10 preventivi in sospeso in ordine di priorità, con filtri, ricerca e motivo della segnalazione |
| Scheda cliente | Ultimo volo, preventivo, broker, storico, bozza email da modificare e copiare, registrazione dell'esito |
| Andamento dei ricontatti | Campione di 18 contatti, finestra di osservazione configurabile (7 giorni), KPI ed esportazione CSV |
| Feedback e motivi | I 4 KPI, i motivi di mancata conferma, la soddisfazione post-volo e le azioni decise |
| Info | Cosa funziona e cosa è simulato, e il pulsante per azzerare la demo |

Nella demo "Carica un esempio" riempie l'andamento con esiti inventati, utili per una presentazione: non sono risultati veri.

## Modificare

- `data.js`: contatti, soglie di priorità, motivi, storico simulato, esempio
- `app.js`: regole e schermate, comuni alle due versioni
- `pilota.js`: accesso, lista condivisa e importazione dei contatti
- `style.css`: colori e layout

Il font Montserrat arriva da Google Fonts: senza internet la demo usa quello del computer.
