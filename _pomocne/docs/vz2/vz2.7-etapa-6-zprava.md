# VZ2.7 · Etapa 6 · Seznam nahrávek v hlavním indexu

[Plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md) · [Etapa 5](vz2.7-etapa-5-zprava.md)

## Návaznost a rozsah

Větev `beta` byla před zahájením čistá. Po `git fetch origin beta` ukazovaly HEAD a FETCH_HEAD na schválenou etapu 5 v `9b2230f6bd1d2ef54b77b82175654fb329fbcbf1`. Commit etapy 6 určí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-6-zprava.md`.

Změna se týká panelu Nahrávky ve Skladbách a Zkouškách. Nebylo provedeno nasazení, připojení k provozní databázi, změna schématu ani zápis do společného úložiště. API, serverová oprávnění a konfigurace zůstaly beze změny. Samostatné stránky zůstávají dostupné. Integrace Matice a Playlistů zůstává pro etapy 7 a 8.

## Jak index pracuje

| Část | Výsledek a místo v kódu |
|---|---|
| Panel | `index.php`, `css/vz2-workspaces.css` a `js/vz2-index-recordings.js` přidávají dvě volby uvnitř dosavadního panelu. Výchozí **Zahrání** slouží k poslechu, **Soubory a správa** ukazují úplnou fyzickou složku. Vícestopy a přílohy jsou dostupné v obou pohledech. |
| Seznam | `Vz2IndexRecordings.mount` používá jednu instanci `Vz2PlaysList`, kontext `recordings` a omezení podle `song_id` nebo `rehearsal_id`. Režimy mají samostatné předvolby `index:song` a `index:rehearsal`. Skupiny se poprvé rozbalí. Ve Zkouškách je výchozí seskupení podle zkoušek, kde jsou vidět i celé záznamy. Filtr skladeb nebo seskupení podle skladeb celé záznamy bez skladby skryje podle společného modelu. Pořadí skupin a zahrání dodává `php/inc/vz2_plays.php`. |
| Data a dostupnost | Úplný katalog nadále řídí navigaci a správu. Seznam využívá stávající čtecí API `vz2_plays.php`, detail na vyžádání, barvy skladeb a rozhodnutí resolveru o souboru. Při navigaci se znovu použijí načtená data. Obnova katalogu nebo změna revize značek vyžádá novou projekci. Předchozí požadavek se zruší. Při výpadku zůstane poslední seznam s upozorněním a možností opakování. |
| Přehrávání | `js/vz2.js` již neobsahuje `singlePlayer`, `transferInline` ani vlastní audio v propojených řádcích. `js/vz2-local-player.js` drží nejvýše jeden líně vytvořený audio prvek pro tento seznam. Název rozbalí detail, Play spustí poslech, ↗ předá zdroj do `receivePlay`. U výstřižku je dostupný i povolený originál. Převod času, ochrana rozpracované práce a potvrzení úspěchu zůstávají společné s etapou 5. |
| A23–25 | Filtr, řazení, změna popisu, přepnutí pohledu a skrytí panelu ponechají transport. Pouze při skrytém aktivním řádku se v záhlaví pracovního prostoru objeví název a pauza. Změna vlastníka, odvolání práv nebo neplatná verze ukončí příslušný zdroj. Přepnutí do Mixéru pozastavuje běžné prostředí přes dosavadní koordinátor. |
| Správa | `renderFiles`, `recordingCard` a `reorderControls` v `js/vz2.js` používají nezkrácené pole fyzických nahrávek v pořadí katalogu a jeho revizi. Šipky pro změnu pořadí nahrávek jsou ve správě. Zůstává úprava popisků a názvů, přesun, stažení, náhrada, odstranění audia i záznamu, správa stop a příloh, prázdné složky a upload podle práv. Překreslení odpojí odběry indikátorů. Vazby na vícestopy vedou do samostatného Mixéru. |
| Odkazy | `showOwner` přejde k fyzickému vlastníkovi a rozbalí kartu. `applyRoute`, `Vz2PlaysList.reveal` a `openAt` obnoví u odkazu na jednostopé audio výběr a čas bez automatického spuštění. I přes uložený filtr lze dočasně ukázat odkazovaný řádek bez přepsání preference. Odkaz na samotný soubor používá jeho čas. Chybí-li projekce, zůstává cesta ke kartě souboru. Historie nepřepisuje Looper ani Mixér. |
| Místní kopie | `Vz2Offline.useBlob` v `js/vz2-cache.js` může převzít držitele stávajícího požadavku. `useLocal` po výslovném uložení kontroluje verzi a velikost a přepne živý zdroj se zachováním času. Pokračování vyžaduje stále platný požadavek. `js/vz2-play-source.js` zpřístupňuje stav HTTP pro rozlišení výpadku při opětovné kontrole od odmítnutí přístupu. Nový start stále vyžaduje ověření podle pravidel etapy 5. |

Výběr kolekce a předání do `Vz2SongDetails`, `Vz2Content.mountPreviews` a Mapy zůstaly oddělené od přehrávání. V `help/locales/cs.json` jsou aktualizované karty pro poslech, uložení, Skladby, Zkoušky a správu.

## Výsledky ověření

Linux, Node 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173 headless a PHP CLI 8.4.27. **22 sad spouštěných přes Node prošlo**. Navíc prošla samostatná kontrola indikátorů a 41 kontrol modelu Mapy v PHP. Prohlížeč používal izolovaná data, lokální skripty a simulované odpovědi. Audio testy pracovaly se syntetickými WAV a skutečnými prvky prohlížeče.

| Scénář | Ověřeno |
|---|---|
| T6 | Nový `vz2_index_recordings.browser.test.js` prošel oba režimy, roli správce, omezeného muzikanta a hosta v testovací šabloně. Kontroluje vazbu klipu bez duplicity, přechod k originálu, celou zkoušku, záznam bez audia, vícestopu, ovládání pořadí stop, možnosti správy, odložený náhled přílohy a otevření uploadu v prázdné složce. Zkontroloval také změnu textu podle kolekce, zobrazení Mapy nebo značek a načtení diskuse. |
| T6 zápis | I při filtru bez výsledků zachytil test úplný požadavek na pořadí `[20,12,13,14]` včetně vícestopy, smazaného audia a klipu, se správnou revizí, složkou a CSRF. Simulované 403 ponechalo přehrávání. Samostatný `vz2_index_readonly.test.js` spouští kopii skutečného `php/ajax/vz2.php` v dočasné složce s knihovnami projektu, testovací relací, náhradou ověření CSRF a zakázaným zápisem. Všechny tři role obdržely 403 pro devět operací a pro neplatný token. Ověřena je reakce vstupního bodu a ochrana `vz2_ready(true)`, autentizace je simulovaná. |
| T0 | Offline a lokální sady ověřily IndexedDB, příznaky před i po Play, dvě karty, uložení za běhu i při pauze, výpadek sítě, 503, odmítnutí přístupu, změnu hashe, účtu a uvolnění URL. Samostatný běh `--device-indicator` prošel i pro Looper a Úseky. |
| T5a–c | Ověřeny souběžné seznamy, jediný aktivní výstup, přerušení čekajícího startu, relativní čas, hranice, otevřený konec, klip, celá nahrávka, předání do Looperu bez spuštění, chyba při předání a ochrana původní práce. V indexu pokračoval stejný audio prvek po hledání, skrytí panelu, správě, změně popisu a selhání obnovy. Přechod do jiné složky jej uvolnil. |
| T11a | Fyzický odkaz s časem 7 250 ms, první Play z dané pozice, Zpět a Vpřed bez automatického zvuku a celá zkouška v čase 3 200 ms přes uložený filtr. Další sady pokrývají otevření editoru, Mixér a Úseky. |
| T12a | Ve 100 cyklech přechodu mezi dvěma složkami a přepnutí správy nepřibyl požadavek na seznam zahrání ani audio. Zůstala jedna instance seznamu a jedno záhlaví. V posledním měření trvala série 11 976 ms. Chromium po vynuceném GC hlásilo před a po sérii 404 / 404 posluchačů, 2 497 / 2 495 uzlů a 2 684 016 / 2 876 032 bajtů využité paměti JS. Při dalších 2 501 nahrávkách v jiné složce se v aktivní vykreslily jen tři relevantní řádky. Seznam nepřetekl při šířkách 390, 820 a 1 440 px. |

### Reprodukce

Z kořene repozitáře. Uvedené cesty k PHP a knihovnám jsou místní pro toto prostředí. Po úpravě společné testovací šablony byly znovu spuštěny všechny její spotřebitelské sady.

```bash
export PHP_BIN=/tmp/vz3php/usr/bin/php8.4 LD_LIBRARY_PATH=/tmp/vz3php/usr/lib/x86_64-linux-gnu PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
printf '%s\n' vz2_{index_recordings,offline,local_player,listening,playback_variant,looper_drawer,playback,shared_services,waveform_cache,audio_sources,plays_list,annotation_editor,segments,downloads_panel}.browser multitrack_browser_smoke multitrack_contract multitrack_sample_rate vz2_timestamps vz2_timestamp_model vz2_timestamp_replacement_playback vz2_index_readonly vz2_song_map | xargs -P 3 -n 1 bash -c 'timeout 180s node "_pomocne/tests/$0.test.js" >"/tmp/v6-$0.log" 2>&1; echo "$0 $?"'
timeout 130s node _pomocne/tests/vz2_offline.browser.test.js --device-indicator
"$PHP_BIN" _pomocne/tests/vz2_song_map.php
"$PHP_BIN" -l index.php
"$PHP_BIN" _pomocne/tools/check_help.php
for f in $(git diff --name-only 9b2230f -- '*.js') $(git ls-files --others --exclude-standard -- '*.js'); do node --check "$f" || exit; done
git diff --check 9b2230f
```

Kontrola nápovědy prošla pro 91 kartiček ve 20 souborech bez chyb a upozornění. Kontroly syntaxe a rozdílů prošly.

### Diagnostika, odchylky a neověřené oblasti

- Stávající testy `listening`, `offline`, `local_player` a `playback_variant` nyní používají lokální ovládání seznamu. Nová příprava dat `vz2_index_plays_fixture.js` poskytuje oddělené odpovědi seznamu a detailu. První běh při přepnutí uživatele správně odmítl chybnou identitu testovacího seznamu. Dodatečný test indikátorů odhalil souběžně vložené ovládání samostatných Úseků v testovací šabloně indexu. Obě chyby přípravků byly opraveny. Žádné kontrolované zamítnutí nebylo vypnuto.
- Dispoziční volbou je přepínač uvnitř existujícího panelu. Úplná fyzická správa je dostupná i při neúspěšném načtení seznamu. Katalog a projekce jsou dvě čtení, takže po souběžné změně může být potřeba obnova. Při spuštění se ověřuje konkrétní zdroj.
- Bez živého serveru, skutečného přihlášení a MySQL nebyly provedeny úspěšné zápisy, upload, přesun, náhrada ani mazání skutečných souborů. Testy akcí a odmítnutí nenahrazují end-to-end ověření rolí a transakcí. Před nasazením je třeba tyto scénáře dokončit na izolované kopii.
- T11a pokrývá vybrané dosavadní odkazy. Úplná matice aliasů, návrat přes přihlášení a budoucí formát sdílení nejsou ověřeny. T12a neměří nativní paměť, bfcache na fyzickém zařízení ani jednu složku s tisíci současně rozbalenými řádky. Dva snímky haldy neprokazují dlouhodobý trend. Zbývají fyzické mobily, dlouhé stopy a další prohlížeče.

Etapa 7 nebyla zahájena. Další postup vyžaduje schválení.
