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

### Dva neúspěšné scénáře

Oba skončily na stejném místě i v oddělené kopii výchozího commitu 95ab06a.

1. --card-help čeká na ovládání správy nahrávky 11 bez přepnutí ze seznamu Poslech. Po otevření Soubory a správa prošla cílená kontrola v obou motivech. Zbytek původního delšího scénáře včetně nápovědy Mixéru není tímto potvrzen.
2. --embedded-workspaces očekává automatické sbalení Looperu při přechodu do Úseků. V tomto scénáři zůstal rozbalený. Před změnou pravidel ověřit očekávání s vlastníkem a zopakovat průchod včetně kontinuity smyčky. Chování přehrávače se v 12D.7 neměnilo.

Testy proběhly izolovaně s náhradními daty. Praktický dotyk, Safari, iOS, skutečné účty, úplné ověření samostatných stránek a integrace PHP 8.1.32 s MariaDB 11.4.12 zůstávají otevřené. Bez nasazení, migrace a zápisu do uživatelských dat.
