# VZ2.7 · Fáze 26F · Hlavička Rychlého poslechu

Výchozí větev `work` měla čistý pracovní strom a odpovídala `origin/beta` na `12e30511`. Výsledný commit lze dohledat příkazem `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/bod26f/README.md`.

## Rozvržení a stavy

V dialogu zůstal přístupný název Rychlý poslech. Viditelný nadpis uvolnil místo pro akce Zkouška, Podržet v zařízení a Sdílet v poměru 1 : 2,5 : 1. Křížek vpravo odděluje svislá linka. Ikony mají 26 px, popisky 11–12 px a dotykové plochy alespoň 44 × 44 px. Tenký obrys označuje zaměření klávesnicí.

U uloženého playlistu zůstává výběr zkoušky skrytý jako dosud. Zbývající akce využijí volnou šířku. To je rozdíl proti čtyřprvkové maketě, který zachovává původní dostupnost akcí.

| Stav | Snímek z Chromia | Signalizace |
| --- | --- | --- |
| Neuloženo | [Podržet v zařízení](missing.png) | wifi-off a červená tečka |
| Stahování | [Ukládání…](saving.png) | původní procenta ve stejném prostoru jako ikona |
| Uloženo | [V zařízení](stored.png) | fajfka a zelená tečka |
| Část playlistu | [Mobil](partial-mobile.png) · [desktop](partial-header.png) | wifi-off a dutá červená tečka |
| Chyba | [Zkusit znovu](failed.png) | vykřičník a podrobnosti v popisu tlačítka |
| Dokončený playlist | [V zařízení](complete.png) | fajfka po opakování požadavku |

SVG Tabler wifi-off je v `Vz2Downloads.offlineIconPath`. Používají ho Rychlý poslech, audio a seznam nahrávek. Dialogy správy používají stejný symbol z písma Tabler jako Looper a Mixér. Běžné stažení má dál vlastní ikonu. Původní fronta, výběrový dialog, oprávnění i zdroje přehrávání zůstaly beze změny.

## Ověření

Všechny uvedené testy prošly. Browserové testy jsou v `_pomocne/tests/`.

- `vz2_index_playlists.browser.test.js --car-offline` přenesl testovací WAV přes HTTP z lokálního serveru ve dvou částech. Chromium mezi nimi hlásilo přes XHR 50 %. Test ověřil text, viditelnost ikon, nezměněné souřadnice a velikosti tlačítek, pokračování poslechu, částečné uložení, simulovanou chybu HTTP 503 a úspěšné opakování bez duplicit. Proměnná `CAR_SHOTS` určuje adresář snímků.
- `vz2_workspaces.browser.test.js --listen` ověřil výběr zkoušky, sdílení, odkazy, návrat a přehrávání. Běžný běh `vz2_index_playlists.browser.test.js` ověřil také předání do Looperu.
- `vz2_index_recordings.browser.test.js` ověřil mimo jiné ikonu wifi-off v nabídce záznamu. Prošel také `vz2_listening.browser.test.js`, kontrola syntaxe JS a PHP i načtení českého JSON.

Na snímcích jsou ikony a popisky ve dvou zarovnaných řadách bez přetečení. Ověřené rozměry zahrnují mobil [320 × 680](missing.png), [390 × 844](header-390.png), [568 × 320](header-568.png) a [844 × 390](header-844.png), tablet [820 × 1180](header-820.png) a [1180 × 820](header-1180.png) i [desktop 1440 × 900](header-1440.png).

Testy používaly simulované rozměry, testovací data a lokální síť. Fyzická zařízení, Safari a produkční server nebyly ověřeny. Nadále platí [omezení offline režimu fáze 26E](../bod26e/README.md).
