# VZ2.7 · Balík následných úprav č. 2

Výchozí commit `d11660a` zahrnuje [první balík](vz2.7-upravy-1.md). Změny nevyžadují migraci databáze. Nasazení na Alfu není součástí balíku.

## Ovládání

11. **Přihlášení.** Volba Přihlásit zachová trvalé přihlášení. Přihlásit jednorázově platí jen pro relaci. Kde trvalé přihlášení není dostupné, zůstává jediná jednorázová volba. Popis cookies je v nápovědě.
12. **Řádek playlistu.** Sdílení je vedle šipky editoru. Dlouhé názvy se zkracují podle dostupné šířky.
13. **Sdílení.** Tlačítka mají průhledné pozadí a nemají rámeček. Klikací plocha samostatné ikony je 34 px, v řádku nahrávky 32 px.
14. **Poslech playlistu.** Pod přehrávačem je stále otevřená fronta bez souhrnu. Šipka u přehrávané položky předává editoru aktuální čas. U jiné položky začne editor na začátku souboru nebo vymezeného úseku. Úspěšné předání pozastaví přehrávání.
15. **Výběr playlistu.** V bočním panelu začíná seznam bez nadpisu. Mobilní dialog zachovává zavírací tlačítko.
16. **Hledání.** Lupa otevře pole a přesune do něj kurzor. Další stisk lupy nebo Escape v poli hledání zavře. Aktivní dotaz zůstane zachovaný a lupa barevně zvýrazněná. Filtr zrušíš vymazáním dotazu. V úzkém prostoru seznamu zahrání se místo pro pole uvolní pouze po otevření.
17. **Zkoušky.** Model nemá samostatné datum konání. Nová zkouška dostává nejvyšší `sort_order`. Výchozí pořadí odpovídá předvolbám posledních zkoušek podle `sort_order DESC, id DESC`. Ruční řazení upravuje tuto posloupnost. Při ukládání ručního pořadí zkoušek se řada ID převrací zpět pro vzestupné číslování na serveru. Pořadí položek uloženého playlistu zůstává vlastní.
18. **Oprávnění.** Zamčená akce je vybledlá, má atribut `disabled` a překryvný zámeček. Zámek není samostatný cíl. Oprávnění se dál vyhodnocují na serveru. Ovládací prvky bez odpovídající akce, například editor u nedostupného audia, se nevytvářejí.
19. **Celé nahrávky.** Po rozbalení souboru lze rovnou sdílet a stahovat. Nabídka Další zůstává pro další operace správy. V Souborech se akce rozbalují přímo u položky.
20. **Zkoušky bez filtru skladeb.** Dřívější výběr skladeb se při konfiguraci seznamu zahodí. Hledání a filtr dostupnosti fungují dál. Ostatní seznamy s výběrem skladeb jej zachovávají.
21. **Akce nahrávky.** Ve Skladbách a Zkouškách rozhoduje šířka kontejneru seznamu. Od 360 px jsou akce vedle sebe. Do 359 px je otevřou tři tečky v jednom řádku. Nabídku zavře Escape nebo kliknutí mimo ni.

## Společné komponenty

- `Vz2Controls.permit` a `Vz2Controls.locked` nastavují stav tlačítek. Stejný skript obsluhuje zaměření a Escape v `details.search-disclosure`. Vzhled je v `css/themes.css`.
- `Vz2PlaysList` vytváří hledání, respektuje konfiguraci filtrů a ve dvou sekcích indexu používá `compactActions`. Obě šířky používají stejné ovládací prvky a obsluhu akcí.
- `vz2_playlist_view.php` a `vz2-playlist-workspace.js` obsluhují samostatnou stránku i index. Přenos do editoru využívá dosavadní kontrolu totožnosti zdroje.
- `vz2_collection_order()` určuje SQL pořadí kolekcí. Úseky používají existující porovnání `Vz2PlaysModel.newestRehearsal`.

## Dlouhý popisek skladby

U dlouhého popisku se při testu hlavičky s více panely schovalo tempo a takt. Text nyní využívá zbývající šířku. Změna viditelnosti tlačítka Zobrazit více se provede až v dalším snímku. Tím se předejde opakovanému měření v témže snímku, které u hosta vyvolalo chybu `ResizeObserver` a zastavilo odkrytí stránky.

## Ověření

Použity byly izolované databáze MariaDB, lokální PHP a Chromium s Playwrightem. Počty zahrnují i společné kontroly prostředí, proto se nesčítají.

| Úspěšná sada | Počet kontrol |
| --- | ---: |
| remember | 40 |
| playlists | 36 |
| playlist-plays | 23 |
| playlist-picker | 29 |
| index-recordings | 23 |
| recordings-page | 30 |
| plays-browser | 38 |
| file-browser | 21 |
| history | 28 |
| matrix-page | 33 |
| segments-picker | 39 |
| share | 32 |
| best-takes | 23 |
| song-details | 23 |
| content včetně integračních kontrol | 213 |

V indexu i na samostatných stránkách se ověřovaly přihlášení a relace, práva hosta, člena a správce, odmítnutí zakázaných zápisů, přehrávání, sdílené odkazy, editor, výchozí řazení, vyhledávání a zachování ostatních filtrů. Samostatný test seznamu kontroloval také 2 508 záznamů. Testy malého přehrávače zahrnovaly předání pozice editoru, výpadek sítě, offline přehrávání a zamítnutí serverem.

V Chromium se zkoušelo více panelů i maximalizace, rozměry tabletu 768 × 1024 a 1024 × 768, telefonu 390 × 844 a 844 × 390 a úzké okno 320 px. Test playlistu porovnal polohy položky, editoru a sdílení při šířkách okna 320, 390, 820 a 1280 px. Test nahrávek kontroloval počet ikon, výšku a přetečení při šířkách panelu 220, 335, 400 a 620 px.

Neproběhlo ověření na fyzických telefonech či tabletech, v Safari ani ve Firefoxu. Nebyly vyzkoušeny všechny kombinace práv, rozměrů a jednotlivých dialogů. Ověření odkazů neznamená odeslání do externí aplikace.

## Změněné soubory

- `_pomocne/docs/vz2/vz2.7-plan.md`
- `_pomocne/docs/vz2/vz2.7-upravy-2.md`
- `_pomocne/tests/remember.integration.js`
- `_pomocne/tests/vz2_best_takes.integration.js`
- `_pomocne/tests/vz2_content.browser.js`
- `_pomocne/tests/vz2_file_browser.integration.js`
- `_pomocne/tests/vz2_history.browser.js`
- `_pomocne/tests/vz2_history.integration.js`
- `_pomocne/tests/vz2_index_playlists.browser.test.js`
- `_pomocne/tests/vz2_index_recordings.browser.test.js`
- `_pomocne/tests/vz2_local_player.browser.test.js`
- `_pomocne/tests/vz2_looper_drawer.browser.test.js`
- `_pomocne/tests/vz2_matrix_cell.browser.test.js`
- `_pomocne/tests/vz2_matrix_page.browser.js`
- `_pomocne/tests/vz2_playlist_picker.browser.js`
- `_pomocne/tests/vz2_playlist_plays.browser.js`
- `_pomocne/tests/vz2_playlists.browser.js`
- `_pomocne/tests/vz2_plays_api.browser.js`
- `_pomocne/tests/vz2_plays_api_test.html`
- `_pomocne/tests/vz2_plays_list.browser.test.js`
- `_pomocne/tests/vz2_plays_preview.html`
- `_pomocne/tests/vz2_recordings.browser.js`
- `_pomocne/tests/vz2_recordings_page.browser.js`
- `_pomocne/tests/vz2_segments_picker.browser.js`
- `_pomocne/tests/vz2_song_details.browser.js`
- `_pomocne/tests/vz2_song_map.browser.js`
- `_pomocne/tests/vz2_workspaces.browser.test.js`
- `admin-help.php`
- `css/themes.css`
- `css/vz2-file-browser.css`
- `css/vz2-playlists.css`
- `css/vz2-plays-list.css`
- `css/vz2-segments.css`
- `css/vz2-timestamp-editor.css`
- `css/vz2-workspaces.css`
- `help/locales/cs.json`
- `index.php`
- `js/vz2-audio.js`
- `js/vz2-best-takes.js`
- `js/vz2-content.js`
- `js/vz2-controls.js`
- `js/vz2-file-browser.js`
- `js/vz2-history.js`
- `js/vz2-index-recordings.js`
- `js/vz2-matrix-cell.js`
- `js/vz2-playlist-workspace.js`
- `js/vz2-plays-list.js`
- `js/vz2-segments.js`
- `js/vz2-song-details.js`
- `js/vz2-song-map.js`
- `js/vz2-timestamps.js`
- `js/vz2.js`
- `matice.php`
- `nahravky.php`
- `php/inc/vz2_best_takes.php`
- `php/inc/vz2_catalog.php`
- `php/inc/vz2_core.php`
- `php/inc/vz2_file_browser.php`
- `php/inc/vz2_file_browser_view.php`
- `php/inc/vz2_overview.php`
- `php/inc/vz2_playlist_view.php`
- `php/inc/vz2_playlists.php`
- `php/loginbox4.php`
- `playlisty.php`
- `soubory.php`
- `srovnavac.php`
- `useky.php`
