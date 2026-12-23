# VZ2.7 · Etapa 12C · Funkční opravy a regrese

**Vlastník projektu schválil dokončení etapy 12C** po praktickém ověření Bety na commitu `17cd3f9a25c19b4f1f2d5f360985f529e2db413d` při zakázaném zápisu.

## Praktická přejímka vlastníkem

| Blok | OK | Chyby | NT |
|---|---:|---:|---:|
| C01 – Smyčky | 17 | 0 | 0 |
| C02 – Pozice a relativní čas | 14 | 0 | 6 |
| C03 – Řazení a Poslech | 16 | 0 | 2 |
| C04 – Sdílení a offline | 10 | 0 | 0 |
| C05 – Spolupráce přehrávačů | 2 | 0 | 2 |
| Celkem | 59 | 0 | 10 |

Kontroly sdílení smyček provedené v C04 jsou započítány pouze v C01. Z 69 kontrol bylo 59 úspěšných a 10 zůstalo neověřených (NT). Vlastník prakticky ověřil F01, F02, F03, F05, F07, F08 a F09. F06 ověřil částečně. F04 zůstává prakticky neověřeno.

Do [12E](vz2.7-testovaci-plan.md#otevřené-kontroly-pro-12e) přechází šest kontrol F04, dvě kontroly F06, nejednoznačný výsledek T03, spolupráce Playlistů a Úseků, zápisové testy a ostatní otevřené kontroly. Příčina T03 zůstává neurčena. Pro samostatné zadání 12D jsou v [hlavním plánu](vz2.7-plan.md#požadavky-pro-12d) doplněny G05 a G06.

Následující technické výsledky zachycují stav před praktickou přejímkou. Původní selhání a neprovedené kontroly zůstávají v evidenci.

## Podklady a identifikace

- TheVecala/virtualnizkusebna, cílová vývojová větev `beta`. První kontrola našla čistou lokální větev `work` bez upstreamu na `7fb717c`. Po `git fetch origin beta` následoval přímý posun přes `git merge --ff-only origin/beta`. Výchozí commit práce byl `d7656f94324d9a4d74f71579f539d9496829d616`. Opakované načtení vzdálené větve potvrdilo stejný základ.
- Podklady zahrnují [plán](vz2.7-plan.md), [specifikaci](vz2.7-specifikace.md), [akce přehrávačů](vz2.7-akce-prehravacu.md), [testovací plán](vz2.7-testovaci-plan.md), příslušné zprávy etap 3–11B, [audit 12A](vz2.7-etapa-12a-zprava.md) a [výsledky 12B od vlastníka](vz2.7-etapa-12b-zprava.md). Záznam 12B zachovává 321 OK, 11 chyb, 67 NT a 3 NR ze 402 kontrol. Automatizace níže nemění hodnocení vlastníka.
- Výsledný implementační commit je **`027f46d664088062f2294f644f280355998f0346`**. Závěrečný commit přidává testy a dokumentaci. Jeho identifikátor vrátí `git log -1 --diff-filter=A --format=%H -- _pomocne/docs/vz2/vz2.7-etapa-12c-zprava.md`.

| Commit | Obsah |
|---|---|
| `6297833` | Zpráva 12B, plán a testovací plán s přesunem do 12E |
| `00d06f5` | 12C.1 · Lokální smyčka, opětovné otevření a obnova, relativní ovládání úseku |
| `a4c7eca` | 12C.2 · Řazení vazeb, kapitoly a desktop, souběh Matice, offline hlášení |
| `027f46d` | 12C.3 · Koncepty, konflikty, události při opuštění stránky, zachování identity při procházení a fyzickém předání, diagnostika T03 |
| Tato zpráva | 12C.4 · Příklad 12:30–16:30, příprava samostatných Úseků, odkaz vytvořený z nabídky Matice, výsledky a kontrolní seznam |

## Nálezy 12B

Stav „opraveno a automatizovaně ověřeno“ se vztahuje k uvedenému scénáři v izolovaném prostředí. Provozní verze a data vlastníka nebyly k diagnostice použity. Názvy skriptů v tabulce patří do `js/`, názvy testů do `_pomocne/tests/`. Ovládání a kartičky upravují také `index.php` a `help/locales/cs.json`.

| ID a stav | Příčina, oprava a důkaz |
|---|---|
| **F01 · opraveno, vyžaduje praktické ověření** | Potvrzen rozdíl v propojených vícestopách skladby. Skupiny vznikaly v pořadí přijatých vazeb podle ID zahrání. `vz2.js` řadí vazby před seskupením. `vz2-plays-model.js` sdílí sestupné číselné pořadí zkoušek podle dvojice `sort_order, id` s `vz2-segments.js` a `vz2-car-mode.js`. V rámci zkoušky rozhoduje pořadí nahrávky a poté čas úseku. Běžné skupiny a zahrání uvnitř skladby již v `php/inc/vz2_plays.php` odpovídaly pravidlu. Totožný projev B04 v jednostopém seznamu se nepotvrdil. Regrese `vz2_plays_list.browser.test.js`, `plays-browser`, `segments-picker` a `matrix-page` pokrývají pořadí i různé hostitele. Pořadí skladeb a playlistů ani možnosti seskupování se nemění. |
| **F02 · opraveno a automatizovaně ověřeno** | Přepínač bez uloženého intervalu opakoval celé audio. Samostatné zachycení obou hranic chybělo a posun rušil i smyčku uvnitř hranic. V `vz2-player.js` se A a B nastavují na kurzoru včetně polohy z vlny, × hranice vymaže. Bez A začne B od nuly, neúplný rozsah vyžaduje B. Aktivace využívá stávající přehrávání intervalů a vlastníka zvuku. Vypnutí, posun mimo rozsah i vstup do Poslechu ponechají hranice. Návrat smyčku nespustí. `vz2_local_player.browser.test.js` s vypnutým zápisem ověřuje návrat z B na A, zoom, nabídku rozsahu a smyčky i přechod do Poslechu. `playback_variant`, `timestamp_replacement_playback` a `share` ověřují také práci se značkami a přijetí odkazu bez automatického startu. Praktickou překážku nasazení musí potvrdit vlastník. |
| **F03 · opraveno a automatizovaně ověřeno** | Přímé otevření stejného souboru bez času polohu zachovávalo. Cesta ze seznamu převáděla chybějícího odesílatele na začátek a znovu aplikovala přenos včetně zrušení smyčky. `vz2.js` a `vz2-player.js` odliší otevření bez času od skutečného předání. U stejné verze a stejného zahrání ponechají přehrávač včetně zoomu, práce a hranic. Jiné zahrání téhož souboru smí mít jiné A. Předaný čas včetně nuly má přednost. Ověřeno přes `local_player`, `listening` a `workspaces` včetně změny zdroje, neúspěšného předání a procházení bez spuštění. |
| **F04 · opraveno a automatizovaně ověřeno** | Při obnově dokumentu už živý přehrávač neexistuje. Převzetí ze seznamu nepřepisovalo URL přijímající karty, takže nové načtení mohlo postrádat identitu příjemce. Přenos bez času také obcházel čtení uložené polohy. `vz2.js` uchová v historii karty identitu zdroje, ověří ji po reloadu proti čerstvému katalogu a respektuje sdílený vstup. `vz2-player.js` ukládá i po dokončeném posunu. Looper a Poslech používají jediný původní klíč s prostředím, uživatelem, nahrávkou, ID, hashem a velikostí souboru. Po dohrání platí nula. `local_player` ověřil návrat na 129,5 s v pauze a explicitní nulu, `listening` izolaci účtů a verzí, `share` přednost cíle odkazu. |
| **F05 · nereprodukováno** | Nesprávný průběžný čas z B06 se nepodařilo vyvolat. `vz2-play-source.js` vymezuje původní osu a `vz2-local-player.js` už odečítal A. Údaje řádku o poloze v originálu jsou absolutní. Ve společném ovládání chyběl posun ±10 s. Doplněn je posun omezený délkou úseku, popis časů pro čtečku a přesné zobrazení konce. Test `vz2_local_player.browser.test.js` ověřuje na modelovém intervalu 750–990 s zobrazení 0:00, 0:10 a 4:00 včetně posuvníku. Na skutečném testovacím WAV ověřuje 127,25 s jako 0:07 z 0:35, oba směry posunu, hranice, otevřený konec do EOF, celý soubor a klip. Předání a odkazy nadále pracují s časem zdroje. Přesná příčina 12B zůstává nedoložená. |
| **F06 · opraveno, vyžaduje praktické ověření** | Číslo pokusu z `php/inc/vz2_timestamps.php` už řeší více souborů zkoušky. Konec dlouhého názvu s číslem se však mohl oříznout a aktivní nadpis pokus nerozlišoval. `vz2-player.js`, `vz2-car-mode.js` a `css/vz2-car-mode.css` ponechávají číslo čitelné a uvádějí je i v nadpisu. Pokud starší data číslo neobsahují, pořadí opakované skladby lze dopočítat pouze v otevřené nahrávce. `vz2_listening.browser.test.js` kontroluje dlouhé názvy, výběr, časy, překryvy a mezery. Barvy zůstávají odvozené od skladby. |
| **F07 · opraveno a automatizovaně ověřeno** | Modální dialog, text a tlačítko již existovaly. Samotná výška okna do 600 px nebo šířka do 950 px mohla na desktopu skrýt celou patičku. Pravidla v `css/vz2-car-mode.css` rozlišují krátká desktopová okna a malé či dotykové displeje. `listening` ověřil skutečný modální stav, přesné upozornění a „Pokračovat v Looperu“ i při 1280 × 550, spojitý zvuk a otočení simulovaného telefonu. |
| **F08 · opraveno a automatizovaně ověřeno** | Před opravou vynucený souběh na indexu zobrazil chybový dialog nad existujícím cílem. Starší odpověď historie přepsala ověřená data odkazu a zrušila načítání řádků. `vz2-history.js` oddělí starší požadavky, `vz2-plays-list.js` sdílí právě probíhající načtení a `vz2-matrix-cell.js` čeká na přesný řádek platné buňky. Odkaz `cell` nese skladbu, zkoušku a volitelně ID zahrání. Sám nepředává čas ani verzi souboru. Kontroly aktuálního zdroje před přehráním a pravidla verzovaných odkazů zůstaly zachované. `vz2_share.integration.js` a `matrix_cell` kontrolují index i `matice.php`, fokus, filtry, zaniklé vazby a zákaz automatického startu. |
| **F09 · opraveno a automatizovaně ověřeno** | Před opravou při výpadku bez kopie přišla pouze zpráva „Nahrávka není v zařízení.“ Chyběla informace o selhání spojení. `vz2-downloads.js`, `vz2-play-source.js`, `vz2-play-preview.js`, `vz2-local-player.js` a `vz2-playlist-store.js` rozlišují selhání připojení, chybějící kopii, problém úložiště, zamítnutí, nedostupný soubor a HTTP chybu serveru. Samotná chyba spojení nedokazuje smazání souboru. `local_player`, `offline`, `matrix_cell` a `playlist_workspace` pokrývají zejména 401, 403, 404, 503 a výpadek po zamítnutí. Výslovný zákaz má přednost před kopií. Rozsah je omezen na již otevřenou aplikaci. |

## Technické nálezy 12A

### T01 · Opraveno, vyžaduje praktické ověření

Playlist původně nabízel pouze potvrzení zahození, při konfliktu chybělo porovnání. Některé cesty poznámek a popisků bylo možné zavřít přímo nebo přes dvouvolbové potvrzení. Opakování po nejasné odpovědi mohlo odeslat další změnu bez ověření předchozího zápisu.

- `js/vz2-playlist-workspace.js` a `php/inc/vz2_playlist_view.php` porovnávají název, popis a pořadí podle výskytů. Zavření změněného editoru nabízí uložení, zahození nebo setrvání. Escape v dotazu ponechá koncept. Během zápisu je zablokováno další odeslání a destrukce konceptu. Po konfliktu či ztrátě odpovědi se načte serverový stav. Uživatel porovná obsah a výslovně převezme revizi. Chybějící či změněný výskyt brání nebezpečnému převzetí.
- `js/vz2-timestamp-editor.js`, `js/vz2-note-editor.js`, `js/vz2-song-details.js`, `js/vz2.js` a `index.php` chrání časové značky, doplňující poznámku, údaje skladby a zkoušky a úpravy názvů a popisků. Doplňující poznámka se převezme do nadřazeného formuláře, který zůstává chráněný. Skrytí zachovaného panelu ani změna zoomu nevyžadují rozhodnutí. Neúspěšná výměna zdroje zachová koncept i po předchozí volbě zahození.
- Ověřeno testy `playlist_workspace`, `index_playlists`, `note_editor`, `annotation_editor`, `playback_variant`, `listening` a `workspaces`. Zahrnují simulovaný zápis playlistu s následnou ztrátou odpovědi, blokaci slepého druhého POST, ruční převzetí, 409 i zachování rozepsaného textu.
- **Mez řešení.** U nově vytvářené položky bez potvrzeného ID uživatel po načtení porovná kandidáty. Shoda názvu sama nedokazuje identitu. Pokud už položka vznikla, neopakovat vytvoření. Serverovou záruku jediného provedení při opakovaném odeslání tato změna neposkytuje. Nezavádí nový registr editorů ani trvalé ukládání konceptů. Stávající pravidla vnitřních voleb Mapy, verzovaných dokumentů a diskuse zůstala zachována.

### T02 · Opraveno a automatizovaně ověřeno

Původní posluchače zůstávaly registrované i bez rozpracované práce. Každý dotčený modul nyní připojuje vlastní funkci podle stavu a po vyřešení rizika ji odpojuje. Vedle editorů z T01 jde o `js/vz2-content.js`, `js/vz2-song-map.js`, `js/vz2-song-map-editor.js`, `js/vz2-downloads.js` a `js/vz2-timestamp-store.js`. Úložiště značek hlásí začátek i konec požadavků. Vyhodnocení počítá i se skrytými panely.

`vz2_note_editor.browser.test.js` sleduje skutečné přidání a odebrání funkcí i zrušitelnost události. `vz2_listening.browser.test.js` ověřuje dva rozepsané panely, vyčištění jednoho, čekající zápis a konflikt. `index-recordings` v testu opakovaných změn zobrazení nevykázal nárůst počtu posluchačů. Prohlížeč nemusí systémovou výzvu ukázat. Skutečné přijetí stránky do bfcache ve Firefoxu a Safari zůstává praktickou kontrolou.

### T03 · Neopraveno, příčina neurčena

| Varianta testu přehrávání | Výsledek |
|---|---|
| Výchozí test ve třech procesech | 26/27, chyba v běhu 5 |
| Dočasná diagnostika volání `pause()`, událostí a Chromium Media přes DevTools | 36/36 |
| Diagnostika bez DevTools | 36/36 |
| Výsledný test samostatně | 3/3 |
| Výsledný test ve třech procesech | 24/24 |

V neúspěšném běhu se opakovaně použil stejný element. Po přerušení požadavku č. 12 převzal zvuk přehrávač č. 13. Po `play` a `playing` kolem 0,007 s následovala `pause` v čase 0,080405 s, bez `ended`. Fronta zůstala ve stavu `ready` s vypnutým záměrem přehrávat. Pozastaveny byly oba přehrávače. Záznam nerozhoduje, kdo pauzu způsobil. Ani dřívější ojedinělý výskyt v 12A neopravňuje k závěru o příčině.

`_pomocne/tests/vz2_playback.browser.test.js` doplňuje zásobník volání pauzy, časy událostí, stav média a číslo vlastníka. Zůstávají kontroly nového i použitého elementu, zrušení asynchronního načítání, pozdních výsledků, EOF, rychlé změny položky a jediného vlastníka. Diagnostika může sama změnit časování. Produkční koordinátor ani fronta nezískaly automatický restart zvuku. Opakování ze složky projektu s nastaveným Chromium a samostatnými protokoly umožňuje tento příkaz.

```bash
seq 1 24 | xargs -P 3 -n 1 bash -c 'timeout 90 node _pomocne/tests/vz2_playback.browser.test.js >"/tmp/vz27-12c-$0.log" 2>&1; echo "$0 $?"'
```

### Dříve uzavřené nálezy

Prošly regrese inventáře a zákazu exportu po odebrání přístupu, úklidu zrušené úlohy, návratu Úseků přes `pageshow`, opožděného čtení IndexedDB, přípravy indexu a Matice, přechodů pracovních prostorů, Nahrávek a historie. Pokrývají je zejména `downloads_panel`, `shared_services`, `segments-picker`, `playback`, `boot`, `matrix_cell`, `workspaces`, `index-recordings` a `history_contract`. Původní opravy z 12A se neopakovaly.

## Ověření a neúspěšné běhy

Izolovaný Linux, Node 24.19.0, Playwright 1.62.1, Chromium 151.0.7922.173 headless, PHP 8.4.27 a MariaDB 11.8.6 na lokálním portu 13306. Všechny zápisy směřovaly do izolovaných testovacích dat nebo simulovaných odpovědí. Produkční soubory a databáze nebyly použity. Přesné cílové verze PHP 8.1.32 a MariaDB 11.4.12 zde nebyly spuštěny. Jediné provozní změny PHP jsou ve výstupní šabloně indexu a playlistu, bez změny SQL.

- Před úpravami prošlo devět cílených sad pro koordinaci, lokální přehrávač, Poslech, pracovní prostory, buňku, offline, poznámky, playlist a seznam zahrání. Původní testy nepokrývaly všechny chyby 12B.
- Standardní rozsah odpovídá [seznamu sad v 12A](vz2.7-etapa-12a-zprava.md#automatizované-kontroly-a-opakovatelnost). Spuštění Node zahrnuje každý `_pomocne/tests/*.test.js` kromě samostatně konfigurovaného `vz2_integration.test.js`. Integrace využívají `VZ2_TEST_SUITE`, `VZ2_TEST_BROWSER`, `VZ2_TEST_DB_PORT` a `AUTH_TEST_DB_PORT`. Autentizace běží přes `php _pomocne/tests/auth_integration.php`.
- **21/21 izolovaných konfigurací, 869 kontrol.** Součet zahrnuje společné úvody jednotlivých běhů. Opakování se do něj nezapočítávají.

| Konfigurace | Počet úspěšných kontrol |
|---|---|
| Základ, účty a soubory | `core/none` 204, `auth` 167, `file-browser` 21, `audio-replacement/none` 22, `play-identity` 24 |
| Nahrávky a Matice | `index-recordings` 23, `recordings-page` 30, `matrix-page` 33, `plays-browser` 38, `history/none` 22, `overview/none` 25 |
| Playlisty | `playlists` 35, `playlist-plays/playlists` 23, `playlist-picker` 29 |
| Časová osa | `segments-picker` 39, `wave-boundaries` 17, `timestamp-intervals` 22 |
| Sdílení a návaznosti | `share/playlists` 32, `best-takes` 23, `hrani` 18, `audit-workflow` 22 |

- Prošly `php -l` pro 98 souborů PHP, `node --check` pro 161 souborů JS, `git diff --check` a `php _pomocne/tools/check_help.php` pro 91 kartiček a 20 JSON souborů bez chyb a upozornění. Prošly rovněž `admin_storage_test.php` (6), `vz2_audio_formats.php` (22), `vz2_mp3_duration.php` a `vz2_song_map.php` (41).
- **Zaznamenané neúspěchy.** Před opravou padly nové kontroly F08 a F09 na falešném dialogu a neúplném sdělení. První dva vývojové běhy lokálního přehrávače odhalily chybějící skript sdílení v testu a odečet před dokončením zoomu. Test nyní načítá službu a čeká na skutečnou změnu rozsahu. První CSS úprava F07 způsobila, že se při 844 × 390 nevešly kapitoly a ovládání. Po opravě podmínky prošla i tato šířka.
- V cíleném běhu `annotation_editor` a prvním úplném běhu `playback_variant` vypršelo čekání na uložení při přímém opakování po výpadku. Obě regrese nyní ověřují porovnání před opakováním a následné uložení. V prvním úplném běhu selhal také `segments.browser`, protože náhrada PHP cyklu v testu vynechala sdílený model řazení načítaný skutečnou stránkou. Po jeho doplnění zůstaly původní kontroly 1/5/10 zachovány. První úplný běh tedy skončil 40/42. Výskyt T03 při zátěži je rozepsán výše.
- **Závěrečný úplný běh Node prošel 42/42.** Po úpravě životního cyklu stránky opět prošly `index-recordings`, `share`, `segments-picker`, `audit-workflow` a `matrix-page`. V dodatečné regresi `share` prošlo i vygenerování a opětovné otevření odkazu přes „Sdílet zahrání“ u obou hostitelů. Samostatný běh `local_player` navíc potvrdil obnovu na 3,125 s bez vstupu do Poslechu i bez ID příjemce v URL. Ve 100 cyklech indexu zůstalo 433 posluchačů před i po testu, bez dalších požadavků na seznam nebo audio.

## Původní kontrolní seznam pro vlastníka

**Před praktickou kontrolou ověřit režim bez zápisu.** Verzovaný `config.vz2.php` již ve výchozím commitu obsahuje `VZ2_WRITES_ENABLED=true`. Pro hostovanou Betu je podle [pravidel nasazení](../../vyjimky-nasazeni.md) nezbytné zachovat `false`. Stav přímo na hostingu se v této etapě nekontroloval ani neměnil.

Použít stávající dostupná data a ponechat Betu bez zápisu. U každé odchylky zaznamenat doloženou verzi souborů, stránku, zařízení, prohlížeč, rozměr okna, zdroj, kroky a očekávaný i skutečný výsledek. Nepřikládat přihlašovací údaje. Kontroly s požadavkem na změnu serverových dat odložit do 12E.

1. **F02, priorita před schválením.** Bez zápisového oprávnění vybrat polohu na vlně, zachytit A, posunout se a zachytit B. Zapnout opakování, spustit zvuk, sledovat alespoň tři návraty. Změnit zoom a posun uvnitř, vypnout, znovu zapnout a přejít do Poslechu a zpět. Zkontrolovat stejné hranice, vypnutou aktivaci a nepřerušený zvuk. Ověřit i existující značku a odkazy na rozsah a smyčku v nové kartě.
2. **F03 a F04.** Vyzkoušet index i samostatné Nahrávky. Otevřít stejné zahrání opakovaně bez předaného času, přejít do jiné skladby, ověřit polohu, zoom a smyčku. Zkusit přenos z pozastaveného přehrávače v čase 0:00 i v jiném čase. Po ručním posunu obnovit kartu bez Poslechu a poté s Poslechem. Ověřit pauzu, přednost explicitního odkazu a návrat na začátek po dohrání.
3. **F05.** Zopakovat přesný scénář B06. Zaznamenat, zda jde o originál, klip nebo celý soubor. U úseku 12:30–16:30 musí ovládání začínat na 0:00 ze 4:00, po +10 ukázat 0:10 a v Looperu 12:40. Ověřit −10, konec, posuvník a otevřený konec. Při rozdílu přiložit snímek celého řádku s technickým rozsahem i oběma časy ovládání.
4. **F01.** U stejných dat jako B04 zaznamenat konkrétní dvojici zkoušek v chybném pořadí, druh nahrávky a zvolené seskupení. Porovnat Nahrávky v indexu i samostatně, propojené vícestopy, Matici a poslední 1/5/10 v Úsecích. Zkontrolovat, že uživatelské pořadí skladeb a položek playlistu zůstalo zachováno.
5. **F06 a F07.** V Poslechu vybrat dlouhý název opakovaný několikrát v jedné zkoušce i přes dva soubory. Zkontrolovat čísla, barvu, popisky a zvýraznění na hranicích. Na desktopu i v nízkém okně ověřit modalitu, větu „Toto zobrazení je určeno především pro poslech na mobilních zařízeních.“ a tlačítko „Pokračovat v Looperu“. Otočit skutečný telefon za přehrávání.
6. **F08.** Na indexu a na `matice.php` zkopírovat odkaz na buňku a na druhé zahrání v ní. Otevřít v nové kartě i s filtrem a otočenými osami, případně na pomalé síti. Očekává se správná buňka, přesný řádek a ticho až do Play. Ověřit případnou volbu mezi originálem a výstřižkem.
7. **F09.** V otevřené stránce ověřit oprávněnou kopii v zařízení a dostupnou nahrávku bez kopie. Odpojit síť, zkusit obě položky, přečíst hlášení a obnovit síť. Odebrání oprávnění a mazání souboru zkoušet pouze izolovaně.
8. **T03 a B15.** U existujícího playlistu při přechodu na další položku na hranici B i na EOF spustit jiný již použitý a pak nový přehrávač. Opakovat s Looperem, Mixérem a Úseky, v popředí i po návratu z pozadí. Při pauze zachytit čas a pořadí akcí, aktivní položku, stav ostatních přehrávačů a dostupné záznamy mediálních událostí.
9. **T01, T02 a zápisy v 12E.** Na Betě bez zápisu ověřit návrat historií a obnovu čisté stránky bez zbytečného varování. Teprve v povoleném prostředí 12E vyzkoušet dvě současné úpravy, zrušení volby Escapem, uložení a zahození, čekající zápis, konflikt dvou účtů a ztracenou odpověď po dokončeném zápisu. Zkontrolovat duplicity, návrat z historie, ochranu posledního konceptu a odpojení ochrany po vyřešení. Ověřit také cílové PHP a MariaDB.

## Hranice etapy

Alfa, hosting, produkční data, souborové úložiště, schéma aplikace i verzovaná konfigurace zůstaly beze změny. Žádné nasazení ani další testovací instalace na hostingu. Samostatné stránky nadále používají sdílené komponenty, starší odkazy a data zůstávají podporované. Bez WaveSurferu, migrací nebo nové architektury. G01–G04 a N01 nebyly implementovány. Etapa 12D nebyla zahájena. Vlastník 12C schválil. Implementace 12D čeká na samostatné zadání a schválení.
