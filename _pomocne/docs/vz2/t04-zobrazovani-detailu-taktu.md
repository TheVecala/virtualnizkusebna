# T04 – Zobrazování detailů taktů a TXT export

Audit větve `vz2.7.2-2a` na `ce9fc999fd3418d71e685c0c127bb7c363fa59f7`.
Před zahájením byly HEAD a načtená vzdálená větev shodné, pracovní strom byl čistý.
Tabulka popisuje výchozí stav a schválené řešení. Výsledek implementace je na konci dokumentu. Týká se detailů v Mapě skladby (`song_map`).
Samostatný dokument `tablature` má vlastní obsah a do výpisu nepatří.

**Kde se opakování bere?** Přehled a Hraní dostávají jediný katalog V2,
ale pro každý obsazený takt i samostatnou položku. Obě stránky vykreslí
každou položku. Výpis detailů v Mapě už společný detail uvádí jen jednou.
Dvě stejně vypadající tabulatury tam mohou být samostatné zápisy. Slučování
podle obrázku nebo vygenerovaného textu by tuto informaci skrylo.

## Rozhodovací tabulka

A zachová úplný obsah u každého výskytu. U jednotlivého taktu znamená A
plný detail na vyžádání, bez rozbalování celé mapy. B zobrazí jednu položku
se všemi místy použití. C ponechá první výskyt celý a na dalších místech
odkaz. D nabízí volbu A/B. V tabulce je u D uveden výchozí režim.

| Místo zobrazení | Chování před T04 | Schválená varianta | Alternativy |
|---|---|---|---|
| Mapa skladby – HRÁT | Každý takt má vlastní označení obsahu. Kliknutí otevře jediný text V1 nebo grafiku V2 podle odkazu, u sdíleného V2 i počet použití. | **A**. Opakované otevření je užitečné, hráč zůstane u svého taktu. | B už nabízí Výpis. C odvádí k jinému taktu. D by přidalo volbu bez úspory místa. |
| UPRAVIT – Detail taktů a kopírování | Editor ukáže text V1 nebo náhled konkrétního V2. Podle identity a počtu vazeb nabízí společnou úpravu nebo osamostatnění. Při výběru cílů zůstávají jednotlivé takty. | **A**. Vždy je jasné, který takt se upravuje. | B je vhodné k vyhledání zdroje ve Výpisu. C znejasní cíl editace, D nepomůže s jednotlivým taktem. |
| UPRAVIT – Úprava pasáží | Kliknutí vybírá rozsah, celé detaily se nevypisují. Zůstávají značky obsahu a volitelné barvy sdílených V2 podle ID. | **A pouze pro značky**. Zachovat každý takt a jeho místo ve výběru. | B, C ani D nemají v tomto režimu co zkrátit. |
| UPRAVIT – Zápis poslechem | Stejný dialog jednoho taktu jako při hraní, včetně vyhledání V2 podle odkazu. | **A**. Dostupnost u právě poslouchaného taktu má přednost. | B ve Výpisu. C přeruší orientaci, D je nadbytečné. |
| Grafický editor, textový náhled, V1 jako předloha | Pracují s jedním místním návrhem. Textový náhled zobrazuje aktuální V2, při ruční náhradě zůstává k dispozici původní V1. | **A**. Oba zdroje mají vlastní účel. | B/C/D nemají posloupnost taktů, nad kterou by pracovaly. |
| Mapa – Výpis detailů skladby | Z aktuálního konceptu vzniká **B**. V1 jednou podle přesného textu, V2 jednou podle identity. U každé položky jsou tlačítka se sekcí a číslem taktu. | **B ponechat**. Nejkratší cesta ke všem použitím, zachová dosavadní pravidlo R10. | A lze nabídnout v TXT. C prodlužuje seznam a D zde duplikuje jiná místa. |
| Přehled v aplikaci i samostatný Přehled, včetně volby Jen detaily taktů | Mřížka označí všechny výskyty. Seznam je **A**, V1 text a V2 grafika pro každý takt. ID slouží k načtení. Dlouhé opakování ztěžuje porovnání skladeb. | **D, výchozí B v rámci skladby**. Ušetří místo a A zachová čtení v pořadí. | Samotné B je nejjednodušší, ale ztratí se souvislý průchod. C zachová pořadí za cenu mnoha odkazů. |
| Hraní – tabelatura na live.php | **A** pod každou sekcí. Číslo taktu určí položku, odkaz určí grafiku V2. V1 je text. Takty a detaily lze nezávisle skrýt. Jiná část s informacemi o skladbě už detaily neopakuje. | **D, výchozí B v rámci skladby**. Každý detail se zobrazí jednou se všemi místy použití. Přepnutím na A získá hráč úplný zápis pod každou sekcí. | A samotné je nejsnazší při hře. Samotné B nebo C vyžaduje návraty mezi vzdálenými sekcemi. |
| Historie verzí – Zobrazit | Seznam revizí má jen popisky. Vybraná revize otevře mapu pro čtení s detailem na kliknutí, použije tehdejší katalog a vazby. Běžná nabídka Výpisu se v náhledu nevytváří. | **A**. Důležité je původní umístění i opakování. | Případné B pouze uvnitř jedné revize. C/D by komplikovaly kontrolu bez přínosu pro jednotlivý takt. |
| Porovnat aktuální verzi při konfliktu | Náhled poslední serverové verze je **B** s názvy sekcí a čísly taktů, pod ním rozbalitelná zdrojová data. | **B ponechat**. Krátká kontrola verze, stejné ID v konceptu a na serveru může mít rozdílný obsah. | A prodlouží dialog, C vyžaduje skoky a D přidá ovládání při řešení konfliktu. |
| Soubory – náhled dokumentu Mapy | Stejná funkce jako při konfliktu. **B** podle ID V2 a přesného textu V1. Výskyty jsou v nadpisu, bez navigace do mapy. | **B ponechat**. Rychlá identifikace obsahu souboru. | A se hodí pro chronologický export. C/D mají v náhledu malý přínos. |

Označení taktu je nezávislé na seskupení výpisu. Ani v B nesmí zmizet čísla,
symboly, označení obsahu nebo barevné vazby v mřížce. Technický zdroj JSON
může obsahovat opakované odkazy i texty V1. Jejich zachování je nutné.
Při nečitelném formátu se v technickém náhledu ukáže zdroj, Přehled a Hraní
hlásí problém s mapou. Statické ilustrace v nápovědě kreslí příklady symbolů
bez načtení uživatelských detailů.

## Pravidla pro případnou realizaci

1. Zachovat úplný seznam výskytů a katalog. Seskupovat až při zobrazení
   po aplikaci filtrů, samostatně pro každou skladbu a revizi. V B řadit
   podle prvního výskytu. Čísla taktů počítat od 1 přes celou skladbu včetně
   prázdných taktů. Uvést sekci u každého čísla nebo rozsahu. Stejnojmenné
   sekce rozlišit pořadím. Výpis musí fungovat i se skrytou mřížkou.
2. V2 v mapě schématu 3 rozlišuje odkaz `bar.detail.ref` na `details[].id`.
   V Přehledu a Hraní odpovídá `detail_ref` katalogu `map_details`. Stejné ID
   seskupit i přes hranice sekcí. Dvě různá ID vždy ponechat zvlášť, i když
   mají totožný náhled. Prázdné osnovy bez jediného úderu do seznamu nezařazovat.
3. V1 nemá sdílenou identitu. Pro B doporučuji přesnou shodu původního řetězce,
   jak ji používá Výpis. Uvést „Shodný text“, aby nevznikl dojem společné editace.
   Zachovat mezery, tabulátory, konce řádků, poznámky, velikost písmen i Unicode.
   Sjednocení CRLF/LF by zkrátilo některé výpisy, ale skrylo rozdíly v originálu.
   Nepoužívat hodnotu z textového pole, které konce řádků normalizuje.
   Prázdnost posuzovat zvlášť. PHP trim a JS trim se liší např. u nezlomitelné
   mezery. Před realizací ověřit shodu pravidel pro takové okrajové vstupy.
4. D by mělo měnit pouze seznam detailů. V Hraní ponechat A v sekcích, při B
   zobrazit jediný seznam za mapou s odkazy na sekce a takty. Seskupení zvlášť
   v každé sekci by dál opakovalo refrény. V Přehledu zachovat autora a datum
   verze. Přepnutí nesmí obnovovat filtry ani zobrazit skryté detaily.
   Nevytvářet předem obě grafické varianty. C by vyžadovalo návrat na původní
   pozici a dostupný první výskyt i po filtrování, proto jej nikde nepreferuji.

## Jeden TXT soubor pro skladbu

**Schválený návrh** – ve Výpisu detailů nabídnout dvě varianty stažení.
Každá vytvoří jeden soubor UTF-8. Výchozí volba B. Zdrojem by byl stejný
snímek jako ve Výpisu, tedy i použité změny konceptu. Neuložený koncept výslovně
označit v hlavičce. U uloženého snímku uvést číslo revize. Otevřený, dosud
nepotvrzený editor taktu do exportu nezahrnovat.

| Výstup | Uspořádání | Přínos a omezení |
|---|---|---|
| A – všechny výskyty | Sekce v pořadí mapy, v nich každý obsazený takt s číslem, metrem, označením V1/V2 a plným zápisem. | Vhodné na hraní a tisk po sekcích. Opakuje i dlouhé zápisy. |
| B – unikátní detaily | Jeden blok na klíč podle pravidel výše. Uvést všechna použití včetně sekce, čísla a metra taktu. | Kratší přehled pro nácvik. Pořadí hraní se čte ze seznamu použití. |

Pro obě varianty použít název skladby, režim, počet výskytů a počet skupin.
Přidělit místní pořadová označení D01, D02… podle prvního použití. U A
opakovat stejné označení u dalších výskytů. Nepřenášet interní ID do TXT.
Metrum každého taktu získat přímo z mapy. Pokud chybí, uvést „neuvedeno“.
U V1 vlastní metrum z volného textu neodvozovat. U V2 uvést i vlastní metrum
a členění detailu, při rozdílu označit příslušný takt. Jedno společné metrum
v záhlaví unikátního bloku by pro různá použití nestačilo.

Ukázka B pro čtyři výskyty a tři skupiny

```text
Noční vlak — revize 7 — unikátní detaily
4 výskyty / 3 skupiny

D01 · V2 · sdílený
Sloka · takt 2 · 4/4
Refrén · takt 9 · 3/4 · jiné metrum než detail
4/4 · Osminy
HH | x - | x - | x - | x - |

D02 · V1
Sloka · takt 4 · neuvedeno
SD | --o- | --o- |
Pozor na nástup!

D03 · V2 · samostatný
Refrén · takt 10 · 4/4
4/4 · Osminy
HH | x - | x - | x - | x - |
```

Varianta A by měla čtyři plné bloky v pořadí D01, D02, D01, D03.
V1 vložit přímo z mapy beze změny. Pro V2 použít existující
`Vz2BeatScore.textPreview(score)` a výsledek pro dané ID vypočítat jednou.
Generátor už uvádí vlastní metrum, členění, nástroje, oddělovače dob
a zachází s `(o)` jako s jediným úderem. Při čtení pomůže neproporcionální písmo.
Šířka některých znaků a emoji se přesto může v editorech lišit.

Stažení lze sestavit v prohlížeči z ověřené mapy jako Blob bez nového API,
změny oprávnění nebo zápisu do databáze. Navržené názvy jsou
`Nocni-vlak-detaily-vse.txt` a `Nocni-vlak-detaily-unikatni.txt`.
Při prázdném výběru sdělit, že nejsou detaily. U neplatné mapy či chybějícího
odkazu zastavit export s vysvětlením. Před velkým exportem A odhadnout velikost
včetně opakování a nabídnout B. Výstup nesmí být tiše zkrácen.

## Podklady a ověření při auditu

- [Model](../../../js/vz2-song-map-model.js) – collectDetails, hasHits, Draft.scoreFor a usage.
  [Mapa](../../../js/vz2-song-map.js) – render, detail, detailList, compare a history.
  [Editor](../../../js/vz2-song-map-editor.js) – renderScoreActions a textový náhled.
- [Společná čtečka](../../../js/vz2-beat-score.js) – reader, listReader, mapPreview
  a textPreview. Po překročení 12 000 buněk listReader další grafiky rozbaluje
  až na vyžádání. Počet výskytů se tím nemění.
  [Soubory](../../../js/vz2-file-browser.js) používají mapPreview.
- [Zdroj dat](../../../php/inc/vz2_overview.php) – vz2_overview_data pro
  php/ajax/vz2_overview.php a live.php. [Přehled](../../../js/vz2-overview-render.js)
  využívají index.php i prehled.php. [Hraní](../../../js/hrani.js) používá renderSongMap.
  Pro budoucí TXT je výhodnější plná mapa. Samotná položka map_detail nenese
  metrum taktu a její body u V2 obsahuje jen stručný popis.
- Prošly existující testy vz2_tv24.test.js, vz2_tv25.test.js a vz2_overview_filter.test.js.
  Doplňková kontrola v paměti rozšířila smíšený vzorek z vz2_tv21.fixture.js na
  devět taktů. Výsledkem bylo sedm výskytů v pěti skupinách. V1 v taktech 1 a 6
  se shodovalo, sdílené V2 pokrývalo takty 2 a 3, samostatné V2 v taktu 4 mělo
  stejný textový náhled. V1 v taktech 7 a 8 odlišila mezera a konce řádků.
  Prázdná osnova 5 a mezera 9 se vynechaly.
- Jde o kontrolu zdrojového kódu a funkcí v Node.js. Živé prostředí, obrazovky
  na fyzických zařízeních ani skutečné stažení TXT nebyly testovány. Export
  a přepínače byly implementovány po schválení auditu.

## Implementace T04 po schválení

V obou Přehledech a v Hraní je při prvním načtení zapnutá volba **Jen unikátní
detaily**. Vypnutí ukáže úplný seznam. Volba platí pro otevřenou stránku.
V Přehledu zachová filtry i předvolbu. V Hraní jsou v unikátním výpisu pod
mapou tlačítka se sekcí a číslem taktu. Po skrytí taktů zůstanou popisky
čitelné a přechod se vypne. Úplný režim ponechává zápisy v sekcích.

Model seskupuje načtené položky pomocí groupEntries odděleně podle skladby,
přesného řetězce V1 a odkazu V2. PHP vyhodnocuje prázdnost podle stejných
znaků jako JS trim, aniž by text upravovalo. U stejnojmenných sekcí se
v popisku doplňuje pořadí sekce. Datový model a uložené odkazy zůstaly beze změny.

Výpis detailů nabízí přímo dvě tlačítka **TXT · unikátní detaily** a
**TXT · všechny výskyty**. Funkce detailExport ověří mapu a využívá collectDetails
a textPreview. Velikost v UTF-8 počítá před vytvořením Blob. Nad 8 MiB se ptá
na potvrzení. Hranice je zvolená pro varování, soubor se nekrátí. Neuložený
koncept je označený přímo v souboru. Stažení nevyvolá zápis na server.

### Výsledky ověření implementace

- Node.js – vz2_t04.test.js, vz2_song_map.test.js, vz2_overview_filter.test.js a TV2.1
  až TV2.5 prošly. Kontrola zahrnovala oddělené identity, původní řetězce, pořadí,
  neznámou nebo poškozenou mapu, odlišná metra a odhad velikosti při 2 000 použitích.
- Izolované integrační sady – TV2.1 (25), TV2.4 (24), Přehled (40) a Hraní (18)
  prošly. Počty zahrnují společné vstupní kontroly. Chromium stáhlo obě varianty
  souboru a test porovnal jejich obsah. Ověřeno přepnutí ze čtyř unikátních
  položek na šest výskytů a zpět, přesun na takt a zachování filtrů bez dalšího
  načtení. Kontrola nápovědy prošla pro 91 karet.
- Zbývá praktické ověření na fyzickém telefonu a tabletu, zejména stažení
  velkého TXT a jeho otevření v místním editoru. Test velikosti souboru nad
  8 MiB proběhl v paměti, dialog pro tento případ nebyl automaticky proklikán.
