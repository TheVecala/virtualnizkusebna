# P02 – Univerzální identita kapely
**Stav:** schválené zadání, realizace až po stabilizaci VZ a dokončené/ověřené [P01](P01-lokalni-konfigurace.md). Podklad [A01](../vz-open-source-audit.md).

## Cíl a schválené rozhodnutí
P02.01 oddělit identitu aplikace a kapely; .02 název a zkratka kapely v lokální konfiguraci; .03 odstranit pevné názvy z provozního kódu; .04 název nezávislý na technických identifikátorech; .05 volitelné logo; .06 společné ikony a favicon; .07 univerzální nápověda; .08 zachovat současný vzhled DK; .09 local/ pro lokální grafiku; .10 chránit local/ při aktualizaci. Jeden společný kód; žádný nový design či systém brandingu.

## Analýza
A01 uvádí 28 výskytů DK! v 16 souborech, ověřit na aktuálním commitu. Prohledat všechny varianty názvu, hlavičky/patičky, login, titulky a metadata, modály, případné e-maily, sdílené odkazy, JS, nápovědu, samostatné stránky, grafiku a technické identifikátory a cesty. Rozlišit provozní výskyty od historické dokumentace, testů, příkladů a profilů. Žádné slepé nahrazování ani přepis historie.

## Konfigurace
Společná application.name = Virtuální zkušebna, application.short_name = Zkušebna. Zachovat společné ikony funkcí, favicon, výchozí téma a grafiku. V lokální konfiguraci (přes loader P01):
```php
'band' => [
    'name' => 'Dušanova kapela',
    'short_name' => 'DK!',
    'logo' => null,
    'logo_in_header' => false,
],
```
Pracovní názvy parametrů přizpůsobit implementaci P01. Zkratka nepovinná; při absenci vhodně použít úplný název. Dlouhé názvy nesmějí rozbíjet rozložení. Nezavádět nový konfigurátor. Na místech stávajících názvů použít dle kontextu úplný název, zkratku, název aplikace nebo jejich kombinaci; nevkládat identitu na nová místa bez důvodu, zachovat vzhled DK. Správné escapování HTML, atributů a JS, diakritika a speciální znaky.

Zobrazovaná identita nezávislá na DB, cestách k souborům, dataset key, URL, ID nahrávek/offline klíčích, cookie názvech, relacích a dalších stabilních identifikátorech. Prověřit zejména proměnné sestavující cesty. Zachovat technické hodnoty a oddělit jejich význam; přejmenování kapely nesmí přesouvat soubory, měnit DB, vynucovat opětovné stažení ani nové přihlášení.

## Logo a adresář local/
Tři schválené varianty:
- A (výchozí): logo=null, logo_in_header=false, textová zkratka v hlavní liště, standardní login.
- B: logo='local/logo.png', logo_in_header=true, logo místo zkratky v hlavní liště i na loginu; název aplikace zůstává.
- C: logo='local/logo.png', logo_in_header=false, textová zkratka v liště a logo jen na loginu.

PNG, WebP, důvěryhodné lokální SVG pouze jako obrázek, nikoli neověřený inline obsah. Správce ručně nahraje soubor, žádné webové nahrávání či editor. Zachovat poměr stran, velikost dle prostoru, nezvyšovat výšku lišty, neomezit ovládací prvky, fungovat na mobilu/tabletu/desktopu a na výšku i šířku, respektovat světlé/tmavé téma a alt text. Neexistující/nepovolené/nebezpečné logo nesmí zablokovat aplikaci: textový fallback.

local/ slouží jen individuální grafice, může chybět, není verzováno (upravit .gitignore); žádné tajné údaje, audio ani soukromá data. Zakázat spouštění PHP a dalších serverových skriptů a výpis adresáře. Povolený relativní lokální soubor, odmítnout traversal, přístup mimo local/ včetně odkazů, vzdálené URL, nepovolený typ a únik citlivých souborů; validaci integrovat do loaderu. Ochranná pravidla serveru bezpečně zavést a ověřit, aniž běžný balíček přepisuje obsah local/.

## Nápověda
Univerzalizovat obsah průvodce, karet, souvisejících stránek a příkladů; podle smyslu dynamický název nebo neutrální příklad. Zachovat oddělení obsahu od šablon, strukturu, navigaci a vazby karet i případnou grafickou mapu. Neprovádět kompletní redesign nápovědy.

## Profily a distribuce
Aktualizovat profily Alfa/Beta s identitou Dušanova kapela / DK!, logo=null, logo_in_header=false; ostatní hodnoty beze změny. Neutrální example bez skutečných domén, DB a cest. Nevytvářet zatím skutečný profil Silentroom. Balíčky a seznam odstranění neobsahují config.local.php, deploy/, local/ ani tajné údaje; celý local/ zachovat. Pokud již P01 řeší tuto ochranu, ověřit ji.

## Testy a akceptace
- Původní DK, alternativní identita, dlouhý název, chybějící/prázdná zkratka, diakritika, speciální znaky, bezpečný HTML/JS výstup a všechny relevantní stránky.
- A/B/C, PNG/WebP/důvěryhodné SVG, široké/vysoké/čtvercové logo, chybějící soubor, nepovolený formát/cesta/vzdálená URL, textový fallback, responzivita.
- Přejmenování nemění DB, storage, dataset, přihlášení, offline audio, práva ani sdílené odkazy.
- Běžná aktualizace zachová config.local.php, local/ i logo.
- Regrese hlavní stránky, login, navigace, samostatné stránky, nápověda, přehrávače, přístup k audiu, offline, přihlašování, odkazy. Alternativní branding testovat mimo produkci.
- Akceptace: společný kód bez závislosti na identitě DK; změna pouze konfigurací; nedotčené technické hodnoty; všechny varianty loga fungují, bez loga plná funkčnost; chráněné local/; univerzální help; zachovaný vzhled DK; doložené testy a návod.

## Výstup
_pomocne/docs/vz2/vz-open-source-p02-identity.md: analýza, výskyty, parametry, názvy/zkratky, režimy loga, struktura local/, bezpečnost, změna názvu a přidání/výměna/odebrání loga, distribuce, testy a rizika. Předat změněné soubory, výsledky, návody, odlišit automatické a ruční ověření, dokument a commit.

Mimo rozsah: tvorba loga DK nebo VZ, redesign, editor/nahrávání loga, vlastní favicon, multitenant, DB model/storage/login, kompletní redesign help, instalátor, druhá kapela, nesouvisející refaktoring. Bez schválení nenastavovat produkční weby.
