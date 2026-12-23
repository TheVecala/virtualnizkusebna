# VZ2.7 · Etapa 1 — Technická revize přehrávačů a hlavního indexu

**Podklad k rozhodnutí, 13. 12. 2026.** Rozsah končí analýzou. Návrhy směrování a etap čekají na schválení. Změna rychlosti je samostatná studie.

[Inventář](#2-inventář-a-současné-datové-toky-k) · [Looper](#3-looper-podrobně) · [Malý přehrávač](#4-malý-přehrávač-a-fronty-k) · [Mixér](#5-mixér-k) · [Vazby](#6-vazby-a-konflikty-k-t-a-odvozená-rizika-o) · [Offline](#7-dostupnost-audia-verze-a-offline-režim) · [Integrace a čas](#8-integrace-seznamu-zahrání-a-přenos-času) · [Akce](#9-směrování-akcí-k--n-není-schváleno) · [Architektura](#10-cílová-architektura-a-životní-cyklus-n) · [Rychlost](#11-změna-rychlosti--pouze-studie) · [Rizika a testy](#12-nálezy-důkazy-a-testovací-plán) · [Rozhodnutí a etapy](#13-rozhodnutí-a-pořadí-dalších-etap)

## 1. Výsledek a auditovaná verze

**Nejdřív oddělit životnost přehrávačů od navigace.** Běžný přechod mezi kolekcemi už Looper většinou přežije. Otevření Mixéru nebo mobilního Poslechu jej ale může zrušit a cizí ovladač může vypnout jeho smyčku. Samotná výměna seznamu tyto vazby nevyřeší. Zachovat panely i navigaci. Uvnitř současného rámu udržovat samostatnou relaci Looperu a Mixéru, malý přehrávač umístit mimo překreslované řádky.

**Druhá priorita je bezpečný přenos.** Společný seznam umí rozlišit zahrání, původní záznam a výstřižek. Do fronty se dnes předává zúžený záznam. Pro návrat do Looperu potřebujeme uchovat také skutečně použitý zdroj, verzi a souřadnice. Bez doložené vazby času nelze zaručit přesný přechod mezi různými soubory.

| Kontrola před prací | Výsledek |
|---|---|
| Prostředí | Cloud, Linux x86_64, pracovní kopie `/workspace/virtualnizkusebna`, Node.js 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173 headless. PHP CLI nebylo dostupné. |
| Výchozí stav | `git status -sb --untracked-files=all` čistý, větev `work` bez upstreamu, HEAD `7fb717c80b4ef9acca2cc8bd303c5d367f43267d`. Lokální odkaz origin/beta byl `831f2eb`, referenční objekt zpočátku chyběl. |
| Ověření | Po `git fetch origin beta` je origin/beta přesně `d5b79dcec1ffa32ee7b296b27773aa7efb34135f`. `git rev-list --left-right --count HEAD...origin/beta` před posunem 0 / 167. Z původního HEAD k referenci 294 souborů, +31 648 / −2 620 řádků. Původní kopie mimo jiné postrádala samostatné Nahrávky, Playlisty, Matici a společný seznam. |
| Audit | Podle `_pomocne/AGENTS.md` proběhl přímý posun `git merge --ff-only origin/beta`. Větev zůstala `work`. HEAD i auditovaná reference jsou výše uvedený `d5b79dc`, rozdíl prázdný, strom před sepsáním čistý. Nasazení vychází z údaje zadavatele, hosting nebyl kontaktován. |

**Jak číst důkazy.** Popisy současného chování a sloupce „Dnes“ jsou **K** (ověřeno čtením kódu na tomto SHA). **T** označuje funkční zkoušku s izolovanými daty v §12, **O** odhad či odvozené riziko, **N** návrh, **?** neověřené chování nebo rozhodnutí. Bez označení T nejde o tvrzení o průběhu na produkci. Čísla za cestami jsou řádky. Ve zkrácených odkazech jsou soubory JS v `js/`, CSS v `css/`. **I** = `js/vz2.js`, **L** = `js/vz2-player.js`, **M** = `js/multitrack.js`, **Q** = `js/vz2-playlist-queue.js`, **D** = `js/vz2-downloads.js`, **A** = `js/vz2-audio.js`. Všechna tato označení platí jen v této zprávě.

## 2. Inventář a současné datové toky (K)

### 2.1 Závislosti

- **WaveSurfer.js se v provozním stromu nepoužívá.** `git grep -in wavesurfer d5b79dc` ukazuje jen dva historické dokumenty v `_pomocne/docs/vz2/` (dependencies-audit a legacy-retirement). Kontrola vstupních PHP, jejich polí skriptů, konstrukcí audio elementů, volání play, Web Audio a kreslení potvrzuje vlastní přehrávání, křivky, značky, gesta a smyčky. Žádný aktivní import ani zásuvný modul. Historickou úplnou shodu všech funkcí nelze odvodit z absence knihovny.
- Pro všechny řádky inventáře platí vlastní skripty VZ2.6 na auditovaném SHA, bez samostatných čísel vydání. Parametry `filemtime` a `hash_file` v HTML slouží obnově souborů. HTMLMediaElement, Canvas 2D, Web Audio, IndexedDB a události jsou API prohlížeče. `window.idbKeyval` je místní implementace (`vz2-cache.js:4–31`, DB v1). Index načítá Tabler Icons Webfont 3.19.0 pro ikony (`index.php:133`). Serverový getID3 1.9.27-202609221015 čte metadata (`php/inc/vz2_audio_metadata.php:15–20`, `php/vendor/getid3/getid3.php:390`). Žádná z těchto závislostí neřídí zvuk.
- Společný základ audia tvoří `vz2-cache.js`, D, `php/ajax/vz2_files.php`, `css/themes.css:301–335`. Index přidává `vz2.css`, `vz2-workspaces.css`, `multitrack.css`, `vz2-timestamp-editor.css`, `vz2-segments.css`, `vz2-car-mode.css` a doprovodné styly (`index.php:130–141,295–304`). Samostatné seznamy používají `vz2-plays-list.css`, `vz2-song-colors.js`, `vz2-plays-model.js`, `vz2-plays-list.js` a `php/ajax/vz2_plays.php`. Nahrávky, Playlisty a Matice přidávají Q a `vz2-play-preview.js`.

### 2.2 Přehled skutečně aktivních cest

| Vstup a soubory nad společným základem | Inicializace, médium, stav, řízení a konec |
|---|---|
| Index, `index.php:151–165,185–256,297–304`, I, `vz2-layout.js`, `php/ajax/vz2.php`, `php/inc/vz2_catalog.php:32–85` | `initialise → refresh → applyRoute` (I:191–303,1271). Katalog, výběr, adresa a panely. `Vz2App` předává příkazy. Jeden `#player-shell` mimo `#content`, režimy empty/looper/mixer. Žádné automatické přehrání po běžném startu. |
| Looper neboli Editor, L:153–268,547–580, `vz2-timeline.js`, `vz2-segments-panel.js`, moduly značek v §3 | `Vz2Player.openLooper` vytvoří skryté audio nebo převezme mobilní. Zdroj přes D, při chybějícím souboru může jít jen o značky. `getState/play/pause/seek/collapse/openTimestamps/closeLooper`, události `vz2:player-close`, `vz2:player-source`. Stav a likvidace v §3. |
| Vlastní nahrávky indexu I:386–461,488–605, propojené I:811–936, A:52–251 | Jedno HTML audio na dostupnou jednostopou kartu. `singlePlayer + mount` nebo `mountFile`. Pozice a nastavení v elementu. `prepare`, `play`, `vz2:source-change`, nativní události. Skrytí karty ji ponechá, `render` ukončí náhledy (I:937–975). |
| Mixér, `index.php:297`, I:140–147,219–267,462–487,1205–1217, M, `php/inc/vz2_catalog.php::vz2_mixer` | `MultitrackApp` používá Web Audio, jeden čas a sadu bufferů, metadata z `action=mixer`. Inicializace DOM, API, události a likvidace v §5. |
| Mobilní Režim poslechu, `index.php:287`, `vz2-car-mode.js:34–146,171–215,305–435`, I:1246–1269 | `Vz2CarMode.open/sync/openRecording/getState/close/openShare`, `listen=1`, do 767 px. Vlastní `#car-audio` pro první dostupný soubor, jinak delegace na Vz2Player. `single` drží id, soubor, sekundy, fázi, zdroj, obnovu. Metadata nastaví čas, chyba vyvolá jeden pokus o obnovu. `vz2:car-context`, změna šířky a historie řídí vstup/výstup. `releaseSingle` nebo předání elementu. |
| Nahrávky, `nahravky.php:29–55`, `vz2-recordings-page.js:21–44,89–124`, `vz2-recordings-page.css` | `create` seznamu, `onAction` vloží jedno zahrání do Q, `onChange` kreslí lištu, seek relativní. Přidání do playlistu jde přes `Vz2PlaylistStore`. Při pagehide pauza, mimo cache historie zánik seznamu i fronty. |
| Playlisty, `playlisty.php:26–31,49–73`, `vz2-playlists.js:11–65,117–175,238–276,302–353`, `vz2-playlists.css`, `vz2-playlist-store.js`, `php/ajax/vz2_playlists.php` | Dvě instance Q. Hlavní přehrává snímek uloženého pořadí, druhá náhled ve výběru zdrojů. `openPlaylist` připraví první položku bez startu. Náhled pozastaví hlavní, návrat přes `usePlaylistAudio` ruší náhled. pagehide a editor mají vlastní úklid. |
| Úseky, `index.php:245–248` i `useky.php:28–43`, `php/inc/vz2_segments_{controls,view}.php`, `vz2-segments.js`, `vz2-segments-{model,panel,source}.js`, `vz2-timeline.js`, CSS vz2, vz2-segments, vz2-timestamp-editor | Sdílený skript se dvěma vstupy. Jedno `#segments-audio`, výběr, otevřené řádky, mapa vln a adaptéry značek. V indexu vlastní výběr z katalogu, samostatně společný seznam a `Vz2SegmentsSource`. `vz2:segments-route`, `vz2:segments-open-looper`, `vz2:workspace-changed`. Odchod z panelu zastaví, pagehide mimo cache uvolní zdroj, panel a výběr (ř. 116–131,318–367,412–450,616–694). |
| Matice v indexu, `index.php:177,243,281,299`, `php/inc/vz2_history_{icons,view,dialogs}.php`, `php/ajax/vz2_history.php`, `vz2-history.js:5–34,102–147,185–217,255–295,385–387` | Výchozí hostitel otevírá detail s A.mountFile pro originál a klip zvlášť, případně `Vz2App.openRecording` pro mix. `detailPlayers`, při sbalení detailní karty pauza, při změně/zavření detailu a pagehide destroy. |
| Matice samostatně, `matice.php:30–51`, tytéž PHP části, `vz2-matrix-page.js:13–106,128–149,196–276`, `vz2-history.js`, `vz2-matrix-page.css` | `VZ2_HISTORY_HOST` před načtením historie. `renderCell` omezuje společný seznam na buňku, Q s jednou položkou a kontrolou `activePlay`, zvlášť čisté vícestopy. `closeCell` vyprázdní frontu a zničí seznam. Při odchodu pauza nebo destroy. |
| Nejlepší zahrání / Srovnávač, `nejlepsi.php:6` → `srovnavac.php:32–38`, `php/ajax/vz2_best_takes.php`, `php/inc/vz2_best_takes.php:156–190`, `vz2-best-takes.js:73–199,337–412`, `vz2-best-takes.css` | Server volí klip, jinak platný interval. Kliknutí vytvoří jeden rozbalený A.mountFile nebo `mountMix → loadPreview` s hranicemi, start po připravení, vlastní ovládání přes requestAnimationFrame. Změna/uzavření a pagehide volají destroy. Při selhání mixu odkaz do indexu. |
| Live, `hrani.php:4` a `simple.php:4` zahrnují `live.php:70–83`, `php/hrani_data.php:41–82`, `hrani.js:79–139,313–322,360–373`, `hrani.css` | `recordingPlayers` s A.mountFile, celý soubor či rozsah, ovládání hlasitosti. Mix odkazem. Při chybě externí otevření URL, případně `#t=start,end`. Panel/pagehide pauza, `stopAudio` ruší instance při změně. |
| Nápady, Přehled, Soubory a přílohy | `index.php:244` má u „Mluv“ pouze přípravný text. `vz2-content.js:188–264` obsluhuje diskusi. `prehled.php`, `vz2-overview{,-render}.js` a CSS přehledu zobrazují údaje a odkazy, bez transportu. `soubory.php`, `php/inc/vz2_file_browser.php:29–41`, `vz2_file_browser_view.php:26–48`, `vz2-file-browser.js:102–129` a stejnojmenné CSS nabízejí otevření v indexu, stažení a místní kopii. Přílohy I:1003–1052 nemají vlastní audio. |

Názvy se složenými závorkami rozepisují vždy několik souborů se stejným základem názvu. Příprava peaků při uploadu, exporty, inventář stažených souborů a tlačítka ke sdílení času nevytvářejí další přehrávače. Otevření externího odkazu již leží mimo dosah posluchačů původního dokumentu.

## 3. Looper podrobně

### 3.1 Zvuk, křivka, čas (K)

1. `openLooper` (L:180–268) volá případné `takeAudio`, jinak porovná id nahrávky a přítomnost souboru. Při shodě jen aktualizuje záhlaví a případně pozici nebo `startAt`. **Neověřuje shodu file.id ani hash.** Při nové relaci nejprve zničí předchozí, vytvoří HTMLAudioElement s preload auto, nastaví hlasitost z UI, připojí adaptér, značky a kompaktní Úseky. `loadedmetadata` nastaví čas v rozsahu média a fázi ready, chyba fázi error. Ready nezaručuje naplněnou vyrovnávací paměť. Bez souboru se připojí jen editace značek (archived).
2. Webové audio může prohlížeč číst po částech (§7), místní Blob čte přes objektovou URL. Hraní není podmíněno stažením křivky. `ensureWaveform` (L:270–307,368–385) po získání zdroje ve výchozím pohledu wave vyžádá data. Slider a vypnutá vlna další požadavek nevyvolají. Při chybě nebo chybějícím JSON nabízí opakování/vytvoření. Sbalení již zahájenou práci neruší.
3. `vz2-timestamp-controls.js:93–177`, `fileWaveform → storedWave/decodeWave`. Klíč prefix + `peaks:id:sha256`. Sdílené dokončené i běžící Promise v mapách, pak IndexedDB a GET `php/ajax/vz2_peaks.php?id=…&hash=…`. Limit GET 5 s, offline bez záznamu chyba, 404 bez dat. Kontrola 1–4096 konečných hodnot 0–1 a kladné odpovídající délky. Neúspěšný výsledek se v mapě nedrží. Abort jednotlivého zájemce se kontroluje mezi kroky, společná práce může doběhnout.
4. U vzdáleného zdroje bez Blobu Looper standardně nedekóduje celé audio. Při výslovném vytvoření **nebo existujícím Blobu** je po chybě či absenci dat povolen úplný decode. `Vz2Downloads.read(download:true)` nebo předaný Blob → ArrayBuffer → `AudioContext.decodeAudioData` → maxima absolutní hodnoty přes kanály → zavření kontextu. Uložení do IndexedDB je volitelné. Online s právem zápisu následuje POST s CSRF bez čekání na úspěch. Zobrazená křivka tedy nedokládá uložení na server. Server ověřuje verzi, stav, délku, používá zámek a JSON `.cache/peaks/{id}-{hash}-v1.json` (`php/ajax/vz2_peaks.php:11–83`).
5. Druhá cesta I:670–739,749–806 `decodeUploadPeaks/createUploadPeaks` po volbě při uploadu dekóduje originály postupně, vrací řízení UI zhruba po 16 ms, drží pro opakování jen peaky a kontroluje odpověď POST. Úseky používají až tři pracovní smyčky s `decode:false` (`vz2-segments.js:288–310`), Mixér počítá samostatný souhrn (§5).
6. `draw/renderWaveTimestamps` (L:309–421,466–483,539–547) používá Canvas 2D o šířce panelu, výška 90/180 px, dvojí průchod peaky, barvy CSS, kurzor podle currentTime, DOM tlačítka značek a hrany konceptu A/B. Značky se přestaví při změně dat, výřezu či rozměru. `Vz2Timeline.mount` normalizuje výřez, podporuje posun, dvě dotyková místa, kolečko, ± a reset, běžný minimální rozsah 1/256 (`vz2-timeline.js:4–84`). `fitRange` umí přímo nastavit hranice a případně posunout kurzor. Zoom nepřidává podrobnější peaky.
7. Model značek v1 má celočíselné ms do 7 dní, ruční vstup i tisíciny, krátký výpis celé sekundy (`vz2-timestamp-model.js:3–34,62–81`). Audio má sekundy, adaptér zaokrouhluje na ms, posuvník krok 0,01 s (`index.php:220–224`), klik se přepočte dle výřezu. Skutečná přesnost seeku, dekodéru a zobrazení je odlišná. `update` běží po 100 ms i při pauze, při sbalení vynechá hlavní kreslení. **O ·** U hodinové nahrávky připadá na jeden z 4096 peaků asi 879 ms, při plném pohledu na 1000 px připadá 3,6 s na pixel. Vlna není vzorkově přesný podklad pro střih.
8. Celá nahrávka používá `audio.loop` (L:501). Čas v seznamu volá `playRange(start)` a hraje dále, i když popisek ukazuje konec. Opakování známého intervalu a jednorázová aktivace segmentu používají `Vz2TimestampPlayback.play` (`vz2-timestamps.js:324–332,352–360`, L:228–245). Vypnou celé opakování, nastaví čas a volají play. Singleton po 25 ms kontroluje konec omezený délkou, pozastaví nebo znovu skočí na začátek. Při změně dat vyhledá novou verzi položky. Otevřený interval nejde opakovat. `stop()` ruší hlídání, sám nepozastavuje médium (`vz2-timestamp-playback.js:4–43`). **O ·** Zatížení, skrytá karta, načítání a seek mohou prodloužit přesah nebo mezeru. Perioda kontroly není horní mez chyby.

**Rozdíl mezi pohledy.** Kompaktní vrstva v Looperu sdílí výřez waveRange. Dialogový transport mimo Looper má vlastní zoom, posun, rozpracované gesto a automatické sledování kurzoru (`vz2-timestamp-controls.js:182–209,250–270`). V hlavní vlně L:392–421 se kurzor při přehrání mimo zvolený výřez může dostat mimo plátno, kód draw výřez sám neposouvá. Volba konce, zadání textu a nastavení pohledu jsou tak odlišné druhy stavu.

### 3.2 Matice pracovního stavu (K)

Sloupce **Kolekce** a **Sbalit** znamenají prosté procházení a sbalení v témže dokumentu bez další akce. **Nová** znamená skutečné nahrazení jinou jednostopou nahrávkou. **Obnova** znamená nové načtení dokumentu, bez předpokladu návratu z mezipaměti historie. A = zůstane, – = zaniká nebo se vytvoří znovu. Výjimky jsou uvedeny přímo nebo v §3.3 a §6. Technické příznaky se mohou průběžně měnit i bez navigace.

| Stav, vazba a místo | Kdy se mění / trvalost | Kolekce | Sbalit | Nová | Obnova |
|---|---|---|---|---|---|
| `mode,id,looper.recording,file`, názvy a kontext, L:4,165–201 | Otevření, výběr, zavření. Snapshot nahrávky a souboru v RAM | A | A | – | Jen dle URL a dostupnosti |
| `audio, audioSource, blob, url, source, cacheKey, cached`, L:191–201,253–266,504–525 | Pro instanci a verzi souboru. Získání, sledování dostupnosti, přepnutí, uvolnění | A | A | – | Jen uložená kopie z D |
| `phase`, chyba/status, `startAt, abort, unwatch`, příznak přepínání zdroje, L:182–194,222,249–268 | Inicializace, metadata, čekající seek, chyba, výměna. Bez trvalosti | A | A | – | – |
| `currentTime`, pauza, ended, duration, stav načítání a seeku v audio, L:45–48,203–228,455–465 | Čas média, ovladače, značky, přepnutí zdroje. Aktuální kurzor se průběžně nezapisuje do URL | A | A, hraní pokračuje | – | Jen původní `time_ms`, jinak začátek |
| Hlasitost, mute, L:60–70,201,484–500 | Hlasitost z DOM posuvníku sdíleného i s masterem, mute v audio. Bez perzistence | A | A | Hodnota posuvníku ano, mute ne | – |
| Nativní opakování celku, L:228,501 | Přepínač a přehrání od značky. Na elementu | A | A | – | – |
| Jednorázový rozsah / smyčka, adaptér, vlastník, položka, repeat, serial, busy | Globální Playback:4–43, změna výběrem přehrání, seekem, příkazem stop či změnou značek. Bez perzistence | A při pouhé navigaci | A | – pro zrušený panel | – |
| `looperView` slider/wave/segments, `showWave` po režimech, L:6–7,247–248,368–385 | Ovladače a editor, v modulu | A | A | wave zapnut, preference segments v modulu zůstává | Výchozí |
| `waveRange`, posun, zoom, rozměry a gesto, L:210–215,386–402,466–483 | Výřez v ms, normalizovaná gesta, reset, přizpůsobení. Rozměry se přepočítají | A | Výřez ano | – | – |
| `peaks, wavePromise, waveFailed`, barvy, `markersDirty, markerWidth, markerDuration, segmentsWidth` | L:8–17,270–307,360–366,539–546. Odvozené pro soubor/DOM, barvy v modulu. `markersDirty` vyžaduje překreslení | A | A | Nový stav, cache dle klíče | Peaky z DB/JSON |
| `timestamps`, `notes.list`, entries, annotations, revize, autorství, práva | L:227–231,363–366, `vz2-timestamp-store.js:4–44`. Klíčem je recording_id. Nahrazení souboru pod stejnou nahrávkou zachovává vazbu. Načtení, save, delete, reload. Uložené hodnoty na serveru | A, možná aktualizace | A | Přepne seznam, původní data zůstávají | Ze serveru |
| `selection`, aktivní řádek, marker a segment, playhead, `segments` | Store:35–44, L:233–245,333–351,527–532. Jedna dvojice recording_id/item_id pro stránku. Změna i z jiných pohledů | Pokud ji jiný pohled nezmění | A | Globální klíč může zůstat, panel nový | – |
| `annotationRange`, hrany A/B a `setDraftRange`, L:217–220,354–359 | Náhled rozepsaného formuláře, zrušení při destroy. Samostatnou uloženou uživatelskou smyčku A/B jsem nenašel | A | A | – | – |
| Koncept značky včetně času, druhu, vazeb, textů, polí a vnořené poznámky, viz §3.3 | V uzávěru a DOM editoru, vázán na adaptér, panel, nahrávku a revizi. Bez autosave | A | A, může být skryt | – po detach | – |
| Validace, `baseline, invalidTimes, busy, pendingLatest, latestList, revision, saved, justSaved, lastSavedTakeId`, chyba, jemná editace, nabídky, fokus | `vz2-timestamp-editor.js:60–75,135–154,184–208,275–284,312–363`. Jedna editace, mění se i odpovědí serveru | A | Data ano, fokus nezaručen | – | – |
| Starší oprava konce, párování, čas, text, návrat na pozici, `quickBusy` | `vz2-note-editor.js:20–49,303–350,369–416`. Samostatný editor a panel. Jen preference simple/advanced má klíč `vz2-timestamp-add-view` | A | A | Detach/attach pro stejné id, jinak bez záruky | Jen preference |
| Zásuvka značek, otevřený seznam, scroll, nabídka, exportní volby | `vz2-timestamps.js:112–157,200–296,403–418`, L:131–151,427–454. DOM, export při otevření inicializuje filtry | Pokud se DOM nepřestaví | DOM zůstává | Panel nový | – |
| Sbalení, fullscreen, předchozí scroll a rozbalení mixu, umístění přehrávače | L:94–151,427–436,550–560, `vz2-layout.js:25–26,221–226,332–336`. Poloha zvlášť podle režimu v RAM, reaguje na šířku | Přechod může sbalit | Sbalení ukončí fullscreen | Nová relace rozbalená, poloha dle režimu | Výchozí |
| Kontext okolí, výběr kolekce a viditelné panely | I:168–198, `vz2-layout.js:4–19,92–102`. localStorage dle prefixu a typu, scroll v paměti. Neurčují vlastnictví audia | Mění se | A | Dle navigace | Jen preference/URL |

Ukládání značek používá identitu a oprávnění přihlášeného autora. Stav samotného přehrávače nemá nalezený uživatelský profil obnovení. Ani prefix prostředí místní kopie není identita uživatele. `getState()` L:45–48 vrací pouze část hodnot. Pro zachování práce je bezpečnější ponechat živou instanci než ji z tohoto výstupu rekonstruovat.

### 3.3 Neuložená práce a pravidlo náhrady

**K.** `Vz2TimestampEditor` má jeden aktivní editor. V Looperu jde o nemodální `dialog.show()` v panelu. Mimo něj může být modální editor se samostatnou vizualizací, ale se stejným adaptérem audia (`vz2-timestamp-editor.js:8–10,202–208,363–410`, `vz2-timestamp-controls.js:178–273`). Neexistuje jednotný příznak neuložené práce celého Looperu.

- `dirty()` porovnává výchozí serializované hodnoty druhu, začátku, konce, názvu/textu, poznámky, skladby, typu pasáže a rodiče. Zahrnuje neplatné časy. Aktivní editor hlídá i dosud nepotvrzenou změnu v textarea poznámky. Doplněný konec zachycený z kurzoru může být změnou ihned. Pouhé otevření formuláře s předvyplněným časem obvykle změnu nezakládá, i když rozhraní říká „Neuložené změny“ (ř. 62–70,141–143,184–198,229–263).
- Uložit, případně uložit a přejít na pasáže, provede validaci a POST. `busy` zablokuje opakované odeslání a běžné zavření. Úspěch aktualizuje revizi a zahájí prázdný koncept při současném čase bez výměny média. Selhání zachová formulář, 409 nabídne porovnání a explicitní převzetí revize před dalším uložením. Při smazání značky ponechá text (`vz2-timestamp-editor.js:286–359`, **T**). Bez potvrzené odpovědi nelze rozlišit neprovedený zápis a ztracenou odpověď.
- Palce odesílají poznámku hned, smazání po potvrzení rovnou požadavek, u vazby na historii může následovat další potvrzení. Nemají společný stav busy s intervalovým editorem. `vz2-note-editor.js:29–49,360–416`, `vz2-timestamp-store.js:16–66`, `vz2-timestamps.js:350–369`. Starší `Notes.openPanel` je stále dosažitelný pro osiřelý song_end (ř. 69–75). Kontroluje otevřený formulář jinak, má vlastní beforeunload. Export, pozice, zoom, hlasitost a smyčky neukládají značky. Již uložený úsek bez konce je platná serverová práce.
- `php/ajax/vz2_timestamps.php:11–29` → `php/inc/vz2_timestamps.php:60` → `vz2_timestamp_mutate` v `php/inc/vz2_timestamp_intervals.php:133–217` kontroluje zápis, autora, revize položky a nahrávky. Store přijímá odpovědi dle revize, sdílí rozpracované GET a vysílá `vz2:timestamps-updated/saved`. Zápis není svázán s abortem audia. Po odpojení může doběhnout, `disposed` už přeskočí pokračování v editoru.
- `canLeave` L:577 žádá potvrzení i při samotném hraní nebo načítání, pro stejné id/režim se vrací hned. `Vz2TimestampEditor.canLeave` hlídá připojený panel, busy a dirty, beforeunload hlavně dirty. `detach` formulář přímo zavírá. `closePlayer` kontrolu volá, samotný `closeLooper` ji nemá. Cesty mimo kontrolu viz §6. Ztráta konceptu při nuceném zavření je odvozena z kódu.

**N · Jediné rozhodnutí před skutečným zahozením dat**

| Situace | Doporučené chování |
|---|---|
| Pouhé přepnutí pohledu, nový filtr, poslech jinde, sbalení | Žádný dotaz, žádné zahození. |
| Výslovné otevření nebo zavření, čistý stav, jen kurzor/zoom/smyčka, již uložený otevřený úsek | Bez potvrzení. U stejné verze zachovat editor. Pokud příkaz změní i hranice konceptu, aplikovat následující pravidlo. |
| Změněné hodnoty, rozpracované párování, neplatný vstup, neodsouhlasená poznámka, konflikt či neúspěšný zápis s konceptem | Jednou nabídnout Uložit a pokračovat / Zahodit / Zůstat. U konfliktu či neplatných dat nejprve oprava nebo výslovné zahození. Po chybě zůstat u původního zdroje. |
| Zápis, mazání či rychlá poznámka běží | Odložit výměnu do výsledku, nepředstírat zrušení POST. Při nejistém výsledku ověřit revizi, zachovat text a zobrazit chybu. |
| Příprava nového média selže, původní bylo odvoláno | Při selhání nepřepsat původní relaci. Při ztrátě oprávnění zastavit přístup k médiu, zachovat bezpečně přípustný koncept, označit nedostupnost, automaticky neotevírat náhradu. |

Kontrolu soustředit u vlastníka nahrazované relace včetně přímých volání, náhrady souboru, navigace a odhlášení. Prověřit koncept znovu těsně před výměnou, pokud uživatel mezitím pokračoval v editaci. Dialogy pro mazání dat a práva zůstávají oddělené.

## 4. Malý přehrávač a fronty (K)

**Počet závisí na tom, co počítáme.** Pro běžný malý poslech jsou **dvě znovupoužitelné implementace** (A a Q). Ve starém indexu existují dvě cesty přípravy A. Připočteme-li samostatné jednoúčelové transporty s vlastním audio elementem, jsou **čtyři rodiny mimo Looper** (A, Q, Poslech, Úseky). Srovnávač má navíc vlastní ovládání vícestopého náhledu nad M. Počet současně vytvořených prvků závisí na počtu karet. `Vz2PlayPreview` samo žádné audio nevytváří.

| Vrstva | Co skutečně dělá | Co chybí pro index |
|---|---|---|
| A.mount + I.singlePlayer | I:386–461,549–558 vytváří audio s preload none a asynchronně získává zdroj hned při tvorbě karty. Po rozbalení metadata. A připojí tlačítka a čas. Odkaz na čas z URL vyhodnotí jednou při metadatech. | Životnost mimo kartu. `mount` nedostává zde `prepare` čekající na sourceReady, rychlý Play může předběhnout přiřazení src. |
| A.mountFile | A:205–248 vlastní přípravu, jednu pending Promise, zdroj, abort a destroy. Obvykle až při Play, při preload metadata dříve. `initialTime` je jen počáteční čas. `start/end` omezují seek a dohrání přes seeking, play a timeupdate. Posuvník relativní k začátku. | Hranice mohou být překročeny do další události. Po neúspěšné přípravě zůstává pending, další příprava téže instance vrací původní výsledek. Bez playlistové fronty. |
| `Vz2PlayPreview.queueItem/resolve` ř. 4–46 | Mapuje povolenou akci na id, soubor, start/end v ms, title a technical. Znovu čte detail, kontroluje verzi, kontext, identitu, případný predikát a `actions.play`. Může vrátit jiný preferovaný zdroj. | Ztrácí klíč zdroje, recording_id a původní range. Komponenta vybírá a ověřuje data. Nelze jej samostatně dosadit místo ovladače A. |
| Q:4–59,104–131 | `replace` klonuje položky, `select` uvolní starý prvek, zavolá injektované resolve a source, `state/onChange` publikuje položku, index, phase, wantsPlay, playing, zdroj, relativní čas, délku a zprávu. `serial` a AbortController zahodí pozdní odpovědi. | Obsahuje i mediální prvek a hranice. `pause` ruší záměr a zachová pozici, `replace/select/destroy` ji nezachovávají. Při návratu k předchozí položce se kurzor automaticky neobnoví. |
| Q:60–103 | Nové audio preload auto. Po metadatech omezení konce délkou, seek na začátek, případně play. Konec přes ended, timeupdate i 25ms časovač, chráněn `finished`. Přechod vpřed uvnitř snímku, poslední nastaví ended. Nedostupné položky či prázdné rozsahy přeskočí, vyhozená chyba resolveru nebo média zastaví postup. | `NotAllowedError` žádá ruční Play. Omezit i doběhy po změně prostoru. `release` uklidí interval, ale při chybě média po ready časovač do uvolnění může zbytečně běžet. |
| Hlavní Playlist vs. náhled | `vz2-playlist-store.js:19–30` rozlišuje item_kind a play_id/recording_id. `php/inc/vz2_playlists.php:17–38,62–90,169–184` vyhodnocuje aktuální zdroj, chrání identitu i nedostupné uložené položky. Editor má vlastní draft. | Pravidla přidání, poslechu a obnovení fronty jsou odlišná. Sbalení panelu fronty ji neruší, editor ruší jen svůj náhled (`vz2-playlists.js:238–251,270–278,301–309`). |

**K · Přesnost a návrat v Úsecích.** Při otevření ze seznamu je wholePlayback aktivní i pro zaměřený začátek zahrání. Přímá volba segmentu pak umí omezený poslech. Seek může změnit výběr na celý záznam, zastavuje hlídání rozsahu a mění selection.time_ms. Další spuštění v režimu segmentu používá začátek nebo vybraný čas, průběžný currentTime se automaticky nekopíruje do výběru (`vz2-segments.js:250–265,334–380,412–445`). Proto se pokračování po pauze nemusí shodovat s běžnou pauzou Q. Zobrazení více řádků, barva, měřítko, popisky, kompaktnost, viditelnost druhů značek a vlny patří vlastnímu pohledu Úseků (ř. 511–547).

**N.** Jedno jádro pro malé audio, výchozí základ Q s jednopoložkovým režimem. Oddělit (1) práci s jedním médiem, zdrojem, hranicemi, seekem a uvolněním, (2) politiku fronty, další/předchozí, skip a snímek playlistu, (3) zobrazení a místní tlačítka. `Vz2PlayPreview` zachovat jako vstup, doplnit průvodní údaje z aktuálního výsledku. Jedna aktivní malá relace v indexu, více pohledů nad ní. Při dočasném náhledu uchovat snímek fronty, index, verzi a kurzor. Návrat jen ručně. Úseky potřebují vlastní výběr, opakování a editační adaptér, Poslech výběr složek a kapitoly. Mohou používat stejnou službu přehrávání s vlastní prezentací. Samostatné dokumenty budou mít své instance.

## 5. Mixér (K)

- **Načtení.** `MultitrackApp.initialise` naváže DOM jednou, je-li přítomen mixážní panel (M:1554–1593,1672–1677). Index nejprve provede `refreshList`, poté `load(id)`, `requestSetSelection`, `beginLoad`, detail a validaci. `load` vrací nalezení položky, dokončení signalizuje `multitrack:ready`. Další události jsou zrušitelná `multitrack:beforeselect`, `multitrack:selected` a `multitrack:play` (M:355–396,929,1010–1077,1197,1471–1474). I:1205–1217 připojuje editor značek a aplikuje čekající čas.
- **Data.** M:696–789 stahuje postupně celé Bloby, dekódování přes `decodeAudioData` se může překrývat s dalšími přenosy. Na rozdílných původních vzorkovacích frekvencích přehrání blokuje, rozdílné délky vyhodnocuje zvlášť. Neúspěch všech stop je chyba. U části nabízí pokračování, v režimu preview selže (M:969–1009). `activateSet` vybírá ready stopy, délka je maximum, preview má vlastní počátek a případný kratší konec (M:889–929).
- **Synchronizace.** Jeden AudioContext, jednorázový AudioBufferSourceNode pro každou dosud neskončenou stopu, GainNode stopy, master gain a výstup. Všechny dostanou shodné `when = currentTime + 0,035 s + min(0,25 s, počet × 0,0005 s)` a offset. Preview uvádí i délku. Čas sady = offset + nezáporný rozdíl hodin kontextu od startedAt, omezený délkou. Konec uzavírá animace hodin, onended odpojuje jednotlivé uzly (M:9,104–115,808–818,879–884,1080–1204). Společný start nezarovná chybně připravené soubory.
- **Pauza a pokračování.** `pauseTransport` uloží pozici a přes `stopAllSources` zastaví a odpojí všechny zdroje, zastaví animaci. Buffery, nastavení a gainy ponechá. Play znovu naplánuje uzly od offsetu, po konci od začátku. `seekTo` při běhu také přeplánuje. Tažení posuvníku pamatuje `resumeAfterScrub` (M:633–642,1181–1250,1503–1525). **T ·** Po pauze se pozice nezměnila a další Play pokračovalo. Pauza během čekání na resume má výjimku v §6.
- **Pracovní stav.** `currentSet` drží metadata, fázi, aktivní a neúspěšné stopy, jejich Blob, buffer, source, původní sample rate, uzly, hlasitost, mute, solo, délku, offset, startedAt, playing, preview a případnou křivku. DOM drží master, viditelnost mixu a posuvník, L:484–499 poslední master před ztlumením. `getState` je dílčí snímek. `restoreSettings` páruje dle `track.file`, vrací mute/solo/volume, nevrací kompletní transport ani master. Nová aktivace nastavuje master 100 %. `getWaveform` agreguje vzorky do 4096 bodů nad aktivními buffery, bez dalšího stažení, výsledek si pamatuje (M:1476–1502,1595–1669). Není to export výsledného mixu s úrovněmi.
- **Životnost.** Změna kolekce bez příkazu přehrávači, skrytí kanálů či sbalení set zachovají. Změna sady, `stopMixer`, některé datové mutace, otevření Looperu, logout nebo pagehide mohou zavolat `destroy/cleanupCurrentSet`. Serialy, abort, odpojení gainů, vynulování bufferů a Blobů, reset UI, kontext se nezavírá (M:644–676,1583). Obnova dokumentu nevrací živý mix. Cache zvuku není persistence nastavení.

**O · Dva nesouvisející významy výběru.** Samotné M:1471–1474 se umí zeptat na nahrazení sady. I:226–229 však může starou sadu zničit před touto kontrolou. Redesign Mixéru není potřebný. Před výslovnou výměnou jiné sady rozhodovat jednou, včetně případných neuložených nastavení mixu.

**N.** Připojit jediný adaptér Mixéru se stavem připravenosti, `play/pause/seek` a oznámením konce/chyby. Doplnit kontrolu platnosti po resume a před obnovením po seeku. Interní synchronizaci, dekódování, graf a faderové ovládání lze ponechat.

## 6. Vazby a konflikty (K, T a odvozená rizika O)

**Dnes částečná koordinace existuje.** A:31–40 v capture fázi při `play` HTML audia pozastaví všechna ostatní audio v dokumentu i Mixér. Při `multitrack:play` pozastaví HTML audio. L:249,455–457, I:456–458,483–484 a Poslech:105–108 provádějí části téhož znovu. Toto platí jen tam, kde je A načteno. Samostatné Playlisty koordinují své dvě fronty explicitně. Není centrální vlastník záměru přehrát ani synchronizace mezi okny.

| Spouštěč a místo | Přímý nebo nepřímý dopad | Nutná změna (N) |
|---|---|---|
| `resolveRoute/canNavigate/navigate/applyRoute`, I:154–268 | Změna kolekce běžně neotevře audio. Přímý odkaz při inicializaci a navigace s recording_id mohou otevřít přehrávač. Multitrack už podle kind, single s view=looper, edit_timestamps i bez souboru. Stejné id může vyvolat seek na 0. | Oddělit vybranou kolekci, zvýraznění položky a výslovný příkaz otevřít. Deep link zpracovat jednou. |
| `popstate`, I:1100–1109, `vz2-car-mode.js:357–361,401–403` | `applyRoute()` bez openRecording obnoví navigaci. Poslech navíc reaguje přímo na URL a šířku. | Zachovat běžné Zpět/Vpřed bez seeku a omezit vedlejší účinky Poslechu. |
| `render`, I:937–1005, `vz2-layout.js:475–481`, I:1054–1082 | Karty v #content se zruší. Vnější Looper přežije (**T**), požadavek na plochu jej může sbalit a ukončit fullscreen. Porovnat úseky nastaví segment_id a sbalí. Název přejde ke kolekci. | Trvalá malá relace mimo seznam. Rozbalení nezakládat na životnosti audia. Zachovat i rozvržení Looperu při běžné navigaci, pokud to velikost dovolí. |
| `showMixer` L:574, `stopMixer` I:140–147,226–229 | Mixér vždy zavře Looper (**T**). Opačným směrem se zničí sada. Sdílené ovladače i hlasitost přepisují stav. | Dvě živé relace, pouze společné umístění a volba viditelného panelu. |
| Mobilní Poslech, `syncSingle/open/takeAudio/close` ř. 110–127,322–361, I:1247–1265 | Otevření pauzuje vše a ruší časovou smyčku. Při volbě single zavře Looper, i pro stejné id. Volba je vynucená navigace. Ruční návrat může přesunout i hrající element do Looperu. | Poslech nad malým přehrávačem. Zavření mění pohled. Přenos jen vyhrazeným příkazem, bez přenosu běhu a vlastnictví DOM. |
| `refresh`, I:286–311, `remove` I:336–351, náhrada I:650–663 | Znovunačtení běžně neotvírá hráče. Neaktivní, zmizelý nebo bez URL může zavřít Looper bez kontroly rozpracovaných změn. Při shodném id a nové verzi jej naopak může nechat na starém souboru. `remove` volá destroy Mixéru i u nesouvisející přílohy. Náhrada vždy vypne globální smyčku, cíleně ruší hráče a může obnovit jen část mixu. | Oddělit invalidaci dat a ztrátu přístupu od zahození konceptu. Porovnávat fyzické verze, zasahovat pouze dotčenou relaci. |
| Rychlá volba v jiné části, I:1213–1231, `vz2-segments.js:367,611–615`, Poslech:202–208, L:527–532 | Globální výběr přebarví či vyčistí Looper. `Vz2TimestampStore.accept` propaguje změny seznamu. Aktualizace může změnit právě sledovanou hranici nebo zrušit repeat. Matice po změnách znovu čte data. | Sdílet revize a uložená data. Výběr, kurzor, opakování a rozpracovanou verzi držet po prostorech. Konflikt označit. |
| Cizí seek, play, sbalení nebo zapnutí mixu, A:178–195, M:1554–1571, L:456–465, I:1214 | Volání globálního `stopLoop` i bez spuštění jiného média. Samotné pause naopak nemusí vypnout hlídání. Časovač Playback nekontroluje isPlaying před opakováním. | Zastavit plánování pouze daného vlastníka, zachovat definici smyčky. Po pauze neprovádět restart. |
| `audio.play()`, `useBlob` v `vz2-cache.js:33–60`, Q:64–95, M:1183–1210,1517–1525 | Starý příznak playing může vyvolat play po loadedmetadata. Prostá pauza DOM nevyčistí wantsPlay fronty. Po okamžitém `play(); pause()` v M se ještě spustí zvuk (**T**). Opožděný konec tažení může obnovit běh (**O**). | Vyžadovat platný záměr i po každém await, při automatickém postupu a interním restartu. |
| Zavřít, odhlásit se, změnit stránku, I:272–285,1171–1182 | Zavření hlídá nový editor. Logout hlídá Mapu, poté ruší přehrávače. Odkazy z `php/inc/vz2_page_links.php:1–8` navigují na jiné dokumenty. | Před opuštěním ošetřit koncepty. Po odhlášení zneplatnit přístup. Pro práci s playlisty při zachování Looperu zajistit pohled uvnitř indexu. |

**Další sdílený stav.** I po oddělení hráčů bude překážkou jediný active v `vz2-timestamp-editor.js:8,374–399`. Otevření editoru v Úsecích nebo u mixu může chtít uzavřít právě rozepsaný Looper. Doporučuji koncepty oddělit podle vlastníka a zobrazovat vždy jen potřebný editor. Sdílený store může dodávat revize oběma. Při střetu stejných dat vyžádat porovnání, nikdy automaticky převzít cizí koncept.

**Důležitá hranice.** Přechod na jinou samostatnou PHP stránku ve stejné kartě může zrušit celý dokument včetně Looperu. Zavedení singletonu JS to nezmění. Index musí nabízet společné funkce uvnitř své stránky. Přesná obnova po reloadu, synchronizace více karet a obnovení po vyřazení mobilním systémem vyžadují zvláštní rozhodnutí (§13).

## 7. Dostupnost audia, verze a offline režim

### 7.1 Společná cesta (K)

- Server sestavuje veřejnou reprezentaci souboru v `php/inc/vz2_catalog.php:6–26`. Dostupný soubor má URL s type, id a hash. `php/ajax/vz2_files.php:7–39` vyžaduje přihlášení, GET/HEAD, dostupnost, aktivní nahrávku, čitelnou kolekci, shodu **pokud je hash předán**, platnou cestu a existenci. Výjimkou čitelnosti je audio archivované skladby (`php/inc/vz2_storage.php:39–40`). Odpověď private/no-store, jeden HTTP Range, 206 nebo 416, uvolnění session a čtení po 65 536 bajtech. Peaky mají vlastní přísnější podmínku aktivní kolekce.
- D:4–35,99–168 a `vz2-cache.js:4–31,62–85`. IndexedDB `zkusebna-vz2-cache`, store `audio`. Klíč `vz2:{dataset}:{environment}:audio:{file.id}:{sha256}` (`index.php:30`, např. `useky.php:19`). Kontroluje se typ Blob a známá velikost. Hash identifikuje verzi v klíči, klient při čtení nepřepočítává obsah. Při chybě IndexedDB může použít web. Přehrání samo běžně neukládá soubor. `read` pro dekodér může stáhnout celý Blob přes XHR, `source` vrátí URL a idempotentní release.
- „Podržet v zařízení“ přes `enqueue/pump` sdružuje rozběhnuté úlohy podle klíče, postupně kontroluje, stahuje a ukládá, řeší zrušení a kvótu. Po obnovení sessionStorage nabízí přerušené úlohy k ručnímu opakování. `removeKey` ruší jednotlivou úlohu, `clear` maže **vše s prefixem** ve store včetně místních peaků, již načtenou paměťovou mapu peaků tím nevymaže (D:36–98,165–194). `vz2-downloads-panel.js:30–91` plánuje, vypisuje a umožňuje uložit již držený soubor do počítače.
- Změny dostupnosti oznamují odběry, `vz2:downloads-updated` a BroadcastChannel mezi kartami stejného prefixu (D:10–20,102–158). Jde o dostupnost lokálních kopií. Smazání z DB nezneplatní existující Blob ani dekódovaný buffer. `watchFiles/markLocal/playSource` a `themes.css:301–335` odlišují uloženou kopii, web a částečnou sadu. Před startem zobrazovat dostupnost, po získání skutečný zdroj. U mixu jen všechna aktivní audio lokální znamenají zelené Play (M:1087–1094). Dodržet i textový popis pro čtečku.
- Serverová náhrada aktualizuje soubor pod jeho id včetně SHA, délky, velikosti a revize (`php/inc/vz2_audio_replacement.php:84–103`). Nový klíč nesmí používat starý Blob ani staré peaky. Původní klíč není automaticky odstraněn. V každém případě oddělit „existuje v zařízení“ a „je nyní povoleno přehrát“.

### 7.2 Rozdíly podle vstupu (K)

| Cesta | Co rozhoduje o zdroji, výpadku a obnově |
|---|---|
| Looper, karty, Matice indexu, Live, single ve Srovnávači, Poslech | Data příslušného katalogu nebo detailu, poté D. Bez nového ověření detailu při každém Play. Připravený lokální zdroj může pokračovat. Webový stream závisí na načtené části a síti, bez obecného automatického přechodu na nově dostupnou kopii. Poslech má vlastní retry. |
| Přepnutí za běhu | I:394–425 reaguje i na nově uložený Blob, L:504–525 přepíná při vlastním uložení. `Vz2Offline.useBlob` zachytí čas, rychlost, preload a běh, po metadatech je obnoví. Cizí uložení může změnit jen indikátor Looperu. Odstranění obvykle ponechá načtené médium. |
| Nahrávky, Matice samostatně, náhled Playlistů | `vz2-play-preview.js:4–37` nejprve GET detailu. Pouze při síťovém TypeError s lokální kopií a bez odmítnutí/abortu vrací dosavadní položku. 401/403/404, neplatná akce nebo změna verze blokují původní klíč kontext + id + verze v paměti. Chybná odpověď či 5xx nepovolují okamžitý fallback. Matice přidává kontrolu buňky a invalidaci projekce (`vz2-matrix-page.js:42–70`). **T ·** Síťová chyba → lokální úspěch, 403 → zákaz, další síťová chyba → zákaz. |
| Uložený playlist | Každý nový výběr přes `Vz2PlaylistStore.resolve` potřebuje úspěšný dotaz zdroje, pak D. Připravený Blob může hrát, při výpadku není zaručen přechod na další ani kompletně uloženou položku. Chyba požadavku se liší od výsledku „nedostupné“. |
| Úseky | `vz2-segments-source.js:5–73` má ochranu sessionRefused, odmítnuté položky a verze. `resolve` připouští návrat offline jen při povoleném opětovném použití, `validate` před Play kontroluje stejnou akci, zdroj i soubor. Stejná otevřená verze může použít předchozí data (ř. 196–224,404–421 v `vz2-segments.js`). Výběr z katalogu indexu a přímý odkaz přes `openLegacyRecording` nemusí mít sourceActions, kontrola je pak přeskočena. |
| Mixér i vícestopý Srovnávač | `requireFreshMetadata:true` (`index.php:297`, `srovnavac.php:36`). Při HTTP chybě detailu bez využití manifestu. Při chybě bez statusu může zkusit starší manifest (M:315–326,380–429). Současná cesta D ukládá stopy, z větve `saveSetOffline` se vrací před zápisem starého manifestu (M:1272–1290,1317–1340). Index navíc žádá nejdřív seznam. Studený offline start mixu nelze slíbit. Připravený mix již má PCM v paměti. |
| Odpojení/připojení v indexu | I:1186–1204 ukáže stav, po návratu jen zkušební katalogový požadavek s limitem 8 s. Výsledek neaplikuje, úmyslně nepřestavuje hráče. Ani 401/403 zde samotné již načtené audio neodpojí. V provozním kódu nebyla nalezena registrace service workeru pro offline start aplikace. |

**O.** Paměť odmítnutí není společná pro všechny pohledy ani trvalá. Úspěšný dřívější výběr, otevřený stream a nový výběr mají různé záruky. D samo nekontroluje serverová práva. Klíč odlišuje prostředí. Identitu účtu neobsahuje. Není prokázáno neoprávněné zpřístupnění na produkci. Při sdíleném zařízení a změně účtu je nutné otestovat inventář i opětovné použití.

### 7.3 Sdílení kopie (N)

**T ·** Dvě volání `source` stejného klíče daly dvě různé objektové URL. Po release první bylo z druhé přečteno všech 640 044 bajtů. To dokládá nezávislost životnosti. Množství fyzických kopií v paměti z toho určit nelze. Dnes každá žádost může znovu číst IndexedDB, i sledování dostupnosti čte Blob. Fronta stahování tato čtení nesdružuje.

1. Před čtením vyhodnotit oprávněnou akci a verzi, u oddělených kontextů respektovat jejich omezení. Autorizaci nikdy neodvozovat z existence klíče. Převzít přinejmenším dosavadní kontroly odmítnutí, u odvolané verze zneplatnit i další vstupy. Při explicitním odmítnutí, změně verze nebo neplatném detailu nedovolit náhradní použití odmítnutých dat. Při návratu sítě ověřit aktivní reference bez automatického spuštění nebo přepsání práce.
2. V rámci autorizované relace sdílet probíhající čtení a po dobu odběru neměnný Blob dle prefixu, id, SHA a ověřené velikosti. Oddělit odběratele a jejich abort. Nejjednodušší je vlastní URL a release pro každý element, společná URL pouze s počítáním držitelů. Neukládat trvale blob: URL. Po posledním odpojení uvolnit, selhání nepamatovat jako úspěch. Při výměně účtu, odebrání nebo změně verze nepřidělovat starý zdroj dalším odběratelům.
3. Nesdílet jeden DOM element, currentTime ani gainy mezi Looperem a malým hráčem. Pro běžný webový poslech zachovat stream. Nepřevádět preventivně na plný Blob. Dekódovaný mix má vlastní paměťové náklady. Nové sdílení podmínit měřením přínosu.

## 8. Integrace Seznamu zahrání a přenos času

### 8.1 Co již nabízí VZ2.6 (K)

`php/ajax/vz2_plays.php:13–35` je přihlášený GET se čtyřmi kontexty recordings, playlists, segments a matrix. Rozlišuje `play:N` a `recording:N`. `php/inc/vz2_plays.php:75–145,147–221,223–285` vrací verzi 1, skupiny, položky, slovník souborů a detail na vyžádání. Identita zahrání, identity nahrávek, id souborů a id značek nejsou zaměnitelné. Projekce přidává čitelné single nahrávky, které samy nejsou připojeným klipem, připojený klip neduplikuje jako samostatnou nahrávku. Zahrání bez jediné single varianty v této projekci chybí (ř. 81,196–210).

| Rozhodnutí | Pravidlo `php/inc/vz2_play_sources.php:6–79` |
|---|---|
| Fyzický soubor | První čitelný podle pořadí, stav nahrávky a kolekce. Multitrack není běžný single zdroj. Začátek originálu musí existovat a být uvnitř známé délky. Konec se ořízne, prázdný interval je out_of_range. |
| Běžný poslech / Matice | Dostupný klip, jinak originál, jinak celá nahrávka. `open_original` vyžaduje originál. Matice navíc vylučuje otevřená zahrání. |
| Úseky | Originál má přednost. `Vz2PlaysModel.main` použije open_original a při jeho absenci play pro klip či celou nahrávku. |
| Playlist | Klip, jinak originál s koncem, případně povolená celá nahrávka. Přidání vyžaduje oprávnění. Poslech v editoru může být povolen i bez možnosti přidat. |
| Stažení / místní kopie | Fyzický soubor, u intervalu celý původní soubor. Akce může existovat i pro out_of_range. Není z toho odvozeno právo přehrát interval. |

`Vz2PlaysModel` (`vz2-plays-model.js:3–69`) normalizuje vyhledávání, filtruje a vrací pouze povolenou akci s konkrétním zdrojem. Celá zkoušková nahrávka se skryje v pohledu skladeb nebo při filtru skladeb. `Vz2PlaysList.create` odděluje hostitele, lokální preference dle prostředí a preferenceKey, omezení, přidané položky, sledování dostupnosti podle souboru, detail na vyžádání a reload s abortem. Veřejné `configure, setData, setRestriction, setAddedItems, refreshAvailability, reload, destroy` (`vz2-plays-list.js:52–75,185–220,267–288,350–398,507–626`). Barvy `Vz2SongColors.song/recording` dle stabilního id (`vz2-song-colors.js:3–22`, `vz2-segments-model.js:34–38`). Nezaměnit barvu skladby s dostupností.

### 8.2 Co nahradit a co zachovat (K → N)

| Dnešní uzel | Vazby k zachování | Návrh |
|---|---|---|
| I:154–198,944–973, `#collections` | Aktivní skladba/zkouška, BPM, pořadí a revize, přejmenování, smazání, vytvoření, paměť, titulky, dostupnost i prázdných složek | Ponechat jako navigaci kolekcí. Kliknutí zúží seznam. Filtr zahrání nesmí sám změnit vybranou kolekci. U zkoušky zvolit odpovídající seskupení a možnost zobrazit celé záznamy. |
| I:488–608,811–936,1000–1003, `recordingCard` a `renderLinkedRecordings` | Vlastní záznamy, ve skladbě seskupené intervaly zkoušek, ve zkoušce klipy ze skladeb, dohledání vlastníka, autor, název, souhrn, stav, share, Poslech, offline a mix | Poslech a výběr převést na jednu instanci seznamu v panelu Nahrávky, kontext recordings a vlastní preferenceKey. Přes `setRestriction` použít song_id/rehearsal_id. Zachovat přepnutí na správu fyzických nahrávek v témž panelu. Propojit zdroje podle recording_id. |
| I:43–113,312–385,512–548,571–608,609–669,737–810,975–1053 | Menu oprávnění, přesun, editace popisku, souhrn, řazení, přejmenování stop, nahrazení, odstranění audia i úplné smazání, upload, přílohy a záznamy bez audia | Zachovat správu nad katalogem i pro vícestopy, chybějící a nenabízené položky. Neměnit pořadí podle filtrované projekce. Akce nad správným fyzickým vlastníkem. Zachovat can_edit/remove/move/replace, role, CSRF, revize a serverové kontroly (`php/inc/vz2_catalog.php:45–60`, `php/ajax/vz2.php:22–40`). |
| I:985–996, `vz2-content.js:275–382`, `vz2-song-map.js:735–786` | Popis, tempo, metrum a detaily přes `Vz2SongDetails`, text a akordy nebo zápis, Mapa skladby s canLeave, panel časových značek zkoušky, komentáře a diskuse kolekce. Nápady mají vlastní rozsah. | Překreslit jen při skutečné změně příslušného kontextu. Zachovat všechny nahrávky pro panel značek, včetně ručních úprav bez audia. Neodvozovat texty, diskusi ani Mapu z aktuálně hrající položky. |
| `vz2-history.js:5–32,102–147,185–217,255–295` | Výběry os, transpozice, počty, nezařazené záznamy, filtry, detail a editace vazeb. Výchozí index má vlastní seznam a náhledy. | Zpřístupnit společnou konfiguraci buňky z `vz2-matrix-page.js:13–70,128–265` s vloženým hostitelem. Zachovat zvláštní i smíšené vícestopy a can_edit. Přepnout jen vykreslení a akce. Vyřešit rozdíl `?view=matrix`, DOM a `active()`. |
| `vz2-segments.js:77–88,133–151,451–509,623–694` | Starý skupinový výběr z katalogu, vícenásobné srovnání, přímé odkazy, aktivní editor, ruční značky a multitracky | Sdílet `Vz2SegmentsSource.mount` a model otevřených řádků. Zachovat zvláštní volbu multitracků a deeplinky. Samotný skript větví podle workspace i sourceHost. Nestačí přidat prázdný element. |
| Playlisty, Srovnávač, Poslech | Editor používá play_id/recording_id, hodnocení a seznamy nejlepších mají vlastní data, mobilní výběr využívá `getCarContext` i linkedRecordingRows | Před odstraněním starých řádků převést spotřebitele. Sdílet model a akce, ponechat ukládání pořadí, hodnocení a mobilní kapitoly. Otevření playlistu v indexu musí být možné bez opuštění stránky. |

**N.** Importovat jen potřebné moduly ve správném pořadí po D a modelu, před inicializací hostitelů. Samostatné startovací skripty očekávají vlastní DOM a globální události. Oddělit jejich opakovatelnou část od inicializace stránky a sdílet ji. Jednou získanou projekci sdílet v rámci **stejného** kontextu, odlišné akce pro jiné kontexty neodvozovat přepsáním pole context. Katalog a projekci aktualizovat cíleně po změně značek, vazeb, nahrávky nebo práv. Zachovat zavření dialogu, návrat fokusu, scroll, klávesnici a mobilní i desktopové panely.

### 8.3 Bezpečný přenos mezi zdroji (N)

**K.** `item.range` popisuje původní zahrání. `sources.original` má souřadnice původní nahrávky, `sources.clip` a `sources.recording` začínají v nule a mají end_ms null pro přehrání do konce souboru. `technical` je popis. Q:10–24,122–128 vrací sekundy od počátku rozsahu, zatímco `audio.currentTime` jsou sekundy od počátku souboru. V dostupných datech není doložen vztah střihu, náběhu, případných úprav nebo změny délky klipu k originálu.

**Doporučená předávací data** vzniknou až z posledního platného výsledku resolveru. Původní výběr řádku nemusí být přehrávaná verze.

| Skupina | Hodnoty a použití |
|---|---|
| Záměr | Zdrojový a cílový prostor, akce, pořadí požadavku, kontext, režim start/paused. |
| Identita | Typované id položky, play_id pokud existuje, skutečná role original/clip/recording, recording_id, file.id, SHA, byte_size, platná serverová URL a prostředí. Volitelně id značek a známá revize. |
| Časová osa | Původní range včetně completeness odděleně od hranic v přehrávaném souboru. Začátek, konec nebo null, známá délka, absolutní pozice souboru a relativní pozice od začátku zahrání, vše v celočíselných ms. |
| Kontrola | Ověřit shodu povolené akce, identity, verze a hranic. URL ani parametry z historie nejsou oprávnění. Nepředávat otevřený DOM prvek ani cizí blob: URL jako jediný zdroj. |

Příklad pro originál od 120 000 do 155 000 ms a údaj lišty 7,25 s. Absolutní kurzor je 127 250 ms, u samostatného klipu s počátkem 0 je 7 250 ms. **Nikdy nepřičíst začátek dvakrát.** Pokud čteme currentTime, stačí zaokrouhlit sekundy × 1000. U relativního údaje přičíst efektivní začátek právě jednou.

| Stav při předání | Bezpečné chování |
|---|---|
| Stejný zdroj i verze | Výchozí přenos přesně toho souboru, který uživatel slyšel, se stejnou absolutní pozicí a platnými hranicemi. U klipu hranice jeho souboru, původní A/B zachovat odděleně jako kontext. Do jiného souboru nevkládat původní značky. |
| Výslovný přechod na originál či klip | U doloženého shodného střihu převést rozdíl od začátku na cílovou osu a omezit délkou. Jinak nabídnout otevření od počátku cílového rozsahu s upozorněním. Délka sama původ střihu nedokládá. Bez automatického procentního přepočtu. |
| Chybí konec úseku | Zachovat otevřený konec. Poslech od začátku do konce média, žádná vymyšlená značka ani intervalové opakování. U celé nahrávky a klipu null znamená přirozený konec média. |
| Originál nedostupný | Je-li povolen klip, nabídnout klip ve vlastní ose. Neumožnit zdánlivou editaci chybějícího originálu. |
| Klip nedostupný | Je-li povolen originál, nabídnout originál od platného začátku s jeho hranicemi. Při změně oproti slyšenému zdroji vyžádat volbu cíle. |
| Jiný hash, jiné hranice či změna preference mezi výběrem a přenosem | Znovu vyhodnotit pravidla. Preferovat stále povolený slyšený zdroj. Neaplikovat starý kurzor na novou verzi automaticky. Při neplatném začátku, nulové délce nebo nedostupnosti obou odmítnout přenos. |

**Pořadí operace.** Při kliknutí zachytit čas a identitu, ověřit dostupnost a ochranu práce, připravit metadata cíle bez play, znovu ověřit platnost požadavku. Až potom výslovně pozastavit Looper, nastavit rozsah a čas, ověřit dokončení seeku a držet pauzu i pro shodné id. Při změně nechat starý zdroj do bezpečného předání. Doporučuji při úspěchu pozastavit i odesílající malý přehrávač včetně automatického postupu. Zda smí dále hrát, je otevřeno. Při zrušení nic nenahrazovat. Hranice pro detailní práci zobrazit bez automatického vytvoření značek nebo aktivace smyčky.

## 9. Směrování akcí (K → N, není schváleno)

V tabulce **malý** znamená společný poslech i nad frontou. **Start** je výslovný Play nebo jeho oprávněné pokračování a vždy pozastaví jiné prostory bez zahození stavu. **Připravit** znamená pozastavené načtení bez vlivu na jiné prostory, není-li uvedena výjimka. **Zachovat** nepřepíná vlastníka a nemění běh jiných prostorů. Pozice je vždy na ose daného souboru podle §8.3. Znaky ? označují konkrétní volbu nad rámec celkového schválení tabulky.

| Místo a akce | Dnes a cíl | Navrhovaný cíl | Potřebná data | Start a vliv / otevřené |
|---|---|---|---|---|
| Index, skladba/zkouška, filtr, hledání, titulek, Najít ve zkoušce, Přehled | Navigace, může přestavět karty (I:895–902,937,1054–1082) | Žádný | Kolekce, případně id pro zvýraznění | Zachovat všechny |
| Karta, rozbalení/sbalení | Metadata, při skrytí může dál hrát (I:492–511,847–857) | Žádný | id řádku | Zachovat, nevyžadovat audio |
| Karta vlastní nahrávky, Play | A, celý soubor (I:549–558) | Malý | recording_id + verze | Start |
| Skladba, připojený úsek ze zkoušky | A s párem A/B, jinak bez omezení (I:830,873–881) | Malý | play_id, originál, A/B | Start. ? U pojmenovaného originálu zachovat originál i při existenci klipu |
| Zkouška, samostatný klip | A od 0 | Malý | play_id, klip a jeho file | Start |
| Karta, Play/Pauza, seek, mute/hlasitost podle hostitele | A:170–198, globální stopLoop i při seeku | Malý | Současná relace, relativní čas | Start jen při Play, jinak zachovat |
| Vlastní Otevřít v editoru | L, čas z karty (I:551–554) | Looper | Verze, aktuální čas nebo 0 | Připravit, i pro stejné id pozastavit |
| Propojené Otevřít v editoru | L od A nebo 0, bez B a aktuálního posunu (I:886–893) | Looper | Skutečný zdroj, A/B, kurzor téže položky | Připravit. ? Zdroj při neaktivní položce |
| Malý, výslovné Odeslat do Looperu | Jednotná akce chybí, dílčí cesty výše | Looper | Úplný požadavek §8.3 | Připravit. ? Doporučena pauza odesílatele |
| Karta vícestopy, otevřít | M, dnes zároveň zavře L (I:559–562) | Mixér | recording_id, sada, případně čas | Připravit. Looper zachovat |
| Zkouška, Edit časových značek | L včetně režimu bez audia (I:1234–1239) | Looper nebo ruční editor | recording_id, dostupnost, práva | Připravit. ? Ruční editaci bez audia oddělit od L |
| Záhlaví Looperu, Play/Pauza | L:455–460 | Looper | Živá relace | Start / vlastní pauza |
| Looper, začátek, ±5 s, slider, vlna, marker, klávesy osy | Seek, případně výběr (L:351,461–483) | Looper | Absolutní čas, výřez, značka | Zachovat běh, měnit pouze vlastní opakování |
| Looper, zoom, přetažení, volba křivky, slideru a Úseků, hlasitost | L:368–385,466–501 | Looper | Výřez, volba, úroveň | Zachovat |
| Looper, opakovat celé | Přepne audio.loop, zruší hlídání rozsahu | Looper | Příznak | Zachovat, bez startu |
| Značky L/M, klik na čas | Od času dále v adaptéru, bez B (`vz2-timestamps.js:325–332`) | Příslušný Looper / Mixér | recording_id, čas | Start. Popisek rozlišit od přehrání úseku |
| Značky, Smyčka / vypnout | Playback přes adaptér L/M, stop ruší hlídání | Příslušný Looper / Mixér | id anotace, A/B, repeat | Start / jen vypnout opakování |
| Looper, kompaktní Úseky, výběr, dvojklik | Výběr/seek nebo jednorázový Playback (L:233–245) | Looper | Segment, hranice, souřadnice | Výběr zachovat, aktivace start |
| Editor značek, přehrát, krok, přizpůsobit pasáž, zadat časy | Adaptér příslušného hráče, vložený L používá jeho ovládání | Vlastník editoru | Adaptér, kurzor, koncept | Jen Play start. Ostatní bez cizích změn |
| Looper, Porovnat úseky | Otevře plochu, sbalí L (I:1070–1076) | Výběr Úseků | recording_id a segment_id | Zachovat, bez přenosu běhu |
| Mixér, Play/Pauza a restart | M:1171–1250, restart i z pauzy zahraje | Mixér jako celek | Sada a offset | Start / pauza. ? Zachovat start po restartu |
| Mixér, ±5 s, seek, konec tažení | Přeplánuje běžící sadu (M:1217–1235,1503–1525) | Mixér | Offset a dosud platný běh | Zachovat, žádný návrat po ztrátě vlastnictví |
| Mixér, mute/solo, fader/master, potvrdit částečný mix | Změní úrovně, případně dokončí přípravu | Mixér | Vybrané stopy a nastavení | Bez převzetí přehrávání |
| Nahrávky či nový seznam, řádek/Poslechnout | Q s jednou položkou, i klip nebo otevřený originál | Malý | Akce play z aktuálního detailu | Start, bez automatického dalšího řádku |
| Nahrávky / Matice, Otevřít v Úsecích | `useky.php`, z Nahrávek segment recording, z Matice t + id začátku (ř. 101–103 / 102–106 příslušné stránky) | Výběr Úseků v hostiteli | Originál, čas a typované id segmentu | Připravit, Looper beze změny |
| Nahrávky, přidat do playlistu / otevřít detail / držet / stáhnout | Store, detail nebo D | Žádný | Povolená akce, identita, revize playlistu, rozsah download | Zachovat, nepřepnout zdroj právě hrajícího média bez kontroly |
| Playlisty, otevřít playlist, sdílený odkaz, změna výběru | Hlavní Q připraví první dostupnou položku | Malý, fronta | playlist_id a verze snímku | Připravit. ? Zda pouze procházet do prvního Play |
| Playlisty, Play/Pauza nebo řádek | Toggle nebo select(index,true) | Malý, fronta | Snímek, index a vyřešená verze | Start / vlastní pauza |
| Playlisty, předchozí/další, ±10 s, táhlo | Q zachová záměr, seek relativní | Malý, fronta | Směr, index nebo čas | Pokračovat pouze při platném běhu |
| Konec položky / nedostupná položka / konec fronty | Q:40–54,64–102 automaticky další nebo ended/error | Malý, stejná fronta | Pořadí, stav dostupnosti, platný příkaz | Pokračovat jen v aktivní frontě. Po konci ticho |
| Editor playlistu, hlavní akce / náhled / zavřít | Přidání bez hraní, náhled v druhé Q pauzuje hlavní, zavření náhled ruší | Malý s uloženou pozicí fronty | play_id nebo recording_id, play vs add_to_playlist | Start jen Poslechnout, ruční návrat |
| Úseky, výběr záznamu, bod osy, odkaz, změna řádku | Lokální výběr, metadata, případně seek (`vz2-segments.js:196–265,334–378`) | Kontext Úseků | Zdroj, verze, vybraný řádek | Připravit bez nahrazení Looperu nebo fronty pouhým výběrem |
| Úseky, Play od značky, dvojklik na úsek, opakovat, seek | #segments-audio, celý záznam od času nebo Playback s A/B, viz ř. 382–445,592–595 | Malý s adaptérem Úseků | Id, čas nebo A/B, repeat | Start, opakování jen s koncem. ? Chování po skrytí |
| Úseky, Otevřít v editoru / mixéru | URL se sestaví při výběru, nemusí obsahovat aktuální čas (ř. 354–358) | Looper / Mixér | Aktuální snímek při kliknutí | Připravit |
| Index Matice, detail, karta originálu / klipu, skočit na úsek | A s initialTime bez koncového limitu, skok na A bez play, vícestopa do M | Malý pro poslech, Mixér výslovně | Volba originál/klip, A/B nebo čas | Play start, skok zachovat. ? Ponechat vedle sebe poslech od A a jen A–B |
| Samostatná Matice, řádek / mix / zavření buňky | Q podle play, odkaz na M s časem, closeCell vyprázdní Q | Malý / Mixér | Ověřená buňka, play_id a zdroj, u sady id | Single start, mix připravit. ? V indexu nechat malý běžet po zavření buňky |
| Poslech, vstup, volba nahrávky / odchod | Pauza, vlastní single či M, při návratu možný přesun hrajícího audia do L | Pohled malého / Mixéru | Kontext, nahrávka, čas | Při výběru připravit, bez automatického předání L |
| Poslech, kapitola, Play, Pauza, ±10 s, seek, palce | Kapitola vybere, skočí a hraje, palce uloží čas | Aktuální malý / Mixér | Čas kapitoly nebo kurzor, recording_id | Kapitola a Play start, ostatní zachovat |
| Nejlepší zahrání, rozbalit/sbalit, Play/Pauza, seek | A nebo omezené M.loadPreview, zavření ruší | Malý nebo vícestopý náhled M | Výsledek `vz2_best_take_audio`, případně interval | Otevření poslechu start, zavření bez návratu. ? V indexu nesmí náhled přepsat pracovní mix |
| Live, řádek, chyba, vícestopa | A nebo odkaz na soubor / M | Lokální malý / Mixér | Soubor, volitelný rozsah, sada | Play start, odkaz do M připravit, externí kartu nelze řídit |
| Soubory, Otevřít, odkaz na čas z karty, Looperu či Mixéru | URL podle view, listen, time_ms, případně bez view (I:434–439,1088–1095, Poslech:416–423) | Dodržet výslovný cíl, bez view malý pro single | Ověřená nahrávka, režim a čas | Kopie odkazu zachovat, nové otevření připravit |
| Sbalit, fullscreen, zavřít, chyba, dohrání | Viditelnost nebo zánik hráče, různé lokální úklidy | Pouze oslovený prostor | Vlastník, verze, koncept | Sbalit zachovat, při konci/uzavření žádný automatický návrat |

## 10. Cílová architektura a životní cyklus (N)

### 10.1 Minimální řízení přehrávání

**Tři vlastníci stavu** — Looper, malý poslech a Mixér. Navigace má vlastní výběr. Hostitelé seznamů pouze vysílají požadavky. Sdílené mají být modely, ověřování zdrojů, dostupnost a uložená data značek. Vlastníky kurzoru, opakování, pracovní sady, fronty, rozpracované editace a hlasitosti zůstávají příslušné relace.

1. Registrovat každý prostor v dokumentu jednou s metodou pro pauzu a zrušení čekajícího spuštění. Koordinátor si pamatuje jen registrované ovladače, aktuálního vlastníka a pořadové číslo posledního požadavku. Zrušení registrace musí být bezpečné i při opakovaném volání.
2. Výslovný Play přidělí nové číslo, zneplatní staré pokusy, pozastaví ostatní **přes jejich adaptéry** a povolí spuštění žadatele. Dokončení síťového načtení samo o sobě nezíská přednost. Pouhé otevření, seek v pauze a vykreslení seznamu o právo hrát nežádají. Volání vyžadující gesto (zejména resume) zahájit v obsluze gesta.
3. Po resolveru, IndexedDB, metadatech, seeku, resume a před každým play/start ověřit vlastníka, číslo záměru a místní identitu zdroje. Při pozdním výsledku zahodit a uvolnit jen starý zdroj. Pozdní splnění play nesmí zastavit novější běh stejné instance. Při odmítnutí autoplay zobrazit ruční Play. Zachovat existující lokální serialy a aborty.
4. Pauza musí změnit i čekající záměr. U Q přes `pause()`, u M invalidovat čekání na resume i resumeAfterScrub, u L uspat kontrolu hranic bez zahození smyčky. Obnovu přes useBlob, jednorázový restart, smyčku a automatické další zahrání povolit jen se stále platným původním oprávněním. Při načítání další položky se vlastník nemění. Nepouštět zvlášť jednotlivé stopy.
5. Události pause/ended/error/destroy uvolní pouze odpovídající platnou relaci. Odlišit interní výměnu zdroje či pauzu při seeku od uživatelské pauzy. Žádný zásobník automatického návratu. Události nativního play a multitrack:play ponechat jako pojistku. Samy nesmějí udělit nové oprávnění ke startu. Odstranit postupně duplicitní pauzování z UI.
6. Vstup na stránku registruje hostitele, změna panelu mění viditelnost. Při opuštění nebo skutečném zrušení odhlásit odběry, abortovat, zrušit časovače a uvolnit zdroje. Při návratu přes pageshow po pagehide s persisted ověřit, že přehrávač i pohled odpovídají, bez samovolného startu. Mezi dokumenty by bylo třeba samostatné koordinace (§13).

### 10.2 Výkon a provozní rizika (K → O → N)

| Situace | Zjištění, riziko a doporučení |
|---|---|
| První index | I:1271,286–303,937–1003 načte katalog, vykreslí karty a obsah. I:422–432 dělá odběr a čtení zdroje i pro sbalené karty, A:139 přidává další sledování. Preload none neznamená nulové náklady IndexedDB. U zkoušky vznikne panel na nahrávku, každý provede load (`vz2-content.js:291–300`, `vz2-timestamps.js:393–418`). Store sdruží jen souběžné GET stejného id. M:355–396 čte seznam a detail, oba přes serverovou funkci znovu skládající katalog. Měřit počet dotazů, odložit detail a přípravu audia do akce. |
| Velké seznamy a filtry | Společný seznam sdílí sledování podle souboru, indexuje hledání, detail čte až na vyžádání. Projekce ale načte širší data než viditelná kolekce. Matice ukládá Promise projekce, `invalidatePlays` ji ruší. Nepřidávat nový GET celé projekce při každé klávese. Sloučit rychlé invalidace, zachovat cílené ověření před startem. |
| Skrytí a dlouhý běh | L:547 aktualizuje po 100 ms, Playback:30–43 po 25 ms, značky:420 po 500 ms, Poslech:425 po 200 ms, Q:84 po 25 ms u připravené položky. L kreslí i nehybnou viditelnou vlnu, `getState` mixu mapuje stopy. Při skrytí zastavit jen vizuální práci a po rozbalení přeměřit a překreslit. Zobrazení oddělit od vynucení hranic. |
| Přepínání médií | `closeLooper` odpojuje audio, odběry a podpanely, Q.release ruší interval i URL, M odpojí graf. A.mountFile.destroy je idempotentní. I:390,943 u vlastní karty uvolňuje zdroj a odběr, prvek mizí výměnou DOM bez stejného explicitního resetu src. Nepřebírat tento rozdíl do společné komponenty. |
| Posluchače a retenční riziko | Skripty indexu předpokládají jedinou inicializaci. Globální capture, resize, observer a časovače nemají vždy celostránkový destroy. Lokální cleanup existuje např. `vz2-timestamps.js:403–412`, `vz2-timestamp-controls.js:81–90`, `vz2-segments-panel.js:185`, `vz2-plays-list.js:595–605`. Neodebrané watch/markLocal se samy odstraní při další notifikaci po odpojení (D:102–118), do té doby mohou držet uzel. Mapy značek a úspěšných vln nemají zjevný limit. Trvalý únik nebyl prokázán. Testovat počty po opakovaných cyklech a používat explicitní odhlášení. |
| Pomalá síť | Křivka může selhat nezávisle na zvuku. Metadata nejsou canplay. Jednotný stav čekání, viditelná chyba a možnost opakovat i zrušit, bez opětovného startu jiné relace. Omezit přenosy pozdních výběrů. `vz2-timestamp-controls.js:263–268` může v samostatném editoru při chybějících peacích spustit celý decode i mimo Looper. |
| Dlouhé nahrávky a mobil | **O ·** Surové Float32 PCM ≈ sekundy × sample rate × kanály × 4 B. Hodina stereo při 48 kHz ≈ 1,29 GiB, osm desetiminutových stereo stop ≈ 1,72 GiB. Navíc Bloby, dočasné ArrayBuffery, dekodér a mezivýsledky. Pro běžný HTML stream to není odhad rezidentní paměti. `decodeWave` prochází všechny vzorky synchronně po decode, M může mít souběžné decode. Preferovat hotové peaky, omezit paralelní dekódování, informovat před drahou přípravou. Při nedostatku paměti nabídnout výslovné uvolnění mixu. Nikdy tiše nerušit cizí rozpracovanou relaci. |

## 11. Změna rychlosti — pouze studie

**K.** Nastavení tempa skladby není rychlost média. V auditovaném přehrávání není samostatné řízení rychlosti. `vz2-cache.js:37–51` již při přepnutí na Blob obnovuje playbackRate. Looper používá HTMLAudioElement (L:191–228), Mixér Web Audio (M:1080–1085,1143–1168). Důsledky se liší.

### 11.1 Doložená dostupnost API

Údaje z [MDN Browser Compatibility Data 8.1.13](https://www.npmjs.com/package/@mdn/browser-compat-data/v/8.1.13), načteno jako data z npm, pole `api.*.__compat.support.*.version_added`. Tabulka uvádí první uváděnou verzi bez prefixu. Nejde o garanci rozsahu rychlostí, kvality, automatického spuštění ani o výsledky testů těchto prohlížečů.

| API | Chrome | Edge | Firefox | Safari macOS | Chrome Android | Firefox Android | Safari iOS |
|---|---:|---:|---:|---:|---:|---:|---:|
| HTMLMediaElement.playbackRate | 3 | 12 | 20 | 3.1 | 18 | 20 | 3 |
| HTMLMediaElement.preservesPitch | 86 | 86 | 101 | 17.2 | 86 | 101 | 17.2 |
| AudioBufferSourceNode.playbackRate | 14 | 12 | 25 | 6 | 18 | 25 | 6 |
| AudioWorklet | 66 | 79 | 76 | 14.1 | 66 | 79 | 14.5 |

U staršího Safari data uvádějí také webkitPreservesPitch od 4, u iOS od 3.2. Android a iOS nejsou jednotná běhová prostředí. WebView, další mobilní prohlížeče, pozadí, úsporný režim a konkrétní kodeky z tabulky odvodit nelze. Odkazy k významu API — [HTML playbackRate](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/playbackRate), [preservesPitch](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preservesPitch), [rychlost bufferu](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/playbackRate), [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet).

### 11.2 Looper (N, O, T)

- **Nejmenší budoucí varianta** může nabídnout např. 0,75×, 1× a 1,25×. Ověřit přítomnost `playbackRate` a `preservesPitch`, nastavit zachování výšky a hodnotu přečíst zpět. Při nepodporované kombinaci jasně omezit funkci. Sledovat ratechange, obnovit po změně zdroje, tempo ukládat pouze v relaci. Není zapotřebí nová knihovna, plný decode ani Worklet.
- Čas audia, A/B, uložené značky, rozsah vlny a deep linky ponechat v čase původního média. Zpomalení na 0,75× prodlouží 30 s obsahu na přibližně 40 s. Nekorigovat currentTime podruhé násobením. Kurzor i křivka vycházejí ze zdrojového času, pro plynulost lze kreslit při skutečném hraní podle animace. Při 1,25× odpovídá 25 ms ideálního intervalu kontroly 31,25 ms obsahu, navíc zpoždění plánovače. Změřit smyčky včetně změny rychlosti těsně před koncem.
- Prohlížeč provádí časovou úpravu sám. Při zpomalení mohou být slyšitelné rozmazané nástupy, kolísání, kovové dozvuky a rozdíly u bicích a vícehlasů. CPU a spotřeba mohou stoupnout, aplikace nepotřebuje druhý celý PCM buffer. Platí také pro Blob offline. Výsledek závisí na implementaci, extrémním hodnotám a záporné rychlosti se vyhnout.
- **T ·** V Chromiu na skutečném elementu Looperu s testovacím tichým WAV byla přijata hodnota 0,75 a preservesPitch=true. Od okamžiku Play první krátké měření asi 0,668 s média za sekundu, po 600 ms rozběhu za další 3 s asi 0,748 s/s. Toto je zkouška časování při jedné rychlosti. **?** Ticho nedokládá zachování výšky ani poslechovou kvalitu.

### 11.3 Mixér (N, O)

- `AudioBufferSourceNode.playbackRate` mění rychlost i výšku. Všem stopám by bylo nutné současně přiřadit stejnou hodnotu při shodném startu. Pro konstantní rychlost počítat pozici jako offset + uplynulý čas kontextu × rychlost. Při změně nejprve určit pozici podle dosavadního tempa, pak přenastavit společný počátek a plán. Otestovat kratší stopy, délku preview, seek, pauzu, konec i značky. Dnešní `currentPosition` předpokládá 1×.
- Zachování výšky vyžaduje samostatné zpracování signálu. Možný experiment je společný časový procesor za stereo součtem přes AudioWorklet v bezpečném kontextu s prověřeným algoritmem, případně knihovnou/WASM. Tím lze omezit počet výpočtů oproti samostatným procesorům stop, ale přibude latence, zásobníky, řešení změn mixu, propláchnutí při seeku a převod slyšitelné pozice na čas zdroje. Worklet sám výšku nezachová. Nezávislé HTML elementy pro každou stopu by ohrozily synchronizaci.
- Offline musí být kromě zvuku k dispozici i případný modul a jeho závislosti. Ověřit licenci, latenci, CPU, spotřebu, výpadky na telefonu a stereo fázi. **Doporučení pro VZ2.7 je ponechat Mixér i Looper na 1×.** Případnou pozdější studii kvality začít jednou nahrávkou v Looperu. Funkci Mixéru plánovat samostatně.

## 12. Nálezy, důkazy a testovací plán

### 12.1 Co je chyba dnes a co teprve riziko

Vysoká závažnost znamená možnou ztrátu práce, porušení přístupu nebo nechtěný start, střední nesprávný výběr či omezení funkce, nízká náklady a údržbu. Uvedená priorita je odhad dopadu. Četnost nebyla měřena.

| Priorita | Kategorie a důkaz | Nález a podmínka ověření |
|---|---|---|
| Vysoká | Existující chyba, T, M:1183–1211 | Okamžitá pauza po Play v témže běhu JS nezabrání pozdějšímu startu. Musí platit poslední příkaz i před dokončením resume. |
| Vysoká | Existující mezera ochrany, K → O, L:153–163, I:299–301,654–656, Poslech:121 | Přímé zavření obejde canLeave a detach zruší vložený editor. Riziko ztráty rozepsaného obsahu při refreshi, náhradě či přechodu do Poslechu. Ověřit i probíhající POST. |
| Vysoká | Stávající chování v rozporu s cílem VZ2.7, K + T | L a M se vzájemně nahrazují. Poslech může předat hrající prvek. A a ostatní transporty ruší globální smyčku. Záměr VZ2.6 nelze označit celý za regresi. Viz §6. |
| Střední | Existující chyba izolace, K, I:336–351 | Odstranění nesouvisející přílohy také volá destroy Mixéru. Ověřit stav panelu, sady a značek po této mutaci. |
| Střední | Existující slabina identity, K → O, L:180–189, I:296–302 | Jiný hash pod stejným recording_id může při externí změně zůstat nerozpoznaný. Nové otevření nesmí znovu použít starou verzi. |
| Střední | Existující rozdíl cest, K | Propojené otevření ztrácí B a kurzor. Matice indexu nehlídá B. Seek v Úsecích ruší hlídání rozsahu a mimo něj může vybrat celou nahrávku (`vz2-segments.js:370–379`). Odlišit záměr „od“ a „jen úsek“. |
| Vysoká | Riziko integrace, O | Redukovaný queueItem vede k záměně play_id za recording_id nebo k přenesení času originálu do klipu. Vyžadovat §8.3 před nahrazením karet. |
| Vysoká | Riziko integrace, O | Použití D jako jediného resolveru by obcházelo rozhodnutí společného API. Cache nesmí obnovit zamítnutou verzi ani zpřístupnit cizí kontext. Viz §7. |
| Vysoká | Riziko integrace, O | Prosté vložení druhého hráče vedle capture handleru nezruší čekající Play, přechod playlistu ani useBlob. Riziko zpětného převzetí. Ověřit pořadí příkazů v §10. |
| Střední | Riziko integrace, O | Náhrada celého katalogu projekcí ztratí vícestopy, servisní položky, prázdné složky, přílohy nebo správu. Dvojí inicializace globálních skriptů ohrozí DOM a události. |
| Střední | Riziko výkonu, O | Současné držení plného mixu a generování vlny dlouhého souboru může vyčerpat paměť. Měřit na skutečném zařízení. |
| Nízká až střední | Údržba a provoz, K → O | Dvojí hlídání play, pozdní úklid sledování, neomezené mapy a zastaralé předpoklady testů. Neprokázán trvalý růst paměti. |

### 12.2 Duplicity a kandidáti na odstranění až po migraci

| Stav | Soubory a rozsah | Rozhodnutí (N) |
|---|---|---|
| Aktivní překryv | I:386–461 proti A:205–248, dále Q:27–129 | Sjednotit přípravu jednoho média, čas a úklid. Ponechat schopnosti Live, Srovnávače a ostatních hostitelů během přechodu. |
| Aktivní dvojí výběr | I:811–936, `vz2-history.js:112–147,196–217,267–295`, `vz2-segments.js:77–151,480–499` | Po ověření shody nahradit příslušné větve. Nemazat správu, výběr multitracku, detail vazeb, sdílené dialogy ani celý soubor historie. |
| Aktivní dvojí politika | A:31–40, L:249,457, M:1555–1572, Poslech:105–108, I:456–458,483–484 | Převést nejdřív všechny příkazy a doběhy na koordinátor. Teprve poté vypustit nadbytečné pauzy. |
| Podobné výpočty s odlišným účelem | I:670–731 a `vz2-timestamp-controls.js:125–151`, M:1627–1645 | Možné sdílení výpočtu peaků single. Zachovat postupný upload a potvrzení zápisu. Souhrn mixu je jiný algoritmus. |
| Pravděpodobně nevyužité ve stávajících hostitelích | Volby `actionRow/compactLooper` v A:58–105,187–193, části adaptéru I:440–460, `Vz2PlaylistStore.sources` ř. 22 | V provozních voláních nenalezeno příslušné použití těchto režimů nebo metody sources. Před odstraněním ověřit dynamické vstupy a testy. |
| Starší podmíněná cesta | M:725–754,1272–1290,1317–1340,1426 a dále | Při cachePrefix a D má přednost nová cesta. Starší download, ukládání a manifest mohou být potřeba pro jiné konfigurace a testy. Čtení manifestu při chybě metadat je stále dosažitelné. |
| Stále živé výjimky | `vz2-note-editor.js`, `vz2-segments.js:669–694`, `hrani.php`, `simple.php`, `nejlepsi.php` | Zachovat opravu osiřelých konců, palce, přímé odkazy a kompatibilní vstupy. Podobný název či slovo legacy neprokazuje nepotřebnost. |
| Historické zmínky | `_pomocne/docs/vz2/dependencies-audit-2026-10-03.md`, `legacy-retirement-2026-10-03.md` | WaveSurfer nemá zjištěný provozní soubor k odstranění. |

### 12.3 Provedené zkoušky (T)

Použity pouze izolované stránky s testovacími daty, zachycenými požadavky a samostatnými profily. Žádné spuštění aplikace na produkci, změna dat, migrace ani oprava kódu. Sady z `_pomocne/tests/` byly spuštěny přes Node s `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`. Původní běh v omezeném sandboxu nedokázal spustit Chromium. Níže jsou výsledky po spuštění prohlížeče v izolovaném testovacím režimu. **Pět z deseti původních sad prošlo celých.**

| Sada | Výsledek a meze důkazu |
|---|---|
| `vz2_waveform_cache.browser.test.js` | Prošla. Souběžné žádosti, abort odběratele, paměť, IndexedDB, výměna souboru, jedno dekódování existujícího zdroje. |
| `vz2_audio_sources.browser.test.js` | Prošla. Priorita místní kopie, velikost, verze a prostředí, líné načítání, chyby sítě/HTTP, abort a oddělení fronty ukládání. |
| `vz2_plays_list.browser.test.js` | Prošla. Filtry, varianty, klávesnice, práva, dostupnost, detaily, úklid. Jeden syntetický běh 2508 položek, při sbalení 0 řádků, po otevření 837, při hledání 1 shoda. Časy init/open/search zhruba 13,2/31/3,3 ms. Bez produkční sítě, nejde o výkonnostní limit. |
| `vz2_annotation_editor.browser.test.js` | Prošla. Přesný vstup, založení další značky, rodič pasáže, konflikt, zachování textu po výpadku, ovládání při různých rozměrech. |
| `multitrack_browser_smoke.test.js` | Prošla logika plánování, seeku, práce se stopami a cache nad testovacími náhradami AudioContext a idbKeyval (ř. 50–83). Sama nedokládá akustickou přesnost. |
| `vz2_shared_services.browser.test.js:57` | Neprošla. Očekává text „2/3 · neúplná“. Aktuální `vz2-downloads-panel.js:40–49` používá markLocal a D:143–155 poskytuje počet přes title/aria-label a data-partial. Neshoda očekávání, sama neprokazuje ztracené soubory. |
| `vz2_looper_drawer.browser.test.js:55–60` | Neprošla geometrie tlačítek ve výřezu. Ověřit mobilní zásuvku v plně vykresleném PHP. |
| `vz2_listening.browser.test.js:84`, `vz2_offline.browser.test.js:93`, `vz2_playback_variant.browser.test.js:84` | Původní zjednodušené HTML neobsahovalo všechny části vkládané pomocí PHP. Chyba inicializace Vz2Player/Vz2Layout nebo timeout. Výsledky po doplnění šablon mimo repozitář níže. |

**Doplňující běhy mimo repozitář.** V dočasných kopiích se do HTML načetly také části history a vnořené controls pro segments a overview (`index.php:177,243–251,281`). Aplikační soubory a očekávání testů zůstaly stejné. Tyto běhy se nezapočítávají jako úspěšně dokončené sady.

- Poslech ověřil předání stejného elementu, pozice a stavu play/pause do Looperu a také místní přehrání propojeného intervalu a uvolnění URL při navigaci. Poté timeout při hledání `#history-matrix .history-count`.
- Varianta přehrávání ověřila zoom, gesta, seek, smyčku, živou aktualizaci značek a segmentů bez nového audia. Poté nevyšla geometrie zásuvky při šířce 320 px (původní ř. 286). Spolu s druhou sadou je to důvod k prioritní kontrole mobilního rozložení. Příčina v CSS nebyla potvrzena.
- Offline test po ready nezískal očekávané peaky v IndexedDB (původní ř. 146–150). **O ·** Stav ready média a dokončení nezávislé práce s křivkou nejsou totožné. Ověřit samostatně okamžik dokončení zápisu a formát testovací odpovědi. Příčina neuzavřena.

**Vlastní izolované scénáře** vycházely ze syntetického katalogu a WAV v `vz2_listening.browser.test.js:16–68`, 40 s, mono, 8 kHz, simulované HTTP Range, s povoleným autoplay pro test. Testován skutečný HTML element, IndexedDB a v prvním scénáři skutečné Web Audio Chromia. Tyto scénáře jsou popsány pro zopakování, do projektu nebyly přidány nové testovací skripty.

1. Otevření `view=looper&recording_id=11&time_ms=5000` otevřelo pozastavený Looper na 5 s. Po přehrání, pauze, zapnutí celé smyčky, přiblížení, sbalení a přechodu do skladeb zůstal tentýž připojený element, id 11, loop=true, collapsed=true a pozice kolem 5,70 s. `Vz2App.openRecording(21,0)` připravilo dvě stopy a starý element odpojilo.
2. U připravené sady postup `p = MultitrackApp.play()`, ihned `MultitrackApp.pause()`, poté čekání na p vedl k playing=true. Následná běžná pauza za běhu udržela 0,373 s i po dalších 200 ms, po ručním pokračování a další pauze 0,738 s.
3. Q se dvěma intervaly a resolverem zdrženým o 100 ms. `select(0,true)` a okamžitá `pause()` skončily v ready, paused=true, čas média 2 s. Ruční Play rozsahu 2,0–2,6 s přešlo na index 1. Na druhé položce odečteno relativně 0,161 s a absolutně 2,161 s. Netestuje se zde databázová verze playlistu.
4. Stejná verze uložená přes D, dvě nezávislé URL, uvolnění první, čtení druhé. Dále simulované síťové chyby před a po HTTP 403 pro stejné id/verzi/kontext (§7). Test rychlosti viz §11.

**Neověřené oblasti ·** skutečné PHP/SQL, hosting, produkční autorizace, síťová omezení skutečného mobilu, poslech hudby, dlouhodobý profil heapu, chování při zamykání zařízení, další prohlížeče a skutečná přesnost synchronizace na výstupu. Změna rychlosti Mixéru nebyla zkoušena.

### 12.4 Potřebné ověření před a během implementace (N)

Testovat nad izolovanou databází a syntetickými soubory. Nejprve zopakovat neúspěšné scénáře nad plným PHP vykreslením. Pro transport použít zvuk s jednoznačně časovanými impulzy a více stopami. Při hodnocení hranic rozlišovat dobu zjištěnou z API a skutečný okamžik na zvukovém výstupu.

| Priorita a scénář | Kritérium přijetí |
|---|---|
| P0, nezávislost | Otevřít L, zvolit pohled, zoom, pozici, rozsah, rozepsat poznámku. Postupně změnit skladbu, zkoušku, filtry, panely, Matici, Úseky, playlist, Poslech, Přehled, Nápady, otevřít M, obnovit data a použít Zpět. Zachovat identitu verze, koncept, výběr, hlasitost a výřez. Žádné samovolné nahrazení, při cizím Play pouze pauza. |
| P0, souběh | Všechny uspořádané dvojice L/malý/M, také opakovaný Play, okamžitá pauza, konec tažení, rychlé A→B→A, zpožděný load/resolve/resume, zamítnutí autoplay, useBlob, smyčka na hranici, přechod playlistu, destroy a nové připojení. Po každé sekvenci nejvýše jeden aktivní prostor. Po ukončení ticho. Ověřit i překryv na výstupu. |
| P0, ochrana práce | Čistý/změněný formulář, neplatný čas, vnořený text, oprava konce, nový konec, rychlá poznámka, mazání vazby, pomalý POST, 409, ztracená odpověď, refresh a odhlášení. Bez dvojího dialogu, ztráty nebo dvojitého zápisu. Ověřit i nezávislý koncept Mapy a playlistu. |
| P0, identita a přístup | Oba zdroje, jen klip, jen originál, žádný, změna preferovaného zdroje před kliknutím, jiný hash pod stejným id, nedostupná stopa, archiv, výměna uživatele a prostředí. Simulovat síťovou chybu, 401/403/404/409/410/5xx, změnu práv, odpojení po odmítnutí, reconnect. Nikdy automaticky nepřehrát odvolanou verzi. |
| P0, přenos | A=120 s, B=155 s, kurzor +7,25 s, přesné A a B, pozice za koncem, null konec, zkrácený soubor, neshodný střih, neznámá délka, přenos na stejnou relaci za běhu. Výsledná osa, zdroj, verze i hranice odpovídají §8.3, Looper stojí. Ověřit zachování stavu po zrušení. |
| P1, playlist a jednotlivé pohledy | Prázdný, s nedostupnými, poslední prvek, přechod po ztrátě vlastnictví, editace živého snímku, náhled a návrat, chybějící konec. Zvlášť každá samostatná stránka a integrovaná varianta, stejná pravidla a správné příkazy. |
| P1, Mixér | Stejně časované impulzy, nestejné délky, různé sample rates, dílčí selhání, odpojení, resume, nový výběr, změna souboru, nesouvisející příloha. Měřit rozptyl startů a drift, zkontrolovat mute, solo, master, offset a paměť po ukončení. |
| P1, katalog a UI | Prázdná složka, záznam bez audia, vlastní i cizí záznam, přiřazený klip a čistá/smíšená vícestopa. Ověřit všechny správní akce a jejich zamítnutí, texty, akordy, Mapu, diskuse, barvy, sdílené odkazy a návrat fokusu. Klávesnice, 320/390 px, otočení, softwarová klávesnice, tablet a desktop, obě témata. |
| P1, dlouhé použití | Opakovaně připojit a zrušit seznamy, vystřídat 100 zdrojů, sledovat počet elementů, volání API, načtených bajtů, URL/release, watcherů, intervalů, dekódování, odpojených uzlů a trend paměti po úklidu. Dlouhé audio na pomalé síti, plná/nepřístupná DB, odstranění kopie při dvou odběrech, návrat z cache historie. |
| Samostatná studie | Chrome, Edge, Firefox, Safari, fyzický Android a iOS. Tón známé frekvence, hudba a impulzy, síť i Blob, několik rychlostí. Posoudit výšku, artefakty, chybu smyčky, CPU, spotřebu a kurzor. U mixu zvlášť souběh stop. Mimo přejímku VZ2.7. |

## 13. Rozhodnutí a pořadí dalších etap

### 13.1 Co potřebuje schválení

1. **Rozsah výhradního přehrávání.** Doporučuji povinné řízení uvnitř jednoho dokumentu včetně všech vložených náhledů. Má se týkat i současně otevřených samostatných karet? Pokud ano, doplnit protokol mezi kartami, řešit souběžný start, zavření a uspání. Dosavadní kanál cache k tomu neslouží.
2. **Umístění a výchozí akce.** Ponechat polohu panelů, volit viditelný Looper/Mixér v dnešním rámu, běžný poslech v trvalé malé liště. Potvrdit volbu řádku, zpětnou kompatibilitu odkazů, restart M a které akce mají připravit bez startu (§9).
3. **Výstřižek a originál.** Výchozí předání právě slyšené verze. Samostatná volba otevřít originál. Má být možný přibližný přenos při neověřeném střihu? Doporučuji nedělat jej automaticky. Rozhodnout, zda hranice pouze vyznačit, nebo po pozdějším Play omezit poslech na ně.
4. **Pauza při předání a návrat.** Cílový Looper vždy pozastaven. Doporučuji zastavit postup odesílajícího malého hráče a zachovat jeho kurzor. Potvrdit chování při zavření buňky Matice, opuštění Úseků, náhledu uprostřed playlistu a výstupu z Poslechu.
5. **Koncepty a upravená data.** Potvrdit pravidla §3.3, případné uchování rozepsané práce po reloadu a postup při smazání zdroje. Doporučuji bez dotazu jen pokud se neztratí změny. Serverově uložený neúplný úsek sám dialog nevyžaduje.
6. **Offline a účty.** Vymezit požadavek na studený offline start, ověření po návratu sítě a nakládání s již drženými soubory po změně účtu. Zachovat minimálně dnešní omezení jednotlivých cest, nepovolit odmítnutý zdroj z cache.
7. **Více stop.** Má Srovnávač v budoucím indexu nabízet i dočasný náhled jiné sady? Do vyřešení paměti a ochrany mixu ponechat tento náhled na samostatné stránce. V indexu změnit sadu pouze výslovně.

### 13.2 Doporučený sled dodávek (N)

| Etapa | Rozsah | Výstupní kontrola |
|---|---|---|
| 2 | Schválit chování, tabulku akcí a datový kontrakt. Stabilizovat izolované testovací šablony a zaznamenat výchozí chování. | Oddělené chyby testů a aplikace, opakovatelné scénáře P0. |
| 3 | Oddělit životnost L a M od zobrazení a navigace, ochranu konceptů, místní výběr a smyčky. Zajistit společné řízení Play včetně poslechu, asynchronních doběhů a pauzy M. | Otevření a spuštění jednoho prostoru neruší práci jiného, poslední příkaz vítězí. |
| 4 | Společný malý transport, fronta a hostitelské adaptéry, bezpečné ověření verze, předání času do L a měření sdílení lokální kopie. | Projdou hranice, změna varianty, výpadek, přenos a fronty. |
| 5 | Zapojit společný seznam do Nahrávek indexu v dnešním panelu, zachovat správu, kontext kolekce a přímé odkazy. | Shoda funkcí a oprávnění s katalogem včetně multitracků, příloh a chybějících dat. |
| 6 | Postupně připojit společnou buňku Matice, výběr Úseků, práci s Playlisty a mobilní Poslech. Po každém kroku testovat též samostatnou stránku. | Zachování práce při přechodu mezi všemi pohledy, shoda zdrojů a akcí. |
| 7 | Odstranit pouze nahrazené větve po kontrole všech spotřebitelů. Ověřit výkon, přístupnost, kompatibilní odkazy, nápovědu a regresní sady. | Žádná ztracená funkce, jediný vlastník přehrávání, doložené chování na cílových zařízeních. |

**Závěr.** Převzít model a seznam zahrání, serverová pravidla zdrojů, paletu, časovou osu, přehrávání přes HTML audio a synchronizační jádro Mixéru. Upravit vlastnictví stavu, integraci hostitelů, ochranu konceptů a chování při opožděných událostech. Nově vymezit společný požadavek na přehrání, předání zdroje s časem a koordinaci tří prostorů. Revize končí tímto podkladem. Implementace ani změna rychlosti nebyly zahájeny.
