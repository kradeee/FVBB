# Porto Cenere

Sparatutto in prima persona da browser, 3 contro 3, in stanza privata da massimo 6 giocatori. Three.js nel client, server Node autorevole via WebSocket. Tutta la grafica e i suoni sono generati dal codice.

## Modalità

- **Estrazione**: due squadre da 3 su una mappa di 240×240 m con bot. Si aprono casse, si raccoglie bottino, si compra al distributore, si chiama l'elicottero. Conta solo ciò che si porta fuori. A terra si può essere rianimati.
- **Deathmatch a squadre** e **Tutti contro tutti**: arena Molo 7 con rientro automatico. I posti vuoti possono andare ai bot.

## Avvio in locale

    npm install
    npm start

Poi apri http://localhost:3000. Test: `npm test`.

## Pubblicazione

Serve un host che tenga acceso un processo Node e accetti WebSocket. I siti statici e le funzioni serverless non bastano.

- **Render**: New > Blueprint, scegli il repository; `render.yaml` fa il resto. Il piano gratuito si addormenta quando nessuno lo usa e il primo accesso è lento.
- **Altrove**: `Dockerfile` incluso; la porta si imposta con `PORT`.

Usa una sola istanza: le stanze vivono in memoria. Un riavvio del server chiude le partite in corso.

## Struttura

| Cartella | Contenuto |
|---|---|
| `shared/defs.js` | armi, prezzi, tempi: il bilanciamento si tocca qui |
| `shared/map.js` | le due mappe |
| `shared/sim.js` | movimento, armi e collisioni, identici su client e server |
| `server/` | stanze, partita, bot, navigazione |
| `public/` | client Three.js, interfaccia, audio |

Con `?debug` nell'URL il client espone `window.__pc`.
