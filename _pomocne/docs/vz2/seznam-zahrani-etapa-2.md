# Nahrávky – etapa 2

## 2A.1 Ověření databáze a návrh migrace

### Výchozí stav a rozsah ověření

| Kontrola | Výsledek |
| --- | --- |
| Místní větev | `work`, bez nastaveného upstreamu |
| Výchozí HEAD a ověřená `origin/beta` | `51bf43c0d990147f8acf551454022b0f30766635` |
| Pracovní strom před zahájením | Čistý |
| Referenční commit auditu | `e2b4ee42cabed5bfcb13bdf8d6459de325d972ce` je přímým předkem výchozího HEAD. Jedinou změnou mezi nimi je přidaný [audit](seznam-zahrani-audit.md). |
| Výsledný HEAD | `51bf43c0d990147f8acf551454022b0f30766635`. Návrh je v pracovním stromu k revizi. |
| Provozní databáze | V prostředí není připojená databáze Alfy, Bety ani jejich datová kopie. Projektová konfigurace předpokládá lokální připojení na webhostingu. Počty skutečných záznamů, instalované DDL a fyzické soubory proto zůstávají neověřené. |
| Izolované ověření | MariaDB `11.4.12-MariaDB-ubu2404` v kontejneru bez sítě a s dočasným úložištěm. Výchozí schéma vzniklo spuštěním migrací 001–015. Ověření návrhu 016 a kontrolní dotazy běžely pouze nad syntetickými daty. |

Výstupem jsou [návrh migrace 016](seznam-zahrani-016-navrh.sql) a [čtecí kontroly](../../sql/seznam-zahrani-kontrola.sql). Dokumentace rozlišuje doložené chování kódu, výsledky izolovaného ověření a rozhodnutí k potvrzení.

### Ověřené schéma projektu

| Oblast | Stávající tvar a důsledek |
| --- | --- |
| Zahrání | `vz2_rehearsal_plays` má stabilní primární klíč `id`, povinnou skladbu a zkoušku s názvovými snapshoty a dvě povolené reprezentace. Časová reprezentace vyžaduje originál, začátek i konec. Druhou možností je samostatný výstřižek. Lze uchovat obojí. `uq_vz2_play_interval(start_timestamp_id,end_timestamp_id)` sám nevynucuje jedinečné ID začátku. `uq_vz2_play_clip(clip_recording_id)` brání využití stejného výstřižku ve více zahráních. Indexy `ix_vz2_play_matrix` a `ix_vz2_play_song` pokrývají obě orientace historie. FK na skladbu, zkoušku, oba zdroje, hraniční značky a autorství používají `RESTRICT`. [Migrace 005](../../migrations/005_vz2_rehearsal_history.sql) |
| Timestampy | `vz2_timestamps` nese ID nahrávky, druh značky, `time_ms`, text, autora a revizi. Konec se váže na začátek přes `paired_timestamp_id` s unikátním indexem a FK `RESTRICT`. `song_collection_id` je volitelné přiřazení na začátku. Pasáže mohou odkazovat na počátek přes `parent_timestamp_id` s FK `RESTRICT`. Příslušnost obou hranic ke stejné nahrávce a jejich pořadí ověřuje `vz2_timestamp_validate_graph()`. Index podle nahrávky, času a ID podporuje načtení značek. [Migrace 002](../../migrations/002_vz2.sql) · [Migrace 009](../../migrations/009_timestamp_intervals.sql) · [Validace](../../../php/inc/vz2_timestamp_intervals.php#L12) |
| Nahrávky a audio | `vz2_recordings.collection_id` je povinný FK na jednu kolekci. Typ `kind=single/multitrack` je nezávislý na počtu stop. `vz2_audio_files` má vlastní ID, stav, cestu, hash, velikost, délku a FK na nahrávku. Indexy drží pořadí nahrávek v kolekci a souborů v nahrávce. `remove_audio` ponechává oba logické záznamy, zdrojový soubor eviduje jako odstraněný. Stav SQL `available` sám nedokládá existenci fyzického souboru. [Migrace 002](../../migrations/002_vz2.sql) · [Úložiště](../../../php/inc/vz2_storage.php#L140) · [Souborová reprezentace](../../../php/inc/vz2_catalog.php#L6) |
| Kolekce | `vz2_collections.kind` rozlišuje skladbu a zkoušku. Životní cyklus zahrnuje `active/archived/deleting`. Pořadí `kind,sort_order,id` se řídí katalogem, fyzické datum pořízení chybí a tímto návrhem se nepřidává. Záznam skladby používané historií nebo timestampy se při odebrání archivuje. [Migrace 002](../../migrations/002_vz2.sql) · [Migrace 005](../../migrations/005_vz2_rehearsal_history.sql) · [Řazení](../../../php/inc/vz2_core.php#L195) |
| Playlisty | `vz2_playlist_items` odkazuje na `play_id` nebo `recording_id` dle `item_kind`. Patří do playlistu přes `CASCADE`. Oba FK na zdroje používají `SET NULL`, položka si ponechá snapshot a pozici. Stará položka může legitimně mít prázdný odkaz. [Migrace 014](../../migrations/014_vz2_playlists.sql) · [Migrace 015](../../migrations/015_vz2_playlist_plays.sql) |
| Nejlepší zahrání | `vz2_best_take_items` má PK `(list_id,play_id)`, unikátní pozici v seznamu a `CASCADE` z obou FK. `vz2_best_take_lists` cílí na skladbu a případně osobního vlastníka. Osobní pořadí skladeb v `vz2_best_take_song_orders` je oddělené. Migrace se těchto tabulek nedotýká. [Migrace 012](../../migrations/012_vz2_best_takes.sql) · [Migrace 013](../../migrations/013_vz2_best_take_song_orders.sql) |
| Souborové operace | `vz2_file_operations` ukládá typ, cíl, klíč požadavku a stav. `vz2_file_operation_items` eviduje jednotlivé soubory a průběh. Fyzické odebrání a finalizace DB probíhají v různých fázích. Historický FK proto ochrání referenční integritu, současný tok ale může dorazit k FK až po odebrání audia. [Migrace 002](../../migrations/002_vz2.sql#L250) · [Provádění operací](../../../php/inc/vz2_storage.php#L208) |

### Přesný návrh změn

Rozšířit existující `vz2_rehearsal_plays` v jednom `ALTER TABLE`. ID a všechny FK se zachovají. Song FK a `song_title_snapshot` budou přijímat `NULL` společně. `rehearsal_collection_id` a její snapshot zůstávají povinné. Historická samostatná mono nahrávka skladby bez zkoušky se později promítne jako `recording:<id>`. Nový řádek zahrání pro ni nevzniká automaticky.

| Sloupec nebo podmínka | Navržené pravidlo |
| --- | --- |
| `id` | Trvalý identifikátor `play:<id>`. Doplňování hranic, skladby a výstřižku mění existující řádek. |
| `song_collection_id`, `song_title_snapshot` | Oba `NULL` pro nepřiřazené, oba vyplněné pro přiřazené. U časového zahrání je autoritou přiřazení na značce začátku. Snapshot se aktualizuje společně s přiřazením. |
| `source_recording_id`, `start_timestamp_id`, `end_timestamp_id` | Zdroj a začátek jsou buď oba vyplněné, nebo oba chybí. Konec může chybět, jestliže je úsek otevřený. Pokud je přítomen, jde o jinou značku než začátek. Příslušnost nahrávky ke zkoušce, typy značek, párování, časové pořadí a stejné přiřazení skladby kontroluje transakční synchronizace. |
| `clip_recording_id` | Volitelný u časového zahrání, povinný při absenci časového zdroje. Připojit lze jen explicitně a nejvýše k jednomu zahrání. Při přiřazené skladbě zůstane požadavek na shodnou kolekci výstřižku. U nových vazeb kontrolovat typ a stav kolekce a nahrávky. |
| `CHECK` a indexy | Nový tvar pravidel `ck_vz2_play_source` a `ck_vz2_play_interval_shape` a nový `ck_vz2_play_song_snapshot`. `uq_vz2_play_start(start_timestamp_id)` nahrazuje kompozitní unikátní index. MariaDB dovolí více `NULL` u časově neukotvených výstřižků. `uq_vz2_play_clip`, indexy Matice, `ck_vz2_play_revision` a FK zůstanou platné. |
| Dostupnost a odstranění | Identita platí i při odstranění všech souborů přes `remove_audio`. Odstranění zahrání vymaže řádek a jeho hranice v jedné transakci. Další databázový stav pro skrytá zahrání nevznikne. |

Doplnění dat vybere každý explicitní `song_start`, který má aktivní zdroj v aktivní zkoušce a ještě nemá vlastní zahrání. Konec převezme jen z explicitního platného páru ve stejné nahrávce. Skladba a autorství se převezmou ze začátku. Pro nové řádky se nevyvozují výstřižky ani časy z názvů, délek, velikostí nebo hashů. Operace nepřepisuje žádný existující řádek zahrání ani pořadí playlistů a výběrů.

Navržený rozsah evidence zahrnuje oba druhy zdrojů ve zkoušce. Tím si existující práce se značkami v Mixéru zachová hodnotu pro Matici. Vícestopá nahrávka a její stopy zůstanou mimo běžnou projekci a zdroje Playlistů. Historická vícestopá vazba se nemaže. Samostatný legitimní mono výsledek má vlastní použitelný zdroj. Značky v nahrávce pod skladbou a zdroje mimo aktivní životní cyklus zůstávají mimo automatické doplnění. Diagnostika samostatně vypíše rozsah skutečného doplnění podle typu zdroje.

### Dotčené funkce po schválení

| Místo | Potřebná úprava v navazujícím kroku |
| --- | --- |
| [Synchronizace timestampů](../../../php/inc/vz2_timestamp_intervals.php#L41), `vz2_timestamp_sync_history`, `vz2_timestamp_mutate` | Založit zahrání u nového začátku ve zkoušce. Změnu času a páru ověřit v původní transakci. Převést doplnění či odebrání konce, přiřazení i jeho odstranění na aktualizaci stejného zahrání. Při odstranění koncové značky nejprve odpojit `end_timestamp_id`. Při úmyslném smazání hranic zkontrolovat revize, autorství a pasáže, odstranit zahrání před timestampy kvůli FK. Značka `note` příslušná jen časovou polohou se nemaže. U pasáží zachovat současný konflikt a možnost odpojit je předem. |
| [Historie](../../../php/inc/vz2_history.php#L17), `vz2_history_data`, `vz2_history_write` | Čtení Matice omezit na přiřazené dokončené časové záznamy a přiřazené clip-only záznamy. Kandidáty sestavovat z nepřiřazených začátků i tehdy, když už mají ID zahrání. Z obsazených výstřižků vyloučit ohlášení kandidáta globálně podle skutečné vazby. Stávající „Odebrat úsek z historie“ převést na odebrání přiřazení, ponechat značky, clip a ID. „Přidat“ potvrzuje párování ve zkoušce a u existujícího nepřiřazeného začátku aktualizuje jeho řádek. Pro úmyslné odstranění zavést samostatnou serverovou operaci. |
| [Přesuny](../../../php/inc/vz2_core.php#L139), `vz2_mutate(recording_move)` | Sjednotit se synchronizací pod transakcí. Přesun zdroje mezi zkouškami změní FK a snapshot zkoušky, nikoli ID zahrání. Při přesunu do zkoušky synchronizovat všechny začátky, i bez skladby. Přesun `rehearsal → song` s časovými záznamy bude omezen existující ochranou vazeb. Odpojení či smazání zahrání je samostatný krok. Přesun výstřižku nemusí změnit nepřiřazené zahrání na přiřazené. U přiřazeného zahrání musí nadále platit shoda skladby a kolekce výstřižku. |
| [Mazání](../../../php/inc/vz2_storage.php#L140), `vz2_remove`, `vz2_run_operation`, `vz2_delete_rows` | Sdílená kontrola historických FK před založením destruktivní operace i při obnovení operace před prvním dalším `unlink`. Známé vazby na skladbu nadále vedou k jejímu archivování podle dnešní politiky. `remove_audio` pro povolenou nahrávku ponechá identitu a metadata. |
| [Katalog](../../../php/inc/vz2_catalog.php#L53), [hlavní index](../../../js/vz2.js#L814), [značky](../../../php/inc/vz2_timestamps.php#L12), [začátky zkoušky](../../../php/inc/vz2_content.php#L54) | `recording_links` používané pro sekce přiřazených nahrávek zachovají dosavadní rozsah. Informace o existenci historie potřebná pro ochranu mazání nesmí být odvozena jen z tohoto užšího seznamu. Metadatové spojení timestampu zůstane přes jediný začátek a nullable hodnoty posílat jako `null`. Ověřit interpretaci `detached_history_links` v indexu. |
| [Nejlepší zahrání](../../../php/inc/vz2_best_takes.php#L23), `vz2_best_takes_overview/read`, `vz2_best_take_plays`, `vz2_best_takes_save` | Stejný predikát použít pro kandidáty, vítěze, čtení uložených výběrů, validaci zápisu a existující číslování této plochy. Přiřazenost a tvar jsou podmínky, momentální dostupnost není. Tím zůstanou viditelné dosavadní platné historické varianty i po odebrání audia. |
| [Kompaktní přehled](../../../php/inc/vz2_overview.php#L153), [Hraní](../../../php/hrani_data.php#L41) | Agregace hraných skladeb dostane shodnou výslovnou podmínku. `hrani_song_files()` již v části časových úseků používá vnitřní join na skladbu použitím ID, obě hranice a kladný rozsah, proto neuzavřený ani nepřiřazený řádek nepřidá. Ověřit regresi zobrazení a pořadí. |
| [Playlisty](../../../php/inc/vz2_playlists.php#L42), `vz2_playlist_plays`, `vz2_playlist_read`, `vz2_playlists_write` | Oddělit dosavadní nabídku od řešení již uložených odkazů. Staré položky typu `recording` či `play` zachovají odkazy a snapshoty. Resolver bezpečně zpracuje `NULL` skladbu, neuzavřený samotný interval je nepoužitelný pro playlist, samostatný validní mono výstřižek může být použitelný. Ponechat serverový zákaz vícestopých zdrojů. |

Navržený kompatibilní predikát pro uloženou historii Matice, agregace a Nejlepší zahrání je `p.song_collection_id IS NOT NULL AND (p.end_timestamp_id IS NOT NULL OR (p.start_timestamp_id IS NULL AND p.clip_recording_id IS NOT NULL))`. Zachovává dosavadní clip-only řádky. Otevřený časový řádek s klipem se může později přehrát v Nahrávkách, k dosavadní statistice uzavřených zahrání ještě nepatří. Predikát je nezávislý na čtecím filtru „pouze audio“ uživatele.

### Bezpečnost mazání a souběh

1. **Před rozšířením modelu.** V samostatně schváleném kroku opravit úplné mazání. Zkušebna má při `delete_recording` první ochranu zdroje a výstřižku. `delete_collection` musí zohlednit přímý FK na zkoušku i vazby přes všechny její nahrávky a jejich timestampy. Zahrnout také výstřižek, jehož původní přiřazení skladby bylo odebráno. U nekonzistentní historické vazby na hranici kontrola musí blokovat i přes skutečného vlastníka značky. Typ hlášení 409 s vysvětlením, že lze odebrat jen audio a ponechat zápis historie. [Příprava operace](../../../php/inc/vz2_storage.php#L167)
2. **Rezervace a vyloučení závodu.** První kontrolu provést pod existující serializací `vz2_write` se zamčeným cílem a jeho záznamy. V rámci téže transakce při úspěchu uložit záměr a stav `deleting`. Všichni zapisující klienti, včetně clip-only zápisů historie a přesunů, musí pod stejnou serializací ověřit stav nahrávek i dotčených kolekcí před založením nebo změnou vazby. Tím je prostor mezi potvrzením transakce a prací se souborem uzavřený pro nové vazby, bez držení DB zámků přes fyzické I/O. [Serializace](../../../php/inc/vz2_core.php#L74) · [Dnešní zámky historie](../../../php/inc/vz2_history.php#L56)
3. **Opakování.** Po získání zámku souborové operace a před odebráním dalšího souboru ověřit FK a platnou rezervaci znovu. Dnešní `request_key` a `retry` mohou obnovit již připravenou operaci, která prvním místem kontroly znovu neprojde. Nesoulad zaznamenat k ručnímu řešení. Pokud již stará operace odstranila soubory, vrácení SQL transakce je neobnoví. Záznam operace, historii a zbývající soubory uchovat k vyhodnocení a případné obnově ze zálohy. [Spuštění, opakování a finalizace](../../../php/inc/vz2_storage.php#L208)
4. **Regrese ochrany.** V izolovaném testu po implementaci ověřit blok před vytvořením operace, kontrolu při jejím opakování, clip-only i hranice v potomku kolekce, souběh s přiřazením a stav souborů před/po chybě. Úspěšný SQL test FK tuto aplikační kontrolu nenahrazuje.

### Kontroly nad skutečnou databází a migrační postup

[Čtecí SQL](../../sql/seznam-zahrani-kontrola.sql) nejprve vypíše identitu databáze, verzi a `SHOW CREATE TABLE` s indexy a FK. Datovou část spouští v transakci pouze pro čtení. Hledá duplicitní začátky, neplatné vazby, nepřiřazené a otevřené položky, tvary s výstřižkem, vícestopé zdroje, nedokončené operace a současné playlistové či pořadové odkazy. Dotaz dostupnosti vyhodnocuje výhradně metadata. Fyzické soubory lze ověřit odděleně existující souborovou vrstvou na hostingu pomocí `vz2_file_public()` pod oprávněným přístupem.

**Před migrací**

- Ověřit skutečnou databázi, InnoDB, DDL po 015 a vynucení `CHECK` a FK. Chybějící tabulka nebo jiný tvar DDL vyžaduje revizi návrhu před spuštěním. Řádky v kontrolách duplicit, neplatných párů nebo nesouladu zahrání vyřešit se správcem dat. Z řádků s duplicitním začátkem žádný automaticky nemažeme ani nepřečíslujeme, protože mohou být cílem různých playlistů.
- Posoudit případné kompletní přiřazené začátky bez řádku historie. Podle schváleného zadání se doplní z explicitních vazeb. Do stejné statistiky Matice pak přibudou již existující časové události. Tento nárůst je nutné oddělit od nových otevřených a nepřiřazených řádků, které se do statistiky započítat nesmí.
- Zapsat výstup kontrol před změnou včetně počtů, ID a otisků starých zahrání a playlistových řádků a trojic `list_id,play_id,position`. Před vydáním ověřit rollback na izolované obnově. V produkčním okně zablokovat zápisy z Alfy, Bety a dalších provozních cest ke sdílené DB. Počkat na dokončení aktivních požadavků a běžících souborových operací. Zastavené či chybové mazání před pokračováním posoudit ručně, zejména pokud stále existuje jeho historická vazba.
- Vytvořit ověřenou konzistentní zálohu schématu a dat před DDL. Nativní varianta pro InnoDB je `mariadb-dump --single-transaction --quick --hex-blob` na zvolenou DB při zastavených změnách schématu, podle potřeb cíle se zálohou rutin, triggerů a událostí. Zahrnout i informace pro obnovu případných souborových operací a ověřit dostupnost zálohy souborů pro dříve přerušené mazání. Ověřit obnovu dumpu do oddělené DB bez možnosti přepsání aktuálního webu.

**Spuštění po schválení a ověření kompatibilního kódu**

1. Verze ochrany mazání musí být nasazená před změnou tvaru zahrání. Pro vlastní přechod koordinovat vypnutí obou zapisujících prostředí. Starý zapisující kód umí nově platný otevřený či nepřiřazený řádek opět odstranit, proto se pod novým schématem nesmí pro zápisy dočasně znovu povolit.
2. Schválený soubor umístit do `_pomocne/migrations/016_vz2_play_identity.sql`. Potvrdit cílovou databázi před spuštěním. Spustit bez klientského `--force`. DDL je samostatný `ALTER` s implicitním commitem. Doplnění od `START TRANSACTION` proběhne jako jedna transakce. Po přerušení nejdříve ověřit `SHOW CREATE TABLE`, pak případně spustit jen část doplnění. Ta opakovatelně vybere jen chybějící začátky, bez přepisování řádků s již existujícím ID.
3. Zopakovat stejnou diagnostiku. Každý předmigrační ID a jeho otisk musí být shodný. Otisky playlistů a trojice žebříčku musí souhlasit beze změn. Počet nových řádků musí odpovídat odsouhlasenému seznamu chybějících začátků. Kontroly neplatných vazeb, duplicit a chybějících zahrání mají po migraci vracet prázdný výsledek. Zkontrolovat očekávaný tvar DDL a restrikce FK. Ověřit čtení Matice, Playlistů a historie a následný test zápisů na izolovaném prostředí s kompatibilní verzí.
4. Zápisy povolit až po průchodu kontrol a po nasazení kompatibilní verze pro oba weby. Při neúspěchu nadále držet zápisy vypnuté. DDL nelze vrátit pouhým `ROLLBACK`. Před obnovením původních aplikací obnovit předmigrační DB ze zálohy v odsouhlaseném cíli, ověřit schéma, kontrolní otisky, společné úložiště a teprve poté vrátit provoz. Pokud byly po přechodu přijaty uživatelské zápisy, nejdříve zálohovat nový stav a posoudit jejich zachování, aby se obnova nestala ztrátou nových dat.

### Rozhodnutí před 2A.2

1. **Odpojení jediného výstřižku.** Clip-only zahrání bez timestampů musí mít výstřižek. Doporučuji odmítnout samotné odpojení s 409. Uživatel může výstřižek nahradit nebo výslovně smazat zahrání a ponechat jeho nahrávku. Totéž platí, pokud je jím chtěný klip už použit v jiném zahrání. Automatické sloučení dvou živých ID by změnilo význam uložených odkazů.
2. **Stávající příkaz k odstranění značek a nové smazání zahrání.** Dnešní potvrzení v editoru výslovně slibuje, že připojený výstřižek zůstane samostatně v Matici. Zadání zároveň stanoví, že při smazání zahrání má jeho řádek v Matici zmizet, a zachovává stávající UI. Doporučuji ponechat potvrzenému starému příkazu význam „smazat zdrojový úsek a ponechat výstřižek v Matici“ a zavést samostatnou explicitní operaci smazání celého zahrání. Ta smaže ID a hranice, zvukové objekty zůstanou a klip se stane samostatnou nahrávkou. Pokud se má změnit přímo význam stávajícího tlačítka editoru, je potřeba schválit i změnu textu potvrzení, aby odpovídal skutečnému dopadu. [Potvrzení editoru](../../../js/vz2-timestamp-store.js#L42) · [Potvrzení Matice](../../../js/vz2-history.js#L233)
3. **Žebříčky po odebrání přiřazení nebo konce.** Návrh nechává vazbu na existující ID v uloženém žebříčku mimo jeho čtený výběr, dokud zahrání opět nesplní predikát pro tutéž skladbu. Tím se trvale odstraní pouze reference na úmyslně smazané zahrání přes stávající CASCADE. Alternativou pro zachování dnešního efektu odebrání z Matice je v téže transakci vyřadit také položky žebříčků a aktualizovat jejich revize. Tuto uživatelsky rozlišitelnou změnu je třeba potvrdit.
4. **Rozsah evidence a data hostingu.** Potvrdit podporu explicitních začátků obou druhů nahrávky v aktivních zkouškách a vyhodnotit čtecí kontroly na skutečné DB. Čistě vícestopé zdroje tím nezískávají možnost přehrávání v Nahrávkách ani v Playlistech.

### Návaznost na společné rozhraní

V 2B bude nový čtecí datový zdroj stavět na `play:<id>` pro zahrání a `recording:<id>` pro samostatné a celé mono nahrávky. Explicitní klíče začátku a výstřižku dovolí sestavit jednu položku přes oba zdroje. Resolver bude oddělovat dostupnost a úplnost rozsahu od povolených akcí. Pro běžný poslech vybere použitelný výstřižek a potom úsek. Kontext Úseků může vybrat originál se stejnou identitou. Serverová dostupnost bude předpokladem i pro použití aktuální kopie v zařízení. Detail se načte na vyžádání.

V 2C dostane komponenta položky a předané akce. Budoucí Nahrávky zapojí přehrání, Playlisty přidání, Úseky výběr pozice bez autoplay a Matice přehrání z buňky. Přesný tvar JSON, veřejné metody komponenty a ověřovací UI se doplní až v odpovídajících krocích. V 2A.1 žádná z těchto částí nevznikla.


### Výsledky ověření 2A.1

| Kontrola | Výsledek |
| --- | --- |
| Instalace verzovaného schématu | Migrace 001–015 vytvořily všech 19 tabulek VZ2. Čtecí diagnostika prošla před i po navržené změně 016. |
| Doplnění existujících dat na fixture | 5 doplněných začátků, včetně přiřazeného otevřeného, kompletního nepřiřazeného a nepřiřazeného začátku v multitracku. Značky pod skladbou, poznámka a začátek v rozpracovaném uploadu se nedoplnily. Opakování datové části přidalo 0 řádků. |
| Identita a vazby | 4 původní zahrání zachovala ID a otisk všech sloupců. Shodné zůstaly 3 položky playlistu a 3 položky žebříčku. Syntetická data zahrnovala připojený i samostatný klip, chybějící audio v metadatech a dřívější playlistový snapshot bez odkazu. |
| Změny tvaru řádku | Na SQL úrovni prošlo připojení klipu k otevřenému zahrání, jeho odpojení, odebrání přiřazení a doplnění konce se stejným ID. 7 záporných scénářů bylo odmítnuto kontrolou tvaru, jedinečnosti, přiřazení nebo FK. |
| Nekonzistentní data | Druhá izolovaná DB odhalila duplicitní začátek, vadný pár a neukončenou operaci mazání s historickou vazbou. Samotný `ALTER` odmítl doplnění unikátního klíče a ponechal staré DDL. |
| Úmyslné odstranění na úrovni FK | Testovací odstranění řádku v transakci vynulovalo odkaz playlistu, zachovalo jeho položku a pozici a kaskádově odstranilo odkaz z výběru Nejlepších zahrání. Značky i souborová metadata zůstaly. Transakce testu byla vrácena. |
| Existující regresní testy | `vz2_history_contract.test.js`, `vz2_timestamp_model.test.js`, `vz2_timestamp_replacement_playback.test.js` a `vz2_storage.test.js` prošly. PHP část běžela v izolovaném PHP `8.1.34`. První pokus o dva testy vyžadující `PHP_BIN` skončil na chybějícím runtime. Po připojení izolovaného PHP oba prošly. |
| Zbývající ověření | Skutečná data a DDL hostingu, aplikační zápisy rozšířeného životního cyklu, souběh a ochrana před fyzickým smazáním, výkon a ověření v prohlížeči patří do dalších schválených kroků. |

### Soubory a stav schválení

- [seznam-zahrani-etapa-2.md](seznam-zahrani-etapa-2.md) popisuje návrh a rozhodnutí.
- [seznam-zahrani-016-navrh.sql](seznam-zahrani-016-navrh.sql) je ověřený návrh DDL a doplnění záznamů, uložený vedle dokumentace před schválením zařazení mezi distribuované migrace.
- [seznam-zahrani-kontrola.sql](../../sql/seznam-zahrani-kontrola.sql) je opakovatelná čtecí diagnostika před migrací a po ní.

Doporučený následující krok po schválení je **2A.2**. Začíná ochranou mazání před fyzickým zásahem. Poté připojí kompatibilní synchronizaci trvalého ID a ověří serverové chování na izolované databázi. Stav práce je **2A.1 dokončen a předložen ke schválení**.
