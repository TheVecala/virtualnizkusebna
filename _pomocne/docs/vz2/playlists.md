# Společné playlisty — samostatný přehrávač

První krok navazuje na commit `20a581151e61bd942b28993afda9b7c8fd3cb2c1`.
Vstup: `playlisty.php`, také **Další možnosti → Playlisty** v hlavní zkušebně.
Stránka má stejné barevné téma, samostatný výběr/editor a kompaktní název
s tlačítky. Přehrávač je přilepený pod samostatnou horní lištou stránky a seznam playlistů je v levém panelu na desktopu a v modalu na mobilu; seznam skladeb pod ním je
ve výchozím stavu rozbalený a lze jej sbalit. Malé tlačítko Playlisty vpravo
od názvu otevře na mobilu přímo výběr playlistu. Každý řádek obsahuje název,
tužku pro úpravu (podle oprávnění) a ikonu pro sdílení. Pod seznamem je Nový playlist. Souhrn a stav v rozbalovací liště jsou
na jednom řádku. Nezapíná ani nemění původní Looper nebo Mixér.

## Druhá etapa: úseky a výstřižky

Základ druhé etapy: `d25c17b` (aktuální beta při zahájení). Před novým kódem
spusť jednou migraci `015_vz2_playlist_plays.sql` po migraci 014. Rozšiřuje
položky o `item_kind`, `play_id` a uložený název souboru. Existující položky
zůstávají typu `recording`; jejich ID a pořadí se nemění. Preflight nadále
kontroluje 19 tabulek a navíc sloupce migrace 015.

Editor nabízí také zahrání z matice. Nabídka je seskupená podle zkoušek
a skladeb a při otevření sbalená. Lupa vedle nadpisu zobrazí vyhledávání;
výsledky hledání se automaticky rozbalí. Nová položka `{play_id:123}` drží stabilní
ID `vz2_rehearsal_plays`, nikoli ID časové značky či právě vybraného souboru.
Při každém načtení položky se vybere dostupný jednostopý výstřižek, jinak
původní jednostopý úsek. Nedostupný multitrack se nepoužije. Později připojený
výstřižek se projeví při dalším spuštění položky; rozehrané audio se nevymění
uprostřed poslechu.

Úsek má čas `0:00` až délka úseku. Posuvník a ±10 s se přepočítávají relativně,
nikdy neposouvají přehrávání mimo hranice. Konec úseku přejde na další položku,
i když zdrojový soubor pokračuje. Hranice se omezí skutečnou délkou audia;
úsek začínající za koncem je nedostupný. Výstřižek se přehrává od začátku
v celé vlastní délce, ne s časovým posunem původního úseku.

U názvu souboru je označení **Úsek**, **Výstřižek** nebo **Samostatný soubor**.
Dostupnost v zařízení zůstává označená standardní tečkou a barvou Play.
Smazané položky zůstávají šedé na původním místě s textem **Smazáno**;
souvislý poslech je přeskočí. Chybějící soubor, neplatný rozsah nebo probíhající
operace se označují **Nedostupné**, nikoli jako prokázané smazání.

Odstranění audia zkoušky nezruší připojený výstřižek. Smazání intervalových
značek existující potvrzenou operací zachová ID zahrání s výstřižkem. Po
odpojení všech vazeb lze stávajícím postupem úplně smazat zdrojovou nahrávku;
výstřižek i položka playlistu zůstanou přehratelné. Pravidla mazání v matici
se nemění. Pokud zmizí i samotné zahrání, FK nastaví `play_id=NULL`, ale
položka typu `play` a její uložené názvy zůstanou. Nemůže se přesměrovat na
nesouvisející nahrávku se stejným číselným ID.

API `view=sources` vrací pod `recordings` oba druhy kandidátů. Resolving:
`?view=source&type=play&id=123`, původní `type=recording` zůstává výchozí.
Položky poskytují `item_kind`, `play_id`, `playback_kind`, `file_name`, `status`,
`start_ms`, `end_ms` a relativní `duration_ms`. `recording_id` u rozřešeného
zahrání je aktuální audio zdroj; při ukládání nové položky zahrání se posílá
pouze `play_id`. Existující položky se dál ukládají přes `{id}`.

Test `VZ2_TEST_SUITE=playlist-plays` ověřuje relativní přehrávání, úpravu
hranic při zkrácení audia, přednost i nedostupnost výstřižku, odstranění
zdrojového audia, značek i celé nahrávky, archivovanou skladbu a šedé záznamy.
Je součástí úplné sady `playlists`; browser režim zůstává `playlists`.

## Použití

1. **Vybrat playlist** otevře společné seznamy kapely.
2. **Nový playlist** založí seznam; **tužka u playlistu** upraví název, popis,
   výběr a pořadí nahrávek. Šipky fungují i na mobilu a klávesnicí. V seznamu zdrojů přepni pohled podle skladeb nebo zkoušek, vyber skladby nebo hledej podle názvu. Kliknutí na plus přidá položku do rozpracovaného playlistu. Zaškrtnutí značí přidanou položku. V menu položky je **Poslechnout**, které pozastaví frontu a přehraje náhled. Filtrování, rozbalení a pozice seznamu při přidání zůstávají.
3. **Play** spustí poslech od vybrané položky. Ve frontě pod přehrávačem lze začít
   libovolnou dostupnou položkou. Po poslední nahrávce poslech skončí.
4. **Ikona sdílení u playlistu** používá systémové sdílení nebo kopírování adresy
   `playlisty.php?playlist_id=123`. Odkaz po přihlášení otevře správný playlist,
   sám nespouští audio. Nedostupné schránce pomůže ruční kopírování.

Playlisty i audio vyžadují přihlášení. Host smí poslouchat. Upravuje správce
nebo muzikant s právem `reorder`, pouze při povolených zápisech. Playlist je
společný, nezávisí na účtu ani zařízení autora. Odebrání nemaže nahrávky.

Rozehraná fronta má vlastní kopii pořadí. Uložení změn do společného playlistu
nepřeruší audio ani nepřepíše frontu; pro nové pořadí playlist znovu vyber.
Při přechodu na položku server znovu ověří aktuální zdroj, takže náhrada audia
použije nový hash. Smazaný zdroj zůstane označený a přeskočí se. Síťová chyba
poslech zastaví s možností opakovat Play nebo zvolit další položku.

## Nasazení

Společný seznam zdrojů předpokládá i schéma po migraci 016. Podrobnosti jsou v [postupu migrace a obnovy](seznam-zahrani-etapa-2.md#provozní-checklist-pro-migraci-016). V databázi s migracemi do 013 nejprve proveď `014_vz2_playlists.sql`, která
přidává dvě InnoDB tabulky. Poté proveď `015_vz2_playlist_plays.sql` pro
podporu zahrání. Již provedené migrace neopakuj. `vz2_preflight.php` ověřuje
celkem 19 VZ2 tabulek a nové sloupce položek. Úplný release automaticky
zahrne provozní soubory a přiloží migrace i tento dokument mimo web root.
Chybějící tabulky nebo sloupce endpoint hlásí jako HTTP 503 s označením migrací 014 a 015.

## Sdílené rozhraní pro další části zkušebny

Backend: `php/inc/vz2_playlists.php` a `php/ajax/vz2_playlists.php`.
Klient: `window.Vz2PlaylistStore` v `js/vz2-playlist-store.js`.
Všechny odpovědi používají `{ok:true,...}` nebo `{ok:false,error}`.
GET nemění data a odpovědi se necachují v HTTP cache.

| Operace | Požadavek / výsledek |
| --- | --- |
| Seznam | GET bez parametrů → `playlists`, `can_edit` |
| Detail | GET `?id=123` → `playlist` s `revision` a položkami, `can_edit` |
| Zdroje | GET `?view=sources` → `recordings` (dostupné jednostopé nahrávky a zahrání) |
| Aktuální zdroj | GET `?view=source&type=recording&id=456` nebo `type=play` → `recording` nebo null |
| Vytvořit | POST `{action:"create",title,description,items}` |
| Uložit | POST `{action:"save",id,revision,title,description,items}` |
| Odstranit | POST `{action:"delete",id,revision}` |

POST vyžaduje `X-CSRF-Token`. Nová položka je `{recording_id:456}` nebo
`{play_id:123}`, zachovaná položka `{id:789}`. ID existující položky se při
přesunu nemění a nelze jím připojit položku z cizího playlistu. Její vazbu nelze přepsat: pro jiný zdroj
ji odeber a přidej novou. Pořadí odpovídá poli `items` (max. 500 položek).
API dovoluje opakování zdroje jako nové položky s vlastním ID; editor nabízí
každou nahrávku či zahrání jednou. Různé úseky jedné nahrávky jsou samostatná
zahrání a lze je přidat společně. Nedostupné starší položky lze zachovat.
Uložení bez pole `items` je odmítnuté, aby nemohlo omylem vyprázdnit seznam.

Úpravy probíhají transakčně se společným zápisovým zámkem VZ2, kontrolou
revize a auditním záznamem. Konflikt vrací 409 a editor zachová návrh;
nezavádí se automatické přepsání cizích změn. Vymazání zdrojové nahrávky
nastaví její odkaz na NULL a ponechá název a původní zdroj položky.

`window.Vz2PlaylistQueue` v `js/vz2-playlist-queue.js` je nezávislá na stránce.
Přijímá `host`, `resolve`, `source` a `onChange`; poskytuje `replace`, `select`,
`play`, `pause`, `toggle`, `next`, `previous`, `seek`, `state`, `destroy`.
Používá `Vz2Downloads.source` a existující cache klíče s hashem. Každé načtení
má vlastní generaci a AbortController. Staré události nesmí měnit nový zdroj.
Pozastavení během načítání ruší úmysl automaticky spustit audio.

## Ověření

Na izolované MariaDB mimo produkční port 3306:

```sh
PHP_BIN=/cesta/k/php VZ2_TEST_DB_PORT=13306 VZ2_TEST_SUITE=playlists \
VZ2_TEST_BROWSER=playlists PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/cesta/k/chromium \
node _pomocne/tests/vz2_integration.test.js
```

Sada ověřuje API, oprávnění, konflikty, ochranu souborů, návrat po přihlášení,
uložení mezi načteními stránky, skutečné automatické pokračování audia,
frontu nezávislou na editoru, mobilní rozměry a pozastavení během načítání.
Snímky testovacího rozhraní ukládá do `_pomocne/artifacts/playlists/`.

## Další kroky

Napojení do univerzálního režimu auta a hlavních pracovních ploch je další
etapa. Stejně tak import z Porovnávač nahrávek, drag-and-drop řazení
nebo stahování celého playlistu. Současná verze přehrává celé jednostopé
nahrávky i zahrání z matice a ověřuje zdroj online. Zamčený displej a ovládání přes zařízení auta
vyžadují následné ověření na skutečných telefonech.
