# VZ2.7 – Etapa 9B · Úseky

Větev `beta` vychází z [revize 9A](vz2.7-etapa-9a-revize-useku.md) na `11442133acb8af3950a2afe27f38e0836d161fbb`. Výsledný commit implementace, testů, nápovědy a specifikace je `9528eaf985757620b819b1d4087cbe31ab99f4a0`. Následuje pouze tato zpráva. Její commit vrátí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-9b-zprava.md`.

Práce proběhla v samostatném pracovním stromu z ověřené vzdálené větve. Starší místní strom s rozpracovanými změnami zůstal nedotčený. Bez nasazení, migrace, změny práv, zápisů do produkce nebo sdílených souborů. Etapa 10 nebyla zahájena.

## Výsledek podle pracovních kroků

Před implementací byly doplněny [specifikace](vz2.7-specifikace.md), [plán](vz2.7-plan.md), [akce](vz2.7-akce-prehravacu.md) a [T9](vz2.7-testovaci-plan.md). Nápověda v `help/locales/cs.json` odpovídá novému vstupu a ovládání.

1. **Přehrávání a editor.** Úseky mají vlastní přehrávač a výběr. Používají koordinátor, společné uložené značky, kontroly zdroje a ochranu editoru. Při ztrátě konceptu lze uložit a pokračovat, zahodit změny nebo zůstat. Editor čeká na zápis a při chybě ponechá koncept. Běžné skrytí práci neruší. Při opuštění stránky platí omezení standardního upozornění prohlížeče.
2. **Výběr.** Oba hostitelé používají společné šablony `php/inc/vz2_segments_*.php`, Vz2PlaysList a specializovaný výběr fyzických řádků. Zachován je hromadný i ruční výběr, filtr, neoznačené nahrávky, značky bez zvuku, samostatné soubory, klipy a přístup do Mixéru. Úseky jedné nahrávky navigují v jedné ose. Bez odkazu je plocha prázdná. Předvolby 1/5/10 nahradí výběr dostupnými originály bez spuštění. Po vyprázdnění se vrátí velká tlačítka. **Předpoklad** je, že chronologii určuje stávající pořadí zkoušek podle sort_order a následně ID sestupně jako v `php/inc/vz2_plays.php`. Pokud bylo pořadí ručně změněno, může se lišit od kalendářního data.
3. **Pracovní stav a předání.** `js/vz2-segments.js` drží čas, platnou značku a výřez v paměti stránky podle identity a verze. Společné měřítko má jeden výřez. Odkaz a předaný čas mají přednost. Neobnovuje se aktivní smyčka ani přehrávání. `js/vz2.js` a přijímač Úseků předávají čas v souřadnicích ověřeného souboru, do Looperu také známé hranice. Převzetí je pozastavené, odesílatel se zastaví až po potvrzení. Ostatní řádky zůstávají. Samostatná stránka využívá potvrzení z karty editoru. Přímý přenos zachovává fyzický soubor. Při volbě alternativy se používají pravidla společného resolveru, bez odhadování posunu klipu z délky.
4. **Přehled a ovládání.** Výchozí je společná osa bez waveformů. Lze přepnout na relativní šířku, měnit přiblížení, vrstvy, barvy a popisky. `css/vz2-segments.css` a sdílené ovládání zvýrazňují aktivní řádek, usnadňují přístup k času, přehrávání, detailu a dočasnému skrytí výběru. Bez globální lišty.

## Opravy a jejich ověření

| Bod | Výsledek v kódu | Rozsah ověření |
|---|---|---|
| U1 | Posun v [A,B) ponechá meze a opakování, mimo ně se označí celá nahrávka. | Chromium, posun uvnitř i ven, stop a opakování. |
| U2 | Soukromý výběr adaptéru nemění výběr druhého prostoru. Zápisy značek se sdílejí. | Událost cizího výběru, obousměrný přenos v indexu, aktualizace značek. |
| U3 | Kontrola účtu, verze, dostupnosti a zákazu v `vz2-segments-source.js` a přehrávači, odpojení zakázaného zdroje a uvolnění URL. | Sady offline a audio_sources. Všechny kombinace odvolání práv během již hrající lokální kopie na obou stránkách nebyly reprodukovány. |
| U4 | Kandidát načteného audia se ověřuje před výměnou. Staré odpovědi pozbývají platnost. Přehled bez přehrávání audio nepřednačítá. | Přerušený požadavek zachoval původní element i čas. Test pozdních značek, zrušení přechodu s konceptem a úspěšného zápisu. |
| U5 | Play po pauze pokračuje od kurzoru. Dvojklik a samostatné tlačítko umožňují start od začátku. | Pauza, pokračování, nový start v Chromiu. Fyzický dotyk neověřen. |
| U6 | Doplnění konce nabídne čas stejné nahrávky za začátkem, ruční editace zůstala. | Ověřeno živým kurzorem v indexu. |
| U7 | Nejvýše tři souběžné požadavky na přehled, stav řádku, opakování chyby, sdílená cache, bez úplného dekódování. | Simulovaná chyba 503, opakování, vypnutí a zapnutí, viz měření. |

Při rozšiřování testů se projevilo rušení platného přenosu po obnovení objektů značek. Platnost se nyní ověřuje podle požadavku a identity. Závěrečný běh zahrnuje i tento přenos.

## Provedené kontroly

Linux, PHP 8.4, Node 24, Playwright a headless Chromium. Databázový běh používal výhradně izolovanou MariaDB na 127.0.0.1, port 34387, s kontrolou datového adresáře /tmp/vz8/db/ a dočasnou kopií aplikace. Po testech zůstaly pouze systémové databáze a instance byla zastavena.

- `VZ2_TEST_DB_PORT=34387 VZ2_TEST_BROWSER=playlists VZ2_TEST_SUITE=segments-picker node _pomocne/tests/vz2_integration.test.js` prošlo **38/38**. Skutečné PHP stránky indexu a useky.php, účty hosta a editoru, práce se značkami, předvolby, vyloučení klipů, předání včetně samostatné karty, návrat, prázdná plocha a šířky 320, 390, 768, 820, 1050, 1199, 1200 a 1440 px. Dřívější průchody 34 a 36 kontrol jsou podmnožiny.
- `node _pomocne/tests/vz2_segments.browser.test.js` prošel včetně U1/U2/U5 a zátěžové simulace. Jde o přípravek se simulovanými odpověďmi.
- **14/14** regresních sad příkazem `node _pomocne/tests/vz2_NAZEV.browser.test.js` pro playback, listening, offline, local_player, index_playlists, index_recordings, matrix_cell, looper_drawer, annotation_editor, timeline_gestures, shared_services, waveform_cache, audio_sources a plays_list. Prošel i offline s `--device-indicator`. Po posledních úpravách opakováno sedm sad playback, listening, offline, looper_drawer, annotation_editor, timeline_gestures a shared_services. Konflikty a chyby editoru byly kontrolovány také simulací.
- `node _pomocne/tests/vz2_index_readonly.test.js` prošel včetně odmítnutí tří neplatných CSRF požadavků. Prošly také jednotlivé `node _pomocne/tests/vz2_NAZEV.test.js` pro segments, playlist_live a playlist_workspace.
- `node --check` a `php -l` pro změněné skripty, `git diff --check` a `php _pomocne/tools/check_help.php` prošly. Nápověda má 91 kartiček, 20 JSON souborů, bez chyb a upozornění.

### Měření a meze výsledků

První otevření výběru vyžádalo jednu projekci o 35 137 bajtech JSON, žádný další katalog, značky ani média. Přepnutí na stejném načteném zdroji nepřidalo požadavek na značky nebo média.

Deset simulovaných hodinových os se 4 096 hodnotami na osu, umělým zpožděním a jedním selháním mělo v závěrečném běhu čas 1 303 ms při prvním načtení a 822 ms při opakování. Nejvýše tři souběžné požadavky, celkem 11 pokusů včetně opravy chyby, po opětovném zapnutí žádný další požadavek na křivky. Přehled nestáhl audio. Časy ovlivňuje souběh testů. Nebyla měřena nativní paměť, dlouhodobý růst haldy ani dekódování deseti reálných hodinových souborů.

Zbývá ověřit fyzické telefony a tablety, klávesnici a čtečku v celém editoru, další prohlížeče, blokované otevření nové karty, úplnou kombinaci změn účtu, verze a práv při výpadku sítě a převody všech variant klipů. Kontrola šířek nenahrazuje vizuální a dotykovou přejímku. Safari se řeší samostatně.

**Otevřené problémy z 9A** zůstávají tři historické neúspěšné sady `vz2_boot.browser.test.js`, `vz2_workspaces.browser.test.js`, `vz2_recordings.browser.js` mimo výše uvedených 14 a nepravidelný `interrupted auto-next`. Aktuální průchod playback neprokazuje odstranění příčiny.
