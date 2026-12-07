# Společné playlisty — samostatný přehrávač

První krok navazuje na commit `20a581151e61bd942b28993afda9b7c8fd3cb2c1`.
Vstup: `playlisty.php`, také **Další možnosti → Playlisty** v hlavní zkušebně.
Stránka má stejné barevné téma, samostatný výběr/editor a spodní přehrávač
s frontou rozbalovanou nahoru. Nezapíná ani nemění původní Looper nebo Mixér.

## Použití

1. **Vybrat playlist** otevře společné seznamy kapely.
2. **Nový playlist** založí seznam; **Změnit playlist** upraví název, popis,
   výběr a pořadí nahrávek. Šipky fungují i na mobilu a klávesnicí.
3. **Přehrát vše** spustí nové pořadí od začátku. Ve spodní frontě lze začít
   libovolnou dostupnou položkou. Po poslední nahrávce poslech skončí.
4. **Sdílet odkaz** používá systémové sdílení nebo kopírování adresy
   `playlisty.php?playlist_id=123`. Odkaz po přihlášení otevře správný playlist,
   sám nespouští audio. Nedostupné schránce pomůže ruční kopírování.

Playlisty i audio vyžadují přihlášení. Host smí poslouchat. Upravuje správce
nebo muzikant s právem `reorder`, pouze při povolených zápisech. Playlist je
společný, nezávisí na účtu ani zařízení autora. Odebrání nemaže nahrávky.

Rozehraná fronta má vlastní kopii pořadí. Uložení změn do společného playlistu
nepřeruší audio ani nepřepíše frontu; použij Přehrát vše pro nové pořadí.
Při přechodu na položku server znovu ověří aktuální zdroj, takže náhrada audia
použije nový hash. Smazaný zdroj zůstane označený a přeskočí se. Síťová chyba
poslech zastaví s možností opakovat Play nebo zvolit další položku.

## Nasazení

Před aplikací proveď SQL migraci `014_vz2_playlists.sql` v existující databázi
s migracemi do 013. Přidává dvě InnoDB tabulky; původní data nemění.
`vz2_preflight.php` ověřuje celkem 19 VZ2 tabulek. Úplný release automaticky
zahrne nové provozní soubory a přiloží migraci i tento dokument mimo web root.
Chybějící tabulky endpoint hlásí jako HTTP 503 s označením migrace 014.

## Sdílené rozhraní pro další části zkušebny

Backend: `php/inc/vz2_playlists.php` a `php/ajax/vz2_playlists.php`.
Klient: `window.Vz2PlaylistStore` v `js/vz2-playlist-store.js`.
Všechny odpovědi používají `{ok:true,...}` nebo `{ok:false,error}`.
GET nemění data a odpovědi se necachují v HTTP cache.

| Operace | Požadavek / výsledek |
| --- | --- |
| Seznam | GET bez parametrů → `playlists`, `can_edit` |
| Detail | GET `?id=123` → `playlist` s `revision` a položkami, `can_edit` |
| Zdroje | GET `?view=sources` → `recordings` (pouze dostupné jednostopé) |
| Aktuální zdroj | GET `?view=source&id=456` → `recording` nebo null |
| Vytvořit | POST `{action:"create",title,description,items}` |
| Uložit | POST `{action:"save",id,revision,title,description,items}` |
| Odstranit | POST `{action:"delete",id,revision}` |

POST vyžaduje `X-CSRF-Token`. Nová položka je `{recording_id:456}`, zachovaná
položka `{id:789}`. ID existující položky se při přesunu nemění a nelze jím
připojit položku z cizího playlistu. Její nahrávku nelze přepsat: pro jiný zdroj
ji odeber a přidej novou. Pořadí odpovídá poli `items` (max. 500 položek).
API dovoluje opakování nahrávky jako nové položky s vlastním ID; editor v této
verzi nabízí každou nahrávku jednou. Nedostupné starší položky lze zachovat.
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
etapa. Stejně tak import z Ladění playlistu, výběr úseků, drag-and-drop řazení
nebo stahování celého playlistu. Současná verze přehrává celé jednostopé
nahrávky a ověřuje zdroj online. Zamčený displej a ovládání přes zařízení auta
vyžadují následné ověření na skutečných telefonech.
