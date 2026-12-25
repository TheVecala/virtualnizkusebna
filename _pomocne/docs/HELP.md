# Kartičková nápověda Zkušebny

Hlavní nápovědu otevřeš z nabídky Zkušebny. Kontextové otazníky otevírají tematické kartičky. Odkazy tvoří síť, takže jedna kartička může být dostupná z více míst.

## Vrstvy a soubory

| Vrstva | Soubory a odpovědnost |
| --- | --- |
| Struktura | `help/catalog.json` obsahuje úvodní ID, oblasti a kontexty. `help/cards/<oblast>.json` určuje ID kartiček, vazby, typy komponent, tematické štítky a ID ilustrací. |
| Jazyk a obsah | `help/locales/cs.json` drží české nadpisy, text, popisky odkazů, alternativní texty, popisky ilustrací a texty rozhraní. |
| Grafické podklady | `help/images/` obsahuje obrázky bez textu. `help/images/catalog.json` přiřazuje ilustracím soubory, rozměry a pozice popisků. Mapa skladby používá vykreslování symbolů z `js/vz2-song-map-svg.js`. |
| Načtení a kontrola | `php/inc/card_help.php` spojí strukturu, vybraný jazyk a grafické podklady do katalogu pro stránku. Stejnou kontrolu spouští `_pomocne/tools/check_help.php`. |
| Prezentace | `js/card-help.js` vykresluje obsah i modální šablonu. `css/card-help.css` určuje vzhled. Čtyři části dialogu a hlavní šipky vytváří společná šablona. |
| Navigace | Stav a operace nad historií jsou v `createNavigation` v `js/card-help.js`. Modul pracuje s ID a nezná DOM ani obsah kartiček. |
| Administrace | `admin-help.php`, `js/admin-help.js` a `css/admin-help.css` zobrazují stejný lokalizovaný katalog a používají stejný vykreslovač obsahu i náhled. |

PHP předá katalog jako neaktivní JSON. Vykreslovač používá textové uzly a známé typy komponent. Otevření nápovědy nenačítá audio. Historie se ukládá do `sessionStorage` pod stávajícím klíčem `vz2:card-help:v1`. Zpět odebere poslední ID. Úvod nahradí historii jediným úvodním ID. Kontextový vstup začne vlastní procházení a administrátorský náhled zůstává v paměti dialogu. Chybějící ID v uložené historii vrátí uživatele na úvod.

## Formát struktury a překladů

ID oblasti, kartičky, kontextu, ilustrace, tematického štítku i textového klíče začíná malým písmenem ASCII a používá malá písmena ASCII, číslice a podtržítka. ID kartičky je unikátní v celém katalogu a zůstává stejné i po přejmenování nadpisu nebo přesunu do jiné oblasti.

`help/catalog.json` obsahuje `intro` (ID kartičky), `areas` (seznam ID souborů bez přípony) a `contexts` (mapa ID kontextu na ID cílové kartičky). Příklad objektu uvnitř `help/cards/<oblast>.json`:

```json
{
  "id": "recordings_segments",
  "title": "@title",
  "topics": ["recordings", "segments", "playback"],
  "content": [
    {"type": "paragraph", "runs": ["@description", {"strong": "@boundary"}]},
    {"type": "image", "art": "segment", "alt": "@image_alt"}
  ],
  "links": [
    {"label": "@download", "target": "offline_full_recording"}
  ]
}
```

Hodnota `@klíč` odkazuje na řetězec v `cards.recordings_segments.klíč` ve vybraném jazykovém souboru. Do struktury zapisuj odkazy na text, pořadí komponent a význam zvýraznění. Popisky oblastí a kontextů patří do map `areas` a `contexts` v jazykovém souboru. Texty rozhraní patří do `ui` a `admin`. Překlad zachovává klíče i zástupné parametry jako `{area}` nebo `{count}`. Diagnostika strukturální kontroly je určená vývojářům a používá češtinu.

### Podporované komponenty

| Typ | Struktura |
| --- | --- |
| `paragraph` | `runs` s odkazy na text a případnými objekty `{"strong":"@klíč"}`. Mezery a interpunkce patří do textu. |
| `warning` | `runs` ve stejném formátu jako odstavec. Společná šablona ho používá pro důležité důsledky operací. |
| `icon` | `name` je název ikony Tabler bez předpony `ti-`. `label` je doprovodný text. |
| `image` | `art` je ID v katalogu ilustrací. `alt` je alternativní text. |
| `example` | `controls` jsou neinteraktivní ukázky. `play` má `source` (`offline` nebo `web`), `button` má `label` a volitelnou `icon`, `range` má `label` a číselnou `value` od 0 do 100. Volitelné jsou `title` a `runs`. |
| `download_flow` | `entries` je seznam lokalizovaných názvů skladeb. |
| `icon_rows` | `items` obsahuje `icon`, `title` a `runs` pro každý řádek. |
| `comparison` | Právě dvě `items` s `icon`, `title` a `caption`. |
| `matrix_example` | `axis`, `songs` a `rehearsals` jsou textové odkazy. Dvourozměrné `counts` obsahuje počty záznamů, nula představuje prázdnou buňku. |
| `song_map` | `alt` a `sections` s lokalizovaným `title` a až osmi `bars` v řádku. Symboly mají ID `hihat`, `ride`, `fill`, `pause`, `crash`, `stop` a `rest`. |

Ilustrace ukládej lokálně do `help/images/`. Záznam v katalogu ilustrací obsahuje `file`, dvouprvkové `viewBox` s šířkou a výškou a mapu `labels`. Každý popisek určuje ID a trojici `[x,y,zarovnání]` v souřadnicích obrázku, kde zarovnání je `start`, `middle` nebo `end`. Text popisku patří pod `art.<ID ilustrace>.<ID popisku>` v jazykovém souboru. SVG kresli pomocí místních tvarů bez skriptů, externích odkazů a textů. Alternativní text patří ke konkrétní kartičce.

## Jak rozšířit nápovědu

1. Vyber tematický soubor. Novou oblast přidej do seznamu `areas`, její název do jazykového souboru a vytvoř k ní vlastní soubor.
2. Zvol stabilní ID a věcné štítky podle skutečné funkce v kódu. Přidej komponenty a jejich texty do jazykového souboru. Při úpravě zachovej ID kartičky.
3. Přidej jeden až tři odkazy s krátkým popiskem. Cíl může ležet v jiném souboru. Všechny kartičky zapoj do sítě. Cykly jsou přípustné.
4. Kontextový vstup přidej do `contexts` v katalogu, pojmenuj ho v jazykovém souboru a v rozhraní použij tlačítko s `type="button"`, `data-card-help="id_kontextu"` a `aria-haspopup="dialog"`. Sdílený mechanismus doplní čitelný popisek. Pro dynamicky vytvořené tlačítko použij `Vz2CardHelp.labelContext`. Tlačítko s prázdným `data-card-help` pokračuje v běžné historii.
5. Ověř popisy v rozhraní a spusť `php _pomocne/tools/check_help.php`. Chyby vrací nenulový kód. Nedostupné kartičky a kartičky bez příchozí vazby se vypisují jako upozornění.

Další jazyk přidáš vytvořením jazykového souboru se stejnými klíči. Při výběru jazyka na serveru lze předat jeho kód do `card_help_catalog`. Struktura i ID zůstávají společné. Alternativní šablona může použít stejný lokalizovaný katalog a vykreslit jeho komponenty po svém. Obsah ani strukturu pro jiné šablony neduplikuj. Šipky, popisek „POKRAČUJ NA“, Zpět a Úvod určuje společná modální šablona.

Při přidání, změně nebo odstranění uživatelské funkce zkontroluj dotčené kartičky a potřebnou aktualizaci zahrň do stejné změny. Pro automatizovanou kontrolu lze porovnávat štítky `topics` a přeložené texty se změnami kódu. Přehled v administraci slouží ke kontrole a náhledu. Obsah upravuj v Gitu.

## Spolupráce členů kapely

Oblast `collaboration` je dostupná z rozcestníku Další funkce. Propojuje Skladby, Zkoušky, Nahrávky, Looper, Text a akordy, Mapu skladby, Matici a Historii hraní.

- `discussion` se otevírá z panelu Diskuse i z editoru příspěvku.
- `comments` se otevírá z editoru časové poznámky.
- `ideas` se otevírá z lišty Nápadů.
- `document_history` se otevírá z editoru dokumentu a z dialogu Historie mapy.

Dynamické otazníky vytváří `Vz2CardHelp.createTrigger`. Sdílený mechanismus je otevírá ve stejném dialogu jako statické vstupy. Ilustrace spolupráce, nápadu a časové osy jsou lokální SVG. Ukázky poznámek a diskusí jsou smyšlené texty v jazykovém souboru. Do kartiček vkládej pouze demonstrační příklady.

Při úpravě pravidel autorství porovnej odpovídající kartičky s kontrolami na serveru. Společné popisky kolekcí kontroluj v `php/inc/vz2_song_details.php`, práva k nahrávkám a přílohám ve `vz2_core.php` a `vz2_storage.php`, poznámky ve `vz2_timestamp_intervals.php` a dokumenty, diskusi i Nápady ve `vz2_content.php`. Ověř také, které ovládací prvky klient zobrazuje jednotlivým rolím. Ukázky v nápovědě popisují dostupné akce a obecné principy.

## Správa nahrávek, souborů a serveru

Rozcestník Poslech a procvičování odkazuje přes Nahrávky a soubory na kartičky ve třech oblastech `management`, `management_removal` a `management_server`. Navazují na přehrávání, úložiště v zařízení, úseky, skladby, zkoušky, Matici, Mixér a role.

- `upload` a `attachments` používají společný otazník v dialogu vkládání. Přílohy mají také jeden vstup nad seznamem.
- `recording_management` je v akcích běžné nahrávky. Vícestopá nahrávka používá stávající vstup `multitrack` s novými vazbami.
- `collection_management` se otevírá při vytváření skladby nebo zkoušky.
- `file_operations` patří k panelu nedokončených operací.
- `files` je na stránce Soubory a `storage_admin` v sekci Server v Administraci. Tyto stránky načítají stejný dialog přes `php/inc/card_help_assets.php`.

Kartičky o administraci vysvětlují účel nástrojů a označují role, které je mohou použít. Katalog nápovědy je statický. Nevkládej do něj aktuální výpisy operací, cesty serveru, interní nastavení, přístupové údaje ani data lidí z kapely.

U nevratné operace použij `warning` tam, kde čtenář potřebuje před potvrzením znát dopad. Vysvětli zvlášť místní kopii, fyzické audio, evidovaný zápis a vazby v historii. Uveď oprávnění, potvrzení a možnost návratu. Ukázky ovládání zůstávají neinteraktivní. Schémata kapacity označ jako příklady. Parametry příkladu velikosti zvuku patří do lokalizovaných popisků a alternativního textu.

Při změně vkládání, přesunu, přejmenování nebo odstranění porovnej text kartiček s kontrolami v `php/inc/vz2_media.php`, `php/inc/vz2_core.php`, `php/inc/vz2_storage.php`, `php/inc/vz2_timestamp_intervals.php` a s ovládáním v rozhraní. Nevratné změny zkoušej s vlastní testovací databází a testovacím úložištěm.

## Průvodce a Mapa nápovědy (beta)

Vstup **Začínám se Zkušebnou** používá stejný dialog jako běžná nápověda.
Rozcestník určuje `guide.start` v `help/catalog.json`. Jeho odkazy v
`help/cards/intro.json` určují pořadí větví, jejich lokalizované názvy a první
kartičky. Do `guide.routes` přidej pod ID první kartičky pole ID následujících
kroků v pořadí průchodu. První krok se v poli neopakuje. Například
`"recordings_full": ["recordings_segments"]` má dva kroky. Pro další větev
potřebuje rozcestník volný odkaz (nejvýše tři). Novou kartičku přidej jednou do
souboru oblasti, překlady do `cards.<id>` v češtině a odkaz i do běžné sítě.

Volba `"hideGuideTitle": true` v kartičce skryje nadpis jen při průchodu
průvodcem. Mapa, tlačítka a běžná nápověda dál používají její název.
V katalogu ilustrací může `badge` obsahovat souřadnice a rozměry rámečku
`[x, y, šířka, výška]` v jednotkách obrázku pro delší popisek.

PHP ověřuje cíle a sestaví úplné trasy. `help-map.php` z nich při načtení
vykreslí uzly a pomocí `css/help-map.css` spojnice. Úprava pořadí nebo nadpisu
se tedy promítne i do mapy. Tlačítka uzlů předávají ID větve a index kroku.
Průvodce má vlastní pozici v paměti dialogu. Z posledního kroku se vrací na
rozcestník. Běžné odkazy a uložená historie zůstávají nezávislé. Mapa je pro
přihlášené uživatele včetně hostů ve všech prostředích.

Ukázky ovladačů mohou používat `highlight` pro zvýraznění, `stored` pro místní
kopii a názvy ikon `punk-…` pro kresby aplikace. Výřezy používají zkušební
data a lokalizované popisky. Při změnách kontroluj také úzký displej.

Vedle kontroly katalogu spusť `node _pomocne/tests/vz2_workspaces.browser.test.js --card-help`
a na vyhrazené testovací MariaDB `node _pomocne/tests/vz2_integration.test.js --card-help`.
Testy vyžadují PHP, Playwright a Chromium. Integrační test používá `PHP_BIN`
a `VZ2_TEST_DB_PORT` pro vlastní dočasnou databázi.

### Podklady pro další revizi

Podrobné původní texty jsou v revizi `c2a42b08` v `help/locales/cs.json`.
K další revizi zbývá rozcestník Poslech a procvičování, Playlisty a Rychlý
poslech, částečně uložené sady, řazení, omezení formátů a vytváření křivek.
Při revizi Nedokončených operací připomenout kontrolu seznamu po přerušení
vkládání a možnost zopakovat jen tvorbu křivky při chybě JSON u uloženého audia.
