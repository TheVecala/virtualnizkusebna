# VZ2.7 · Bod 25 · Akce nahrávek

Výchozí větev `work` bez upstreamu měla čistý pracovní strom. Po načtení `origin/beta` byly obě větve na `20ab60b`. Zůstává členění a pořadí podle [bodů 22–24](../vz2.7-upravy-3.md).

Ve **Skladbách** používají společné ovládání přehrávatelné Masterované verze a zahrání ze zkoušek. Ve **Zkouškách** ho mají jednotlivé úseky. Horní zdrojový řádek dál otevírá správu přímo. Samostatné **Nahrávky** používají stejnou komponentu s vlastními akcemi. Kliknutí na název rozbalí detail, pokud je k dispozici. Play a barevná tečka zůstaly beze změny.

## Inventura a priority

| Priorita | Akce | Podmínky a význam |
| --- | --- | --- |
| 1 | Otevřít v Looperu | Předá aktuální zdroj s pozicí. Ikona vlny v rozích je společná pro seznamy, správu souborů, Playlisty, Matici a Úseky. |
| 2 | Přidat do playlistu | Podle existujícího pravidla pro výstřižek, uzavřený úsek nebo způsobilý soubor. Při zákazu zápisu zůstane zamčená. Samotný otevřený úsek bez výstřižku tuto možnost nemá. |
| 3 | Sdílet | Otevře výběr cíle a způsobu předání odkazu. |
| 4 | Soubory a správa | Otevře stávající dialog fyzické nahrávky v katalogu. Zachovává pravidla pro přístup, úpravy, přesun, řazení, nahrazení i odstranění. |
| 5 | Najít ve zkoušce | U skladby s dostupnou vazbou přejde k původní nahrávce ve zkoušce. |
| 6 | Podržet v zařízení | U uložené kopie v indexu se mění na Odebrat ze zařízení s potvrzením. Samostatná stránka podporuje uložení. |
| 7 | Stáhnout celý soubor | U výstřižku se stahuje jeho soubor a popisek je Stáhnout výstřižek. U úseku originálu se stahuje celý originál. |

Další volby jsou vždy v nabídce. **Správa výstřižku** patří k jinému připojenému souboru, **Otevřít ve skladbě** vede ze zkoušky k výstřižku. **Poslech** v indexu otevírá samostatný soubor nebo výstřižek. **Otevřít originál v editoru** předá místo výstřižku dostupný originál. Při zvolené alternativě zdroje zůstává možnost přehrát úsek originálu nebo výstřižek. **Otevřít v Úsecích** na stránce Nahrávky zachovává začátek úseku.

**Matice** v indexu i na samostatné stránce používá u jednostopých zahrání stejnou adaptivní nabídku. Popisek Looperu se v řádku skryje, v nabídce zůstane vedle ikony. Nabídka může přesáhnout spodní okraj krátkého dialogu. Detail se rozbalí názvem. Matice zachovává volbu zdroje, návrat na začátek úseku, sdílení zahrání a úpravu vazby. Ikona sdílení v záhlaví patří celé buňce.

Opravu ověřil test `vz2_matrix_cell.browser.test.js` v Chromium při 320 × 780, 390 × 844 a 844 × 390. U jediného úseku bez výstřižku kontroluje skryté popisky přímých akcí, viditelnost poslední volby přes okraj dialogu a zavření nabídky klávesou Escape. Snímky ukazují [Matici v indexu](matrix-index.png) a [samostatnou stránku](matrix-page.png).

Výběry v Playlistech a Úsecích používají kliknutí na řádek k výběru zdroje. Převzetí celé nabídky tam vyžaduje samostatné rozhodnutí o prioritách. Vícestopé nahrávky zachovávají Mixér.

## Komponenta a sdílení

`Vz2PlaysList` skládá akce pro kontext `recordings` s lokálním přehrávačem. Volající předá `menuActions` s názvem pravidla, volitelným klíčem pro ikonu a pořadí, popiskem, podmínkami viditelnosti a oprávnění a obsluhou. Model dodá data akce. Serverová pravidla `possible`, `permitted` a `allowed` zůstala zachována. Zakázanou volbu deaktivuje `Vz2Controls.permit`.

`adaptiveActions` měří řádek přes ResizeObserver. Od 410, 350 a 290 px vyhradí tři, dvě a jedno místo, pod 290 px žádné. Přesouvá původní tlačítka. Překryvná nabídka využívá popover, volí prostor nad nebo pod tlačítkem a při nedostatku výšky uvnitř roluje. Zavírá ji výběr, opětovné stisknutí, kliknutí mimo nebo Escape. Řádek má ikony 20 px, plochy 32 px a mezery 2 px. Nabídka má běžně 236 px, položky 34 px a písmo 13 px. Barvy přebírá z motivu.

Dřívější **Kopírovat odkaz na čas** v indexu i **Sdílet** nabízely přes Vz2Share tentýž výběr. Společná metoda `presentRecording` předává do původního dialogu cíl `play` nebo `recording` a druhý cíl `time`. Zůstává identita souboru, hash, zdroj, zahrání, případná kolekce a pohled. Čas se bere ze stejného aktivního zdroje, jinak ze začátku úseku nebo nuly. Zůstává kopírování, ruční výběr při odmítnutí schránky i systémové sdílení tam, kde je podporované. V indexu se bez schématu či hashe nadále použije původní záložní časový odkaz. Další hostitelé zachovávají vlastní cíle, například smyčku, playlist nebo buňku Matice.

## Snímky z Chromium

Snímky zachycují lokální aplikaci nad testovací databází. Test mění maximální šířku seznamu ve stejném okně. Odkaz na snímku dialogu patří dočasnému serveru.

| Stav | Snímek |
| --- | --- |
| Široký | ![Tři přímé akce](01-siroky.png) |
| Střední | ![Dvě přímé akce](02-stredni.png) |
| Úzký | ![Jedna přímá akce](03-uzky.png) |
| Velmi úzký | ![Pouze nabídka](04-velmi-uzky.png) |
| Otevřené akce | ![Nabídka u výstřižku](05-nabidka.png) |
| Host | ![Zakázané přidání do playlistu](06-zamek.png) |
| Looper | ![Vlna v rozích u zahrání](07-looper.png) |
| Sdílení | ![Kopie odkazu na čas](08-sdileni.png) |

## Ověření

Sada `index-recordings` v `_pomocne/tests/vz2_integration.test.js` obnoví snímky při nastavení `VZ2_SCREENSHOTS` na absolutní cestu této složky. Použít izolovanou testovací databázi, PHP a Chromium. Rozšíření testu je v `vz2_recording_actions.browser.js`.

- Při šířkách seznamu 530, 390, 330 a 268 px zůstala výška sledovaného řádku 43 px. Test kontroluje priority, duplicity, oddělovač, polohu řádku před otevřením a po něm, Escape, kliknutí mimo a výběr akce.
- Index i samostatné Nahrávky prošly kontrolou hranic obrazovky při 768 × 1024, 1024 × 768, 390 × 844, 844 × 390 a 1440 × 900. Kontrola zahrnovala detail a nezávislé Play, odkaz na zahrání a kopii času výstřižku 2 000 ms i zamčený playlist hosta.
- Integrační sady prošly pro index (24 kontrol), samostatné Nahrávky (30), sdílení (32) a Soubory (21). Prošly také testy hranic křivky (17) a nahrazení audia (22). Další prohlížečové testy pokryly playlisty, Poslech, dostupnost bez sítě, předání do Looperu, Matici a seznam s více než 2 500 položkami.
- Rozměry jsou simulované v Chromium. Fyzické telefony, Safari a Firefox ani produkční účty nebyly součástí ověření. Databázové schéma, kontrola práv a ovládání smyčky se neměnily. Bez nasazení na Alfu.

## Změněné soubory

- `_pomocne/docs/vz2/bod25/01-siroky.png`
- `_pomocne/docs/vz2/bod25/02-stredni.png`
- `_pomocne/docs/vz2/bod25/03-uzky.png`
- `_pomocne/docs/vz2/bod25/04-velmi-uzky.png`
- `_pomocne/docs/vz2/bod25/05-nabidka.png`
- `_pomocne/docs/vz2/bod25/06-zamek.png`
- `_pomocne/docs/vz2/bod25/07-looper.png`
- `_pomocne/docs/vz2/bod25/08-sdileni.png`
- `_pomocne/docs/vz2/bod25/README.md`
- `_pomocne/docs/vz2/vz2.7-plan.md`
- `_pomocne/tests/vz2_audio_replacement.browser.js`
- `_pomocne/tests/vz2_index_playlists.browser.test.js`
- `_pomocne/tests/vz2_index_recordings.browser.test.js`
- `_pomocne/tests/vz2_local_player.browser.test.js`
- `_pomocne/tests/vz2_offline.browser.test.js`
- `_pomocne/tests/vz2_open_management.js`
- `_pomocne/tests/vz2_recording_actions.browser.js`
- `_pomocne/tests/vz2_recordings.browser.js`
- `_pomocne/tests/vz2_recordings_page.browser.js`
- `_pomocne/tests/vz2_wave_boundaries.browser.js`
- `css/themes.css`
- `css/vz2-plays-list.css`
- `css/vz2-workspaces.css`
- `help.php`
- `help/locales/cs.json`
- `js/vz2-file-browser.js`
- `js/vz2-index-recordings.js`
- `js/vz2-playlist-workspace.js`
- `js/vz2-plays-list.js`
- `js/vz2-recording-dialog.js`
- `js/vz2-segments.js`
- `js/vz2-share.js`
- `js/vz2.js`
