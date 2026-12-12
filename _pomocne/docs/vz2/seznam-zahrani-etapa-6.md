# Seznam zahrání – etapa 6

Výchozí revize `6aed8914f4e1c1942d86640c3d2afc5744dfe297` byla při zahájení aktuálním `origin/beta` a obsahovala dokončené samostatné Úseky. Větev `etapa-6` vznikla v čistém odděleném worktree. Předchozí rozpracování na větvi `work` vycházelo z etapy 4. Jeho rozdíl šel přímo přenést na etapu 5. Posouzení zachovalo sdílené šablony, routu přihlášení, stávající SQL, načítání stručného výpisu a rozhraní hostitele. Samostatnou stránku doplnily chybějící adaptér, styly, nápověda a testy. Původní pracovní kopie zůstala zachována. Výslednou revizí je commit obsahující tento dokument.

## Inventář a funkční shoda

| Funkce dosavadní Matice | Samostatná stránka a sdílení |
| --- | --- |
| Pořadí skladeb a zkoušek, počty, více zahrání v buňce, transpozice, výběr více skladeb či zkoušek, filtr s dostupným audiem | Sdílený kontrolér staví mřížku nad původní historií, se stejnými počty a pravidly filtru. Zachovává vodorovný i svislý posun při změně dat. |
| Detail buňky a jednotlivých pokusů, značky a popisy, smazané audio v historii | Jedna buňka používá plochý `Vz2PlaysList`. Vymezení detailu vychází z historie a identity `play:<id>`. Rozbalený detail běžné položky načítá popisy, poznámky a stav zdrojů až na vyžádání. |
| Původní i náhradní audio, položky s více stopami, oprávnění | Samostatná stránka přehrává dostupný výstřižek nebo vymezený úsek originálu přes sdílený přehrávač. Vícestopé vazby vede do existujícího Mixéru. Index používá svůj dosavadní detail a přehrávání. |
| Připojit, změnit nebo odpojit výstřižek, odebrat přiřazení, přidat existující úsek či soubor a zobrazit seznam nezařazených položek | Oba hostitelé sdílejí dialogy a existující zápis historie. Po úspěchu se obnoví mřížka a zneplatní projekce. Zápisy používají revize a oprávnění, nikoliv vlastní cestu vytvořenou pro samostatnou stránku. |
| Přepínání workspace a maximalizace s otevřeným Looperem | Jde o funkce hostitelského indexu. Samostatná stránka používá dostupnou výšku okna pro mřížku. Index zachovává přepínání, maximalizaci i stav otevřeného Looperu. |
| Nejlepší zahrání | Samostatný vstup Nejlepší zahrání používá stejná uložená ID a stejný výběr evidovaných zahrání. Integrace Matice nezasahuje do jeho výpočtu ani uložených výběrů. |

## Oddělení od indexu a rozhraní modulů

- [Šablona mřížky](../../../php/inc/vz2_history_view.php), [dialogy](../../../php/inc/vz2_history_dialogs.php) a [ikony](../../../php/inc/vz2_history_icons.php) se vykreslují na obou stránkách. [Kontrolér historie](../../../js/vz2-history.js) má jeden stav mřížky, filtrů a editoru vazeb. U indexu dostane aktuální workspace, formát času, obnovu timestampů a otevření Mixéru přes stávající `Vz2Layout`, `Vz2Timestamps` a `Vz2App`.
- [Adaptér samostatné Matice](../../../js/vz2-matrix-page.js) poskytuje rozhraní `VZ2_HISTORY_HOST` s `active`, `clock`, `renderCell`, `closeCell`, `invalidatePlays` a `openMixer`. Zpracovává detail buňky, přehrávač a navigaci. Spolu s [vstupní PHP stránkou](../../../matice.php) načítá historii, cache, stahování, společné barvy, Seznam zahrání a přehrávací frontu. Inicializace indexu, jeho katalogového rozhraní, Looperu ani Mixéru není závislostí samostatné stránky.
- Autorizovaný výpis `php/ajax/vz2_history.php?view=matrix` vynechává obsah popisů a poznámek z úvodní odpovědi. Autoritativní výpočet používá stávající `vz2_counted_play_sql`, který vylučuje nepřiřazené a otevřené pokusy, včetně otevřených pokusů s výstřižkem. Index si ponechává úplný formát výpisu. Kompaktní výpis má stejné sady ID, katalogové pořadí a oprávnění.
- Společný seznam používá kontext `matrix`, dvojici ID a průnik s identitami, které patří do buňky podle historie. Globální ovladače jsou skryté. V jednom čase existuje jedna instance seznamu. Po zavření se uvolní řádky, sledování dostupnosti, detailové požadavky, audio a případné místní URL. Už načtená projekce i její probíhající načítání jsou sdílené mezi buňkami. Změny dat ji zneplatní a opakovaný přechod ji znovu nestahuje bez změny stavu.
- Přehrávání používá [Vz2PlayPreview](../../../js/vz2-play-preview.js) a `Vz2PlaylistQueue`. Při každém novém výběru se ověří serverové oprávnění, členství položky v aktuální buňce a dostupný zdroj. Stažené audio může pomoci při síťovém výpadku. Výslovné zamítnutí zakáže použití kopie pro danou volbu. Druhý výběr uvolní předchozí zdroj.
- Čistě vícestopé vazby zůstávají pod společným seznamem s místní dostupností a odkazem do indexu, který předává konkrétní nahrávku, kolekci, `view=mixer` a čas. Popis a poznámky čistě vícestopé vazby se načtou po rozbalení přes stávající endpoint timestampů. Mono výsledek propojené vícestopé nahrávky se započte jednou a je běžným řádkem, jehož nabídka může také otevřít Mixér.
- Akce **Otevřít v Úsecích** předá `recording_id`, identifikátor `segment_id=t<ID>` a `time_ms` z povoleného originálu. Přímý odkaz otevře přesnou značku pozastavenou. Stávající `entries[].history_play_id` a `vz2:timestamps-saved` zůstávají součástí načítání a ukládání v Úsecích. Změnu času nebo zdroje poskytuje stávající API historie a projekce při obnovení dat.

## Geometrie dosavadní Matice

Na referenční revizi byla Matice mezi souřadnicemi y=46 a y=924, zatímco spodní okraj přehrávače byl y=994. Starý test požadoval, aby horní hrana Matice byla pod spodním okrajem přehrávače. Index však používá výchozí `data-player-position=bottom`. V tomto stavu patří Matice nad přehrávač. Test nyní aktivně ověřuje obě podporované polohy, nepřekrývání, hranici okna a umístění vedle katalogu. Navazující testy detailu, přehrávání, úprav a maximálního zobrazení prošly. Produkční geometrie kvůli této chybě testu změnu nepotřebovala.

## Testovací prostředí a opakování

Izolovaná databáze MariaDB 11.4.12 s InnoDB, 64bitové PHP 8.1.2-1ubuntu2.29 a Chromium 151.0.7922.173. Testy používají skutečná PHP API a fyzické WAV soubory v dočasné instalaci. Při výběru portu potvrď, že jde o samostatnou lokální testovací databázi.

```sh
export PHP_BIN=/cesta/k/php8.1
export VZ2_TEST_DB_PORT=13306
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/cesta/k/chromiu
VZ2_TEST_SUITE=matrix-page VZ2_MATRIX_SCREENSHOTS="$PWD/_pomocne/.runtime/matice-6" \
  node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=history VZ2_TEST_BROWSER=history node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=segments-picker node _pomocne/tests/vz2_integration.test.js
```

Snímky se ukládají do ignorovaného adresáře `_pomocne/.runtime/matice-6/`. Pokrývají desktop, transpozici, buňku s mono i vícestopými vazbami, více zahrání, rozbalený detail, historii bez audia a mobil.

## Výsledky ověření

| Běh na PHP 8.1 | Výsledek |
| --- | --- |
| `matrix-page` | 33 kontrol. Funkční shoda výpočtu počtů, výběr běžných zahrání, vícestopé vazby a jejich detaily, historie bez audia a vynechání otevřených či nepřiřazených položek. Ověřeno přesné ohraničení přehrávání i výstřižek, místní blob, reakce na ztrátu souboru, aktualizace vazeb a počtů, stabilní identita, přechod do Úseků a spuštění správné nahrávky v Mixéru. Součástí jsou role, filtrování dotykem, klávesnice, návrat fokusu, chyby sítě a souběh požadavků při změně buňky. |
| `history`, prohlížeč | 27 kontrol původní Matice v indexu včetně obou pozic Looperu, maximalizace, zachování aktivního přehrávání, úprav a přechodu mezi pracovními plochami. |
| `segments-picker` | 34 kontrol klíčových scénářů etapy 5, nově na PHP 8.1. Ověřen originál, náhradní výstřižek, přesné časy, práva, zápis a offline režim. |
| Ostatní HTTP a prohlížečové regrese | Obecné HTTP 204, společný API a seznam 38, Nahrávky 29, Playlisty 33 a výběr Playlistů 29, Nejlepší zahrání 23, stabilní identita zahrání 24. |

### Výkon

Testovací mřížka má 2 080 buněk, včetně dlouhých názvů a časových značek. Úvodní historie měla 46 439 B JSON. Samostatná stránka při inicializaci nepožádala o projekci zahrání, audio, waveform ani detail. Projekce pro první běžnou buňku měla 41 359 B JSON. Při zavření první a otevření druhé buňky ještě před odpovědí vznikl stále jediný požadavek na společnou projekci. Při zavření nezůstaly DOM řádky, vložené audio ani aktivní detailový požadavek. Změny vazeb obnoví aktuální projekci. Test sleduje počet instancí, prvků a požadavků. Neměří dlouhodobý růst paměti po garbage collection.

Při emulaci 180 ms latence a přenosu 190 KiB/s dolů a 80 KiB/s nahoru se mřížka zobrazila přibližně za 3,3 s. Při rychlém přechodu mezi buňkami se první řádek cílové buňky zobrazil přibližně za 0,5 s od prvního otevření. Bez omezení byl čas zobrazení mřížky v opakovaných lokálních bězích přibližně 0,5–0,8 s včetně načtení stránky. Jde o výsledek izolované fixture v Chromiu. Časy konkrétního hostingu ověří etapa 7.

### Změněné soubory

| Oblast | Soubory |
| --- | --- |
| Stránka a navigace | `matice.php`, `index.php`, `php/auth.php`, `php/loginbox4.php`, `php/inc/vz2_page_links.php` |
| Společné šablony a styly | `php/inc/vz2_history_view.php`, `php/inc/vz2_history_dialogs.php`, `php/inc/vz2_history_icons.php`, `css/vz2-matrix-page.css` |
| Kontrolér, hostitel a přehrávání | `js/vz2-history.js`, `js/vz2-matrix-page.js`, `js/vz2-play-preview.js`, `js/vz2-downloads.js` |
| Historie | `php/ajax/vz2_history.php`, `php/inc/vz2_history.php` |
| Testy | `_pomocne/tests/vz2_integration.test.js`, `_pomocne/tests/vz2_plays.integration.js`, `_pomocne/tests/vz2_history.browser.js`, `_pomocne/tests/vz2_matrix_page.browser.js` |
| Nápověda, evidence, dokumentace | `help.php`, `help/locales/cs.json`, `_pomocne/chyby-pro-dota.md`, `_pomocne/docs/vz2/rehearsal-history.md`, tento report |

## Návaznost na etapu 7

PHP 8.1 je ověřeno na lokálním sestavení řady 8.1, včetně hlavních scénářů etapy 5. Zbývá přesná verze hostingu PHP 8.1.32 s jeho provozní konfigurací, skutečná síť a hosting a ověření v Safari. Pro offline scénáře je v Chromiu ověřen místní zdroj a výpadek po načtení seznamu. Studený start bez spojení stále vyžaduje samostatné provozní ověření podle schopností aplikace. Integrace indexu může později využít stejné šablony, historii a `Vz2PlaysList` s adaptérem společného Looperu. Databázové schéma a migrace nevyžadují pro tuto etapu žádnou změnu.
