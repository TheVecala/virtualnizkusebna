# Zkušebna — audit kartičkové nápovědy V5a

Referenční commit `e5deafda9aaa249fed63f93156fee1a04ce7bb0e` na větvi `feature/supernápověda`. Audit čte V1–V4 jako jeden katalog. Výsledky se vztahují ke zdrojům a izolovaným testům uvedeného commitu. Stav nasazených instancí nebyl součástí ověření.

## Shrnutí

- Z hlavního úvodu lze projít ke všem 91 kartičkám. Katalog nemá neplatné vazby, slepé konce ani izolované větve. Rozcestníky dobře vedou k základnímu přehrávání, spolupráci a správě souborů.
- Největší mezery jsou Playlisty, Porovnávač nahrávek, Poslech v autě, Kompaktní přehled a zkušebna live!. Pracovní plocha Úseky má pokrytý jen vstup z Editoru. Chybí také tvorba pasáží, export značek, dohledání dokumentu Začátky skladeb a postup správy účtů.
- Kartička o úsecích zobecňuje zastavení na konci úseku i na přehrávání, které záměrně pokračuje. Kartička o smazání zkoušky naopak správně upozorňuje na potvrzenou chybu, při níž může server odebrat fyzický soubor dřív, než databáze zamítne dokončení. [Záznam pro Dota](../chyby-pro-dota.md)
- Na šířce 320 px se schémata vejdou, ale některé popisky navigace se lámou uprostřed slova a delší kartičky vyžadují svislý posun. Při výpadku CDN mizí některé ikonové ovladače včetně viditelného symbolu zavření dialogu.

## Rozsah a metoda

Inventář vznikl od pracovních ploch, kořenových stránek, ovladačů, klientských modulů a serverových akcí k odpovídajícím kartičkám. U oprávnění a nevratných operací rozhodují serverové kontroly, klientské podmínky a změny souborů nebo vazeb. Samostatný Podrobný manuál a návod Porovnávače jsou doplňkové zdroje, jejich obsah se do kartičkového pokrytí nepočítá. [Pravidla repozitáře](../AGENTS.md) · [HELP.md](HELP.md) · [Názvosloví](nazvoslovi.md) · [Přehled implementace](vz2/inventory.md) · [Podrobný manuál](../../help.php) · [Návod Porovnávače](../../navod-playlist.php)

Další porovnané podklady popisují přihlášení, autorství, historii, úseky, skladbu, playlisty, zvukové formáty, soubory a náhradu audia. Plánované nebo historické funkce byly do inventáře zařazeny jen tam, kde mají současný vstup a implementaci. [Přihlášení](prihlasovani-jmenem.md) · [Autorství](vz2/authorship.md) · [Historie hraní](vz2/rehearsal-history.md) · [Úseky](recording-segments.md) · [Detail taktu](detail-taktu.md) · [Playlisty](vz2/playlists.md) · [Formáty audia](vz2/audio-formats.md) · [Úložiště](vz2/storage.md) · [Náhrada audia](vz2/audio-replacement.md)

## Výchozí stav a zdroje nápovědy

| Metrika | Hodnota |
| --- | ---: |
| Kartičky | 91 |
| Tematické oblasti | 17 |
| Směrované vazby mezi kartičkami | 249 |
| Vazby mezi různými oblastmi | 110 |
| Dvojice s přímým odkazem v obou směrech | 45 |
| Registrované kontextové klíče a cílové kartičky | 21 |
| Typy umístění kontextového tlačítka v aplikaci | 19 |
| Hlavní vstup z nabídky | 1 |
| Lokální SVG ilustrace | 20 |
| Použití SVG ilustrací v kartičkách | 21 |
| Lokalizované popisky přímo v ilustracích | 62 |
| Zapsané obrazové bloky včetně SVG a složených ukázek | 52 |
| Kartičky s alespoň jedním grafickým blokem | 49 |
| Podporované typy obsahových komponent | 10 |
| Použité typy obsahových komponent | 9 |
| Načítané soubory JSON | 20 |

Počet vazeb zahrnuje jen deklarovaná tlačítka „POKRAČUJ NA“. Kontextová umístění jsou počítána jednou za dané místo, i když se opakují ve více objektech nebo přepínají podle režimu. Plocha prázdného přehrávače má navíc klikací zkratku na kontext `recordings`. Grafické bloky tvoří 21 obrázků, 14 neinteraktivních ukázek, 8 řádkových skupin ikon, 4 dvojice k porovnání, 3 ukázky mapy, jedna matice a jedno schéma stahování. Další bloky obsahují 127 odstavců a 9 varování. Samostatný typ `icon` je podporovaný a v aktuálním katalogu nemá použití.

| Tematická oblast | Kartičky | Tematická oblast | Kartičky |
| --- | ---: | --- | ---: |
| Začínáme | 4 | Běžné nahrávky | 4 |
| Offline úložiště | 3 | Looper | 3 |
| Vícestopé nahrávky | 3 | Mixér | 3 |
| Skladby | 2 | Nahrávky skladby | 3 |
| Text a akordy | 2 | Zkoušky | 3 |
| Matice | 5 | Historie hraní | 1 |
| Mapa skladby | 6 | Spolupráce členů kapely | 20 |
| Správa nahrávek a souborů | 16 | Odstraňování nahrávek a souborů | 7 |
| Údržba a správa serveru | 6 |  |  |

| Vrstva | Zdroj |
| --- | --- |
| Struktura, klíče a odkazy | [`help/catalog.json`](../../help/catalog.json) a [`help/cards/`](../../help/cards) |
| České texty, titulky, alternativní text a popisky ovladačů | [`help/locales/cs.json`](../../help/locales/cs.json) |
| SVG a souřadnice popisků | [`help/images/`](../../help/images) a [`help/images/catalog.json`](../../help/images/catalog.json) |
| Načtení, kontrola a vložení katalogu | [`php/inc/card_help.php`](../../php/inc/card_help.php) a [`php/inc/card_help_assets.php`](../../php/inc/card_help_assets.php) |
| Prezentace a historie procházení | [`js/card-help.js`](../../js/card-help.js) a [`css/card-help.css`](../../css/card-help.css) |
| Administrátorský přehled | [`admin-help.php`](../../admin-help.php), [`js/admin-help.js`](../../js/admin-help.js) a [`css/admin-help.css`](../../css/admin-help.css) |
| Strukturální kontrola | [`_pomocne/tools/check_help.php`](../tools/check_help.php) |

## Inventář funkcí a pokrytí

Z 57 posuzovaných funkcí nebo postupů má 21 úplné pokrytí, 21 částečné, 11 je bez pokrytí a jeden má zastaralé pokrytí. U tří položek kartička není potřebná.

Jedna řádka představuje jednu funkci nebo ucelený postup. **Úplné pokrytí** zahrnuje princip a potřebné ovládání. **Částečné pokrytí** znamená, že je něco podstatného k doplnění. **Bez pokrytí** označuje funkci bez kartičky, která by ji vysvětlovala. **Zastaralé pokrytí** označuje prokázaný nesoulad s aktuálním chováním. **Nápověda není potřebná** je vyhrazená pro samoobslužný nebo technický krok.

### Přístup a orientace

| Funkce | Stav | Zjištění |
| --- | --- | --- |
| Přihlášení jménem a heslem včetně hosta, návrat z přímého odkazu | Bez pokrytí | `collaboration_roles` popisuje přístup hosta, přihlášení a chování přímých odkazů neřeší. Zdroj `php/auth.php`, `php/loginbox4.php` a vstupní stránky. |
| Role hosta, muzikanta a administrátora | Částečné pokrytí | `collaboration_roles` vysvětluje základ. Rozdíl mezi společnými zásahy a zásahy podmíněnými vlastnictvím je až v dalších tematických kartičkách. |
| Odhlášení | Nápověda není potřebná | Nabídka obsahuje Odhlásit a dialog výslovně nabízí opuštění nebo návrat. |
| Hlavní navigace, katalog a vyhledání skladby nebo zkoušky | Částečné pokrytí | `features_collections`, `songs_intro` a `rehearsals_browse` ukazují, co kde hledat. Chybí přehled pracovních ploch a vyhledávání a výběr v katalogu. |
| Výběr, pořadí a zvětšení panelů podle zařízení | Částečné pokrytí | `songs_intro` zmíní zobrazování částí podle potřeby. Rozdílné ovládání telefonu, tabletu a desktopu v `js/vz2-layout.js` chybí. |
| Kompaktní přehled a jeho filtry | Bez pokrytí | Plocha Přehled v hlavní aplikaci i `prehled.php` zobrazují filtrovaný souhrn skladeb, zkoušek a stavu podkladů. |
| Jednoduchá zkušebna live! | Bez pokrytí | `simple.php` nabízí vlastní seznam a listování skladbami, text, poslední poznámky, podklady, volitelné nahrávky a vlastní nastavení zobrazení. `hrani.php` je alternativní adresa stejného pohledu. |
| Vnitřní obnova relace, limity chyb přihlášení a verze revizí | Nápověda není potřebná | Jde o vnitřní ochrany. Uživatelské kroky při konfliktu úprav patří k příslušnému editoru. |

### Přehrávání a práce s časem

| Funkce | Stav | Zjištění |
| --- | --- | --- |
| Běžný přehrávač a označení zdroje audia | Úplné pokrytí | `intro` a `recordings_player` vysvětlují spuštění, web versus zařízení a tečku v seznamu. |
| Místní stažení a odebrání kopie | Úplné pokrytí | `offline_download`, `offline_full_recording`, `offline_storage` a `management_storage_types` rozlišují celý zdrojový soubor, místní kopii a server. |
| Fronta stahování, zrušení a opakování | Částečné pokrytí | Offline větev popisuje uložení a odebrání. Stavy fronty a její ovládání jsou v `js/vz2-downloads-panel.js` bez návodu. |
| Práce offline při výpadku připojení nebo obnovení stránky | Částečné pokrytí | Kartičky vysvětlují místní dostupnost audia. Nevymezují rozdíl mezi uloženým zvukem a dostupností celé aplikace nebo jejích metadat bez spojení. |
| Přehrání ohraničeného úseku a přechod do originálu | Zastaralé pokrytí | `recordings_segments` slibuje přehrání pouze označené části obecně. Přímý poslech úseku má hranici, originál v detailu Matice se otevře od začátku úseku a může pokračovat dál. |
| Označení úseku skladby, oprava hranic a rozpracovaný úsek | Částečné pokrytí | `recordings_create_segment` ukazuje běžný postup. Chybí samostatné dokončení rozpracovaného úseku, úprava hranic a chování bez konce. |
| Tvorba a práce s pasáží uvnitř úseku | Bez pokrytí | `management_delete_segment` pasáže pouze zmiňuje. `js/vz2-timestamp-editor.js` má volbu rodičovského úseku a typu pasáže. |
| Export časových značek | Bez pokrytí | `js/vz2-timestamps.js` nabízí export tabulky do schránky a soubor pro mp3splt. |
| Looper, výběr a smyčka | Úplné pokrytí | `looper_intro`, `looper_select` a `looper_repeat` ukazují vstup a rozdíl mezi smyčkou úseku a celé nahrávky. |
| Looper, zvětšení osy a přepínání zobrazení | Částečné pokrytí | `looper_select` popisuje značky a úseky. Vstupy pro posuvník, wave a změnu měřítka jsou v `index.php` a `js/vz2-player.js`. |
| Pracovní plocha Úseky včetně samostatné stránky | Částečné pokrytí | `song_recordings_compare` ukazuje průchod z Editoru. Chybí přímý vstup, práce s výběrem několika zdrojů, filtry/zobrazení a editace z plochy Úseky. |
| Mixér, hlasitost, Mute a Solo | Úplné pokrytí | `mixer_intro` a `mixer_tracks` popisují hlavní ovládání i vztah Solo a Mute. |
| Vícestopé sady a místní dostupnost stop | Úplné pokrytí | `multitrack_intro`, `multitrack_data`, `mixer_offline` a kartičky údržby pokrývají princip, uložení a částečně uloženou sadu. |
| Odkaz na pozici v nahrávce a volba režimu poslechu | Bez pokrytí | Ovladače jsou v Editoru a Mixéru. Dialog odkazu v `index.php` obsahuje možnost otevřít odkaz na mobilu v režimu poslechu. |
| Poslech v autě, výběr složky a nahrávky, kapitoly a hodnocení místa | Bez pokrytí | Samostatný režim v `index.php` a `js/vz2-car-mode.js` má vlastní seznam úseků, posun a hodnocení. Kartičky o běžném přehrávači režim nejmenují. |
| Playlisty, společná editace, pořadí, sdílení a návazný poslech | Bez pokrytí | `playlisty.php`, `js/vz2-playlist-queue.js` a `php/inc/vz2_playlists.php` podporují celé nahrávky i pokusy z Matice. Oprávnění k úpravě společného playlistu není podmíněné autorstvím. |
| Porovnávač nahrávek, nejlepší pokusy a pořadí výběru | Bez pokrytí | `srovnavac.php` a `js/vz2-best-takes.js` jsou jiná plocha než „Porovnat úseky“ v Editoru. `nejlepsi.php` přesměrovává do Porovnávače. Samostatný návod existuje mimo katalog. |

### Skladby, zkoušky a spolupráce

| Funkce | Stav | Zjištění |
| --- | --- | --- |
| Nahrávky skladby, propojené pokusy a přechod do zkoušky | Úplné pokrytí | `songs_recordings` a větev `song_recordings` vysvětlují výběr i rozlišení vlastního souboru a zdrojového úseku. |
| Procházení zkoušek a původních nahrávek | Úplné pokrytí | `rehearsals_intro`, `rehearsals_browse` a `recordings_full` vysvětlují složky i souvislou nahrávku. |
| Matice, osy, filtry a seznam více pokusů | Úplné pokrytí | Pět kartiček v oblasti Matice vysvětluje počty, dostupnost audia, poslech, filtrování i přepnutí os. |
| Nezařazené položky a připojení, výměna či odpojení výstřižku | Částečné pokrytí | `rehearsals_assign` a `history_records` zmiňují přiřazení. Chybí praktické rozlišení Nezařazených položek a akcí ve výstřižku detailu Matice. |
| Historie hraní včetně záznamů bez audia | Úplné pokrytí | `history_records`, `matrix_history` a `management_delete_audio` rozlišují evidenci hraní, zdrojový soubor a výstřižek. |
| Společné popisky, BPM a takt | Částečné pokrytí | `collaboration_descriptions` uvádí vstup i oprávnění. Editace tempa, taktu a údajů o skladbě není vysvětlena jako celek. |
| Text a akordy, otevření a základní editace | Úplné pokrytí | `lyrics_intro`, `lyrics_edit` a `collaboration_shared_documents` pokrývají zobrazení i běžné uložení. Uživatel s právem editace vidí „Upravit“. |
| Historie dokumentů, prohlížení a obnova verze | Částečné pokrytí | `collaboration_versions` a `collaboration_restore` popisují obě operace pro text a Mapu. Chybí rozlišení vstupu „Otevřít“ u čtenáře, podmínka existence dokumentu a přístup k dalším dostupným dokumentům v Souborech a Přehledu. |
| Řešení konfliktu současných úprav dokumentu | Částečné pokrytí | `collaboration_shared_documents` zmíní upozornění na novější revizi. Klient umí novou revizi zobrazit a zvolit ji pro další uložení bez zahození rozpracovaného textu. |
| Prohlížení uloženého dokumentu Začátky skladeb | Bez pokrytí | Evidovaný dokument lze zobrazit v Přehledu a Souborech. API a klientský editor mají i předvyplnění a verze, ale při auditu se nenašel běžný ovladač otevírající editor pro tento druh. Kartička proto má vycházet z prohlížení. |
| Čtení Mapy skladby a základní symboly | Úplné pokrytí | `songmap_intro`, `songmap_symbols`, `songmap_pauses` a `songmap_play` ukazují grafické příklady i otevření detailu taktu. |
| Zápis Mapy skladby a pokročilé úpravy | Částečné pokrytí | `songmap_edit` a `songmap_listen` pokrývají základní zápis. Chybí detail taktu s textovou šablonou, kopírování a přesun výběru, duplikace a volby velikosti a rozestupu. Tlačítko k uložení je viditelně „Uložit“, přístupný popisek zní „Uložit mapu“. |
| Časová poznámka, autorství, editace a odstranění | Úplné pokrytí | `collaboration_comments` a `collaboration_notes_edit` vhodně rozlišují několik vlastních poznámek od příspěvků v diskusi. |
| Diskuse skladby nebo zkoušky | Úplné pokrytí | `discussion_intro`, `discussion_add`, `discussion_edit` a `discussion_threads` popisují kontext, řazení, přidání, úpravu, smazání a starší příspěvky. |
| Nápady a jejich společná textová fronta | Úplné pokrytí | `ideas_intro`, `ideas_add` a `ideas_browse` správně vedou k režimu Piš a ke společné frontě. Kresli a Mluv jsou v rozhraní označené jako připravované. |

### Soubory a administrace

| Funkce | Stav | Zjištění |
| --- | --- | --- |
| Vkládání jedné běžné nahrávky nebo sady stop | Úplné pokrytí | `management_upload`, `management_upload_tracks` a `management_formats` popisují cíl, volby, potvrzení, formáty i závislost limitů na prostředí. |
| Vytvoření zvukové křivky a opakování tvorby JSON | Částečné pokrytí | `management_waveform` a `management_upload_tracks` vysvětlují oddělení grafiky od audia a možnost opakování. Chybí přesný postup po chybě v dialogu vkládání, kde se tlačítko změní na „Zkusit vytvořit JSON znovu“. |
| Vytváření složek, přejmenování a sdílené řazení | Částečné pokrytí | `management_collections` popisuje základ. Rozdíl mezi sdíleným pořadím složek a nahrávek a pořadím stop ve vlastní sadě není uveden. |
| Změna názvu souboru, popisku či umístění | Úplné pokrytí | `management_operations`, `management_move_rename` a `management_move_links` rozlišují změnu v evidenci, zachování fyzického umístění a omezení kvůli vazbám v Matici. |
| Přílohy, formáty, vložení, zobrazení a smazání | Úplné pokrytí | `management_attachments`, `management_attachment_upload` a `management_attachment_delete` popisují dostupné formáty a dopady, včetně limitu TXT. |
| Soubory, strom, typové filtry, zobrazení dokumentů a další otevření audia | Částečné pokrytí | `management_file_browser` pokrývá složky, stopy, stažení a místní uložení. Rozhraní dále nabízí filtry, předvolby pohledu, čtení evidovaných dokumentů i otevření audia v Editoru nebo Mixéru. |
| Náhrada audia se zachováním časů | Částečné pokrytí | `management_replace_audio` vysvětluje dopady. Pro náhradu stopy vícestopé sady platí stejný formát jako u původní stopy a není popsán průchod „Nahrát a zkontrolovat“ → potvrzení. |
| Odstranění samotných časových značek úseku | Úplné pokrytí | `management_delete_segment` popisuje roli autora, pasáže, potvrzení vazeb a zachování samostatného výstřižku. |
| Odstranění audia se zachováním evidence | Částečné pokrytí | `management_delete_audio` popisuje fyzické audio, historii, staré místní kopie a celou vícestopou sadu. Dopad na přehratelnost položek v playlistech chybí. |
| Úplné smazání nahrávky | Částečné pokrytí | `management_delete_recording` správně popisuje blokaci vazeb Matice. Chybí dopad na společný playlist, v němž může zůstat nepřehratelná položka s uloženým názvem. |
| Úplné smazání složky a archivace skladby | Částečné pokrytí | `management_delete_collection` uvádí správce, zkoušku a archivaci navázané skladby. Chybí vysvětlení, že správce může smazat i celou skladbu bez těchto vazeb a archivovaná skladba se dále objevuje v Souborech. |
| Serverová a místní kapacita, účelná archivace stop | Úplné pokrytí | `management_server_storage` rozlišuje evidenci od skutečné kvóty. Kartičky k vícestopým sadám uvádějí samostatnou zálohu a běžný výsledný soubor pro poslech. |
| Nedokončené operace a opakování | Úplné pokrytí | `management_retry` rozlišuje oprávnění, původní průběh operace i nemožnost tímto způsobem obnovit chybějící podklady. |
| Deník změn a evidence souborů | Úplné pokrytí | `collaboration_activity`, `management_operation_history` a `management_consistency` rozlišují deník, rozpracované akce, evidované velikosti a fyzicky chybějící soubory. |
| Správa účtů, aktivace, role, hesla a zapnutí hosta | Částečné pokrytí | `collaboration_roles` zmiňuje správu, postupy z `admin.php` a dopad deaktivace nebo změny hesla na přihlášení chybějí. |
| Administrátorský přehled kartiček | Bez pokrytí | `admin-help.php` má samostatný vstup, strom, tematický seznam, filtr a náhled. Správcovská dokumentace jej popisuje mimo kartičky. |
| Prázdná administrátorská sekce Nastavení | Nápověda není potřebná | `admin.php` zde zobrazuje „Zatím bez nastavení.“ Skutečné předvolby zobrazení patří k jednotlivým pohledům. |

## Přesnost, oprávnění a srozumitelnost

| Priorita | Nález | Důkaz a důsledek |
| --- | --- | --- |
| Vysoká | Dvě různá chování na konci úseku v jedné větě | `recordings_segments` říká „posloucháš jen vybranou část“. Plocha Úseky používá hranice podle dostupných značek. Detail Matice pro původní nahrávku předává pouze počáteční čas, který může přehrávač nebo Mixér překročit. `matrix_play` v tomto směru správně říká „od začátku úseku“. [Plocha Úseky](../../js/vz2-segments.js) · [Přehrávání v detailu Matice](../../js/vz2-history.js) |
| Vysoká | Větev mazání nezmiňuje playlisty | Úplné smazání nahrávky nebo odstranění navázaného pokusu může zrušit zdroj položky playlistu. Uložený název a položka mohou zůstat, zdroj pak nelze spustit. Odstranění samotného audia může znepřístupnit přehrávání, pokud položka nemá další dostupný zdroj. [Načtení zdrojů a nedostupná položka](../../php/inc/vz2_playlists.php) · [Vazba nahrávky](../migrations/014_vz2_playlists.sql) · [Vazba pokusu](../migrations/015_vz2_playlist_plays.sql) |
| Vysoká | Smazání navázané zkoušky může selhat až po odebrání fyzického audia | `management_delete_collection` na tento stav upozorňuje správně. Ověřeno samostatným pokusem s testovacím audiem a databází. [Záznam pro Dota](../chyby-pro-dota.md) |
| Střední | Jedno obecné „příslušné právo“ skrývá rozdíl při řazení | Běžný člen s právem řazení může měnit pořadí kolekcí a nahrávek. Pořadí stop prověřuje navíc vlastníka nahrávky. Podobně spojování záznamů v Matici a společné playlisty mají jiná pravidla než autorství diskusního příspěvku. [Řazení](../../php/inc/vz2_core.php) · [Matice](../../php/inc/vz2_history.php) · [Playlisty](../../php/inc/vz2_playlists.php) |
| Střední | Návody někdy míchají název akce a její popisek | V `songmap_edit` je „Uložit mapu“ přístupný popisek. Na tlačítku je „Uložit“. V `matrix_cells` je „Jen s dostupným audiem“ nápověda u ovladače a viditelný text zní „S dostupným audiem“. U historie textu je užitečné pojmenovat také tlačítka „Upravit“ a „Otevřít“ podle role. [Mapa](../../js/vz2-song-map.js) · [Matice](../../index.php) · [Dokumenty](../../js/vz2-content.js) |
| Nižší | Úvodní pojmy jsou rozptýlené | `management_entities` dobře rozlišuje zkoušku, nahrávku, soubor a úsek. Z rozcestníku správy na tuto kartičku chybí přímý krok. „Pokus“, „úsek“, „pasáž“ a „výstřižek“ se čtenář učí po jednotlivých oblastech a může je zaměnit. [Správa nahrávek](../../help/cards/management.json) · [Historie hraní](../../help/cards/play_history.json) |

Server potvrzuje základní pravidla V3 a V4. Host může prohlížet dostupný obsah a nemůže měnit společný obsah. Muzikant s příslušným právem může společně měnit popisky skladeb a zkoušek, ukládat verze dokumentů a měnit vlastní příspěvky, nápady a časové poznámky. Přejmenování kolekce a úprava, přesun nebo odstranění vlastní nahrávky či přílohy respektují vlastnictví. Správce může zasáhnout i u cizího autorského obsahu a spravuje účty. Uložení obnovené verze vytváří novou verzi. V prostředí se zakázanými zápisy zůstanou zápisové operace nepovolené i při odpovídající roli. [Role a základní kontroly](../../php/inc/vz2_core.php) · [Popisky](../../php/inc/vz2_song_details.php) · [Příspěvky a dokumenty](../../php/inc/vz2_content.php) · [Časové značky](../../php/inc/vz2_timestamp_intervals.php) · [Mazání](../../php/inc/vz2_storage.php)

Překryv mezi kartičkami je většinou účelný. `multitrack_retention` vysvětluje důvod, zatímco `management_multitrack_retention` přidává praktický postup pro samostatnou zálohu a dlouhodobý poslech. `recordings_full` a `rehearsals_intro` si částečně opakují vysvětlení souvislé nahrávky. Odkazy „Nahrávky zkoušek“, „Celá zkouška“ a „Jedna nahrávka, více skladeb“ přitom vedou na stejnou kartičku. Při dalším rozšiřování pomůže sladit, co mají tyto odkazy čtenáři slíbit.

Starší podrobný manuál používá „Vály“, zatímco hlavní plochy aplikace a kartičky používají „Skladby“. Slovo „porovnat“ se dnes vztahuje jak k Úsekům v Editoru, tak k samostatnému Porovnávači nahrávek. Hlavní rozcestník mezi nimi čtenáře nerozlišuje. [Podrobný manuál](../../help.php) · [Hlavní navigace a Editor](../../index.php) · [Porovnávač](../../srovnavac.php)

## Navigace a kontexty

- Všechny kartičky tvoří jednu silně souvislou směrovanou síť. Z každé se lze přes tematické vazby vrátit ke kterékoliv jiné. Katalog obsahuje 24 kartiček se dvěma tlačítky a 67 se třemi. Žádné tlačítko nemá cíl samo v sobě nebo stejný cíl jako druhé tlačítko téže kartičky.
- Z hlavního úvodu vyžaduje 46 z 91 kartiček nejvýše čtyři kroky. Nejhlouběji jsou Deník změn, obnovení verze a smazání zkoušky, každá na sedm kliknutí. Při započtení nejbližšího kontextového vstupu je maximum čtyři kroky. To pomáhá uživateli, který už je ve správné pracovní ploše. Pro uživatele hledající konkrétní operaci jen z hlavní nápovědy je víceúrovňový rozcestník pomalejší.
- Kontext historie dokumentů by z panelu zkrátil cestu uživateli, který hledá starší verzi. Současný vstup historie je až v editoru nebo v dialogu Mapy. Pro mazání, náhradu a přesun se hledá v nadřazeném rozcestníku akcí. Na mobilech tři krátké popisky v řádku fungují lépe než dlouhé názvy. Kartičky mohou odkaz pojmenovat podle cíle bez opakování celého nadpisu.

| Umístění | Kontextové klíče | Hodnocení |
| --- | --- | --- |
| Přehrávač, Editor a Mixér | `recordings`, `looper`, `mixer` | Jeden přepínaný otazník. Prázdný přehrávač reaguje také na kliknutí mimo něj. |
| Záhlaví vybrané skladby nebo zkoušky | `songs`, `rehearsals` | Jeden otazník správně mění téma podle typu. |
| Panely Text a akordy, Mapa skladby a Diskuse | `lyrics`, `songmap`, `discussion` | Vstupy odpovídají obsahu panelu. Diskuse má další vstup v editoru příspěvku. |
| Pracovní plochy Matice a Nápady | `matrix`, `ideas` | Plochy mají vlastní vstup. Dialogy Matice používají orientaci z nadřazené plochy. |
| Editor časové poznámky | `comments` | Otazník je u editace poznámky. Stejný editor úseku nebo pasáže vlastní kontext nemá. |
| Editor dokumentu a dialog Historie mapy | `document_history` | Oba vstupy vedou k historii dokumentů. U nového dokumentu, který dosud historii nemá, může být tento cíl předčasný. |
| Správa souborů v zařízení | `offline` | Přímý vstup odpovídá místnímu úložišti. |
| Akce nahrávky | `recording_management`, `multitrack` | U běžné nahrávky vede na správu. U vícestopé na vysvětlení vícestopé sady. Správa stop a odstranění jsou z této kartičky méně přímé. |
| Dialog vkládání a záhlaví příloh | `upload`, `attachments` | Správně se přepíná podle typu. Přílohy mají i jeden samostatný vstup nad seznamem. |
| Dialog nové kolekce a panel rozpracovaných operací | `collection_management`, `file_operations` | Cíle odpovídají operacím. Dialog přesunu a náhrady novou nápovědu neotevírá. |
| Stránka Soubory a Administrace / Server | `files`, `storage_admin` | Obě používají sdílenou šablonu a otevírají správný cíl. |

Vlastní kontext chybí v Úsecích, Přehledu, Porovnávači, Playlistech, Poslechu v autě, ve zkušebně live! a ve správě účtů. Kontext pro souborový přehled na stránce Soubory je samostatný a nenahrazuje kontext plochy Přehled. [Hlavní rozhraní](../../index.php) · [Odkazy na samostatné plochy](../../php/inc/vz2_page_links.php) · [Záhlaví serverové správy](../../php/inc/admin_storage_view.php) · [Katalog kontextů](../../help/catalog.json)

## Grafika a přístupnost

- Sdílená šablona drží tmavé pozadí, olivové zvýraznění, čitelný nadpis, oddělené varování a navigaci „POKRAČUJ NA“ s šipkami, Zpět a Úvod. Ukázky ovladačů jsou neinteraktivní. Grafická ukázka Matice i znaky Mapy odpovídají typu ovladačů v aplikaci.
- Při 320 × 568 px vyžadovalo 18 z 91 kartiček svislý posun. Na této šířce se u Matice v třísloupcovém řádku láme „Poslech nahrávek“ i „Zkoušky“ uvnitř slova. Popisky SVG se zmenšují spolu s obrázkem a délka nápisu zůstává omezená polohou v ilustraci. U `management_formats` jsou na mobilu malé, ale velikosti i parametry jsou zopakovány v textu. Při třech testovaných šířkách nebyl vodorovný přetok ani přetečení českého SVG popisku mimo obraz.
- Rozdíl mezi webem a zařízením vysvětluje úvod i slovně. U ikonek závislých na fontu Tabler ovšem bez CDN zmizí symbol zavření, symboly Play v úvodní ukázce a některé otazníky. Tlačítkům zůstávají přístupné názvy a tematické šipky mají vlastní CSS. Výpadek byl ověřen cíleným zablokováním stylu s ikonami. [Vykreslení ikon](../../js/card-help.js) · [Styl šipek](../../css/card-help.css) · [Načtení CDN](../../php/inc/card_help_assets.php)

## Architektura a údržba

- Šablona, navigace, struktura a překlady jsou oddělené. SVG podklady nemají vložené textové elementy, skripty ani obrázky. Obrázky se renderují s alternativním textem a popisky SVG jsou přeložitelné. Běžná nápověda i administrátorský přehled používají tentýž katalog. Administrátorská témata jsou statická a srozumitelná i při zobrazení běžnému uživateli. Provozní data zůstávají za kontrolami příslušných nástrojů.
- Správce má přístup k náhledu, stromu s označením cyklů/opakovaných vazeb, seznamu podle témat, vyhledání i příchozím a odchozím vazbám. Náhled používá stejnou šablonu a nezasahuje do historie běžné nápovědy.
- Strukturální kontrola ověřuje formát, cíle, překlady, rozsah tlačítek a dosažitelnost ze sjednocených vstupů. Sama nepokrývá dosažitelnost čistě z úvodu, skutečné přiřazení klíče v rozhraní, soulad významu odkazu s cílem ani správný text oprávnění. Neznámý kontext za běhu otevře úvod, což může překlep skrytě maskovat.
- Formát umožňuje načíst překlad podle kódu jazyka. Aplikace v současnosti používá jednu českou lokalizaci. Jediný soubor s textem a volné štítky `topics` zatím fungují. S růstem katalogu zůstává na revizi změn, jestli je propojení mezi aktualizovanou funkcí a všemi dotčenými kartičkami dohledatelné. Pravidlo v AGENTS.md správně požaduje souběžnou aktualizaci. [HELP.md](HELP.md) · [AGENTS.md](../AGENTS.md) · [Validátor](../../php/inc/card_help.php) · [Přehled nápovědy](../../js/admin-help.js)

## Výsledky ověření

| Kontrola | Výsledek |
| --- | --- |
| Vestavěný validátor | 91 kartiček, 20 JSON souborů, 0 chyb, 0 upozornění. |
| Samostatný výpočet grafu | Všech 91 kartiček dosažitelných z úvodu. 249 platných navigačních vazeb. 21 platných klíčů kontextu. |
| Odkazy a kontexty ve sdíleném dialogu | Samostatná kontrola v Chromiu aktivovala všech 249 odkazů, ověřila cíle a návrat o krok zpět. Všech 21 kontextových klíčů otevřelo správnou kartičku. Tato kontrola klíčů doplňuje test skutečných otazníků v rozhraní. |
| Prohlížečový test pracovních ploch `--card-help` | Prošel průchod kartičkami, odkazy, Zpět/Úvod, uchování historie, responzivní šablona, obrázky, vnořené dialogy a oddělení od přehrávání. Během procházení nevznikly testem sledované mutace ani požadavky na audio. |
| Integrační sada PHP/MariaDB | Prošlo 204 kontrol v izolovaném prostředí. |
| Integrační nápověda `--card-help` | Prošlo 14 kontrol včetně práv k přehledu, kontroly statických dat, kontextů Soubory a Server, stromu, filtrování a náhledu. Host, člen a nepřihlášený uživatel přístup k přehledu nemají. |
| Kontrola vzhledu v Chromiu | 273 vykreslení katalogu ve velikostech 320 × 568, 800 × 700 a 1440 × 900. Ručně zkontrolované vzorky úvodu, Mapy, Matice, rolí, formátů, nahrávání a odstraňování úseku. Samostatně zablokováno načtení ikon. |
| Smazání navázané zkoušky | Potvrzen HTTP 500, odstraněné testovací audio a rozpracovaný stav zkoušky. Pokus použil pouze dočasnou databázi, web a složku audia. |

Testy použily Chromium a izolovaná data. Kontrola vzhledu neobsahovala měření čitelnosti na fyzických zařízeních, test s odečítačem obrazovky ani Safari. Produkční soubory, účty a databáze nebyly použity.

## Pořadí zjištění pro případnou další etapu

1. Upřesnit podmínky přehrávání úseku a doplnit důsledky mazání pro playlisty. Ztrátu souboru při nedokončeném mazání zkoušky řešit samostatně jako aplikační závadu.
2. Pokrýt samostatné pracovní plochy, zejména Playlisty, Porovnávač, Poslech v autě a Přehled. Vysvětlit rozdíl mezi Porovnávačem a Úseky a doplnit jejich kontextové vstupy.
3. Doplnit pasáže, export značek, prohlížení uložených Začátků skladeb, uživatelské předvolby a správu účtů. U nových kartiček používat existující šablonu a propojovat z oblastí, kde se daná akce hledá.
4. U zjištěných mobilních témat prověřit délky navigačních popisků a čitelnost SVG. Ověřit základní ikonové ovládání při výpadku fontu.
5. Při údržbě rozšířit ověření o dostupnost z úvodu, o mapu reálných kontextů a o manuální kontrolu názvů ovladačů a serverových pravidel u dotčených kartiček.
