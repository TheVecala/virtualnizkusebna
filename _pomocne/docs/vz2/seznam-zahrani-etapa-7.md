# Seznam zahrání – etapa 7

## Výsledek a rozhodnutí

Čtyři samostatné stránky sdílejí identitu zahrání, čtecí projekci a komponentu seznamu. Integrované ověření s fyzickým audiem potvrdilo cestu od timestampu v Úsecích přes Nahrávky a Matici až do uloženého playlistu. Před nasazením je třeba potvrdit skutečné revize Alfy a Bety, provést akceptaci na oddělené instalaci a naplánovat společné zastavení zápisů. Na produkční databázi nebyla provedena migrace a na hosting nebyl nasazen kód.

| Oblast | Stav | Podklad nebo podmínka |
| --- | --- | --- |
| Implementační dokončenost projektu | Schváleno | Čtyři samostatné stránky, společná komponenta, sdílený resolver a zachované rozhraní indexu. |
| Zdrojový kód | Schváleno s podmínkou | PHP 8.1 a Chromium ověřeny izolovaně. Pro vydání zbývá akceptace na konkrétních zařízeních a omezená kontrola starších cest indexu. |
| Databázová migrace | Schváleno s podmínkou | Úspěšná migrace i obnova na stejné verzi řady MariaDB. Pro provedení jsou nutné aktuální diagnostika při odstavených zápisech, konečná záloha a doložená kompatibilita obou instancí. |
| Distribuční balíček | Schváleno s podmínkou | Úplný kandidát s manifestem a kontrolními součty. Seznam cest k odebrání na Alfě vyžaduje doloženou referenci a porovnání s inventářem instalace. |
| Příprava provozního ověření | Schváleno | Připravené podklady pro hosting i uživatelskou akceptaci. Výsledky skutečného hostingu zůstávají neověřené. |
| Produkční nasazení | Neschváleno | Chybí důkaz o nasazených revizích, ověřený plán odstávky a záloh na hostingu, schválená akceptace a výslovný souhlas s nasazením. |

## Revize a rozsah

- Výchozí `origin/beta` a HEAD izolované čisté větve `etapa-7` byly `2a1747790fed4da2b56e30740e911d457607a651`. Jde o dokončenou etapu 6. Výsledná revize je závěrečný commit etapy 7, který obsahuje tento dokument. Přesný hash poskytuje manifest a příkaz `git log -1 --format=%H -- _pomocne/docs/vz2/seznam-zahrani-etapa-7.md`.
- Výchozí reference celého projektu je `e2b4ee42cabed5bfcb13bdf8d6459de325d972ce`. Samostatný inventář zahrnuje dvanáct commitů a devadesát změněných cest před etapou 7. [Inventář](seznam-zahrani-etapa-7-zmeny.md)
- Audit navazuje na [etapu 1](seznam-zahrani-audit.md), [etapu 2](seznam-zahrani-etapa-2.md) a integrační dokumentaci [Nahrávek](seznam-zahrani-etapa-3.md), [Playlistů](seznam-zahrani-etapa-4.md), [Úseků](seznam-zahrani-etapa-5.md) a [Matice](seznam-zahrani-etapa-6.md). Používá izolovanou databázi, vlastní testovací data, skutečné PHP endpointy a syntetické fyzické WAV.

## Architektura a datový kontrakt

| Vrstva | Výsledek auditu |
| --- | --- |
| Identita | Primárním záznamem zahrání je `vz2_rehearsal_plays.id`. API verze 1 odlišuje `play:<id>` od `recording:<id>`. Platnost a zachování identity určují explicitní FK a začátek timestampu. Výstřižek připojený explicitní vazbou se promítá do stejné položky. Dvě samostatné nahrávky si ponechají vlastní identitu i při shodě názvu nebo hashe. [Projekce](../../../php/inc/vz2_plays.php) · [API](../../../php/ajax/vz2_plays.php) |
| Resolver | `vz2_play_source` počítá časový rozsah a stav každého zdroje, `vz2_play_resolve` vybírá zdroj pro akci. Běžný poslech preferuje klip před originálem. Úseky mají přednost originálu. Přidání do playlistu vyžaduje dostupný klip, použitelný uzavřený interval nebo samostatnou mono nahrávku. Vícestopá položka zůstává vazbou do Mixéru. Uložené playlistové zahrání nyní rovněž používá stejný výběr. Hranice jsou v milisekundách. Příliš dlouhý konec se omezí známou délkou, neplatný rozsah se vyřadí z přehrávání. [Resolver](../../../php/inc/vz2_play_sources.php) · [Uložené playlisty](../../../php/inc/vz2_playlists.php) |
| Kontrakt API | Seznam obsahuje normalizované skupiny, položky a mapu souborů. Identifikátor, vztahy, `available`, `preferred_source`, `range` a `actions.*.allowed` umožňují rozlišit obsah, stav audia, konkrétní použití i oprávnění. Volitelné konce a vztahy používají `null`. Snapshoty drží historické názvy a uložená playlistová položka bez cíle zůstává viditelná s historickou informací. Detail má dotaz omezený identitou, zahrnuje delší popisy a poznámky z intervalu bez pravé hranice. Formát čtecího endpointu zůstává ve verzi 1. [Projekce](../../../php/inc/vz2_plays.php) · [Regrese kontraktu](../../tests/vz2_plays.integration.js) |
| Vykreslení | `Vz2PlaysList` sdílí model pořadí, vyhledávání a filtrů, řádky, ovládání, stav detailů a barvy podle ID skladby. `localStorage` odděluje preference podle stránky. Rozbalení je v paměti komponenty, oddělené podle pohledu. Vyhledávání ho dočasně překryje. Matice používá plochý detail omezený dvojicí ID. [Model](../../../js/vz2-plays-model.js) · [Komponenta](../../../js/vz2-plays-list.js) · [Barvy](../../../js/vz2-song-colors.js) |
| Hostitelé a přehrávání | Nahrávky, zdrojový náhled Playlistů a samostatná Matice používají `Vz2PlayPreview` a společné přehrávací funkce. Úseky čtou volbu resolveru pomocí `Vz2SegmentsSource` a vlastní dopravní logika editoru zachovává kurzor a přehrávání od značky. Matice v indexu si ponechává stávající adaptér, mřížka a editační ovládání jsou sdílené s novou stránkou. Statistiky a vícestopé vazby pocházejí z historie. [Nahrávky](../../../js/vz2-recordings-page.js) · [Playlisty](../../../js/vz2-playlists.js) · [Úseky](../../../js/vz2-segments-source.js) · [Matice](../../../js/vz2-matrix-page.js) · [Mřížka](../../../js/vz2-history.js) |

Nové stránky načítají své hostitele a příslušné moduly samostatně. Testovaný kontrakt pro budoucí index už poskytuje předání zdroje s hranicemi, oddělené přehrávací akce a adaptér Matice. Při sjednocování indexu je potřeba připojit společný Looper a životní cyklus jeho pracovních ploch, včetně zastavení a uvolnění zdroje při přechodu. Finální integrace je samostatný krok.

## Databáze, historie a životní cyklus

Migrace 016 mění `vz2_rehearsal_plays`. Index `uq_vz2_play_start` zaručuje nejvýše jedno zahrání na explicitní začátek, `uq_vz2_play_clip` výhradní přiřazení klipu. CHECK omezení vynucují společnou přítomnost skladby a jejího snapshotu a přípustný tvar zdroje i intervalu. Kód navíc ověřuje druh kolekcí, shodu nahrávky s časovými značkami, párování, časové pořadí a revize. Závislosti historie mají restriktivní FK. Uložená playlistová položka si při smazání odkazovaného záznamu ponechává snapshot a získá NULL ve FK. Nejlepší zahrání používají kaskádu na odstraněnou identitu a zachovávají existující pořadí při dočasné nezpůsobilosti. [Migrace](../../migrations/016_vz2_play_identity.sql) · [Intervaly](../../../php/inc/vz2_timestamp_intervals.php) · [Historie](../../../php/inc/vz2_history.php) · [Nejlepší zahrání](../../../php/inc/vz2_best_takes.php)

| Přechod | Dopad na konzumenty a data |
| --- | --- |
| Založení začátku, doplnění konce, přiřazení, přeznačení, odebrání skladby, změna času | Úseky aktualizují stejný `history_play_id` a vyvolají `vz2:timestamps-saved`. Nahrávky a zdrojový seznam Playlistů aktualizují projekci a použitelnost. Matice a Nejlepší zahrání přijímají jen způsobilé přiřazené uzavřené nebo klipové identity podle tradičního predikátu. Již uložený playlist a skryté pozice žebříčku drží stejné FK. |
| Připojení nebo odpojení klipu | Historie změní zdroje při zachování identity, pokud zůstává platný interval. Běžný poslech změní preferenci, Úseky dál používají originál. Samostatnou identitu bez intervalového zdroje nelze ponechat bez jediného záznamového zdroje pouhým odpojením. |
| Odstranění časového úseku | Pokud zůstane klip, historie může zůstat jako klipová položka. Bez zdroje se úsek a jeho identita odstraní. Uložený playlist si ponechá snapshot. |
| Odstranění audia | Zůstávají identita, metadata a historie. Může se použít druhý platný zdroj. Bez zdroje se položka historicky zobrazí šedě, přidání je zablokované; Matice zachovává příslušný historický počet. |
| Úmyslné odstranění zahrání | Historie i seznam položku přestanou zobrazovat. Playlist zachová snapshot, žebříček ztratí smazanou položku kaskádou. Odstranění identity z Matice samo o sobě nesmaže zvukový soubor. |
| Přesun zdroje, archivace | Povolený přesun aktualizuje související kolekci bez změny identity. Neslučitelný přesun je blokovaný, u klipu svázaného s úsekem může být vyžadováno odpojení. Archivovaná skladba zůstává v historii a dostupné audio čitelné. Úplné smazání nahrávky nebo zkoušky s historickou vazbou je blokované před změnou souborů. |

Prohlédnuté zapisovací vstupy pracují přes `vz2_timestamp_mutate`, `vz2_history_write`, `vz2_write` a operace ve `vz2_storage.php`. Přesný dopad na Matice a žebříčky pokrývají samostatné integrační sady i průřezový test. [Zápisy timestampů](../../../php/inc/vz2_timestamp_intervals.php) · [Souborové operace](../../../php/inc/vz2_storage.php) · [Průřezový test](../../tests/vz2_audit_workflow.browser.js)

## Bezpečnost a offline dostupnost

- Server ověřuje přihlášení i při přímém čtení historie, detailu a audia. Práva zápisu rozlišují hosta, muzikanta podle oprávnění a vlastníka, administrátora i režim pouze ke čtení. Zapisovací endpointy kontrolují CSRF nebo používají stávající autentizovanou zapisovací bránu a revize. Integrační sady pokrývají odmítnutí nepřihlášeného uživatele, hosta, cizí editace a zastaralé revize. [Brána VZ2](../../../php/inc/vz2_core.php) · [Endpoint audia](../../../php/ajax/vz2_files.php)
- ID a kontexty validuje PHP. SQL používá vazby parametrů a povolené hodnoty, výstup seznamu neobsahuje interní cesty. DOM zobrazuje uživatelské názvy a popisky jako text. Fyzickou cestu omezuje ověřený kořen. Pokud je jednotlivá cesta vadná, projekce i katalog ji odstaví a alternativní zdroj zůstane použitelný. Souborový endpoint vadný soubor odmítá. Ověření pokrývá vybrané hranice této funkcionality a přístup ke skutečným souborům v izolované kopii. [Čtecí endpoint](../../../php/ajax/vz2_plays.php) · [Katalog](../../../php/inc/vz2_catalog.php) · [Fyzické cesty](../../../php/inc/vz2_storage.php)
- Úplné mazání kontroluje historické vazby při přípravě a opět při spouštění operace. Izolovaný test reprodukoval blokaci před fyzickou ztrátou, opakování i souběh. Ověřil také mazání jednoho audia, archivaci nebo přesun, odpověď Range, výměnu verze a zachování fyzických souborů při blokovaném smazání zkoušky. [Regrese identity](../../tests/vz2_play_identity.integration.js) · [Výměna audia](../../tests/vz2_audio_replacement.integration.js)
- Zelená tečka označuje přesnou lokální kopii pro právě vybraný zdroj, červená dostupný serverový zdroj bez odpovídající lokální kopie a šedá nepoužitelný zdroj. Lokální klíč pokrývá prostředí, soubor a jeho verzi. Ověřují se velikost a hash, stará kopie po výměně nenahrazuje novou. Výslovné zamítnutí serverem má přednost. Krátký výpadek u již načtené relace umožňuje validní místní zdroj. Úplné otevření stránky offline současná architektura neposkytuje. Uložená fronta Playlistů potřebuje online vyřešení položky, offline náhled zdroje v editoru je samostatná akce. Místní obsah prohlížeče nelze vzdáleně vymazat na již odpojeném zařízení. [IndexedDB stahování](../../../js/vz2-downloads.js) · [Náhled](../../../js/vz2-play-preview.js) · [Fronta](../../../js/vz2-playlist-queue.js)
- Komponenta ukončuje požadavky na detaily a sledování stavu při zrušení. Přehrávač při změně zdroje ruší předchozí požadavek či přehrávání a uvolňuje objektové URL. Testované pozdní odpovědi nepřepsaly novější akci. Matice drží jednu projekci a jednu instanci detailu, změna dat vyvolá cílené zneplatnění projekce. [Seznam](../../../js/vz2-plays-list.js) · [Hostitel Matice](../../../js/vz2-matrix-page.js)

## Integrační a regresní ověření

Použito 64bit PHP **8.1.2-1ubuntu2.29** s mysqli, MariaDB **11.4.12-MariaDB-ubu2404**, InnoDB a Chromium **151.0.7922.173**. Browserové sady používají skutečná API a WAV; samostatná sada vizuálního editoru a starší offline fixture mají vlastní klientský hostitel. Doplňkové engine Firefox a WebKit nešlo stáhnout kvůli HTTP 403 od CDN. Safari ani skutečný iOS v izolovaném Linuxu nebyly k dispozici. Verze PHP 8.1.32 z hostingu a chování hostingu vyžadují provozní zkoušku.

| Sada | Ověřené kontroly | Pokrytí |
| --- | ---: | --- |
| Obecná integrace | 204 | HTTP, přihlášení, práva, katalog, přílohy, audiosoubory, mapy, režimy prostředí a audit zápisů. |
| `plays-browser` | 39 | Všechna čtyři rozhraní, data, řazení, synchronizace, oprávnění, přesné verze cache, síťové chyby, velká sada a Matice. |
| `audit-workflow` | 22 | Průřezový scénář, anonymní deep link po přihlášení, originál i klip, uložení a přesný poslech v playlistu, výpadek zdrojů, odstranění a responzivita. |
| `recordings-page` / `playlist-picker` / `playlists` | 30 / 29 / 33 | Náhled, role, scroll, preference, ukládání a přehrávání starších i nových položek. |
| `segments-picker` / `intervals-server` | 34 / 22 | Běžný prázdný vstup, deep link, originál, klip, přesný posun včetně hodinového audia, editace, lokální soubor a závody odpovědí. |
| `matrix-page` / `history` | 33 / 27 | Samostatná a původní Matice, počty, více zahrání, historie, transpozice, mobil, detail, přehrávání, geometrie, Mixér a úpravy. |
| `play-identity` / `play-migration` / `best-takes` | 24 / 26 / 23 | Stabilní vazby, souběh a ochrana audia, obnova, backfill, pozice žebříčku a práva. |
| `audio-replacement` / `file-browser` | 22 / 21 | Platnost hashe, staré URL, skutečná výměna souborů, soubory a přílohy, odkazy ze společné navigace. |
| Editor a distribuce | Dvě samostatné zkoušky | Syntetický prohlížečový editor otestoval výběr, barvy, zoom a audio. Distribuční test ověřil 220 cest a kontrolní součty podpůrných souborů. |

Čísla jsou počty kontrol hlášené jednotlivým během. Více sad sdílí prvních 16 kontrol infrastruktury; opakované běhy se do tabulky znovu nepočítají. Ve čtyřech skutečných stránkách ověřeny šířky 1 440, 1 200, 820, 500, 390, 350 a 300 px bez horizontálního přetečení dokumentu. Testy dále prošly klávesový vstup, focus, scroll Playlistů, změnu orientace rozložení přes viewport a místní dotykové scénáře Matice. Reálné dotykové ovládání a média na iOS jsou položky uživatelské zkoušky. [Průřezové testy](../../tests/vz2_audit_workflow.browser.js) · [Matice](../../tests/vz2_matrix_page.browser.js) · [Akceptace](seznam-zahrani-etapa-7-uat.md)

Dosavadní index prošel cílenými zkouškami Matice, obou poloh Looperu, přehrávání, navigace do Mixéru a Úseků. Serverová integrace pokrývá katalog, soubory, přílohy, mapy a správu přístupu. Doplňkové prohlížečové běhy ve stejném prostředí porovnaly čistý výchozí commit s kandidátem. [Evidence závad](../../chyby-pro-dota.md)

| Doplňková sada | Výsledek porovnání |
| --- | --- |
| Přehled | V obou revizích selhala stejná kontrola počtu sloupců a šířky filtru. Serverové kontroly přehledu před ní prošly. |
| Texty, akordy a diskuse | V obou revizích prošel konflikt a obnova dokumentu, zachování textu a akordů při změně mapy a konflikt příspěvku. Obě čekání skončila na očekávaném tlačítku Nápady. |
| Mapa skladby | V obou revizích prošla editace, mobilní poslechové prvky, Undo, obnova i konflikt. Diagnostický běh v dočasných kopiích počkal na asynchronní aktualizaci `aria-expanded`. Menu se otevřelo v obou revizích a obě pak selhaly ve stejné kontrole rozestupu tlačítek mobilní nabídky. |
| Looper | V obou revizích selhalo očekávání uložených serverových peaků. Přehrávání v indexu prošlo v sadě Matice. |
| Nápady | Obě revize skončily na stejné kontrole stavu panelu před dalším scénářem. |
| Dosavadní Nahrávky indexu | V obou revizích prošlo nahrávání, pořadí ovladačů přehrávače, sbalování a zachování běžícího přehrávání. Obě skončily na stejném očekávání popisku první akce. |

Akceptace na hostingu pokrývá nalezené mezery a ruční průchody Nápady, nápovědou a prací ve všech kontextech Mixéru. Starší testy timestampů a syntetického offline indexu zůstávají otevřené. [Akceptace](seznam-zahrani-etapa-7-uat.md)

## Výkon

Zátěžová sada zahrnuje 2 520 testovacích zahrání, 120 nových WAV a po rozložení Matice 36 dalších skladeb a 50 zkoušek. PHP časy jsou mediány sedmi běhů se serializací, SQL je rozdíl `Com_select` na stejném spojení. Prohlížeč měří konkrétní klientské úkony a síť v lokálním prostředí. Gzip je výpočet nad skutečným HTTP tělem. Hostitelské nastavení komprese se tím neověřuje.

| Projekce | SELECT | Nekomprimovaná odpověď | Gzip | PHP |
| --- | ---: | ---: | ---: | ---: |
| Seznam, 18 položek, 12 souborů | 5 | 30 642 B | — | 2,94 ms |
| Seznam, 2 658 položek, 132 souborů | 5 | 3 652 549 B | 98 225 B | 90,99 ms |
| Detail, malá a velká sada | 5 / 5 | 2 837 B | — | 3,06 / 2,52 ms |
| Matice, 2 080 buněk, 2 529 zahrání | 10 | 3 277 815 B | 83 054 B | 97,82 ms |

Malá Matice také použila 10 SELECTů a zpracovala odpověď za 5,15 ms. Prohlížeč postavil velkou mřížku za 601 ms, první buňku s projekcí otevřel za 254 ms. Po 12 cyklech otevření a zavření detailu a vynuceném GC zůstalo 7 099 DOM uzlů a 2 216 listenerů. Použitá JS halda měla 8,51 MB před a 8,85 MB po. Prohlížeč požádal o společnou projekci jednou. Vzorek pokrývá krátké opakované použití.

| Chromium v ms | Malý, lokálně | Velký, lokálně | Velký, pomalý přenos |
| --- | ---: | ---: | ---: |
| HTTP seznam a přečtení těla | 93,7 | 398,5 | 2 092,7 |
| Parsování JSON | 0,4 | 14,1 | 15,6 |
| Inicializace | 10,6 | 24,2 | 19,1 |
| Rozbalení skupiny | 2,7 | 149,0 | 104,8 |
| Změna pohledu | 0,5 | 9,7 | 10,0 |
| Změna filtru | 0,1 | 0,7 | 0,5 |
| Hledání | 0,1 | 7,6 | 9,9 |
| Načtení detailu | 65,2 | 31,6 | 126,3 |

Výsledek společného seznamu je srovnatelný s etapou 2D (pět SELECTů, stejných 3 652 549 B a velká projekce kolem 94 ms PHP v tehdejším prostředí). Velká skupina má 2 529 řádků a přibližně 35,6 tisíce prvků; otevření může být znatelné na slabém zařízení. Při inicializaci zůstává 45 prvků a žádná položka. Měření před první akcí nevyžádalo audio, waveformy, detail všech položek ani požadavek na každý soubor. Samostatné Úseky zopakovaly výsledek etapy 5 s jedním načtením projekce, bez katalogu, audio souboru a timestampů při startu. Přepnutí zahrání v otevřeném zdroji nepřidalo požadavek na media ani timestampy. [Měření](../../tests/vz2_plays.integration.js) · [Dřívější srovnání](seznam-zahrani-etapa-2.md#vizuální-ověření-a-měření) · [Úseky](seznam-zahrani-etapa-5.md#výsledky-ověření)

Samostatné Úseky v průřezovém testu otevřely zdroj na požadované pozici za 58 ms od klávesové akce. Uložení změny rozsahu a přečtení aktualizované projekce trvalo 61 ms. Jde o jeden místní průchod. Simulace s latencí 120 ms a přenosem 2 MB/s použila nekomprimované JSON. Výpadky, HTTP 503 a zpoždění pokryly místní poslech, obnovu projekce, přepínání zdroje, detail i zachování rozepsaného stavu. Časy ukládání po nestabilní síti a vícehodinová relace nebyly měřeny jako samostatný benchmark. Starší katalog teď načítá timestampy dávkově a zachovává metadata pro existující klienty. Uložené zdroje Playlistů mají konstantní počet dotazů a kontrolují širší katalog, takže jejich cena roste s daty. [Průřezové měření](../../tests/vz2_audit_workflow.browser.js)

## Migrace, obnova a stav hostingu

Zkouška vytvořila předmigrační schéma po 015, pořídila logický MariaDB dump a obnovila jej do druhé izolované databáze. Prošla shoda dumpu a kontrolního výstupu, zachování existujících ID, audia v metadatech, timestampů, playlistů, žebříčků a cizích klíčů, odmítnutí duplicitního začátku a požadovaný backfill. DDL a transakční INSERT byly testovány také odděleně: přerušení před commitem DML zanechalo dokončené DDL, diagnostika určila mezistav a samotný INSERT doplnil správné řádky. Další provedení části DML vložilo nula řádků. Celá migrace obsahuje ALTER s implicitním commitem. Obnova používá předmigrační zálohu. [Test obnovy](../../tests/vz2_plays_restore.integration.js) · [Kontrolní SQL](../../sql/seznam-zahrani-kontrola.sql)

Výstup Admineru z `18810_VZ2` potvrzuje **11.4.12-MariaDB-log, InnoDB a schéma před 016**. Nový výpis ukazuje 125 existujících zahrání, 273 timestampů, 2 playlisty s 10 položkami a 6 žebříčků se 14 položkami. Kontroly duplicit, porušených vazeb a nedokončených operací vrátily nulu. Chybí přesně **17 otevřených nepřiřazených identit**. Pokud se stav do odstávky nezmění, po migraci bude **142 identit a Matice nadále 125 zahrání v 62 buňkách**. Ve výpisu byly databázové stavy souborů. Fyzickou existenci a přístupnost ověří provozní test. Před a po migraci se porovnají exporty otisků a pozice při odstavených zápisech. [Plán a referenční počty](seznam-zahrani-etapa-7-nasazeni.md#referenční-snímek-z-admineru)

Tag `VZ2.5` a dostupná reference Alfy v repozitáři ukazovaly na `0a2489dd435d41264c09e75a5527dd272c2bf998`. Audit repo revize tohoto tagu potvrdil staré zapisovací chování při odebrání přiřazení a při ukládání nových začátků. Tato verze není vhodná pro zápisy do společného schématu po 016. Repo Beta při zahájení byla `2a1747790fed4da2b56e30740e911d457607a651`. Pro nasazený kód obou adres chybí doložený manifest. Projektové nastavení počítá se sdílenými daty a úložištěm, vlastník musí potvrdit právě používané konfigurace. Starý zapisující kód musí být odstaven na všech instancích sdílejících DB. Seznam nových, změněných a zastaralých cest na Alfě vznikne porovnáním skutečně nasazené revize a manifestu. [Pořadí odstávky a obnova](seznam-zahrani-etapa-7-nasazeni.md) · [Hosting](seznam-zahrani-etapa-7-hosting.md)

## Zjištění, opravy a rizika

| Priorita | Zjištění | Stav a důkaz |
| --- | --- | --- |
| P0 | Starší aktivní zapisující kód po 016 může porušit jednotnou historii. | Blokátor nasazení. Koordinované zastavení zápisů a výměna všech zapisujících instancí jsou v postupu. Doložit provozní revize. |
| P0 | Dřívější mazání zkoušky mohlo odstranit soubory a skončit chybou databáze. | Oprava etapou 2A.2, potvrzená znovu fyzickými WAV, testem souběhu a opakováním. Čeká na nasazení kompatibilního kódu a provozní ověření. |
| P1 | Výslovné zamítnutí zdroje mohl při dalším výpadku obejít náhled přes dříve stažený soubor. | Opraveno v `Vz2PlayPreview`. Pro stejnou položku, kontext a verzi přetrvá odmítnutí do úspěšného ověření. Nová regrese nejprve reprodukovala chybu na výchozím kódu. |
| P1 | Po otevření Úseků a načtení samotných metadat se Chromium v některých bězích nepohnulo z přesunuté pozice ani po výslovném Play. | Po zahájení akce Play se audio načítá v režimu auto. Výběr zůstává pozastavený a načítá metadata. Integrační běh `segments-picker` potvrdil pokračování za hranici zahrání a opětovné použití stejného souboru. |
| P2 | Uložený playlist řešil zdroj jinými pravidly; vadná cesta klipu mohla odmítnout celý výpis, podobně v katalogu. | Společný serverový resolver u uložených zahrání. Vadná jednotlivá cesta je nedostupná, původní validní zdroj se přehraje. Průřezová regrese ověřila také odpověď historie Matice a zachování ID playlistové položky. |
| P2 | Přesný odkaz do Úseků vedl nepřihlášeného jen na index. | Povolené parametry `recording_id`, `segment_id` a `time_ms` nyní přetrvají přihlášení. Cíl má pevnou cestu. Obecné otevření Úseků zůstává bez automatického výběru. |
| P2 | Katalog Matice prováděl SELECT timestampů pro každou nahrávku. | Čtení je dávkové a zachovává stávající formát, řazení a práva. Ověřeno na obou velikostech dat a starých klientech. |
| P2 | Jedna velmi velká skupina a velká mřížka vytvářejí tisíce prvků. | Zátěž změřena, bez požadavků na média při startu. Ověřit skutečnou odezvu na slabém mobilu. |
| P3 | Starší prohlížečové fixture neotevírají aktuální editor timestampů nebo nemají úplné HTML offline pracovních ploch. | Selhání reprodukována. Pro současné cesty prošly náhradní skutečné integrační scénáře. Široké přepracování starších sad zůstává otevřené. |
| Neověřeno | Úplný průchod některými staršími funkcemi indexu, včetně mobilní nabídky mapy. | Porovnání s výchozím commitem reprodukovalo stejná selhání. Podrobnosti jsou v tabulce doplňkových sad. |
| Neověřeno | Běh na přesné verzi PHP hostingu, fyzické produkční audio, Safari, Firefox a WebKit, konkrétní nasazená Alfa/Beta a provozní zálohy. | Oddělená hostitelská a uživatelská checklistová zkouška. Dostupná produkční diagnostika v Admineru byla pouze čtecí. |

Geometrie původní Matice zůstala ověřena kontrolou obou poloh Looperu. Známá závada nedostupných ikon nápovědy při blokované CDN zůstává evidována mimo rozsah etapy. [Rozpis evidence](../../chyby-pro-dota.md)

## Reprodukce a distribuce

Pro ověření používejte vyhrazený kontejner MariaDB, jinou DB a jiné úložiště než hosting, PHP 8.1 s mysqli a dostupný Chromium. Příkaz lze opakovat s názvy sad z tabulky. Bez `VZ2_TEST_SUITE` se spustí obecná sada. Pro prohlížeče jsou k dispozici proměnné `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` a u průřezového testu `VZ2_AUDIT_ENGINE`. Matice a Úseky mohou uložit lokální snímky pomocí `VZ2_MATRIX_SCREENSHOTS` a `VZ2_SEGMENTS_PICKER_SCREENSHOTS`.

```sh
VZ2_TEST_SUITE=plays-browser VZ2_AUDIT_MATRIX=1 \
VZ2_TEST_DB_CONTAINER=moje-testovaci-db VZ2_TEST_DB_PORT=13306 \
PHP_BIN=/cesta/k/php8.1 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/cesta/k/chromiu \
node _pomocne/tests/vz2_integration.test.js
```

Úplný kandidát se vytváří nástrojem `node _pomocne/tools/vz2_release.js <nový-adresář> full`. Webové soubory jsou v `1_soubory/` a migrace, plán a akceptace leží vedle. Serverový `config.php`, testy, diagnostické exporty a uživatelská/testovací audio se do webové části nepřenášejí. Manifest obsahuje přesný Git commit, SHA-256, požadovanou migraci 016 a verzi schématu map. Bez platného tagu u tohoto commitu je pole verze prázdné. Čtyři samostatné stránky používají relativní odkazy na styly a skripty s parametrem `v` odvozeným z `filemtime`. Změnu verze v prohlížeči po přenosu ověří checklist hostingu. Historický seznam vyřazených cest slouží pro doložený přechod z VZ1. [Generátor](../../tools/vz2_release.js) · [Test](../../tests/legacy_retirement.test.js) · [Návod](../../deploy/current/README.cs.md)

## Změněné soubory etapy 7

| Oblast | Soubory |
| --- | --- |
| Cesty a snapshoty audia | `php/inc/vz2_catalog.php`, `php/inc/vz2_play_sources.php`, `php/inc/vz2_playlists.php`. |
| Dávkové timestampy | `php/inc/vz2_timestamps.php`, `php/inc/vz2_catalog.php`. |
| Přehrávání a offline | `js/vz2-play-preview.js`, `js/vz2-matrix-page.js`, `js/vz2-segments.js`. |
| Návrat po přihlášení | `php/auth.php`, `php/loginbox4.php`, `useky.php`. |
| Testy | V `_pomocne/tests/` soubory `legacy_retirement.test.js`, `vz2_audit_workflow.browser.js`, `vz2_file_browser.integration.js`, `vz2_integration.test.js`, `vz2_plays.integration.js`, `vz2_plays_api.browser.js`, `vz2_plays_restore.integration.js`, `vz2_recordings_page.browser.js`, `vz2_segments_picker.browser.js`. |
| Distribuce a provozní podklady | `_pomocne/tools/vz2_release.js`, `_pomocne/deploy/current/README.cs.md`, `_pomocne/sql/seznam-zahrani-kontrola.sql`, `_pomocne/chyby-pro-dota.md` a pět dokumentů etapy 7 v `_pomocne/docs/vz2/`. |

Pro převzetí dodávky použijte [plán nasazení a obnovy](seznam-zahrani-etapa-7-nasazeni.md), [checklist hostingu](seznam-zahrani-etapa-7-hosting.md) a [uživatelskou akceptaci](seznam-zahrani-etapa-7-uat.md). Etapa končí závěrečným commitem a předáním ke schválení.
