# Tabelatura V2 v Mapě skladby

Tento dokument navazuje na [audit](tabelatura-v2-audit.md) a [T01 a T02](vz2.7.2-t01-t02.md).
Pro další práci platí rozhodnutí R01–R12 a T03. TV2.1 zavedla datový základ, TV2.2 grafický editor, TV2.3 sdílení uvnitř skladby a TV2.4 grafické čtení a volitelné barvy. TV2.5 přidala šablony, textový náhled a ruční náhradu V1.
[Závěrečný audit TV2.6](tabelatura-v2-zaverecny-audit.md) obsahuje výsledky, praktické kontroly a postup vydání. Zápis schématu 3 je v repozitáři vypnutý.

## Datový kontrakt TV2.1

Jeden dokument `song_map` patří jedné skladbě. Každá revize ve
`vz2_document_versions.body` obsahuje celou mapu včetně vlastního katalogu.
Revize dokumentu, verze schématu mapy a verze detailu mají odlišný význam.
Samostatný dokument `tablature` zůstává beze změny.

| `schema_version` | Takt | `bar.detail` | Katalog |
|---|---|---|---|
| 1 | Původní `base,fill,crash,special` | řetězec V1 | bez katalogu |
| 2 | `kind,base,meter,marks,unresolved_fill` | řetězec V1 | bez katalogu |
| 3 | Shodná rytmika jako u 2 | řetězec V1 nebo objekt `{"ref":"…"}` | povinné pole `details` |

Každý takt navíc obsahuje `id`. Text V1 může být prázdný, obsahovat poznámky,
CRLF, nesouměrné řádky i doslovný JSON. Rozhoduje typ hodnoty. Při čtení,
kopírování a nesouvisející změně zůstává původní řetězec přesný. Textarea
zobrazuje LF. Při skutečné úpravě V1 se stejně jako dříve ukládá upravený text
s LF. Stará rytmika schématu 1 se normalizuje v pracovní kopii a při zápisu
nové revize na schéma 2. Původní revize se nemění. Mapa ve schématu 2
nepřechází pouhým načtením ani uložením běžných změn na schéma 3.

### Platný příklad smíšené mapy

```json
{
  "schema_version": 3,
  "details": [
    {
      "id": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "version": 2,
      "meter": {"numerator": 2, "denominator": 4, "groups": [1, 1]},
      "grid": {"subdivision": "sixteenth"},
      "rows": [
        {
          "id": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "instrument": "SD",
          "label": "Virbl",
          "cells": ["drum", null, "ghost", null, "drumAccent", null, null, null]
        }
      ]
    }
  ],
  "sections": [
    {
      "id": "11111111111111111111111111111111",
      "name": "Sloka",
      "bars": [
        {
          "id": "22222222222222222222222222222222",
          "kind": "rhythm", "base": "ride", "meter": null,
          "marks": [], "unresolved_fill": null, "detail": "Poznámka\r\nHH | x?-- |"
        },
        {
          "id": "33333333333333333333333333333333",
          "kind": "rhythm", "base": "hihat", "meter": null,
          "marks": [], "unresolved_fill": null,
          "detail": {"ref": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}
        },
        {
          "id": "44444444444444444444444444444444",
          "kind": "rhythm", "base": "ride", "meter": null,
          "marks": [], "unresolved_fill": null,
          "detail": {"ref": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}
        }
      ]
    }
  ]
}
```

### Identita, limity a validace

- Všechny klíče uvedené u příslušného tvaru jsou povinné. Nepodporované klíče,
  verze, neplatné vazby a opakované klíče se odmítají. V2 neobsahuje poznámky.
- ID tvoří 32 malých hexadecimálních znaků. Sekce a takty sdílejí jeden prostor
  ID. Detaily mají vlastní prostor v mapě a řádky vlastní prostor v detailu.
  Pořadí polí `sections`, `bars` a `rows` určuje pořadí při zobrazení.
  `ref` musí ukazovat na právě jednu položku místního katalogu. Stejná data se
  dvěma ID jsou dva detaily. Neodkazované položky TV2.1 ponechává beze změny.
- Platí 200 sekcí, 8 192 taktů v celé mapě, nejvýše 8 192 položek katalogu,
  název sekce do 200 znaků, JSON do 1 MiB UTF-8 před i po serializaci,
  hloubka dekódování PHP 16. Limit obálky POST zůstává 8 MiB.
  V1 má nejvýše 65 536 bajtů dekódovaného textu. Stejný rozpočet používá V2
  pro jeden kompaktně serializovaný objekt včetně ID a řádků. Odkazy nezvětšují
  uložený počet kopií osnovy. Počet řádků omezuje tento rozpočet.
  Pro zvýšení limitů zatím nemáme podklady z produkce.
- `meter` detailu je povinné. Čitatel pro jmenovatel 4 je 2 až 6, pro 8 je
  3, 6, 7, 9 nebo 12. `groups` obsahuje kladné celočíselné počty jednotek
  jmenovatele se součtem rovným čitateli. Metrum taktu ponechává původní
  možnosti včetně `null` a omezení osminových meter na 6/8, 7/8 a 9/8.
- `instrument` je kód z katalogu nebo `null` pro nevybraný či vlastní nástroj.
  `label` je jednořádkový řetězec do 200 znaků bez řídicích znaků ASCII,
  může být prázdný. Typy se mohou opakovat. Prázdné `rows` je platné.
- Centrální katalog v `js/vz2-bar-detail.js` používá HH Hi-hat, RD Ride,
  CR Crash, SD Virbl, BD Kopák, T1 Tom 1, T2 Tom 2, FT Floor tom,
  CH China, SP Splash a HF Hi-hat nohou. Stejný soubor přiřazuje původním
  klávesám T01–T02 sémantické hodnoty. PHP má uzavřený seznam přijatelných
  hodnot a testy porovnávají oba validátory.

| Symbol | x | X | o | O | (o) | f | - | . |
|---|---|---|---|---|---|---|---|---|
| Hodnota buňky | `cymbal` | `cymbalAccent` | `drum` | `drumAccent` | `ghost` | `flam` | `null` | `dot` |

`cells` je husté pole od indexu 0. Ghost note zabírá jednu pozici. Obsah V2
určuje alespoň jedna nenulová buňka, včetně `dot`. Prázdné místo má JSON
hodnotu `null`. U V1 platí dosavadní kontrola neprázdnosti textu.

| `grid.subdivision` | Členění | Pozic na jednotku /4 | Pozic na jednotku /8 |
|---|---|---:|---:|
| `eighth` | osminy | 2 | 1 |
| `triplet` | trioly | 3 | 3 |
| `sixteenth` | šestnáctiny | 4 | 2 |
| `sextuplet` | sextoly | 6 | 6 |
| `thirtySecond` | dvaatřicetiny | 8 | 4 |

Počet buněk každého řádku je čitatel × počet pozic na jednotku jmenovatele.
Pro trioly a sextoly u osminových meter používá TV2.1 dělení jedné osminy
na 3 nebo 6 stejných částí. Například 7/8 s členěním [2,2,3] má při
šestnáctinách 4 + 4 + 6 pozic. `grid` je samostatný objekt. Budoucí verze
může přidat členění po dobách a počítat délky skupin součtem, dnes je členění
jednotné. Neznámé varianty zůstávají jen pro čtení.

## Rozhodnutí a hranice etap

| Požadavek | Stav po TV2.6 |
|---|---|
| R01 | Trvalý souběh typů, editace textů V1 a zachování historie fungují. Při povoleném zápisu je V2 výchozí pro nové detaily. |
| R02 | Vlastní metrum je uloženo nezávisle. Editor přebírá metrum taktu, u neurčeného poslední volbu šablony nebo 4/4. Před připojením nebo kopírováním k jinému metru lze operaci po upozornění zrušit. |
| R03 | U V2 tečka označuje alespoň jeden úder. Je nezávislá na rámečku sdílení. V1 zachovává označení uloženého textu. |
| R04 | Textový náhled se generuje z aktuálních dat V2 pouze pro čtení a kopírování. |
| R05 a T03 | Model dovoluje prázdné a duplicitní řádky. TV2.2 přidala + Řádek, správu přes název, přetažení a potvrzení odstranění úderů. |
| R06 | Pět členění a přesný počet buněk se validují. Editor začíná šestnáctinami, při změnách kontroluje přesnou časovou shodu a umožňuje zrušení bez ztráty úderů. |
| R07 | V2 vylučuje samostatné poznámky. Původní text V1 je zachován. |
| R08 | Vestavěné a kapelní šablony jsou nezávislé na detailech. Převzetí pořadí, nástrojů a názvů vytvoří vlastní řádky bez sdílených vazeb. Šablona neobsahuje údery. Při změně sestavy se zachovají všechny údery. |
| R09 | V1 se nepřevádí. Původní text je předlohou pro ruční zápis. Náhradu dokončí uložení nové revize, zrušení zachová V1. |
| R10 | Čtecí režim využívá mřížku editoru bez ovladačů. Výpis sdružuje podle ID a odkazuje na všechny takty. |
| R11 | TV2.3 podporuje společnou úpravu, počet použití, osamostatnění, odpojení i úklid po poslední vazbě. Kopie v téže skladbě zachová identitu, kopie do jiné dostane nové ID a vlastní obsah. Historie uchovává celé snímky. |
| R12 | Přepínatelné rámečky 1 px mají barvu podle ID sdíleného detailu. Volba se ukládá pro účet v daném prohlížeči. |

Kapelní šablony potřebují úložiště nezávislé na životnosti skladby.
`vz2_documents` vyžaduje vazbu na konkrétní celek a jedinečný druh dokumentu.
Pro TV2.5 byla schválena samostatná tabulka šablon. Katalog detailů
zůstává v JSON každé verze Mapy skladby.

## Prověřené cesty

| Cesta | Chování po TV2.6 |
|---|---|
| `index.php`, `vz2-content.js`, `vz2-song-map.js`, `vz2-song-map-model.js` | Před otevřením konceptu validace celé revize. Při chybě zůstane dostupný zdroj jen pro čtení a historie. Chybný vstup nenahradí existující koncept. Validace se opakuje před uložením. |
| HRÁT, ZÁPIS POSLECHEM, historie, Výpis detailů | V1 zůstává textem. V2 používá společnou grafickou mřížku pro čtení. Výpis rozlišuje samostatné identity a sdružuje odkazy na stejnou katalogovou položku. SVG symbolů taktů zůstává původní. |
| UPRAVIT, `vz2-song-map-editor.js`, `vz2-bar-detail.js`, `vz2-beat-score.js` | Stávající mřížka a textový editor pracují s V1. Při povoleném zápisu se V2 upravuje nad katalogem. Textový editor ani kopírování textu nemůže přepsat odkaz V2. |
| `Draft`, pasáže, Zpět | Nové takty z poslechu mají prázdný řetězec. Kopie taktů a sekcí uvnitř mapy zachovávají místní ID detailu, vlastní ID nových taktů jsou nová. Přesuny, rozdělení, sloučení a odstranění pracují s celými takty. Zpět vrací celou mapu včetně katalogu. |
| `php/ajax/vz2_content.php` a `php/inc/vz2_content.php` | GET dokumentu a jednotlivé revize vrací původní tělo. Historie stránkuje metadata. U neznámé nebo poškozené verze je `map_error` a `can_edit=false`. U uzamčené mapy je `map_read_only`. Uložení i obnova procházejí stejnou ochranou. |
| `php/inc/vz2_overview.php`, Přehled a `live.php` / `hrani.js` | Projekce skladby vrací `map_details` jednou, v taktech a položkách `map_detail` je `detail_ref`. Mřížka V2 čte katalog, textové `body` shrnuje metrum a počet úderů pro filtry. Prázdná osnova nemá výpis. Při chybě se zobrazí informace o nedostupné mapě. |
| Prohlížeč souborů, `vz2_activity.php`, `vz2_storage.php` | Velikost a náhled zdrojového JSON, odkaz na panel a životní cyklus celého dokumentu nepřevádějí jednotlivé takty. Chování odstranění celé skladby se nemění. |
| `song-map-inventory.sql`, `vz2_song_map_migrate.php` | Inventura rozpozná verzi 3. Kontrola `--check` ji vykáže zvlášť a nenavrhuje převod. Starý převod rytmiky `--apply` se pro TV2 nepoužívá. |

## Zápis, nasazení a návrat

V `config.vz2.php` je `VZ2_SONG_MAP_V3_WRITES=false`. Pouze striktní boolean
`true` na serveru povolí zápisy map schématu 3. Chybějící definice je vypnutá.
Stále platí běžný přepínač zápisů, aktivní skladba, oprávnění, CSRF, identita
dokumentu a očekávaná revize. Po uzamčení dokumentu se validuje současná i
navrhovaná mapa. U obnovy poskytne tělo zdrojová revize ze stejného dokumentu.

- Při vypnutém přepínači platí HTTP 403, pokud je na kterékoli straně schéma 3.
  Blokuje se i zápis běžné změny ve smíšené mapě a obnova starého textu
  přes mapu schématu 3. Původní mapy lze dál ukládat.
- Při povolení musí klient při práci se schématem 3 navíc poslat
  `song_map_schema: 3`. Tato informace od klienta sama nic nepovoluje.
  Chybějící podpora nebo pokus uložit starší schéma přes 3 vrací HTTP 409.
  Návrat ke starší podporované verzi je možný výslovnou obnovou.
- Neplatná nebo neznámá struktura způsobí HTTP 400 při pokusu o zápis.
  Existující neznámou revizi nelze přepsat ani obnovou přes toto API.
  V případě konfliktu se ukáže porovnání a zůstane lokální koncept.
  Úspěch přidá novou revizi a posune ukazatel v jediné transakci s auditem.

### Postup pro budoucí vydání

1. Bez zápisu ověřit aktuální verze obou aplikací, zálohu společné databáze
   a zkušební obnovu do oddělené DB. Zkontrolovat těla i historii pomocí
   inventury a validátoru. Neznámé formáty vyhodnotit jednotlivě.
2. S vypnutým zápisem schématu 3 nasadit kompatibilní čtečku a serverovou
   ochranu na obě instalace. Ověřit manifesty, skutečnou konfiguraci,
   obnovení PHP cache a klientské soubory. Starší PHP samo nezná ochranu
   proti nahrazení aktuálního katalogu obyčejnou mapou.
3. Na oddělené kopii se stejnými verzemi obou instalací povolit zkušební zápis.
   V obou směrech otestovat čtení, změnu jiného pole, přesnou shodu V1,
   řádky V2, sdílené vazby, historii a obnovu. Vyzkoušet starého klienta,
   zastaralou revizi a návrat přepínače na `false`. Porovnat předchozí snímky.
4. Dokud kterákoli kontrola chybí, ponechat zápis schématu 3 vypnutý.
   Samostatné povolení zápisu vyžaduje souhlas s nasazením a ověření obou
   prostředí. Produkční data ani skutečné instalace se v TV2.1 nekontrolovaly.
5. Při problému zastavit zápisy na obou stranách a ponechat kompatibilní verzi
   s vypnutou volbou. Kód bez ochrany lze vrátit jen při prokázané absenci
   schématu 3 ve všech dotčených revizích nebo při úplném odstavení zápisů
   a přístupu ke kompatibilní čtečce. Neodstraňovat katalog, nepřepisovat
   historii ani automaticky nevracet zálohu přes novější společná data.
   Po opravě opakovat obousměrné kontroly.

## Záznam etapy TV2.1

Základem byla čistá větev `vz2.7.2-2a` shodná po načtení vzdálené větve
s `8a52c7ca1a519995562fe0331fc9feffeb8f8386` (L01 + U03). Předchozí revize
je `63ef02699e3b09ea5c446f0a88252701d309ef04`. T01 a T02 jsou součástí
této historie. Výsledný commit lze dohledat příkazem
`git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/tabelatura-v2.md`.

### Automatické ověření

Testovací dokumenty generuje [vz2_tv21.fixture.js](../../tests/vz2_tv21.fixture.js).
Zahrnují dvě starší schémata, čistou V2, smíšenou mapu, dva takty se společným
odkazem, stejný obsah s jiným ID, prázdnou osnovu, vadný odkaz a nepodporovanou
verzi. Prohlížečové testy používají Chromium, PHP a vyhrazenou lokální MariaDB.
Počty integračních kontrol zahrnují společný úvod každé sady.

| Test | Výsledek |
|---|---|
| `vz2_tv21.test.js` | Shoda JS a PHP pro 49 platných a 40 odmítnutých vstupů. Včetně 64 KiB, 1 MiB a překročení o bajt. Kontrola identit, změn a Zpět. |
| `tv21` | 25 kontrol. Zákaz zápisu, starý klient, oprávnění, konflikt, poškozené revize, čtení historie a obnova, smíšený zápis a opakované čtení, Přehled a Hraní. |
| `songmap` | 29 kontrol včetně textu V1, mřížky, historie, konfliktů, hosta a mobilních rozložení. |
| `overview` | 40 kontrol včetně filtrů, přihlášení, symbolů a vstupů pro čtení. |
| `hrani` | 18 kontrol rolí, aktuálních podkladů a ochrany proti zápisu. |
| `songmap-migration` | 22 kontrol v dočasných databázích. Starý převod rytmiky pouze na syntetických datech, obnova zálohy, SQL inventura a zachování schématu 3. |
| Původní jednotkové testy | PHP 42 kontrol, JS model mapy, textové detaily, mřížka a filtr Přehledu prošly. |
| Statické kontroly | Syntaxe PHP a JS, ukázka JSON, `git diff --check` a 91 kartiček nápovědy bez chyb. |

Regresní běh odhalil už na výchozím commitu chybějící varování při obnově
stránky po změně V1 zachycené v `beforeinput`. Editor nyní hlásí změnu přímo
z textového ovladače. Původní test znovu prošel. Test Přehledu nově otevírá
nabídku před výběrem skryté položky.

Pro zopakování použít `PHP_BIN`, `VZ2_TEST_DB_PORT` vyhrazené lokální MariaDB
mimo 3306 a případně `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. Pro ověření zálohy
a SQL inventury nastavit také `VZ2_TEST_MARIADB_DUMP` a `VZ2_TEST_MARIADB_CLIENT`.

```sh
node _pomocne/tests/vz2_tv21.test.js
VZ2_TEST_SUITE=tv21 node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=songmap node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=overview VZ2_TEST_BROWSER=overview node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=hrani node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=songmap-migration node _pomocne/tests/vz2_integration.test.js
php _pomocne/tests/vz2_song_map.php
node _pomocne/tests/vz2_song_map.test.js
node _pomocne/tests/vz2_bar_detail.test.js
node _pomocne/tests/vz2_overview_filter.test.js
php _pomocne/tools/check_help.php
```

### Praktické ověření a další postup

Přepínání označení `alpha` a `beta` v dočasné konfiguraci jednoho testovacího
serveru prověřilo kompatibilitu kódu se společnými daty. Skutečné verze
obou instalací, obsah produkce, počty historických výjimek a výkon nad
produkčním objemem dat zůstávají neověřené. Před nasazením provést výše
uvedený postup. Při praktické zkoušce dalších etap ověřit desktop, telefon
na výšku i na šířku, tablet, dotyk, zámek orientace i náhradní otočení,
velký počet nástrojů a jemnou mřížku na skutečných zařízeních.

## TV2.2 – Grafický editor a T03

Výchozí commit na větvi `vz2.7.2-2a` je `bbfc1c8f799e8ca4ed81a74bca4a9b4b775f42cf`.
Etapa navazuje na schválenou TV2.1. Datový kontrakt, databázové schéma,
limity, serverová kontrola zápisu a postup návratu se nemění.

### Vstup a uložení

- `vz2_document_read` vrací pro mapu `can_edit_v2` podle oprávnění a serverového
  přepínače. Při vypnutém zápisu zůstávají u původních map dostupné T01 a T02.
  Mapy schématu 3 zůstávají jen ke čtení. Server povolení znovu kontroluje při zápisu.
- Po povolení zápisu otevře **Detail taktu** pro prázdný řetězec nový detail
  HH, SD, BD v šestnáctinách. Neprázdný text včetně samotných mezer zůstane V1.
  Existující samostatný detail V2 se otevře se svým ID a vlastním metrem.
  Při více odkazech lze měnit vlastnosti taktu, sdílený obsah je až do
  zavedení volby rozsahu změny v TV2.3 chráněný před přepsáním.
- **Uložit** v mřížce vrací návrh editoru taktu. **Použít** nebo **Přidat takt**
  ověří celou výslednou mapu a zapíše do pracovní kopie takt i položku
  katalogu jako jeden krok Zpět. Při prvním detailu V2 vznikne schéma 3.
  Zrušení na obou úrovních ponechá předchozí stav. Teprve **Uložit tabelaturu**
  vytvoří novou revizi. Historie se nepřepisuje.

### Ovládání a přesnost

Společné okno a jednořádková klávesnice T01 a T02 používají centrální definice
`Vz2BarDetail.strokes`. Symbol zůstává aktivní. Pomlčka zapíše `null`, ghost
note zabere jednu buňku. **Vymazat** zachová nástroje, jejich názvy a pořadí.
**Zpět** vrací až 100 kroků otevřené mřížky včetně smazání úderů a změn řádků.

**+ Řádek** přidá prázdný řádek bez přiřazeného nástroje. Přes název se
vybírá nástroj z katalogu, zadává vlastní název, mění pořadí a odstraňuje
řádek. Odstranění s údery vyžaduje potvrzení. Přetažení za název nebo
tlačítka **Výš** a **Níž** přesunou celý řádek i s ID. Více řádků může mít
shodný nástroj. Při posunu osnovy zůstávají názvy a číslování dob viditelné.
Na dotykové obrazovce se okno pokusí zamknout orientaci na šířku, při
nedostupnosti zámku zajistí otočení CSS.

`js/vz2-beat-score.js` odvozuje hustotu jako počet pozic na celou notu.
Pro pozici `i` od nuly je nová pozice `i × nová hustota / stará hustota`.
Přenášejí se jen celá čísla v rozsahu nové osnovy. Při ztrátě editor předem
ukáže počet a až pět příkladů s řádkem, pozicí a symbolem. Odmítnutí zachová
i původní volbu metra a členění. Změna metra detailu nemění metrum taktu.
`Vz2BeatScore.render(score, editor)` vytváří mřížku pro úpravy, volání
bez druhého argumentu stejnou notaci bez ovladačů. Zapojení čteček v aplikaci
patří do TV2.4.

### Automatické ověření TV2.2

Spustit se stejnými proměnnými prostředí jako TV2.1. Zápis V2 byl zapnutý
výhradně v dočasné kopii PHP aplikace nad izolovanou MariaDB.

```sh
node _pomocne/tests/vz2_tv22.test.js
VZ2_TEST_SUITE=tv22 node _pomocne/tests/vz2_integration.test.js
node _pomocne/tests/vz2_workspaces.browser.test.js --beat-grid
node _pomocne/tests/vz2_workspaces.browser.test.js --beat-grid --beat-touch
```

| Test | Výsledek |
|---|---|
| Model TV2.2 | 2 500 převodů mezi 50 kombinacemi metra a členění včetně zpětné kontroly, stabilní ID, atomické uložení, ochrana V1 a sdílené položky, Zpět. |
| Chromium, PHP, MariaDB (`tv22`) | 23 kontrol včetně společného úvodu. Ověřený vypnutý a zapnutý zápis, zrušení v obou oknech, všechny symboly, přesun a úpravy řádků, varování při ztrátě, dvě uložení s opětovným načtením, shoda V1 a nezávislé metrum. Samostatně ověřena notace bez tlačítek. |
| Dotyková emulace v `tv22` | 390 × 844, 320 × 568 a 768 × 1024 v obou orientacích, zamítnutý zámek orientace, dotykový zápis a přetažení, 21 řádků s dvaatřicetinami a dostupnou poslední pozicí. |
| Regrese | `tv21` 25 kontrol, `songmap` 29 kontrol, PHP 42 kontrol, JS model mapy, editor V1, 49 přijatých a 40 odmítnutých vstupů JS a PHP. Kontrola 91 kartiček, syntaxe a rozdílů bez chyb. |
| T01 a T02 | Původní testovací mapa měla neplatná ID a `fill: null`. Po opravě vstupu na platnou historickou mapu prošel test desktopu a dotykové emulace bez uvolnění validace. |

### Praktická kontrola před nasazením

Na telefonu a tabletu zbývá vyzkoušet obě orientace, skutečný zámek a jeho
uvolnění, náhradní otočení, přetažení prstem i posun na okraji dlouhé osnovy,
zadávání vlastního názvu při zobrazené klávesnici a hustou mřížku.
Na desktopu ověřit čitelnost, myš a ovládání klávesnicí. Automatizace
neověřila fyzická zařízení ani nasazenou Alfu a Betu. Sdílený zápis zůstává
vypnutý. Nebyla provedena změna databáze, push ani nasazení.

## TV2.3 – Sdílené detaily

Etapa navazuje na schválenou TV2.2 na větvi `vz2.7.2-2a` od commitu
`a414704856b5a21c98033535857e32059dc0a8ca`. Dokončuje R11 a upozornění
podle R02. Datový formát, tabulky, kontrola revize a serverová ochrana
zápisu zůstávají stejné. Dočasný režim pouze pro čtení sdíleného obsahu
v editoru TV2.2 končí jen v prostředí s povoleným zápisem V2.

### Jak pracovat s detailem

- **Kopírovat detail** a **Použít detail na vybrané takty** připojí vybrané
  takty ke stejnému ID. Stejné vazby a takty s neprázdným textem V1 se
  nenabízejí jako cíl. Nahrazení jiné vazby V2 vyžaduje potvrzení.
  U rozpracovaného zdroje lze nejprve potvrdit **Použít a kopírovat**.
- Při rozdílném čitateli nebo jmenovateli se před připojením ukážou obě
  metra. Lze se vrátit k výběru. Připojení nezmění ani jedno metrum.
  Neurčené metrum taktu neznamená nesoulad. Při kopírování celých taktů
  nebo pasáží se přenáší i metrum zdrojového taktu. Upozornění platí
  také pro duplikování a pro přepis již existujících taktů.
- U společného detailu je počet taktů v editoru, v náhledu detailu
  a ve Výpisu detailů. V historii se počítá z právě zobrazené revize.
  **Upravit pro všechny** mění jednu katalogovou položku pod původním ID.
  **Osamostatnit a upravit** po uložení v mřížce a potvrzení taktu vytvoří
  nové ID, i když se žádný úder nezměnil. Zrušení mřížky zachová původní vazbu.
- **Odpojit detail** připraví po potvrzení odstranění vazby pouze z tohoto
  taktu. **Vrátit změny detailu** obnoví původní návrh před potvrzením taktu.
  V mapě vrátí **Zpět** celou operaci včetně položek katalogu.
- **Kopírovat do jiné skladby** uloží snímek do paměti otevřené stránky.
  Ve stejné kartě otevřít jinou skladbu přes seznam skladeb a v režimu
  **Edit** zvolit **Vložit nezávislou kopii**. Jedno vložení do více taktů
  vytvoří v cíli jednu novou položku. Tyto takty ji sdílejí jen mezi sebou.
  Úprava cíle nezasáhne zdroj. Po vložení, zahození kopie nebo obnovení
  stránky se snímek uvolní. Není uložený v systémové schránce ani na serveru.
- Teprve **Uložit tabelaturu** přidá novou revizi. Starý text V1 se dál
  kopíruje jako text. Nahrazení V1 pomocí editoru V2 patří do TV2.5.

### Identita, úklid a historie

`Draft.usage` počítá vazby přes všechny sekce. Rozhoduje ID v rámci mapy.
Shodné řádky, názvy ani údery nikdy nespojí nezávislé položky. Při přenosu
do jiné skladby vznikne hluboká kopie s novým ID detailu. ID řádků mají
platnost uvnitř detailu. Kopírování celých taktů a sekcí v jedné skladbě
ponechá odkaz na místní katalog. Přesun nemění identitu.

`collectUnused` porovnává vazby před dokončenou operací a po ní. Odstraní
jen položky, které operací ztratily poslední odkaz. To platí i při přepsání
překrývajících se rozsahů, přepsání cílové sekce a odstranění taktů.
Dříve uložené položky bez vazby se při nesouvisející změně nemažou.
Připojení více cílů, import a osamostatnění ověří kandidátní mapu včetně
velikosti před změnou pracovního stavu. Historické snímky se neupravují.

### Ověření TV2.3

Použít stejné izolované prostředí a proměnné jako v TV2.1.

```sh
node _pomocne/tests/vz2_tv23.test.js
VZ2_TEST_SUITE=tv23 node _pomocne/tests/vz2_integration.test.js
```

| Ověření | Výsledek |
|---|---|
| Model TV2.3 | Prošlo 17 operací s kontrolou výsledku a Zpět, včetně opakovaných kopií, přesunů, překryvu rozsahů a odstranění poslední vazby. Navíc ověřeny neplatné cíle, izolace importu a odmítnutí překročení 1 MiB bez změny mapy. |
| Chromium, PHP, MariaDB | Prošlo 23 kontrol včetně 16 společných úvodních. Dvě skladby, výběr více cílů, rozdílná metra, náhrada odkazu, takt i sekce, společná úprava, osamostatnění a odpojení. Ověřeno otevření jiné skladby v téže kartě, úprava přenesené kopie a nezměněný zdroj. |
| Historie | Porovnáno kompletní tělo pěti revizí. Obnova druhé vytvořila šestou. Náhled čtvrté revize ukázal tehdejší tři vazby, obnovená mapa čtyři. |
| Dotyková emulace | Při 360 × 740 prošlo osamostatnění bez změny zápisu, použití rozpracované kopie, připojení, dvě vrácení a kontrola, že se nic samo neuložilo. |
| Regrese | TV2.1 25 kontrol, TV2.2 23 kontrol, mapa a detail 29 kontrol. Prošly také jednotkové testy TV2.1 a TV2.2, mapy, textu V1, 42 kontrol PHP a kontrola 91 kartiček nápovědy. |

Regresní chyba nebyla zjištěna. Prakticky zbývá na fyzickém telefonu, tabletu
a desktopu ověřit čitelnost volby rozsahu, přesnost výběru cílových taktů,
zrušení upozornění a přenos při přepínání skladeb. Nasazená Alfa a Beta
nebyly testovány. Zápis schématu 3 zůstává v konfiguraci vypnutý. Postup
nasazení a návratu výše se nemění. Grafické čtečky a barevné označení
sdílených taktů zůstávají pro TV2.4.

## TV2.4 – Grafické zobrazování a barevné rozlišení

Výchozí commit na větvi `vz2.7.2-2a` je `242db8c392e81a677bdc966d4e9890bd075912a3` (TV2.3).

### Obsah a sdílení v mapě

- **R03** Tečka u taktu s V2 odpovídá výsledku `hasHits` v aktuálním konceptu.
  Alespoň jeden úder včetně doplňkového symbolu stačí. Samotné řádky,
  popisky a prázdné pozice nestačí. Po potvrzení taktu i po Zpět se stav
  promítne do všech instancí. U V1 platí původní označení uloženého textu.
- **R12** V nabídce Tabelatury s katalogem V2 je volba **Barvy sdílených detailů**.
  Výchozí stav je vypnuto. V režimech HRÁT i UPRAVIT získá každý takt s vícekrát
  použitým ID detailu vnitřní rámeček 1 px, včetně sdílené prázdné osnovy.
  Symboly, tečka obsahu a pozadí výběru zůstávají samostatné.
- `Vz2SongMapModel.sharedColors` vybírá z 12 odstínů podle ID detailu.
  Při kolizi hledá nejméně použitý odstín v pořadí odvozeném od ID.
  Při prvním přiřazení prochází katalog nezávisle na pořadí taktů.
  Při úpravách si mapa pamatuje přidělené barvy. Po vyčerpání palety
  se odstíny opakují. Shodu vazby u zápisů s údery lze ověřit ve Výpisu detailů.
- Volba se ukládá v prohlížeči do `localStorage` pod klíčem
  `VZ2.cachePrefix + VZ2.userId + ':song-map:shared-colors'`.
  Od TV2.6 se pod stejným klíčem doplněným o `':' + collection.id` ukládají
  dvojice ID a odstínu sdílených detailů aktuální uložené mapy. Při kolizi
  po kopírování už po načtení nevymění barvy. Koncept a náhled starší
  revize do úložiště nezapisují.
  Při nedostupném úložišti platí do opuštění stránky. Funguje i pro čtenáře
  bez oprávnění k zápisu. Volba ani odstíny se nezapisují do revizí mapy.

### Společné zobrazení R10

Editor i čtecí režim používají `Vz2BeatScore.render` a společné styly
`css/vz2-beat-score.css`. Funkce `reader` zobrazí metrum, doby, názvy a údery
bez tlačítek editoru a klávesnice. Široká osnova se posouvá uvnitř náhledu.
Názvy zůstávají vlevo a číslování dob dole. Funkce `listReader` omezuje první
vykreslení seznamu na 12 000 buněk. Další osnovy vytvoří při rozbalení
a uvolní po sbalení. Tím se nemění limity dokumentu.

| Místo | Zobrazení |
|---|---|
| Mapa skladby a historie | Grafika v HRÁT, při zápisu poslechem, v náhledu upravovaného taktu a v otevřené revizi podle jejího katalogu. V1 zachovává původní text a volbu velikosti písma. |
| Výpis detailů | Jeden záznam na použité ID V2 s údery. Každý odkaz vrací uživatele na příslušný takt. Shodné zápisy s různými ID zůstávají zvlášť. Seskupování textů V1 zůstává stejné. |
| Přehled v aplikaci, samostatný Přehled a Hraní | Každý výskyt u příslušného taktu využívá `detail_ref` a katalog `map_details`. Text V1 zůstává čitelný vedle V2. |
| Soubory a porovnání při konfliktu | `mapPreview` doplňuje zápisy a čísla taktů. Původní JSON lze rozbalit. U neznámých nebo poškozených dat zůstává k dispozici zdroj. |

### Ověření TV2.4

Použít izolované prostředí z TV2.1 s PHP, MariaDB a Chromiem.

```sh
node _pomocne/tests/vz2_tv24.test.js
VZ2_TEST_SUITE=tv24 node _pomocne/tests/vz2_integration.test.js
```

| Ověření | Výsledek |
|---|---|
| Model | Prošly přesun, kopie, osamostatnění, Zpět, změna pořadí sekcí a taktů, prázdná osnova, úder a rozdělení barev mezi 31 sdílených ID. |
| Chromium, PHP, MariaDB | Prošlo 23 kontrol včetně 16 společných úvodních. Ověřen Výpis detailů s odkazy, shodné zápisy s různými ID, náhledy, změny konceptu, výběr, zapnutí a vypnutí barev po obnovení stránky, oddělení účtů a rozbalení dlouhého seznamu. |
| Rozložení | Desktop 1440 × 940 a dotyková emulace 360 × 740. Ověřen posun k poslednímu úderu v 5/4 se 40 pozicemi a viditelností názvů. Přehled, Hraní a Soubory nepřetékají mimo šířku stránky. Po čtení zůstalo tělo dokumentu i číslo revize beze změny. |
| Regrese | TV2.1 prošla 25 kontrolami, TV2.2 a TV2.3 každá 23. Mapa a detail 29, Přehled 40, Hraní 18 a Soubory 21. Prošly samostatné testy modelů, editor V1 včetně dotyku, 42 kontrol PHP a kontrola 91 kartiček nápovědy. |

Při testování se opravilo mizení názvů na konci široké osnovy a obsazování
barev samostatnými detaily. V historii ověřují testy TV2.1 a TV2.3 přímo
ID, řádky, údery a členění vykreslené revize.

**Nález TV2.4, opraveno v TV2.6.** Při opakovaném načítání v lokálním
testu se občas katalog vrátil dříve, než se spustil skript režimu do auta.
V `vz2.js` pak chyběl objekt pro `Vz2CarMode.sync`. Test TV2.4 proto odesílá
požadavek na katalog až po `DOMContentLoaded`. Pořadí startu aplikace
se v TV2.4 neměnilo. TV2.6 opravila start a odstranila čekání z testů.

Na fyzickém telefonu, tabletu a desktopu zbývá zkontrolovat čitelnost
jemného členění, dotykový posun a odlišení rámečků od výběru ve světlém
i tmavém motivu. Přímé porovnání při konfliktu s V2 nebylo prakticky
ověřeno. Nasazená Alfa, Beta ani produkční data nebyly testovány.
Bez změn databáze a postupu návratu. Zápis schématu 3 zůstává vypnutý.

## TV2.5 – Šablony, textový náhled a nahrazení V1

Výchozí commit na větvi `vz2.7.2-2a` je `8458ce4021848954a25d187cdecb1d778767406b` (TV2.4).

### R04 – Text

Tlačítko **Text** generuje náhled z aktuálního konceptu. Nad zápisem je
metrum a členění. Svislice oddělují doby. Sloupec s `(o)` je rozšířený
ve všech řádcích, pořád jde o jedinou pozici. Pomlčka zastupuje prázdné
místo. Nástroje se zobrazují podle stejných pravidel jako v mřížce.
Náhled je pouze pro čtení. Při zamítnutí přístupu ke schránce se text
označí k ručnímu zkopírování. Náhled se neukládá do mapy.

### R08 – Sestavy nástrojů

Vestavěné sestavy jsou Základ (HH, SD, BD), Rock (CR, RD, HH, SD, T1,
T2, FT, BD) a Jazz (RD, HH, SD, BD, HF). Výchozí sestava zůstává stejná.
`Vz2BeatScore.templateRows` vybírá pouze dvojice `instrument` a `label`
v pořadí řádků. Identifikátory, metrum, členění a údery se nepřenášejí.

Při použití šablony se řádky se stejným nástrojem a názvem párují
v pořadí výskytu. Každý se použije nejvýše jednou a zachová své ID i údery.
Nové řádky dostanou vlastní ID a prázdné pozice podle aktuálního členění.
Nepřiřazené řádky s údery zůstávají na konci, nepřiřazené prázdné řádky
se vypustí. Změnu vyplněného detailu lze zrušit před použitím i vrátit
jedním krokem Zpět. Překročení limitu detailu se odmítne před změnou.

#### Kapelní šablony

Po schválení byla připravena migrace
[`018_vz2_beat_templates.sql`](../../migrations/018_vz2_beat_templates.sql).
Tabulka `vz2_beat_templates` (InnoDB, utf8mb4) je společná pro kapelu.
Má vlastní číselné `id`, jedinečný `name` do 200 znaků, `body` typu MEDIUMTEXT,
`revision` od 1, vazby `created_by` a `updated_by` na `users` a časy UTC
`created_at`, `updated_at`. Není svázaná se skladbou ani s historií map.

Příklad úplného těla šablony v první verzi formátu

```json
{"version":1,"rows":[{"instrument":"HH","label":""},{"instrument":"HH","label":"Druhá HH"},{"instrument":null,"label":"Vlastní"}]}
```

- Limit těla je 64 KiB v UTF-8. Povinný je alespoň jeden řádek. Platí
  stejný katalog nástrojů a kontrola názvu jako pro detail. Vlastní
  název smí mít do 200 znaků. Přebytečná pole včetně úderů, poznámek či ID,
  duplicitní klíče a nepodporované verze server odmítne. Poškozenou
  uloženou šablonu nelze přepsat starším klientem.
- Přes `php/ajax/vz2_content.php` načte `GET action=beat_templates`
  seznam metadat. S parametrem `id` vrátí vybranou sestavu i revizi.
  Při rychlé změně výběru se opožděná odpověď předchozí volby zahodí.
  Při nedostupném úložišti zůstanou k dispozici vestavěné sestavy.
- `POST action=beat_template_save` vyžaduje CSRF, název a řetězec `body`.
  Nová šablona má v požadavku `revision=0` a žádné ID. Aktualizace vyžaduje
  `id` a načtenou revizi. Vybraný řádek se při změně zamyká. Konflikt revize
  nebo názvu vrátí HTTP 409. Uložení a záznam do stávajícího auditu
  proběhnou v jedné transakci. Číslo revize šablony slouží ke kontrole
  souběhu. Historie detailů je nadále součástí úplných snímků map.
- Osobní účty s právem `edit_text` mohou sestavy vytvářet a používat.
  Aktualizovat může autor nebo správce po potvrzení. Host přístup nemá.
  Server vyžaduje povolení V2, zápis navíc běžný přepínač zápisů.
  **Uložit novou šablonu** i **Aktualizovat šablonu** převezmou aktuální
  řádky editoru. Tyto akce jsou samostatné a platí i po zrušení změn taktu.
  Použitá sestava zůstane součástí detailu i po pozdější změně šablony.

#### Nasazení a návrat pro TV2.5

Migrace byla spuštěna pouze v izolované testovací databázi. Po schválení
nasazení se v plánovaném okně se zastavenými zápisy a zálohou provede
jednou na společné databázi. Migrace přidá pouze novou tabulku.
Manifest úplného balíčku uvádí 018, SQL je mimo veřejný web v `2_migrace/`.
Aktuální `vz2_preflight.php` počítá s 20 tabulkami VZ2 a kontroluje
sloupce šablon i jedinečnost názvu. Původní kontrola 19 tabulek po
migraci ohlásí rozdíl. Migrace 017 pro přihlašování je nezávislá.

Po aktualizaci obou aplikací platí podmínky uvedené výše v oddílu Zápis,
nasazení a návrat. Samotné přidání tabulky zápisy nepovolí. Při návratu
vypnout zápisy schématu 3 na obou serverech, ponechat tabulku i její data
a použít verzi schopnou číst všechny již uložené mapy. Historii nepřepisovat.

### R09 – Ruční nahrazení

Volba **Nahradit detailem V2** je dostupná při povoleném zápisu V2.
V1 se otevře jako sbalitelná předloha nad prázdnou mřížkou. Konce
řádků se sjednotí jen pro zobrazení. Automatický převod ani import
poznámek neprobíhá. Nový nebo změněný text, který ještě nemá
uloženou revizi, je potřeba nejprve uložit, aby byl zachován v historii.

Po **Uložit** editor požádá o potvrzení včetně upozornění na prázdnou
osnovu. **Vrátit změny detailu** obnoví text ve formuláři. Po potvrzení
taktu vznikne v konceptu nové ID a vazba. Zpět vrátí původní mapu
i katalog. Teprve **Uložit tabelaturu** vytvoří novou revizi.
Předchozí revize se nemění. Běžné kopírování V2 přes V1 zůstává blokované.

### Ověření TV2.5

V izolovaném prostředí z TV2.1 s PHP, MariaDB a Chromiem lze spustit

```sh
node _pomocne/tests/vz2_tv25.test.js
VZ2_TEST_SUITE=tv25 node _pomocne/tests/vz2_integration.test.js
```

- Model prošel pro 50 kombinací metra a členění se třemi sestavami.
  Ověřeno zachování duplicit, pojmenovaných řádků a úderů, nezávislost
  na pozdější změně objektu šablony, ochrana neuloženého textu a Zpět.
- Integrace prošla 26 kontrolami včetně 16 společných úvodních. Ověřen
  vypnutý zápis, předloha nad prázdnou osnovou, zrušení a potvrzení,
  skutečná schránka Chromia i ruční výběr, návrat v editoru a mapě,
  uložení a opětovné načtení. Tělo první revize zůstalo přesně zachované.
  Při startu testu se používá stejná synchronizace katalogu jako v TV2.4.
- Dva účty a dvě skladby ověřily přenos sestavy bez úderů, použití názvů
  a nezávislost uložených detailů. Prošly kontroly práv, CSRF, formátu,
  kolize jmen, dvou zápisů nad stejnou revizí, opakované migrace,
  odmítnutí přepisu neznámé verze a práce bez tabulky kapelních šablon.
- Regrese TV2.1 až TV2.4 prošly postupně 25, 23, 23 a 23 kontrolami.
  Mapa a detail prošly 29 kontrolami, PHP 42 a nápověda kontrolou 91 karet.
- Ověřen desktopový rozměr 1440 × 940 a dotyková emulace 360 × 740.
  Prošel původní editor V1 včetně dotykové emulace i kontrola úplného
  lokálního balíčku. Na fyzickém telefonu a tabletu zbývá vyzkoušet
  zadávání názvu s otevřenou klávesnicí, přepínání předlohy a přístup
  ke schránce. Nasazená Alfa a Beta ani produkční data nebyly testovány.
  Zápis schématu 3 zůstává v repozitáři vypnutý.

## TV2.6 – Závěrečný audit a testování

Výchozí commit `eaea565fd192811190059cc0238f3c4326d7f9e3`. Audit ověřil
také porovnání při konfliktu V2, limity kopií a obnovu mezi dvěma lokálními
instalacemi. [Výsledky, omezení, postup nasazení a návratu](tabelatura-v2-zaverecny-audit.md).

## Stav etap

- TV2.1 – Datový model a kompatibilita ✅
- TV2.2 – Grafický editor V2 a T03 ✅
- TV2.3 – Sdílené detaily ✅
- TV2.4 – Grafické zobrazování a barevné rozlišení ✅
- TV2.5 – Šablony, textový náhled a nahrazení V1 ✅
- TV2.6 – Závěrečný audit a testování ✅

TV2.6 je připravena ke schválení. Praktické ověření na zařízeních a kontrola
obou skutečných instalací před povolením zápisu zůstávají otevřené.
