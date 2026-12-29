# Porto Cenere

Sparatutto in prima persona da browser, 3 contro 3, in stanza privata da massimo 6 giocatori. Three.js nel client, server Node autorevole via WebSocket. I suoni sono generati dal codice, tranne le voci di chi viene colpito, che sono registrazioni; texture, cielo, modelli e voci stanno in `public/assets` (circa 30 MB, scaricati al primo avvio).

## Modalità

- **Estrazione**: due squadre da 3 su una mappa con bot. Si aprono casse, si raccoglie bottino, si compra al distributore, si chiama l'elicottero. Conta solo ciò che si porta fuori. A terra si può essere rianimati.
- **Deathmatch a squadre** e **Tutti contro tutti**: rientro automatico. I posti vuoti possono andare ai bot.

Le mappe si scelgono nella stanza: **Nave mercantile** (112 m, cinque ponti collegati da scale: stive, sala macchine, alloggi, plancia, coperta; per tutte le modalità, predefinita; chi cade in mare è eliminato), **Città fantasma** (104×116 m, per tutte le modalità), **Porto Cenere** (240×240 m, solo Estrazione), **Molo 7** (solo deathmatch).

## Comandi

X (o 4) monta una piastra con un tocco, tenendo premuto continua con le altre; F raccoglie le armi lasciate a terra da chi muore, in tutte le modalità.

Mouse e tastiera, oppure un controller Xbox (o compatibile con la mappatura standard del browser). Dopo averlo collegato basta premere un tasto: funziona anche nei menu. L'elenco completo dei tasti è nella schermata di pausa, insieme a sensibilità e aiuto alla mira.

| Controller | Azione | Controller | Azione |
|---|---|---|---|
| Stick sinistro | muovi | LB | metti una piastra |
| Stick destro | guarda | RB | granata |
| RT / LT | spara / mira | L3 / R3 | corri / segnala |
| A | salta | Croce su | pistola |
| B | accovacciati, in corsa scivola | Croce giù | mappa |
| X | ricarica; vicino a un'arma o a una cassa, raccogli | View | punteggi |
| Y | cambia arma | Menu | pausa |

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
| `shared/map.js` | le tre mappe |
| `shared/ship.js` | pianta della nave: ponti, paratie, scale, luci, arredi |
| `tools/bake-ship.mjs` | ricalcola la luce degli interni della nave: va rilanciato quando cambia la pianta |
| `shared/ghost.js` | collisioni della Città fantasma, ricavate dal modello |
| `public/js/reload.js` | animazioni di ricarica: tempi, mano sinistra, pezzi mobili delle armi |
| `shared/sim.js` | movimento, armi e collisioni, identici su client e server |
| `server/` | stanze, partita, bot, navigazione |
| `public/` | client Three.js, interfaccia, audio |

Con `?debug` nell'URL il client espone `window.__pc`.

## Risorse grafiche

Texture, cielo, arredi, vegetazione e oggetti piccoli vengono da [Poly Haven](https://polyhaven.com) (CC0).

Personaggi, armi, mezzi ed edifici vengono da Sketchfab, scaricati dalla raccolta [Objaverse](https://huggingface.co/datasets/allenai/objaverse), con licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.it): si possono usare e modificare, ma i crediti qui sotto e la pagina `public/crediti.html` devono restare.

**Personaggi**

- [S.W.A.T. Operator](https://sketchfab.com/3d-models/9e82fabf26194896b5ad4a364d864eab) di SpatialNeglect
- [FSB Operator](https://sketchfab.com/3d-models/43a561e941704eefb1ab0614be4f0049) di SpatialNeglect
- [Army soldier Character](https://sketchfab.com/3d-models/cc995450452744ec8f852d8bf5f335d6) di joneborden123
- [Soldier Crouched Alert Anim](https://sketchfab.com/3d-models/9b73b36ba2184bd1bde5b42810752b69) di britdawgmasterfunk
- [Cultist armed](https://sketchfab.com/3d-models/63af0c04ad5d4d6180c15dd0c09d6a3a) di DJMaesen

**Armi**

- [Heckler & Koch USP Pistol](https://sketchfab.com/3d-models/972e3643000246e8959a6df509557bcc) di Urpo
- [AR-15 style rifle](https://sketchfab.com/3d-models/50d33435445e439c95e3b36e9d4bd798) di SpatialNeglect
- [AK-74M Assault Rifle](https://sketchfab.com/3d-models/9084c3bae8224d338103997bc3101480) di FJH
- [Remington 870 Shotgun](https://sketchfab.com/3d-models/6db0ad4764d14eee8f063eea3600071b) di Andrei Milin
- [Sniper](https://sketchfab.com/3d-models/cdefd833b4b5407ba32c53c9e7f50cae) di DJMaesen
- [LMG](https://sketchfab.com/3d-models/8c24d7374ea64bdab1c30f49c69d5ed8) di DJMaesen
- [First Person arms](https://sketchfab.com/3d-models/e3c42c05b22944e5839deb8e003f0987) di DJMaesen

**Ambiente**

- [[FPS MAP] Ghost city](https://sketchfab.com/3d-models/22cc8a89046a42b4b22438b9f7207176) di Rzyas, che include [Burned-out Cars](https://sketchfab.com/3d-models/burned-out-cars-701066df6b914fd08318524c7ccd96a7) e [Graffiti van template](https://sketchfab.com/3d-models/graffiti-van-template-4173eae412ce49d68edaa543dd92b0c2) di Renafox
- [Freight shipping container - Rusted](https://sketchfab.com/3d-models/2b787d1a02174d0bbca9eac34eb3a486) di Sousinho
- [Burned-out Cars](https://sketchfab.com/3d-models/701066df6b914fd08318524c7ccd96a7) di Renafox
- [M725 Military Ambulance](https://sketchfab.com/3d-models/fbeafdb305114e4eb331d1b69d5fe094) di Renafox
- [Ural 4320](https://sketchfab.com/3d-models/f953c51a5dbc4a15949f4dcc0905c4e8) di Brout
- [Military Truck](https://sketchfab.com/3d-models/d3a85af5faef4fddb217b3fce073614c) di Raphael Escamilla
- [Fences, Concretes, Metal, Desert, Old, Pack](https://sketchfab.com/3d-models/0cbf546419cf499cbabfee3af0916215) di YadroGames
- [Railway tank](https://sketchfab.com/3d-models/c87b96181fd249ae8de1ac14575ec475) di Dmitriev Nikita
- [Watch tower](https://sketchfab.com/3d-models/042f327a0f4c4fc9bf458903666bb257) di _SeF_
- [Chemical tank](https://sketchfab.com/3d-models/63c001e74ff5402fbcf1338479c9c0c5) di Mkc
- [LOW POLY - SOVIET  APARTMENT BUILDING 8K](https://sketchfab.com/3d-models/05229ac1d1f94e6c8cacaad91110c602) di Colin.Greenall
- [Old Industrial Building](https://sketchfab.com/3d-models/0dafa7aaadfd4666bb4a32776c84b14e) di Hrvoje Wächter
- [Cargo ship](https://sketchfab.com/3d-models/b7c97df584824ca682d26daabf401f87) di hungry_drifter
- [Russian Transport Heli](https://sketchfab.com/3d-models/ab981d28f7124a489cd1b1992b2e467b) di SpatialNeglect
- [CAT G3512B Gas Petroleum Engine](https://sketchfab.com/3d-models/dc4a1cfb098448c0bcffa778a423efe5) di flatform
- [Turbine Dynamo](https://sketchfab.com/3d-models/9516f30128144715b34423902040619e) di al0sral0
- [Control Panel](https://sketchfab.com/3d-models/c0970b731fea45ec97f403a969988904) di HPrendering
- [Control Panel](https://sketchfab.com/3d-models/b9e315202e8142f9ae4bfaf18665f588) di boriseviav
- [Military Bunk Bed](https://sketchfab.com/3d-models/03fa59009cb344ee9241128bad9bba13) di KurtSteiner
- [Bunker Door](https://sketchfab.com/3d-models/153c7436da9b47e59f7539c1c54104f1) di Skotcher
- [Fire Extinguisher](https://sketchfab.com/3d-models/5676b179b3b744c0aaae53a3dcea2300) di loichuet1
- [Freebie - Game Art: Vintage Fuse Box](https://sketchfab.com/3d-models/4109ae3e180d4ed8b3427fe6a97d58b6) di filip.alecsandru
- [Locker](https://sketchfab.com/3d-models/41f55ae53fca41c3b861cebe5244b5dd) di neverfollow81
- [Bulkhead Lamp (Game Ready)](https://sketchfab.com/3d-models/c7ecba33758a46c78537c1c9e6161aeb) di umut2010
- [porthole](https://sketchfab.com/3d-models/d846d2f02d70495e9d7e2beb3841d8d2) di 1008546
- [Assault Boat](https://sketchfab.com/3d-models/0d4fca4f2e014cd7b6aefd4653b1508c) di tnnv
- [Gas Stove](https://sketchfab.com/3d-models/056ccf898f9e49acb6e3e370deabf184) di longtail
- [Dirty Toilet](https://sketchfab.com/3d-models/389d5427a1f344c4aa4883ec5a6aaf05) di shedmon
- [Workbench](https://sketchfab.com/3d-models/9634d6a81a494925a909512c8048f446) di jjchalupnik
- [Old Industrial Pipe Pack (PBR)](https://sketchfab.com/3d-models/a10a6011334e4d11a7023d67705ac1d4) di SLASH-RENDAR

I due operatori di SpatialNeglect usano a loro volta elementi di ErhanMatur, Bzovius, SrGeneroso, shedmon, Albin e Mayess. Modifiche: scala, posa, riduzione dei poligoni e delle texture, unione dei materiali; tolti gli accessori non usati, il marchio dai container e le armi incluse nei personaggi.

**Voci** (tagliate, convertite in mono e unite in un solo file)

- [11 male human pain/death sounds](https://opengameart.org/content/11-male-human-paindeath-sounds) di Michel Baradari, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- "Helmut Scream" di creativeheroes ([freesound 84353](https://freesound.org/s/84353/)), CC BY 3.0, dalla raccolta [Aargh! (male screams)](https://opengameart.org/content/aargh-male-screams) di congusbongus; altre grida della raccolta di JohnsonBrandEditing, CC0
- [Grunts of male death and pain](https://opengameart.org/content/grunts-male-death-and-pain) di thebardofblasphemy e [Pain sounds by EmoPreben](https://opengameart.org/content/pain-sounds-by-emopreben), CC0

## Prestazioni

La qualità iniziale è Media. Se il gioco va a scatti riduce da solo la risoluzione e poi la qualità; si può anche scegliere Bassa nella schermata di pausa. I valori per livello sono in `QL`, in `public/js/main.js`.
