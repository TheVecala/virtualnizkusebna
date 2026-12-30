# VZ2.7.2 – Deník změn, fáze 1

Zadání pro výchozí `origin/vz2.7.2-2a` (`ba9c9466`) zahrnuje kompaktní český deník s detaily (13), serverové vyhledávání a kombinovatelné filtry celé historie (14), seskupení prokazatelných operací (15), přechod na dostupný objekt (16) a výchozí filtr Jen uložené při otevření správy souborů (12.1). Fáze 1 smí měnit pouze čtení a prezentaci deníku. Schéma, zápis, historická data a práva zůstávají stejné.

## D1 – Analýza

Podkladem jsou migrace od `002_vz2.sql`, volání `vz2_log` v `php/inc` a `admin.php`, čtení v `php/ajax/vz2.php` a navigace ve `vz2.js`. Nebyla prohlížena produkční data. Výčet akcí popisuje současné zapisovače, ne všechny možné historické hodnoty.

| Sloupce vz2_activity_log | Využití a omezení |
| --- | --- |
| id, occurred_at | BIGINT UNSIGNED, DATETIME v UTC s přesností na sekundy. Původní dotaz stránkuje po 50 dle id. Chronologii určí čas a při shodě id. Pro hranice dnů použít Europe/Prague jako v Přehledu, dokumentech a Mapě. |
| actor_id, actor_name | Cizí klíč do users a jméno při zápisu. Filtrovat dle ID i po přejmenování, v řádku zachovat původní jméno. |
| environment | alpha nebo beta. Správce dosud vidí obě prostředí společné databáze. |
| action, target_type | Řetězce ASCII s binárním porovnáním, včetně dynamicky složených názvů. Číselník musí snést neznámou kombinaci. |
| target_id, target_title | ID platí jen v rámci typu. Historický popis může být prázdný, názvem vlákna, zkoušky nebo souboru. U collections.reordered znamená 1/2 druh seznamu, u recordings.reordered je to kolekce a u tracks.reordered nahrávka. |
| collection_id_snapshot, collection_title_snapshot | Volitelné, vz2_log je neplní. Nelze se na ně spoléhat při navigaci ani určování typu smazané kolekce. |
| detail | Až 2 000 znaků volného textu, často prázdný. Obsahuje např. původní název, revizi, čas značky, počty, průběh výměny či roli účtu. Zobrazit jako text, nevyvozovat z něj strojově rozdíly ani vazby. |
| operation_id | Volitelný cizí klíč do vz2_file_operations. Unikátní je kombinace s akcí, typem a ID cíle. Jedno nahrání může zapsat vytvoření nahrávky a dokončení, mazání zahrnuje odstranění jednotlivých souborů. Výměna má samostatný záznam. Počet událostí není počet souborů. |

Indexy pokrývají čas, autora, cíl, prostředí a kombinaci s operací. Hledání uvnitř textů může vyžadovat průchod historií. Přístup k GET log vyžaduje obnovenou relaci a auth_is_admin(), položka nabídky ostatních rolí je zamčená.

### Proveditelnost

- Katalog, správa účtů a hosta, soubory, historie hraní, výběr nejlepších zahrání, značky, playlisty, verze dokumentů a diskuse mají odlišné typy událostí. Český slovník musí pokrýt i přesuny, řazení, archivaci a odpojení. Mapa je verzí dokumentu. Obecné collection může označovat skladbu i zkoušku.
- Seskupit lze jen záznamy se společným klíčem operace. Samostatné požadavky jedné fronty ani změna značky a návazné historie tento klíč nesdílejí. Čas a shodný název nejsou důkazem.
- Navigace musí ověřit živý objekt podle typu a ID. Katalog poskytuje skladby, zkoušky a nahrávky, dokumenty a značky vyžadují vazbu na rodiče. Playlist má vlastní stránku s playlist_id. Odstraněné objekty nemají spolehlivý cíl. Zachovat historický text i po přejmenování nebo odstranění.
- Správa souborů má oddělené open a refresh. Výchozí volbu nastavit při otevření, bez zásahu do fronty.

## Průběh implementace

| Etapa | Výsledek |
| --- | --- |
| D1 · `4b32e60` | Inventura zdrojů, významu polí a omezení výše. |
| D2 · `9cd4a75` | Slovník v `php/inc/vz2_activity.php`, společné ikony Vz2Audio, české řádky s detailem a oddíly Dnes, Včera a datum včetně dne v týdnu. |
| D3 · `5bfd65f` | Parametrizované vyhledávání a stránkování na serveru. Sbalitelná nabídka používá společné výběry, počet aktivních filtrů a společné zrušení. |
| D4 · `949ebe8` | Souhrn operace a samostatně stránkované původní záznamy. |
| D5 · `b9e4ac4` | Ověření živých cílů, navigace přímo v aplikaci a návrat přes nabídku Deník změn. |
| D6 · `9473cac` | Přepínač N04 Jen uložené se zapíná při novém otevření. Obnova, změna stavu přenosu a Odebrat vše při otevřeném panelu volbu zachovávají. |
| D7 | Kontroly níže, upřesnění názvů živých kolekcí, ověření práv při návratu, zarovnání řádků, nápověda v panelu a [návrh fáze 2](vz2.7.2-denik-faze-2.md). |

### Čtení a stránkování

GET `php/ajax/vz2.php?action=log` kontroluje přihlášení a roli admin i pro výběry, rozbalení a ověření odkazu. Stejná databáze může obsahovat záznamy alfy i bety. Prostředí zůstává uvedené v detailu.

- `q` vyhledá doslovnou část target_title, actor_name, detail nebo collection_title_snapshot podle kolace databáze. Procento a podtržítko nemají zvláštní význam. Názvy souborů lze najít, pokud byly skutečně zapsány. Například popisek nahrávky může původní jméno souboru nahradit.
- `actor` používá stabilní ID, nabídka ukazuje poslední zapsané jméno a číslo účtu. `object` odpovídá target_type. `category` sdružuje akce podle tabulky níže. `options=1` vrací dostupné volby napříč historií, bez přenosu celé historie.
- `period` má hodnoty today, yesterday, week, month, custom nebo prázdnou hodnotu pro celou historii. Sedm a třicet dní zahrnuje dnešek. Vlastní from a to zahrnují oba vybrané dny. Hranice se převedou z místních půlnocí do UTC, horní mez je začátek následujícího dne bez něj.
- Dotazy kombinují podmínky pomocí AND. Čas a ID sestupně určují pořadí. Další stránka posílá `before` posledního řádku, horní mez ID `snapshot` a výchozí pražský den `day`. ID události cestuje jako desetinný řetězec. Server zjišťuje pokračování 51. řádkem a vydává nejvýše 50. Klient při změně filtrů ruší rozpracované čtení a ignoruje opožděné odpovědi.
- Nejprve se vyberou odpovídající události. Okenní funkce nad ID a časy určí nejnovější řádek a počet pro každé nenulové operation_id a actor_id. NULL má vždy vlastní oddíl podle ID řádku. Až nad výsledkem se použije kurzor. Souhrn leží v den poslední odpovídající změny, i když původní řádky zasáhly více dnů. Rozbalení se stejnými filtry přidá `operation` a `group_actor` a má vlastní kurzor. Souhrn zobrazuje nejnovější událost a počet odpovídajících záznamů.
- Výkon textového hledání a řazení přes okna závisí na objemu historie. Na produkční databázi nebyl měřen.

### Odkazy v detailu

Dostupnost se načte hromadně pro viditelné řádky. Kliknutí ji ověří ještě jednou přes `target` s ID události. Tlačítko je mimo přepínač detailu. Návrat přes nabídku ve stejném dokumentu znovu ověří přístup, obnoví pozici a zachová rozbalení i filtry. Po načtení celé stránky se stav neukládá.

| Zdroj | Cíl |
| --- | --- |
| collection, recordings | Aktivní skladba nebo zkouška, při řazení panel nahrávek. |
| recording, tracks, audio | Živá nahrávka, u stop přes rodiče. Po odstranění samotného zvuku může nahrávka nadále existovat. |
| timestamp, rehearsal_play | Úseky podle značky, případně podle platného začátku zahrání. Spárovaný konec vede na začátek úseku. |
| document | Mapa skladby v Tabelatuře nebo panel textu a zápisu podle skutečného druhu dokumentu. |
| playlist, attachment | Vestavěný pracovní prostor playlistů nebo příloha v nahrávkách. |

Bez jednoznačného cíle zůstává původní informace. Platí to například pro smazané a archivované kolekce, část starších dokumentů, zahrání bez začátku, změnu pořadí celého katalogu, účty a příspěvky bez přímé navigace. Deník nenabízí obnovu objektů.

## Slovník akcí

Za jménem uživatele následuje uvedená formulace a historický název. U aktivní kolekce se „položku“ zpřesní na „skladbu“ nebo „zkoušku“. Pro řazení kolekcí se song a rehearsal zobrazí jako Skladby a Zkoušky. Kód operace a cíle zůstává v detailu. Neznámá akce má text „provedl změnu“, kategorii Ostatní a původní údaje.

| Technický název | České znění | Kategorie | Ikona |
| --- | --- | --- | --- |
| `collection.created` | vytvořil položku | Přidání | `plus` |
| `collection.renamed` | přejmenoval položku na | Úprava | `pencil` |
| `collection.archived` | archivoval skladbu | Odstranění | `trash` |
| `song.details_updated` | upravil údaje skladby | Úprava | `pencil` |
| `rehearsal.description_updated` | upravil popis zkoušky | Úprava | `pencil` |
| `best_takes.saved` | uložil výběr zahrání skladby | Úprava | `pencil` |
| `recording.created` | přidal nahrávku | Přidání | `plus` |
| `recording.moved` | přesunul nahrávku | Úprava | `pencil` |
| `recording.updated` | upravil nahrávku | Úprava | `pencil` |
| `attachment.moved` | přesunul přílohu | Úprava | `pencil` |
| `attachment.updated` | upravil přílohu | Úprava | `pencil` |
| `attachment.removed` | odstranil přílohu | Odstranění | `trash` |
| `audio.renamed` | přejmenoval stopu na | Úprava | `pencil` |
| `audio.removed` | odstranil zvukový soubor | Odstranění | `trash` |
| `audio.replaced` | nahradil zvukový soubor | Nahrání nebo nahrazení | `upload` |
| `upload_recording.completed` | nahrál nahrávku | Nahrání nebo nahrazení | `upload` |
| `upload_attachment.completed` | nahrál přílohu | Nahrání nebo nahrazení | `upload` |
| `remove_audio.completed` | odstranil zvuk nahrávky | Odstranění | `trash` |
| `remove_attachment.completed` | dokončil odstranění přílohy | Odstranění | `trash` |
| `delete_recording.completed` | smazal nahrávku | Odstranění | `trash` |
| `delete_collection.completed` | smazal položku | Odstranění | `trash` |
| `collections.reordered` | změnil pořadí v seznamu | Úprava | `pencil` |
| `recordings.reordered` | změnil pořadí nahrávek v | Úprava | `pencil` |
| `tracks.reordered` | změnil pořadí stop v nahrávce | Úprava | `pencil` |
| `timestamp.created` | přidal značku v nahrávce | Přidání | `plus` |
| `timestamp.updated` | upravil značku v nahrávce | Úprava | `pencil` |
| `timestamp.deleted` | odstranil značku v nahrávce | Odstranění | `trash` |
| `history.created` | přidal zahrání | Přidání | `plus` |
| `history.updated` | upravil zahrání | Úprava | `pencil` |
| `history.reassigned` | změnil přiřazení zahrání | Úprava | `pencil` |
| `history.unassigned` | zrušil přiřazení zahrání | Úprava | `pencil` |
| `history.deleted` | odstranil zahrání | Odstranění | `trash` |
| `document.version_created` | uložil verzi dokumentu | Úprava | `pencil` |
| `discussion.post_created` | přidal příspěvek do diskuse | Přidání | `plus` |
| `discussion.post_updated` | upravil příspěvek v diskusi | Úprava | `pencil` |
| `discussion.post_deleted` | odstranil příspěvek z diskuse | Odstranění | `trash` |
| `playlist.create` | vytvořil playlist | Přidání | `plus` |
| `playlist.save` | uložil playlist | Úprava | `pencil` |
| `playlist.deleted` | odstranil playlist | Odstranění | `trash` |
| `user.created` | vytvořil účet | Přidání | `plus` |
| `user.updated` | upravil účet | Úprava | `pencil` |
| `auth.guest_changed` | změnil nastavení | Ostatní | `adjustments-horizontal` |

## D7 – Ověření

PHP 8.4.27 a MariaDB 11.8.6 v lokálním izolovaném testovacím prostředí. Testovací sada vytváří vlastní dočasný web a databázi s umělými daty. Produkční data, databázová struktura aplikace, zápis událostí a oprávnění zůstaly beze změny.

- `VZ2_TEST_SUITE=activity VZ2_TEST_BROWSER=activity node _pomocne/tests/vz2_integration.test.js` po nastavení PHP_BIN, VZ2_TEST_DB_PORT a PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH pro oddělené prostředí. Prošlo všech 27 kontrol včetně přípravy prostředí. Zahrnují práva, 105 shodných časů, vložení mezi stránkami, kombinaci filtrů, starší texty, neznámou akci, doslovné hledání, neplatné údaje, pražské dny délky 23 i 25 hodin, skupinu 54 záznamů, rozbalení, opožděné čtení, odkazy, zánik cíle, návrat, nápovědu a přepínač po odebrání kopií.
- Chromium s časovým pásmem America/New_York, rozměry 320 × 568, 844 × 390, 768 × 1024 a 1366 × 840. Kontrola přetečení a ruční prohlédnutí snímků. Mobilní a tabletové rozměry byly emulované, fyzická zařízení nebyla testována.
- Prošly `vz2_downloads_panel.browser.test.js`, `vz2_shared_services.browser.test.js` a `vz2_select.browser.test.js`. Ověřeno opakované otevření, obnova, částečné sady, fronta, opakování a zrušení stahování, uvolnění místa, export, vlastní výběry a klávesnice.
- `php _pomocne/tools/check_help.php` ověřil 91 kartiček a 21 JSON souborů bez chyb a upozornění. Prošly syntaxe změněných PHP a JavaScript souborů a kontrola rozdílů Git.

### Dvě dřívější chyby širších testů

Obě se reprodukovaly i v samostatné kopii čistého `ba9c9466`. Původní kontroly zůstaly zachované.

1. Obecná integrační sada po 94 kontrolách skončila v `vz2_timestamps.integration.js:52`. Porovnává odpověď vytvoření obsahující created_timestamp_id s následným čtením bez tohoto pole. V jednorázové testovací kopii s porovnáním dvou čtení před a po simulované chybě auditu prošlo všech 207 kontrol. Jde o diagnostický běh s upraveným testem.
2. `vz2_workspaces.browser.test.js:2843` čeká na `#recording-14 .recording-toggle`, který v dané podobě seznamu není dostupný. Zbytek této sady za místem zastavení nebyl ověřen.

## Návaznost

Rozšíření zápisu, filtrů a zobrazení popisuje [druhá fáze](vz2.7.2-denik-faze-2.md).
Omezení zápisu uvedená výše se vztahují k první fázi.
