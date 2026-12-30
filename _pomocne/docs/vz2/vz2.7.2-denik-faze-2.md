# VZ2.7.2 – Deník změn, fáze 2

Výsledná implementace je popsaná od DZ2.1 níže. Úvodní návrh a odhady slouží jako původní podklad.

Výchozí návrh před schválením druhé fáze. Prioritu má bezpečné zachycení nových údajů. Starší texty zůstanou čitelné bez zpětného doplňování odhadů. Úplné stavy objektů, jejich obnova ani ukládání obsahu dokumentů nejsou součástí návrhu.

## Co odhalila první fáze

Testovací nahrání jedné nahrávky vytvořilo dvě události. Více souborových požadavků přitom může patřit jedné dávce. Verze mapy používá obecný typ dokumentu a po zániku vazby nelze zaručit její rozlišení. Název zkoušky nebo skladby není automaticky součástí událostí jejích nahrávek. Filtr proto může najít jen uložené názvy a popisy.

Odhady níže jsou orientační pro jednoho vývojáře včetně automatických testů. Velikosti udávají přírůstek dat na dotčený záznam před režií úložiště, záloh a indexů. Návrhy sdílejí společná pole a jejich odhady nelze mechanicky sčítat.

| Chybějící údaj a příčina | Minimální změna zápisu či schématu | Práce | Velikost | Starší záznamy |
| --- | --- | --- | --- | --- |
| Struktura detailu. Volný text kombinuje několik údajů, formát se liší mezi akcemi. | Volitelný sloupec metadata_json s verzí formátu a povolenými klíči podle akce. Zachovat stručný detail pro původní čtečku. | 2–3 dny | Přibližně 50–300 B pro krátký objekt | Při NULL nebo neznámé verzi použít původní text. |
| Druh a rodič cíle. collection nerozlišuje skladbu a zkoušku, document zahrnuje i mapu. Při smazání mizí vazba na rodiče. | Při zápisu plnit existující collection_id_snapshot a collection_title_snapshot. Do metadat přidat druh kolekce, druh dokumentu a podle potřeby ID nahrávky i původní jméno souboru. | 2–4 dny | 4 B za ID kolekce, název podle délky v UTF-8 a desítky až stovky B v metadatech | Bez snímku zachovat společné kategorie a odkaz jen podle živé vazby. |
| Identita dávky a skutečný počet souborů. operation_id odkazuje na jeden souborový požadavek a nepokrývá návazné zápisy. | Přidat volitelný batch_id přidělený serverem a vázaný na účet. Předávat jej přes frontu, opakování a dokončení. Uvést počet úspěšných položek odděleně od počtu událostí. | 4–6 dnů | 16 B na binární ID plus malé počty v metadatech. Případný index posoudit až podle měření. | Stávající operation_id ponechat. Bez obou klíčů zobrazovat jednotlivě. |
| Změněné vlastnosti. Revize nebo název neprozradí, co se změnilo. | Při zápisu porovnat povolené vlastnosti a přidat seznam jejich názvů do metadat. Nepřenášet hodnoty hesel, přístupové údaje ani těla příspěvků. | 2–4 dny | Obvykle 30–150 B | Neuvedené změny ponechat neurčené. |
| Přesné místo otevření. Některé akce míří na seznam, vlákno či hranici úseku bez stálé navigační vazby. | Přidat do metadat typ cíle a stabilní ID pro navigaci, např. ID zahrání a počáteční značky. Při čtení ověřit vztah i oprávnění a použít směrování aplikace. Neukládat URL ani tokeny. | 2–4 dny | Přibližně 40–120 B | Použít ověřený cíl fáze 1 nebo ponechat historii bez odkazu. |

## Ověření před případným zavedením

1. Připravit čtení obou formátů a pravidla pro neplatnou či novější verzi metadat.
2. Vyzkoušet přejmenování, přesun, zánik cíle a změnu oprávnění mezi zobrazením a kliknutím.
3. Na umělých dávkách ověřit částečné selhání, opakování bez dvojího započítání, stejné názvy, souběh uživatelů a hranice dnů.
4. Změřit velikost a dobu dotazů na vzorku odpovídajícím provozu. O indexech rozhodnout podle naměřených plánů dotazů.

## DZ2.1 – Schválený kontrakt od 3ce2b7c

V izolované MariaDB ověřeny sloupce z migrace 002 včetně obou nullable snímků.
Inventuru fáze 1 doplňují beat_template.created a beat_template.updated. Centrální
zapisovač zůstává součástí transakce. Migrace 019 přidá volitelný metadata_json
s v=1, batch_id pro prokazatelné dávky a počet potvrzených souborů. Snímek
kolekce popisuje umístění při změně, přesun ponechá i zdroj. Živé cíle se
ověřují při čtení i před přechodem. Staré záznamy se nemění.

- Kolekce, nahrávky, soubory, dokumenty, příspěvky a značky mohou obsahovat
  druh rodiče. Nahrávka má ID a název, dokument druh a číslo verze.
- Úpravy nesou jen povolené názvy skutečně změněných polí. Hodnoty obsahu,
  identity přihlášení, hesla, URL a tokeny se do JSON nekopírují.
- Více stop jedné nahrávky a mazání více souborů mají společnou serverovou
  operaci. Samostatné přesuny bez prokázané vazby se neslučují. Identita
  dávky je oddělená podle účtu a prostředí. Počítají se potvrzené položky
  bez cache, každá jen jednou. Neznámé počty zůstanou neurčené.
- Výběr je společný pro všechny režimy. Seskupuje se až po filtraci.
  Součty jsou nad událostmi před stránkováním. Hranice určuje Europe/Prague.

## DZ2.2 – Zápis a vazby (17–21)

Migrace [019](../../migrations/019_vz2_activity.sql) přidává do vz2_activity_log
metadata_json (TEXT), batch_id (32 hex znaků) a processed_files (nezáporné celé
číslo). Vz2_file_operations dostává stejný batch_id kvůli dokončení a opakování.
Všechny čtyři sloupce připouštějí NULL. Původní třináct sloupců zůstává.
[Postup instalace a návratu](../../deploy/current/README.cs.md) platí společně
pro Alfu a Betu. Bez obou ALTER nelze nový kód spustit.

Příklad rozšíření u nahrávky ve zkoušce

```json
{"v":1,"transaction_id":"9ed407899140d7d148dab024197b02dc","collection_kind":"rehearsal","recording_id":42,"recording_title":"První pokus","changed":["summary"]}
```

- Snímky ID a názvu kolekce jsou ve stávajících sloupcích. Podle druhu události
  mohou následovat song_id a song_title, file, document_kind a revision, případně
  from_id, from_kind a from_title. Přesun se filtruje podle cíle. Zahrání se může
  objevit současně u skladby i zkoušky. Vazby bez podkladů se nedopočítávají.
- Přesný seznam polí pro jednotlivé akce určují VZ2_CHANGE_FIELDS a VZ2_CHANGE_LABELS
  v php/inc/vz2_log.php. U revize evidujeme vznik verze a případnou změnu názvu.
  U seznamů evidujeme změnu seznamu nebo pořadí. Obsah hesla se neporovnává pro
  účely Deníku. Čtenář překládá povolené vlastnosti, klient nedostává surový JSON.
- Běžnou operaci identifikuje serverem vytvořené transaction_id, u souborů
  operation_id. Dávka může zahrnovat více operací. Při více souborech v jednom
  požadavku ji server vytvoří automaticky. Pro frontu více požadavků slouží POST
  prepare_batch s operation a count (2–100). Vrátí batch_id a samostatné request_keys.
  Klient použije pro každou položku její request_key i při opakování. Přidělení
  nových položek platí hodinu ve stejné relaci, pro danou akci, účet a prostředí.
  Již založená operace má identitu v DB. Nové ovládání fronty není součástí UI.
- Počet souborů tvoří dokončené položky uploadu bez cache, potvrzené odstranění
  záznamu souboru a výměna audia. Doprovodné vytvoření nahrávky je další událost
  bez dalšího souboru. Počet se vztahuje jen k záznamům ve filtru. U neúplné
  dávky Deník ukazuje doloženou část. Funkce obnovy z Deníku neexistuje.
- Odkaz se sestavuje podle dnešních vazeb a znovu se kontroluje při kliknutí.
  Příspěvek vede do dostupného kontextu diskuse. Historický název se nemění.

## DZ2.3 až DZ2.5 – Společné čtení (22–24)

Správcovský GET action=log přijímá mode timeline, table, summary nebo charts.
Stejná filtrace předchází seskupení i součtům. Výběr stabilizuje horní hranice ID
a místní den. Časová osa i rozbalení používají kurzor, tabulka offset a povolené
řazení s rozhodujícím ID. Stránka má nejvýše 50 položek. Skupinu reprezentuje
nejnovější odpovídající událost. Uživatel a prostředí jsou součástí klíče skupiny.

Souhrny a grafy používají stejných osm agregačních dotazů nezávisle na počtu
skupin. Uživateli se vrací součty a popisky z posledních odpovídajících snímků.
Události se počítají před seskupením. Nedoložené operace a chybějící údaje
u starší historie se uvádějí zvlášť. UTC hodiny se na serveru převádějí do
Europe/Prague. Do 45 dní se zobrazují dny, do 210 dní týdny od pondělí, dále
měsíce. Nad 3660 dní se nedoplňují prázdné intervaly. V grafu lze použít
příslušný pruh jako filtr. Hodnoty zůstávají čitelné i bez barev.

## DZ2.6 – Audit a praktické kontroly

Výchozí větev vz2.7.2-2a na 3ce2b7c. Místní testy s jednorázovými databázemi
použily PHP 8.4.27, MariaDB 11.8.6, Node 24.19.0 a Chromium 151. Produkční
PHP 8.1.32 a MariaDB 11.4.12 vyžadují ještě kontrolu na kopii prostředí.
Produkční data se nečetla a žádná migrace se na nich nespouštěla.

- Integrační sada prošla 207 kontrolami včetně transakčního návratu při
  chybě zápisu, obnovy souborových operací, přepnutí Alfy a Bety a návratu.
- Samostatné úspěšné sady zahrnují výběr zahrání (23), playlisty (25),
  TV2.5 (26), historii (23) a L01 + U03 (22). Sady sdílejí úvodní kontroly.
- Kontrola nápovědy prošla pro 91 karet, dále prošlo 15 kontrol s --card-help,
  test vyřazených souborů a sestavení balíčku. PHP a JS prošly kontrolou syntaxe.
- Scénář song-details selhal v kontrole společného řádku výběru a tlačítka
  celé obrazovky (vz2_song_details.browser.js, řádek 78). Stejná chyba byla
  reprodukována v samostatném exportu 3ce2b7c. Rozložení této stránky se neměnilo.
- V Deníku byl během auditu opraven sled parametrů při rozbalování skupiny
  s filtrem prostředí. Kontrola zahrnula všech 54 záznamů. Doplněn snímek při
  odstranění značky, změna názvu dokumentu, úplný název na mobilu a porovnání
  pořadí před validačním seřazením ID.
- Před uvolněním projít obě barevná témata na skutečném telefonu a tabletu,
  klepnutí do grafu, čitelnost dlouhých názvů, rozbalení a návrat z odkazu.
  Vyzkoušet kombinaci starého a nového webu na společné testovací DB včetně
  dávky přerušené před dokončením. Prohlížečové testy simulují rozměry.

### Cílená sada Deníku

`VZ2_TEST_BROWSER=activity VZ2_TEST_SUITE=activity node _pomocne/tests/vz2_integration.test.js`
prošla 36 kontrolami. Zahrnuje zápis starým seznamem sloupců, nové a poškozené
záznamy, oprávnění, přesun a zánik cíle, souběžné fronty různých členů, chybu
a opakování položky, multitrack, řazení přes 105 shod, přechody letního času,
shodu souhrnů s grafy a rozložení v šířkách 320 až 1366 px.

Poslední místní měření nad 12 000 syntetickými událostmi s textovým filtrem

| Pohled | Čas HTTP | Velikost JSON po opětovné serializaci |
| --- | ---: | ---: |
| Časová osa | 60 ms | 27 841 B |
| Tabulka | 89 ms | 27 674 B |
| Souhrny | 519 ms | 2 168 B |
| Grafy | 580 ms | 2 168 B |

Výpisy vrátily po 50 řádcích, souhrny všech 12 000 událostí. EXPLAIN
samostatného filtru jednoho dne použil ix_vz2_log_time, range, odhad 24 řádků.
Nový index se nepřidával. Výsledky jednoho běhu nelze přenášet na produkční
objem a rozložení metadat. Při větším provozu znovu změřit zejména textové
hledání a agregaci podle skladeb.
