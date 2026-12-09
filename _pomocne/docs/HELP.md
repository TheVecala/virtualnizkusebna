# Kartičková nápověda Zkušebny

Hlavní nápovědu otevřeš z nabídky Zkušebny. Kontextové otazníky otevírají tematické kartičky. Odkazy tvoří síť, takže jedna kartička může být dostupná z více míst.

## Soubory a architektura

| Soubor | Úloha |
| --- | --- |
| `help/catalog.json` | ID úvodu, názvy oblastí a mapa kontextových vstupů |
| `help/cards/<oblast>.json` | Obsah kartiček v jedné oblasti |
| `help/images/` | Lokální ilustrace |
| `php/inc/card_help.php` | Načtení JSON, strukturální kontrola a předání katalogu stránce |
| `js/card-help.js`, `css/card-help.css` | Společný dialog, historie a vykreslování obsahu |
| `admin-help.php`, `js/admin-help.js`, `css/admin-help.css` | Přehled přístupný administrátorům |
| `_pomocne/tools/check_help.php` | Stejná kontrola spustitelná z terminálu |

PHP při vykreslení stránky předá katalog jako neaktivní JSON. Obsah se zobrazuje v jediném nativním dialogu pomocí DOM API. Texty jsou textové uzly a grafika načítá soubory v `help/images/`. Pro otevření se neposílá požadavek na audio ani na přehrávač. Stažené audio a historie nápovědy mají samostatná úložiště.

Navigace běžné nápovědy používá `sessionStorage` pod klíčem `vz2:card-help:v1`. Hodnotou je pole ID v pořadí návštěv. Kontextový vstup začne novou historii. Úvod nastaví historii na začátek a Zpět odebere poslední navštívené ID. Po obnovení stránky se stav načte při příštím otevření hlavní nápovědy. Pokud je uložená historie neplatná nebo některé ID zmizelo, použije se úvod. Náhled v administraci má samostatnou historii v paměti dialogu a při každém otevření začíná vybranou kartičkou.

## Datový formát

`help/catalog.json` je objekt se třemi povinnými poli.

- `intro` je ID úvodní kartičky.
- `areas` je mapa `ID oblasti → český název`. ID oblasti odpovídá názvu souboru bez přípony.
- `contexts` je mapa `ID kontextu → { "label": "Název místa v rozhraní", "target": "id_kartičky" }`.

Každý tematický soubor obsahuje neprázdné pole objektů. Pole uvedená v příkladu jsou povinná.

```json
[
  {
    "id": "recordings_segments",
    "title": "Co je úsek nahrávky?",
    "topics": ["recordings", "segments", "playback"],
    "content": [
      {"type": "paragraph", "runs": ["Úsek je označený ", {"strong": "začátek a konec"}, " nahrávky."]},
      {"type": "image", "file": "segment.svg", "alt": "Křivka s označeným začátkem a koncem úseku."}
    ],
    "links": [
      {"label": "Stažení nahrávky", "target": "offline_full_recording"},
      {"label": "Looper", "target": "looper_intro"}
    ]
  }
]
```

ID kartiček, oblastí, kontextů a štítků začínají malým písmenem ASCII a dále smí obsahovat malá písmena ASCII, číslice a podtržítka. ID kartičky musí být unikátní ve všech souborech. Po zveřejnění ho zachovej i při změně nadpisu nebo přesunu do jiné oblasti. Pro `topics` použij aspoň jeden stabilní štítek podle skutečné funkce v kódu.

### Povolené bloky obsahu

| `type` | Další pole |
| --- | --- |
| `paragraph` | `runs`, neprázdné pole textových řetězců nebo objektů `{ "strong": "zvýrazněný text" }` |
| `icon` | `name`, název ikony Tabler bez předpony `ti-`, a `label`, doprovodný text |
| `image` | `file`, název místního souboru bez adresáře, a `alt`, alternativní text |
| `example` | `controls`, neprázdné pole ovládacích prvků. Volitelně `title` a `runs` ve stejném formátu jako u odstavce |
| `download_flow` | `entries`, neprázdné pole názvů skladeb pro ilustraci jednoho stažení |

Ukázky ovládání jsou neinteraktivní. Povolené typy v `controls` mají vlastní pole.

- `{"type":"play","source":"offline"}` ukáže tlačítko Play pro zdroj `offline` nebo `web` se sdílenými barvami Zkušebny.
- `{"type":"button","label":"Smyčka","icon":"repeat"}` ukáže tlačítko s volitelnou ikonou Tabler a volitelným stylem `default`, `recording` nebo `mixer`.
- `{"type":"range","label":"Hlasitost stopy","value":70}` ukáže posuvník s celočíselnou hodnotou od 0 do 100.

Ilustrace ukládej do `help/images/` jako SVG, PNG, JPG, JPEG, WebP nebo AVIF. Použij malé ASCII znaky, číslice, podtržítka a pomlčky v názvu. SVG má mít `viewBox`, čitelný kontrast a lokální tvary bez skriptů, externích odkazů a písem. Ikony přebírej ze stávající sady Tabler. Do textových bloků piš prostý text.

## Přidání nebo úprava kartičky

1. Vyber tematický soubor. Novou oblast zaregistruj v `areas` a vytvoř k ní vlastní soubor.
2. Přidej stabilní ID a věcné štítky nebo vyhledej stávající kartičku podle ID. Ověř postup a názvy tlačítek ve skutečném rozhraní.
3. Napiš jednu stručnou informaci česky a tykej. Přidej jeden až tři odkazy s krátkým popiskem. Cíl může ležet v jiném souboru. Cyklus je přípustný, pokud pomáhá procházení.
4. Připoj kartičku k existující cestě nebo ji zaregistruj jako kontextový vstup. Zkontroluj ji v reálném dialogu a spusť kontrolu.

Kontextový otazník přidáš registrací položky v mapě `contexts` a tlačítkem `type="button"` s `data-card-help="id_kontextu"`, `aria-haspopup="dialog"` a srozumitelným `aria-label`. Atribut funguje i na dynamicky přidaném tlačítku uvnitř dialogu. Používej jeden otazník na funkční celek. Tlačítko bez hodnoty `data-card-help` pokračuje v běžné historii.

## Kontrola a správa

Spusť `php _pomocne/tools/check_help.php` z kořene repozitáře. Příkaz funguje bez databáze. Chyby vrátí nenulový kód. Nedostupné kartičky a kartičky bez příchozí vazby se vypíšou jako upozornění. Cykly kontrolou projdou.

V administraci otevři **Přehled nápovědy**. Strom ukazuje vztahy z úvodu a kontexty. Každá dosažitelná kartička má jedno místo, kde se větev rozbaluje. Další výskyty vedou na její detail. V seznamu lze filtrovat podle názvu, ID nebo obsahu. Z detailu přejdeš po příchozích i odchozích vazbách a otevřeš skutečný modální náhled. Přehled slouží ke kontrole, obsah upravuj v Gitu.

Při přidání, změně nebo odstranění uživatelské funkce porovnej dotčené ovládací prvky, chování a popisky se štítky `topics` a texty kartiček. Potřebnou opravu nápovědy zahrň do stejného commitu jako změnu funkce. Pro automatizovanou kontrolu porovnávej dotčená témata v diffu se statickými soubory `help/cards/*.json`. Strukturální kontrola ověřuje formát a vazby. Správnost pracovních postupů se ověřuje porovnáním s implementací a prohlížečem.
