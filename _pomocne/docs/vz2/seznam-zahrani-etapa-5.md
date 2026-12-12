# Seznam zahrání – etapa 5

Výchozí stav `abd336bfd2ab3637d4c03c00d2c4caf70622e41c` odpovídal `origin/beta`. Práce probíhala v čisté pracovní kopii větve `etapa-5`. Výsledným revizním bodem je commit přidávající tento dokument. Rozpracované změny samostatné Matice zůstaly ve své pracovní kopii.

## Inventář editoru před integrací

| Oblast | Stávající rozhraní a zachované funkce |
| --- | --- |
| Výběr zdroje a odkazy | `vz2-segments.js` četl katalog a používal vlastní seznam s filtrem kolekcí, hledáním a výběrem více nahrávek. Samostatná stránka a workspace indexu sdílejí PHP šablony. Index používá svůj dosavadní výběr i trasy `recording_id`, `segment_id` a `time_ms`. |
| Osa a waveform | `Vz2SegmentsPanel.mount` přijímá model nahrávky, vykresluje značky, obsluhuje zoom, posun, měřítko, režimy barev, popisky i kompaktní zobrazení. Jedna nebo více os zůstává k dispozici. Volitelné křivky čte `Vz2TimestampControls.fileWaveform` z uložených peaks. |
| Přehrávač | Jde o jediný stávající element HTMLAudio s posunem, hlasitostí a ztlumením. Výběr a dvojklik na ose používá dosavadní `Vz2TimestampPlayback`, včetně konce intervalu a volitelného opakování. |
| Značky | `Vz2TimestampModel` a `Vz2TimestampStore` používají existující PHP endpoint. Týká se pokusu, pasáže, poznámky, přiřazení skladby, otevřené/uzavřené hranice, změny a odstranění. Editor řeší oprávnění, revize, souběh zápisů a opuštění rozepsaného dialogu. |
| Vícestopé zdroje a soubory | Vícestopá nahrávka je editovatelná na ose a pro přehrávání má odkaz do Mixéru. Dosavadní výběr je dostupný ve sbalené sekci. Využívá katalog načtený až při prvním rozbalení. Jednostopé audio používá existující `Vz2Downloads`, URL souborů, jejich hash a velikost. |

## Zapojení a rozhraní

- [Samostatná stránka](../../../useky.php) načítá `Vz2PlaysList` s kontextem `segments`. Sdílený seznam spravuje pohled, skupiny, vyhledávání, filtry, stavové tečky, rozbalený detail a vlastní klíč preferencí. Výchozí pohled je podle skladeb a výchozí filtr připouští historii bez audia. Seznam se při výběru zdroje nepřekresluje.
- [Adaptér zdroje](../../../js/vz2-segments-source.js) využívá rozhodnutí `Vz2PlaysModel.main` a pravidla `allowed`. Při změně zdroje ověří konkrétní položku, předá dostupný originál nebo náhradní výstřižek či samostatnou nahrávku. Úseky otevřou originál pozastavený na přesné pozici v milisekundách. Výstřižek začíná od nuly a dostává pouze vlastní značky; celá zkouška a samostatná nahrávka také začínají od nuly. Pokud se skutečný zdroj mezitím změnil, seznam obnoví projekci i stavovou tečku. Při chybě nebo při odmítnutí opustit rozepsané změny zůstává dosavadní editor otevřený.
- [Kontrolér Úseků](../../../js/vz2-segments.js) si při volbě dalšího zahrání z právě otevřené verze ponechá audio, uložené křivky a značky. Při změně zdroje ukončí staré přehrávání. Opožděné požadavky na zdroj se abortují a opožděné značky nemohou aktivovat jiný záznam. Při uvolnění stránky se odpojí seznam, panel a místní audio URL.
- Při explicitním serverovém zamítnutí už otevřené verze se z prohlížeče nepoužije místní kopie. Při pouhém síťovém výpadku lze použít odpovídající verzi z `Vz2Downloads`, pokud ji stránka zná a server ji pro danou volbu nezamítl. U nové volby se značky stále načítají ze serveru, případně z paměti stávající relace. [Ověření zdroje](../../../js/vz2-segments-source.js)
- Existující odpověď timestamp API obsahuje vedle polí stávajícího spojení také volitelné `entries[].history_play_id` z `vz2_rehearsal_plays.id`. Editor díky němu vybere správnou značku také při shodě časů. Po úspěšném POST odešle store novou událost `vz2:timestamps-saved`. UI spojí sousední oznámení do jedné obnovy projekce. Sdílená projekce v1, vypočítávání identity, zápisové endpointy a databázové schéma pokračují ve stávající podobě. Připojení či odpojení výstřižku a odstranění samotného zahrání spravují dosavadní plochy historie. Pro změnu z jiné stránky slouží tlačítko **Obnovit data**. [Timestampy](../../../php/inc/vz2_timestamps.php) · [Store](../../../js/vz2-timestamp-store.js)
- Přístup k historické položce bez použitelného zdroje zajišťuje její detail. Vícestopé zdroje se nemísí mezi běžná zahrání. Kód `index.php` zůstává na dosavadním výběru a využívá stejný editor přes sdílené šablony.

## Rozsah změn

| Soubory | Obsah |
| --- | --- |
| `useky.php`, `php/inc/vz2_segments_controls.php`, `php/inc/vz2_segments_view.php`, `css/vz2-segments.css` | Zapojení seznamu v samostatné stránce, seznam otevřených os, sbalený výběr vícestopých nahrávek. |
| `js/vz2-segments-source.js`, `js/vz2-segments.js`, `js/vz2-segments-panel.js` | Výběr zdroje, verze audia a waveformu, kurzor, transport a životní cyklus. |
| `php/inc/vz2_timestamps.php`, `js/vz2-timestamp-store.js`, `js/vz2-timestamp-editor.js` | Vazba na identitu zahrání, oznámení uložení a ochrana editoru před přepnutím zdroje. |
| `_pomocne/tests/vz2_integration.test.js`, `_pomocne/tests/vz2_plays.integration.js`, `_pomocne/tests/vz2_segments_picker.browser.js`, `_pomocne/tests/vz2_segments.browser.test.js` | PHP a prohlížečové integrační scénáře, test časové osy workspace. |
| `help/locales/cs.json`, `_pomocne/docs/recording-segments.md`, `_pomocne/docs/vz2/seznam-zahrani-audit.md`, `_pomocne/docs/vz2/seznam-zahrani-etapa-2.md`, `_pomocne/chyby-pro-dota.md` | Nápověda pro uživatele, aktualizovaný projektový plán a evidence ověření. |

## Prostředí a opakování

Izolovaná databáze MariaDB 11.4.12, lokální PHP 8.4.28 a Chromium s Playwrightem. Sada vytváří dočasnou instalaci a fyzické WAV včetně nahrávky 1:00:10. Parametr `VZ2_TEST_DB_PORT` musí ukazovat na samostatnou lokální testovací databázi. Test si vytvoří vlastní databázové schéma.

```sh
export PHP_BIN=/cesta/k/php
export VZ2_TEST_DB_PORT=13306
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/cesta/k/chromiu
VZ2_TEST_SUITE=segments-picker \
  VZ2_SEGMENTS_PICKER_SCREENSHOTS="$PWD/_pomocne/.runtime/useky-5" \
  node _pomocne/tests/vz2_integration.test.js
node _pomocne/tests/vz2_segments.browser.test.js
```

Snímky se ukládají do ignorovaného adresáře `_pomocne/.runtime/useky-5/`. Pořadí souborů pokrývá prázdný desktop, pohled podle skladeb, otevřené zahrání, nezakončené zahrání, pohled podle zkoušek, náhradní výstřižek a mobilní výběr.

## Výsledky ověření

| Běh | Výsledek |
| --- | --- |
| `segments-picker` | 34 kontrol. Skutečné PHP a WAV v prohlížeči ověřily výchozí stav, celé a samostatné nahrávky, originál, náhradní a samostatný výstřižek, nedokončené i nepřiřazené zahrání a detail šedé historie. Součástí je přesný posun na 3 609 755 ms, pokračování poslechu za hranicí vybraného zahrání, zachování rozepsané změny po odmítnutí přechodu, pozdní odpověď, místní kopie a serverové zamítnutí, role, klávesnice, desktop, rozměr 820 px a mobil 390 px, Mixér a workspace v indexu. |
| Změny v seznamu | Editor úspěšně uložil změnu názvu a obou hranic. Následující scénáře přes stejný store a PHP ověřily nový začátek, doplnění konce, změny i odebrání přiřazení, připojení/odpojení výstřižku a odstranění intervalů i historie. Po odebrání intervalu s výstřižkem zůstalo stejné `play:<id>`. Chyba obnovení zachovala předchozí projekci a stávající rozbalení. |
| Workspace a model časové osy | Prošel test měřítek, barev, filtrů, zoomu, uložení waveformu do cache, ukončení a opakování intervalu, posunu během přehrávání, vícestopých zdrojů, bezpečného vykreslení a obnovení po chybě. Prošly čtyři jednotkové sady pro model osy, PHP/JS kontrakt značek, timestampy a přehrávání po výměně. |
| HTTP a identity | Obecné HTTP 204 kontrol. Serverové intervaly 22, výměna audia 22, migrace identity 25, životní cyklus identity 24, Matice/historie bez prohlížeče 22, Nejlepší zahrání 23. |
| Sdílený seznam a stávající stránky | Prohlížečový test společného seznamu 38, Nahrávky 29 s explicitním odkazem do Úseků, výběr Playlistů 29, Playlisty včetně zápisu a přehrávání 33. |

Při prvním otevření vznikl jeden požadavek na projekci (35 126 B JSON v použité fixture), bez katalogu, audio souboru, waveformu a timestampů. Rozbalení skupin a hledání probíhají v klientovi. První výběr nového zdroje potřebuje ověřovací GET společného detailu a GET jeho značek. Prohlížeč následně načítá metadata WAV. Přepnutí mezi zahráními právě otevřené verze nepřidalo žádný požadavek na projekci, timestampy ani audio. Waveform se žádá až u otevřených nahrávek s aktivní volbou Wave. Souběh byl ověřen zadržením odpovědi a chyba obnovení odpovědí 503. Doby odezvy produkčního hostingu a bandwidth skutečného mobilního připojení z tohoto měření nelze odvodit.

## Evidované regrese a hranice ověření

- `vz2_delete_link.browser.js` a `vz2_timestamps.browser.js` se na referenci i s integrací zastavily při hledání stejného tlačítka. Serverové ověření zápisů a mazání i nový prohlížečový scénář z Úseků prošly.
- `vz2_offline.browser.test.js` skončil na chybějících ovládacích prvcích testovací stránky a timeoutu v obou verzích. Nový test ověřil skutečný IndexedDB zdroj, síťový výpadek a výslovné zamítnutí serverem přímo v Úsecích.
- Geometrie Matice v `vz2_history.browser.js` selhala ve stejné aserci na referenci i s integrací. Serverová sada Matice prošla. [Evidence](../../chyby-pro-dota.md)
- V této etapě se ověřovalo v lokálním Chromiu a izolované databázi. Zůstává otevřené ověření skutečného produkčního hostingu, dalších prohlížečů a dlouhých přerušení připojení. Úplné otevření stránky offline nadále závisí na stávajícím přístupu k PHP a projekci. Při výpadku během relace lze využít odpovídající místní kopii a již načtené značky.

Po schválení této etapy může etapa 6 vycházet z aktuálního společného seznamu a zachované Matice v indexu. Jejím předmětem je samostatná stránka `matice.php`. Etapa 7 ověří celý tok. Sjednocení indexu je samostatná pozdější etapa.
