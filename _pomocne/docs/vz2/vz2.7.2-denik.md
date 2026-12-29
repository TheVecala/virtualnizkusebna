# VZ2.7.2 – Deník změn, fáze 1

Zadání pro výchozí `origin/vz2.7.2-2a` (`ba9c9466`) zahrnuje kompaktní český deník s detaily (13), serverové vyhledávání a kombinovatelné filtry celé historie (14), seskupení prokazatelných operací (15), přechod na dostupný objekt (16) a výchozí filtr Jen uložené při otevření správy souborů (12.1). Fáze 1 smí měnit pouze čtení a prezentaci deníku. Schéma, zápis, historická data a práva zůstávají stejné.

## D1 – Analýza

Podkladem jsou migrace od `002_vz2.sql`, volání `vz2_log` v `php/inc` a `admin.php`, čtení v `php/ajax/vz2.php` a navigace ve `vz2.js`. Nebyla prohlížena produkční data. Výčet akcí popisuje současné zapisovače, ne všechny možné historické hodnoty.

| Sloupce vz2_activity_log | Využití a omezení |
| --- | --- |
| id, occurred_at | BIGINT UNSIGNED, DATETIME v UTC s přesností na sekundy. Původní dotaz stránkuje po 50 dle id. Chronologii určí čas a při shodě id. Pro hranice dnů použít Europe/Prague jako v Přehledu, dokumentech a Mapě. |
| actor_id, actor_name | Cizí klíč do users a jméno při zápisu. Filtrovat dle ID i po přejmenování, v řádku zachovat původní jméno. |
| environment | alpha nebo beta. Správce dosud vidí obě prostředí společné databáze. |
| action, target_type | Řetězce ASCII s binárním porovnáním, včetně dynamicky složených názvů. Číselník musí snést neznámou kombinaci. |
| target_id, target_title | ID platí jen v rámci typu. Historický popis může být prázdný, názvem vlákna, zkoušky nebo souboru. U collections.reordered znamená 1/2 druh seznamu, u recordings.reordered je to kolekce a u tracks.reordered nahrávka. |
| collection_id_snapshot, collection_title_snapshot | Volitelné, vz2_log je neplní. Nelze se na ně spoléhat při navigaci ani určování typu smazané kolekce. |
| detail | Až 2 000 znaků volného textu, často prázdný. Obsahuje např. původní název, revizi, čas značky, počty, průběh výměny či roli účtu. Zobrazit jako text, nevyvozovat z něj strojově rozdíly ani vazby. |
| operation_id | Volitelný cizí klíč do vz2_file_operations. Unikátní je kombinace s akcí, typem a ID cíle. Jedno nahrání může zapsat vytvoření nahrávky a dokončení, mazání zahrnuje odstranění jednotlivých souborů. Výměna má samostatný záznam. Počet událostí není počet souborů. |

Indexy pokrývají čas, autora, cíl, prostředí a kombinaci s operací. Hledání uvnitř textů může vyžadovat průchod historií. Přístup k GET log vyžaduje obnovenou relaci a auth_is_admin(), položka nabídky ostatních rolí je zamčená.

### Proveditelnost

- Katalog, správa účtů a hosta, soubory, historie hraní, výběr nejlepších zahrání, značky, playlisty, verze dokumentů a diskuse mají odlišné typy událostí. Český slovník musí pokrýt i přesuny, řazení, archivaci a odpojení. Mapa je verzí dokumentu. Obecné collection může označovat skladbu i zkoušku.
- Seskupit lze jen záznamy se společným klíčem operace. Samostatné požadavky jedné fronty ani změna značky a návazné historie tento klíč nesdílejí. Čas a shodný název nejsou důkazem.
- Navigace musí ověřit živý objekt podle typu a ID. Katalog poskytuje skladby, zkoušky a nahrávky, dokumenty a značky vyžadují vazbu na rodiče. Playlist má vlastní stránku s playlist_id. Odstraněné objekty nemají spolehlivý cíl. Zachovat historický text i po přejmenování nebo odstranění.
- Správa souborů má oddělené open a refresh. Výchozí volbu nastavit při otevření, bez zásahu do fronty.
