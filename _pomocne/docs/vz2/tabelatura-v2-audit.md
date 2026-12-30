# Audit Tabelatury V1 a V2

> **Aktualizace TV2.1** — Původní audit popisuje stav při T01–T02. Závazný návrh
> a přesný formát nyní uvádí [Tabelatura V2](tabelatura-v2.md). Nahrazuje návrhy
> a otevřené otázky v oddílech 5–8. Ve schématu 3 je detail V2 v katalogu,
> takt na něj odkazuje ID. Poznámky patří pouze do původního textu V1.
> V2 se rozlišuje podle identity. Původní SQL inventura textových výskytů
> nepočítá odkazy V2 jako text.

**Rozhodnutí k posouzení** — Doporučuji variantu B. Nové detaily vytvářet jako V2, původní texty ponechat čitelné i editovatelné a převádět je pouze po kontrole uživatelem. Historické revize zachovat. T01 a T02 poskytují užitečný editor úderů, ale z jeho mřížky nelze rekonstruovat celý původní dokument. Počty ani povahu výjimek v produkci zatím neznáme.

**Ověřený základ** — Původní čistá lokální větev `work` bez upstreamu na `7fb717c` byla po načtení vzdálených větví posunuta přímo vpřed přes `origin/beta` (`7bd782f`) na uživatelem potvrzený `44f033a9975a996d596d752632ccd9c251829340` (`origin/vz2.7.2-2a`, T01–T02). Před auditem této verze byl strom čistý. Jde o stav zdrojů, nasazení ani shoda databáze s migracemi nejsou doložené. Rozsah práce je pouze tento dokument.

## 1. Ověřeno v kódu a migracích — uložení a verze

**V1 a V2 v tomto auditu označují formát detailu.** Mapa už dnes má vlastní `schema_version` 1 nebo 2. V obou verzích je `sections[i].bars[j].detail` povinný řetězec V1. Samostatný dokument `kind='tablature'` je jiná funkce a do inventury nepatří.

| Místo | Vazba a obsah |
|---|---|
| `vz2_collections` | Skladba má `kind='song'`. Přes `id` vlastní dokumenty. |
| `vz2_documents` | `id`, `collection_id` a `current_revision` jsou INT UNSIGNED, ukazatel revize může být NULL. Unikátní dvojice `(collection_id, kind)` dovoluje jednu mapu `song_map` na skladbu. |
| `vz2_document_versions` | Klíč `(document_id, revision)` tvoří dvě INT UNSIGNED. Na tento pár odkazuje `(id, current_revision)` dokumentu. Každá verze má `created_by`, `created_at` a kompletní JSON mapy v `body MEDIUMTEXT NOT NULL`, utf8mb4_unicode_ci, max. 16 777 215 bajtů. |
| Uvnitř `body` | Sekce má `id,name,bars`, takt vlastní `id` a `detail`. ID sekcí a taktů jsou unikátní v rámci mapy, 32 malých hexadecimálních znaků. Pořadí polí určuje pořadí sekcí a taktů. Číslo taktu se dopočítává. Detail nemá vlastní sloupec, klíč, autora ani historii. |

Zdroje jsou `_pomocne/migrations/002_vz2.sql` (tabulky a cizí klíče), `004_vz2_song_map.sql` (rozšíření ENUM o mapu) a `php/inc/vz2_song_map.php`. Funkce `vz2_song_map_collection`, `vz2_song_map_body`, `vz2_song_map_keys`, `vz2_song_map_id`, `vz2_song_map_v1_bar` a `vz2_song_map_rhythm` kontrolují skladbu, přesné sady klíčů, ID a tvar taktu. Platí nejvýše 200 sekcí, 8 192 taktů celkem, hloubka dekódování 16, 1 MiB UTF-8 pro tělo před i po serializaci a **65 536 bajtů** na dekódovaný detail. Obálka POST má samostatný limit 8 MiB. Server nekontroluje syntaxi úderů, zarovnání ani soulad textu s metrem. Prázdný řetězec je platný.

`vz2_song_map_v2_body` a klientské `Draft.reset/fromLegacy` převádějí starší rytmický model mapy a zachovávají detail. Nástroj `_pomocne/tools/vz2_song_map_migrate.php` (`migration_scan`) řeší verze map, není převodníkem detailů. Nebyl spuštěn.

## 2. Ověřeno — text V1 a grafický editor T01–T02

### Text a vzory

V1 dovoluje libovolný platný text v limitu, včetně poznámek, tabulátorů, Unicode, více osnov i samotné prózy. Nemá povinnou hlavičku, oddíl poznámek ani slovník nástrojů. Přesný výstup `Vz2BarDetail.template('4/4')` v `js/vz2-bar-detail.js` je bez závěrečného LF.

```text
Metrum: 4/4
     1e&a 2e&a 3e&a 4e&a
HH | ---- ---- ---- ---- |
SD | ---- ---- ---- ---- |
BD | ---- ---- ---- ---- |
```

Zkratky vzoru odpovídají hi-hat, malému a velkému bubnu. Čas určuje pořadí tokenů zleva od nuly, mezery oddělují skupiny pouze vizuálně. Šablona používá šestnáctinové pozice.

| Metrum | Skupiny pozic | Počet |
|---|---|---|
| 2/4 až 6/4 po jedné čtvrtině | 4 na dobu, počítání `1e&a` atd. | 8, 12, 16, 20, 24 |
| 3/8, 6/8, 9/8, 12/8 | 1 až 4 skupiny po 6, počítání `1&2&3&` atd. | 6, 12, 18, 24 |
| 7/8 | 4 + 4 + 6 | 14 |

U 12/8 je nad jednotkami další řádek desítek. `js/vz2-song-map-model.js` (`meters`, `meterFor`) a PHP dovolují pro samostatné `bar.meter` hodnotu null nebo 2–6/4 a 6, 7, 9/8 s členěním `groups`. Vzory 3/8 a 12/8 tedy mohou existovat i bez odpovídajícího metra mapy.

`js/vz2-song-map-editor.js` ve `open` nastaví šablonu podle metra taktu, jinak použije `meterPreference` ze sessionStorage (náhradou paměť, výchozí 4/4). Předvyplnit volá `fillTemplate` a `textEditor.replace`. U neprázdného textu žádá potvrzení náhrady **celého** obsahu včetně poznámek. `Detail.attach/edit` podporuje přepis grafémů, výběr, Zpět a Znovu. Běžné mazání jednoho grafému bez výběru ho nahrazuje mezerou. To může zkrátit řadu v mřížce, protože mezera není prázdná pozice.

### Co přesně vidí mřížka

1. `openGrid` dostane text po `normalize` (CRLF i CR na LF). `score` hledá první hlavičku podle `^Metrum:\s*(\d+\/\d+)\s*$` v režimu více řádků. Podporovaná hodnota má přednost před metrem taktu, pak přichází na řadu vybraná šablona. Číselný řádek vzoru se neparsuje.
2. Řádek musí začínat případným odsazením, názvem o 1–12 znacích z `[\p{L}\d#_-]`, volitelnými mezerami či tabulátory a znakem `|`. Následuje neprázdné pole bez další vnitřní svislice, poslední `|` je volitelná. Mezery uvnitř se přeskakují. Zůstane-li neznámý token nebo žádná buňka, **celý řádek se vynechá**.
3. `strokes` obsahuje `x/X` (činel běžně/s akcentem), `o/O` (buben běžně/s akcentem), `(o)` (ghost note), `f` (flam), `-` (prázdno) a `.` (doplňkový znak). Hledá se nejdelší shoda. `(o)` má jednu buňku a tři textové znaky. Další víceznakové kombinace nemají obecnou syntaxi.
4. Výsledek `{meter, rows:[{name, cells:[{start,token}]}]}` obsahuje absolutní offsety UTF-16. `openGrid` přidá odkazy na ovládací prvky, eviduje změny v Map podle objektu buňky a historii operací. Zvolený znak začíná na `x`. Vymazat nastaví všechny rozpoznané pozice na `-`, Zpět vrací i hromadnou operaci.
5. Šířka je maximum délek řádků. `beatAt(i) = floor(i × čitatel / maximum)` určuje hranice dob, bez ohledu na jmenovatel, mezery či vlastní `groups`. Kratší řádky se nedoplňují. Bez rozpoznané řady připojí editor do pracovní kopie vzor, podle potřeby s LF. Při částečném rozpoznání žádný vzor nepřidá.
6. `commit` bez změn jen zavře okno. Jinak skládá úseky původního textu pomocí `slice` a nahrazuje pouze změněné tokeny v pořadí zdroje. Délka původního tokenu určuje začátek dalšího úseku. Přes `TextEncoder` kontroluje limit stejně jako `apply`. Uložit v mřížce mění textarea, Použít nebo Přidat takt mění koncept a až Uložit tabelaturu vytváří revizi.

### Ztrátovost a ověřené příklady

**Původní řetězec je pro zpětný zápis nezbytný.** Otevření a zavření bez změn nic nepřepisuje. `apply` při shodě s normalizovanou hodnotou vrací původní `bar.detail`. Po změně se zachová okolní normalizovaný text, ale původní konce řádků se mohou změnit. Samotné `rows` neobsahují mezery, komentáře ani vynechané řady.

| Vstup nebo akce | Důsledek |
|---|---|
| `HH \| x?-- \|` vedle `SD \| (o)- \|` | HH zůstane v textu, v mřížce je jen SD se dvěma pozicemi. Vymazat nevyčistí HH. |
| `Tip \| x \|` | Parser považuje i takto napsanou poznámku za nástroj. Vymazat ji může změnit. |
| Samotná poznámka nebo výhradně neznámé značky | Po prvním změněném úderu přibude za původní obsah celá šablona. Mohou vzniknout dvě hlavičky. |
| Vložení `(o)` na začátek `o--x` | Textový přepis spotřebuje tři grafémy a vrátí `(o)x`. Záměna první buňky v mřížce dá `(o)--x`. V textovém náhledu se sloupce posunou. |
| Různé délky, více osnov či jiné metrum cíle kopie | Mřížka sdílí jednu časovou osu. Zobrazené doby mohou být chybné i při přesném zachování textu. |

V tomto auditu prošly `node _pomocne/tests/vz2_bar_detail.test.js` a `node _pomocne/tests/vz2_song_map.test.js`. Samostatně ověřeny `template`, `score` na kombinaci neznámé řady, ghost note, různých délek a `Tip`, dále `edit` na `o--x`. Zápis dialogu posouzen ze zdroje. Dřívější prohlížečové a PHP kontroly uvádí [zpráva T01–T02](vz2.7.2-t01-t02.md), zde nebyly opakovány. Testovací vstupy nedokládají četnost v produkci.

## 3. Ověřeno — kde aplikace s detailem pracuje

| Cesta | Chování a důsledek pro V2 |
|---|---|
| `index.php`, `js/vz2-content.js` (`mountPreviews`), `js/vz2-song-map.js` (`mount`, `api`, `render`) | Panel skladby načítá JSON do `Draft`. `js/vz2-song-map-svg.js` kreslí značky taktu. Třída `has-detail` se určí podle `Detail.hasDetail` nad **uloženým** textem dle ID, proto se může lišit od konceptu. |
| UPRAVIT (`Edit`, `edit`) | `openBarEditor` otevírá `open` v `js/vz2-song-map-editor.js`. K dispozici je mřížka i Text a poznámka. `Draft.insertBar/replaceBar` přebírají celý takt. |
| Kopírování a pasáže | Kopírovat detail po potvrzení zahodí případné rozepsané změny dialogu. `applyCopy` potvrzuje přepis, `Draft.copyDetail` přiřadí stejný řetězec vybraným taktům bez kontroly metra. `setDetail` umí přiřadit jednotlivý text. `copyBar`, `placeBars`, `placeSection`, `duplicate` kopírují i detail s taktem. Přesuny, rozdělení, spojení, odstranění a `undo` pracují s celými takty či snímky. V `passages` klik vybírá rozsah. |
| HRÁT (výchozí zobrazení mapy `map`) a ZÁPIS POSLECHEM (`listen`) | Oba režimy volají `detail` s aktuálním taktem. Jde o readonly textarea bez zalamování s velikostí písma 12–28 px. V kódu mapy není samostatný režim `play`. `palette` a `Draft.recordBar` při poslechu zakládají takt s prázdným detailem. |
| Výpis detailů | `renderActions` → `collectDetails` → `detailList` seskupuje přesně shodné řetězce konceptu, vynechá prázdné po `trim`, zobrazí `pre` a odkazy přes `focusBar`. Objekty V2 budou potřebovat definici rovnosti. |
| Uložení, konflikt a historie | `saveMap/write` posílají celou mapu. `compare` ukazuje formátovaný JSON serveru. `history/load` stránkuje metadata, `preview` načte konkrétní revizi a vykreslí ji v `map`. `document_restore` vytvoří novou revizi ze zdroje, může nahradit koncept. |
| `php/ajax/vz2_content.php`, `php/inc/vz2_content.php` | GET `document/history` přes `vz2_document_read`, POST `document_save/document_restore` přes `vz2_document_write`. Kontrola práv, CSRF při zápisu a očekávané revize (konflikt 409). Po validaci vložení nové verze a posun ukazatele. `php/inc/vz2_storage.php` (`vz2_delete_rows`) při definitivním odstranění příslušných dokumentů maže i verze. |
| Přehled | `php/ajax/vz2_overview.php` → `php/inc/vz2_overview.php:vz2_overview_data` načte aktuální verzi, předá u taktů `has_detail` a zvlášť neprázdné `map_detail` s číslem a `body`. PHP `trim` a JS `trim` se u některých znaků liší. `php/inc/vz2_overview_controls.php`, `js/vz2-overview.js`, `js/vz2-overview-filter.js` řídí filtry. `js/vz2-overview-render.js:renderEntry` vypíše detail jako text. |
| Samostatné Hraní | `live.php` používá stejný přehled pro skladbu. `js/hrani.js:renderSongMap` páruje `map_detail` podle čísla taktu, zvýrazní takt a vypíše `detail.body` v `pre` pod sekcí. Takty a detaily se dají skrýt zvlášť. `php/hrani_data.php` čte také samostatný dokument `tablature`, ten nelze zaměňovat s detailem. |
| Prohlížeč souborů | `php/inc/vz2_file_browser.php:vz2_file_browser_tree` zveřejní velikost a odkaz na aktuální dokument. `php/inc/vz2_file_browser_view.php` a `js/vz2-file-browser.js` mají obecný náhled `version.body` jako text JSON. Samostatný export úderů do textu, MIDI nebo jiné notace jsem ve sledovaných cestách nenašel. |

**Návrh společného zobrazení** — Oddělit čtení formátu, model pozic a vykreslení od zápisu. Zachovat katalog `strokes`, klávesnici, historii operací, přístupné popisky, posun a styly `.beat-grid` v `css/vz2.css`. Vyjmout vykreslení z `openGrid`. Editor předá obsluhu změn, čtečka vykreslí neinteraktivní buňky s popisky a poznámkami bez klávesnice. Neúplný V1 vždy nabídne celý zdroj a upozornění na skryté řádky. V Přehledu a Hraní generovat vedle textového `body` volitelný strukturovaný detail. Dlouhé výpisy kreslit až po rozbalení. Text vkládat přes `textContent`.

## 4. Produkční data — nezjištěno, připraven postup pro Adminer

V dostupném prostředí není aktuální export ani dostupná lokální služba databáze (localhost bez socketu, TCP 3306 odmítnuto). **Počet výskytů, unikátů, prázdných, neprázdných a historických detailů i skutečné názvy, symboly, varianty, poznámky a nejednoznačné zápisy jsou neznámé.** Nula by byla nepodložený údaj. Žádné produkční dotazy nebyly spuštěny.

### Pouze čtení

Předpoklad pro následující SQL je MariaDB 10.6+ s `JSON_TABLE`, běžným escapováním JSON a připojením utf8mb4. Dotazy zde nebyly provedeny na DB. Použít účet jen pro čtení, ideálně nad aktuální kopií. Rozbalení všech revizí může být náročné. Nejprve ověřit server a schéma. Při neplatném JSON, nesprávném typu sekcí nebo chybějící aktuální revizi zastavit a případy vyhodnotit zvlášť.

```sql
SELECT VERSION(), DATABASE(), @@sql_mode, @@character_set_connection;
SHOW CREATE TABLE vz2_documents;
SHOW CREATE TABLE vz2_document_versions;

SELECT d.id, d.current_revision, v.revision, OCTET_LENGTH(v.body) AS bajtu
FROM vz2_documents d
LEFT JOIN vz2_document_versions v ON v.document_id=d.id
WHERE d.kind='song_map' AND (
  NOT EXISTS (SELECT 1 FROM vz2_document_versions c
              WHERE c.document_id=d.id AND c.revision=d.current_revision)
  OR CASE WHEN JSON_VALID(v.body)=1 THEN
     COALESCE(JSON_TYPE(JSON_EXTRACT(v.body,'$.sections')),'') <> 'ARRAY'
     ELSE 1 END
);
```

Jeden výskyt znamená jeden takt v jedné revizi. Historie vylučuje aktuální revizi, opakovaný takt v deseti verzích má deset výskytů. Zahrnuty jsou všechny skladby bez filtru životního cyklu. Následující dotaz používá pořadí od jedné, JSON cesty od nuly. `ROLLUP` přidá souhrn s NULL ve sloupci `obdobi`. Unikátnost je podle bajtů dekódovaného textu včetně velikosti písmen a koncových mezer. Prázdné jsou zde přesně nulové řetězce, čistě bílé znaky sledujeme ještě zvlášť.

```sql
WITH takty AS (
  SELECT d.collection_id, d.id AS doc, v.revision,
         IF(v.revision=d.current_revision,'aktualni','historie') AS obdobi,
         j.s, j.b,
         JSON_EXTRACT(v.body, CONCAT('$.sections[',j.s-1,'].bars[',j.b-1,']')) AS takt
  FROM vz2_documents d
  JOIN vz2_document_versions v ON v.document_id=d.id
  CROSS JOIN JSON_TABLE(v.body, '$.sections[*]' COLUMNS (
    s FOR ORDINALITY,
    NESTED PATH '$.bars[*]' COLUMNS (b FOR ORDINALITY)
  )) AS j
  WHERE d.kind='song_map' AND j.b IS NOT NULL
), det AS (
  SELECT takty.*,
         CASE WHEN JSON_TYPE(JSON_EXTRACT(takt,'$.detail'))='STRING'
              THEN JSON_UNQUOTE(JSON_EXTRACT(takt,'$.detail')) END AS txt
  FROM takty
)
SELECT obdobi, COUNT(*) AS taktu, COUNT(txt) AS detailu,
       COUNT(*)-COUNT(txt) AS chybi_nebo_jiny_typ,
       COUNT(DISTINCT BINARY txt) AS unikatnich_vcetne_prazdnych,
       COUNT(DISTINCT CASE WHEN OCTET_LENGTH(txt)>0 THEN BINARY txt END) AS unikatnich_neprazdnych,
       SUM(OCTET_LENGTH(txt)=0) AS prazdnych,
       SUM(OCTET_LENGTH(txt)>0) AS neprazdnych,
       SUM(txt REGEXP '^[[:space:]]+$') AS jen_bile_znaky,
       MAX(OCTET_LENGTH(txt)) AS max_bajtu
FROM det GROUP BY obdobi WITH ROLLUP;
```

Pro obsahovou inventuru použít stejné `WITH takty AS (...), det AS (...)` až po uzavírací závorku před `SELECT obdobi`. Místo závěrečného SELECT vložit následující dotaz. Výsledek obsahuje potenciálně soukromé poznámky. Ponechat jej v chráněném prostředí. Pro detail přesně na hranici 64 KiB nepoužívat zkrácený náhled Admineru.

```sql
SELECT collection_id, doc, revision, obdobi, s, b,
       JSON_UNQUOTE(JSON_EXTRACT(takt,'$.id')) AS takt_id,
       JSON_EXTRACT(takt,'$.meter') AS metrum_taktu,
       OCTET_LENGTH(txt) AS bajtu,
       1+CHAR_LENGTH(txt)-CHAR_LENGTH(REPLACE(txt,CHAR(10),'')) AS radku_lf,
       LOCATE('(o)',BINARY txt)>0 AS obsahuje_ghost,
       LOCATE('|',txt)=0 AS bez_svislice,
       LOCATE(CHAR(13),txt)>0 AS obsahuje_cr,
       JSON_QUOTE(txt) AS puvodni_text
FROM det WHERE txt IS NULL OR OCTET_LENGTH(txt)>0
ORDER BY doc, revision, s, b;
```

Pro rychlý soupis řádků použít tentýž začátek a tento závěr včetně úvodní čárky. Po sjednocení konců řádků rozdělí `SUBSTRING_INDEX` text podle LF. Dotaz vypisuje nejvýše prvních 1 000 řádků každého detailu. Delší zápisy ověřit z předchozího úplného výpisu.

```sql
, norm AS (
  SELECT obdobi, REPLACE(REPLACE(txt,CONCAT(CHAR(13),CHAR(10)),CHAR(10)),
                         CHAR(13),CHAR(10)) AS t
  FROM det WHERE OCTET_LENGTH(txt)>0
), radky AS (
  SELECT obdobi, SUBSTRING_INDEX(SUBSTRING_INDEX(t,CHAR(10),n.seq),CHAR(10),-1) AS r
  FROM norm JOIN seq_1_to_1000 n
    ON n.seq <= 1+CHAR_LENGTH(t)-CHAR_LENGTH(REPLACE(t,CHAR(10),''))
)
SELECT obdobi, COUNT(*) AS vyskytu,
       CASE WHEN LOCATE('|',MIN(r))>0 THEN TRIM(SUBSTRING_INDEX(MIN(r),'|',1)) END AS kandidat_nastroje,
       CASE WHEN LOCATE('|',MIN(r))>0 THEN
         SUBSTRING_INDEX(SUBSTRING(MIN(r),LOCATE('|',MIN(r))+1),'|',1) END AS pole_symbolu,
       JSON_QUOTE(MIN(r)) AS cely_radek
FROM radky GROUP BY obdobi, BINARY r ORDER BY obdobi, vyskytu DESC;
```

Poslední varianta vyžaduje MariaDB s úložištěm SEQUENCE (`seq_1_to_1000`). Při jeho absenci použít úplný výpis. SQL třídí kandidáty, význam poznámky neumí určit. Pro každou unikátní hodnotu z úplného výpisu:

1. Dekódovat `puvodni_text` jednou, uložit vazby na výskyty, porovnat s deseti vzory včetně záhlaví. Rozlišit přesný vzor, vyplněný vzor, vlastní osnovu, smíšený a volný text. Původ ruční editace nelze z výsledku prokázat.
2. Na kopii spustit `normalize` a `score` z auditované verze. Sečíst názvy řádků a tokeny podle `rows[].name` a `cells[].token`. Počítat `(o)` jako celek. U vynechaných řádků ručně zaznamenat další názvy, symboly, komentáře a nejasnosti. Každý typ počítat podle unikátů i podle výskytů v obou obdobích.
3. Ke kontrole označit nesoulad metra, chybějící či opakované hlavičky, různé délky, neobvyklé skupiny, neznámé značky, více osnov a jakýkoli nevysvětlený text. I syntakticky platný řádek může být poznámka. Automatický převod zvažovat až po kontrole významu a přesné zpětné serializace.

## 5. Návrh V2 k rozhodnutí

**Preferovaná možnost** — Zachovat `vz2_document_versions.body`. Zavést novou verzi obálky mapy, například `schema_version: 3`, ve které `bar.detail` přijme původní řetězec nebo typovaný objekt. Staré mapy 1/2 nadále číst jako V1. V nové mapě rozeznávat podle typu, značky a verze. I V1 začínající znakem `{` zůstane textem. Prázdný takt bez detailu může dál používat `""`. Nový grafický detail vznikne až potvrzenou úpravou. Níže je příklad samotného objektu detailu pro 2/4.

```json
{
  "format": "vz2.bar-detail",
  "version": 2,
  "meter": { "numerator": 2, "denominator": 4, "groups": [1, 1] },
  "grid": { "stepsPerUnit": 4 },
  "rows": [
    {
      "id": "r1", "instrument": "hihat", "label": "HH",
      "cells": ["cymbal", null, "cymbal", null, "cymbalAccent", null, "cymbal", null]
    },
    {
      "id": "r2", "instrument": "snare", "label": "SD",
      "cells": [null, null, null, "ghost", "drum", null, null, null]
    }
  ],
  "notes": [{ "text": "Druhou dobu zdůraznit." }],
  "extensions": {}
}
```

- Pořadí pole `rows` je pořadí vykreslení. `id` je stabilní v detailu, nezávislé na názvu. `instrument` odkazuje na katalog nebo je null pro vlastní nástroj. Uživatelský `label` může obsahovat mezery. Počet řádků je proměnlivý.
- `groups` jsou počty jednotek jmenovatele, součet musí být čitatel. `stepsPerUnit` je kladný celý počet kroků na jednu takovou jednotku. Index buňky začíná nulou. Každá řada má délku čitatel × počet kroků. Například 7/8 se skupinami [2,2,3] a dvěma kroky dává 4+4+6. Trioly umožní tři kroky na jednotku. Pro střídání členění uvnitř taktu by byla potřeba další specifikace.
- `null` značí `-`. Katalog převádí `cymbal/cymbalAccent/drum/drumAccent/ghost/flam/dot` na `x/X/o/O/(o)/f/.`. Šířka glyfu neovlivní čas. Poznámky mohou později odkazovat na ID řádku a index. Neznámé verze či nepochopené prvky uchovat a otevřít jen pro čtení, nikdy je nezaměňovat za prázdné buňky.
- Při změně metra mapy nebo kopírování ukázat nesoulad a nabídnout zachování či výslovně potvrzenou úpravu. Bez souhlasu nezkracovat řady. Zavést kontroly ID, délek, rozsahů, počtu buněk a velikosti v JS i PHP. Velikost objektu měřit v UTF-8 po serializaci. Otestovat mapy blízko 1 MiB, rozšíření může limit překročit i při platném každém detailu.

**Dopad na uložení** — DDL není pro JSON potřeba. Dnešní PHP objekt i novou verzi mapy odmítne. Je nutné přizpůsobit čtení, validaci, ukládání a obnovu, `Draft`, práci s `trim`, kopie (hluboké klonování), výpis, Přehled a Hraní. U výpisu navrhuji porovnávat normalizovaný hudební obsah včetně pořadí, popisků a poznámek bez technických ID. Alternativa s JSON uvnitř řetězce projde dnešní typovou kontrolou při dodržení limitů, ale vyžaduje dvojí escapování, hrozí kolize se starým textem a přepsání JSONu v textovém editoru.

**Věrnost převodu** — V2 lze vypsat jako čitelnou osnovu s hlavičkou, seskupením a poznámkami. V1 nemá jednoznačnou reprezentaci ID, rozšíření, vlastních názvů ani ukotvení poznámek. Obecně tedy nelze slíbit bezeztrátový převod V2 → běžný text V1 → V2. Pro přesnou obnovu V2 uchovat JSON. Pro přesný návrat k importovanému V1 zachovat původní revizi a odkaz na dokument, revizi a takt. Po změně V2 odlišit export aktuální hudby od vydání původního zdroje. Při individuálním importu nabídnout náhled rozdílů, ponechat nejasné případy ve V1 a neukládat změny pouhým otevřením.

## 6. Porovnání přechodu — odborný odhad

| Kritérium | A · jednorázově vše | B · trvalý souběh | C · dočasný souběh |
|---|---|---|---|
| Implementace | Vysoká náročnost před vydáním, úplný převodník i řešení výjimek | Střední až vysoká, dva způsoby editace a individuální převod | Nejvyšší celkově, nejprve B, potom dokončení migrace a odstranění V1 |
| Ztráta dat | Vysoké riziko u ručních zápisů a poznámek | Nízké při zachování zdroje a potvrzení převodu | Zpočátku nízké, při dokončení závisí na zbývajících výjimkách |
| DB | Bez nutného DDL, přepis všech dotčených revizí, kontrola limitů | Bez DDL, jen běžné nové revize | Bez DDL, později hromadný zápis a ověření všech verzí |
| Architektura | Po převodu jediný model | Společné čtení, oddělené adaptéry a editory | Dočasně dvojí cesty, následně zjednodušení |
| Historie | Mění původní snímky včetně obnovy | Původní verze zůstávají čitelné a obnovitelné | Ukončení V1 vyžaduje převést i historii nebo ponechat archivní čtečku |
| Testy | Všechny revize, přesnost a obnova ze zálohy | Kombinace starých, nových a smíšených map, kopie a obnova | Testy B i A, navíc přechod a odebrání V1 |
| Údržba | Nejnižší po úspěšném přechodu | Dlouhodobá kompatibilita a regresní testy | Nákladnější přechod, později podobná A |
| Návrat | Obnova zálohy s vypořádáním mezitím vzniklých změn | Vypnout nové zápisy V2, ponechat kompatibilní čtečku a obnovit vybranou revizi | Do migrace jako B, po ní jako A |
| Další rozvoj | Vhodné jen při prokázaném převodu celého souboru dat | Umožní T03 bez čekání na převod archivu | Vhodné při doložené převoditelnosti a souhlasu se změnou historie |

**Doporučení B** vychází z prokázané volnosti V1 a z toho, že historie obsahuje celé mapy. Jediná nejasná řada může ovlivnit mnoho snímků. V2 může mít jednotný editor pro nové funkce a V1 zůstane dostupná pro původní zápisy. C znovu posoudit až po inventuře, ověření všech výjimek a rozhodnutí o archivu. Návrat na starý klient bez podpory V2 by znemožnil bezpečné úpravy smíšených map.

## 7. Navržené etapy po schválení

1. **Inventura.** Ověřit SQL na kopii, evidovat výjimky a velikosti. Připravit anonymizované příklady pro regresní testy včetně CRLF, emoji, `(o)`, poznámek, více osnov a hraničních délek.
2. **Formát a čtení.** Dohodnout pravidla metra a slovník. Přidat validaci PHP/JS a sdílené zobrazení do mapy, historie, výpisu, Přehledu a Hraní. Nejdřív nasadit čtečky, ověřit obnovu a ochranu před zápisem starým klientem.
3. **Zápis V2.** Zapnout volitelně pro nové detaily. Ověřit cyklus uložení a načtení, nezávislost kopií, konflikt 409, obnovu smíšené mapy a možnost vypnout zápis bez ztráty čitelnosti.
4. **T03 a rozvoj.** Přidání vytvoří řadu správné délky s null. Odstranění zkontroluje údery a vazby poznámek, přesun zachová ID. Nabídnout katalog a vlastní názvy. Vestavěné i uživatelské vzory klonovat s novými ID a přemapováním vazeb. Rozšířit členění a symboly přes verzovaný katalog, přidat textový náhled.
5. **Volitelný převod V1.** Náhled původního i převedeného obsahu, výčet neznámých částí, potvrzení a nová revize. Změnu historie ani plošný převod tato etapa nepředpokládá.

## 8. Otevřené otázky pro uživatele

- Schválit B a zachovat historické snímky v původním formátu, nebo stanovit podmínky pro pozdější C?
- Má být metrum detailu nezávislé na taktu i při kopii, zejména pro 3/8 a 12/8?
- Má samotná poznámka nebo prázdná osnova zvýraznit takt? Co přesně má Výpis považovat za stejný detail?
- Má V2 nabízet také ruční textovou editaci, nebo jen náhled a export? Je potřeba původní text dostupný přímo vedle převedeného detailu?
- Které členění, vlastní symboly a poznámky mají být povinné v první verzi? Mají být vlastní šablony osobní, nebo sdílené?

Implementace, migrace i T03 čekají na rozhodnutí uživatele.
