# VZ2.7 · Etapa 3 · Koordinátor přehrávání

[Plán](vz2.7-plan.md) · [Specifikace § 2](vz2.7-specifikace.md) · [Akce](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md) · [Etapa 2](vz2.7-etapa-2-zprava.md)

## Výchozí stav a rozsah

Větev `work` bez upstreamu, na začátku čistá. Po `git fetch origin beta` odpovídal HEAD cíli `origin/beta` i dokončené etapě 2 na `616c2c035247baedc8df2c82de78519a1905bf79`. Po přerušení znovu ověřena shoda historie. Výsledný commit je ten, který přidal tuto zprávu. Z kořene jej určí příkaz

~~~bash
git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-3-zprava.md
~~~

Etapa 3 řeší výhradní přehrávání v dokumentu. Bez změny schématu, práv, rozvržení či pravidel výběru zdrojů. Bez nasazení. Dosavadní společný rám Looperu a Mixéru, předávání média Poslechu, životnost rozpracovaných editací a umístění přehrávačů zůstávají předmětem dalších etap.

## Implementace a podmínky převzetí

- Nový `js/vz2-playback.js` se načítá před adaptéry v `index.php`, `live.php`, `matice.php`, `nahravky.php`, `playlisty.php`, `srovnavac.php` a `useky.php`. Každý dokument má vlastní instanci. `register` odmítá duplicitní prostor. `request` synchronně mění vlastníka před čekáním, přeruší předchozí prostor a zruší předchozí signál. Lístek rozlišuje instanci a pořadí. `current()` kontroluje identitu i při opětovné registraci. `pause` ruší také čekání, `finish` uvolní pouze platný lístek, `dispose` ukončí registraci jednou. Pozice, výběr, soubory a fronta patří adaptérům.
- `forMedia` sdílí adaptér jednoho elementu. `play` vrací started nebo cancelled. Oproti návrhovému pseudokódu se skutečná chyba po ukončení požadavku předává původní zamítnutou Promise kvůli obsluze NotAllowedError. `startMedia` slouží i pro pokračování s existujícím lístkem. Nativní událost play vlastnictví neuděluje. Neautorizovaný start se umlčí. Při pagehide se ruší čekání a zvuk, při návratu se nic samo nespustí.
- `js/vz2-audio.js`, `vz2.js`, `vz2-player.js`, `vz2-car-mode.js`, `vz2-history.js`, `vz2-segments.js` a `hrani.js` předávají ovládání přes adaptéry. Otevření a posun nezískají lístek. `vz2-cache.js` při výměně Blobu a `vz2-timestamp-playback.js` při smyčce včetně konce souboru hlídají platnost pokračování. Odstraněny konkurenční hromadné pauzy při startu.
- `js/multitrack.js` řídí graf jako celek. Pozdní dokončení AudioContext.resume po pauze už nenaplánuje stopy. Přerušení během posunu ruší návrat ke zvuku. `vz2-best-takes.js` rezervuje přehrání náhledu před dokončením přípravy stop.
- `js/vz2-playlist-queue.js` a `vz2-playlists.js` rozlišují požadavek přehrávání od generace položky. Hranice a ended mohou posunout položku jen jednou. Automatické pokračování i přeskočení nedostupné položky respektuje přerušení. Při návratu z mezipaměti stránky zůstává fronta pozastavená.
- V `help/locales/cs.json` je doplněna kartička běžného přehrávače. Nový test `_pomocne/tests/vz2_playback.browser.test.js` a rozšířené multitrack_browser_smoke a vz2_listening ověřují koordinaci. Scénáře vz2_offline, vz2_history, vz2_recordings a vz2_workspaces zadávají uživatelský povel přes koordinátor. Přímý nativní start zůstává negativním testem v nové sadě.

## Výsledky

Linux, Node 24.19.0, Playwright 1.62.1, Chromium 151 headless. PHP CLI 8.4 dočasně rozbalené v /tmp. Níže jsou příkazy z kořene, rozhoduje návratový kód jednotlivé sady. Chromium spuštěno mimo omezený sandbox. Po chybě spawnSync EPERM v sandboxu prošel test timestamp_model samostatně mimo něj.

~~~bash
export PHP_BIN=/tmp/vz3php/usr/bin/php8.4 LD_LIBRARY_PATH=/tmp/vz3php/usr/lib/x86_64-linux-gnu PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
printf '%s\n' vz2_playback.browser multitrack_browser_smoke vz2_{listening,offline,playback_variant,looper_drawer,shared_services,waveform_cache,audio_sources,plays_list,annotation_editor,segments}.browser | xargs -P 2 -n 1 bash -c 'timeout 110s node "_pomocne/tests/$0.test.js" >"/tmp/v3-$0.log" 2>&1; echo "$0 $?"'
for name in multitrack_contract multitrack_sample_rate vz2_timestamps vz2_timestamp_model vz2_timestamp_replacement_playback; do node "_pomocne/tests/$name.test.js"; done
timeout 25s node _pomocne/tests/vz2_timestamp_model.test.js
"$PHP_BIN" _pomocne/tools/check_help.php
for f in index.php useky.php live.php matice.php nahravky.php playlisty.php srovnavac.php; do "$PHP_BIN" -l "$f"; done
for f in $(git diff --name-only -- '*.js') js/vz2-playback.js _pomocne/tests/vz2_playback.browser.test.js; do node --check "$f"; done
git diff --check
~~~

- Z deseti prohlížečových sad etapy 2 zůstává 9 úspěšných. Nový test koordinátoru i dříve blokované Úseky prošly. Celkem **11/12**. Jediný kód 1 má `vz2_looper_drawer.browser.test.js:74` (Legacy simple/advanced editor contract). Stejný nesoulad se starším formulářem zaznamenala etapa 2. Kontrola zůstala aktivní, následné kroky této sady nelze započítat. Současný editor a playback_variant prošly.
- **5/5** doplňkových sad prošlo. Syntaxe změněných JS a sedmi PHP vstupů i kontrola diffu v pořádku. Nápověda má 91 kartiček ve 20 JSON souborech, bez chyb a upozornění.

## Rozsah důkazů a zbývající rizika

| Plán | Ověřeno | Zbývá ověřit |
|---|---|---|
| T3 | Převzetí a pauza, opakovaný Play, zpožděný resolver, IDB, metadata Blobu, play a resume, chyba startu, přerušení auto-next a smyčky, posun Mixéru, dvě karty. V testovaných přechodech se starý prostor neobnovil. | Všechny dvojice v reálném UI, systémové ovládání na zařízení a akustický výstup. Smoke Mixéru používá náhradní AudioContext a úložiště, listening zahrnuje i skutečný Web Audio kontext v Chromiu. |
| T0 | Oddělené lokální URL, zpoždění IDB, verze, neúplné soubory, kvóta, reconnect, zamítnutí 401/403/404 a následný offline pokus v testované cestě náhledu. | Úplná matice adaptérů včetně 503, odhlášení, změny účtu a odebrání práv k již dekódovaným datům. Zachováno dosavadní chování sondy katalogu při návratu online. Koordinátor nepotvrzuje platnost přihlášení po návratu z historie. Ověření účtu a invalidaci zdrojů je třeba řešit společně se službou dostupnosti. |
| T12a | 100 cyklů opětovného připojení fronty s kontrolou uvolnění zdrojů, velký syntetický seznam, simulované pagehide/pageshow s persisted. | Skutečná obnova z bfcache, opakované obnovení celé stránky, profil paměti, sítě a odezvy dlouhého mixu na mobilu. |

Prohlížečové testy používají izolované odpovědi a syntetické audio. Neběžely proti produkci ani přihlášenému backendu. Pomocné scénáře history, recordings a workspaces prošly kontrolou syntaxe, jejich integrační průchod se neprováděl. Firefox, Safari a fyzická zařízení nebyly testovány. Výsledky dokládají koordinaci v pokrytých cestách, úplná akceptace na cílových zařízeních zůstává otevřená.

Etapa 3 je připravena k vyhodnocení. Etapa 4 nebyla zahájena.
