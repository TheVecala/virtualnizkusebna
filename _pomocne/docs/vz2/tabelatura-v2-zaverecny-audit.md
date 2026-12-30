# TV2.6 – Závěrečný audit Tabelatury V2

**Závěr pro schválení etapy**

Implementace R01–R12 a T03 je připravená k praktické zkoušce. Cílené
automatické testy prošly. V širší sadě prohlížečových testů aplikace
zůstává neaktuální scénář pro časové značky. Na skutečných zařízeních
a obou nasazených instalacích se zatím netestovalo. Zápis schématu 3
v `config.vz2.php` zůstává vypnutý.

## Rozsah

Výchozí stav byl čistý na větvi `vz2.7.2-2a` na commitu
`eaea565fd192811190059cc0238f3c4326d7f9e3`. Po načtení vzdálené větve
navazovalo pět místních etap na hotfix L01 a U03 v `8a52c7c`.
Výsledkem je commit TV2.6, který zavádí tento soubor. Jeho identifikátor
lze dohledat i po dalších změnách příkazem
`git log --diff-filter=A -1 --format=%H -- _pomocne/docs/vz2/tabelatura-v2-zaverecny-audit.md`.

Prověřené cesty vycházejí z [původního auditu](tabelatura-v2-audit.md),
[T01 a T02](vz2.7.2-t01-t02.md) a [datového kontraktu](tabelatura-v2.md).
Detail patří dokumentu `song_map`. Všechna ID detailů i vazby patří k jedné
revizi skladby. Samostatný typ `tablature` se nezměnil. TV2.6 nepřidává
migraci, nepřevádí V1 a nepřepisuje historii.

## Ověření požadavků

| Požadavek | Ověřené chování | Důkaz |
|---|---|---|
| R01 | Staré mapy, samotná V2 i smíšená mapa. V1 zachová i neobvyklý text s CRLF, tabulátory a poznámkami při změně jiného pole. Neznámá revize zůstane ke čtení. | TV2.1, TV2.5 a TV2.6 |
| R02 | Detail převezme metrum taktu. Vlastní metrum nezmění takt. Při nesouladu lze kopii či připojení zrušit. | TV2.2, TV2.3 a TV2.6 |
| R03 | V1 používá původní označení. U V2 rozhoduje první úder. Prázdné sdílené řádky mohou mít jen rámeček. | TV2.4 |
| R04 | Náhled se generuje z buněk, podporuje schránku i ruční kopírování při jejím odmítnutí. Text nelze upravovat. | TV2.5 |
| R05 a T03 | Nový řádek, vlastní název, duplicitní nástroje, přetažení, změna nástroje, potvrzení odstranění úderů a Zpět. | TV2.2 |
| R06 | Pět členění a deset meter. Při převodu se zachovají přesně umístitelné údery. Při ztrátě lze operaci zrušit. | 2 500 dvojic mřížek a TV2.2 v prohlížeči |
| R07 | Pole poznámek ve V2 validátory odmítají. Poznámky ve V1 zůstávají součástí textu. | TV2.1, TV2.2 a TV2.5 |
| R08 | Tři vestavěné sestavy a kapelní šablony bez úderů. Použití jiným uživatelem v jiné skladbě, ochrana úderů, oprávnění a konflikt aktualizace. Změna šablony nezmění existující detaily. | TV2.5 |
| R09 | Ruční práce s předlohou, zrušení v jednotlivých krocích, potvrzené uložení a přesný původní text v historii. | TV2.5 |
| R10 | Společná mřížka v mapě, při úpravách a poslechu, v Přehledu, Hraní, historii, Souborech a porovnání. Výpis sdružuje podle ID a odkazuje na jednotlivé takty. | TV2.1, TV2.3, TV2.4 a TV2.6 |
| R11 | Úprava všech použití, oddělení, poslední odkaz, kopie taktů i pasáží, přesun, návrat přes Zpět, samostatný přenos do jiné skladby, obnovení katalogu a vazeb. | TV2.3 a TV2.6 |
| R12 | Volitelné rámečky 1 px, nezávislé zvýraznění výběru a obsahu, vypnutí, více účtů, přesuny i kopie při kolizi barev. | TV2.4 a TV2.6 |
| T01 a T02 | Původní editor V1, velká pracovní plocha, trvalá volba symbolu, osm kláves, jednobuněčný `(o)`, vymazání, Zpět, zrušení a uložení. | Testy editoru V1, mapy a TV2.2 |

## Nálezy a opravy

1. **Start aplikace.** Při pomalém načtení posledního skriptu byl dokument
   už ve stavu `interactive`. Rychlá odpověď katalogu vedla k volání
   `Vz2CarMode.sync` před inicializací modulu. Start nyní čeká jednou na
   `DOMContentLoaded`. Test zadrží poslední modul, ověří nulový počet požadavků
   na katalog před jeho načtením a právě jeden poté. Z testů TV2.4 a TV2.5
   zmizelo umělé zdržení katalogu.
2. **Velikost kopie.** Počet taktů a pasáží sám nestačil. Některé kopie
   nešly uložit a opakování velkého textu mohlo zbytečně vyčerpat paměť.
   Před vytvořením kopií se nyní počítá velikost výsledného UTF-8 JSON
   včetně oddělovačů, escapování a přípon názvů. Při přepsání cíle se
   zohledňuje i uvolnění poslední vazby. Testy pokrývají přesně 1 MiB,
   chybějící prostor, 8 000 požadovaných kopií, přechod názvu z 9 na 10
   a nezměněný koncept i zásobník Zpět po odmítnutí.
3. **Barva po znovunačtení.** Dvě ID s totožným výchozím odstínem si
   po kopii mohla vyměnit barvy podle pořadí katalogu. Prohlížeč si
   pamatuje přidělení pro konkrétní prostředí, účet a skladbu. Do revizí
   nepřibývají prezentační data. Při nedostupném místním úložišti je paměť
   dočasná. Po vyčerpání 12 odstínů se barvy mohou opakovat. Na jiném
   zařízení se při kolizi může odstín přidělit jinak.
4. **Shoda validátorů.** PHP vyžaduje celočíselný zápis. JavaScript
   při parsování původně přijímal i `3.0`, `2e0` a desetinnou hodnotu
   zaokrouhlenou na celé číslo. Klient kontroluje čísla v původním JSON
   mimo řetězce. Tytéž znaky v textu V1 prošly beze změny.

Karty nápovědy pro čtení a úpravy mapy nově vysvětlují opakování odstínů
a limity vkládání. U obecných testů se opravilo porovnání výsledku POST a GET
časových značek a započítání dříve vytvořených úseků a výstřižků v Matici.
Kontrola transakce dál porovnává kompletní stav a audit před nuceným
selháním i po něm. Provozní logika časových značek a Matice zůstala stejná.

## Automatické testy

Lokálně proběhly s Node.js 24.19.0, PHP 8.4.27, MariaDB 11.8.6 a Chromiem
151. Používaly syntetická data. Integrační běhy mají společných 16
úvodních kontrol, takže počty jednotlivých sad se nesčítají.

| Sada | Výsledek |
|---|---|
| `tv21`, `tv22`, `tv23`, `tv24`, `tv25`, `tv26` | Prošlo postupně 25, 23, 23, 23, 26 a 20 kontrol. |
| `songmap`, `songmap-migration` | 29 a 22 kontrol včetně editace V1, zálohy a zkušební obnovy na syntetických datech. |
| `overview`, `hrani`, `file-browser`, `history`, `hotfix01` | 40, 18, 21, 28 a 22 kontrol včetně L01 a U03. |
| PHP a JS | Shoda na 50 platných a 43 neplatných dokumentech. Prošlo 42 kontrol PHP, testy modelu mapy, detailu, pěti etap a filtru Přehledu. |
| Start, rozložení a vykreslení | 10 scénářů pro každý ze dvou motivů, editor T01 a T02 myší i simulovaným dotykem, geometrie 360 SVG ikon. |
| Obecná integrace bez volitelné prohlížečové části | 207 kontrol včetně přepnutí prostředí a návratu. |
| Nápověda a sestavení | 91 karet, 21 JSON souborů, bez chyb a upozornění. Prošlo 15 kontrol sady `--card-help` včetně otevření obou změněných karet. Kontrola úplného lokálního balíčku prošla. |

**Nový test TV2.6** provozuje dvě oddělené kopie PHP v jednom testovacím
HTTP serveru. Každá má vlastní nastavení prostředí a přihlášení. Obě
používají jedinou dočasnou databázi. Alfa uloží smíšenou revizi 1. Beta
se zakázaným zápisem ji přečte, zápis i obnova vrátí 403. Po povolení
v testu vytvoří Beta kopii v revizi 2. Alfa změní jméno sekce v revizi 3.
Zastaralý zápis Bety dostane 409. Porovnání ukáže přesný V1, obě grafické
identity i zdroj a zachová neuloženou kopii. Beta obnoví revizi 1 jako
revizi 4. Test porovnává původní těla všech tří revizí, obsah obnovené
mapy, pořadí prostředí v auditu a ochranu po opětovném vypnutí zápisu.

**Omezení obecné regrese.** S volbou `VZ2_TEST_BROWSER=1` proběhlo 149
kontrol. Pak `_pomocne/tests/vz2_timestamps.browser.js` na řádku 22
čekal na `.recording-toggle` u jednostopé nahrávky. V `recordingCard`
je tento ovladač jen pro vícestopé nahrávky už ve výchozím commitu.
Zbytek tohoto hromadného běhu se nespustil. Úprava celého scénáře
časových značek je samostatná práce. Testy mapy, historie a hotfixu
proběhly také jednotlivě. V rozsahu Tabelatury nezůstala známá selhávající
cílená kontrola.

### Opakování kontrol

Použít nastavení pro [izolované testy](tabelatura-v2.md) s `PHP_BIN`,
vyhrazeným `VZ2_TEST_DB_PORT` mimo 3306, cestou k Chromiu a nástroji
`VZ2_TEST_MARIADB_CLIENT` a `VZ2_TEST_MARIADB_DUMP`. Spouštět z kořene repozitáře.

```sh
set -e
for suite in tv21 tv22 tv23 tv24 tv25 song_map bar_detail overview_filter
do
    node "_pomocne/tests/vz2_${suite}.test.js"
done
php _pomocne/tests/vz2_song_map.php
for suite in tv21 tv22 tv23 tv24 tv25 tv26 songmap songmap-migration overview hrani file-browser history hotfix01
do
    VZ2_TEST_SUITE="$suite" VZ2_TEST_BROWSER="$suite" node _pomocne/tests/vz2_integration.test.js
done
node _pomocne/tests/vz2_integration.test.js
node _pomocne/tests/vz2_boot.browser.test.js
VZ2_TEST_THEME=light node _pomocne/tests/vz2_boot.browser.test.js
node _pomocne/tests/vz2_workspaces.browser.test.js --beat-grid
node _pomocne/tests/vz2_workspaces.browser.test.js --beat-grid --beat-touch
php _pomocne/tools/check_help.php
node _pomocne/tests/vz2_integration.test.js --card-help
node _pomocne/tests/legacy_retirement.test.js
```

Pro kontrolu geometrie otevřít v izolované testovací kopii přes HTTP
`_pomocne/tests/vz2_song_map_geometry.html` a zkontrolovat
`#result[data-status="pass"]`. Adresář `_pomocne` nepatří na veřejný web.

## Praktické ověření před vydáním

V Chromiu byly prověřeny rozměry od 320 × 568 po 1440 × 940, včetně
otočeného telefonu a tabletu. Kontrola snímků zahrnula ovládací lištu,
klávesnici, předlohu, šablony, rámečky a pravý kraj posunuté osnovy.
Na fyzických zařízeních zůstávají následující body otevřené. K výsledku
zapsat zařízení, systém, prohlížeč, orientaci, motiv a ověřovaný commit.

- [ ] **Desktop s myší.** Otevřít smíšenou mapu, porovnat V1 s předlohou
  včetně poznámek, opakovaně zapsat všechny symboly, přetáhnout duplicitní
  řádek, zrušit odstranění a vyzkoušet Zpět. Ověřit nový zápis po načtení.
- [ ] **Telefon na výšku.** V prohlížeči bez uzamčení orientace zkontrolovat
  otočení editoru, shodu dotyku s krajními buňkami, bezpečné okraje a návrat
  do mapy. Při zápisu úderů má zůstat systémová klávesnice zavřená.
- [ ] **Telefon na šířku.** Vyzkoušet otočení uprostřed práce, 5/4 s dvaatřicetinami,
  21 řádků, posun oběma směry a poslední buňku. Při přetažení se musí přesunout
  správný řádek i s údery. Zkontrolovat, že nezmizí názvy ani spodní lišta.
- [ ] **Tablet v obou polohách.** Otevřít předlohu V1, přidat vlastní řádek,
  napsat název pomocí systémové klávesnice a vyzkoušet změnu metra a trioly
  včetně zrušení při ztrátě úderů. Zkontrolovat schránku s povolením i bez něj.
- [ ] **Čtení a sdílení.** Ve světlém i tmavém motivu posoudit tloušťku
  1 px, čitelnost barev, výběr a tečku obsahu. Zkopírovat takt i pasáž,
  opět otevřít mapu, porovnat odkazy ve Výpisu, osamostatnit jednu kopii
  a otevřít předchozí revizi. Vyzkoušet Přehled a Hraní během přehrávání.
- [ ] **Dva členové kapely.** Jeden změní šablonu, druhý ověří nezávislost
  existujícího detailu. Vyvolat konflikt mapy, otevřít porovnání a ověřit,
  že neuložené změny zůstaly dostupné.

## Postup vydání na společné databázi

Tento postup je určen pro samostatně schválené vydání. Stav serverů,
jejich konfigurace ani obsah produkční databáze nejsou tímto auditem doloženy.

1. **Příprava.** Získat manifesty aktuální Alfy a Bety včetně serverových
   výjimek. Z čistého schváleného commitu připravit úplný balíček pomocí
   `_pomocne/tools/vz2_release.js`. Uchovat zálohu souborů obou instalací
   a ověřit obnovu databáze v odděleném prostředí. Na kopii provést
   inventuru všech map včetně historie přes `vz2_song_map_migrate.php --check --details`.
   Prověřit neznámé nebo neplatné revize jednotlivě. Pro vydání TV2
   nepoužívat `--apply`.
2. **Společná databáze.** V plánovaném okně zastavit zápisy obou aplikací
   včetně přímých API a vyčkat na dokončení aktivních požadavků. Pořídit
   aktuální zálohu. Pokud ještě chybí tabulka kapelních šablon, aplikovat
   jednou [migraci 018](../../migrations/018_vz2_beat_templates.sql) mimo web.
   Zkontrolovat schéma, jedinečnost názvu a vazby na uživatele i při
   existující tabulce. Žádné revize map se touto migrací nemění.
3. **Čtení na obou stranách.** Nasadit na oba servery kompatibilní kód
   s `VZ2_SONG_MAP_V3_WRITES=false`. Zachovat cílový `config.php`, URL,
   připojení a `VZ2_ENVIRONMENT` podle instalace. Zkontrolovat manifest,
   PHP cache a načítané verze JS a CSS. Na obou stranách spustit aktuální
   `vz2_preflight.php` včetně kontroly 20 tabulek VZ2. Ověřit načtení
   dostupných map a historie a zákaz zápisu schématu 3. Při jakékoli
   odchylce nechat zápis tohoto schématu vypnutý.
4. **Zkouška na oddělené kopii.** Se stejným kódem a konfigurací obou
   instalací kromě testovacího připojení a povolení zápisu ověřit v obou
   směrech vytvoření i načtení smíšené mapy, změnu jiného pole, přesnou
   shodu V1, ID detailů, vazby, údery, historii a obnovu. Vyzkoušet
   zastaralého klienta, konfliktní uložení, zakázaný downgrade, sdílenou
   šablonu a opětovné uzamčení. Porovnat těla původních revizí. Stávající
   mapy schématu 3 jsou při vypnutém přepínači celé jen pro čtení.
5. **Povolení zápisu.** Teprve po praktických kontrolách, ověření obou
   skutečných instalací a samostatném souhlasu koordinovaně povolit zápis
   V2 na obou serverech. Zkontrolovat načtení konfigurace, první schválený
   zápis, jeho čtení z druhé strany a audit. Sledovat chyby 400, 403, 409
   a 5xx a odlišit očekávaný konflikt revize od nekompatibility.

### Návrat při závadě

Zastavit zápisy na obou stranách, uchovat aktuální data a audit pro
diagnostiku. Nastavit `VZ2_SONG_MAP_V3_WRITES=false` na obou serverech,
obnovit cache a ověřit blokování uložení i obnovy. Ponechat dostupnou
kompatibilní čtečku a tabulku šablon včetně jejích dat. Běžné zápisy
obnovit jen na verzi, která ochrání všechny existující mapy a historii.
Při výskytu schématu 3 v kterékoli revizi nevracet starý zapisující kód,
který toto schéma nezná. Při podezření na poškození nejprve porovnat
odděleně obnovenou zálohu s aktuálním stavem. Nevracet ji automaticky přes
novější společné změny. Po opravě opakovat obousměrnou kontrolu.
