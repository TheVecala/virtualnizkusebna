# P04 – Bezpečnost a izolace
**Stav k 1. 1. 2027:** praktická kontrola PHP provedena, širší audit odložen rozhodnutím správce. P04A = ověřovací fáze, P04B případná nápravná opatření podle výsledků. Základní bezpečnostní kontroly přesunuty do P05/P06; nejde o zrušení základního zabezpečení.

## Skutečné testy Blueboardu
Multihosting, PHP 8.1.34, SAPI fpm-fcgi. Ručně nahraná dočasná diagnostika V2 a kontrolní TXT; test čtení ověřoval obsah markeru, zápis vytvářel pouze unikátní dočasný testovací soubor po úspěšném ověření markeru a následně jej mazal. Nebyla čtena produkční konfigurace ani nahrávky. Testovací klíče, marker ani diagnostické skripty zde neukládat.

| Web | Adresář skriptu | Document root / open_basedir |
|---|---|---|
| silentroom.virtualnizkusebna.cz | /data/www/18810/virtualnizkusebna_cz/silentroom | /data/www/18810/virtualnizkusebna_cz |
| www.virtualnizkusebna.cz | /data/www/18810/virtualnizkusebna_cz/www | /data/www/18810/virtualnizkusebna_cz |
| www.dusanovakapela.cz | /data/www/18810/dusanovakapela_cz/www | /data/www/18810/dusanovakapela_cz |

UID vlastníka všech testovaných skriptů 18810; efektivní UID PHP nebylo dostupné. Nadřazený adresář byl čitelný. Původní pokusy bez koncového /www selhaly s No such file or directory; nebyl to průkaz izolace. Správné cesty byly následně potvrzeny na webu.

| Směr | Čtení | Zápis | Poznámka |
|---|---|---|---|
| Silentroom → www.virtualnizkusebna.cz | ANO, soubor nalezen, otevřen, obsah odpovídal | ANO | Úklid OK |
| Silentroom → www.dusanovakapela.cz | Odmítnuto, Operation not permitted | Netestováno | Cílový adresář/soubor nedostupný; fyzická cesta následně potvrzena |
| www.dusanovakapela.cz → www.virtualnizkusebna.cz | Odmítnuto, Operation not permitted | Netestováno | Cílový adresář/soubor nedostupný |

Závěr: v testovaném PHP kontextu není mezi Silentroom a hlavním webem stejné domény dostatečná souborová izolace (prokázán přístup jedním směrem a společné open_basedir). Mezi hlavními doménami se prakticky projevilo odmítnutí čtení v obou testovaných směrech; zpětný test mířil na www, nikoli přímo na Silentroom. Zápis mezi hlavními doménami nebyl testován. open_basedir není systémový sandbox; efektivní UID, úplná systémová izolace, obcházení jinými mechanismy ani bezpečnost celého hostingu nejsou prokázány. Neoznačovat je za ověřené. Odstranit všechny diagnostické PHP stránky a kontrolní TXT z testovaných webů; odstranění bylo doporučeno, jeho provedení nebylo potvrzeno.

## Původní aplikace
Na www.virtualnizkusebna.cz je stará nefunkční aplikace s veřejným zakládáním účtů/kapel. Podle správce používala heslo a přiřazení cesty k adresáři, nikoli nezávislé instalace. Její kód nebyl bezpečnostně auditován, existence zranitelností ani DB model neověřeny. Před pilotem bezpečně zazálohovat kód a případná data/DB, znepřístupnit spustitelné skripty a ověřit, že nezůstaly veřejné soukromé soubory. Nemazat bez ověření/zálohy a souhlasu. Hlavní web může být později raději statická prezentace.

## Rozhodnutí pro pilot
Silentroom jediná aktivní kapela na virtualnizkusebna.cz, DK na jiné hlavní doméně. Stávající multihosting předběžně použitelný; nový účet/hosting zatím nepořizovat. Samostatnou doménu/subdoménu, vlastní DB a omezený DB účet, config a úložiště zachovat. Další kapely pod stejnou hlavní doménu bez přehodnocení izolace nepřidávat. Základní ochranu nikdy nepřeskakovat. Před další kapelou nebo veřejnou distribucí se vrátit k podrobnému auditu; pokud hosting nedovolí potřebnou izolaci, zvážit samostatný hostingový účet nebo hosting.

## Evidence úkolů
| ID | Stav |
|---|---|
| P04.01 | Test PHP hotov v popsaném rozsahu; úplná systémová izolace neověřena |
| P04.02 | DB účty/granty – základní ověření před pilotem (P05), širší audit odložen |
| P04.03 | Izolace storage – samostatný kořen a HTTP ochrana povinné před pilotem |
| P04.04 | Ochrana configu – základní ověření v P05; širší audit odložen |
| P04.05 | Přihlašování – základní praktické testy P06; širší audit odložen |
| P04.06 | Offline data – základní testy P06; širší audit odložen |
| P04.07 | Nezávislé zálohování a obnova – ověřit v P05/P06 |
| P04.08 | Ochrana před záměnou cíle – P01/P03 a kontrola P05 |
| P04.09 | Podrobné mezinstalační bezpečnostní testy odloženy |
| P04.10 | Záloha a odstavení staré aplikace – podmínka P05, dosud neprovedeno/nepotvrzeno |

## Minimální podmínky otevření
HTTPS, správná a samostatná DB s odděleným DB účtem a minimálními oprávněními, samostatný storage a nový marker/dataset. Ověřit shodu cílové DB, URL a fyzické cesty proti nezávisle zapsanému plánu, nikoli jen údaje z téhož configu. Anonymní GET/HEAD/Range na vlastní bezpečné existující kontroly ve storage přes relevantní aliasy musí prokázat zákaz (samotná 404 či .htaccess nestačí); ověřit přístup přes autorizovaný endpoint. Chránit config a zálohy proti HTTP. Starý web odstaven. Zablokovaný instalátor a odstraněné diagnostické stránky. Funkční přihlášení/role, žádné nevyřešené kritické chyby, připravená samostatná záloha. Neověřený kritický bod znamená ponechat pilot zavřený. Pokud se ukáže riziko souběhu s DK, otevření znovu posoudit. Nejde o kompletní bezpečnostní certifikaci.
