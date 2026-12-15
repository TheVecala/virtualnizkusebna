# VZ2.7 · Etapa 10B · Poslech jako zobrazení Looperu

Výchozí commit větve `beta` je `65fb883b05ac9191ed19120528ee9213f9d75ebe` ([revize 10A](vz2.7-etapa-10a-revize-poslechu.md)). Původní místní revize `24d9fb5` zůstala na záložní větvi `backup-10a-local`. Výsledný commit implementace, testů a dokumentace je `e31618467aecb59d9eb51716df17e918380160d4`. Následuje pouze tato zpráva. Její commit vrátí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-10b-zprava.md`.

## Výsledek a změněné soubory

- `index.php`, `css/vz2-car-mode.css`, `js/vz2-car-mode.js` a `js/vz2-index-recordings.js` poskytují modální Poslech z ikony auta a akcí nahrávky. Ovládání používá přímo `Vz2Player.toggle` a `seek`. Dialog zobrazuje stav Looperu, ovládá výběr, rolování a odkazy. Hranice kapitol vycházejí ze společných časových značek. Chybějící konec se dopočítá pouze pro zobrazení. Při překryvu se zvýrazní všechna platná zahrání, nadpis patří poslednímu začátku. Ruční procházení pozastaví sledování na pět sekund.
- `js/vz2.js` směruje listen=1 pro jednostopé audio do Looperu. Staré vícestopé odkazy otevřou standardní Mixér. Výběr nabízí po pěti aktivních zkouškách podle sort_order a id sestupně, stejně jako Úseky. Každý dostupný jednostopý originál lze otevřít samostatně. Výměnu zajišťuje běžný openLooper s ochranou konceptu, přípravou kandidáta a ověřením platnosti před výměnou.
- `js/vz2-player.js`, `js/vz2-playback.js` a `js/vz2-timestamp-playback.js` zachovávají jediný element a oprávnění Looperu. Vstup ruší i čekající aktivaci omezeného úseku. Pozice v ms se ukládá podle prostředí, datasetu, účtu, nahrávky, souboru, hashe a velikosti. Průběžné zápisy mají odstup pět sekund, při pauze, konci, skrytí nebo zavření Looperu se stav dopíše. Po dohrání se obnovuje začátek. Přednost má výslovný čas včetně nuly. Media Session publikuje metadata a čas po převzetí přehrávání Looperem. Pauza dovolí systémové pokračování, nový vlastník nebo zánik zdroje zneplatní staré povely.
- `php/inc/vz2_timestamps.php` a `php/inc/vz2_plays.php` sdílejí výraz pro pořadí pokusů v celé zkoušce. U opakované skladby dostane zdrojová značka číslo pokusu. Zůstává stávající identita zahrání a začátku.
- V `_pomocne/docs/vz2/` se změnily `vz2.7-specifikace.md`, `vz2.7-akce-prehravacu.md` (A42 až A42c), `vz2.7-plan.md`, `vz2.7-testovaci-plan.md` (T10 A–G) a označení historického návrhu v revizi 10A. Nápovědu doplňuje `help/locales/cs.json`.
- Pod `_pomocne/tests/` se změnily `vz2_listening.browser.test.js`, `vz2_offline.browser.test.js`, `vz2_best_takes.integration.js` a `vz2_plays.integration.js`. Staré kontroly vlastního car-audio a jeho opakovaného načítání nahradily kontroly jediného Looperu, jeho lokálních kopií a bezpečné výměny.

## Ověření

Linux, Node 24, Playwright a headless Chromium 151. Prohlížečové přípravky mají simulovaná HTTP data, skutečný HTMLAudioElement, testovací WAV a podle scénáře IndexedDB. Příkazy z kořene jsou `node _pomocne/tests/vz2_NAZEV.browser.test.js` s nastaveným PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH a podle potřeby PHP_BIN. Test listening povoluje autoplay kvůli přípravku. Výsledek popisuje chování aplikace při této konfiguraci.

| Oblast | Provedeno a výsledek |
|---|---|
| A · Identita | Prošlo v listening. Odkaz na 5 s, Play, zavření, opětovný vstup, otočení a návrat do Looperu. Stejný element i lístek, pokračující čas, bez nového požadavku na audio při přepnutí. Vypnutí opakování souboru. Zachování konkrétních hranic rozpracovaného úseku při vstupu pokrývá kontrola kódu. |
| B · Výběr | Prošlo v listening. Prázdný Looper, pět a následně sedm zkoušek, více originálů, nezdařená výměna za běhu, úspěšná výměna v pauze a volba Zůstat s rozepsanou poznámkou. Zůstává původní funkční zdroj i při chybě kandidáta po volbě zahodit koncept. |
| C · Kapitoly | Prošlo v offline a listening. Prázdný seznam, poznámka mimo kapitoly, opakování, barva a proporce, přesné konce, mezery, překryvy a otevřené konce do dalšího začátku i EOF. Skok v pauze i při hře, průchod do další kapitoly, automatické rolování a potlačení při ručním procházení. Číslování proti skutečným datům zkoušky prošlo v best-takes. |
| D · Rozvržení | Prošlo v listening. Kontroly geometrie včetně 320 × 568, 390 × 844, 568 × 320, 740 × 390, 844 × 390, 820 × 1180 a 1440 × 900. Dlouhé názvy, obě témata, rolovací seznam, desktopový návrat, Escape. Jednorázová sonda změnila viewport během zadrženého načtení WAV a ověřila stejný element a otevřený dialog. |
| E · Pozice | Prošlo v listening a v jednorázové zkoušce se stejným dočasným profilem ve dvou samostatných spuštěních Chromia. První uložilo 17 s, druhé načetlo 17 s v pauze. Ověřeno oddělení účtů a verzí, výslovná nula i nenulový čas, chybějící úložiště a URL obou akcí sdílení. |
| F · Media Session | Prošlo se simulovanými povely Play/Pause a ±10 s, publikací délky, převzetím jiným vlastníkem, zánikem zdroje, opožděným povelem, částečnou podporou i bez API. |
| G · Regrese | Úspěšný běh každé z 15 sad listening, offline, playback, index_playlists, local_player, segments, looper_drawer, annotation_editor, timeline_gestures, shared_services, audio_sources, index_recordings, matrix_cell, plays_list a waveform_cache. Pokrývají také Mixér, přenos do Looperu, editor, výpadek sítě, neúplný Blob a ztrátu relace. Jednotlivé sady proběhly v průběhu implementace. |

Prošly také `node _pomocne/tests/vz2_NAZEV.test.js` pro playlist_live, playlist_workspace, segments a index_readonly (27 odmítnutých zápisů a 3 neplatné CSRF tokeny). Kontroly node --check, PHP lint a git diff --check prošly. Kontrola nápovědy ověřila 91 kartiček ve 20 JSON souborech bez chyb a upozornění.

PHP 8.4 a MariaDB 11.8.9 běžely nad dočasnou kopií aplikace, vlastními účty a médii. Před testy se ověřily port 34583 na 127.0.0.1 a datový adresář /tmp/vz10db/data/. Příkaz `VZ2_TEST_DB_PORT=34583 VZ2_TEST_BROWSER=0 VZ2_TEST_SUITE=NAZEV node _pomocne/tests/vz2_integration.test.js` s PHP_BIN a cestou k Chromiu prošel pro plays 31/31, timestamp-intervals 22/22 a best-takes 23/23 včetně návratu starého odkazu po přihlášení. Sady sdílejí některé kontroly. Po úklidu zbyly jen systémové databáze a instance byla zastavena. Bez změny schématu aplikace, přístupu k provozním datům, sdíleným médiím či nasazení.

## Neúspěšné běhy a otevřené body

- První offline běh odhalil přepsání explicitního času 9 s. Looper nyní rozlišuje vynechaný argument a předaný čas. Starý zjednodušený přípravek značek potřeboval kompletní zdrojové řádky pro skutečný editor. Kontrola přechodu kapitoly nyní čeká i na aktualizaci zvýraznění. Opakované zkoušky prošly.
- Měření plays původně vynechávalo userId v testovacím JSON, proto se velikost proti HTTP lišila o 11 bajtů. Po doplnění identifikátoru testovacího administrátora prošlo původní porovnání velikostí. Chybějící PHP, modul iconv a adresář relací doplnilo dočasné testovací prostředí. Limity čekání v listening a index_recordings se při opakování nepotvrdily.
- V souběžném běhu playback jednou selhalo „IDB read cannot steal playback“. Samostatné opakování beze změny testu prošlo 3/3. Příčina zůstává otevřená. Dříve hlášené „interrupted auto-next“ zůstává evidováno samostatně.
- Nadále jsou otevřené historické neúspěchy vz2_boot.browser.test.js, vz2_workspaces.browser.test.js a vz2_recordings.browser.js. V 10B se tyto celé sady neopakovaly. Staré scénáře samostatného Poslechu ve workspaces vyžadují při opravě přípravku sladění s A42. [Etapa 8](vz2.7-etapa-8-zprava.md) a [9B](vz2.7-etapa-9b-zprava.md) zachycují zbývající rozsah včetně kombinací změn práv a verzí. **Praktická přejímka schválené 9B na Betě zůstává odložena.**
- **Neprovedeno na fyzických zařízeních** zůstává ověření Androidu a iOS, Safari, dotyku a výřezů, čteček, zamčení a zhasnutí displeje, přerušení hovorem, návratu z pozadí, systémových karet, sluchátek, Bluetooth a autorádia při stání. Geometrické kontroly nedokládají naměřený kontrast ani kvalitu zvuku. OS může omezit běh na pozadí a dostupné povely. Při násilném ukončení procesu se může ztratit poslední neuložená část poslechu.

## Ponecháno do etapy 11

Sjednotit formát a zpracování odkazů, ověření verzí a převodů časů mezi zdroji, společnou nabídku sdílení a návrat po přihlášení napříč hostiteli. V 10B zůstává stávající formát listen=1 s recording_id a time_ms včetně nuly.
