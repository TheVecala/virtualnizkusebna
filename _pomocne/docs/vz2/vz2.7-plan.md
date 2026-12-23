# VZ2.7 · Plán a závislosti

[Aktuální ovládání a ověření následných úprav č. 1](vz2.7-upravy-1.md)

[Ovládání a ověření následných úprav č. 2](vz2.7-upravy-2.md)

[Masterované verze, správa nahrávek a řazení v balíku č. 3](vz2.7-upravy-3.md)

[Bod 25 · Adaptivní nabídka akcí nahrávek](bod25/README.md)

[Fáze 26 · Poslech v autě a hodnocení](bod26/README.md)


Výchozí verze VZ2.6 `d5b79dce`. Etapa 1 [Technická revize](vz2.7-etapa-1-revize-prehravacu.md) dokončena v `e6193f6`. Etapa 2 [Technická příprava a závazná specifikace](vz2.7-etapa-2-zprava.md) byla schválena. [Koordinátor etapy 3](vz2.7-etapa-3-zprava.md) je v `5d31665`. [Etapa 4](vz2.7-etapa-4-zprava.md) zavádí samostatný režim Mixéru. Schválená etapa 4 je v `cd851e7`. [Etapa 5](vz2.7-etapa-5-zprava.md) připojuje lokální přehrávač k samostatným Nahrávkám a předání do Looperu. Schválená etapa 5 je v `9b2230f`. [Etapa 6](vz2.7-etapa-6-zprava.md) připojuje tentýž seznam a přehrávač k oběma výběrům indexu. Schválená etapa 6 je v `17becf4`. [Etapa 7](vz2.7-etapa-7-zprava.md) sjednocuje detail buňky Matice v indexu a na samostatné stránce. Schválená etapa 7 je v `37661ea`. [Etapa 8](vz2.7-etapa-8-zprava.md) přidává Playlisty a živou frontu. [9B](vz2.7-etapa-9b-zprava.md) a [10B](vz2.7-etapa-10b-zprava.md) předcházejí rámcově schválené [11B](vz2.7-etapa-11b-zprava.md). Praktická přejímka těchto tří etap je součástí 12B. Pořadí 1–12 je závazné, technická potřeba změny pořadí nebyla zjištěna.

[12B skončila s výhradami](vz2.7-etapa-12b-zprava.md). Závěrečné zápisové testy a zbývající důležité praktické kontroly se rozhodnutím vlastníka přesouvají do 12E. Beta zůstává bez zápisu kvůli společné produkční databázi a úložišti s Alfou. Automatizované zápisy výhradně izolovaně.

**Vlastník projektu schválil [dokončení etapy 12C](vz2.7-etapa-12c-zprava.md)** po praktickém ověření Bety na commitu `17cd3f9a25c19b4f1f2d5f360985f529e2db413d` při zakázaném zápisu. Výsledek činí 59 OK, 0 chyb a 10 NT. Vlastník prakticky ověřil F01, F02, F03, F05, F07, F08 a F09. F06 ověřil částečně. F04 zůstává prakticky neověřeno. Otevřené kontroly přecházejí do [12E](vz2.7-testovaci-plan.md#otevřené-kontroly-pro-12e).


## Před pokračováním v novém vlákně

Číst `_pomocne/AGENTS.md`, ověřit větev, upstream, stav a aktuální cíl přes fetch. Zkontrolovat změny od poslední dokončené etapy. Číst [specifikaci](vz2.7-specifikace.md), [akce](vz2.7-akce-prehravacu.md) a [testy](vz2.7-testovaci-plan.md). Revize popisuje starší kód a nezávazné varianty. Závazné jsou nové požadavky Z. Sporné podrobnosti N a otázky ve zprávě vyřešit před příslušnou změnou.

## Další etapy

Každá etapa navazuje na přijetí předchozí. Sloupec Vstupy zdůrazňuje konkrétní technické závislosti. Cesty JS jsou vůči `js/`. Testy T jsou rozepsány v testovacím plánu.

| Etapa | Vstupy | Rozsah a dotčené komponenty | Hlavní riziko | Podmínka přijetí | Testy |
|---|---|---|---|---|---|
| 3 · Koordinátor přehrávání | Kontrakt 2, testy výchozího stavu | Vz2Playback, adaptéry současných HTML médií, multitrack.js, vz2-player, audio, car-mode, segments, playlist-queue, best-takes, hrani, vstupní PHP. Pokrýt i nepřímé starty při výměně Blobu a smyčce | Pozdní resume, dvojí capture, znovupřipojení | Všechny cesty startu mají platného vlastníka. Pauza zruší i čekání a pokračování, jediný výstup v dokumentu, žádný samovolný návrat | T3, T0, T12a |
| 4 · Nezávislý Looper a Mixér | 3, oddíly 3–6 specifikace | Samostatný Mixér pod menu místo běžných sekcí, vlastní výběr a automatická paměť sad, nezávislé relace indexu, vz2.js, layout, player, multitrack, timestamp-store/playback/editor, note-editor, car-mode. Zavést ochranu a minimální společnou identitu i dostupnost | Ztráta konceptu, společný kurzor, velké PCM | Přepnutí i skrytí zachová oba stavy. Stejná verze bez resetu, neúspěšná náhrada nic nezničí. Poslech od 10B zobrazuje L, Srovnávač neztrácí náhled | T4a–d, T0, T3, T12a |
| 5 · Společný lokální malý přehrávač | 3–4 | Vz2LocalPlayer, Vz2PlaySource, vz2-play-preview, plays-model/list, downloads, recordings-page a nahravky.php. Přenos do L a vazba řádku | Záměna os, předčasná pauza, vlastnictví DOM | Jedna vybraná položka na seznam, správný interval, souběžné nezávislé sekce, přenos až po úspěchu. Bez fronty v S | T5a–c, T0, T3–4 |
| 6 · Seznam zahrání v indexu | 4–5 | index.php, vz2.js, layout, content, song-map, song-colors, katalog a API plays. Nahradit pouze běžný poslech a propojené řádky | Ztráta správy, starých odkazů, prázdných složek | Funkční parita podle oddílu 7, oprávnění a pořadí původního katalogu, žádné dvě audio cesty u téhož řádku | T6, T0, T5, T11a, T12a |
| 7 · Matice | 5–6 | Vz2MatrixCell, vz2-history, matrix-page, history PHP a matice.php | Záměna buňky, vynechaný mix, pozdní callback | Stejná pravidla v obou hostitelích, zachované akce a informace, zavření ukončí jen S buňky | T7, T0, T3, T5 |
| 8 · Playlisty v indexu | 3, 5–7 | Třetí režim, společný Vz2PlaylistWorkspace, playlisty.php, vz2-playlists, playlist-store/queue, API, akce seznamu | Kolize id, duplicity, přepsání konceptu a fronty | Plná správa, přidání bez odchodu a pauzy, obnova relace bez Play a živá fronta po úspěšném zápisu. Samostatná stránka i host beze ztráty funkcí | T8a–c, T0, T3, T6 |
| 9 · Zdokonalení Úseků | 3–8, schválená revize 9A a specifikace 9B | useky.php, vz2-segments a jeho model, panel, source, timeline, editor. Zachovat specializaci | Ztráta rozsahu či editace ve srovnání | Shoda zdrojů a ochrany, oddělené řádky i L. 9B postupně opraví transport a ochranu, výběr a předvolby, stav a přenos, křivky a ergonomii | T9, T0, T4–5 |
| 10 · Poslech nad Looperem | 3–9, rozhodnutí po 10A | modální zobrazení, kapitoly, paměť Looperu, systémová média | ztráta pozice, zastaralý povel | stejný element a čas, přepnutí za běhu, původní nahrávky zkoušek, bez závislosti na Media Session | T10 A–G, T3, T8, T0 |
| 11 · Jednotné sdílení | 4–10, stabilní směrování všech hostitelů | [Revize 11A](vz2.7-etapa-11a-revize-sdileni.md), Vz2Share, formát share_v=1, přihlášení a adaptéry indexu i samostatných stránek | Ztráta cíle, chybná časová osa, záměna datasetu nebo verze, obcházení práv | Všechny cíle oddílu 8 a historické odkazy po přihlášení, pauza, bezpečná alternativa a ruční kopie | T11a–b, T0, T3–T10 |
| 12A · Technický audit | 3–11, specifikace a zprávy | Audit celé VZ2.7, izolované regrese, opravy jednoznačných technických chyb a příprava podkladů pro 12B | Skryté regrese, zastaralé testy | Doložená zjištění, výsledky, rizika a podklady | T0–T11, technická část T12 |
| [12B · Praktické testování funkčnosti na Betě](vz2.7-etapa-12b-zprava.md) | Schválená 12A | Přejímka celé VZ2.7 včetně odložených 9B, 10B a 11B | Rozdíl hostingu a izolovaných testů | Záznam ověřené verze, akcí a nálezů | Funkční scénáře T0–T12 |
| [12C · Opravy zjištěných funkčních chyb](vz2.7-etapa-12c-zprava.md) | 12B ukončená s výhradami | Opravy podle potvrzených nálezů | Vedlejší regrese | Reprodukce a ověření oprav | Dotčené regrese |
| 12D · Grafické doladění, rozvržení a ergonomie | Schválená 12C | Vzhled, rozložení a ovládání | Regrese na malých displejích | Kontrola cílových zařízení a přístupnosti | T12b a dotčené regrese |
| 12E · Finální regresní testy, nápověda a příprava distribuce | Schválená 12D | Závěrečné zápisové testy, zbývající důležité praktické kontroly, regrese, kartičky, `_pomocne/tools/vz2_release.js`, výjimky konfigurace, manifest a návratová verze | Záměna buildu a nasazení | Ověřený balíček a plán návratu | T0–T12 před nasazením |
| 12F · Nasazení na Alfu a uzavření VZ2.7 | Schválená 12E a souhlas s nasazením | Kontrola prostředí, nasazení ověřeného balíčku a ověření funkčnosti | Ochrana dat a konfigurace | Doložený nasazený commit, manifest a ověření po nasazení | T12b po nasazení |

**Každá část 12A–12F podléhá samostatnému schválení.** Schválení předchozí části samo nepovoluje nasazení.

Každý krok doloží změněné soubory, testy i limity, revizi kartičkové nápovědy, odchylky a samostatný commit. Neodstraňovat historickou cestu, dokud není ověřen poslední spotřebitel. Před nasazením zvlášť rozhodnout o zbývajících nálezech. Žádné automatické nasazení z větve.

## Požadavky pro 12D

Nadále platí G01 (velikost informačního písma), G02 (umístění tlačítka Zpět v Mixéru), G03 (prázdné plochy) a G04 (hlavní rozvržení mobilu na šířku, původně F10). Zadání 12D zahrnuje i N01, kontextové zjednodušení seskupování nahrávek. Před 12D.4 je třeba upřesnit dostupnost celých záznamů vybrané zkoušky.

- **G05 – Sjednocení ovládání smyčky v Looperu.** Seskupit prvky smyčky, sjednotit vzhled, velikost a rozestupy. Na mobilu i desktopu zřetelně odlišit nastavení hranic od aktivace smyčky.
- **G06 – Duplicitní hlášení nedostupnosti nahrávky.** Stejný text se zobrazuje na dvou místech. Odstranit duplicitu a zachovat všechny důležité informace.

[Zadání, vstupní kontrola a plán 12D](vz2.7-etapa-12d-plan.md) rozdělují práci do sedmi samostatně schvalovaných kroků. Vlastník schválil [rozvržení 12D.1](vz2.7-etapa-12d-1.md) podle náhledu. Po kontrole [12D.2](vz2.7-etapa-12d-2.md) vlastník rozhodl vrátit původní velikosti písma a přesunout 12D.4 před 12D.3. Po kontrole [12D.4](vz2.7-etapa-12d-4.md) vlastník schválil pokračování. [Návrat a smyčky 12D.3](vz2.7-etapa-12d-3.md) vlastník předběžně schválil, praktické hodnocení doplní později. [Hlášení 12D.5](vz2.7-etapa-12d-5.md) jsou na větvi beta. Vlastník schválil pokračování. [Vizuální identita 12D.6](vz2.7-etapa-12d-6.md) je na větvi beta. Vlastník odložil vizuální kontrolu a povolil [12D.7](vz2.7-etapa-12d-7.md). [Výsledek celé etapy](vz2.7-etapa-12d-zprava.md) je po implementační stránce uzavřen s výhradami. Praktická vizuální přejímka zůstává otevřená.

## Odložené práce po 12D

Další grafické úpravy jsou pozastavené. Zbývá:

- Přepracovat vzhled a ergonomii ovládání smyček v Looperu.
- Doladit poměr velikostí zobrazovaných ploch a ovládacích prvků uvnitř jednotlivých sekcí na mobilu a tabletu na šířku.
- Dokončit praktickou vizuální kontrolu a hodnocení ikon.

Všechny neprovedené funkční a praktické testy zůstávají otevřené podle [testovacího plánu](vz2.7-testovaci-plan.md) a zpráv jednotlivých etap. Přesun závěrečných zápisových testů a zbývajících praktických kontrol do 12E platí dál.

## Mezietapa mezi 12D a 12E · trvalé přihlášení

Před 12E má přednost trvalé přihlášení podle samostatně schváleného zadání. Vstupní kontrola zdrojů Bety na `8057bcd` ukázala dva body k ověření:

- `php/inc/session.php` přebírá název relační cookie z PHP. Ověřit rozsah a oddělení relačních i trvalých cookies Alfy a Bety včetně souběžného přihlášení a nezávislého odhlášení.
- Verzovaný `config.vz2.php` má `VZ2_WRITES_ENABLED=true`. Ověřit skutečnou ochranu Bety na hostingu. Izolovaně otestovat přihlášení, obnovu relace a odhlášení při zakázaném zápisu uživatelských dat a potvrdit, že zákaz zůstává účinný.

Ověřit kompatibilitu s doloženou nasazenou verzí Alfy nad společnou databází. Případnou migraci připravit a otestovat izolovaně. Produkční migrace vyžaduje výslovné schválení. Po implementaci předložit výsledky automatizovaných testů a návrh bezpečného nasazení včetně návratu k předchozí verzi.

**Rozhodnutí.** Zařazeno po uzavření implementace 12D a před 12E. Přihlášení ovlivňuje vstup na všechny stránky, sdílené odkazy i zápisy z otevřených záložek. Závěrečné regrese 12E tak proběhnou už s novou autentizací. Pořadí ani podmínky schválení ostatních etap se nemění. [Zpráva, omezení a postup nasazení](vz2.7-prihlaseni.md).
