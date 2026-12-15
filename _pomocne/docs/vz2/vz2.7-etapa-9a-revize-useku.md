# VZ2.7 · Etapa 9A · Revize Úseků

[Plán](vz2.7-plan.md) · [Specifikace](vz2.7-specifikace.md) · [Akce A41](vz2.7-akce-prehravacu.md) · [T9](vz2.7-testovaci-plan.md) · [Etapa 8](vz2.7-etapa-8-zprava.md)

## Závěr pro rozhodnutí

Úseky mají zůstat samostatným pracovištěm pro porovnání více řádků, vyhledání míst ve zkoušce a postupné značkování. Doporučuji nejdřív zajistit, aby posun uvnitř úseku nerušil jeho konec, aby výběr značek v jiném panelu neposouval přehrávač a aby změna dostupnosti souboru platila v obou vstupech. Pak sjednotit výběr zdroje a návrat na místo. Při úpravě rozhraní dát přednost dosažitelnosti ovládání před přidáváním dalších nástrojů.

**Rozsah a důkazy.** Po `git fetch origin beta` odpovídal čistý pracovní strom `/workspace/vz27-test8` přesně vzdálené větvi `beta` na `478168d6e19c8501dd9b18b14404fad8a654c29d` (ověření etapy 8 nad `75c7a5b`). Původní lokální větev zůstala na `37661ea` s rozpracovanými soubory. V souladu s pravidly repozitáře jsem ji nepřepisoval. Odkazy na řádky platí pro auditovaný commit. Popis současnosti vychází z kódu. Měření jsou označena zvlášť. Návrhy čekají na schválení. Změněna jen tato zpráva, bez zápisů do databáze, sdíleného úložiště či nasazení.

## 1. Dvě cesty k témuž editoru

| Oblast | Index | Samostatné Úseky |
|---|---|---|
| Vstup a umístění | Volba Úseky v hlavní navigaci, plocha s vlastním záhlavím. Od 1200 px ovládání v bočním panelu, do 767 px v mobilním panelu, mezi nimi v obsahu. `index.php:160,259–261`, `js/vz2-layout.js:6,158–176,299–301`. | Vlastní horní lišta, možnosti stránky, karty Výběr nahrávek a Nastavení včetně ovládání šipkami, Home a End. Od 1050 px samostatný sloupec. `useky.php:28–54`, `js/vz2-segments.js:33–68`, `css/vz2-segments.css:199–202`. |
| První načtení | Při prvním zobrazení vlastní požadavek na katalog. Aktivní nahrávky aktivních i archivovaných kolekcí. Přednost má odkaz, jinak řádek se začátkem skladby nebo první dostupný. Vybraný řádek ještě neznamená Play. | Začíná prázdnou osou. Společný seznam `Vz2PlaysList` s kontextem `segments`, detail přes `vz2_plays.php`, značky přes Store. Přímý odkaz a rozbalení vícestop používají zvlášť katalog. |
| Výběr | Fyzické nahrávky, hledání, filtr skladeb a zkoušek, rádio nebo zaškrtávátka, hromadný výběr. Pouhé filtrování nemění sadu řádků. | Přednost originálu, potom výstřižek, potom samostatný soubor. Originál se páruje přes `history_play_id` a otevře na známém začátku. Zůstává přístupná celá nahrávka. Otevřené řádky lze odebrat jednotlivě. |
| Obnovit | Po úspěchu `load()` volá `clearSelection()`, zastaví zvuk a vyčistí křivky. Průnik ID řádků zachová, případně znovu uplatní odkaz. Při chybě ponechá stará data s upozorněním. | Obnoví seznam a značky aktuálního řádku. Ostatní otevřené řádky tím neprojdou plnou kontrolou. Při přechodu na jeden řádek preferuje aktivní, index volí první v množině. |
| Odchod | Přepnutí plochy zastaví Úseky a zachová jejich DOM. Návrat sám nevolá Play. | Při pagehide zruší čekající otevření a zastaví přehrávání. Mimo návratovou cache prohlížeče zničí seznam, panel a uvolní zdroj. |

Společné šablony jsou `php/inc/vz2_segments_view.php:1–26` a `vz2_segments_controls.php`. Větvení řídí existence `#segments-workspace` a `#segments-plays`. Viz `js/vz2-segments.js:76–115,133–271,492–559,631–710`, `js/vz2-segments-source.js:7–85`, `js/vz2-plays-model.js:6,68` a `php/inc/vz2_play_sources.php:53–65`. Vícestopa poskytne značky a odkaz do Mixéru. Úseky nepouštějí první stopu jako náhradu mixu.

## 2. Pracovní postup, čas a stav

1. **Porovnání.** Jedna nahrávka nebo řádky nad sebou, společné měřítko času nebo každá na celou šířku, čtyři režimy barev, popisky, kompaktní zobrazení a vrstvy úseků, pasáží a poznámek. Při nezávislém měřítku stejná vodorovná poloha neznamená stejný čas. Model rozkládá překryvy do pruhů. Rozlišuje spárované začátky a konce, pasáže, body a neúplné záznamy. Neznámou délku osy odvodí z dostupných časů, minimálně 1 s. Viz `js/vz2-segments-model.js:5–33`, `js/vz2-timestamp-model.js:11–45`.
2. **Umístění kurzoru.** Kliknutí na pruh vybírá značku a podle místa kliknutí nastavuje čas. Aktivace klávesnicí míří na začátek. Dvojklik volá přehrání celého úseku. Časová osa podporuje šipky, Home/End, gesta, kolečko a tlačítka −, + a Celá nahrávka. Pod osou je legenda, nápověda, detail výběru a akce. Viz `js/vz2-segments-panel.js:13–33,66–96,144–163`, `js/vz2-timeline.js:25–92`.
3. **Poslech.** Jeden vlastní HTMLAudioElement pro všechny řádky Úseků. Play požádá `Vz2Playback.forMedia` o právo hrát, ověří zdroj a po čekání kontroluje pořadí a platnost požadavku. Režim `wholePlayback` přehrává od zvolené značky dál, i když původní úsek má konec. Výběr uzavřeného pásu dovoluje opakování. Otevřený konec ani bod smyčku nedovolí. Rozsah kontroluje `Vz2TimestampPlayback` po 25 ms a řeší konec souboru. Interval časovače není zárukou přesnosti. Model používá ms, médium sekundy, jezdec krok 0,1 s a hlavní výpis celé sekundy. Hlasitost a ztlumení patří médiu. Viz `js/vz2-segments.js:318–462,576–595`, `js/vz2-timestamp-playback.js:26–79`.
4. **Vytvoření nebo úprava.** Detail nabízí podle práv nový úsek, pasáž, poznámku, úpravu, doplnění konce a smazání. Nový záznam při poslechu celku přebírá čas média, při výběru intervalu čas výběru a jeho konec. Formulář dovoluje zachytit hranice, zadat přesný čas, skladbu, typ a rodiče pasáže, popisek a poznámku. Má vlastní náhled s křivkou, značkami A/B, posunem ±5 s a zoomem nad adaptérem téhož přehrávače. Viz `js/vz2-segments.js:597–625`, `js/vz2-timestamp-editor.js:46–80,221–244`, `js/vz2-timestamp-controls.js:179–270`.
5. **Uložení.** `Vz2TimestampStore` sdílí seznamy podle nahrávky, ignoruje starší revizi a rozesílá aktualizace. Zápis přes `php/ajax/vz2_timestamps.php` používá `saveInterval` či `saveNote`, smazání kontroluje revizi a vazby přes `removeWithHistory`. Úspěch otevře čistý další formulář. Chyba zachová vstup, 409 dovolí načíst aktuální stav k porovnání a výslovně převzít revizi. Viz `js/vz2-timestamp-store.js:7–87`, `js/vz2-timestamp-editor.js:336–409`.

## 3. Hranice mezi Úseky a Looperem

- **Sdílená data, oddělený zvuk.** Looper má vlastní přehrávač, ruční smyčku, detailní křivku a přepnutí zobrazení na stejný `Vz2SegmentsPanel`. Přes `onViewportChange` propojuje obě projekce jedné nahrávky a zakresluje rozpracované hranice (`js/vz2-player.js:195–203,289–323,538–550`). Úseky mají společný výřez pro srovnávané řádky, jeden aktivní řádek a vlastní adaptér. Koordinátor etapy 3 řídí právo hrát v dokumentu. Výběr, pozici ani čekající formulář neizoluje.
- **Ochrana práce.** Looper má připojený panel, Úseky otevírají modální editor bez panelu. Oba sledují změny vůči výchozím hodnotám, neplatné časy, probíhající uložení a beforeunload. Uložený otevřený interval sám o sobě není změna. Panel má rozšířený postup přes `permit`, samostatný dialog u zavření nabízí potvrzení zahození, při zápisu zavření odmítá. Otevření a odebrání aktivního řádku ze společného seznamu volá `leaveSource`. Katalogový výběr, zrušení všech řádků a úspěšný reload tento krok nemají. Modalita brání běžnému kliknutí pod dialog, ztráta dat při těchto cestách nebyla předvedena. Rizikem je zejména opožděná odpověď během otevření editoru. Viz `js/vz2-timestamp-editor.js:15–44,103–108,297–303,413–466`, `js/vz2-segments.js:140–145,167–172,231–241,492–528,558–559`.
- **Přechod.** Porovnání z Looperu naviguje na `segment_id=recording` a sbalí Looper bez předání aktuálního času. Opačný odkaz se sestaví při výběru. Index jej zpracuje navigací uvnitř dokumentu a před otevřením vyšle `vz2:segments-open-looper`, které zastaví Úseky. Samostatná stránka má obyčejný odkaz do indexu. Není zde potvrzené převzetí jako v etapě 5. Index zpracuje `time_ms` u celé nahrávky, samostatný přímý vstup i u konkrétní značky. Chybějící značka v indexu vyvolá hlášení, samostatná cesta může otevřít celek. Viz `js/vz2.js:328–370,1151–1164`, `js/vz2-segments.js:354–359,463–491,642,684–710`.
- **Offline a verze.** `prepareAudio` využívá `Vz2Downloads.source` a uvolňuje zdroj při výměně i opožděné odpovědi. Lokální kopie v IndexedDB neřeší první načtení stránky, katalogu ani značek. U společného výběru se kontroluje id souboru, SHA-256, velikost a URL. Při Play se ověřuje akce i dostupnost. Při síťové chybě typu TypeError lze použít nezamítnutou lokální kopii, při otevření též záleží na známé verzi a načtených značkách. 401/403/404 nejsou výpadek sítě. Přímý odkaz bez uložené akce a katalog v indexu neprocházejí stejnou validací. Viz `js/vz2-segments-source.js:5–74`, `js/vz2-segments.js:196–213,318–333,404–430`.
- **Křivka.** Přehled vkládá SVG z peaků, má tři paralelní pracovní smyčky na volání a používá `fileWaveform` s `decode:false`. Při chybějících datech zobrazí zprávu. Editor kreslí na canvas a může při chybějících peacích dekódovat celý soubor. To je jiná paměťová zátěž, zejména u dlouhých zkoušek. Cache sdílí rozpracované požadavky. Panel po každém výsledku obnovuje celý obsah. Viz `js/vz2-segments.js:288–317`, `js/vz2-segments-panel.js:34–53,171–175`, `js/vz2-timestamp-controls.js:125–178,263–270`.

## 4. Nálezy podle závažnosti

**Vysoká · funkčně reprodukováno v izolovaném prohlížeči**

| ID | Postup a pozorování | Vysvětlení v kódu |
|---|---|---|
| U1 | Pustit pás t1 (10–65 s), během hry nastavit jezdec na 64,7 s. V 65,55 s zvuk stále hrál, aktivní rozsah už neexistoval. Bez posunu standardní test zastavil i opakoval správně. | `seekPosition` vždy volá `stopRange`, i uvnitř pásu. Zruší hlídání konce bez pozastavení média. `js/vz2-segments.js:116–121,370–392`. |
| U2 | Během hry nahrávky 11 vyslat `vz2:timestamp-selected` pro t3 stejné nahrávky. Aktivní titul se změnil na Pokus 2 a zvuk pokračoval od 80 s. Simulován vstup události, nikoli celý klik v Looperu. | Store sdílí výběr podle nahrávky. Viditelné Úseky volají `panel.select` s výchozí notifikací, tím i `select` a seek. Looper může stejnou událost vydat, opačně sám změní zvýraznění bez seeku. `js/vz2-timestamp-store.js:54–57`, `vz2-segments.js:27–32,334–342,626–630`, `vz2-segments-panel.js:176–183`, `vz2-player.js:313,427,588–592`. V rozporu s cílem T9. |

**Vysoká · zjištěná mezera v kontrole, dopad ověřit**

- **U3.** Index porovnává načtené médium v Úsecích pouze podle URL. `verifySources` aktualizuje katalog, lokální seznam, Playlisty, Mixér a Looper, ale Úseky mají samostatný katalog a neodebírají přímo `vz2:audio-denied`. Při shodné URL se navíc může přeskočit nové získání zdroje. Úplné odvolání relace v indexu naopak odpojí všechna média. Ověřit již připojený Blob při zákazu, změně účtu a hash po návratu sítě. Neprokázán neoprávněný poslech. Viz `js/vz2.js:125–141,394–429`, `js/vz2-downloads.js:41–44`, `js/vz2-segments.js:319–324,404–411`.
- **U4.** Při přechodu na jiný soubor se výběr mění a předchozí zdroj může být uvolněn ještě před úspěchem metadat nového média. Sériová čísla chrání pořadí odpovědí, nezajišťují návrat původní pozice při chybě dekodéru. `js/vz2-segments.js:231–266,322–342,454–461`. Ochranu konceptu při změně zdroje viz oddíl 3.

**Střední · pozorování a nejasná očekávání**

- **U5, měření.** Po kliknutí doprostřed t1, posunu samotného média na 47 s a pauze v 47,14 s další Play vrátil čas na 36,10 s. Při přehrávání se aktualizuje ukazatel, ale ne `selection.time_ms`. Rozsah se spustí od začátku a následně se přiřadí starý čas výběru. Odkaz do Looperu u stejného pásu zůstal na 10 s i po posunu na 64,7 s. Viz `js/vz2-segments.js:354–359,399–403,429–437`. Jde o tři různé časové údaje. Schválit význam pokračování a přenosu.
- **U6, kód.** „Doplnit konec“ předává při editaci do `draft.time_ms` začátek existujícího úseku. Podmínka `draft.time_ms > start` pak při nezměněném začátku nemůže zachytit pozdější kurzor. Ruční zadání zůstává možné. `js/vz2-segments.js:597–605`, `js/vz2-timestamp-editor.js:221–225`.
- **U7, kód.** Samostatná cesta zapíše `waveVersions` před úspěchem. Po chybě může další vykreslení přeskočit opakování až do vypnutí Wave nebo změny verze. Index znovu plánuje řádky při každém renderu i při použití cache. Odebrání řádku maže ID výběru, nikoli všechny položky map `opened`, `sourceActions` a křivek. Riziko růstu metadat a ztráty fokusu po překreslení, bez důkazu úniku dekódovaného audia. `js/vz2-segments.js:153–178,288–317,531–535`.

## 5. Varianty zdokonalení ke schválení

Náročnost je relativní. Malá znamená místní úpravu, střední změnu více spolupracujících modulů a vysoká změnu společného chování obou vstupů vyžadující širší regrese. Pořadí tabulky vyjadřuje doporučenou prioritu.

| Návrh | Přínos | Náročnost | Riziko a podmínka přijetí |
|---|---|---|---|
| U1/U5. Při posunu uvnitř [A,B) zachovat konec i opakování. Mimo pás přejít viditelně na poslech celku. Play po pauze pokračuje od skutečné pozice, dvojklik spustí od A. Předat `position` přímo do `Vz2TimestampPlayback.play`. | Předvídatelný poslech bez krátkého návratu na začátek. | Střední | Souběh seek, EOF a pauzy. Zachovat lístek etapy 3, po pauze nesmí doběhnout start. Otestovat B přesně i otevřený interval. |
| U2. Výběr a náhled rozsahu vázat na konkrétního vlastníka. Sdílet revize a uložené značky, v jiném panelu aktualizovat jen data. | Stejný soubor lze nezávisle zkoumat v obou prostorech. | Střední | Zachovat synchronizaci markerů a pásů uvnitř Looperu. Testovat oběma směry i při sbalení. |
| U3/U4. Použít společné ověření identity z etapy 5 (`Vz2PlaySource`, `Vz2Downloads`), odvolání relace a zdroje jako v etapách 6–8. Připravit nový zdroj mimo aktivní médium, až poté převzít a uvolnit starý. | Shodná ochrana, při běžné chybě zůstane práce na místě. | Vysoká | Dvě krátkodobé reference, rušení opožděných odpovědí. Při výslovném zákazu okamžitě zastavit dotčenou verzi včetně lokální kopie, bez návratu na zakázaný zdroj. Zachovat kontext segments. |
| U4/U6. Pro výměnu zdroje i dialog převzít pravidla ochrany etapy 4. Uložit a pokračovat, Zahodit změny, Zůstat. U „Doplnit konec“ zachytit čas před načítáním a nabídnout jako návrh, pokud patří témuž souboru a je za A. | Méně ručního přepisu, menší nebezpečí ztráty práce. | Střední | Při neplatném čase, 409 a výpadku zachovat koncept. Nezahazovat před dokončením přechodu. Samotné skrytí a uložený otevřený úsek bez dotazu. |
| Sjednotit jednostopý výběr přes `Vz2PlaysList` podle vzoru etap 6–7. Zachovat vedle něj fyzické nahrávky bez vazby, hromadný výběr, filtr kolekcí, řádky bez audia a vícestopy. | Stejná dostupnost a méně dvojí logiky. | Vysoká | Jedna zkouška obsahuje více položek téhož souboru. Řádek podle fyzické nahrávky, místo podle stabilního ID a času. Před odstraněním starého výběru doložit úplnost katalogu a starých odkazů. |
| U5. V relaci stránky držet u každé verze čas, vybranou značku a výřez. Při návratu ověřit verzi, platnost hranic a délku. Výslovný odkaz má přednost. | Obnova po přepnutí řádku či refreshi dat bez automatického spuštění. | Střední | Ve společném měřítku ponechat jeden výřez srovnání. Nepersistovat koncepty, audio ani automaticky aktivní smyčku. |
| Převzít potvrzený přenos z etap 5 a 8 přes `Vz2App.receivePlay` a pro samostatnou stránku `Vz2LocalPlayer.editorBridge` tam, kde existuje odpovídající identita. Předat skutečný čas a známé hranice bez zapnutí smyčky. | Při odmítnutí či blokované kartě zůstane poslech i výběr. | Střední | Ověřit souřadnice klipu, nepřičítat začátek bez průkazu shody. Zachovat původní odkazy i fyzické zdroje bez položky. Sjednocení sdílení patří etapě 11. |
| U7. Evidovat zvlášť načítání, úspěch a chybu peaků. Přidat opakování pro řádek, omezit souběh napříč rendery, obnovit pouze jeho SVG a uvolnit nepotřebné reference. U dlouhých souborů nabídnout práci bez úplného dekódování. | Menší zátěž a stabilnější fokus. | Střední | Nezahodit cache jiného prostoru. Změřit dlouhou zkoušku s chybějícími peaky a pomalou sítí. |
| Desktop ponechat kompaktní. Na tabletu umožnit dočasné skrytí výběru, na mobilu zviditelnit aktivní řádek, čas a Play poblíž osy. Přidat jednoznačnou akci „Přehrát od začátku úseku“ dostupnou dotykem i klávesnicí. | Odpadá nutnost dvojkliku a rolování pod dlouhé srovnání. | Malá až střední | Bez globální lišty a překrytí editoru. Zkontrolovat softwarovou klávesnici, zvětšení písma, návrat fokusu a posun stránky mezi gesty. |

**Ergonomie.** Desktop těží ze současně viditelných řádků. V režimu každé nahrávky na celou šířku doporučuji výslovně označit relativní měřítko. Na tabletu mezi 768 a 1199 px v indexu soutěží výběr o výšku s osou. Na úzké obrazovce se pod 681 px mění mřížka nástrojů, ubývá dílků pravítka a popisky bodů mají nejvýše 75 px (`css/vz2-segments.css:118–136`). U více řádků může detail zůstat pod viditelnou částí. Jde o posouzení rozvržení v kódu, bez uživatelského měření.

**Rozhodnutí před implementací.** Schválit zvlášť pravidla posunu a pokračování, rozsah společného výběru v indexu, předávání aktuálního času oproti začátku značky a chování návratu mezi řádky. Doporučuji začít opravami U1–U4 a regresními testy. Pro další krok vybrat z ostatních návrhů. Malý přehrávač ani playlistová fronta nemají přebírat ovládání osy Úseků. Návrhy nevyžadují novou databázovou strukturu.

## 6. Ověření a navazující testy

**Provedeno.** V čistém stromu z kořene, s dočasným PHP a systémovým Chromiem.

```bash
source /tmp/vz8/env
node _pomocne/tests/vz2_segments.test.js
node _pomocne/tests/vz2_segments.browser.test.js
```

Obě sady prošly. První kontroluje model, párování, chybějící hranice, překryvy a barvy. Druhá používá zachycené HTTP, generovaný WAV a peaky. Ověřila výběr, měřítko, filtry, zoom, základní konec a opakování, mobilní rozměr, vícestopu, události a selhání obnovy. **Omezení** v `vz2_segments.browser.test.js:11–20` spočívá ve spojení fragmentu indexu s obalem samostatné stránky bez samostatného výběru. Nejde o kompletní test obou stránek. Dvě dočasné sondy přes Node na stdin navázaly na prvních 112 řádků tohoto testu. U1 vyvolala událost input na `#segments-seek`, U5 nastavila čas média, dvakrát aktivovala `#segments-play` a poté vyslala událost U2. Sondy neměnily soubory testů. Neběžely zápisy, přihlášená integrace, skutečná zařízení ani měření spotřeby paměti.

**Doplnit po schválení do T9**, v obou skutečných hostitelích, s vazbou na T0 a T3–5. Pro samostatný výběr navázat na `_pomocne/tests/vz2_segments_picker.browser.js`.

1. Zopakovat U1, U2, U5 s reálnými ovladači, včetně změny výběru stejné nahrávky v Looperu, překrývajících se pasáží, dvojkliku, otevřeného konce a EOF. Jediný zvuk, druhý prostor drží čas i smyčku. Zadržet metadata, IDB a Play, odejít během čekání.
2. Vystřídat A → B → A, pomalé B a následné C, srovnání → jeden řádek, refresh, starý odkaz i chybějící značku. Ověřit klip versus originál, platný a chybný čas, vícestopu pouze přes Mixér, konflikt s rozepsaným Looperem.
3. Na izolovaných datech ověřit vytvoření, doplnění a smazání s vazbou, změnu oprávnění, hosta, neplatný konec, 409, zadržené uložení a síťovou chybu. Po chybě zachovat povolený koncept. Zkontrolovat i návrat fokusu po Escape.
4. Odpojit síť před a po Play, vadná lokální kopie, výměna hashe, 401/403/404/503, zamítnutí následované odpojením, opětovné připojení. Zakázaná verze nesmí pokračovat ani z Blob URL.
5. Ověřit 320/390, 768/820, 1050, 1199/1200 a 1440 px, rotaci, ovládání bez myši a dlouhé řádky. Porovnat počet požadavků, přestaveb DOM a paměť po opakovaném zapnutí Wave a odebrání řádků.

## 7. Otevřené problémy VZ2.7 převzaté z etapy 8

Jde o [původní výsledky etapy 8](vz2.7-etapa-8-zprava.md), v 9A bez dalšího běhu. Žádná sada nebyla vypnuta.

| Evidence v `_pomocne/tests/` | Stav a další ověření |
|---|---|
| `vz2_boot.browser.test.js:77` | Timeout startu. Doplnit současné PHP fragmenty do přípravku a znovu ověřit boot a obnovu. |
| `vz2_workspaces.browser.test.js:255` | Timeout nad neúplným HTML. Převést na aktuální šablonu a zachovat kontroly přechodů, rozložení a fokusu. |
| `vz2_recordings.browser.js:28` | Po 143 kontrolách čeká na historický selektor .recording-title. Ověřit kartu ve Správě a zvlášť řádek v Poslechu, dokončit zbývající kontroly. |
| `vz2_playback.browser.test.js`, interrupted auto-next | Nepravidelné selhání stále nevysvětleno. Ani 16/16 úspěšných zátěžových běhů nevylučuje závod. Zachovat aserce a diagnostiku pořadí při ruční změně, pauze a úpravě fronty během automatického přechodu. |

Safari bude řešeno samostatně. Etapa 9A končí touto revizí.
