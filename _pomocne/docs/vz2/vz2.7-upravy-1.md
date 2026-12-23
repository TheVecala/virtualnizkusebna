# VZ2.7 · Balík následných úprav č. 1

Výchozí stav je `origin/beta` na `1af97f2`. Změny nevyžadují migraci databáze. Nasazení nebylo součástí ověření.

## Nahrávky a horní lišta

- **01 Zkoušky.** Celá nahrávka je nahoře jako sbalená karta se jménem a délkou. Rozbalením se zpřístupní souborové akce včetně nabídky Další podle oprávnění. Karta používá stejnou správu jako ostatní původní soubory. Nemá vlastní přehrávač. Výstřižky si ponechávají svůj přehrávač a detail. Vyhledávání a výběr skladeb řídí také viditelnost celých nahrávek. Časové odkazy na celé nahrávky v indexu otevřou pozastavený Looper.
- **02 Filtr skladeb.** Společný výběr používá ikonu Tabler `ti-filter` a text „Filtr skladeb“. Stejný popisek najdeš i v samostatných výběrech.
- **03 Skladby.** Správu jednotlivých souborů otevřeš rozbalením „Správa nahrávek“ a názvu souboru. Poslech zahrání zůstává dostupný přímo v seznamu. V obou sekcích je pořadí souborů a úprava popisku uvnitř rozbalené karty. Vícestopé soubory a přílohy zůstávají samostatně.
- **05 Horní lišta.** Textový odkaz na Zkušebnu zůstává bez obrázku domečku. Úvodní obrazovka má původní logo.

## Úseky

- **04** Předvolby poslední zkoušky, pěti a deseti zkoušek nabízí pouze prázdný hlavní panel. Po odebrání poslední osy se znovu zobrazí.
- **06** Výběr, přechod z přehrávače, odkaz i hromadné otevření používají osy pod sebou. Barvu a legendu určuje skladba. Rozhraní pro tyto volby nečte staré hodnoty. Uložené filtry výběru zahrání zůstávají zachované.

## Matice

- **07** Zkoušky vlevo a skladby vpravo mají každé vlastní posouvání se stále viditelným záhlavím. Na úzké obrazovce má ovládání filtru v maximalizované hlavičce ikonovou podobu.
- **08** Vše zaškrtne každou položku. Částečný výběr má mezistav a zrušení posledního zaškrtnutí nechá výběr prázdný. Stejné seznamy určují stav polí i řádky a sloupce tabulky. Při otevření sdílené buňky zůstává zachována dočasná výjimka do zavření detailu.
- Index a samostatná stránka sdílejí v daném prohlížeči `localStorage` s klíčem `VZ2.cachePrefix + 'matrix:filters:v1:' + VZ2.userId`. Prefix odděluje datové sady a prostředí. Hodnota `null` zahrne i nově přidané položky, pole ID vyjadřuje konkrétní výběr a prázdné pole žádnou položku. Záznam obsahuje také filtr dostupného audia. Bez úložiště funguje výběr v paměti.
- **09** Prohodit osy je v hlavičce. V indexu je vedle maximalizace a při maximalizaci se přesouvá se stejnou sadou ovládacích prvků. Samostatná stránka má přepínač v záhlaví bez maximalizace.

## 10 · Přehled a přihlášení

`js/vz2-overview.js` načítá `php/ajax/vz2_overview.php` přes GET se stejným původem, s cookies a bez použití mezipaměti. Endpoint volá společné `app_session_start()`, `vz2_ready()` a `vz2_login()`. Hlášku „Přihlaste se znovu.“ vrací `php/inc/vz2_core.php` s HTTP 401, pokud po `auth_refresh_session()` chybí potvrzené přihlášení nebo přípustná role. Obnova používá kontrolu zařízení, platnosti účtu a otisku přihlášení. Host má samostatnou kontrolu.

Na izolované kopii aktuální Bety prošly admin, muzikant i host. Chybějící a neplatná relace bez platného trvalého přihlášení vracejí 401. Samostatný test trvalého přihlášení pokrývá restart Chromium a ztrátu relační cookie přímo před otevřením Přehledu. Platná cookie osobního účtu umožnila přístup i v tomto případě.

V Chromium se podařilo zopakovat hlášku při ztrátě relace. Po načtení katalogu hosta test odebral pouze relační cookie. Katalog zůstal na obrazovce, ale otevření Přehledu vyvolalo 401. Po vrácení platné relace tlačítko Zkusit znovu načetlo data s HTTP 200. Tento scénář nevysvětluje případ, kdy ve stejném okamžiku prokazatelně uspěje jiný chráněný požadavek.

Příčina hlášeného odmítnutí při platné relaci zůstává otevřená. Kontroly autentizace se nemění. Při dalším výskytu je pro rozlišení chyby potřeba čas, prostředí a verze nasazení, role, stav HTTP z Přehledu a souběžného čtení katalogu ve stejné kartě. Stačí uvést přítomnost relační a trvalé cookie u obou požadavků. Nesdílet jejich hodnoty, celé hlavičky, hesla ani tokeny.

## Provedené kontroly

Izolovaná kopie aplikace, PHP, MariaDB 11.8 a Chromium. Všechny níže uvedené sady prošly. Počty zahrnují i společné přípravné kontroly jednotlivých sad.

| Integrační sada | Kontroly |
| --- | ---: |
| `overview` | 40 |
| `remember` | 34 |
| `history` | 27 |
| `matrix-page` | 33 |
| `index-recordings` | 23 |
| `recordings-page` | 30 |
| `segments-picker` | 39 |
| `playlist-picker` | 29 |
| `plays-browser` | 38 |
| `share` | 32 |
| `wave-boundaries` | 17 |

- Testy v prohlížeči pokryly také velký seznam zahrání, správu souborů podle oprávnění, přesun do Looperu, chování malého přehrávače, Mixér, filtry Playlistů a předvolby Úseků v indexu i na samostatné stránce. U celé nahrávky se ve statickém testu ověřilo předání správného ID do Playlistů pomocí náhrady cílové funkce.
- Test `vz2_workspaces.browser.test.js --matrix-layout` otevřel obě karty a prohodil osy v běžném i maximalizovaném režimu při 1440×900, 1024×768, 768×1024, 390×844, 844×390, 667×375, 568×320 a 480×320. Další běhy použily `--mobile-recordings`, `--mobile-scroll` a `--desktop-layout`. Test samostatné Matice ověřil i opětovné načtení částečného a prázdného výběru a tabulku s 2 080 buňkami.
- Prošly kontroly syntaxe změněných PHP a JS, model Úseků, kontrakt historie, filtry Přehledu, kontrola nápovědy a kontrola mezer v diffu.
- Fyzická zařízení, Safari, Firefox a konkrétní server s hlášenou chybou Přehledu nebyly testovány. Simulace HTTPS v testu trvalého přihlášení používá lokální server.

### Samostatné pozorování mimo balík

Na stránce Playlisty může oznámení po dohrání náhledu nebo po chybě audia překrýt tlačítko Zavřít náhled. V testu je třeba nejprve zavřít oznámení. Chování Playlistů se v tomto balíku nemění.
