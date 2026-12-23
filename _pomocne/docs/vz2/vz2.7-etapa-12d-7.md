# VZ2.7 · 12D.7 · Vizuální sjednocení

**Čeká na vizuální kontrolu.** [Plán](vz2.7-etapa-12d-plan.md) · [Předchozí krok](vz2.7-etapa-12d-6.md)

Před zahájením byla větev work čistá a po načtení origin/beta shodná (0/0) na `95ab06a0e6a12947fc28e2e9cd5ae97780475239`. Vlastník povolil pokračovat před praktickým hodnocením 12D.6.

## Co se změnilo

- Společné proměnné v css/themes.css dávají panelům a dialogům poloměr 10 px, ovladačům 5 px. Základní mezery jsou 4 a 8 px. Odsazení běžných dialogů se přizpůsobí šířce od 10 do 14 px.
- V záhlaví panelů mají běžné akce i ovládání zobrazení základ 30 px pro myš a 40 px pro dotyk. Nízký telefon na šířku má dál vlastní kompaktní ovládání. Funkční ikony v záhlaví mají 16 px. Ohraničení při ovládání klávesnicí je uvnitř tlačítek, aby se v panelu neořízlo. Nedostupné ovladače využívají barvu motivu bez dvojího ztlumení.
- Seznam nahrávek sdílí v obou motivech barvy vyhledávání, zaškrtnutí, seskupení, filtrů a nabídek. Lokální přehrávání zobrazuje na testovaném systému jednobarevnou značku ve skutečné barvě zdroje. Dříve se trojúhelník mohl vykreslit jako oranžové emoji. Písmo textů včetně technických údajů se nemění.
- Sjednocené rohy a odsazení používají také Playlisty, samostatné Nahrávky a nápověda. Zůstávají vlastní velikosti transportu Poslechu, editorů a telefonního výběru kolekce. Beze změny toku ovládání, přehrávačů, oprávnění a API. Obsah kartiček nevyžadoval úpravy.

## Tmavé náhledy s testovacími daty

![Skladby 844 × 390](12d-7/songs-844.png)

| Zařízení | Další snímky |
|---|---|
| Telefon na šířku | [Otevřené filtry](12d-7/filters-844.png) · [740 × 320](12d-7/songs-740.png) |
| Telefon na výšku | [390 × 844](12d-7/songs-390.png) · [Výběr skladby](12d-7/catalog-390.png) · [320 × 568](12d-7/songs-320.png) |
| Tablet | [768 × 1024](12d-7/songs-768.png) · [1024 × 768](12d-7/songs-1024.png) |
| Desktop | [1440 × 900](12d-7/songs-1440.png) · [Nápověda](12d-7/help-1440.png) |

V Chromiu vyšla pro tmavý i světlý motiv stejná výška záhlaví nahrávek. Na telefonu na šířku činila 37 px, na výšku 71 px, na tabletu 49 px a na desktopu 39 px. Při 844 × 390 začíná první nahrávka 103 px od horního okraje, stejně jako v [12D.6](12d-6/songs-844.png). Se zobrazenými filtry je to 144 px. V žádné ze sedmi velikostí stránka nepřetekla vodorovně.

## Automatizované ověření

- Prošly kontrola kompatibility JS a stránek, kontrola nápovědy (91 kartiček, 20 JSON souborů), git diff --check a vz2_index_readonly.test.js. U posledního testu první běh zablokovalo spuštění PHP v sandboxu, opakování s povoleným spuštěním prošlo.
- Prošel vz2_workspaces.browser.test.js bez přepínače a s přepínači --section-controls, --desktop-panels, --mobile-recordings, --touch-layout, --mobile-looper, --loop-adjust, --notices a novým --dialog-focus. Nový test ověřuje v obou motivech otevření vnořené nápovědy klávesnicí, její šířku, Escape a návrat fokusu.
- Prošly prohlížečové testy vz2_plays_list, vz2_local_player, vz2_segments, vz2_index_playlists, vz2_matrix_cell a vz2_offline. Test lokálního přehrávače nově porovnává vzhled vyhledávání mezi Nahrávkami a indexem v obou motivech a kontroluje zvýraznění výběru a fokusu.

### Původní neúspěšné scénáře před doplňkovou kontrolou

**Aktualizace** · Oba scénáře i starší --desktop-layout po opravě navigace a aktualizaci testů prošly. [Výsledky doplňkové kontroly](#doplňková-kontrola-12d7).

Oba skončily na stejném místě i v oddělené kopii výchozího commitu 95ab06a.

1. --card-help čeká na ovládání správy nahrávky 11 bez přepnutí ze seznamu Poslech. Po otevření Soubory a správa prošla cílená kontrola v obou motivech. Zbytek původního delšího scénáře včetně nápovědy Mixéru není tímto potvrzen.
2. --embedded-workspaces očekává automatické sbalení Looperu při přechodu do Úseků. V tomto scénáři zůstal rozbalený. Před změnou pravidel ověřit očekávání s vlastníkem a zopakovat průchod včetně kontinuity smyčky. Chování přehrávače se v 12D.7 neměnilo.

Testy proběhly izolovaně s náhradními daty. Praktický dotyk, Safari, iOS, skutečné účty, úplné ověření samostatných stránek a integrace PHP 8.1.32 s MariaDB 11.4.12 zůstávají otevřené. Bez nasazení, migrace a zápisu do uživatelských dat.

## Doplňková kontrola 12D.7

Před kontrolou byla větev work čistá a shodná s čerstvě načtenou origin/beta na `380cfb42f1679fc11a92ed3d8cc64f132e556d5d`. Kontrola zůstává součástí 12D.7. Níže uvedené výsledky nahrazují stav původních průchodů výše a záznam o --desktop-layout v [12D.1](vz2.7-etapa-12d-1.md).

### Úzké okno s myší

Na šířce 768 CSS px měla horní lišta šířku obsahu 954 px. Účet, Poslech a nabídka přesahovaly vpravo. V css/vz2-workspaces.css se při umístění hlavní navigace v horní liště od 768 do 1120 px skládají ikony o velikosti 28 px nad popisky. Na 1121 px jsou opět vedle sebe. Dlouhé jméno účtu se může zkrátit. Levý panel tabletu, sloupec telefonu a široký desktop zůstaly beze změny.

- [768 × 650](12d-7/mouse-768.png) · [1051 × 650](12d-7/mouse-1051.png) · [1121 × 650](12d-7/mouse-1121.png)
- Měření v tmavém motivu s testovacím jménem a načteným písmem Tabler ověřilo šířky 768, 800, 860, 900, 960, 1024, 1050, 1051, 1100, 1120, 1121 a 1199 px. Šířka obsahu lišty se vždy vešla do okna. Nové kontroly v --desktop-panels ověřují také jednotlivá tlačítka, obě strany zlomů a nepřerušené audio.

### Ověření v Chromiu

Testy v souboru `_pomocne/tests/vz2_workspaces.browser.test.js` používají izolované odpovědi. Změny testů vycházejí z oddělení přehrávačů v [etapě 4](vz2.7-etapa-4-zprava.md) a pravidel předání v [9B](vz2.7-etapa-9b-zprava.md). Změna aplikace se týká pouze CSS.

| Scénář | Ověřený výsledek |
|---|---|
| --card-help | Prošel. Zpřístupnění správy přes Soubory a správa, návrat fokusu, průchod nápovědou Looperu a samostatného Mixéru při aktivním přehrávání bez dalších audio požadavků. |
| --embedded-workspaces | Prošel. Změna sekce zachová rozbalený Looper, audio a smyčku. Sbalení je výslovný krok. Test rozbaluje hromadný výběr Úseků, volí soubor, kontroluje současné výchozí měřítko, práva testovacího editora a údaje odkazu. |
| Předání uvnitř --embedded-workspaces | Prošlo. Ověřen přenos právě přehrávané pozice a mezí 1–2 s, pozastavení po převzetí, druhá volba během čekání na audio a obnovení po načtení. Enter vybere přesně značku v 8 s, kliknutí myší vybírá čas podle souřadnice. |
| --desktop-layout | Prošel. Přístupný nadpis se sdílením, dokování Looperu, časové značky, překryvy a Matice. Staré předpoklady o společném přehrávači nahrazuje kontrola odděleného Mixéru včetně kanálů, ztlumení, trvání přehrávání při ovládání mixu a pauzy po návratu. |
| --desktop-panels, --touch-layout | Prošly. Zlomové šířky pro myš, rozvržení dotyku, maximalizace, volba panelů, návrat z Mixéru a zachování konceptu. |

Prošel i výchozí běh pracovních prostorů bez přepínače a opakovaný běh --embedded-workspaces. Prošly také kontrola kompatibility JS a stránek, kontrola 91 kartiček a izolovaný test zákazu zápisu (27 odmítnutých zápisů a 3 odmítnutí neplatného CSRF). Předchozí neúspěchy jsou zachované jako historie. Praktická přejímka a otevřené funkční testy pro 12E zůstávají na seznamu.
