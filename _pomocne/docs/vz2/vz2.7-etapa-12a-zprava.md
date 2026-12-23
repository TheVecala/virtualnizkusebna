# VZ2.7 · Etapa 12A · Závěrečný technický audit

Doporučuji po schválení 12A přejít k řízené praktické přejímce 12B. VZ2.7 zatím nemá úplnou přejímku. Zbývá vysvětlit pauzu druhého přehrávače při automatickém přechodu a rozhodnout o rozdílech v ochraně rozpracovaných formulářů. Podklady pro 12B jsou na konci zprávy. Praktické testy nezačaly.

## Rozsah a identifikace

- TheVecala/virtualnizkusebna, větev `beta`. První kontrola našla čistou lokální `work` na `7fb717c80b4ef9acca2cc8bd303c5d367f43267d` bez upstreamu. Zůstala zachována. Po ověření vzdálené větve a `git fetch origin beta` vznikla lokální `beta` se sledováním `origin/beta`. Před úpravami čistá, rozdíl +0/−0.
- Výchozí commit `1af739f15edd6bc5d27f3e24e4a4a4232c9c3c3f` se při opakovaném načtení před commitem nezměnil. Proti implementaci 11B v `a612b88` přibyla její zpráva.
- Výsledný commit plánu, oprav, kartičky a testů je `f8f1f8ebd01b1f20d36423388a889848a7e0fec7`. Následující commit přidává pouze tuto zprávu. Jeho neměnný identifikátor vrátí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-12a-zprava.md`.
- Podklady tvoří [specifikace](vz2.7-specifikace.md), [akce A01–A48 včetně doplňků](vz2.7-akce-prehravacu.md), [testovací plán](vz2.7-testovaci-plan.md), revize 1, 9A, 10A, 11A a zprávy 2–11B odkazované v [plánu](vz2.7-plan.md). Přednost mají schválené požadavky a pozdější rozhodnutí. T1 a T2 nemají samostatné spustitelné scénáře. Jde o výchozí revizi a specifikaci. Číslované scénáře začínají T0 a pokračují T3.
- Plán i testovací plán nyní rozlišují samostatně schvalované části 12A až 12F. Bez změny vzhledu, oprávnění na serveru, protokolu, schématu či konfigurace. Bez přístupu k provozním datům, nasazení nebo distribuce.

## Potvrzené nálezy

| Závažnost a stav | Důkaz, dopad a opatření |
|---|---|
| Vysoká · opraveno · T0, A39–40 a A48 | Inventář dovolil nabídnout i kopie mimo aktuální katalog. Prefix prostředí a datasetu nerozlišuje uživatele. V izolovaném panelu před opravou 4 řádky místo 1. `vz2-downloads.js` a `vz2-downloads-panel.js` omezují inventář a plán na odpovídající klíče, kontrolují velikost, aktivní položku a URL. Panel ověřuje verzi před čtením pro export i po jeho dokončení, těsně před vytvořením URL. Při ztrátě přístupu během čtení nevznikla žádná URL. Fronta ukazuje a opakuje jen dostupné soubory z katalogu. `vz2.js` při změně zdrojů obnoví panel. Staré kopie se samy nemažou. Tomu odpovídá aktualizovaná kartička `offline_storage`. Nález dokládá chování na umělých datech, únik skutečných dat se nezjišťoval. |
| Vysoká · opraveno · T0, T9 | Samostatné Úseky při návratu ze zachované stránky neověřily načtené médium až do další akce. Před opravou po 36 kontrolách nepřišla očekávaná odpověď katalogu. `vz2-segments.js` na `pageshow.persisted` používá stávající kontrolu fyzického zdroje, ruší starou kontrolu při odchodu, uvolnění i novém pokusu. Index již ověřuje katalog sám. Test vyvolal události na skutečné lokální stránce, shoda zachovala src, 403 vedlo k pauze a odpojení. Skutečné uložení stránky prohlížečem do bfcache vyžaduje zvláštní zkoušku. |
| Střední · opraveno · T12a | Fronta přeskočila zrušenou čekající úlohu a mapa úloh držela dodaný Blob i Promise. Fronta po zrušení uvolní stejné reference jako po dokončení. Test ověřuje AbortError, žádný přenos a zánik slabé reference po vynuceném GC v Chromiu. Při změně výběru v panelu se také hned odpojí staré odběry `markLocal`, bez čekání na další událost. Po filtrování zůstává jeden odběr pro jeden řádek. |
| Střední · otevřená odchylka · §6, A16–17, A46 | Ochrana není jednotná. `Vz2TimestampEditor.permit` a editor intervalů mají ochranu proti opožděnému přepisu, porovnání a převzetí revize. `vz2-playlist-workspace.js` při zavírání změněného konceptu nabízí potvrzení zahození, při zápisu zavření blokuje a při 409 uchová text s výzvou k novému výběru. Chybí společná trojice Uložit / Zahodit / Zůstat a přímé porovnání s převzetím revize v playlistu. Také některé cesty v `vz2-note-editor.js` používají dvouvolbové potvrzení. Ztrátu konceptu se v provedených scénářích nepodařilo prokázat. Rozsah sjednocení, řešení neznámého výsledku zápisu a případný společný registr předložit ke schválení před změnou. |
| Nižší · otevřená odchylka · §6 a T12a | Posluchače `beforeunload` u editorů, Mapy a fronty převážně zůstávají připojené po dobu stránky. Upozorňují podmíněně. Požadavek na fyzické odpojení po vyřešení rizika není plošně splněn. Dopad na bfcache, zvláště ve Firefoxu, se neměřil. |

## Kontrola požadavků podle oblastí

| Oblast | Zjištění a rozsah důkazu |
|---|---|
| Architektura a duplicity · §1, §7 | Index i samostatné stránky využívají společné šablony a řadiče. `Vz2PlaysList`, `Vz2LocalPlayer` a `Vz2PlaySource` obsluhují seznamy. `Vz2MatrixCell`, `Vz2PlaylistWorkspace` a moduly Úseků mají vždy jedno místo pro příslušnou logiku. Správa fyzického souboru zůstává oddělená od projekce zahrání. Poslech sdílí transport Looperu. Starší dialogy kopírování času a odkazu mají ještě podmíněné volající při nedostupnosti sdílení. Před odstraněním ověřit poslední použití. Samostatné stránky, Live a Srovnávač mají nadále vlastní životní cyklus. |
| Přehrávání a souběh · A01–15, A35, A43 | `Vz2Playback` přiděluje vlastnictví v dokumentu, přeruší předchozí požadavek a hlídá identitu instance. Ověřeny opožděné Play, zrušení načítání, smyčka u konce, předání, odpojení a oddělení karet. Mixér používá společný čas stop a drží vlastní sadu. Pouhá příprava a výslovná změna režimu mají různé účinky. Nepravidelná pauza je rozebrána níže. |
| Práce, data a navigace · A16–17, A23–25, A46 | Ověřeno skrytí bez zániku, čekající změny, starý GET po POST, konflikt, ruční převzetí revize intervalu, zachování textu po chybě a potvrzení mazání. Smlouva ochrany je částečná podle nálezů výše. Společný registr je návrh N. |
| Lokální přehrávač a Matice · A18–31 | Ověřen samostatný transport seznamu, hranice, otevřený konec, vlastní čas klipu, relativní čas 7 250 → 127 250 ms, oba zdroje buňky, mix, přenos do Looperu a zavření detailu. Filtr nemění identitu položky. Správa, přílohy a pořadí vycházejí z fyzické kolekce. Přesná změna osy mezi různými soubory vyžaduje doklad střihu. |
| Playlisty · A32–37b, A47 | Společný editor, přidání, náhled, duplicity dle ID výskytu, živé přesuny, dohrání odebrané položky, změna během přechodu a neúspěšný zápis mají samostatné regrese. Zánik přístupu má přednost. Uživatel při návratu spouští přehrávání sám. |
| Offline, paměť a autorizace · A38–40, A48 | Identita zdroje zahrnuje relaci, prostředí, vlastníka, ID, hash a velikost. Čtení lze sdílet, objektové URL mají samostatné uvolnění. Testy rozlišují načtenou relaci při výpadku, chybu serveru, zamítnutí, kvótu, starou verzi a částečný mix. Nedošlo k přidání offline startu aplikace. Ochrana inventáře používá poslední známý ověřený katalog. Nemůže zjistit změnu na odpojeném serveru ani zajistit soukromí mezi lidmi se stejným profilem prohlížeče mimo aplikaci. |
| Úseky a Poslech · A41–42c | Zachovány oddělené řádky a hranice Úseků, předvolby, obousměrné předání a odmítnutí výměny. Poslech sdílí element i čas Looperu, filtruje originály, přepíná kapitoly bez automatického zastavení na B a podporuje dostupnou část Media Session. Praktická přejímka 9B a 10B je odložena do 12B. |
| Sdílení a historie · A44–45 | `Vz2Share` používá povolené kombinace cílů verze 1, ověření datasetu, zdroje a času. Kodeky PHP a JS, jednorázový návrat po přihlášení i v podadresáři, dvě karty, aliasy, neplatná kombinace, čas nula, verze a návrat bez Play prošly reprezentativními testy. Přesná alternativa má důkaz jen na umělé mapě. Přesměrování na jinou instalaci je v konfiguraci vypnuté. |
| Oprávnění, ochrana dat a hosting | Izolované HTTP kontroly pokryly role hosta, editora a správce, odmítnuté zápisy, CSRF, revize, read-only, přístup k médiím, strict SQL, údržbu a modelový návrat verze. Od základu `d5b79dce` žádná změna souborů SQL, v `config.vz2.php` jen komentovaný příklad pro sdílení. [Doklad Blueboardu](hosting-verification.md) uvádí PHP 8.1.32, výhradní kopírování a flock bez závislosti na link(). Lokální PHP 8.4 není důkaz shody běhové verze, limitů, serverových hlaviček ani skutečného manifestu. |

## Šest problémů ze zprávy 11B

| Problém | Klasifikace a ověření |
|---|---|
| 1 · `vz2_boot.browser.test.js` | Zastaralá příprava indexu. Sdílený přípravek skládá vložené PHP šablony a načítá i kompatibilitu. Prošlo všech 9 skupin včetně odložených zdrojů, starších API, opakování, přímého vstupu a vypnutého JS. |
| 2 · `vz2_workspaces.browser.test.js` | Zastaralá příprava služeb, projekce, navigace a očekávání samostatného Poslechu. Výchozí běh nyní používá skutečné šablony a služby nad izolovanými odpověďmi. Kontroly pokrývají šest voleb, buňku, čas a rozsah, správu, koncepty, oddělený Mixér, kapitoly i původní audio při přepnutí Poslechu. Po testu popisku je druhý originál vrácen do sady pro výběr. Před měřením monotónního času se výslovně ruší sekundová smyčka, která by při pomalejším přepnutí dovolovala návrat na začátek. Po úpravách prošel celý výchozí běh včetně obou historických aliasů Poslechu. |
| 3 · `vz2_recordings.browser.js` | Test hledal přehrávač i titul ve staré kartě. Nová izolovaná volba `index-recordings` ověřuje správu bez druhého audia, poslech a stav po sbalení, přenos, přejmenování, odkaz a hosta. Po přesunu test sleduje historický odkaz s ID nahrávky. Odkaz s explicitní kolekcí má jinou sémantiku. 23/23, samostatné Nahrávky 30/30. |
| 4 · `interrupted auto-next` | **Střední riziko, původ pauzy otevřený.** V 22 diagnostických bězích zachycen jeden případ. Vlastníkem byla fronta č. 12, poté druhý přehrávač č. 13. Po `playing` nastala přibližně za 128 ms nativní pauza při `ended=false`. Při vstupu do obsluhy už bylo `paused=true`. Fronta zůstala v pauze a nepřevzala vlastnictví zpět. Záznam nevysvětluje, proč médium zastavilo. Výsledný test používá postupně původní přehrávač i nový element. Kontroluje synchronní abort, vlastníka, běžící médium, počet startů a stav fronty před i po uvolnění resolveru. Bez automatického restartu v aplikaci. |
| 5 · `IDB read cannot steal playback` | Prokázaná kolize přípravků. Z 20 původních běhů po třech současně prošlo 16, čtyři skončily zde. Po testu smyčky byl kurzor okolo 9,8 s z 10 s. Při řízeném zdržení kontroly o 450 ms ve 3/3 případech nastalo `ended` na 10 s a druhé médium zůstalo v pauze. Nově se čeká na seek na nulu a zadrží se skutečný výsledek čtení IndexedDB. Až po převzetí jiným přehrávačem se výsledek uvolní. Musí zůstat stejný vlastník, žádný nový start a další přehrání pouze na výslovný pokyn. |
| 6 · `vz2_history_contract.test.js` | Statický test četl jen fyzický soubor `index.php`. Nyní kontroluje složený výstup společného přípravku včetně Matice. Původní kontroly schématu, práv i UI zachovány. Prošel společně s oběma hostiteli Matice a 33/33 kontrolami stránky. |

Diagnostika před úpravou sledovala volání play/pause, mediální události, čas, stav a čísla požadavků v dočasné kopii testu. Při prvním oddělení druhého přehrávače od předchozích scénářů prošlo 3/3 samostatných a 24/24 souběžných běhů, po zpřesnění čekání dalších 3/3 a 12/12. Aby oddělení přípravků nezakrylo původní problém, ve výsledném testu jsou obě varianty.

**Výsledný test T3** prošel ve 3/3 samostatných a **23/24 souběžných** bězích (tři procesy). V běhu 21 se znovu projevil bod 4 u již použitého elementu, po `play` a `playing` s vlastníkem č. 13 následovala pauza v čase 0,096 s, bez EOF. Fronta zůstala v `ready`, `wantsPlay=false`, obě média stála. Tento běh nedošel k IDB. Zbývajících 26 dokončilo i kontrolu 100 opětovných připojení, IDB a dvou karet. Kontrolní pokus mimo aplikaci se dvěma nativními audio elementy, stejným desetisekundovým WAV, střídáním pauzy, seeku, přehrání a změny zdroje ve třech procesech po 60 cyklech pauzu nereprodukoval. Jiná posloupnost událostí nemůže vyloučit vliv prostředí. **Bod 4 zůstává reprodukovatelným selháním testu s neurčenou příčinou.** Pro zopakování z kořene s nastavenou cestou k Chromiu použít samostatně tři běhy a poté například

~~~bash
seq 1 24 | xargs -P 3 -n 1 bash -c 'timeout 90 node _pomocne/tests/vz2_playback.browser.test.js >"/tmp/vz27-12a-$0.log" 2>&1; echo "$0 $?"'
~~~


**Další odchylky testů.** Sada Matice jednou čekala marně 7,5 s na druhou projekci při simulované latenci 180 ms. Dokončenou projekci komponenta oprávněně uchovává. Test tedy nově zadržuje požadavek na projekci i detail až do zavření buňky a navíc kontroluje skutečné zrušení každého z nich. Prošlo 33/33. Test motivů ověřuje skutečné rozdílné barvy názvu zkoušky na mobilu a desktopu. `wave-boundaries` otevírá správu, vlnu a skutečný seznam značek. `audit-workflow` spouští Play klávesnicí přes ovládání lokálního přehrávače, detail řádku otevře pouze informace. Jeden raný běh `vz2_annotation_editor.browser` skončil hlášením Playwrightu „Resulting promise was garbage collected“. Následovaly úspěšné opakované běhy včetně tří za sebou. Nepotvrzené riziko prostředí, příčina nedoložena. Počáteční chyby dostupnosti PHP, lokální služby a spuštění prohlížeče v sandboxu byly odděleny od výsledků aplikace.

## Automatizované kontroly a opakovatelnost

Izolovaný Linux, Node 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173 headless, PHP 8.4.27 a MariaDB 11.8.9. Prohlížeče používaly dočasné profily a syntetická data. Část testů simuluje síť, čas, zařízení, Media Session či zvukový kontext a povoluje autoplay. HTTP sady používaly dočasný lokální web a vyhrazený server na 127.0.0.1. Testovací nástroj vytvořil prázdná schémata ze stávajících SQL podkladů a po bězích je odstranil. Po dokončení zůstala jen čtyři systémová schémata a lokální instance byla ukončena. Žádné migrační scénáře nad existující databází ani změna cílových databází. Testovací instalace, měření a logy jsou mimo repozitář.

### Výchozí sady Node

Všech 42 výchozích sad po úpravách prošlo alespoň jednou. Výsledek je souhrnem běhů včetně opakování dotčených sad po opravách. Zvlášť výše je uvedeno selhání T3 pod zátěží. Z kořene projektu `node _pomocne/tests/<název>.test.js`. V tabulce je u jmen bez explicitního prefixu vynecháno `vz2_`. Každý soubor je uveden jednou podle hlavního účelu. `vz2_integration.test.js` je samostatný spouštěč v další tabulce.

| Skupina | Úspěšné sady |
|---|---|
| T0, T12 · cache a offline | `audio_sources.browser`, `downloads_panel.browser`, `shared_services.browser`, `offline.browser`, `waveform_cache.browser`, `storage` |
| T3, T4a–d · koordinace a Mixér | `playback.browser`, `playback_variant.browser`, `multitrack_browser_smoke`, `multitrack_contract`, `multitrack_sample_rate` |
| T4b, T9 · editory a ovládání | `annotation_editor.browser`, `note_editor.browser`, `looper_drawer.browser`, `timeline_gestures.browser`, `timestamps`, `timestamp_model`, `timestamp_replacement_playback` |
| T5a–c, T6, T12a | `local_player.browser`, `index_recordings.browser`, `index_readonly`, `plays_list.browser`, `workspaces.browser`, `song_map`, `bar_detail` |
| T7, T8a–c | `matrix_cell.browser`, `history_contract`, `overview_filter`, `index_playlists.browser`, `playlist_live`, `playlist_workspace` |
| T9, T10 A–G, T11a–b | `segments`, `segments.browser`, `listening.browser`, `share` |
| T0, T12b · prostředí a start | `browser_compat.browser`, `legacy_retirement`, `session_cookie`, `legacy_probe`, `boot.browser`, `themes.browser`, `select.browser` |

### Izolované integrace

Prošlo 21/21 konfigurací s celkem 869 kontrolami. Čísla uvádějí počet prošlých kontrol dle výpisu sad. Společný úvod se započítává v každém běhu, počty proto nevyjadřují unikátní požadavky. Spuštění používá `VZ2_TEST_SUITE=<sada> VZ2_TEST_BROWSER=<varianta> node _pomocne/tests/vz2_integration.test.js` s `PHP_BIN`, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` a vyhrazeným `VZ2_TEST_DB_PORT`. Za lomítkem je odlišná varianta, jinak stejný název jako sada. Ověření přihlášení běží přes `php _pomocne/tests/auth_integration.php` s `AUTH_TEST_DB_PORT` stejné izolované instance.

| Oblast | Sada a počet |
|---|---|
| T0, T6, T11 | `core/none` 204, `auth` 167, `file-browser` 21, `audio-replacement/none` 22, `play-identity` 24 |
| T3–T7 a T12a | `index-recordings` 23, `recordings-page` 30, `matrix-page` 33, `plays-browser` 38, `history/none` 22, `overview/none` 25 |
| T3, T8 | `playlists` 35, `playlist-plays/playlists` 23, `playlist-picker` 29 |
| T4, T9 | `segments-picker` 39, `wave-boundaries` 17, `timestamp-intervals` 22 |
| T9–T11, A43 | `share/playlists` 32, `best-takes` 23, `hrani` 18, `audit-workflow` 22 |

**Dřívější opravy.** Znovu prošlo čekání na konkrétní zkoušku při shodě počtu Úseků, předpřipravené médium v Nahrávkách v pauze na 1 s bez Play a start až na povel. Regrese zahrnují též obnovu smyčky při přijetí značek, přímý vstup do Poslechu, obnovu správného výskytu playlistu bez druhého skoku, odmítnutí přístupu následované výpadkem, pozdní odpovědi a opakovaný přechod fronty. Napříč čtyřmi stránkami byl ověřen životní cyklus stejného zahrání od začátku přes přiřazení a klip až po odstranění audia a oddělené smazání záznamu.

**Technické kontroly.** `php -l` nad 98 PHP soubory, `node --check` nad 161 JS soubory a `git diff --check` prošly. V `_pomocne/tests` prošly `admin_storage_test.php` (6), `vz2_audio_formats.php` (22), `vz2_mp3_duration.php` a `vz2_song_map.php` (41). `php _pomocne/tools/check_help.php` ověřil 91 kartiček ve 20 JSON souborech, 0 chyb a 0 upozornění.

**T12a.** V opakované regresi indexu 100 cyklů za 17 781 ms při souběhu s dalšími testy. Žádné další požadavky na projekci či audio, DOM 2 687 → 2 685 uzlů, posluchače 427 → 427, použitá halda JS 2 764 736 → 2 954 088 B. Menší nárůst v jednom vzorku neprokazuje trvalý únik ani jeho absenci. Seznam 2 508 položek a HTTP projekce 2 658 položek prošly. Projekce měla 5 SQL dotazů i při malé sadě a velká odpověď měla 3 652 560 B před kompresí. Nativní paměť a PCM dlouhých stop na telefonu nezměřeny.

**T12b a meze pokrytí.** Chromium, oba motivy, klávesnice, simulovaný dotyk, mobilní i desktopové šířky. `audit-workflow` ověřil čtyři stránky v sedmi šířkách 300–1440 px. Izolované kontroly balíčku, ochrany konfigurace a návratu nepředstavují vytvoření distribuční verze. Výsledky platí pro uvedené výchozí vstupy. Volitelné historické přepínače `workspaces` a všechny starší varianty integrovaného prohlížečového běhu nejsou pokryty. Žádná úplná kombinatorická zkouška všech dvojic adaptérů, rolí, sítí a zařízení.

## Zbývající rizika a podklady pro 12B

Následující scénáře připravují ruční seznam. Nejde o výsledky z Bety. Vysoká priorita znamená možnou ztrátu práce nebo neoprávněné přehrání, nikoli potvrzenou škodu. Pro každý případ zaznamenat manifest a prostředí, účet a roli, zařízení, OS, prohlížeč, síť, vstupní data, akci, skutečný výsledek, čas a opakovatelnost. Pro odchylku přiložit záznam bez přihlašovacích údajů. Použít označená testovací data. Před zápisy ověřit oddělení od produkce. Samotný název Beta oddělená data nezaručuje.

| Priorita | Příprava a akce | Co zaznamenat |
|---|---|---|
| Vysoká · hosting | Ověřit manifest, PHP a SQL režim, konfiguraci prostředí, úložiště, HTTPS, cookies, podadresář a přenos delšího testovacího audia. Seek vpřed i zpět, velký upload, výpočet křivky a opětovné načtení. | Správná verze, zachování relace, rozsahy HTTP a délka média, časové a paměťové limity, žádné záměny instalací. |
| Vysoká · T0 | Oprávněný uživatel uloží single a část mixu. Druhá karta změní účet nebo přístup. Před a během načtení i exportu vyzkoušet návrat z historie, síťový výpadek, 401/403/404, změnu hashe, 503 a novou autorizaci. | Povolená kopie při výpadku, odmítnutá verze po zjištění změny ihned bez zvuku i po dalším odpojení. Ověřit inventář, export, chybějící úložiště, kvótu, staré verze, částečný mix a obě barvy včetně přístupného popisu. |
| Vysoká · T3, T8 | Playlist se dvěma výskyty téhož zahrání. Při načítání další položky střídavě Play v již použitém a novém lokálním přehrávači, Looperu, Mixéru a Úsecích. Zkusit přechod při B i EOF, rychlé Play/Pause, odebrání aktuální položky a přeuspořádání. | Pořadí událostí a vlastníků, žádný druhý start, pauza vítěze pouze z doložené příčiny, jeden přechod a správné ID výskytu. Porovnat přední kartu, pozadí a dvě nezávislé karty. |
| Vysoká · T4 | Rozepsat text, hranice, rodiče pasáže, Mapu i playlist. Během POST přepnout režim, nahradit zdroj, zrušit navigaci, vyvolat konflikt ve druhé relaci a simulovat ztracenou odpověď. | Koncept a původní přehrávač přežijí neúspěch, žádný duplicitní zápis, dostupné volby při opuštění, stav po 409, Escape a návratu. Zaznamenat zvlášť potvrzené rozdíly §6. |
| Vysoká · odložená 9B | Oba hostitelé Úseků, prázdný vstup a 1/5/10 zkoušek, deset delších os, přesný začátek i otevřený konec. Opakovaně Wave, seek, změna měřítka a výměna souboru. Předat do Looperu a zpět i s blokací nové karty. | Správné zdroje, rozsahy, odmítnutí beze ztráty práce, nezávislé řádky, paměť, čas a pauza až po potvrzeném převzetí. Ověřit skutečné bfcache a změněný přístup. |
| Vysoká · odložená 11B | Každý typ cíle verze 1 i starší query otevřít přihlášený a odhlášený, po chybném hesle, ze dvou karet, se skrytým cílem, neplatným odkazem a jinou verzí. Čas 0, A–B, aktivní smyčka, klip bez mapy, přesunutá duplicita. | Jednorázový návrat ke správnému cíli v pauze, bez úniku metadat. Přesný posun pouze s doloženou mapou. Prověřit odmítnutí schránky, ruční kopii, systémové sdílení a jeho zrušení. |
| Střední · odložená 10B | Poslech z pauzy, hry, editoru a prázdného Looperu. Opakované kapitoly, mezera, překryv, otevřený konec, obnova času, restart prohlížeče, otočení a výběr jiného originálu. Android Chrome, iOS Safari a tablet, zámek, pozadí, přerušení hovorem, sluchátka, Bluetooth a autorádio při stání. | Stejný element a čas, vypnuté opakování při zachování hranic, žádný pozdní povel starému zdroji. Zapsat podporované akce Media Session, skoky, metadata a použitelnost bez systémového API. |
| Střední · T5–T7, T12 | Index i samostatné stránky, host a editor, fyzická správa a přehrávání téhož intervalu, přenos při chybě, klip i originál v otočené Matici, Srovnávač a Live. Dlouhé stopy, omezená RAM, opakované otevření a zavření. | Čas a přesah konce na pozadí, RAM včetně dekódovaného audia, síť, návrat fokusu a relace. Chrome, Edge, Firefox, Safari, dotyk, čtečka, klávesnice, krátká okna, šířky 320/390/767/768/820/960/1050/1199/1200/1440 px a oba motivy. Vzhled pouze evidovat pro 12D. |

## Doporučení

1. Schválit rozsah a výsledky 12A samostatně. Po schválení připravit z tabulky kroky 12B s konkrétními daty, rolemi a důkazy. Žádné automatické nasazení.
2. V 12B dát přednost oprávněním, zachování konceptu, přerušení fronty a odloženým přejímkám. Ověření nových technických oprav na hostingu vztáhnout ke skutečně doložené verzi.
3. Pro 12C rozhodnout o sjednocení ochrany formulářů a životním cyklu `beforeunload`. Případnou koncepční změnu schválit před implementací. Rozvržení a ergonomie patří do 12D, finální regrese a distribuce do 12E, nasazení na Alfu do 12F. Každý krok vyžaduje samostatný souhlas.
