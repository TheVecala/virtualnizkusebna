# P01 – Oddělení lokální konfigurace
**Stav:** koncepce P01.01–P01.10 schválena, zadání připraveno; nekódovat do stabilizace VZ podle [README](README.md). Podklad [A01](../vz-open-source-audit.md).

## Cíl a závazná rozhodnutí
- P01.01 kód zůstává v rootu; žádné přesouvání aplikace do app/.
- P01.02 samostatné rozdílové profily nasazení v deploy/; P01.03 skutečná hesla a tajné údaje mimo Git.
- P01.04 běžná aktualizace zachová lokální konfiguraci; P01.05 historické config.php, config.vz2.php, config.theme.php lze sjednotit; preferovat jeden společný soubor.
- P01.06 aplikační funkce účelně oddělit do odpovídajících modulů, bez nesouvisejícího refaktoringu.
- P01.07 samostatné kompletní lokální profily Alfa a Beta, případná duplicita hodnot záměrná; žádné dědění společného profilu kapely.
- P01.08a–h: společná a lokální konfigurace, asociativní PHP pole v logických sekcích, přednost povolených lokálních hodnot, společný loader a validace, zachování současných konstant i jejich významu, typů a výsledných hodnot, bez skutečných výchozích údajů cizí instalace.
- P01.09 heslo přímo v lokální konfiguraci, v Gitu zástupná hodnota ********, ručně doplnit na webu. Žádný config.secret.php.
- P01.10 pouze nezbytné úpravy existující distribuce, žádný nový nástroj ani automatický výběr cíle.

## Předimplementační analýza
Z aktuálního commitu inventarizovat všechny konfigurační soubory, konstanty, proměnné, hodnoty a funkce; pořadí inicializace, přímé a nepřímé závislosti PHP, JS, AJAX, testů, pomocných a instalačních skriptů, balicího nástroje; případné tajné údaje. Zdokumentovat mapování každý parametr → společný/lokální → stávající konstanta, typ a hodnota. A01 není aktuální runtime důkaz. Ověřit současné hodnoty bez zveřejnění hesel. Zachovat stávající vztahy Alfa/Beta a jejich rozdílné zápisy i DB a úložiště.

## Struktura a formát
Pracovní názvy: root config.php (společný a aktualizovatelný), php/config_loader.php (technická logika), deploy/alfa.php, deploy/beta.php, deploy/example.php (neutrální vzor). Zachovat existující užitečný obsah deploy/. Na webu vybraný profil ručně přejmenovat na config.local.php, doplnit skutečné heslo. Tuto lokální konfiguraci ignorovat v Gitu (ověřit, že není již tracked); jediný soubor stejný názvem na všech webech, odlišný obsahem. Žádné automatické určení profilu podle domény ani načítání deploy/ na webu.

Asociativní pole v sekcích application, database, site, band, storage, features, audio, auth, theme, sharing dle aktuálního kódu. Společná konfigurace obsahuje výchozí limity audio, přihlašování, téma a bezpečné výchozí hodnoty; lokální konfigurace zahrnuje DB_HOST/NAME/USER/PASS, URL a případně MAIL_FROM, kořeny veřejného prostoru a úložiště, VZ2_DATASET_KEY, VZ2_ENVIRONMENT, VZ2_ENABLED, VZ2_WRITES_ENABLED a další provozní přepínače, ochranu úložiště, sdílení. Limity a vzhled lze přepsat pouze u výslovně povolených hodnot. Role a interní bezpečnostní pravidla zůstávají kódem; platné současné hodnoty převzít, nepoužívat ilustrativní limity jako požadavky. Identitu kapely rozšíří P02.

Příklad formátu lokálního profilu (nikoli skutečné údaje):
```php
<?php
return [
    'database' => ['host'=>'localhost','name'=>'example','user'=>'example','password'=>'********'],
    'site' => ['url'=>'https://example.invalid','environment'=>'alpha'],
    'storage' => ['root'=>'/example/storage','dataset_key'=>'example_dataset'],
    'features' => ['writes_enabled'=>true],
];
```

## Načtení a validace
Loader načte obě pole jednou za PHP požadavek (require_once bootstrap; zamezit cyklům), ověří jejich strukturu, povolené klíče, typy, prioritu lokálních hodnot, sloučí (např. array_replace_recursive s jednoznačnými pravidly pro seznamy), validuje výsledek, teprve poté vytvoří současné konstanty včetně VZ2_STORAGE_ROOT, VZ2_DATASET_KEY, VZ2_WRITES_ENABLED, DB_PASS atd. Zbytek aplikace používá nezměněné konstanty, nikoli nový config('...') API. Loader nemění soubory, DB ani jiné persistentní hodnoty. Oddělit aplikační funkce pouze účelně; odstranit staré soubory až po vyřešení všech závislostí.

Chybějící či neplatná konfigurace, překlep/neznámý parametr, nepovolený override, chybný typ, neplatná hodnota prostředí, prázdné nebo zástupné heslo znamenají bezpečné zastavení před připojením k DB a použitím úložiště. Žádný fallback na Alfu, Betu nebo jiný web. Ověřit cesty, ochranu, marker a režim zápisu v rozsahu dostupném před použitím; nepovolovat obcházení existujících ochran. Chybová hlášení, AJAX, logy nesmějí obsahovat heslo ani kompletní konfiguraci. Lokální konfiguraci a záložní/dočasné kopie chránit proti přímému HTTP přístupu. Zjistit případné historicky commitované přístupy; oznámit bez hodnot, doporučit výměnu, bez schválení neměnit hesla ani historii Gitu.

## Distribuce
Stávající balicí nástroj upravit pouze nezbytně: společné config.php a loader zahrnout; deploy/, config.local.php, skutečné tajné údaje a celý local/ (požadavek P02) vyloučit. Totéž pro seznam odstraňovaných souborů a aktualizaci. Ověřit, že žádný běžný balíček lokální konfiguraci ani grafiku nepřepíše nebo nesmaže. Nevytvářet univerzální instalační balíčky ani správce nasazení.

## Přechod Alfa/Beta
Zálohovat konfiguraci a kód; připravit správný profil, ručně doplnit heslo; ověřit DB, úložiště, dataset, URL, prostředí a zápisy; koordinovaně nasadit nový kód a lokální soubor bez nefunkčního mezistavu; ověřit, odstranit již nepotřebné historické soubory až po kontrole, připravit návrat k předchozí verzi. Samotné nasazení bez schválení neprovádět. Neměnit DB ani společné úložiště.

## Testy a akceptace
- Platná konfigurace, lokální priorita, nepřepsané výchozí hodnoty, všechny konstanty, typy a opakované načtení.
- Chybějící soubor/parametr, špatný formát/typ, neznámý klíč, nepovolený override, prázdné či hvězdičkové heslo, bezpečný výstup chyb.
- Regrese DB, login/logout, remember, host, role, Alfa/Beta režimy zápisu, storage, upload/download/GET+HEAD+Range, přehrávání, Looper/Mixér/Úseky, Skladby/Zkoušky/Matice, Mapa skladby, offline/dataset, sdílení, téma, AJAX, admin a pomocné nástroje, maintenance.
- Balíček obsahuje nezbytné společné soubory, ne deploy/, lokální konfiguraci, local/ či hesla; test aktualizace i seznamu odstranění zachová lokální soubory.
- Bez rizika produkčních dat. Akceptace: společný kód bez konkrétních hodnot nasazení, nezávislé profily, plná zpětná kompatibilita, fail-closed, bezpečná distribuce, dokumentovaný rollback. Provozní ověření až po zkoušce na hostingu.

## Výstupy
Dokument _pomocne/docs/vz2/vz-open-source-p01-config.md: analýza, seznam parametrů a mapování, validace, správa konfigurace a hesla, přechod obou prostředí, aktualizace, návrat, testy, rizika. Předat přehled změn/souborů, testy (odlišit automatické od ručních), postup nasazení, dokument a commit. Nesouvisející regrese evidovat zvlášť.

Mimo rozsah: druhá kapela, P02 branding, kompletní instalační SQL, automatický instalátor/distribuce/aktualizace, reorganizace rootu, DB model či úložiště, změna autentizace, hromadná náhrada konstant, systém správy tajemství, zveřejnění.
