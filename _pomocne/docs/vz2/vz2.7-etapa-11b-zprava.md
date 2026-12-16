# VZ2.7 · Etapa 11B · Jednotné sdílení

Výchozí commit větve `beta` byl `c3b08e8e8d1477b7b37d6249f8b1f401b9836d11`. Po načtení vzdálené větve se `HEAD`, `FETCH_HEAD` a upstream `origin/beta` shodovaly a pracovní strom byl čistý. Výsledný commit implementace, testů a závazné dokumentace je `a612b88d737197efc1c8dba7409a3ff791fc266d`. Následující commit přidává tuto zprávu. Jeho identitu vrátí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-11b-zprava.md`. [Revize 11A](vz2.7-etapa-11a-revize-sdileni.md) · [Specifikace](vz2.7-specifikace.md#schválená-rozhodnutí-etapy-11b) · [Akce přehrávačů](vz2.7-akce-prehravacu.md) · [Testovací plán](vz2.7-testovaci-plan.md)

## Architektura a formáty

`Vz2Share.encode` a `parse` používají společnou smlouvu povolených vstupů. `resolve` načítá oprávnění a ověřuje identitu cíle nad stávajícími API. `apply` předává pokyn stejnému hostiteli, používá jeho ochranu práce a ruší zastaralé požadavky. `present` poskytuje kontextové sdílení, kopii, označitelné pole a podle prohlížeče systémovou nabídku. Otevření odkazu je v pauze. Prostý vstup do Poslechu a návrat z něj nadále zachovávají existující přehrávání Looperu.

| Cíl verze 1 | Hostitel a údaje |
|---|---|
| `song`, `rehearsal` | Index, druh a ID kolekce. |
| `recording`, `play`, `time` | Index nebo Nahrávky, povolený pohled, ID nahrávky, souboru, verze a případně zahrání. `time_ms` je v absolutních ms na požadované ose, i když je kurzor malého přehrávače zobrazen relativně k začátku zahrání. Poslech používá `view=looper&listen=1`, celá nahrávka předává `time_ms=0`. |
| `range`, `loop`, `timestamp` | Looper v indexu, verze souboru a dvě hranice nebo ID značky. Rozsah a smyčka začínají na A, aktivaci obnovuje `loop`. |
| `playlist`, `playlist_item` | Index nebo `playlisty.php`, ID playlistu a konkrétního výskytu. Čas položky se předává v `item_time_ms` relativně k jejímu začátku spolu s identitou verze. |
| `cell` | Index nebo `matice.php`, ID skladby a zkoušky a případně stabilní ID zahrání. Skrytý cíl se dočasně zobrazí se zachováním filtru a orientace os. |
| `segments` | Index nebo `useky.php`, ID nahrávky, `segment_id=recording` či `t<ID>`, k časové variantě také verze souboru. |
| `mixer` | Mixér v indexu, ID nahrávky, `manifest_sha256` uspořádaných stop a případně čas sady. |

Nové sdílené odkazy mají `share_v=1`, `target` a otisk datasetu. Konfigurace volitelného cíle vyžaduje shodný dataset a verzi protokolu. Výchozí URL vychází z aktuální instalace a její cesty. Server ukládá ověřený cíl k časově omezenému tokenu formuláře v relaci. Chybné heslo zachová token, úspěch jej spotřebuje. Návrat omezuje povolená cesta i smlouva parametrů. Předaná ID a otisky prochází běžným ověřením přístupu. Offline se použije pouze stávající povolený snímek a odpovídající úplná lokální kopie.

Ověřená shoda fyzické verze umožňuje přesné použití časů na stejné ose. U odlišných verzí současná data neposkytují autoritativní mapu střihu. Hostitel může nabídnout povolený širší kontext nebo aktuálně dostupnou variantu, kterou otevře až výslovná volba uživatele s uvedením ztráty přesné pozice. Chybějící značka, zahrání nebo položka playlistu nepřejde tiše na jiný objekt.

Původní query indexu, historický Poslech `view=audio&listen=1`, `segment_id=recording` a `t<ID>`, samostatné Playlisty a Úseky a návrat na `srovnavac.php?song_id=N` zůstaly ve stávajících větvích. Historické odkazy bez času zachovávají dosavadní paměť hostitele. Přímá média, fragmenty `#t=`, stahování, exporty a fragment `live.php#song=N` používají původní trasu. Odkazy z Live a Srovnávače do Mixéru vystavují manifest. Přímé předání pracovní pozice do Looperu zůstává funkcí hostitele a koordinátoru. [Soupis historických tras z 11A](vz2.7-etapa-11a-revize-sdileni.md)

## Změněné soubory

- Smlouva, konfigurace a návrat po přihlášení v `js/vz2-share-contract.json`, `js/vz2-share.js`, `php/inc/vz2_share.php`, `config.vz2.php`, `php/loginbox4.php` a `index.php`.
- Index, Looper, Poslech a Mixér v `js/vz2.js`, `js/vz2-player.js`, `js/vz2-car-mode.js`, `js/multitrack.js`, `js/vz2-timestamp-editor.js`, `js/vz2-timestamp-playback.js` a `js/vz2-timestamps.js`.
- Nahrávky a lokální přehrávače v `nahravky.php`, `js/vz2-index-recordings.js`, `js/vz2-recordings-page.js` a `js/vz2-plays-list.js`. Matice a Úseky v `matice.php`, `useky.php`, `js/vz2-history.js`, `js/vz2-matrix-cell.js` a `js/vz2-segments.js`.
- Playlisty v `playlisty.php`, `js/vz2-index-playlists.js`, `js/vz2-playlist-workspace.js` a `js/vz2-playlist-queue.js`. Specializované výstupy a přihlášení v `php/hrani_data.php`, `php/inc/vz2_best_takes.php` a `srovnavac.php`.
- `help.php`, `help/locales/cs.json`, specifikace, plán, akce přehrávačů a testovací plán VZ2.7.
- V `_pomocne/tests/` přibyly `vz2_share.test.js` a `vz2_share.integration.js`. Změnily se `vz2_integration.test.js`, `auth_integration.php`, `hrani.integration.js`, `vz2_matrix_cell.browser.test.js`, `vz2_playlist_plays.browser.js`, `vz2_playlists.browser.js`, `vz2_recordings_page.browser.js` a `vz2_segments.browser.test.js`.

## Výsledky ověření

Linux, Node 24, PHP 8.4, Playwright a headless Chromium 151. HTTP integrace používala MariaDB 11.8.9 na `127.0.0.1:34584` s ověřeným datovým adresářem `/tmp/vz11db/data/` a dočasnými kopiemi aplikace, vlastními účty a syntetickými WAV. Po úklidu zůstaly pouze systémové databáze a instance byla zastavena. Regrese používají také simulovaná HTTP data, skutečný HTMLAudioElement a IndexedDB. Ověření proběhlo bez migrace aplikace, bez práce s produkčními daty či sdílenými médii Alfa/Beta a bez nasazení.

| Oblast | Výsledek |
|---|---|
| T11a.1 · historické trasy a přihlášení | Regrese `best-takes` 23/23, `recordings-page` 30/30, `segments-picker` 38/38, `playlists` 35/35, `hrani` 18/18 a soubory 21/21. Autentizace 167/167. Sada `share` ověřila kořen i reálnou trasu v podadresáři, dvě karty s různými cíli, chybné heslo, úplnou query a opakovaný pokus o použití spotřebovaného tokenu. |
| T11a.2 · smlouva a historie | Shoda PHP a JS pro všechny kombinace hostitele a typu, validní explicitní nula a zakázané kombinace. Skutečné otevření kolekcí, Looperu, Poslechu, Úseků, Nahrávek, Matice a Playlistů na jejich hostitelích. Matice odhalila cílovou buňku dočasně i při otočených osách, Playlisty obnovily přesný výskyt po přeuspořádání. Zpět, vpřed, obnova katalogu a nulový počet automatických `play` v testu. |
| T11b.1 · identita a čas | Ověřeno otevření na A, neaktivní rozsah, aktivní smyčka v pauze, výběr značky, chybějící úsek a položka playlistu, neshoda verze při stejném ID i manifestu, ruční nabídka dostupného cíle od začátku. Malý přehrávač obnovil čas na ose originálu a playlist relativní čas položky. Test existujícího převodu ověřuje posun 7 250 → 127 250 ms, obě hranice a odmítnutí převodu bez mapy či se změněnou verzí. Ruční alternativu výstřižku ověřila integrační sada. |
| T11b.2 · vstup, práva a síť | Kodek odmítl konfliktní duplicity, přetečení, záporné časy, cizí dataset, neznámou verzi, nesprávnou cestu a neodpovídající kombinace. `share` ověřil povolenou místní kopii při výpadku a odpojení po následném HTTP 403. `offline`, `local_player`, `audio_sources`, `shared_services`, `downloads_panel`, `recordings-page` pokryly existující autorizaci a lokální zdroje, včetně vypršení relace, neúplných kopií a kvóty. |
| T11b.3 · koncept, souběh a sdílení | `share` ověřil zachování konceptu po volbě Zůstat, pozdní odpověď katalogu, historii, zamítnutou schránku s ruční volbou a úspěšnou kopii během hry. Zrušení simulovaného systémového sdílení nezpůsobilo Play. Zkoušky `annotation_editor` a `looper_drawer` pokryly ochranu rozpracovaného editoru a konfliktní zápis. |
| T0, T3–T10 · relevantní regrese | Úspěšné prohlížečové běhy `local_player`, `index_playlists`, `index_recordings`, `matrix_cell`, `listening`, `offline`, `segments`, `looper_drawer`, `annotation_editor`, `timeline_gestures`, `shared_services`, `audio_sources`, `waveform_cache`, `plays_list`, `playback_variant`, `downloads_panel`. Integrační `matrix-page` prošla 33/33. Prošly jednotkové sady `multitrack_contract`, `vz2_playlist_live`, `vz2_playlist_workspace`, `vz2_segments` a `vz2_index_readonly`. Souběžné přehrávání a historické přípravky mají níže uvedené neúspěchy. |

Závěrečný běh integrační sady `share` prošel 32/32. Kontroly syntaxe JS, PHP lint, `git diff --check` a kartičková nápověda prošly. Kontrola nápovědy ověřila 91 kartiček ve 20 JSON souborech.

## Neúspěchy a stav sedmi evidovaných problémů

1. **Otevřeno** — `vz2_boot.browser.test.js` skončil na timeoutu při inicializaci. Přípravek hlásí chybějící části rozhraní a služby.
2. **Otevřeno** — `vz2_workspaces.browser.test.js` skončil na timeoutu při inicializaci. Jeho přípravek hlásí chybějící služby a obsahuje historický scénář samostatného Poslechu.
3. **Otevřeno** — `vz2_recordings.browser.js` čeká marně na `.recording-title` v `#recording-18`. Samostatná novější sada `recordings-page` má vlastní výsledek.
4. **Otevřeno** — `interrupted auto-next` se v jednom běhu `vz2_playback.browser.test.js` znovu projevil. Očekávaný druhý přehrávač zůstal v pauze, fronta po přerušení také. Jiný běh prošel.
5. **Otevřeno** — `IDB read cannot steal playback` se v úspěšném běhu této etapy neprojevil. Běh ukončený na bodu 4 se k němu nedostal.
6. **Vyřešeno v testu** — počáteční seznam obsahoval stejný počet položek jako následná předvolba, takže kontrola pokračovala před výměnou dat. Čekání nyní vyžaduje počet i očekávané ID zkoušky. `vz2_segments.browser.test.js` znovu prošel, stejně jako `segments-picker` 38/38.
7. **Vyřešeno v testu** — historické očekávání prázdného `currentSrc` zaměňovalo přípravu za spuštění. Test nyní ověřuje připojené audio v pauze přesně na 1 s a nulový počet událostí `play`. Následný stisk Play musí přehrávání skutečně zahájit. `recordings-page` prošla 30/30.

Samostatný statický `vz2_history_contract.test.js` selhal na požadavku, aby `index.php` přímo obsahoval markup `history-workspace`. Už výchozí commit načítá šablonu Matice přes PHP. Aktuální vykreslení pokryly `matrix-page` a `matrix_cell` v obou hostitelích.

Meziběhy odhalily předčasnou nabídku nahrávky v Poslechu, reset obnovené smyčky při přijetí značek, chybějící registraci resolveru playlistu a souběžnou přípravu historického playlistu při novém URL. Opravené scénáře pokrývá sada sdílení. Upravené kontrolní přípravky zároveň čtou skutečný řádek playlistu po přidání jeho sdílecího tlačítka, načítají chybějící soubory ve fixture přihlášení, poskytují mock sdílecích assetů Matice a ve zkoušce Live kontrolují jednotlivé hodnoty v URL i obsah manifestu. Raný běh Live čekal na historickou koncovku query, opakování prošlo po aktualizaci očekávání na smlouvu verze 1.

## Omezení přejímky

Každý podporovaný typ a hostitel je v testu smlouvy. Prohlížečová integrace pokrývá reprezentativní odkazy rodin a obou hostitelů. Kompletní kartézský průchod každé položky nabídky v kombinaci s každým hostitelem, rolí, přihlášením, historií a síťovou chybou nebyl odzkoušen. Přesná automatická náhrada mezi dvěma skutečně odlišnými fyzickými zdroji nemá v aktuálních datech ověřenou mapu. Automatická zkouška známého střihu proto cvičí stávající pomocnou funkci na umělé mapě.

Systémové sdílení, zamítnutí schránky a Media Session se zkoušely pomocí simulace API v Chromiu. Skutečná systémová nabídka, Safari na iOS, Android, zamčení telefonu, Bluetooth a autorádio zůstávají neprovedené. Přesměrování mezi skutečnými instalacemi Alfa/Beta se nezkoušelo. Praktická kontrola schválené etapy 9B na Betě zůstává odložena. [Výsledky 9B](vz2.7-etapa-9b-zprava.md) · [Otevřené body 10B](vz2.7-etapa-10b-zprava.md#neúspěšné-běhy-a-otevřené-body)

Testy lze spustit příkazem `VZ2_TEST_SUITE=share VZ2_TEST_BROWSER=playlists node _pomocne/tests/vz2_integration.test.js` s vlastním `VZ2_TEST_DB_PORT`, `PHP_BIN` a `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. Smlouvu obou runtimů ověřuje `PHP_BIN=/cesta/k/php node _pomocne/tests/vz2_share.test.js`.
