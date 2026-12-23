# VZ2.7 · Fáze 26G · Seznamy nahrávek

Výchozí větev `work` měla čistý pracovní strom a odpovídala načtené `origin/beta` na `b2eb3901`. Výsledný commit této fáze vypíše z kořene repozitáře `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/bod26g/README.md`.

## Společná komponenta a upravené soubory

- `js/vz2-index-recordings.js` zapíná v komponentě `Vz2PlaysList` stávající volbu `grouped:false`. Ponechává `fixedView` pro pořadí podle skupin z API. Ve Skladbách jsou tak nejnovější zkoušky první, uvnitř zkoušky se pořadí položek nemění. Ve Zkouškách zůstává původní pořadí skladeb a zahrání. Komponenta zachová extrakci celých záznamů a umístění masterovaných verzí. Vícestopé nahrávky dál spravuje katalog.
- `js/vz2-plays-list.js` přijímá volitelný `badgeKind` pro typ štítku a `badgeAction(kind, id)` pro získání navigační funkce. Ve Skladbách vede tlačítko do zkoušky, ve Zkouškách do skladby. Navigace je k dispozici jen pro aktivní cíl odpovídajícího typu v katalogu. Chybějící vazby používají běžné texty „Bez zkoušky“ a „Nepřiřazeno“. Tlačítka pro přechod a detail jsou vedle sebe a podporují klávesnici. Samostatná stránka dál používá výchozí seskupení.
- `js/vz2.js` předává existující navigaci indexu včetně kontroly rozpracovaných změn a historie. Přechod zachová přístup k panelu nahrávek.
- `css/vz2-plays-list.css`, `css/themes.css` a `css/vz2-workspaces.css` sjednocují výšku, písmo, podklad, mezery a velikost tečky. Rozdíl mezi základním písmem indexu a samostatné stránky vyrovnává místní hodnota `--vz-spacing-unit` jen v seznamu indexu. Zůstává společné zkracování textů i přesun akcí do nabídky podle šířky.
- `help/locales/cs.json` popisuje přechody v obou směrech.

Bez změn databáze, dat, oprávnění nebo přehrávačů. Bez známých funkčních odchylek od zadání.

## Srovnání v Chromiu

Snímky zachycují běžné řádky v přirozené šířce příslušného panelu. Na desktopu je panel Zkoušek užší než panel Skladeb. Ikony, které se nevejdou, jsou pod třemi tečkami. Dlouhé názvy i popisky se po rozbalení detailu ukážou celé.

| Rozměr okna | Nahrávky | Skladby | Zkoušky |
| --- | --- | --- | --- |
| 390 × 900 | [Nahrávky](recordings-390.png) | [Skladby](song-390.png) | [Zkoušky](rehearsal-390.png) |
| 820 × 900 | [Nahrávky](recordings-820.png) | [Skladby](song-820.png) | [Zkoušky](rehearsal-820.png) |
| 1440 × 900 | [Nahrávky](recordings-1440.png) | [Skladby](song-1440.png) | [Zkoušky](rehearsal-1440.png) |

## Ověření

Následující testy v `_pomocne/tests/` prošly.

- `vz2_index_recordings.browser.test.js --compare` s novým `vz2_compare_lists.browser.js` kontroluje pořadí dvou zkoušek, přechody kliknutím a Enterem, nepřiřazenou položku, dlouhé texty, zámek, sdílení a offline dostupnost po přechodu. Samostatnou stránku vykresluje z šablony `nahravky.php` s testovací konfigurací a ověřuje její detail i přehrávání. Při stejné šířce porovnává řádek ve Skladbách s řádkem na stránce Nahrávky. Shodovala se výška 43 px, vodorovné pozice, velikosti písem a barvy sledovaných prvků. Snímky lze zopakovat nastavením `VZ2_SCREENSHOTS` na cílový adresář a `PHP_BIN` na PHP CLI.
- Běžný běh `vz2_index_recordings.browser.test.js` ověřil masterované verze, celý záznam, vícestopou položku, výstřižek, filtr, správu, oprávnění, historii, 100 přepnutí a katalog s více než 2 500 položkami.
- `vz2_workspaces.browser.test.js --mobile-recordings` ověřil filtry a otočení telefonu. Test nyní vyhledává správu celého záznamu podle tlačítka používaného od fáze 26D.
- `vz2_plays_list.browser.test.js`, `vz2_local_player.browser.test.js` a `vz2_index_playlists.browser.test.js` ověřily společnou komponentu, samostatné soubory, úseky, výstřižky, malý přehrávač, předání do Looperu a práci s playlisty.
- `vz2_offline.browser.test.js` a `vz2_share.test.js` ověřily offline přehrávání a pravidla odkazů. Prošla kontrola syntaxe změněných skriptů, českého JSON i `git diff --check`.

Testy používaly syntetický katalog, testovací zvuk a simulované rozměry v Chromiu. Fyzická zařízení, Safari a integrace s živou databází nebyly ověřeny. V databázovém scénáři `vz2_recordings.browser.js` se očekávání pořadí přesunulo z hlaviček na tlačítka zkoušek. Tento scénář se samostatně nespouštěl.

## Navazující oprava řazení ve Skladbách

Pořadí zdrojových souborů z API dříve převažovalo nad časem začátku. Ve Skladbách nyní společný seznam před spojením skupin seřadí zahrání každé zkoušky podle `range.start_ms` v originálu. Platí to i pro výstřižek přehrávaný ze samostatného souboru. Shodné časy zachovají pořadí z API a položky bez času následují za časovanými. Pořadí zkoušek, masterovaných verzí a seznamy ve Zkouškách a na stránce Nahrávky se nemění.

Test `vz2_index_recordings.browser.test.js --compare` před opravou reprodukoval výstřižek z času 0:00 druhého zdroje až za úsekem z 0:16 prvního zdroje. Po opravě prošel včetně kontroly původního pořadí ve Zkouškách. Prošel také `vz2_plays_list.browser.test.js`.
