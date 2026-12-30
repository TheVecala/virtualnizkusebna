# VZ2.7.2 · Etapa 1

## Zadání a výchozí stav

Cílem požadavků 01–09 je oddělit hlavní navigaci od nabídky sekce, zjednodušit výběr nahrávek a udržet přehrávač dostupný při posouvání os. Požadavky 10–16, databáze a ukládání zvukových souborů zůstaly mimo rozsah.

Při převzetí byla čistá větev `work` na `7fb717c` bez upstreamu. Po načtení `origin/beta` začala práce na samostatné větvi `vz2.7.2-1` z `7bd782f0732280d7bad2cbd00f95215442a07f54`. Před každou podetapou byl zkontrolován HEAD. Výslednou revizi obsahující zprávu určí `git log -1 --format=%H -- _pomocne/docs/vz2/vz2.7.2-etapa-1-zprava.md`.

## Průběh a rozhodnutí

- **1A, 01–04, ab75d9c.** Šest hlavních tlačítek tvoří Skladby, Zkoušky, Playlisty, Matice, Úseky a Mixér. Mixér používá původní vstup i návrat. Kompaktní přehled je vedle Nápadů. Odkaz na samostatnou stránku otevírá jinou adresu než přehled uvnitř aplikace. Podmenu se otevírá vlevo, do 640 px překryje hlavní nabídku a nabídne návrat. Escape zavře nejprve podmenu. Tlačítko výsuvného panelu se přesouvá se záhlavím. Trvale zobrazené boční panely zůstaly na místě.
- **1B, 05–06, 82f430f.** Existující odebrání z osy je ve Výběru nahrávek. Zachovává kontrolu rozpracovaných změn a nemění soubor ani značky. Tlačítko + je vedle rozbalovacího tlačítka. Přidává dostupné zdroje podle aktivních filtrů i ze sbalené skupiny. Řádek nahrávky přidá zdroj včetně jeho značek. Původní individuální otevření zůstává. Zahrání se stejným ID nahrávky sdílejí osu. Hromadný výběr nemění přehrávaný zdroj.
- **1C, 07–09, 0d4669e.** [Úseky](../recording-segments.md) v aplikaci a na samostatné stránce používají stejnou šablonu. Po výběru má přehrávač vlastní místo pod seznamem. Na nízkých displejích lze posouvat také obsah přehrávače. Editační řada je oddělená a na úzkých displejích vodorovně posuvná. Hlasitost a ztlumení byly odstraněny pouze z Úseků.
- **1D, od 0d4669e.** Kontrola odhalila nedostatek místa pro název při 320 px a pro záhlaví při 767 × 320 s otevřeným Looperem. Rozvržení nyní rezervuje prostor pro ovládání sekce. Při přidání výstřižku se zachová jeho zařazení v katalogu. Dávka se vykreslí najednou a novější volba ji může zrušit. Doplněna karta nápovědy pro porovnání zahrání.

## Ověření

Testy v Chromiu používaly místní data, simulované API a zkušební audio. Nepoužívaly produkční účty ani databázi.

| Test v `_pomocne/tests` | Výsledek |
| --- | --- |
| `vz2_workspaces.browser.test.js --stage-one` | Prošlo. Podmenu, šest ikon, návrat z Mixéru, přehled, šest kontextových nabídek, sbalená skupina, duplicity, odebrání a opětovné přidání, nepovolené úpravy, formuláře vytvoření, úprav a doplnění konce, požadavek na smazání intervalu. Poloha přehrávače při 1440 × 900, 768 × 1024, 1024 × 768, 320 × 640 a 844 × 390. |
| Stejný soubor s `--embedded-workspaces`, `--mobile-scroll` a `--touch-layout` jednotlivě | Prošlo. Fokus, zavření, změny rozměrů, dotykové posouvání, otočení, souběh s Looperem. |
| `vz2_segments.browser.test.js` | Prošlo. Přehrávání, smyčka, návrat na začátek, změna měřítka, křivky, vícestopé zdroje a poslední z deseti os nad přehrávačem ve třech rozměrech. |
| `vz2_plays_list.browser.test.js` | Prošlo. Filtry, oprávnění, ovládání klávesnicí, IndexedDB a velký seznam. |
| `vz2_segments.test.js`, `vz2_timestamp_model.test.js`, `vz2_timestamp_replacement_playback.test.js` | Prošlo. Projekce značek, shoda PHP a JS, přehrávání po změně délky. |
| Výchozí běh `vz2_workspaces.browser.test.js` | Nedokončen. Po kontrolách navigace a Matice čeká na `#recording-14 .recording-toggle`. Na původním commitu má tato karta pouze `.recording-menu-toggle`. Přepis scénářů pro správu nahrávek je mimo tuto etapu. |

Kontroly syntaxe PHP a JS, kontrola diffu a kontrola 91 kartiček prošly. Ukládání změn a oprávnění proti skutečnému serveru, fyzická zařízení a jiné prohlížeče nebyly ověřeny. Bez nasazení.
