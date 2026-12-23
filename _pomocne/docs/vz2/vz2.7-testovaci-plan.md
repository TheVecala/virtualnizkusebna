# VZ2.7 · Testovací plán a výchozí výsledky

[Etapy](vz2.7-plan.md) · [Pravidla](vz2.7-specifikace.md) · [Akce A01–A48](vz2.7-akce-prehravacu.md)

## Rozdělení závěrečného ověření

Platí [samostatně schvalované části 12A–12F](vz2.7-plan.md#další-etapy). V 12A provést izolované automatizované regrese a dostupné technické kontroly T12. Praktická přejímka na Betě včetně 9B–11B patří do 12B. Po opravách v 12C a grafickém doladění v 12D zopakovat regrese v 12E, včetně nápovědy a kontroly distribuce. Kontroly po nasazení na Alfu náležejí výhradně do 12F.

[12B skončila s výhradami](vz2.7-etapa-12b-zprava.md). Závěrečné zápisové testy a zbývající důležité praktické kontroly se rozhodnutím vlastníka přesouvají do 12E. Beta zůstává bez zápisu kvůli společné produkční databázi a úložišti s Alfou. Automatizované zápisy výhradně izolovaně.

**Vlastník projektu schválil [dokončení etapy 12C](vz2.7-etapa-12c-zprava.md)** po praktickém ověření Bety na commitu `17cd3f9a25c19b4f1f2d5f360985f529e2db413d` při zakázaném zápisu. Výsledek činí 59 OK, 0 chyb a 10 NT. Vlastník prakticky ověřil F01, F02, F03, F05, F07, F08 a F09. F06 ověřil částečně. F04 zůstává prakticky neověřeno.

## Otevřené kontroly pro 12E

Zachovat dosavadní evidenci selhání i neprovedených kontrol. NT se nezapočítává do úspěšných výsledků. Sdílení smyček z C04 je započítáno pouze v C01.

- **C02 · F04** – provést všech šest kontrol obnovování pozice.
- **C03 · F06** – ověřit viditelnost čísla pokusu u dlouhého názvu a číslování při rozdělení zkoušky do více souborů.
- **C05** – zopakovat praktické ověření občasného samovolného pozastavení přehrávání (T03). Dosavadní výsledek je nejednoznačný a příčina neurčená. Ověřit také spolupráci Playlistů a Úseků.
- **Zápisové testy** – dokončit odložené scénáře včetně ochrany neuložených změn, konfliktů a ztracené odpovědi serveru.
- Dokončit všechny ostatní dosud neuzavřené kontroly podle tohoto plánu.

Pro samostatnou etapu 12D jsou vedle G01–G04 a N01 evidovány [G05 a G06](vz2.7-plan.md#požadavky-pro-12d). Při ověřování zkontrolovat ovládání smyčky na mobilu i desktopu a jediné úplné hlášení nedostupnosti.


## Výsledky navazujících etap

[Etapa 3](vz2.7-etapa-3-zprava.md) přidala test výhradního přehrávání. [Etapa 4](vz2.7-etapa-4-zprava.md) uvádí příkazy, výsledky a mapování historických kontrol zásuvky. [Etapa 5](vz2.7-etapa-5-zprava.md) přidala `vz2_local_player.browser.test.js` pro T5a–c a související kontroly dostupnosti. [Etapa 6](vz2.7-etapa-6-zprava.md) přidala `vz2_index_recordings.browser.test.js` pro T6, T5, T11a a T12a a `vz2_index_readonly.test.js` pro kontrolu zákazu zápisu. [Etapa 7](vz2.7-etapa-7-zprava.md) přidala `vz2_matrix_cell.browser.test.js` pro T7 v obou hostitelích a ověření T0, T3 a T5 v buňce. [Etapa 8](vz2.7-etapa-8-zprava.md) přidává izolované testy `vz2_playlist_live.test.js` a `vz2_playlist_workspace.test.js`. V aktuálním indexu platí A07–07b, A40 a A42. Níže uvedené výsledky etapy 2 dokumentují tehdejší stav.

## Opakovatelný základ etapy 2

Linux, Node 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173 headless. Z kořene repozitáře v Bash. Deset sad vybráno podle oddílu 12.3 [revize](vz2.7-etapa-1-revize-prehravacu.md). První běh na e6193f6, druhý po úpravách testů. Přesné příkazy (při prvním běhu místo `/tmp/check-` pouze `/tmp/`). Návratový kód číst pro každou sadu, ne za celý cyklus.

~~~bash
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
for name in vz2_{listening,offline,playback_variant,looper_drawer,shared_services,waveform_cache,audio_sources,plays_list,annotation_editor}.browser multitrack_browser_smoke; do
 timeout 110s node "_pomocne/tests/$name.test.js" >"/tmp/check-$name.log" 2>&1
 echo "$name $?"
done
~~~

Při diagnostice tytéž příkazy s užším výběrem jmen, logy mimo repozitář. Běhy s povoleným spuštěním lokálního Chromia. Syntetické HTTP odpovědi a nahrávky, browserové IndexedDB, u části testů povolený autoplay. Smoke Mixéru nahrazuje AudioContext a úložiště. Žádné skutečné přihlášení, backend, změny dat ani hodnocení akustické kvality. Není to úplná integrace ani všechna testovací aktiva projektu.

| Jméno v cyklu | Před | Po | Ověřené chování nebo první překážka |
|---|---|---|---|
| vz2_listening.browser | 1 | 0 | Předtím chyběl getState. Nyní i propojený úsek, Matice, lokální zdroje, souběh s Mixérem a úklid. |
| vz2_offline.browser | 1 | 0 | Předtím timeout bootu. Nyní peaky v IDB, zadržená síť, reconnect, lokální Mixér, pozdní dokončení, mobilní obnova. |
| vz2_playback_variant.browser | 1 | 0 | Předtím timeout bootu. Nyní zoom, seek, smyčka, úpravy značek, zásuvka 320/390/767/960/1440, fullscreen a vytvoření křivky. |
| vz2_looper_drawer.browser | 1 | 1 | Předtím geometrie tlačítek ve výřezu. Nyní starší kontrakt editoru. Podrobnosti níže. |
| vz2_shared_services.browser | 1 | 0 | Předtím text neúplné sady. Nyní stav 2 ze 3, retry, kvóta, revize a konflikt pasáže. |
| vz2_waveform_cache.browser | 0 | 0 | Souběh, abort, verze a dekódování. |
| vz2_audio_sources.browser | 0 | 0 | Místní priorita, izolace verzí, chybné velikosti, storno. |
| vz2_plays_list.browser | 0 | 0 | Filtry, klávesnice, oprávnění, životní cyklus a syntetická velká sada. |
| vz2_annotation_editor.browser | 0 | 0 | Validace, konflikt, rodič pasáže, zachování textu a různé rozměry. |
| multitrack_browser_smoke | 0 | 0 | Logika plánování a stop s náhradami. |

Mimo deset sad byl spuštěn `node _pomocne/tests/vz2_segments.browser.test.js`. Příprava ř. 12 končí `spawnSync php ENOENT`, PHP CLI chybí. Pomocné moduly pro skutečné stránky Matice, playlistů a výběr Úseků očekávají obslužný server, testovací účty a data z integračního prostředí. Nebyly spuštěny proti živému serveru.

### Odůvodnění změn testů

- `vz2_index_fixture.js` pro listening, offline a playback_variant staticky načte šablony indexu včetně Matice, dialogů a vnořených ovládacích prvků (`index.php:177,243–251,281`). Kontroluje přítomnost jedinečných uzlů. Nespouští PHP a nesimuluje všechna větvení rolí.
- `vz2_shared_services` sleduje částečný stav, počet v aria-label a title podle `js/vz2-downloads.js:143–155` a samostatně počet uložených stop. Doplněn rodič pasáže podle `vz2-timestamp-editor.js:137`. Bez něj je formulář záměrně zakázaný.
- `vz2_offline` čeká na skutečnou transakci IDB a dokončení nezávislé práce s křivkou. Reload odděluje paměťovou mapu od studeného čtení (`vz2-timestamp-controls.js:95–177`). Chybějící JSON u webového zdroje nechává stream běžet, jak výslovně vyžaduje playback_variant. Původní kontroly memory, nepřítomnosti implicitního uložení a uvolnění URL běží s výslovně připraveným Blobem přes takeAudio (`vz2-player.js:180–196,257–287`). U zpožděného čtení kontrolovat konkrétní src Looperu, nikoli první URL celé stránky.
- `vz2_playback_variant` kontroluje volnou stranu skutečně umístěného panelu, výšku, viditelnost a nepřekrytí. Pevný předpoklad „pod přehrávačem“ odporoval `vz2-layout.js:221`, `vz2-timestamps.js:221–234` a `css/vz2-workspaces.css:29,268–276`.
- `vz2_looper_drawer` dostal přesnější výřez, závislosti a ověření dosažitelnosti všech tlačítek po posunu záměrně rolovatelné lišty (`css/vz2.css:845–847`). `vz2-timestamps.js:258–266` nyní nabízí poznámku přímo. Starý scénář předpokládá samostatný jednoduchý a pokročilý formulář `.vz2-timestamp-editor` včetně polí body a time. Současný editor `vz2-timestamp-editor.js:11–14,35` používá `.vz2-interval-editor.annotation-inline` a label. Kontroly starého chování ponechány aktivní. Nejde jen o přejmenování selektoru. Nepovažovat navazující neprovedené kroky za úspěšné. Před nahrazením zmapovat jednotlivě ovládání klávesnicí, dostupnost uložení, přesný čas, návrat fokusu, práci s konceptem a dosud živé cesty starého editoru. Doložit ekvivalentní pokrytí v annotation_editor a playback_variant nebo doplnit chybějící scénáře.

### Co výchozí zelené testy nezaručují

Historické výchozí chování z etapy 2 nahrazují A40 a nová A42 z etapy 10B. Dosud potvrzené vady aplikace a rizika jsou v [závěrečné zprávě](vz2.7-etapa-2-zprava.md). Zelená kontrola geometrie nepotvrzuje použitelnost skutečné mobilní klávesnice.

## Budoucí scénáře a důkaz přijetí

**N, dosud neprovedeno jako VZ2.7.** P0 = souběh, bezpečnost a ztráta práce. P1 = funkční parita, přístupnost a výkon. Pro každou etapu spustit dotčené původní sady, scénáře z [plánu](vz2.7-plan.md) a negativní varianty. Zaznamenat commit, zařízení, prohlížeč, stav sítě, kroky, očekávání a výsledek. Každé selhání zařadit jako test, produkt nebo dosud neurčené.

### Data a měření

Použít izolovaný dataset, účty host, čtenář a oprávněný editor podle rolí projektu, oddělené prostředí a druhé přihlášení. Připravit single 180 s, rozsah 120–155 s, otevřený od 120 s, klip s jinou délkou, přesně doložený syntetický střih, záměrně neznámou vazbu, dvě verze stejného file.id, nedostupný soubor, sadu nestejných stop a playlist se dvěma výskyty téhož zahrání. Připravit i prázdnou složku a nahrávku bez audia. Pro konflikty řízeně zadržet Promise a uvolnit v obráceném pořadí. Vést záznam pořadí ticketů, play/pause, start/stop uzlů a seeků, požadavků, odběrů, vytvořených a uvolněných URL. Kontrolovat průběh i mezistavy, nejen finální paused.

| ID | Kroky a očekávání |
|---|---|
| T0 P0 · A38–40,48 | Opakovat pro všechny adaptéry. Před načtením a během něj střídat online/offline, neúplný Blob, vyčerpanou kvótu, chybějící IDB, 401/403/404/503, změnu hashe, účtu a odhlášení. Po zamítnutí odpojit síť. Nesmí hrát zakázaná verze ani z otevřeného bufferu, inventář nepředá data cizímu účtu. Kontrolovat barvy i přístupné názvy, dvě nezávislé URL a zánik jedné bez poškození druhé. |
| T3 P0 · A01–06,13–15,35,43 | Pro každou dvojici prostorů Play A → B → pauza B. Zadržet postupně resolver, IDB, loadedmetadata, play(), resume(), next a výměnu zdroje. Přidat okamžité Play/Pause Mixéru, dvojklik, zánik a novou registraci stejného id. Po uvolnění žádný starý start, nejvýše jeden slyšitelný prostor i při chybě, stopy mixu spolu. Zkusit systémové povely a dvě karty bez vzájemného řízení zvuku. |
| T4a P0 · A07–12 | V L označit interval, aktivovat smyčku, změnit zoom, kurzor, hlasitost a začít psát. V M nastavit solo/mute, master a pozici. Opakovaně přepínat, sbalit, měnit skladbu, playlist a zkoušku, obnovit katalog, odebrat nesouvisející přílohu. Porovnat snímky obou stavů. Pouhé otevření L během hry M nezpůsobí pauzu M. Explicitní přepnutí ji způsobí. |
| T4d P0 · A07–07b | Vstup z menu bez audia a ze sady, návrat z Matice i výběru. Změnit dvě sady a znovu načíst stránku, jiný účet, verzi stopy, odstraněnou sadu, chybná data a zakázaný zápis. Ověřit předvýběr bez načtení, pauzu, samostatné nastavení a uvolnění starého grafu. Desktop i mobil bez fullscreen, záhlaví a menu dostupné. V looper_drawer nahradit historický formulář kontrolami živého editoru včetně času, fokusu, ukládání a konceptu. |
| T4b P0 · A16–17,46 | Zkusit clean, uložený otevřený interval, neplatný konec, neodsouhlasený text, palec během POST, pomalý zápis, konflikt, ztracenou odpověď, chybu nového média. Prověřit všechny tři volby včetně Escape, předčasné zahození a beforeunload. Žádná ztráta ani dvojí zápis, žádný dialog při bezpečném skrytí. |
| T4c P0 · A09–11,39 | Tentýž soubor bez času, pak čas 0, změna na lokální, jiná verze pod stejným id, změna jedné stopy mixu. Bez resetu při shodě, náhrada jen při ověřené verzi a po ochraně. |
| T5a P1 · A18–25 | Dva seznamy a detail. Ověřit název, klávesnici, volnou plochu, jednu sadu ovladačů, filtr skryje hráče a záhlaví jej pozastaví. Opakovat render, změnit popis a pracovat v Mapě. Jiný výběr resetuje pouze vlastní čas, skutečné zavření odstraní transport i čekání. |
| T5b P0 · A20–22,26–28 | Relativních 7250 ms na originálu znamená 127250 ms. Testovat seek pod A i za B, přirozený konec, otevřený úsek až EOF, klip až vlastní EOF, nulovou a chybnou délku. Ověřit celočíselnou matematiku přesně, u reálných médií měřit odchylku i přesah B při zatížení a v pozadí. |
| T5c P0 | Přenést běžící i stojící zdroj, poté klip na originál s mapou i bez mapy. Během načítání změnit položku, stisknout jiný Play, vyvolat chybu seeku. Pouze úspěch pozastaví shodného odesílatele. Zachovat frontu a hranice, žádná aktivace nové smyčky. |
| T6 P1 · A23–25 | Porovnat index před a po podle katalogu v oddílu 7 specifikace pro každou roli. Projít prázdné složky, vazby, přesuny, řazení, nahrávání, náhrady, přílohy, vícestopy, texty, Mapu, diskuse a správu bez audia. Ověřit zamítnuté zápisy i přes API. |
| T7 P1 · A29–31 | Stejná buňka na obou stránkách, otočit osy, filtrovat, zkontrolovat počty a práva, přehrát klip i originál, smíšený mix, přenos do L a zavření během IDB. Žádné osiřelé audio, správný fokus. |
| T8a P1 · A32–37,47 | Host a editor v obou hostitelích. CRUD, pořadí, duplikáty, 409, náhledy, přidání z obou režimů bez přerušení. Skrýt text a Mapu bez ztráty stavu. Způsobilost shodná s VZ2.6. |
| T8b P0 | Dvojí signál B a ended, smazaná položka, všechny nedostupné, zamítnutí během přechodu, odchod během next, návrat a ruční Play. Jediný přechod, konečný počet pokusů, obnovení přesného výskytu a času bez startu. |
| T8c P0 · A37–37b | Během poslechu i pauzy přesunout výskyt mezi duplicitami, přidat a odebrat položku, ověřit identitu elementu a pozici. Odebíraná dohraje mimo seznam, následuje nové pořadí. Ověřit poslední i jedinou položku, další úpravu, výpadek zdroje, chybu zápisu, staré odpovědi, změnu při čekání a ruční volbu během auto-next. |
| T9 P1 · A41 | Index i useky.php, srovnání řádků, seek a rozsah, editor, cache, přímý odkaz a konflikt s L. Bez přenosu výběru či smyčky mezi prostory. 9B dle revize 9A §6, U1–U7. Přidat prázdný vstup, 1/5/10 zkoušek bez klipů a duplicit, výměnu a obnovu stavu, obousměrné předání i odmítnutí, deset dlouhých os a opakování Wave. Skutečné obě stránky, 320, 390, 768, 820, 1050, 1199, 1200 a 1440 px. |
| T10 A · A42 | Při hře i pauze otevřít, otočit a zavřít. Stejný element, lístek, pozice a počet načtení. Smyčka vypnutá, hranice a editor zachované. |
| T10 B · A42b | Prázdný Looper, pět zkoušek a starší, více originálů, vyloučení klipů a mixů. Úspěch otevře v pauze, chyba, pozdní odpověď nebo Zůstat zachová původní stav. |
| T10 C · A42a | Bez kapitol, opakované pokusy ve více souborech, barvy a proporce, mezery, překryvy a otevřený konec. Po kliknutí, posunu i při hře souhlasí titulek, pásy a seznam. Kapitola zachová pauzu nebo hru i za B. Ruční rolování dočasně pozastaví sledování. |
| T10 D | 320 × 568, 390 × 844, 740 × 390, 844 × 390, tablet a desktop. Otočit při hře a načítání. Oba motivy, dlouhé názvy, fokus, samostatné rolování, bezpečné okraje a Pokračovat v Looperu. |
| T10 E | Zavřít a znovu spustit prohlížeč, ověřit obnovu v pauze, oddělení účtů a verzí, výslovný čas včetně nuly, sdílení, nedostupné úložiště. |
| T10 F · A42c | Media Session úplná, částečná i chybějící. Play/Pause a oba skoky, metadata, pozice, převzetí jiným vlastníkem, zánik zdroje a starý povel. Fyzicky zvlášť Android a iOS, zámek, pozadí, přerušení, sluchátka, Bluetooth a autorádio při stání. Zapsat zařízení, verze a skutečně dostupné povely. |
| T10 G | Regrese T0, T3–T9 podle dotčených cest včetně ochrany editoru, Mixéru, Playlistů, lokálních přehrávačů, Úseků, offline a historických odkazů. |
| T11a P1 · A44 | Ověřit historické query a podporované aliasy i všechny přípustné cíle a hostitele verze 1. Návrat po chybném hesle, ze dvou karet a v podadresáři, jednorázový návrat. Ověřit ticho, stejný hostitel, fokus a skrytý cíl bez změny filtru. Po přeřazení duplicit použít uložené ID položky. Historie a obnova dat bez opožděného skoku a startu. V Poslechu explicitní nula a nenulový čas proti uložené pozici. |
| T11b P0 · A45 | Ověřit pozastavený range a loop, časovou osu originálu, klipu a playlistu, neshodu verze a manifestu, ztracené zahrání, značku a výskyt. Přesná alternativa pouze s důkazem a oznámením, jinak ruční širší kontext. Odmítnout konfliktní klíče, neznámou verzi a neplatnou cestu. Prověřit práva, síť, odebrání přístupu i zneplatnění čekání. Dotčené koncepty a souběžné navigace testovat s pozdní odpovědí. Kopie, odmítnutí schránky a zrušení systémové nabídky bez nového Play. |
| T12a P1 | 100 cyklů otevření, přepnutí, skrytí a zavření, bfcache a opakovaný refresh, 2500+ položek, dlouhé audio a mix na mobilu s omezenou RAM. Měřit síť, heap i nativní paměť, čas odezvy a zdroje před a po úklidu. Bez násobení posluchačů, trvalého růstu živých relací, implicitních plných downloadů a ztráty konceptu. |
| T12b P1 | Chrome, Edge, Firefox, Safari na podporovaných desktopech, fyzický Android Chrome, iOS Safari a tablet. 320/390/767/960/1440 px, obě témata, dotyk, klávesnice, čtečka, otočení, krátké okno. Porovnat snímky s výchozím indexem, ověřit nápovědu, manifest, návratovou verzi a po schválení nasazení základní čtení a přehrání. |

## Trvalé přihlášení před 12E

Automatizované scénáře a postup jsou ve [zprávě](vz2.7-prihlaseni.md). Praktické kontroly zůstávají otevřené.

- [ ] Na skutečné Betě přes HTTPS ověřit oddělené přihlášení a odhlášení vedle stávající Alfy, včetně společné domény a odkazů do obou instalací.
- [ ] Telefon a tablet včetně spuštění z domovské obrazovky, ukončení prohlížeče, restartu zařízení, více záložek, opětovného otevření sdíleného odkazu a ručního odhlášení.
- [ ] Na testovacím účtu ověřit volbu krátké relace, informace o cookies, zamítnutí zápisu na Betě a přístup podle rolí. Změny účtů a testy expirace provádět izolovaně.
- [ ] V 12E zopakovat dotčené regrese, skutečné zápisové testy jen ve schváleném prostředí. Předchozí neprovedené kontroly zůstávají v platnosti.
