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

## 2A.2 Migrace, bezpečnost mazání a životní cyklus zahrání

### Výchozí stav a kontrola hostingu

Práce začala na čisté větvi `work` a commitu `4c07884ec87fc92972c0bebd7ceb1606e02f1181`, shodném s čerstvě načtenou `origin/beta`. Tímto commitem končil krok 2A.1. Výsledný implementační commit je `930f6fab7da7330f4b8d48f516051832629280b2`. Návrh výše je historický podklad. Platný postup pro migraci a nasazení je v této části.

Uživatel doložil úspěšnou čtecí diagnostiku databáze `18810_VZ2` na MariaDB 11.4.12. Všech 12 kontrolovaných tabulek používá InnoDB. Cizí klíče a CHECK jsou zapnuté a tabulka zahrání odpovídá předmigračnímu tvaru. Výpis obsahoval nula duplicit začátků, vadných párů nebo přiřazení, neplatných vazeb, rozpracovaných či blokovaných souborových operací a nesrovnalostí v žebříčcích.

| Referenční počet od uživatele | Hodnota |
| --- | ---: |
| Uzavřený mono úsek bez výstřižku | 95 |
| Uzavřený mono úsek s výstřižkem | 12 |
| Historický samostatný mono výstřižek | 17 |
| Historická samostatná vícestopá nahrávka | 1 |
| Celkem před migrací | 125 |
| Chybějící identity otevřených nepřiřazených začátků | 17 |
| Očekávaný počet po migraci při stejných datech | 142 |
| Položky playlistů | 10, z toho 8 typu `recording` a 2 typu `play` |
| Položky žebříčků | 14 |
| Obsazené buňky Matice | 62 |

Žádný uzavřený přiřazený začátek v tomto výpisu nechyběl. Stejná data mají po doplnění identit dát stejné počty Matice. Výpis s otisky je uložen u uživatele. Uvedené počty se při nasazení ověří znovu podle aktuálních dat. Provozní databáze z tohoto pracovního prostředí nebyla použita a fyzická existence provozních souborů z výpisu neplyne.

### Schválená rozhodnutí a výsledné chování

1. **Jediný výstřižek bez časového zdroje.** Samotné odpojení má odpověď 409. Povolené je nahrazení nebo výslovné smazání zahrání se zachováním nahrávky. Konflikt o klip použitý jiným zahráním má také 409 a identity se neslučují. V existující Matici lze znovu přiřadit ponechaný nepřiřazený clip-only záznam ve stejné zkoušce a pod stejným ID.
2. **Odstranění značek a odstranění zahrání jsou vlastní operace.** Editor dál volá `delete_interval`. Po potvrzení odstraní hranice a pokud existuje klip, zachová historický řádek jako clip-only. Stávající `action=delete` v Matici odebere přiřazení a ponechá ID, hranice i klip. Nové `POST php/ajax/vz2_history.php` s `action=delete_play`, `id`, `revision` a platným CSRF odstraní zahrání i hranice v jedné transakci. Platí oprávnění komentovat a autorství značek. Závislé pasáže operaci blokují, samostatné poznámky a nahrávky zůstávají. Akce nemá nové tlačítko.
3. **Žebříčky se skrytými položkami.** Nedokončené zahrání a zahrání odebrané z původní skladby zůstane uložené na své původní pozici. Čtení ho vynechá, dokud opět není platné pro tutéž skladbu. Ukládání viditelných položek rezervuje jeho pozici. Cizí žebříček se nepřepisuje a `remove_audio` nemění platnost uloženého zahrání. `delete_play` odstraní vazby přes existující FK `CASCADE`.
4. **Stejná identita pro mono a multitrack ve zkoušce.** Přiděluje se při každém explicitním začátku v nahrávce aktivní zkoušky. Katalog samostatných nahrávek ve skladbách se nemigruje. Historický mix zůstává v Matici. Playlist používá jen vhodný mono soubor, takže samotná vícestopá nahrávka se nikdy nestane jeho zvukovým zdrojem.

Synchronizace patří do transakce změny timestampů, přiřazení z Matice nebo přesunu. Vložení, editace či odebrání konce mění projekci a zachovává `play_id`. Přiřazení skladby na značce začátku je autoritativní. Přesun zdroje mezi zkouškami mění zkoušku a její snapshot. Přesun připojeného klipu, který by porušil přiřazenou skladbu časového zahrání, je blokovaný. Při odebrání konce se před odstraněním značky uvolní odpovídající FK. Čas a typ značky, autorství, revize i vazba pasáže se nadále kontrolují společným mechanismem. Starší API dovolí opravit druh omylem zadaného otevřeného začátku, pokud je nepřiřazený a úplně bez dalších vazeb. Tato oprava odstraní vzniklou provizorní identitu. Propojené začátky vyžadují výslovnou operaci. [Synchronizace](../../../php/inc/vz2_timestamp_intervals.php) · [Operace historie](../../../php/inc/vz2_history.php) · [Přesuny a transakce](../../../php/inc/vz2_core.php)

### Ochrana fyzických souborů

Před založením úplného smazání kontrola pod `vz2_write` hledá přímou vazbu na kolekci, oba odkazy nahrávek a skutečné vlastníky hranic. Stav zahrání ani typ nahrávky z této kontroly nic nevyřazují. Po úspěchu transakce vyhradí cíl stavem `deleting`. Zápis značek, nové historické vazby a přesuny kontrolují aktivitu nahrávky i rodičovské kolekce pod stejným zámkem. Při opakování rozpracované operace se pod jejím souborovým zámkem znovu ověří stav cíle a všechny historické odkazy před dalším `unlink`. Známá historie skladby nadále umožňuje archivaci. U zamítnutého úplného smazání chyby nabízejí odstranění samotného audia.

Fyzický soubor odstraněný starou částečnou operací vyžaduje obnovu ze zálohy nezávisle na SQL. Ochrana se vztahuje na zápisy přes kompatibilní aplikační kód. Při nasazení oba staré zapisující weby a jiné zapisující klienty odstavit. [Úložiště](../../../php/inc/vz2_storage.php)

### Kompatibilita čtení

Matice, katalog přiřazených vazeb, statistika hraných skladeb a žebříčky používají společnou SQL podmínku pro přiřazené dokončené časové záznamy a přiřazené clip-only záznamy. Kandidátní nepřiřazený úsek může mít trvalé ID. Archivované audio a existující vícestopé historické vazby zachovávají stávající čtecí pravidla. Čtení playlistu resolveuje původní typ odkazu. U neuzavřeného úseku je pro playlist použitelný jen platný mono klip. Když žádný zdroj není dostupný, položka i uložené snapshoty zůstanou v DB a aktuální serverová odpověď nedá URL, kterou by bylo možné předat výběru offline kopie. Správa místní cache používá původní mechanismus. [Predikát](../../../php/inc/vz2_core.php) · [Playlisty](../../../php/inc/vz2_playlists.php) · [Žebříčky](../../../php/inc/vz2_best_takes.php)

### Finální migrace a soubory

Finální [migrace 016](../../migrations/016_vz2_play_identity.sql) je součástí úplného balíčku. DDL a doplnění dat jsou oddělené. Migrace nemění staré řádky, playlistové odkazy ani žebříčky. Jedinečnost začátku nahrazuje předchozí složený unikátní klíč. Opakování samotného SQL doplnění dat je bezpečné pod novým schématem. Diagnostika uvádí zvlášť inventář začátků a chybějící identity. Skryté uložené položky žebříčku jsou stav, který se vypisuje k ověření, nikoliv chyba integrity.

| Oblast | Změněné soubory |
| --- | --- |
| Migrace a nasazení | `_pomocne/migrations/016_vz2_play_identity.sql`, `_pomocne/sql/seznam-zahrani-kontrola.sql`, `_pomocne/tools/vz2_preflight.php`, `_pomocne/tools/vz2_release.js`, `_pomocne/deploy/current/README.cs.md` |
| Mazání, synchronizace a přesuny | `php/inc/vz2_storage.php`, `php/inc/vz2_timestamp_intervals.php`, `php/inc/vz2_core.php`, `php/inc/vz2_history.php` |
| Kompatibilita | `php/inc/vz2_catalog.php`, `php/inc/vz2_overview.php`, `php/inc/vz2_best_takes.php`, `php/inc/vz2_playlists.php`, `js/vz2-history.js` |
| Testy | `_pomocne/tests/vz2_play_identity*.integration.js`, `_pomocne/tests/vz2_history.integration.js`, `_pomocne/tests/vz2_history_contract.test.js`, `_pomocne/tests/vz2_timestamp_intervals.integration.js`, `_pomocne/tests/vz2_integration.test.js`, `_pomocne/tests/legacy_retirement.test.js` |
| Dokumentace | `_pomocne/docs/vz2/seznam-zahrani-etapa-2.md` |

### Koordinované nasazení a obnova

1. **Příprava.** Vytvořit plný balíček pro zvolený commit přes `_pomocne/tools/vz2_release.js`. Na obou webech uchovat jejich stávající `config.php`, původní konfiguraci VZ2, manifest a obnovitelnou kopii aktuálních aplikačních souborů. Připravit konzistentní dump DB a ověřit obnovu do oddělené DB. Připravit odpovídající zálohu fyzického úložiště a zkontrolovat případné starší nedokončené operace. Před změnami schématu musí být známý postup návratu na původní verzi obou webů.
2. **Údržba.** Zastavit zápisy a rozběhnuté operace současně v Alfě, Betě i jiných připojených nástrojích. Nahrát verzi ochrany mazání nejpozději před znovuzpřístupněním jakýchkoli zápisů. Oba weby zůstanou odstavené až do bodu 8. Před migrací pod odstávkou pořídit finální zálohu.
3. **Výchozí kontrola.** Spustit dodané čtecí SQL. Ověřit název DB, verzi, `SHOW CREATE TABLE`, FK a CHECK. Uložit všechny kontrolní otisky, pozice žebříčků a počty obsazených buněk spolu s dumpem. Pokud zůstala nedokončená operace nebo je v datech neplatný pár, duplicitní začátek či neodpovídající tvar, práci přerušit a nejdřív řešit konkrétní zjištění.
4. **Migrace.** Ve zvolené schválené databázi spustit `016_vz2_play_identity.sql` jednou a bez `--force`. Pokud selže `ALTER`, ověřit stav přes `SHOW CREATE TABLE` a neprovádět datovou část naslepo. Pokud je nový tvar celý zavedený a selhala část doplnění, pod odstávkou opakovat pouze blok od `START TRANSACTION`. Implicitní commit DDL znemožňuje návrat celého přechodu obyčejným `ROLLBACK`.
5. **Kontrola dat.** Spustit čtecí diagnostiku znovu. Potvrdit nulový počet chybějících identit a zachování všech starých ID, otisků a pozic. Porovnat skutečný počet přidaných řádků s nově uloženou diagnostikou. Všechny otevřené nepřiřazené položky mají zůstat mimo počty Matice. Při nesouladu zůstat v údržbě.
6. **Kód.** Nasadit stejný kompatibilní balíček do Alfy i Bety a zachovat jejich rozdílné lokální konfigurace. Starý kód nesmí zapisovat proti 016. Do té doby neobnovovat staré formuláře ani souborové operace.
7. **Ověření.** Na obou instalacích provést čtecí preflight. Ověřit přihlášení, Matici a počty buněk, staré playlisty obou typů, žebříčky, Looper, Mixér a čtení souboru. Zapisující životní cyklus a úplné mazání ověřit na oddělené DB. Při problému s kódem neobnovovat zápisy, dokud obě instalace používají kompatibilní verzi a neprojdou kontrolou.
8. **Obnovení provozu.** Obnovit přístup a zápisy po schválení kontrol. Pokud je nutný návrat před jejich obnovením, obnovit databázi ze schváleného předmigračního dumpu, zkontrolovat otisky, obnovit obě původní verze a ověřit úložiště. Při návratu po přijetí nových zápisů nejprve uložit nový stav a rozhodnout, jak zachovat nová uživatelská data.

Migrace na hostingu i vlastní nasazení vyžadují samostatné schválení.

### Ověření a omezení

| Ověření | Výsledek |
| --- | --- |
| Aplikační integrace | 204 kontrol obecné sady prošlo na izolované MariaDB 11.4.12 s PHP 8.1.2 a také s PHP 8.4.28. Kontrolují oprávnění, známé souborové operace, historii, timestampy, úseky a další produkční cesty nad testovacími daty. |
| Migrace a nové chování | 25 kontrol sady `play-migration` prošlo v obou verzích PHP. Zahrnuje zamítnutí duplicitního začátku ve starém schématu, shodu starých záznamů a jejich vazeb, opakování datové části, změny identity, oddělené operace mazání, pořadí skrytých položek, čekající mazání, konkurenční požadavky a ochranu skutečného vlastníka hranice. |
| Obnova | Testovací dump předmigrační databáze byl obnoven pod jiným názvem. DDL a čtecí kontroly včetně otisků a pozic byly shodné. Na obnovené kopii prošla migrace 016 i pomigrační čtecí kontrola. |
| Cílené sady | Playlistová zahrání 20, timestamp intervaly 22, historie 22, kompaktní přehled 25, Hraní 18 a Nejlepší zahrání včetně Chromium 23 kontrol prošlo. Sedm jednotkových a kontraktních souborů prošlo včetně kontroly úplného balíčku a 28 kontrol úložiště. |
| Prohlížečové regrese výchozího stavu | Rozšířený Chromium test Matice `vz2_history.browser.js` se zastavil na již existující kontrole geometrie. `vz2_delete_link.browser.js` se zastavil při čekání na tlačítko časových značek. Test `vz2_offline.browser.test.js` se zastavil při inicializaci ovládacích prvků a vypršel při čekání na připravenou stránku. Všechny tři problémy se projevily také na referenčním commitu `4c07884` se stejným Chromium. Serverové scénáře uspěly včetně odmítnutí přístupu ke smazanému souboru. |
| Provozní ověření | Počty skutečné DB pocházejí z uživatelem poskytnuté předmigrační diagnostiky. Izolované testy používaly syntetická data. Aktuální výsledky hostingu po migraci, existence fyzických nahrávek a koordinace Alfy a Bety budou ověřeny v samostatně schváleném nasazení. |

Dokončený krok 2A.2 je připravený ke kontrole. Krok 2B čeká na schválení.

## 2B Společný datový zdroj a resolver

### Rozsah a vstup do API

Etapa vychází z větve `work` na commitu `3b824496dde1af50efd509089f2b70ab784abf37`. Nové rozhraní vyžaduje schéma po migraci 016 a používá stejné přihlášení a pravidla pro zpřístupnění souborů jako ostatní čtecí rozhraní VZ2. Modul `vz2_plays.php` načte projekci katalogových tabulek, sestaví identity, popisky, skupiny a detail. Modul `vz2_play_sources.php` vyhodnotí kandidáty zdrojů, dostupnost a akce. JSON poskytuje samostatný endpoint. Oprávnění k editaci playlistů pochází z `vz2_playlists_can_edit()`. [Datový modul](../../../php/inc/vz2_plays.php) · [Resolver](../../../php/inc/vz2_play_sources.php) · [Endpoint](../../../php/ajax/vz2_plays.php) · [Playlisty](../../../php/inc/vz2_playlists.php)

| Požadavek | Výstup |
| --- | --- |
| `GET php/ajax/vz2_plays.php` | Seznam v kontextu `recordings`. |
| `GET php/ajax/vz2_plays.php?context=segments` | Tentýž seznam s předností originálu. Hodnoty kontextu jsou `recordings`, `playlists`, `segments` a `matrix`. Index může použít běžný kontext `recordings`. |
| `GET php/ajax/vz2_plays.php?context=matrix&id=play%3A42` | Detail jedné položky se stejnou projekcí a kontextem jako v hlavním seznamu. |
| `GET php/ajax/vz2_plays.php?id=recording%3A15` | Detail nepřipojené samostatné nebo celé nahrávky. |

Odpovědi používají UTF-8 a `Cache-Control: no-store`. Úspěch obsahuje `ok: true`, `version: 1` a `context`. Chyba obsahuje `ok: false` a `error` s textem. Stavy HTTP zahrnují 400 pro neplatné ID nebo kontext, 401 pro nepřihlášeného uživatele, 404 pro chybějící či vyřazenou položku, 405 pro jinou metodu a 503 při neověřeném úložišti nebo nedostupné konfiguraci VZ2. Neočekávaná chyba vrací 500 s obecným textem. Příklad 404 je smazané zahrání nebo žádost o `recording:<id>` připojeného klipu. Úspěšný GET pouze čte. Životní cyklus zahrání dál spravují dosavadní zapisující rozhraní.

### JSON kontrakt v1

Seznam obsahuje následující klíče vedle společné hlavičky.

| Klíč | Typ a význam |
| --- | --- |
| `songs`, `rehearsals` | Pole dostupných katalogových metadat, každé s `id` (číslo), `title`, `sort_order` (číslo) a `lifecycle`. Skladby mohou být `active` nebo `archived`. Zkoušky jsou `active`. Pole respektují pořadí příslušného pohledu a mohou zahrnovat prázdné kolekce. |
| `items` | Objekt indexovaný stabilním ID. Každá položka je serializována jednou. |
| `files` | Objekt indexovaný desítkovým ID souboru jako řetězcem. Zahrnuje pouze soubory použité jako reference některé položky. |
| `groups` | Objekt se dvěma poli `song` a `rehearsal`. Každá skupina má `id` jako `song:25` nebo `rehearsal:none`, `collection_id` jako číslo nebo `null`, `title` a seřazené pole `item_ids`. Skupiny bez položek chybí. |

Prázdné indexy jsou objekty `{}`. Prázdné seznamy jsou pole `[]`. Volitelná skalární data a chybějící kandidáti jsou `null`. Všechny časy a délky jsou číselné milisekundy.

| Pole položky | Typ a zdroj |
| --- | --- |
| `id`, `kind`, `play_id` | `play:<id>` z `vz2_rehearsal_plays.id` nebo `recording:<id>` z `vz2_recordings.id`. Druh je `play`, `recording` nebo `rehearsal_recording`. `play_id` je číslo nebo `null`. |
| `song_id`, `song_title`, `song_title_snapshot` | Přiřazení zahrání nebo kolekce samostatné nahrávky. Aktuální katalogový název má přednost před historickým snapshotem z řádku zahrání. Jednotlivé hodnoty mohou být `null`. |
| `rehearsal_id`, `rehearsal_title`, `rehearsal_title_snapshot` | Příslušnost zahrání či celé nahrávky ke zkoušce a její název. Stejné pravidlo pro snapshot i `null`. |
| `label`, `label_origin` | Řetězce nebo `null`. Původ je `manual`, `attempt`, `section` či `recording_title`. Poslední varianta používá katalogový název samostatné nahrávky. U celé zkoušky je popisek prázdný a UI může dodat označení typu. |
| `range` | `start_ms` a `end_ms` jsou původní hranice z explicitně propojených timestampů. `completeness` je `complete` při obou hranicích, `open` při samotném začátku a `none` bez původního časového ukotvení. |
| `sources` | Objekt s klíči `original`, `clip`, `recording`. Hodnota je kandidát nebo `null`. Typ zdroje plyne z klíče. |
| `preferred_source` | Klíč kandidáta pro primární akci zvoleného kontextu nebo `null`. |
| `available`, `unavailable_reasons` | Boolean potvrzuje použitelný zdroj pro běžný poslech. Pole doložených stavů je prázdné, pokud je položka dostupná. |
| `technical` | `source` identifikuje zobrazeného kandidáta. `file_name` je zobrazované jméno souboru nebo `null`. `start_ms` a `end_ms` jsou hranice tohoto kandidáta a `duration_ms` délka jeho audia, každá hodnota může být `null`. Přednost má preferovaný zdroj, poté použitelný náhled a nakonec evidovaný zdroj. |
| `sort` | `recording_order`, `recording_id` a `id` pro stabilní pořadí. První dvě hodnoty jsou `null` u zahrání bez časového ukotvení. Poslední je číselné ID zahrání nebo nahrávky. |
| `actions`, `has_detail` | Objekt akcí popsaný níže a boolean dostupnosti čtecího detailu. `has_detail` je pro každou vrácenou položku `true`. |

Kandidát poskytuje `recording_id`, `file_id` (číslo nebo `null`), `state`, `available` (boolean) a `start_ms`, `end_ms`, `duration_ms`. Čas pro originál vychází z evidované hranice. Konec se při známé délce zdroje zkrátí na její hodnotu. Pokud začátek leží na konci nebo za ním, je stav `out_of_range`. Pro celé soubory je začátek `0` a konec `null`, což znamená přehrání celého souboru. U chybějící délky na souboru se používá evidovaná délka nahrávky. `range` položky stále obsahuje skutečně uložené hranice.

Soubor v indexu `files` má `id`, `title`, `display_name`, `original_name`, `format`, `mime_type`, `byte_size`, `sha256`, `duration_ms`, `sort_order`, `state`, `deleted_at` a `url`. Číselné jsou `id`, `byte_size`, `duration_ms` a `sort_order`. `duration_ms`, `deleted_at` a `url` mohou být `null`. `deleted_at` je databázový čas UTC. URL je relativní vůči kořeni aplikace a obsahuje identifikátor i hash verze. Fyzické cesty, interní ID autorů či mazajících a samotný obsah souboru se nepřenášejí. [Veřejná metadata katalogu](../../../php/inc/vz2_catalog.php) · [Obsluha URL](../../../php/ajax/vz2_files.php)

### Identita, zdroje a akce

Každý zahraný úsek nebo clip-only historie má ID svého řádku v `vz2_rehearsal_plays`. Připojení klipu, změna dostupnosti či změna hranic ID neovlivní. Samostatnou projekci klipu potlačí výhradně explicitní odkaz `clip_recording_id`. Odpojený klip lze znovu najít pod jeho `recording:<id>`. Identické názvy, velikosti nebo hashe nejsou vazby. Celá zkouška zůstává samostatná i při výskytu jejích časových zahrání. Fyzické odstranění audia ponechá záznam, dokud existuje jeho identita. Úmyslné odstranění zahrání vyřadí položku. [Migrace](../../migrations/016_vz2_play_identity.sql) · [Projekce](../../../php/inc/vz2_plays.php)

Vícestopá nahrávka nemá monofonní URL ani při jediné stopě. Zahrání s výhradně vícestopými zdroji se vynechává. Explicitně připojený jednostopý výstup zahrání zahrne, i když původní zdroj byl vícestopý. Identita zůstává v historickém seznamu i po pozdějším odebrání audia tohoto výstupu. Multitrack se v takovém případě může objevit pouze jako odkaz na identitu originálu se stavem `multitrack` a `file_id: null`. Pro vícestopé historické vazby Matice dál používá `vz2_history.php`. [Historie Matice](../../../php/inc/vz2_history.php)

| Kontext | První a další kandidát | Poznámka |
| --- | --- | --- |
| `recordings`, `matrix` | `clip` → `original` → `recording` | Originál s otevřeným rozsahem lze otevřít od známého začátku. |
| `segments` | `original` → `clip` → `recording` | Adaptér využije `sources.original.start_ms` pro přesun kurzoru. |
| `playlists` | `clip` → úplný `original` → `recording` z aktivní kolekce | Otevřený originál lze poslechnout z akce `play` i při `preferred_source: null`. Stávající zápis playlistu přijímá archivovaný klip přes identitu zahrání. Samostatnou archivovanou nahrávku lze poslouchat, její přidání nepovoluje stávající zápis. |

Každá akce obsahuje `possible` (technická způsobilost za aktuálních pravidel), `permitted` (oprávnění role a režimu webu), `allowed` (obě podmínky) a `source` (klíč kandidáta nebo `null`). Klient se při provedení řídí `allowed`. Stávající zápis playlistu i obsluha souboru dále provádějí vlastní rozhodnou kontrolu.

| Klíč akce | Zdroj a význam |
| --- | --- |
| `play` | Preferovaný zdroj, případně zdroj pro náhled. |
| `open_original` | Použitelný `original` a jeho pozice. Chybí-li, použije adaptér Úseků hlavní preferenci včetně klipu nebo celé nahrávky. |
| `add_to_playlist` | Playlistový kandidát bez ohledu na zvolený kontext. Povolení zápisu vyžaduje administrátora nebo muzikanta s právem `reorder` a zapisovatelný web. Host může poslouchat. |
| `download` | Celý dostupný fyzický soubor. Pole `scope` je `clip_file`, `recording_file` nebo `null`. `recording_file` u úseku znamená celý originál. Použije se stejná URL doplněná o `&download=1`. U originálu mimo hranice může být celý soubor stále použitelný. |
| `keep_offline` | Tentýž celý fyzický soubor pro existující správu kopií v zařízení. |
| `detail` | Informativní detail s `source: null`, dostupný i u historické položky bez audia. |

Stav souboru může být `available`, `pending`, `deleting`, `deleted`, `missing` nebo `unsafe_path`. Stav kandidáta může navíc být `no_file`, `restricted`, `multitrack` či `out_of_range`. `missing` znamená existující evidenci s chybějícím fyzickým souborem, `unsafe_path` neplatnou cestu v úložišti a `restricted` nepřípustný životní cyklus nahrávky nebo kolekce. Vícestopý kandidát, omezený kandidát a kandidát bez souboru žádné souborové ID neposkytnou. Pole `unavailable_reasons` vypisuje doložené stavy nabízených mono zdrojů bez duplikátů. Samo neurčuje důvod ani úmysl odstranění.

Pro offline vrstvu předat z verze souboru `id`, `sha256`, `byte_size` a povolenou `url`. Zelenou tečku rozhodne klient podle shody kopie v IndexedDB, červená znamená použitelný zdroj ze serveru a šedá doloženou absenci použitelného zdroje. Aktuální serverový zákaz má přednost před kopií v zařízení. Při dočasné chybě požadavku chybí nové rozhodnutí serveru, takže ji klient nesmí interpretovat jako smazání audia. Při skutečném požadavku na soubor se znovu kontroluje životní cyklus, verze i cesta. [Cache](../../../js/vz2-cache.js) · [Pravidla souborů](../../../php/inc/vz2_storage.php)

### Popisky, skupiny a filtry

`vz2_timestamp_custom_label()` společně s modelem timestampů ořízne ruční text a rozpozná `↑` a `↓`. `Pokus N` používá časovaná zahrání stejné skladby a zkoušky s klíčem `(recording.sort_order, recording.id, start.time_ms, play.id)`. Počítají se i otevřené a ručně pojmenované pokusy a zahrání, která jsou nedostupná nebo mají jen vícestopý zdroj. Je to širší výběr než v Nejlepších zahráních. `Úsek N` používá všechny explicitní začátky dané nahrávky podle `(time_ms, id)`. Úplná absence popisku je `null`. Případná výpustka je věcí komponenty. Čísla se počítají před sestavením skupin a filtrem. [Model popisků](../../../php/inc/vz2_timestamp_model.php) · [Pořadí Nejlepších zahrání](../../../php/inc/vz2_best_takes.php)

- Skladby se řadí katalogově vzestupně podle dvojice `(sort_order, id)`. Uvnitř začínají nejnovější zkoušky, v rámci stejné zkoušky se zachovává pořadí podle zdroje a času. Samostatné nahrávky bez vazby na zkoušku přijdou nakonec. Celé zkoušky v tomto pohledu chybí. Zařazením zahrání bez skladby vzniká poslední skupina `song:none`.
- Zkoušky používají obrácený katalogový klíč `(sort_order, id)`. Uvnitř skupiny jsou celé nahrávky podle `(recording.sort_order, recording.id)`, pak časovaná zahrání v pořadí jako u `Pokus N`, pak nečasovaná podle ID. Zahrání s klipem dědí časovou pozici originálu. `rehearsal:none` je poslední.
- Podle `song_id: null` může komponenta zobrazit neutrální štítek „Nepřiřazeno“. Podle `rehearsal_id: null` může zobrazit „Bez zkoušky“. Druh `rehearsal_recording` skryje při aktivním filtru konkrétních skladeb.
- Filtr skladeb pracuje s množinou ID, filtr dostupnosti s `available`. Pro hledání jsou k dispozici `song_title`, `rehearsal_title`, `label` a `display_name` i `original_name` obou zdrojů v `files`. V každé skupině se filtruje její `item_ids` bez změny pořadí a bez přepočtu popisků. Totéž platí pro výběr dvojice `song_id` a `rehearsal_id` do buňky Matice. Výběr, nastavení stránky a stav rozbalení patří do 2C.

Při řazení chronologie se vychází z katalogového pořadí a z toho, že katalog řadí nově přidanou zkoušku na konec. Schéma nemá skutečné datum zkoušky ani společnou časovou osu více zdrojů. Pokud bylo katalogové pořadí změněno proti bodům v čase, API respektuje jeho aktuální hodnoty. [Katalog](../../../php/inc/vz2_catalog.php) · [Projekce skupin](../../../php/inc/vz2_plays.php)

### Detail

Odpověď detailu má společnou hlavičku, `item` ve stejném tvaru jako v seznamu, `files` s podmnožinou použitých souborů a `detail`. Ten obsahuje `recordings` se stejnými třemi klíči jako `sources` a pole `notes`. Položka `recordings` má `id`, `title` a `summary` (řetězec nebo `null`). Pro nepovolený, chybějící nebo vícestopý zdroj je celý její objekt `null`. Nedostupný soubor při jinak čitelné nahrávce nemaže její popis ani poznámky.

Každá poznámka má `id`, `time_ms`, `body` a `note_text` (řetězec nebo `null`). Úplné zahrání bere značky typu `note` z originálu v intervalu `[start_ms, end_ms)` podle uložených hranic. Celá nebo samostatná nahrávka může vrátit poznámky celého souboru. Otevřené a clip-only zahrání mají `notes: []`. Pro neukotvenou historii může detail zobrazit existující popis klipu a evidované stavy bez odhadu původního rozsahu.

### Příklady položek

Následující výřezy ukazují odlišné tvary pro kontext `recordings`. Ve všech případech se souborová metadata čtou ze stejného `files`. Kódy níže odpovídají výše popsanému kontraktu.

~~~json
{
  "id": "play:42",
  "kind": "play",
  "play_id": 42,
  "song_id": 7,
  "song_title": "Sestup",
  "rehearsal_id": 128,
  "rehearsal_title": "S128",
  "label": "Nový závěr",
  "label_origin": "manual",
  "range": { "start_ms": 312000, "end_ms": 634000, "completeness": "complete" },
  "sources": {
    "original": { "recording_id": 15, "file_id": 50, "state": "available", "start_ms": 312000, "end_ms": 634000, "duration_ms": 5076000, "available": true },
    "clip": { "recording_id": 25, "file_id": 60, "state": "available", "start_ms": 0, "end_ms": null, "duration_ms": 322000, "available": true },
    "recording": null
  },
  "preferred_source": "clip",
  "available": true,
  "unavailable_reasons": [],
  "technical": { "source": "clip", "file_name": "S128_sestup.mp3", "start_ms": 0, "end_ms": null, "duration_ms": 322000 }
}
~~~

~~~json
{
  "id": "play:43",
  "kind": "play",
  "label": "Úsek 2",
  "label_origin": "section",
  "song_id": null,
  "range": { "start_ms": 765000, "end_ms": null, "completeness": "open" },
  "preferred_source": "original",
  "available": true,
  "technical": { "source": "original", "file_name": "S128.mp3", "start_ms": 765000, "end_ms": null, "duration_ms": 5076000 },
  "actions": {
    "play": { "possible": true, "permitted": true, "allowed": true, "source": "original" },
    "add_to_playlist": { "possible": false, "permitted": true, "allowed": false, "source": null }
  }
}
~~~

~~~json
{
  "id": "play:19",
  "kind": "play",
  "label": "Pokus 2",
  "label_origin": "attempt",
  "range": { "start_ms": 132000, "end_ms": 250000, "completeness": "complete" },
  "sources": {
    "original": { "recording_id": 3, "file_id": 18, "state": "deleted", "start_ms": 132000, "end_ms": 250000, "duration_ms": 3800000, "available": false },
    "clip": null,
    "recording": null
  },
  "preferred_source": null,
  "available": false,
  "unavailable_reasons": ["deleted"],
  "has_detail": true
}
~~~

~~~json
{
  "id": "recording:26",
  "kind": "recording",
  "play_id": null,
  "song_id": 7,
  "rehearsal_id": null,
  "label": "Demáč",
  "label_origin": "recording_title",
  "range": { "start_ms": null, "end_ms": null, "completeness": "none" },
  "sources": {
    "original": null,
    "clip": null,
    "recording": { "recording_id": 26, "file_id": 61, "state": "available", "start_ms": 0, "end_ms": null, "duration_ms": 265000, "available": true }
  },
  "preferred_source": "recording",
  "available": true
}
~~~

~~~json
{
  "id": "recording:15",
  "kind": "rehearsal_recording",
  "play_id": null,
  "song_id": null,
  "rehearsal_id": 128,
  "rehearsal_title": "S128",
  "label": null,
  "range": { "start_ms": null, "end_ms": null, "completeness": "none" },
  "preferred_source": "recording",
  "available": true,
  "technical": { "source": "recording", "file_name": "S128.mp3", "start_ms": 0, "end_ms": null, "duration_ms": 5076000 },
  "sort": { "recording_order": 0, "recording_id": 15, "id": 15 }
}
~~~

### Výkon, ověření a návaznost

Seznam provádí pět hromadných SELECTů. Čte kolekce, nahrávky s přímým klíčem výstřižku, zahrání s počtem pokusů, pořadí explicitních začátků a veřejně čitelné mono soubory. Používá konzistentní čtecí transakci, indexovaná ID, unikátní klíč klipu, existující index historie podle zkoušky a skladby a index timestampů podle nahrávky a času. Detail omezuje dotazy na požadovanou identitu, její nahrávky, soubory a popisky ve stejné skupině. Poznámky přidává podle potřeb položky.

Úložiště se ověřuje jednou pro daný čtecí požadavek. Každý potřebný kandidátní mono soubor ve stavu `available` prochází existující kontrolou cesty a `is_file`, nezávisle na tom, kolikrát na něj zahrání odkazují. Nečtou se bajty audia ani waveformy a nevzniká jednotlivý HTTP požadavek na ověření každého souboru. Výkon závisí i na I/O úložiště. Když je ve výjimečných datech více souborů jedné mono nahrávky, výběr je deterministický podle `(sort_order, id)` s předností prvního fyzicky dostupného.

Měření proběhlo na izolované MariaDB 11.4.12 a PHP 8.1.2 po aplikaci migrací 001–016. Časy jsou mediány sedmi lokálních běhů včetně serializace JSON, bez přihlášení a síťového přenosu. Počet dotazů sleduje rozdíl počítadla `Com_select` na stejném spojení. HTTP odpověď velkého seznamu měla shodný počet bajtů. Velká sada přidala 2 400 zahrání a 120 celých mono nahrávek s fyzickými soubory do stejné zkoušky.

| Scénář | Položky / soubory | SELECT | JSON v bajtech | Medián |
| --- | ---: | ---: | ---: | ---: |
| Malý seznam | 19 / 12 | 5 | 31 917 | 4,06 ms |
| Velký seznam | 2 539 / 132 | 5 | 3 490 931 | 100,64 ms |
| Stejný detail v malé sadě | 1 / 1 | 5 | 2 120 | 4,72 ms |
| Stejný detail ve velké sadě | 1 / 1 | 5 | 2 120 | 18,56 ms |

Velký seznam měl při lokálním použití gzip velikost 90 821 bajtů. Endpoint se spoléhá na obvyklou HTTP kompresi serveru, takže na pomalé síti záleží na jejím nastavení. U velkých zkoušek může vzrůst cena výpočtu čísla pokusu v detailu, protože detail zachovává číslo celého výběru. Měření podporuje jeden soubor dat pro běžné klientské filtrování. Serverové filtrování má smysl znovu posoudit podle reálného objemu a přenosu.

| Ověření | Výsledek |
| --- | --- |
| `VZ2_TEST_SUITE=plays` | 31 kontrol. Reálné HTTP, izolovaná DB a fyzické syntetické audio. |
| Výchozí `vz2_integration.test.js` | 204 kontrol. Zahrnuje existující historii, timestampy, přístupy k souborům, výměnu audia a přechod prostředí. |
| `VZ2_TEST_SUITE=play-migration` | 25 kontrol migrace a pravidel identity z 2A.2. |
| `VZ2_TEST_SUITE=playlist-plays`, `history`, `file-browser` | 20, 22 a 21 kontrol. Správa souborů ověřena Chromium. |
| `vz2_history_contract`, `vz2_timestamp_model`, `vz2_timestamp_replacement_playback`, `vz2_storage` | Všechny čtyři samostatné předchozí regresní sady prošly. |

Spuštění cílené sady využívá `PHP_BIN` a vyhrazený lokální `VZ2_TEST_DB_PORT` mimo produkční port. Testy vytvoří a odstraní vlastní databázi. Konfiguraci i data pro měření drží v dočasné testovací kopii. Není zapotřebí testovací stránka.

Před nasazením závisí čtení na dokončené migraci 016 a kontrolách popsaných v etapě 2A.2. Zkoušky výkonu pracovaly se syntetickými lokálními daty, takže latenci hostingu a jeho HTTP kompresi je potřeba ověřit zvlášť. Komponenta 2C může nad jednou odpovědí přepínat seskupení, filtrovat, vyhledávat a načítat detail na vyžádání. Playback, smyčky, časy v sekundách, stav rozbalení a uložení filtrů patří do klientských adaptérů a komponenty. [Integrační test](../../tests/vz2_plays.integration.js)

## 2C Společná vizuální komponenta

Etapa vychází z commitu `7538f01b24b57a6b4325d8cac53886e6159adfaa` na čisté větvi `work`. Komponenta spotřebovává stávající JSON v1. Oba pohledy sdílejí indexy `items` a `files` a zachovávají pořadí `groups.song`, `groups.rehearsal` i jejich `item_ids`. Normalizace textu umožňuje hledat bez ohledu na velikost písmen a diakritiku. Vyhledávají se popisky, aktuální názvy i snapshoty kolekcí a názvy obou souborových zdrojů. Vykreslení průběžně zachovává existující DOM nezměněných skupin a viditelných položek. [Model a filtry](../../../js/vz2-plays-model.js) · [Komponenta](../../../js/vz2-plays-list.js) · [Styly](../../../css/vz2-plays-list.css)

### Zapojení a veřejné rozhraní

Host vloží `css/themes.css` a `css/vz2-plays-list.css` a připraví prázdný kontejner. Pro offline dostupnost načte existující `vz2-cache.js` a `vz2-downloads.js` po nastavení `window.VZ2.cachePrefix`. Poté načte v pořadí `vz2-song-colors.js`, `vz2-plays-model.js` a `vz2-plays-list.js`. V přihlášeném hostiteli defaultní čtečka používá relativní adresu `php/ajax/vz2_plays.php`, `context` a pro detail i `id`. Host s jinou základní cestou předá `endpoint` nebo vlastní načítání.

~~~js
const list = Vz2PlaysList.create(container, {
    context: 'playlists',
    menuActions: [{ name: 'play', label: 'Poslechnout' }, { name: 'download' }],
    onAction({ id, name, item, source, file, rule }) {
        host.handleRecordingAction({ id, name, item, source, file, rule });
    }
});
~~~

| Volba | Význam |
| --- | --- |
| `context` | `recordings` (výchozí), `playlists`, `segments` nebo `matrix`. Musí odpovídat kontextu dodaných dat. |
| `data`, `autoLoad`, `endpoint` | Dodaná odpověď v1, vypnutí automatického požadavku pomocí `false`, případně vlastní URL. |
| `loadList({ context, signal })`, `loadDetail(id, { context, signal })` | Volitelné asynchronní čtečky se stejnou odpovědí v1. Použijí `AbortSignal`, pokud načítání podporuje zrušení. I odpovědi čteček bez zrušení se po nahrazení ignorují. |
| `grouped`, `controls` | Zobrazení se skupinami a viditelnost jednotlivých ovladačů. Klíče `view`, `songs`, `available` a `search` skryje hodnota `false`. V kontextu Matice jsou výchozí všechny skryté a položky jsou ploché. |
| `environment`, `preferenceKey`, `availableOnly` | Rozlišení prostředí a trvalého klíče pro hostitele, volitelný výchozí filtr dostupnosti. Prostředí se implicitně odvodí z `VZ2.cachePrefix`, klíč z kontextu. `availableOnly` je implicitně zapnuté pro Playlisty. |
| `restrict(item)` | Omezí množinu položek před vykreslením, například na dvojici `song_id` a `rehearsal_id` v buňce Matice. |
| `primaryAction`, `onAction` | Volitelný klíč hlavní akce. Callback přijme `{id, name, item, rule, source, file}`. Zdroj i soubor jsou objekty kontraktu nebo `null`. Akce se aktivuje jen při `allowed: true`. |
| `menuActions` | Seřazené pole objektů `{ name, label, icon, visible, onAction }`. Povinný je název akce z API. `label` může být text nebo funkce nad daty akce. `icon` je textový symbol. `visible(payload)` může akci skrýt. `onAction` na akci má přednost před obecným callbackem. |
| `downloads` | Volitelný adaptér se stejným rozhraním `watchFiles(files, element, callback)` jako `Vz2Downloads`. V běžném hostiteli se používá přímo existující správce zařízení. |

Instance vrací `reload()`, `setData(payload)`, `configure(options)`, `setRestriction(predicate)`, `refreshAvailability()` a `destroy()`. `setData` nahradí projekci, zachová platná rozbalení skupin a zneplatní detail. `configure` mění volby za běhu. Při změně kontextu načte jeho data, pokud je host rovnou nepředá, a začne s novým stavem rozbalení. `refreshAvailability` obnoví přihlášení k verzím viditelných souborů bez výměny řádků. `destroy` zruší žádosti, odhlásí pozorování souborů, odstraní listenery mimo kořen instance i její DOM. Při neúspěšné aktualizaci se ponechá poslední úspěšně načtená projekce s možností opakovat požadavek.

### Kontexty a budoucí adaptéry

- **Nahrávky a index** předají `context: 'recordings'` a v callbacku připojí svůj přehrávač. Výchozí zobrazení zahrnuje i historii bez audia. Kontrakt rozlišuje časy původního úseku a časy zvoleného souboru.
- **Playlisty** předají `context: 'playlists'` a přidají `play` do menu pro náhled. Hlavní akce s plus použije `add_to_playlist`. Host přidá položku podle `id` a kontextové informace z callbacku. Komponenta po callbacku ponechá DOM, rozbalení i pozici. Při nedokončeném originálu může zůstat dostupný náhled bez hlavní akce.
- **Úseky** předají `context: 'segments'`. Hlavní akce preferuje `open_original` a předá `source.start_ms` editoru. Při chybějícím originálu je hlavní akcí `play` s dostupným klipem nebo celou nahrávkou. Adaptér editoru otevře tento zdroj a nastaví pozici bez automatického přehrávání.
- **Matice** předá `context: 'matrix'` a `restrict: item => item.song_id === songId && item.rehearsal_id === rehearsalId`. Komponenta použije stejný řádek a detail v plochém seznamu. Stávající historie Matice zůstává zdrojem oddělených vícestopých vazeb.

### Stav, vzhled a offline dostupnost

Trvalý klíč `vz2:plays:v1:<prostředí>:<kontext>` nese pouze `view`, `songs` a `availableOnly`. Hodnoty se validují, odstraněné skladby se vyřadí při načtení katalogu a při chybě úložiště funguje stav v paměti. Dvě instance mohou záměrně číst stejné výchozí preference a dál mají vlastní stav. Pro rozdílné uložené preference hostitel předá odlišné `preferenceKey`. Rozbalení obou pohledů, detail, hledání a otevřené menu jsou pouze v paměti. Hledání automaticky zobrazí obsah nalezených skupin bez zápisu do jejich běžného stavu.

Detail se načte při prvním rozbalení, po chybě se dá opakovat a zůstává čitelný i u historie bez audia. Obsah se vkládá jako text. Stavová tečka sleduje soubor hlavní akce nebo povoleného náhledu podle `id`, hashe a velikosti. Pozorování se sdílí mezi viditelnými řádky jedné instance s totožným souborem. Používá se `Vz2Downloads.watchFiles()` a existující IndexedDB. Tečka i hlavní tlačítko mají přístupný textový popis stavu. Soubor bez platné URL a povolené akce se stávajícím offline úložištěm neověřuje. [Správa zařízení](../../../js/vz2-downloads.js) · [Společné stavové styly](../../../css/themes.css)

Společná paleta 24 přírodních odstínů používá dosavadní hash řetězce `song:<id>`. Větší paleta mění některé odstíny v režimu podle skladby. Úseky a seznam pro stejné ID vždy použijí společnou funkci. Ostatní režimy barev Úseků používají původní hodnoty. Potřebná závislost se načítá v `index.php` a `useky.php`. Ovladače používají textové symboly, aby zůstaly viditelné i bez ikonového fontu. [Paleta](../../../js/vz2-song-colors.js) · [Model Úseků](../../../js/vz2-segments-model.js)

### Testovací prostředí a měření

Náhled je uložený pod `_pomocne/tests/` mimo distribuované soubory. Pro lokální kontrolu servírovat kořen pracovní kopie přes HTTP a otevřít `/_pomocne/tests/vz2_plays_preview.html`. Volba kontextu a velké sady používá syntetická data ve tvaru kontraktu v1. Akce zapisují pouze do zobrazeného testovacího výstupu. [Náhled](../../tests/vz2_plays_preview.html) · [Testovací data](../../tests/vz2_plays_fixture.js) · [Automatizované ověření](../../tests/vz2_plays_list.browser.test.js)

- Chromium ověřilo oba pohledy, varianty kontextů, pořadí, stav filtrů a rozbalení, oprávnění podle `allowed`, načítaný na vyžádání a opakovaný detail, opožděné odpovědi, přístupné ovladače a IndexedDB se správnou i chybnou verzí souboru. Vizuální kontrola proběhla při šířkách 1 100 a 350 px. Test prověřil, že dlouhý název nezpůsobí horizontální přesah.
- Syntetická sada obsahovala 2 508 položek a při inicializaci vytvořila nula řádků. Po otevření první skupiny vzniklo 837 řádků, po hledání zůstal jeden. Ve dvou lokálních měřeních trvala inicializace přibližně 9–23 ms, otevření velké skupiny 27–48 ms a zúžení hledáním 4–5 ms. Měřil se synchronní běh JS a vytvoření DOM bez vykreslení prohlížečem a síťového času. Test nezaznamenal žádný požadavek na audio.
- Čtecí regresní sada 2B prošla všemi 31 kontrolami na izolované MariaDB 11.4.12. Prošel test projekce Úseků a kontrola syntaxe PHP a JS. Plná HTTP regrese prošla všemi 204 kontrolami.
- Tři dřívější prohlížečové neúspěchy jsou zaznamenány v [evidenci pro Dota](../../chyby-pro-dota.md). Novou komponentu zatím ověřil Chromium. Safari, skutečné rozmístění v hostitelských stránkách a reálná latence hostingu zůstávají k ověření v dalších schválených krocích.

## 2D Izolované ověření společného základu

### Prostředí, data a rozsah

Ověření začalo na čisté větvi `work` v commitu `54a6d648e14383f16122098b5d3f9eede6857254`, shodném s čerstvě načtenou `origin/beta`. Běželo na izolované MariaDB 11.4.12, PHP 8.1.2 a Chromium 151. PHP odpovídá produkční řadě 8.1. Přesná provozní verze 8.1.32 a konfigurace hostingu nebyly součástí tohoto běhu. Firefox, Playwright WebKit ani skutečné Safari nebyly v prostředí k dispozici.

Integrační test načítá komponentu v dočasné kopii webu. Komponenta volá přihlášený PHP endpoint nad izolovanou databází. Testovací HTML neobsahuje JSON položek a nemá vlastní datový zdroj. Poslední dva scénáře chyb sítě záměrně přeruší nebo pozdrží jednotlivé odpovědi. Test založí skutečné skladbové a zkušební kolekce, timestampy, mono a multitrack nahrávky, vazby výstřižků, archivovanou skladbu, historii s odstraněným audiem a poznámky. Používá malé syntetické WAV a jednu řídkou mono WAV s platnou délkou 1:24:36 pro ověření dlouhého času. V zátěžové sadě přidává 2 520 zahrání ve 120 dalších fyzických WAV. [Příprava dat](../../tests/vz2_plays.integration.js) · [Testovací hostitel](../../tests/vz2_plays_api_test.html) · [Integrovaný test](../../tests/vz2_plays_api.browser.js)

### Integrované scénáře

| Oblast | Doložený výsledek |
| --- | --- |
| Načtení, řazení a klientská práce | Skupiny a pořadí položek obou pohledů odpovídají skutečné odpovědi. Přepnutí pohledu, filtry a hledání obou zdrojů bez diakritiky nevyvolaly další GET seznamu. Výstřižek vázaný na zahrání se neobjevil jako další řádek. Plné zkoušky zůstávají na začátku pohledu podle zkoušek a zmizí při filtru skladeb. |
| Identita | Doplnění konce, posun obou hranic, změna popisku, přiřazení, odebrání i opětovné přiřazení ponechaly shodné API ID i řádek. Připojení, výměna a odpojení klipu změnily pouze zdroj a samostatnou projekci. Pokus odpojit jediný clip-only zdroj vrátil 409. Přesun originálu do jiné zkoušky ponechal ID. Úmyslné odstranění odstranilo položku a detail vrátil 404. Samotné odebrání zvuku ponechalo historii a neměnilo uložený řádek playlistu. |
| Resolver a oprávnění | Skutečné payloady callbacků pro Nahrávky, Playlisty, Úseky a Matici se shodují v ID, akci, zdroji, souboru, URL, hranicích a pravidlu `allowed`. Playlisty mají samostatný náhled a po přidání ponechávají řádek i scroll. Úseky předají začátek originálu. Volání hostitele v testu pouze eviduje akci. Host v Playlistech nemá hlavní tlačítko přidání. Serverové testy pokryly nepřihlášeného uživatele, muzikanta, správce i režim bez zápisů. |
| Rozbalení a detail | Přetrvaly pohled a filtry, rozbalení při reloadu zaniklo. Instance s vlastním omezením se navzájem nerušily. Chybné či nečitelné preference použily výchozí stav. Detail se načetl až při otevření, opakovaně použil cache a po reloadu si vyžádal novou odpověď. Vykreslil popisy originálu a klipu, uvnitř časového rozsahu vybral pouze příslušné poznámky a u historie uvedl, že bylo audio odstraněno. Přerušený požadavek šel opakovat. Opožděný detail po odstranění instance nevytvořil nový DOM. |
| Offline a stavové tečky | Skutečný fyzický soubor byl uložen testem do stávající IndexedDB. Chybný hash, velikost ani starší verze po skutečné výměně audia položku neoznačily jako lokální. Správná verze se projevila i u dalších zahrání nad stejným originálem. Přepnutí na alternativu, zmizení jednoho či obou fyzických souborů a serverové odstranění souboru se propsaly do UI. Staré hashované URL vrátilo 409, odstraněné audio 410 a krátká síťová chyba ponechala poslední načtený seznam s možností opakovat požadavek. |
| Bezpečnost a kompatibilita | Neplatné ID, kontext a metody byly odmítnuté. Cesta s neplatným tvarem nevyšla z API ani přes existující souborovou bránu. Skutečné uživatelské značky HTML a text JavaScriptu zůstaly v DOM textem. Při blokované operaci úplného smazání zůstala audio, aktivní stav i vazby zkoušky a nahrávky beze změny. Regrese životního cyklu dále ověřily odmítnutí konkurenčního zápisu, opakování rozpracované souborové operace, uložené skryté pozice žebříčku, zachování vícestopých vazeb a počty Matice. |

### Migrace a obnova

Sada `play-migration` nejprve založila schéma po migraci 015 a skutečná předmigrační data. Spustila kontrolní SQL, pořídila logický dump do paměti přes `mariadb-dump` a obnovila jej do druhé testovací databáze. Normalizovaný dump i výstupy kontrol po obnově souhlasily se zdrojem. Nad obnovenou kopií prošla migrace 016. Přidala tři chybějící identity, zachovala původní ID a revizi, staré odkazy playlistu i pozice Nejlepších zahrání. Do počtů Matice přibylo pouze jedno dosud neevidované uzavřené přiřazené zahrání. Otevřené a nepřiřazené záznamy nezvýšily počet. Na původní testovací DB byl odmítnut nekonzistentní duplicitní začátek. Po jeho odstranění prošly DDL, unikátní klíč, kontrolní součty, vazby a opakování samotného doplnění bez dalších vložených řádků. Obnova používá dump, protože DDL má implicitní commit. [Test obnovy](../../tests/vz2_plays_restore.integration.js) · [Test migrace](../../tests/vz2_play_identity_migration.integration.js) · [Čtecí diagnostika](../../sql/seznam-zahrani-kontrola.sql)

### Revize architektury a cílené opravy

Migrace a PHP API oddělují trvalou identitu od dostupného zdroje, čtecí transakce sestavuje jediné normalizované JSON v1 a server samostatně autorizuje přístup k médiu. Klientský model filtruje již načtenou projekci. Instanční stav, operace hostitele, detaily a offline pozorování zůstávají mimo přehrávače. Uživatelská data jsou textové uzly. V této etapě se zachoval kontrakt v1 i databázová migrace.

- Informační štítek byl součástí klikací plochy a jeho kliknutí spouštělo hlavní akci. Cílená oprava ignoruje kliknutí na štítek a zachovává klávesnicovou aktivaci tlačítka. Integrační test prokázal původní selhání a po opravě prochází.
- Konfigurované nabídky dříve vytvářely všechna tlačítka hned při zobrazení řádku. Při zátěži se teď tlačítka vytvářejí až při otevření menu a prázdný kontejner dostává první sadu řádků najednou. Test nad 2 529 řádky jediné skupiny naměřil pokles počtu prvků po otevření z 43 166 na 35 579. Otevření takto velké skupiny stále může na slabém zařízení způsobit prodlevu. Před případnou virtualizací vyhodnotit rozložení reálných dat. [Změna komponenty](../../../js/vz2-plays-list.js)

### Vizuální ověření a měření

V Chromium jsem zkontroloval tmavý vzhled a kontejner o šířkách 1 200, 800, 500, 350 a 300 px. Ověření zahrnuje hlavní a technický řádek, neutrální a barevné štítky, tři stavy dostupnosti, zalomení ovládacího panelu, dlouhé názvy, skupiny, plné zkoušky, detaily a menu. Běh ověřil absenci horizontálního přetečení, pořadí tabulátoru, focus, názvy ovladačů, Escape a použití bez ikonového fontu. Šířky jsou šířky samotného kontejneru. Test ověřuje dotykové rozložení rozměrem, fyzické dotykové zařízení nebylo k dispozici.

Devět snímků je v lokálním pomocném adresáři `_pomocne/.runtime/plays-2d/`. Vytváří je přímo test z dat PHP a mimo distribuovaný balíček. Souborové názvy jsou `01-skladby-desktop.png`, `02-zkousky-desktop.png`, `03-panel-300.png`, `04-mobil-350.png`, `05-vice-skladeb.png`, `06-detail.png`, `07-historie-a-otevrene.png`, `08-playlisty.png` a `09-matice.png`. Pro opakování zadejte `VZ2_PLAYS_SCREENSHOTS` na existující adresář, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` na Chromium, `PHP_BIN` na PHP s mysqli a `VZ2_TEST_DB_PORT` na izolovanou MariaDB. Pak spusťte `VZ2_TEST_SUITE=plays-browser node _pomocne/tests/vz2_integration.test.js`. Pro kontrolu dumpu použijte `VZ2_TEST_SUITE=play-migration` a `VZ2_TEST_DB_CONTAINER` se jménem stejného vyhrazeného kontejneru MariaDB. Izolovaný náhled s ručně připraveným JSON z 2C dál slouží pro samostatné testování komponenty.

PHP časy jsou mediány sedmi lokálních běhů projekce a serializace. `Com_select` se měří na stejném spojení. Prohlížeč pro měření zpracoval skutečné HTTP body a měřil synchronní úseky práce s DOM bez následného paintu. Výsledky kolísají podle zatížení lokálního prostředí.

| Serverový scénář | Položky / soubory | SELECT | Nekomprimované JSON | Medián PHP |
| --- | ---: | ---: | ---: | ---: |
| Malý seznam | 18 / 12 | 5 | 30 642 B | 20,27 ms |
| Velký seznam | 2 658 / 132 | 5 | 3 652 549 B | 93,82 ms |
| Stejný detail v malé a velké sadě | 1 / 2 | 5 | 2 837 B | 3,33 / 3,26 ms |

| Prohlížeč, ms | Malý, lokálně | Velký, lokálně | Velký, simulovaná síť |
| --- | ---: | ---: | ---: |
| HTTP seznam včetně přečtení odpovědi | 99,0 | 305,6 | 2 149,2 |
| Parsování JSON | 0,6 | 47,2 | 15,4 |
| Inicializace komponenty | 21,7 | 32,6 | 22,7 |
| Otevření první skupiny | 4,6 | 187,9 | 104,6 |
| Přepnutí pohledu | 2,0 | 12,4 | 7,1 |
| Přepnutí dostupnosti | 0,4 | 1,0 | 0,6 |
| Hledání jednoho výsledku | 0,2 | 6,9 | 8,5 |
| HTTP detail včetně parsování | 112,3 | 45,8 | 130,1 |

Simulace v Chromiu používala 120 ms latence a stahování 2 MB/s. Velká skutečná odpověď z lokálního PHP měla po přepočtu gzip přibližně 98 kB. Simulace stahovala nekomprimované JSON a sama neprokazuje nastavení komprese na hostingu. Po inicializaci bylo v kontejneru 45 prvků a žádný řádek. Po otevření skupiny vzniklo 9 řádků a 179 prvků u malé sady a 2 529 řádků a 35 579 prvků u velké sady. Stejně jako v 2B seznam potřebuje pět SELECTů, velká sada zůstává řádově shodná s výkonem 2B. Zátěž 2C otevřela 837 řádků, kdežto zde jsou takřka všechny položky jedné skladby. Inicializace ani klientské přepnutí pohledu, filtr a hledání nevyžádaly audio, waveformy, kontroly jednotlivých souborů ani přednačtené detaily.

### Regresní výsledek

Ověřovací commit `ad19fa7b9aaadc9101f8aa06d0fd51472f367d6d` obsahuje integrační testy a obě cílené úpravy. Níže uvedené počty jsou kontrolní body v jednotlivých bězích a opakované scénáře se mohou překrývat.

| Sada | Úspěšné kontroly |
| --- | ---: |
| Skutečná databáze + PHP API + Chromium | 38 |
| Migrace, obnova, identita a bezpečnost mazání | 26 |
| Obecné HTTP integrace | 204 |
| Čtecí API 2B | 31 |
| Matice přes HTTP | 22 |
| Nejlepší zahrání včetně Chromium | 23 |
| Playlistová zahrání | 20 |
| Správa souborů včetně Chromium | 21 |
| Intervaly timestampů | 22 |

Celkem je to 407 úspěšných kontrol v těchto sadách. Dále prošlo sedm samostatných testovacích souborů včetně izolované komponenty 2C, modelu Úseků, modelu timestampů, kompatibility při výměně audia, úložiště, kontraktu historie a existujících kompatibilních fallbacků v Chromium. Syntaktické kontroly změněného JS a vybraných PHP modulů prošly.

Tři rozšířené staré prohlížečové běhy znovu selhaly ve stejných scénářích. Matice neprošla kontrolou geometrie, smazání značek čekalo na tlačítko a starý offline test zaznamenal chyby inicializace ovládacích prvků a timeout. Jde o výsledky známé z referenčního běhu 2A.2. Příčina ani uživatelský dopad zůstávají neurčené. Nová integrovaná cesta offline i serverový životní cyklus prošly. [Evidence závad](../../chyby-pro-dota.md)

### Připravenost na další schválené etapy

| Etapa | Připravenost kontraktu a komponenty | Budoucí adaptér a integrační ověření |
| --- | --- | --- |
| 3 Nahrávky | Kontrakt v1 a `recordings` pokrývají potřebný seznam, detail a informace pro volbu zdroje. Společný základ nemá známou blokující chybu. | Připojit existující přehrávač stránky, rozlišit skutečné hranice a smyčku, prověřit postupný poslech, chyby a offline přehrávání na výsledné stránce. |
| 4 Playlisty | `playlists` rozlišuje hlavní přidání a náhled. Stabilní ID a oprávnění jsou k dispozici. | Předat `play_id` nebo `recording_id` starému editoru, spustit náhled nezávisle, prověřit uložené playlisty, scroll a chování při souběhu. |
| 5 Úseky | Samostatná stránka `useky.php` použije kontext `segments` s předností originálu a náhradním výstřižkem. | Ověřit výběr bez automatického přehrávání, vazbu na časovou osu, výstřižek, změny značek a dosavadní workspace indexu. |
| 6 Matice | `matrix` a omezení na dvojici skladba a zkouška poskytují společný seznam pro detail buňky. | Založit `matice.php` se všemi dosavadními funkcemi Matice a sdílit implementaci pro samostatný vstup i budoucí index. Matice v indexu zůstane funkční. Prověřit statistiky, focus, geometrii, poslech a oddělené vícestopé vazby. Finální sjednocení indexu je samostatná pozdější etapa. Dřívější prohlížečový test geometrie zůstává v evidenci. |
| Hlavní index | Lze využít `recordings`, vlastní `preferenceKey` a předání akce mimo komponentu. | Zapojit stávající Looper a koordinaci s Mixérem, prověřit více instancí, úzký panel, načítání při vstupu do sekce a sdílení přehrávače. |

### Provozní checklist pro migraci 016

1. Ověřit a zaznamenat skutečně nasazené commity a manifesty Alfy a Bety. Připravit schválené kompatibilní balíčky obou webů a původní verze k obnově.
2. Ověřit název sdílené DB, verzi MariaDB, schéma, omezení, cizí klíče a skutečný stav migrací. Uchovat čtecí inventář.
3. Připravit zálohu DB a obnovit ji do oddělené DB. Porovnat DDL a kontrolní otisky. Zálohovat příslušné fyzické soubory a konfigurace obou webů odděleně.
4. Současně zastavit zápisy Alfy, Bety a dalších klientů. Počkat na dokončení aktivních souborových operací. Pod odstávkou vytvořit finální konzistentní zálohu.
5. Spustit předmigrační diagnostiku. Vyhodnotit aktuální počty, integritu hranic a historii nedokončených operací. Úspěch se posuzuje vůči této diagnostice, historické počty jsou orientační.
6. Spustit migraci 016 jednou nad sdílenou DB. Při neúspěchu zkontrolovat skutečné DDL před opakováním. Pokud proběhlo celé DDL a selhalo doplnění, lze po kontrole opakovat samostatnou datovou část.
7. Spustit pomigrační diagnostiku a porovnat existující ID, otisky, pořadí, cizí klíče a počet očekávaných nových identit. Při nesouladu zachovat odstávku.
8. Nasadit kompatibilní kód na oba weby a zachovat individuální konfigurace. Starý zapisující kód může být s novým schématem nekompatibilní.
9. Na obou instalacích ověřit preflight, přihlášení, čtení dle rolí, existující Playlisty, Matici, Úseky, Looper a Mixér. Prověřit fyzickou dostupnost souborů, hashované URL, HTTP kompresi a latenci API z prohlížeče.
10. Po schválení kontrol obnovit zápisy i běžný provoz. Při návratu před přijetím nových zápisů koordinovaně obnovit předmigrační dump, případné dotčené soubory a oba stejné dříve nasazené stavy kódu. Po přijetí nových zápisů nejprve zajistit jejich zachování a obnovu samostatně schválit. Obyčejný `ROLLBACK` DDL nevrací.

Ověření doporučuje uzavřít etapu 2 ke schválení. Nasazení, migrace skutečné databáze a zahájení etapy 3 podléhají dalšímu schválení.
