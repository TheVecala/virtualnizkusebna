# VZ2.7 · Etapa 8 · Playlisty v indexu a živá fronta

[Plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce A32–37b a A47](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md) · [Etapa 7](vz2.7-etapa-7-zprava.md)

## Návaznost a rozsah

Větev `beta` byla před zahájením čistá. Po `git fetch origin beta` ukazovaly HEAD a FETCH_HEAD na schválenou etapu 7 v `37661eaa840c32414eacd1c754c4bab37bbe8839`. Výsledný commit určí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-8-zprava.md`.

Během práce přestalo prostředí přijímat příkazy. Připojení k terminálu opakovaně hlásilo nedostupný executor. Výsledné soubory byly proto sestaveny přes rozhraní GitHubu z ověřeného výchozího commitu. Lokální pracovní kopie v odpojeném prostředí může obsahovat neúplné rozpracované úpravy. Pro pokračování vycházet z ověřeného vzdáleného commitu, případné místní rozdíly nejprve porovnat.

Nedošlo k připojení k provozní databázi, změně schématu, zápisu do společného úložiště ani nasazení. Zápisové testy používaly pouze simulované odpovědi v paměti. Etapa 9 nebyla zahájena. **Ověření etapy 8 je částečné.**

## Změny

- `index.php`, `js/vz2-layout.js` a `css/vz2-workspaces.css` přidávají třetí volbu do stávající navigace. Výběr je v levém panelu, na mobilu ve výsuvném panelu, na tabletu je přístupný ze záhlaví. Běžná plocha s Textem a Mapou se skryje bez demontáže. Stav Looperu zůstává u svého vlastníka. Mixér používá dosavadní samostatné prostředí.
- `php/inc/vz2_playlist_view.php`, `css/vz2-playlists.css` a `js/vz2-playlist-workspace.js` sdílejí přehrávač záhlaví, výběr, editor, správu, výběr zdrojů přes Vz2PlaysList, lokální náhled a sdílení. `playlisty.php` a `js/vz2-playlists.js` zachovávají samostatný vstup a odkazy s playlist_id. Index připojuje prostor až při vstupu přes `js/vz2-index-playlists.js`. V režimu Playlisty se pozice a výběr uchovávají v paměti stránky. Opuštění pozastaví i čekající pokračování. Návrat ověří zdroj a nespouští zvuk. Předání do Looperu používá ověření verze a potvrzení převzetí z etapy 5.
- `js/vz2-index-recordings.js` nabízí Přidat do playlistu podle akce add_to_playlist ze společného API. Volba playlistu načte jeho aktuální revizi, zachová dosavadní id položek a přidá play_id nebo recording_id. Lze vytvořit i nový playlist. Přehrávač seznamu a výběr skladby či zkoušky zůstávají na místě. Přímé přidání dovoluje opakovaný výskyt, editor zachovává označení již přidaných zdrojů. Při konfliktu se zápis automaticky neopakuje.
- `js/vz2-playlist-store.js`, `js/vz2-play-preview.js`, `js/vz2.js` a `php/ajax/vz2_playlists.php` propojují dostupnost a kontrolu relace. Úspěšná odpověď playlistového API zahrnuje id účtu. Oprávnění, režim hosta a kontrola revize na serveru se nemění. Serverový zákaz má přednost před lokální kopií. Oznámení o ztrátě souboru, změna verze v katalogu či ztráta relace ukončí práci s dotčeným zdrojem. Žádné nové offline úložiště.
- Aktualizovány kartičky v `help/locales/cs.json` a závazná dokumentace. Úprava playlistu se projeví v tom dokumentu, který obdržel potvrzenou odpověď. Synchronizace změn mezi kartami v reálném čase se nezavádí.

## Živá fronta

`Vz2PlaylistQueue.update` v `js/vz2-playlist-queue.js` přijímá uložené pořadí. Identitou je id konkrétního výskytu, takže dvě stejné nahrávky mají různý kurzor. Při přesunu zůstává element, čas a oprávnění k přehrávání. Konec se řídí aktuálním pořadím. Během čekání na automatické pokračování může potvrzená změna přesměrovat další výběr, stále se stejným oprávněním koordinátoru. Ruční volba zneplatní staré čekání. Pauza dovolí dokončit přípravu bez spuštění.

Po odebrání právě přehrávaného výskytu ukazuje záhlaví dohrávání mimo seznam. **Technická volba** pro neurčený případ po odebrání je pokračovat na uvolněném místě v novém seznamu. Pokud místo leží za koncem, fronta se zastaví. Při další změně během dohrávání se zachová mezera v mezích nového seznamu. Nové ověření původního zdroje má přednost před dohráním. Změnu verze nebo časových mezí nelze zaměnit za přesun. Neuložený koncept, 409 a jiné neúspěšné zápisy nemění platnou frontu.

## Testy a evidence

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

### Zbývající ověření před schválením

V prostředí s PHP a Chromiem spustit nad výsledným commitem

```bash
for f in index.php playlisty.php php/inc/vz2_playlist_view.php php/ajax/vz2_playlists.php; do php -l "$f" || exit; done
php _pomocne/tools/check_help.php
for t in index_playlists playback offline listening local_player index_recordings matrix_cell plays_list; do node "_pomocne/tests/vz2_${t}.browser.test.js" || exit; done
node _pomocne/tests/vz2_index_readonly.test.js
```

Nový `vz2_index_playlists.browser.test.js` zachytává HTTP včetně zápisů. `vz2_index_fixture.js` zahrnuje společnou šablonu. V `vz2_playback.browser.test.js` zůstala podmínka interrupted auto-next stejná, při selhání se nově vypíše stav obou přehrávačů, čas a čísla požadavků. Zopakovat i pod zátěží. V databázovém scénáři `vz2_playlists.browser.js` je historické očekávání snímku nahrazeno kontrolou přesunutého výskytu, identity audia a času.

Nebyly provedeny závěrečné testy skutečného HTMLAudioElement, IndexedDB a přenosu do Looperu, kompletní T0/T3/T6, mobilního vzhledu, Safari, Firefoxu ani testy s přihlášením a izolovanou databází. U databázových scénářů je třeba použít výhradně oddělené testovací prostředí. Ověřit i nerozehranou frontu, souběh dlouhého ukládání a automatického přechodu, povolení otevření karty a přístupnost ovládání na úzkých displejích.
