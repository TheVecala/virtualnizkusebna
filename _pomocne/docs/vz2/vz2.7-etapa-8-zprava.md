# VZ2.7 · Etapa 8 · Playlisty v indexu a živá fronta

[Plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce A32–37b a A47](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md) · [Etapa 7](vz2.7-etapa-7-zprava.md)

## Návaznost a rozsah

Větev `beta` byla před zahájením čistá. Po `git fetch origin beta` ukazovaly HEAD a FETCH_HEAD na schválenou etapu 7 v `37661eaa840c32414eacd1c754c4bab37bbe8839`. Výsledný commit určí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-8-zprava.md`.

Během práce přestalo prostředí přijímat příkazy. Připojení k terminálu opakovaně hlásilo nedostupný executor. Výsledné soubory byly proto sestaveny přes rozhraní GitHubu z ověřeného výchozího commitu. Lokální pracovní kopie v odpojeném prostředí může obsahovat neúplné rozpracované úpravy. Pro pokračování vycházet z ověřeného vzdáleného commitu, případné místní rozdíly nejprve porovnat.

Nedošlo k připojení k provozní databázi, změně schématu, zápisu do společného úložiště ani nasazení. Před obnovením terminálu používaly zápisové testy pouze simulované odpovědi v paměti. **Po obnovení prostředí prošly všechny níže předepsané příkazy včetně doplněných testů.** Omezení a neúspěšné dodatečné sady jsou uvedeny na konci zprávy. Etapa 9 nebyla zahájena.

## Změny

- `index.php`, `js/vz2-layout.js` a `css/vz2-workspaces.css` přidávají třetí volbu do stávající navigace. Výběr je v levém panelu, na mobilu ve výsuvném panelu, na tabletu je přístupný ze záhlaví. Běžná plocha s Textem a Mapou se skryje bez demontáže. Stav Looperu zůstává u svého vlastníka. Mixér používá dosavadní samostatné prostředí.
- `php/inc/vz2_playlist_view.php`, `css/vz2-playlists.css` a `js/vz2-playlist-workspace.js` sdílejí přehrávač záhlaví, výběr, editor, správu, výběr zdrojů přes Vz2PlaysList, lokální náhled a sdílení. `playlisty.php` a `js/vz2-playlists.js` zachovávají samostatný vstup a odkazy s playlist_id. Index připojuje prostor až při vstupu přes `js/vz2-index-playlists.js`. V režimu Playlisty se pozice a výběr uchovávají v paměti stránky. Opuštění pozastaví i čekající pokračování. Návrat ověří zdroj a nespouští zvuk. Předání do Looperu používá ověření verze a potvrzení převzetí z etapy 5.
- `js/vz2-index-recordings.js` nabízí Přidat do playlistu podle akce add_to_playlist ze společného API. Volba playlistu načte jeho aktuální revizi, zachová dosavadní id položek a přidá play_id nebo recording_id. Lze vytvořit i nový playlist. Přehrávač seznamu a výběr skladby či zkoušky zůstávají na místě. Přímé přidání dovoluje opakovaný výskyt, editor zachovává označení již přidaných zdrojů. Při konfliktu se zápis automaticky neopakuje.
- `js/vz2-playlist-store.js`, `js/vz2-play-preview.js`, `js/vz2.js` a `php/ajax/vz2_playlists.php` propojují dostupnost a kontrolu relace. Úspěšná odpověď playlistového API zahrnuje id účtu. Oprávnění, režim hosta a kontrola revize na serveru se nemění. Serverový zákaz má přednost před lokální kopií. Oznámení o ztrátě souboru, změna verze v katalogu či ztráta relace ukončí práci s dotčeným zdrojem. Žádné nové offline úložiště.
- Aktualizovány kartičky v `help/locales/cs.json` a závazná dokumentace. Úprava playlistu se projeví v tom dokumentu, který obdržel potvrzenou odpověď. Synchronizace změn mezi kartami v reálném čase se nezavádí.

## Živá fronta

`Vz2PlaylistQueue.update` v `js/vz2-playlist-queue.js` přijímá uložené pořadí. Identitou je id konkrétního výskytu, takže dvě stejné nahrávky mají různý kurzor. Při přesunu zůstává element, čas a oprávnění k přehrávání. Konec se řídí aktuálním pořadím. Během čekání na automatické pokračování může potvrzená změna přesměrovat další výběr, stále se stejným oprávněním koordinátoru. Ruční volba zneplatní staré čekání. Pauza dovolí dokončit přípravu bez spuštění.

Po odebrání právě přehrávaného výskytu ukazuje záhlaví dohrávání mimo seznam. **Technická volba** pro neurčený případ po odebrání je pokračovat na uvolněném místě v novém seznamu. Pokud místo leží za koncem, fronta se zastaví. Při další změně během dohrávání se zachová mezera v mezích nového seznamu. Nové ověření původního zdroje má přednost před dohráním. Změnu verze nebo časových mezí nelze zaměnit za přesun. Neuložený koncept, 409 a jiné neúspěšné zápisy nemění platnou frontu.

## Původní testy a evidence při výpadku

| Oblast | Skutečně provedeno | Výsledek |
|---|---|---|
| T3 před úpravou fronty | Chromium v původním pracovním prostředí, test `vz2_playback.browser.test.js`, 16 běhů po čtyřech souběžně | 16/16 prošlo. Dřívější selhání `interrupted auto-next` nebylo reprodukováno. Příčina zůstává otevřená. |
| T8b–c, část T3 a T0 | Tělo funkce exercise z `vz2_playlist_live.test.js` nad výsledným koordinátorem a frontou v izolovaném V8 se simulovanými médii, řadičem přerušení a časovači | Prošlo samostatně i 100/100 souběžných simulací. Duplicity, přesun, odebrání, přidání, změna při čekání, dvojí konec, přerušení jiným hráčem, pauza, ruční výběr, zákaz, změna verze, nedostupné položky a uvolnění zdrojů. |
| T8a, části T0, T3 a T6 | Tělo funkce exercise z `vz2_playlist_workspace.test.js` v izolovaném V8. Sdílený řadič, vstupy, klient API, fronta a koordinátor se simulovaným DOM, médii, výběrem zdrojů a HTTP | 4/4 kombinace indexu, samostatné stránky, hosta a editora prošly. CRUD, zachování konceptu po 409, přímé přidání z obou režimů, pauza a návrat, ztráta souboru, odmítnutí následované odpojením sítě. |
| Statické kontroly | Parsování 15 změněných JS souborů ve V8, JSON nápovědy, jedinečnost a existence identifikátorů šablony, párování PHP značek a CSS závorek | Prošlo. Tyto kontroly nenahrazují PHP lint, kontrolu nápovědy ani vykreslení stránky. |

Původní běhy proběhly z kořene repozitáře příkazem

```bash
export PHP_BIN=/tmp/vz3php/usr/bin/php8.4 LD_LIBRARY_PATH=/tmp/vz3php/usr/lib/x86_64-linux-gnu PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
seq 1 16 | xargs -P 4 -n1 bash -c 'timeout 90s node _pomocne/tests/vz2_playback.browser.test.js > /tmp/old8-$0.log 2>&1; echo "$0 $?"'
```

Po výpadku byly načteny výsledné zdrojové texty přímo do V8. Pro samostatný běh kontrol v Node slouží následující příkazy. V této podobě po výpadku spuštěny nebyly.

```bash
node _pomocne/tests/vz2_playlist_live.test.js
node _pomocne/tests/vz2_playlist_workspace.test.js
```

## Dokončení ověření po obnovení terminálu

Po načtení vzdálené větve zůstala původní lokální `beta` na `37661ea` s necommitnutými změnami z doby výpadku. Zůstala beze změn. Čistý samostatný pracovní strom vznikl přes `git worktree add --detach /workspace/vz27-test8 origin/beta`. Před testy se HEAD i origin/beta shodovaly na `75c7a5ba8bd4b2ca4053a7b1d903a34526cfde9e`. Dodatečný commit obsahuje pouze testy a tuto zprávu.

Debian 13, Node 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173. Chybějící PHP 8.4.27 a MariaDB 11.8.9 byly rozbaleny do dočasného adresáře. Integrační skript používá vlastní dočasný web, přihlášení testovacích účtů, novou databázi a oddělená média. Před zápisy ověřeny `@@datadir=/tmp/vz8/db/` a `@@port=34387` na lokální instanci vázané na 127.0.0.1. Po testech na ní zbyly jen systémové databáze a instance byla zastavena.

Oba výše uvedené příkazy Node prošly. Další provedené kontroly lze zopakovat z kořene s nastaveným `PHP_BIN`, odpovídajícím PHP v PATH a `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`.

```bash
for f in index.php playlisty.php php/inc/vz2_playlist_view.php php/ajax/vz2_playlists.php; do php -l "$f" || exit; done
php _pomocne/tools/check_help.php
for t in index_playlists playback offline listening local_player index_recordings matrix_cell plays_list; do node "_pomocne/tests/vz2_${t}.browser.test.js" || exit; done
node _pomocne/tests/vz2_index_readonly.test.js
```

Další běhy vyžadují pro poslední tři příkazy vlastní izolovanou MariaDB na ověřeném testovacím portu v `VZ2_TEST_DB_PORT`. Použité názvy `api-only` a `full` propadají do výchozí větve integračního skriptu.

```bash
seq 1 16 | xargs -P 4 -n1 bash -c 'timeout 115s node _pomocne/tests/vz2_playback.browser.test.js > /tmp/vz8/stress-$0.log 2>&1; echo "$0 $?"'
node _pomocne/tests/vz2_offline.browser.test.js --device-indicator
for t in audio_sources shared_services playback_variant looper_drawer workspaces boot; do node "_pomocne/tests/vz2_${t}.browser.test.js"; done
for s in playlists playlist-plays playlist-picker; do VZ2_TEST_BROWSER=playlists VZ2_TEST_SUITE="$s" node _pomocne/tests/vz2_integration.test.js; done
VZ2_TEST_BROWSER=0 VZ2_TEST_SUITE=api-only node _pomocne/tests/vz2_integration.test.js
for s in recordings-page full; do VZ2_TEST_BROWSER=recordings VZ2_TEST_SUITE="$s" node _pomocne/tests/vz2_integration.test.js; done
```

### Výsledky

| Oblast | Výsledek a meze důkazu |
|---|---|
| PHP a nápověda | 4/4 soubory bez syntaktických chyb. 91 kartiček ve 20 JSON souborech, žádná chyba ani upozornění. |
| T8 v indexu | Po opravě testovacího WAV prošlo všech osm předepsaných prohlížečových sad. Rozšířený `index_playlists` prošel i třikrát za sebou. Skutečný HTMLAudioElement, zachycené HTTP. První výběr bez Play, 409, změna pořadí, přidání z obou režimů, odchod a návrat, automatický přechod při zadrženém zápisu. Až po odpovědi se přesune rozehraná položka se stejným elementem a časem. Přenos do Looperu zachová pozici bez přehrávání či zapnutí smyčky. Šířky 1440, 820, 390 a 320 px bez vodorovného přesahu, při 320 px kontrola fokusu a dostupnosti Play, posuvníku a editoru pro ukazatel. |
| T8 s PHP, přihlášením a databází | `playlists` 35/35, `playlist-plays` 23/23, `playlist-picker` 29/29. Část kontrol se opakuje. Editor a host v reálném indexu i na samostatné stránce, oprávnění, konflikt revizí, výběr, průběh fronty, úseky, klipy a výpadky zdroje. V `vz2_playlists.browser.js` simulované odmítnutí window.open ponechalo přehrávání. Po povolení skutečné karty se přenesl čas a oba přehrávače zůstaly pozastavené. |
| T3 | `playback` prošel samostatně i 16/16 pod zátěží ve čtyřech souběžných procesech nad výslednou frontou. Kontrola `interrupted auto-next` zůstala stejná. Dřívější selhání se nepodařilo reprodukovat, příčina zůstává otevřená. |
| T0, T5–7 | Prošly `offline` včetně dalšího běhu s indikátorem zařízení, `listening`, `local_player`, `index_recordings`, `matrix_cell`, `plays_list`, `audio_sources`, `shared_services`, `playback_variant` a `looper_drawer`. Pokrytí zahrnuje IndexedDB, zamítnutí a změny zdrojů, skutečnou kartu editoru, mobilní rozměry a seznam s 2 500 položkami. `index_readonly` odmítl 27 zápisů a 3 neplatné tokeny v syntetické relaci. Integrační `recordings-page` 30/30, výchozí serverová sada bez doplňku prohlížeče 204/204. |
| Firefox | Doplňková jednorázová zkouška ve Firefoxu ESR 153.5.1 na localhostu s přechodným profilem, povoleným přehráváním, virtuálním výstupem ALSA a daty z přípravku indexu. Prošel výběr v pauze, Play, posun, uložení pořadí za běhu, odchod a návrat, automatické pokračování i předání do Looperu. Rozsah byl menší než v Chromiu. |

### Příčina prvního selhání T8

Původní odpověď na WAV vracela celé tělo s HTTP 200 i při požadavku Range. Před kontrolou po uložení byl element stejný a hrál, ale `seekable.end(0)` bylo 0 a čas přibližně 0,25 s. Se stejným WAV a obsluhou rozsahů HTTP 206 byl konec 60 s a čas přibližně 5,19 s. Test `vz2_index_playlists.browser.test.js` proto obslouží bajtové rozsahy a před editací ověří dokončený posun na pátou sekundu. Původní kontrola identity, přehrávání a času po uložení zůstala zachována. Produkční přehrávač se neměnil.

### Další neúspěšné běhy a neověřené oblasti

- Nad rámec předepsané osmičky vypršelo čekání na start ve starších `vz2_boot.browser.test.js:77` a `vz2_workspaces.browser.test.js:255`. Oba vyřezávají HTML z PHP bez aktuální šablony Playlistů a dalších částí indexu. Hlášeny chybějící prvky a chyby inicializace. Spuštění indexu s PHP a přihlášením prošlo. Pokrytí těchto dvou historických sad zůstává neověřené.
- Volitelný běh `full` s `VZ2_TEST_BROWSER=recordings` prošel 143 kontrolami a skončil na `vz2_recordings.browser.js:28`. Očekává `.recording-title` u jednostopé nahrávky ihned po otevření kolekce. Od etapy 6 se tato karta vykresluje ve Správě (`js/vz2.js:1030`). Další kroky tohoto historického scénáře neproběhly. Testy zůstaly zapnuté a beze změn.
- Stažení sestavení Firefoxu a WebKitu pro Playwright odmítla síť s HTTP 403. Firefox ESR byl dostupný z balíčku Debianu. Safari, iOS, fyzické telefony, systémové ovládání médií, skutečná kvalita zvuku a úplná matice všech kombinací zařízení, přehrávačů a poruch nebyly ověřeny. Zkoušky proběhly mimo hosting.
