# VZ2.7 · 12D.1 · Rozvržení a ergonomie zařízení

Aktualizace po kontrole 12D.4 · [navigace telefonu na šířku a velikost technických údajů](vz2.7-etapa-12d-4.md).

[Zadání a plán 12D](vz2.7-etapa-12d-plan.md) · [Hlavní plán](vz2.7-plan.md) · [Otevřené kontroly pro 12E](vz2.7-testovaci-plan.md#otevřené-kontroly-pro-12e)

**Schváleno podle náhledu** včetně úpravy pro telefon na šířku (`8bd56dd`). Praktické ověření G03 a G04 zůstává otevřené. Vlastník schválil zahájení [12D.2](vz2.7-etapa-12d-2.md).

Výchozí commit po opakovaném načtení vzdálené větve byl `fbc155ea7cc0ab1a22d56c8b4fb3a1912b56cfba`. Místní `work` bez upstreamu se shodovala s `origin/beta` (0/0). Součástí změny je i dříve připravený plán. Výsledný commit lze určit příkazem `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-12d-1.md`.

Bez nasazení, migrace, přístupu k provozním datům či úprav konfigurace. Alfa zůstává produkční. Na hostované Betě musí zůstat zakázaný zápis. Před praktickou kontrolou ověřit nasazenou verzi a hodnotu `VZ2_WRITES_ENABLED=false` podle [výjimek](../../vyjimky-nasazeni.md). Izolovaný test nedokládá nastavení hostingu.

## Korekce po vizuální kontrole · telefon na šířku

Vlastník upozornil na výšku záhlaví, tlačítek a filtrů v pravé části. Korekce navazuje na místní commit `476c737` po kontrole `origin/beta` na `fbc155e`. Jde stále o 12D.1.

| Telefon a motiv | Začátek první nahrávky před úpravou | Po úpravě | Uvolněná výška |
|---|---|---|---|
| 568 × 320, světlý | [281 px](12d-1/final-568.png) | [103 px](12d-1/compact-568.png) | 178 px |
| 844 × 390, tmavý | [240 px](12d-1/final-844.png) | [103 px](12d-1/compact-844.png) | 137 px |

Měřeno od horního okraje viewportu po horní okraj první položky stejné testovací zkoušky. Při 568 × 320 se původně nevešel ani jeden celý řádek, po korekci je vidět všech pět. Počet se bude lišit podle obsahu a aktivního přehrávače.

- Název skladby či zkoušky, sdílení, nápověda a akce panelu jsou v jednom řádku. Při šířce do 539 px se samostatný nadpis Nahrávky skryje vizuálně, panel si zachovává přístupný název. Vkládání souboru podle oprávnění má v tomto režimu ikonu s popiskem pro čtečku. Režim „Jen čtení“ je u účtu. Velikost hlavních ovladačů vpravo je 32–34 px na výšku.
- Druhá řádka přepíná Poslech a Soubory a správu. [Filtry a hledání](12d-1/compact-filters.png) rozbalí původní volby seskupení, výběr skladeb, dostupnost a hledání. Sbalení volby nemaže. Tlačítko zvýrazní aktivní filtr. Barva názvu celé nahrávky používá stávající proměnnou motivu `--color-recording-title`.
- Změny jsou v `index.php`, `js/vz2-layout.js`, `js/vz2-index-recordings.js`, `css/vz2-workspaces.css` a ve dvou kartičkách nápovědy. Ostatní snímky níže zachycují původní předání 12D.1. Pro telefon na šířku v Nahrávkách platí nová srovnání výše.
- Nový scénář `vz2_workspaces.browser.test.js --mobile-recordings` ověřil rozměry a počet viditelných řádků od 480 × 320 do 844 × 390, hledání, seskupení, dostupnost, klávesnici, správu, maximalizaci a zachování stavu při otočení. Při porovnání PNG pro 390 × 844 a 1024 × 768 se obraz nezměnil.
- Prošly také běhy pracovních prostorů bez přepínače a s `--touch-layout`, `--mobile-looper`, `--mobile-scroll` a `--desktop-panels`, testy `vz2_index_recordings.browser.test.js` a `vz2_index_readonly.test.js`, kontrola kompatibility a kartiček. Sto přepnutí nepřidalo žádné spuštění ani požadavek na audio. Test pouze pro čtení ověřil zamítnutí 27 zápisů a 3 požadavků s neplatným CSRF. Vše proběhlo s izolovanými daty. Na fyzickém telefonu zkontrolovat zejména dosah menších tlačítek, čitelnost delších názvů a ovládání hledání se softwarovou klávesnicí.

## Změny

- **G04** · `js/vz2-layout.js` rozlišuje hlavní ukazatel přes `pointer: coarse`. Bez hoveru připouští i `any-pointer: coarse` nebo `maxTouchPoints`. Přesný primární ukazatel s hoverem ponechá ovládání myší i na dotykovém notebooku. Žádné rozhodování podle User-Agent ani posledního kliknutí.
- Dotykový telefon má kratší stranu pod 600 CSS px. Na výšku používá původní nabídku, na šířku má levý sloupec o třetině šířky. Tablet má vlevo čtvrtinu šířky v obou orientacích. Rozsah sloupce je 190–350 px. Dva panely lze zapnout na tabletu na šířku od 704 px zbývající šířky. Užší plocha ukáže jeden. Okna ovládaná myší si zachovávají hranice 768 a 1200 px, v prostředním pásmu se panely vybírají společně v záhlaví pracovní plochy.
- **G03** · V bočním režimu je v levé části účet, Poslech, nabídka, šest sekcí ve třech sloupcích, společný výběr panelů a ovladače sekce. V nízkém okně se střed posouvá samostatně, sbalený Looper zůstává dole. U úzkého telefonu jsou čtyři volby obsahu jen se symboly a přístupnými názvy. Na užším tabletu mají také popisky ve dvou řadách. Vpravo se využije celá výška. Velmi nízká okna stále vyžadují posun uvnitř oblastí.
- Samostatné volby pro skladbu a zkoušku zůstávají uložené. Poslední zapnutý panel nelze vypnout. Třetí volba na tabletu nahradí déle nepoužitý panel. Při zúžení se zvýhodní poslední aktivní panel nebo maximalizovaný obsah. Otočení samo nepřepíše uloženou dvojici. Výběr na výšku se při návratu zahrne do dvojice.
- `index.php`, `css/vz2.css` a `css/vz2-workspaces.css` skládají původní prvky do mřížky podle `data-layout`, `data-touch`, `data-side` a `--rail-width`. Živý přehrávač nemění rodiče. Přepočet je sloučený přes `requestAnimationFrame`. Změna výšky při stejné šířce během psaní nepřepíná režim. Používají se bezpečné okraje, `viewport-fit=cover`, `--vz2-vh` a `--panel-control-size`.
- `js/vz2-player.js` rozbalí Looper v bočním režimu rovnou přes oba sloupce. Zmenšení nebo Escape obnoví obsah včetně případné předchozí maximalizace. Systémové Fullscreen API se nevyžaduje. Mixér zachovává samostatný režim. Vložené Playlisty v `js/vz2-playlist-workspace.js` reagují na společnou změnu rozvržení a lze je maximalizovat.
- V CSS nápovědy, Poslechu, Matice a Úseků používá výška společnou jednotku i ve starších prohlížečích. `admin-help.php` načítá stejnou podporu pro náhled kartiček. V `help/locales/cs.json` se změnily tři texty o výběru a Looperu.
- Nové ikony, typografie, návratová tlačítka, jemné korekce, seskupování, hlášení i tlumení barev zdroje v obou motivech zůstávají v příslušných dalších krocích.

## Snímky pro porovnání

Chromium 151.0.7922.173 na Linuxu, Playwright, lokální testovací stránka se syntetickými daty a vypnutým zápisem. Záběry vycházejí ze stejné zkoušky na výchozím a výsledném kódu. Statická šablona nahrazuje PHP a nemusí přesně napodobit každé oprávnění. Tabler se při snímkování načítal z místní kopie. Rozměry jsou v CSS px.

| Ovládání a motiv | Výchozí stav | 12D.1 |
|---|---|---|
| Telefon na výšku, tmavý | [390 × 844](12d-1/old-390.png) | [390 × 844](12d-1/final-390.png) |
| Nízký telefon na šířku, světlý | [568 × 320](12d-1/old-568.png) | [568 × 320](12d-1/final-568.png) |
| Telefon na šířku, tmavý | [844 × 390](12d-1/old-844.png) | [844 × 390](12d-1/final-844.png) |
| Tablet na výšku, světlý | [768 × 1024](12d-1/old-768.png) | [768 × 1024](12d-1/final-768.png) |
| Tablet na šířku, tmavý | [1024 × 768](12d-1/old-1024.png) | [1024 × 768](12d-1/final-1024.png) |
| Velký tablet, tmavý | [1366 × 1024](12d-1/old-1366.png) | [1366 × 1024](12d-1/final-1366.png) |
| Myš, tmavý | [1440 × 900](12d-1/old-1440.png) | [1440 × 900](12d-1/final-1440.png) |

Další stavy v tmavém motivu s emulací dotyku

- 1024 × 768 · [Jeden panel](12d-1/final-single.png) · [Maximalizace](12d-1/final-max.png)
- 844 × 390 · [Looper s A/B](12d-1/final-looper.png) · [Po sbalení](12d-1/final-collapsed.png) · [Mixér](12d-1/final-mixer.png)
- 568 × 320 · [Looper](12d-1/final-small-looper.png) · [Po sbalení](12d-1/final-small-bar.png)
- 844 × 390 · [Matice](12d-1/final-history.png) · [Úseky](12d-1/final-segments.png) · [Přehled](12d-1/final-overview.png) · [Nápady](12d-1/final-ideas.png)

## Výsledky ověření

Testy běžely lokálně s Node 24.19.0, PHP CLI 8.4.27 a Chromiem. Prohlížečové testy indexu používají izolované odpovědi a testovací zvuk. Přehled úspěšných běhů v průběhu kroku

| Test v `_pomocne/tests/` | Výsledek |
|---|---|
| `vz2_workspaces.browser.test.js --desktop-panels` | Myš, jeden až čtyři panely, ochrana posledního, obě polohy Looperu, přehrávání od 767 do 1440 px včetně nízkého desktopu |
| `--touch-layout` | 320 × 568 až 1366 × 1024, přechod 599/600, počty panelů, stejné šířky, třetí volba, obnova dvojice, maximalizace, Escape a fokus, návrat z Mixéru, text a rozsah výběru Nápadů i při změně výšky |
| `--mobile-scroll` | Dotykové posuny v katalogu, Matici, Úsecích i Přehledu. Dosažena poslední položka, zachovány filtry |
| `--mobile-looper` | Audio pokračovalo se stejným prvkem, bez události pauzy a dalšího načtení. Hranice A/B a aktivace smyčky zůstaly zachované. Obnova z Looperu do maximalizovaných Nahrávek, značky i nabídka |
| `vz2_workspaces.browser.test.js` bez přepínače | Stávající pracovní prostory, úpravy, dlouhé názvy, odkazy, Mixér, Poslech a historie navigace |
| `vz2_index_recordings.browser.test.js`, `vz2_index_playlists.browser.test.js` | Změny vstupu a orientace během přehrávání, stejný zvukový prvek, maximalizace Playlistů. U Nahrávek 100 cyklů bez přidaného požadavku na zvuk či spuštění, počet posluchačů 428 → 424 |
| Další `vz2_*.browser.test.js` | Prošly boot, looper_drawer, listening, playback, playback_variant, local_player, note_editor, annotation_editor, segments, matrix_cell, offline a shared_services |
| `vz2_index_readonly.test.js`, `vz2_playlist_workspace.test.js`, `vz2_share.test.js` | Izolovaně zamítnuto 27 zápisů a 3 požadavky s chybným CSRF. Prošly také logika Playlistů a sdílení |
| `browser_compat.browser.test.js`, `_pomocne/tools/browser-compat/check.js` | Prošly nativní i náhradní funkce, syntaxe, sdílená jednotka výšky a začlenění podpory do stránek |
| PHP, JS, nápověda, Git | Syntaxe změněných souborů, `check_help.php` (91 kartiček, 20 souborů, bez chyb a upozornění), kontrola mezer |

### Selhání a omezení

- Na výchozím commitu i během práce staré mobilní scénáře očekávaly viditelný seznam uvnitř zavřeného detailu Úseků a automatické sbalení Looperu při běžné navigaci. Testy nyní otevírají hromadný výběr, ověřují současné měřítko a explicitní sbalení. Oba po úpravě prošly.
- Historický přepínač `--desktop-layout` zůstává neúspěšný. Na výchozím commitu čeká na přesný přístupný název nadpisu „Poslední vlak“. Další části předpokládají dřívější společný přehrávač s Mixérem a automatické sbalení. Původní scénář zůstává v repozitáři. Pro 12D.1 se použil samostatný `--desktop-panels` a základní sada pracovních prostorů. Nejde o potvrzení všech historických scénářů.
- Kontrola kompatibility nejprve odhalila přímé jednotky `dvh` a chybějící společnou podporu v náhledu kartiček. Po opravě prošla. Závislosti kontrolního nástroje byly dočasně načteny podle jeho zámku.
- Integrační běh s databázovými migracemi nebyl spuštěn. Změny selektorů v `vz2_layout.browser.js`, `vz2_ideas.browser.js` a `vz2_song_map.browser.js` prošly syntaktickou kontrolou. PHP 8.1.32 a MariaDB 11.4.12 v tomto běhu nebyly ověřeny.

## Praktická kontrola před přijetím

1. Na skutečném telefonu v obou motivech otočit během přehrávání i při pauze a načítání. Zkontrolovat výřezy, lišty prohlížeče, klávesnici, dosažitelnost poslední volby a čitelnost zkráceného názvu v levém sloupci. Při výšce 320 px se část seznamu vejde až po posunutí. Zkontrolovat nabídku a značky Looperu.
2. Na tabletu vybrat jeden panel, přidat druhý, použít třetí, otočit zpět a ověřit návrat k editoru a poloze obsahu. Zopakovat s rozepsaným textem, změnou hlasitosti, přiblíženou vlnou a průchodem aktivní smyčky přes B.
3. Na hybridu ověřit připojení myši, zvětšení a dělené okno. Prověřit přístupnost pomocí čtečky a klávesnice. Ověřit i Poslech, návrat z Mixéru, samostatné stránky a skutečné chování přehrávání u Matice a Úseků při otočení.
4. Safari a iOS zůstávají samostatným ověřením. Otevřené funkční testy z předchozích etap se přenášejí do 12E beze změny. Tato zpráva neuzavírá 12D ani nezahajuje 12E.
