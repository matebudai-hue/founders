# Alapítók

Telefonos tréningjáték az igazságosságról alkotott ítélet önérdekű torzításáról. A résztvevők először tanácsadóként, a szerepük ismerete nélkül dolgoznak ki nyereségelosztást egy baráti vállalkozásnak. Utána alapítóként, a saját szerepük ismeretében döntenek ugyanarról.

- **Tréneri kezdőlap:** https://matebudai-hue.github.io/founders/?tr
- **Kipróbáló mód** (szerver nélkül, egy böngészőben, próbarésztvevőkkel): https://matebudai-hue.github.io/founders/?demo
- **Résztvevői belépés:** https://matebudai-hue.github.io/founders/ (a kivetített QR-kód ide visz, a kóddal együtt)
- **Egyszemélyes próbajáték:** https://matebudai-hue.github.io/founders/proba/
- **Kivetítő:** a dashboard „Kivetítő megnyitása” gombja (`?p=KÓD`)

A tréneri jog annál a böngészőnél van, amelyikben a foglalkozást létrehozták (anonim Firebase-azonosító, ahogy a Kreditjátékban). Résztvevői fiók nincs.

## Működés

| Fázis | Mi történik |
|---|---|
| F0 | Csatlakozás, automatikus csoportbontás (4–6 fő), kézi igazítás |
| F1 | Egyéni tanácsadói javaslat (D1) + indoklás |
| F2 | Közös tanácsadói javaslat (D2), a jegyző viszi be, a többiek élőben látják |
| F3 | Szereposztás, egyéni alapítói döntés (D3) + indoklás |
| F4 | Saját gyengeség: két gyenge pont |
| F5 | Taggyűlés (D4), a jegyző viszi be |
| F6 | Vakfolt-becslés: tipp a többiekre és magára |
| F7 | Kivezetés: kivetítő nézetek; a saját eredményt a tréner engedi meg a telefonokon |
| F8 | Átvitel: saját helyzet és választott eszköz |
| F9 | Lezárva |

A tréner bármely fázist megnyithatja, visszanyithatja vagy átugorhatja. Bármely beküldést visszaadhat a résztvevőnek vagy maga szerkesztheti, a csoportokat, jegyzőket, szerepeket és az adatsort bármikor módosíthatja. Minden tréneri módosítás naplózódik. Bármely adat kivetíthető névvel vagy név nélkül. Az adatok nem törlődnek automatikusan.

A specifikáció: Google Drive, Alapítók mappa, `Alapítók – fejlesztési specifikáció (v1.1).docx`.

## Felépítés

- `src/engine.js` – számítások (részesedés, kerekítés, elmozdulás, vakfolt-mutatók, csoportbontás)
- `src/logic.js` – állapotkezelés: beküldések befogadása, tréneri műveletek, résztvevői nézetek, export
- `src/participant.js`, `src/trainer.js`, `src/projector.js` – a három felület
- `src/table.js` – az asztal: festett hátterek és filmek (`docs/table/n4`, `n5`, `n6`), fölöttük élő 3D pénzkötegek (three.js)
- `src/cues.js` – tréneri súgó, a kivetítő feladatszövegei és képválasztéka
- `src/bots.js` – próbarésztvevők
- `src/store-demo.js` – kipróbáló mód (localStorage)
- `src/store-firebase.js` – Firestore (a Kreditjáték `kreditjatek-a644e` projektje, külön `founders` gyűjtemény)
- `src/store-local.js` + `local.mjs` – helyi tesztszerver, Firebase nélkül
- `docs/` – a GitHub Pages által kiszolgált, buildelt oldal (`docs/app.js` a build kimenete)
- `firebase/founders.rules` – a Firestore-szabályok blokkja, ezt kell a Kreditjáték szabályai közé illeszteni

Adatmodell: `founders/{kód}` (tréneri állapot, csak a tréner olvassa), `founders/{kód}/players/{id}` (a résztvevő saját beküldései és piszkozatai), `founders/{kód}/views/{id}` (a tréner gépe által írt, résztvevőnkénti nézet). Más résztvevők egyéni adatai így soha nem jutnak le egy telefonra. A beküldéseket a tréner gépe fogadja be, ezért a dashboardnak nyitva kell lennie a foglalkozás alatt.

## Fejlesztés

    npm install
    npm test            # számítási és logikai tesztek
    npm run build       # docs/app.js
    npm run local       # http://localhost:8090/?tr – helyi tárolóval
    python3 test/e2e.py 9 local # teljes végigjátszás próbarésztvevőkkel (fut a local szerver mellett)

## Első beállítás (egyszeri)

1. **GitHub Pages:** Settings → Pages → Source: *Deploy from a branch* → Branch: `main`, mappa: `/docs` → Save.
2. **Firestore-szabályok:** Firebase-konzol → `kreditjatek-a644e` → Firestore Database → Rules. A `firebase/founders.rules` tartalmát illeszd be az utolsó két záró kapcsos zárójel (`}` `}`) elé, majd Publish.
