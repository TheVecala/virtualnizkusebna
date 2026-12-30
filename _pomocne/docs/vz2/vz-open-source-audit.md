# VZ Open Source – A01 | Audit přenositelnosti aplikace

**Auditovaný zdroj** — větev `origin/beta`, commit `b7280ea09752577688ec90c5a433e1a776d31b2b` (po načtení vzdálené větve, lokálně `work`). Cesty vycházejí z kořene repozitáře. Tento commit nedokládá nasazenou verzi.

**Verdikt pro správce — ČÁSTEČNĚ PŘIPRAVENO.** Druhá subdoména může používat stejnou verzi aplikace a jedinou instanci označenou interně jako `beta`. Nepotřebuje protějšek Alfa ani vlastní vývojovou větev. Před otevřením je třeba oddělit konfiguraci, databázi a soubory, ověřit založení správce a odstranit označení původní kapely. Pouhé rozbalení aktualizace je nebezpečné. Přeneslo by současně cestu i platný identifikátor původního úložiště.

**Rozsah důkazů.** Statická kontrola verzovaných souborů, SQL, testovacích příprav a balicího nástroje, vizuální kontrola hlavní grafiky a obrázků návodu. Nebyl spuštěn web, testy aplikace, SQL, nasazení ani síťová kontrola hostingu. **Skutečné schéma ani data produkční databáze nebyly ověřeny.** Níže uvedené provozní kroky jsou návrhem pro pozdější schválení.

## OS01 – Identita kapely | VYŽADUJE ÚPRAVU

[Názvosloví](../nazvoslovi.md) potvrzuje zkratku DK! a historický název „Dušanova zkušebna“. V provozních textech nebyl nalezen celý slovní název „Dušanova kapela“ ani centrální proměnná pro jméno kapely. Texty „Zkušebna DK!“, velká písmena a „Vstup pro kapelu DK!“ jsou zapsané přímo. Inventář 28 výskytů v 16 provozních souborech je reprodukovatelný přes `git grep -nF 'DK!' b7280ea -- . ':(exclude)_pomocne/**'`.

| Kde je označení vidět | Soubor a řádky |
|---|---|
| Přihlášení, titul, start a horní lišta | `php/loginbox4.php` 82, 131 · `index.php` 37, 156, 160 |
| Režim do auta a sdílená navigace | `js/vz2-car-mode.js` 353 · `php/inc/vz2_page_menu.php` 4 |
| Tituly správy a nápovědy | `admin.php` 132 · `admin-help.php` 22 · `help-map.php` 26 |
| Titul a záhlaví jednotlivých stránek | `matice.php` 30, 43 · `nahravky.php` 29, 42 · `navod-playlist.php` 13, 20 · `playlisty.php` 25, 37 · `prehled.php` 25, 43 · `soubory.php` 47, 64 · `srovnavac.php` 30, 42 · `useky.php` 28, 54 |
| Statická údržba | `maintenance.html` 7, 122 |

- Hledání Dušan/Dusan včetně složenin a domény zachytilo provozní hodnoty v `config.php` (také jméno DB účtu) a `config.vz2.php` viz OS02. Osobní příklady jsou v `help/locales/cs.json` 750, 768 a `navod-playlist.php` 40. Nevyžadují skutečné uživatele. V obrázcích `meat/navod-playlist/` jsou také ukázková jména.
- `php/inc/vz2_identity.php` připojuje ikony a manifest. `vz2.webmanifest` uvádí Virtuální zkušebnu / Zkušebnu. Logo, ikony aplikace a favicon v `meat/vz-punk/` i kořenová favicon mají motiv zkušebny bez patrného názvu kapely. CSS odkazuje na grafiku relativně. V CSS, `404.html` ani názvech souborů nebyla zjištěna další vazba. Nebyla provedena úplná kontrola skrytých metadat binárních souborů.
- TXT v `js/vz2-beat-score.js` a `js/vz2-timestamps.js` vychází z názvu skladby či souboru, stažení v `php/ajax/vz2_files.php` z `original_name`. Obsah vložený uživateli může nést libovolné jméno.
- Mimo web jsou zmínky v dokumentaci, návodech nasazení, testech, komentáři migrace 007 a vzoru konfigurace. `_pomocne/sql/reassign_admin_to_dusan.sql` je jednorázový zásah do existujícího obsahu, při nové instalaci jej vynechat.

Pro společný kód stačí neutrální název nebo jedna konfigurovatelná hodnota s bezpečným výstupem do HTML a JS. Statickou údržbu ponechat obecnou. Změna jména nemá vliv na výběr dat.

## OS02 – Domény, URL a cesty | ČÁSTEČNĚ PŘIPRAVENO

- `config.php:10–11` nastavuje `SITE_URL` na `https://zkusebna_beta.dusanovakapela.cz` a `MAIL_FROM` na `automat@dusanovakapela.cz`. `vz2_mixer()` v `php/inc/vz2_catalog.php:78` skládá absolutní URL pro audio. Chybná URL směruje přehrávač na jiný web. U MAIL_FROM nebylo nalezeno další provozní použití.
- `config.vz2.php:11–12` používá `/data/www/18810/dusanovakapela_cz` a jeho podadresář `_vz2_storage`. Veřejný kořen může zůstat společný, pokud skutečně zahrnuje všechny veřejné cesty. Úložiště musí být jiné. PHP používá převážně `__DIR__`, stránky relativní navigaci, manifest `./index.php?v=2` a rozsah `./`. Pro pilot použít vlastní kořen subdomény.
- `php/inc/vz2_share.php` kontroluje volitelný otisk datové sady a pro odchozí cíl shodu klíče a verzi 1. Trojici `VZ2_SHARE_BASE_URL`, `VZ2_SHARE_TARGET_DATASET_KEY`, `VZ2_SHARE_TARGET_VERSION` ponechat nenastavenou. `example.test` je komentář. Odkaz bez otisku může označit lokální ID.
- `index.php`, `help.php`, `admin-help.php`, `php/inc/card_help_assets.php` stahují Tabler Icons 3.19.0 z `https://cdn.jsdelivr.net`. Odkazy W3C v SVG, GitHub v balíčku browser-compat a MSDN v komentáři 404 neurčují umístění aplikace.
- `vz2_ready()` v `php/inc/vz2_core.php`, `auth_device_enabled()`, filtry `vz2_activity.php`, popisky `vz2_activity_summary.php`, `index.php:329`, `js/vz2-activity.js` a ENUM v 002/017 předpokládají `alpha` nebo `beta`. Hodnota `pilot` neprojde. Jeden povolený štítek stačí. Odznaky beta u funkcí nevyžadují druhý server.

## OS03 – Konfigurace | ČÁSTEČNĚ PŘIPRAVENO

| Soubor | Nastavení a dopad aktualizace |
|---|---|
| `config.php` | `DB_HOST/DB_NAME/DB_USER/DB_PASS`, URL, odesílatel, mapa `PRAVA`, `ma_pravo()`, načtení tématu, volitelně konfigurace VZ2 a obnova identity přes `php/auth.php`. Verzovaný soubor obsahuje připojovací údaje. Export jej vynechá. Změny společné logiky ručně porovnat. |
| `config.vz2.php` | `VZ2_ENABLED`, `VZ2_WRITES_ENABLED`, `VZ2_SONG_MAP_V3_WRITES` (nyní vypnuto), `VZ2_ENVIRONMENT`, `VZ2_DATASET_KEY` (8–80 znaků A–Z, a–z, číslice, _ a -), kořeny, ochrana, sdílení, `VZ2_MAX_UPLOAD_BYTES` (512 MiB) a `VZ2_MAX_TRACKS` (20). Export obsahuje aktivní nastavení Bety. |
| `config.theme.php` | `SITE_THEME`, `site_theme()` pro dark/light, export přepisuje i tuto volbu. |
| `_pomocne/config.vz2.example.php` | Výchozí vypnuté zápisy a nepotvrzená ochrana. Obsahuje původní cesty a zástupný klíč, nezahrnuje všechny pozdější volby. Doplnit podle auditované verze. |

Role, vyhrazený login hosta, prostředí, platnost tokenu a texty DK! jsou zčásti či plně v kódu. Bez úpravy balení lze zachovat místní rozdíly řízeným vynecháním souborů při kopírování a ručním sloučením nových voleb. Samotný standardní export toto nezajišťuje.

## OS04 – Databázová struktura | ČÁSTEČNĚ PŘIPRAVENO

Jeden aktuální instalační SQL soubor nebyl nalezen. [schema-draft.sql](schema-draft.sql) a `seznam-zahrani-016-navrh.sql` jsou návrhy. Výchozím zdrojem je [19 číslovaných migrací](../../migrations/). Při statickém porovnání názvů z CREATE TABLE s doslovnými FROM/JOIN/INTO/UPDATE v provozním PHP se množiny shodují pro všech 24 tabulek (20 s prefixem `vz2_` a čtyři pro účty). Kontrola názvů nepokrývá dynamické SQL ani shodu všech sloupců.

| Migrace | Objekty a význam, u doménových tabulek vynechán prefix `vz2_` |
|---|---|
| 001, 007, 008, 017 | `users`, `auth_settings`, jména a generace, `auth_login_attempts`, finalizace loginu, `auth_devices` s FK na users a jedinečnými otisky tokenů |
| 002 | `collection_orders`, `collections`, `recordings`, `audio_files`, `timestamps`, `discussion_threads`, `discussion_posts`, `documents`, `document_versions`, `attachments`, `file_operations`, `file_operation_items`, `activity_log` |
| 003–006, 009–011 | MEDIUMTEXT diskuse, typy dokumentů, archivace, `rehearsal_plays`, párování značek, intervaly, detaily skladeb a výměna audia |
| 012–015 | `best_take_lists`, `best_take_items`, `best_take_song_orders`, `playlists`, `playlist_items` a vazba na zahrání |
| 016, 018, 019 | Změna kontrol a unikátního indexu zahrání, doplnění z existujících začátků, `beat_templates`, metadata a dávky Deníku a souborových operací |

DDL obsahuje primární, běžné i unikátní indexy, cizí klíče, ENUM a CHECK. Například 002 přidává zpětnou vazbu dokumentu na verzi až po vytvoření obou tabulek. 016 nahrazuje `uq_vz2_play_interval` za `uq_vz2_play_start` a upravuje podmínky zdroje a snímku skladby. V migracích nebyly nalezeny definice triggerů, pohledů, uložených rutin ani událostí či prokázaná potřeba jejich importu. Úplnost proti hostingu musí potvrdit srovnání SHOW CREATE TABLE, indexů, vazeb, kontrol a inventáře dalších objektů v information_schema.

Založení bez dat DK je podle SQL možné. Převody 007, 009 a 016 pracují s místními řádky. `_pomocne/tests/vz2_integration.test.js:48–52` zakládá DB a testovací účty, 017 řeší zvlášť `remember.integration.js`. Tyto přípravy nepoužívat jako instalační skript. Změny se evidují soubory v Gitu, návody a manifestem vydání. Automatický správce migrací ani tabulka aplikovaných verzí nebyly nalezeny. Některá DDL nelze opakovat a mohou implicitně potvrdit transakci.

`_pomocne/tools/vz2_preflight.php` ověřuje přesná jména 20 tabulek, InnoDB, části přihlášení, vybrané sloupce a indexy až po 019, výchozí řádky, správce a úložiště. Samostatně zkontrolovat zejména 017 (`auth_devices`), všechna omezení a skutečná oprávnění. Pomocné kontroly jsou v `_pomocne/sql/seznam-zahrani-kontrola.sql` a `song-map-inventory.sql`.

## OS05 – Výchozí data | VYŽADUJE ÚPRAVU

- 001 vloží `auth_settings.id=1`, host vypnutý a hash NULL. 007 doplní generace, 008 po úspěšném zpřísnění username nastaví `username_login_finalized=1`. Pevná jednička v `auth_settings()` a `auth_save_guest()` označuje systémové nastavení.
- 002 vloží do `vz2_collection_orders` řádky `song` a `rehearsal` s kladnou revizí a do `vz2_discussion_threads` jediné globální vlákno `ideas`. Nejsou potřeba ukázkové skladby, nahrávky, playlisty ani šablony. Nebyla nalezena nutnost konkrétního ID uživatele, skladby nebo zkoušky.
- Role `admin` a `muzikant` jsou na osobních účtech. `host` je rezervované jméno bez osobního ID, s vlastním heslem, bez zápisu obsahu a trvalého přihlášení. Zapíná se později ve správě.
- Migrace nevytvoří správce. `admin.php` vyžaduje `auth_require_admin()`. Historický `create_first_admin.php` v checkoutu není. Je třeba doplnit ověřený ruční postup. Správce DB může mimo veřejný web vytvořit první aktivní účet podle `php/auth.php` funkcí `auth_save_member()`, `auth_validate_password()` a `auth_valid_username()`. Použít vlastní jméno, unikátní malé username dle `[a-z0-9][a-z0-9._-]{2,31}` kromě host, roli admin, active 1 a výsledek PHP `password_hash(..., PASSWORD_DEFAULT)`. ID přidělí DB. Ověřit přihlášení, přístup do správy a alespoň jednoho aktivního správce. Žádné sdílené výchozí heslo.

## OS06 – Souborové úložiště | ČÁSTEČNĚ PŘIPRAVENO

Samostatné úložiště je podporováno. **I prázdný katalog volá `vz2_root()`** v `php/inc/vz2_catalog.php:33`. Chybějící kořen nebo nesprávný identifikátor proto zablokuje už první načtení.

1. Správce předem založí vlastní čitelný a zapisovatelný `VZ2_STORAGE_ROOT` mimo adresář aplikace, bez symlinku, a čitelný soubor `.vz2-storage-id` s novým `VZ2_DATASET_KEY`. Nastaví skutečný `VZ2_PUBLIC_ROOT`. V režimu `private` se stromy nesmějí překrývat.
2. Pro `http-denied` musí být úložiště pod veřejným kořenem, s jediným účinným pravidlem `Require all denied` v místním `.htaccess`. Teprve po anonymních kontrolách všech aliasů nastavit `VZ2_STORAGE_HTTP_VERIFIED=true`. `php/inc/vz2_storage.php:13–39` čte deklaraci a pravidla. Funkčnost serveru tím neprokáže.
3. `vz2_path(..., true)` kontroluje cestu, odmítá odkazy a únik z kořene, vytváří chybějící rodiče s 0700. `vz2_upload()` používá `.staging/<klíč>/`, cíle `skladby/<id>-<slug>/` či `zkousky/<id>-<slug>/`, uvnitř `r<id>-<slug>/a<id>-…` a `prilohy/p<id>-…`. Operace používají `.locks/`, úklid zná i `.cache/peaks/`. Ověřit vytvoření, zamykání a odstranění pod účtem PHP.
4. `php/ajax/vz2.php` ověřuje přihlášení a CSRF při POST. `vz2_inspect_upload()` prověřuje média, `vz2_copy_exclusive()` v `vz2_file_io.php` ověřuje obsah a brání přepsání. `vz2_remove()` a `vz2_run_operation()` pracují se záznamy operací, fyzickým unlink a možností opakovat nedokončenou operaci. Výměnu řeší `vz2_audio_replacement.php`. Před mazáním mít obnovitelnou zálohu.
5. `php/ajax/vz2_files.php` vyžaduje login, vybírá audio/přílohu podle místního ID, stavu a případně hashe, podporuje GET, HEAD, Range, stažení a privátní odpověď no-store. Audio archivované skladby může zůstat dostupné historii. Přihlášený host má čtecí přístup. Sdílený disk s Alfou ani Betou není nutný.

## OS07 – Přihlašování a uživatelé | PŘIPRAVENO

Pro dvě HTTPS subdomény s různými fyzickými adresáři a DB lze podle kódu udržovat obě přihlášení současně.

- `php/inc/session.php::app_session_start()` používá `VZ2SID` s otiskem instalační cesty, strict mode, prázdnou Domain (jen daný host), cestu /, HttpOnly, Secure při HTTPS a výchozí SameSite Lax. Značka `vz2_installation` oddělí i relace při společném save_path. Ověřit detekci HTTPS a nastavení PHP.
- `php/inc/remember.php` vydává osobnímu účtu cookie `__Host-vz2-<prostředí>-remember` na 90 dní, Secure, HttpOnly, Lax, bez domény, s cestou /. Stejný název na jiné subdoméně nekoliduje. `auth_devices` ukládá otisky, prostředí, expiraci a vazbu na uživatele. `auth_device_refresh()` obnovuje a otáčí token.
- `php/auth.php` obnovuje identitu, kontroluje stav účtu a generaci, omezuje neúspěšné pokusy přes lokální DB. `admin.php` spravuje členy a hosta, `auth_save_member()` chrání posledního aktivního admina. POST logout v `php/ajax/vz2.php:28–32` odvolá zařízení, ukončí platnost cookie, zapomene identitu a obnoví ID relace. Dopad na druhou subdoménu prověřit podle OS12. Dvě cesty stejného hostitele by pro stejný štítek sdílely remember cookie.

## OS08 – Offline režim a lokální data | PŘIPRAVENO

- Prohlížeč odděluje IndexedDB, localStorage a BroadcastChannel podle originu (schéma, host, port). sessionStorage se dále váže na kartu. Rozdílné subdomény stačí i při stejných názvech klíčů.
- `js/vz2-cache.js`, `js/vz2-downloads.js:4–15` a `js/multitrack.js` používají IndexedDB, zejména `zkusebna-vz2-cache/audio`. Klíč audia zahrnuje prefix `vz2:<dataset>:<prostředí>:`, ID a SHA-256. Prefix slouží i komunikaci mezi kartami. Klíč datové sady je dostupný v klientu, proto jej nepoužívat jako heslo.
- `js/vz2.js`, `vz2-layout.js`, `vz2-player.js` ukládají rozložení, výběr a pozici. Některé preference v `hrani.js` a `vz2-song-map.js` nemají prefix sady. `card-help.js`, `vz2-bar-detail.js` a fronta stahování používají sessionStorage. Registrace service workeru ani použití Cache API nebyly zjištěny. Uložení audia samo nezaručí spuštění celého webu bez sítě.
- `revokeSession()` volá `Vz2Downloads.revoke()`, vymazání kopií přes `clear()` je samostatná akce. Klíč audia neobsahuje uživatele. Na sdíleném zařízení počítat s přetrváním kopií, při předání použít vymazání dat webu. Nepřidělovat původní origin jiné kapele bez řešení starých dat.

## OS09 – Prázdná Zkušebna | ČÁSTEČNĚ PŘIPRAVENO

Předpoklad je úplné schéma, řádky z OS05, přihlášený správce a funkční prázdné úložiště. Tabulka popisuje statické nálezy. Žádný řádek není výsledkem funkčního testu.

| Oblast | Očekávaný stav a místo kontroly |
|---|---|
| Skladby a Zkoušky | `vz2_catalog()` vrací pole a pořadí, `js/vz2.js:1310,1420` nabízí vytvoření první položky. Po založení zvlášť řeší chybějící nahrávky. Ověřit první zápis pořadí obou druhů. |
| Úseky | `useky.php`, `js/vz2-segments.js:192,259,1139` a `vz2-segments-panel.js:65` mají stav bez zdroje, bez výsledků a bez výběru. Editor potřebuje nahrávku. |
| Mixér | `vz2_mixer()` bez ID může vrátit prázdný seznam, `js/vz2.js:290` hlásí nedostupnost vícestopé nahrávky. Konkrétní neexistující ID vrací 404. |
| Looper | `js/vz2.js:527–547` hledá jednostopý cíl a URL souboru, pak otevírá `Vz2Player.openLooper()`. Vyzkoušet i starý odkaz bez platného zdroje. |
| Matice | `matice.php`, `js/vz2-history.js:125` mají větev při chybějících skladbách nebo zkouškách. Buňky vyžadují obě osy. |
| Mapy skladeb / Tabelatura | `js/vz2-song-map.js:217,364,940` rozlišuje nevybranou skladbu, chybějící dokument a prázdné takty. Ověřit první uložení bez šablon. |
| Nápady | `js/vz2-content.js:232,381` počítá s nulou příspěvků. Globální vlákno musí existovat už před prvním příspěvkem. |
| Deník změn | GET log jen pro admina, `js/vz2-activity.js:282` má stav bez změn. Ověřit nulové součty a grafy před prvním zápisem. |
| Administrace | `admin.php` vyžaduje správce, `php/inc/admin_storage.php` používá COUNT a COALESCE pro nulové počty a velikosti. |
| Nápověda | `help.php`, `help-map.php`, `admin-help.php`, `php/inc/card_help.php` a `help/locales/` čerpají místní obsah. Prověřit přístupy dle role a odkazy z karet bez aktuální skladby. |
| Přehled a Hraní | `js/vz2-overview.js:75,92–93`, `js/hrani.js:72,88` mají prázdné seznamy. `hrani.php` a `simple.php` načítají `live.php`. |
| Playlisty a Porovnávač | `js/vz2-playlist-workspace.js:184,213`, `srovnavac.php:61,83` řeší žádný playlist, skladbu či výběr. `nejlepsi.php` přesměruje na porovnávač. Návod je statická ukázka. |
| Nahrávky a Soubory | `nahravky.php`, `js/vz2-recordings-page.js` potřebují pro přehrání výběr, ověřit neaktivní ovládání a prázdný seznam. `soubory.php`, `js/vz2-file-browser.js:46` zobrazují stav bez souborů. |

## OS10 – Nasazování a aktualizace | VYŽADUJE ÚPRAVU

[Pravidla výjimek](../../vyjimky-nasazeni.md) a [návod vydání](../../deploy/current/README.cs.md) popisují aktualizaci společné sady. `node _pomocne/tools/vz2_release.js _pomocne/dist/<novy-adresar> full` připraví `1_soubory/`, podpůrné soubory, seznam odstranění a manifest s commitem, stavem stromu a hashi. **V `2_migrace/` jsou 010–016, 018 a 019. Chybí 001–009 i 017.** Údaj `required_migration: 019` nedokládá provedení starších kroků.

Pro každou kapelu vést vlastní záznam nasazeného commitu, migrací s kontrolními součty, výjimek konfigurace a záloh. Nasazovat stejný ověřený artefakt z čistého stromu. Před kopírováním vyloučit místní konfiguraci dle OS03, zkontrolovat změny voleb a po nasazení zaznamenat skutečné odchylky od manifestu bez zveřejnění tajných hodnot. Seznam odstranění aplikovat jen po kontrole vůči předchozí verzi konkrétního webu. SQL, nástroje, zálohy ani `_pomocne/` nevystavovat na web.

Při další aktualizaci uzavřít jen cílovou nezávislou instalaci, zálohovat DB, konfiguraci i soubory ve shodném okamžiku, provést pouze chybějící migrace a opakovat kontroly OS12. Při chybě ponechat přístup uzavřený a obnovit společně předchozí kód, nastavení, DB a soubory této kapely. Původní Alfa a Beta nad jednou DB nadále vyžadují koordinaci.

## OS11 – Bezpečnost a izolace | NEOVĚŘENO

| Aplikace zajišťuje | Správce musí doložit na hostingu |
|---|---|
| `auth_db()` přes `php/login/connect.php` vybírá jednu DB. Role, vlastnictví, CSRF a kontrola přihlášení platí v jejím rámci. | Vlastní databáze a odlišní DB uživatelé s právy jen na příslušnou DB, zkontrolovat granty oběma směry. Oddělit migrační oprávnění od běžného provozu. |
| `vz2_root()` porovnává cestu a marker s konfigurací. `vz2_path()` omezuje relativní cesty. | Ověřit nepřekrývající se kořeny, práva účtů PHP, FTP, aliasy, zálohy a ochranu konfigurace. Společný uživatel OS může číst oba stromy i při 0700. Zjistit možnost oddělených účtů nebo omezení cest na hostingu. |
| Přístup přes souborový endpoint je autentizovaný. Cookies a lokální data se dělí podle hostitele a originu. | Vynutit HTTPS, vyloučit přímé HTTP čtení, zkontrolovat dočasné adresáře a přístup k relacím. Ověřit dvě přihlášení a oddělená odhlášení. |

**Největší riziko je záměna celé konfigurace.** Původní dvojice cesta a klíč projde kontrolou původního markeru. SQL dotazy nemají filtr kapely a správná vazba DB na marker není kontrolou názvu z téže konfigurace prokázána. Před spuštěním porovnat skutečnou DB, adresář, marker a URL s nezávisle uloženým plánem cíle. Při neshodě nepovolit provoz. Pokud hosting nedokáže omezit přístup procesů mezi weby, zůstává riziko při kompromitaci jednoho z nich. Prověřit platnost verzovaných DB údajů a případné platné tajné údaje bezpečně vyměnit.

## OS12 – Dokumentace a ruční instalace | ČÁSTEČNĚ PŘIPRAVENO

Využít [úložiště](storage.md), [ověření hostingu](hosting-verification.md), [relace](session.md), [přihlašování jménem](../prihlasovani-jmenem.md), [historický přechod účtů](../migrace-osobnich-uctu.md), [postup vydání](../../deploy/current/README.cs.md) a [vzor konfigurace](../../config.vz2.example.php). Dříve doložené HTTP kontroly se vztahují na tehdejší směrování. Pokyny pro sdílenou DB přizpůsobit počtu webů používajících konkrétní databázi.

### Předběžný postup po schválení

1. **Lze nyní** — připravit subdoménu s TLS, vlastní kořen za přístupovou blokací a plán cíle z OS11. Ověřit PHP 8.1+ 64bit, mysqli s get_result, iconv, MariaDB s podporou použitých DDL (005 uvádí 10.6+), InnoDB, utf8mb4, striktní režim a vynucení CHECK. Zjistit kvótu, dočasný prostor, upload_max_filesize, post_max_size a max_file_uploads.
2. **Lze ručně** — vytvořit prázdnou DB a účty s omezenými právy. Vytvořit samostatné úložiště podle OS06. **Nepřehrát původní marker.** `_pomocne/tools/vz2_storage_http_check.js:19–33` generuje vlastní marker a vyžaduje pevnou cestu `_vz2_storage/`, webový `vz2_storage_probe.php:62` také míří do původního umístění. Pro jinou cestu použít CLI variantu sondy s explicitním novým kořenem a odpovídajícími testovacími soubory pouze v novém stromu. HTTP kontrolu provést ručně nebo později upravit nástroj. U http-denied ověřit dostupný kontrolní soubor mimo chráněnou složku a zákaz GET, HEAD i Range pro známé existující sondy přes všechny aliasy. Samotné 404 nestačí. Poté odstranit sondy a diagnostiku, zachovat marker a ochranu.
3. **Lze ručně, nutno ověřit na čisté DB** — ze stejného commitu vzít migrace přímo z repozitáře. Kontrolovat vybranou DB před každou etapou. Provést 001–007, založit správce dle OS05. Dodržet samostatnou bránu 008 až po ověření jmenného loginu na všech webech této DB. Pro zkoušku aktuálního loginu nejprve zajistit 017 po 007 a ostatní závislosti současného kódu. Na uzavřeném pilotu lze připravit 009–019 před finalizací 008 po ověření jejich předpokladů. U 016 zkontrolovat zvlášť ALTER a doplnění zahrání. Při chybě zastavit. Žádná původní data ani testovací účty nepřenášet.
4. **Vyžaduje změnu pro vlastní identitu** — sjednotit označení dle OS01 ve společném vydání. **Lze ručně** připravit balíček a nasadit pouze webové soubory s výjimkami OS10. Nastavit místní konfigurace, vlastní URL a DB, samostatný klíč, `beta`, `VZ2_ENABLED=true`, zápisy obsahu a zápisy map v3 vypnuté. Přístupovou blokaci zachovat i při vypnutých zápisech, přihlášení a správa mohou měnit DB.
5. **Nutno ověřit** — přihlásit správce, dokončit odloženou 008 po splnění její podmínky, ověřit stav loginu a 017. Spustit aktuální preflight nad cílovou konfigurací, uložit výstup neveřejně a zkontrolovat OS04–06. Projít OS09 před vložením obsahu. Zálohovat výchozí stav a ověřit obnovu odděleně.
6. **Nutno ověřit** — za blokací povolit zápisy pouze pilotu. Vyzkoušet prvního muzikanta, vypnutého a případně povoleného hosta, první skladbu a zkoušku, upload jedné i více stop, přehrání, posun, stažení, lokální kopii, přílohu, smazání zkušebního obsahu a Deník. Ověřit nulový počet nedokončených operací.
7. **Podmínka otevření** — ve stejném prohlížeči přihlásit obě instalace, vyzkoušet obnovu trvalého loginu, odhlášení a vymazání lokálních kopií jen u pilotu. Potvrdit zachování druhé relace, rozdílná data a absenci změn původního úložiště. Při nejisté izolaci ponechat pilot zavřený. Po úspěchu odstranit diagnostiku, evidovat verzi a zpřístupnit web kapele.

## Priority, využitelné mechanismy a odhad

Zachovat současný login a správu rolí, ochranu relací, formát lokální cache, kontrolu markeru, souborové API, číslované migrace, preflight i sestavení manifestu. Pro pilot není nutná změna modelu účtů nebo přidávání ID kapely do každé tabulky.

Orientační práce jednoho správce/vývojáře se znalostí projektu v člověkodnech. Bez čekání na poskytovatele, opravy dosud neobjevených chyb a přenosu repertoáru.

| Pořadí nezbytných etap | Výstup | Odhad |
|---|---|---|
| 1. Izolace a nastavení | Ověřené granty, HTTPS, cesty, ochrana souborů, oddělené konfigurace a výjimky aktualizace | 0,5–1 |
| 2. Čistá instalace DB | Ověřená posloupnost migrací včetně 008 a 017, ruční první admin, kontrola schématu a záznam postupu | 1–2 |
| 3. Identita | Neutrální nebo konfigurovatelný název pro společný kód včetně JS a údržby | 0,5–1 |
| 4. Převzetí pilotu | Prázdné stavy, souborové operace, dvojí login, zkouška aktualizace a obnovy | 1–2 |

**Celkem přibližně 3–6 člověkodnů.** Etapy 1, 2 a 4 lze zahájit provozním postupem bez zásahu do aplikace. Etapa 3 řeší viditelnou identitu před předáním kapele.

**Doporučené po pilotu** — oddělit lokální hodnoty od verzované logiky a kontrolovat shodu cíle před vydáním (1–2 dny), automatizovat test čisté DB včetně 017 a porovnání schématu (1–2 dny), doplnit test dvou originů a prázdných stavů (1–2 dny), zobecnit popisky prostředí a osobní příklady (0,5 dne). Změna povolených hodnot ENUM není pro jedinou instanci nutná.

**Otevřené otázky** — skutečný stav a verze obou původních webů a DB, limity a izolace procesů na hostingu, všechny aliasy úložiště, funkčnost pořadí migrací včetně odložené 008, přihlášení prvního správce, prázdné obrazovky, souběh relací, fyzické zápisy a obnova ze zálohy. Uzavřít až protokolem z cílového prostředí.
