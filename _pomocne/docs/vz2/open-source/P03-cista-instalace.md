# P03 – Čistá instalace Virtuální zkušebny
**Stav:** schválené zadání; realizovat po stabilizaci VZ a dokončení/ověření P01 a P02. [A01](../vz-open-source-audit.md) je historický podklad, nikoli potvrzení aktuální DB. Druhou kapelu zatím neinstalovat.

## Cíl a rozhodnutí
P03.01 samostatné schema.sql a seed.sql; .02 první admin jednorázovou PHP stránkou; .03 kompletní SQL udržovat ručně spolu s migracemi; .04 inicializace úložiště PHP; .05 diagnostika; .06 spojit PHP kroky na jedné stránce; .07 dočasné povolení v lokální konfiguraci; .08 jednorázový instalační klíč; .09 automaticky zablokovat po dokončení; .10 chránit existující data před opakovanou inicializací. Systém je pro ruční instalaci správcem bez CLI, ne univerzální veřejný instalátor.

## Analýza a soubory
Z aktuálního kódu ověřit migrace, úplné schéma, historické SQL, povinná systémová data, tvorbu uživatelů a hashování, role, storage, dataset, preflight, P01 loader, distribuci a prázdné stavy. A01 nalezl 19 migrací a 24 tabulek; ověřit skutečné schéma a závislosti, nevytvářet duplicity. Pracovní struktura _pomocne/install/schema.sql, seed.sql, README.md, root install.php, příslušné PHP moduly a deploy/example.php. Umístění dle aktuální architektury; SQL neveřejné, ruční import přes Adminer.

## SQL schéma a seed
schema.sql: všechny aktuální tabulky, sloupce/typy/defaulty, PK/FK/UNIQUE/indexy, CHECK, referenční integrita, charset/kolace a případné další skutečně používané objekty, správné pořadí vytvoření, kompatibilita MariaDB. Ověřit shodu s aktuální verzí a skutečnou DB (pokud dostupná bezpečně, jinak uvést limit). Pouze import do již založené prázdné DB; nevyžadovat CREATE DATABASE/USER, neobsahovat DROP DATABASE/TABLE nebo TRUNCATE, produkční data, názvy DB, uživatele či hesla/hashe.

seed.sql: jen nezbytné systémové záznamy (auth_settings, výchozí vypnutý host, collection_orders pro song/rehearsal a globální vlákno ideas dle aktuálního kódu), žádný repertoár, nahrávky, příspěvky, historie, účty či admin s předem známým heslem. Bezpečné chování při opakovaném importu, nepřepisovat existující nastavení bez upozornění. Neúplný import musí být rozpoznatelný.

Migrace zůstávají pro existující instalace; nové nebudou vyžadovat spouštění všech historických migrací. Každá změna DB struktury zároveň aktualizuje schema.sql, změna systémových dat i seed.sql. Zapsat pravidlo do vývojové dokumentace/instrukcí. Kontrola shody výsledného schématu z čistého importu a podporované posloupnosti migrací; pokud nelze historické migrace použít od nuly, zdokumentovat ověřený výchozí stav. Žádný nový generátor schématu.

## PHP instalátor a stav
Jedna jednoduchá česká stránka install.php: kontrola konfigurace, kontrola DB, inicializace storage, první admin, závěrečná diagnostika, dokončení a blokace. Stav jednotlivých kroků čeká/připraveno/dokončeno/chyba, odvozený ze skutečného stavu serveru, ne pouze browseru. Bez frameworku. Umožnit bezpečné pokračování po chybě, přerušení či expiraci, bez opakování dokončených kroků. Pro již vytvořeného prvního admina po přerušení povolit pouze bezpečně autorizované dokončení téže rozpracované instalace, nikdy další admin nebo reset. V nejednoznačném stavu zastavit a vyžádat ruční kontrolu.

## Povolení a zabezpečení
Výchozí zákaz; lokální installation.enabled=false, key_hash=null (pracovní názvy). Správce výslovně povolí režim, vytvoří dostatečně náhodný jednorázový klíč/hash a prokáže jeho znalost. Dokumentovat bezpečný způsob i bez CLI. Skutečné klíče mimo Git a balíčky. HTTPS, klíč ne v URL, bezpečné ověření klíče či hashe, omezení hádání, CSRF, izolovaná bezpečná časově omezená instalační relace, zápisy výhradně POST, validace vstupů, ochrana souběhu a kontrola na serveru u každé operace. Nikdy nezobrazovat tajné hodnoty ani je logovat. Po dokončení zneplatnit relaci i opětovné použití klíče nezávisle na ručním vypnutí configu.

Instalátor nesmí převzít existující instalaci, měnit heslo či vytvářet admina existující instalace, přepisovat/mazat obsah, změnit dataset key nebo marker. Neposkytovat reset ani obnovu hesla; dokončení nesmí být vratné přes web. Povolit výhradně prokazatelně novou instalaci, případně bezpečné pokračování vlastních dokončených kroků. Existující produkční instalace musí zůstat blokované i při omylem zapnutém installation.enabled. Použít stávající mechanismy, případný minimální nový systémový záznam doplnit do migrací i čistého SQL.

## Kontrola konfigurace a DB
Loader P01/P02: konfigurace, DB, URL, environment, identita kapely, storage, dataset, režim zápisu a instalační režim. Nezapisovat config, při chybě srozumitelná instrukce k ruční opravě a žádný fallback jiné instalace. Musí fungovat i před vytvořením tabulek a účtů: účelně oddělit bootstrap bez oslabení běžného zabezpečení.
Instalátor neprovádí DB CREATE ani SQL import. Prověří spojení a kompatibilitu, tabulky/sloupce/klíče/omezení, povinné systémové záznamy a stav uživatelů. Chybějící schéma/seed → instrukce k Admineru. Existující uživatelská/provozní data → zastavit inicializaci.

## Úložiště
Využít aktuální architekturu; kořen, skladby/, zkousky/, ostatní potřebné systémové adresáře, marker .vz2-storage-id, čtení/zápis a ochrana HTTP. Shoda markeru s VZ2_DATASET_KEY; pokud identifikátor ještě neexistuje, bezpečně vygenerovat a dát instrukci k doplnění konfigurace. Žádný paralelní mechanismus. Před jakoukoli změnou ověřit správný cíl; jiný marker, nahrávky, cizí či neidentifikovatelné úložiště → stop, nikdy nepřepsat existující marker ani nevytvářet mimo povolenou cestu. Pokračovat pouze v prokazatelně vlastním částečně inicializovaném úložišti. Při omezení hostingu instrukce k manuálnímu vytvoření; neoslabovat práva kvůli průchodu.

## První admin
Formulář dle aktuálního modelu: username, zobrazované jméno pokud nutné, heslo a potvrzení, další povinné údaje. Existující pravidla validace a password_hash mechanismus, role admin a aktivní účet. Žádné známé default heslo, plaintext v DB/logu/diagnostice ani duplicita. Pouze prokazatelně nová instalace bez účtů, souběh nesmí vytvořit několik prvních adminů. Po vytvoření trvale zakázat tento krok.

## Diagnostika a dokončení
Využít preflight, pouze čtecí kontroly (případné bezpečné dočasné testy zápisu uklidit):
- PHP verze, rozšíření/funkce, limity, HTTPS.
- Konfigurace, identita, URL, režim zápisu, dataset.
- DB spojení, potřebné objekty a omezení, povinné řádky, admin, bezpečně ověřitelná oprávnění.
- Storage existuje, dostupný, potřebná práva, marker, přímá HTTP ochrana.
Výstup rozlišuje úspěch, varování, kritickou chybu a ruční ověření. .htaccess sám neprokazuje HTTP zákaz ani izolaci; neověřený test neoznačit za úspěšný.

Dokončení až po platné konfiguraci, správné DB/seed/storage, adminovi a bez kritických chyb. Zaznamenat dokončení, zneplatnit relaci, zablokovat všechny inicializační operace; pokyn ručně vypnout instalátor a odstranit klíč/hash; přechod na login. Automatická blokace nezávislá na následném ručním kroku. Nikdy automaticky neresetovat či nemazat částečnou instalaci.

## Prázdná aplikace a distribuce
Ověřit první login, další uživatele, prázdné Skladby/Zkoušky/Nahrávky/Matice/Úseky/Looper/Mixér/Nápady, Mapu skladby po založení skladby, Deník, pomoc, Soubory a offline. Žádné PHP/JS chyby, nefunkční navigace či nutnost umělých dat. Pouze potřebné opravy prázdných stavů.
Aktualizace zachová config.local.php, local/, DB, storage i dataset. Čistá instalace navíc vyžaduje schema.sql, seed.sql, nástroj, návod a neutrální vzor. SQL mimo webroot. Preferovat vynechání install.php z běžného balíčku; pokud je v kódu, výchozí nedostupnost. Pouze nezbytné úpravy existující distribuce.

## Návod – očekávaný průběh (zpřesnit po implementaci)
Subdoména/HTTPS a omezený přístup; vytvořit prázdnou DB a účet; připravit samostatné storage; nahrát kód a lokální config, doplnit heslo; import schema.sql pak seed.sql přes Adminer; povolit instalaci a klíč; otevřít install.php, ověřit config a DB, inicializovat storage, vytvořit admina, provést diagnostiku a dokončit; vypnout režim a odstranit klíč; přihlásit se a zkontrolovat funkčnost. Pořadí přizpůsobit výslednému řešení datasetu. Bez CLI.

## Testy
- Čistá DB, seed, všechny objekty/integrita, porovnání schématu, absence produkčních dat, opakovaný/neúplný import.
- Zakázaný default, povolení, správný/nesprávný/chybějící klíč, limit pokusů, expirace, CSRF, přerušení, souběh, dokončení, blokace i při povoleném configu.
- Nový/chybějící/částečný kořen, chybné právo/marker, existující audio či cizí storage; zachování dat.
- První admin, hash, login, role, špatné vstupy, pokus o další admin, souběh, přerušení po adminovi.
- Funkční čistá instalace včetně dalšího uživatele, první skladby/zkoušky/nahrávky, play/download, první úsek, Mapa a Nápady.
- Regrese existujícího loginu/remember/rolí/DB/režimů zápisu/audio/offline/distribuce. Pouze samostatná testovací DB a storage, žádné destruktivní testy nad produkcí.

## Akceptace a výstupy
Ověřené schema.sql a seed.sql bez produkčních dat; jednoduchý zabezpečený instalátor a diagnostika, bezpečné pokračování, nový storage a první admin, blokace převzetí či opětovné instalace, funkční prázdný web, nedotčené existující instalace a udržovatelné SQL, zdokumentované testy.
_pomocne/docs/vz2/vz-open-source-p03-installation.md: analýza, struktura SQL, systémová data, jejich údržba, instalační nástroj/parametry/klíč/bezpečnost, storage/admin/diagnostika, úplný návod a přerušení/chyby, výsledky/rizika/ruční kontroly. README vedle SQL s pořadím importu a odkazem. Bez tajných údajů. Předat přehled změn a souborů, objekty a seed, zabezpečení, testy a regresní výsledky, návod, rizika, ruční kontroly, dokument a commit.

Mimo rozsah automatické vytváření subdomén/DB/účtů, import SQL z webu, správce migrací, generátor schématu, automatické aktualizace, univerzální hostingový instalátor, druhá kapela, registrace, centrální multi-band, veřejná distribuce, úplný audit P04 a nesouvisející refaktoring. Bez schválení neměnit provozní weby.
