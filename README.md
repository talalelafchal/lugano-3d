# Lugano in 3D

**[Apri la mappa](https://talalelafchal.github.io/lugano-3d/)**

Mappa 3D navigabile di Lugano con three.js: terreno, foto aeree, edifici, numeri dei mappali, sole e ombre durante la giornata e l'anno. Si apre sul mappale 488 di Pregassona.

## Usarla sul proprio computer

Serve un piccolo server locale, perché i dati non si caricano aprendo il file direttamente:

```bash
python3 -m http.server 8137
```

Poi apri http://localhost:8137

## Fonti

- © swisstopo: swissALTI3D, SWISSIMAGE, swissBUILDINGS3D, swissSURFACE3D
- Ufficio federale di statistica: Registro federale degli edifici e delle abitazioni
- CadastralWebMap, Cantone Ticino: mappali
- Copernicus DEM: rilievi oltre confine, solo per le ombre dei monti
- three.js: licenza MIT, in `lib/`

Mappa illustrativa, senza valore legale. Colori e dettagli di alcune facciate sono indicativi.
