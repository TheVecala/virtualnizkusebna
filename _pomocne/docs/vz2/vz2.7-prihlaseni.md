# VZ2.7 · Trvalé přihlášení mezi 12D a 12E

## Výchozí stav a rozsah

Větev beta vychází z `8057bcd`. Načtená větev alpha `70e2bbe` má shodné původní `php/auth.php`, `php/inc/session.php` a migraci 007. Podoba přihlašovacího formuláře se liší. Commit skutečně nasazené Alfy není doložen. Porovnání větví nedokládá stav hostingu.

Dosavadní login ověřuje heslo, omezuje neúspěšné pokusy, mění ID relace a při dalších požadavcích ověřuje aktivitu účtu, roli a otisk hesla s generací. PHP určovalo název a životnost cookie. V místním PHP byla životnost 0 (relace prohlížeče) a `session.gc_maxlifetime` 1440 sekund, což je práh úklidu, nikoli pevná doba odhlášení. Na hostingu je nutné hodnoty ověřit.

## Způsob přihlášení a soukromí

Samotný účel autentizace nestačí k potvrzení výjimky pro automatické uložení cookie mezi návštěvami. [Stanovisko WP194, část 3.2](https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2012/wp194_en.pdf#page=7) výslovně odlišuje trvalé přihlášení od běžné relace. [ÚOOÚ k výjimce pro nezbytné cookies](https://uoou.gov.cz/media/poskytnute-informace/2024/1742024-1/79-cj-uoou-0074723-4-dokument-c-79.pdf#page=2) ji váže na nezbytnost pro výslovně vyžádanou službu.

Proto je na HTTPS u formuláře informace a dvě stejně dostupná tlačítka. Osobní účet si jedním stiskem zvolí 90 dní nebo pouze nynější relaci. Další obnova je automatická. Odhlášení volbu ruší. Host zůstává u krátké relace kvůli sdílené identitě. Bez lišty, checkboxu, analytiky nebo reklamy. Informace je také na kartičce Host, muzikant a administrátor. Před nasazením má provozovatel posoudit znění informace a prokazatelnost volby. Nejde o právní osvědčení.

## Chování a kompatibilita

- PHP session zůstává zachována. Název relační cookie odděluje instalační adresáře ještě před načtením konfigurace. Striktní režim, kontrola původu relace, nové ID po přihlášení i obnově. Po aktualizaci je třeba jednou zadat heslo. Pro obě instalace zachovat různé adresáře.
- Jen přes HTTPS vzniká hostitelská cookie `__Host-vz2-beta-remember` nebo `__Host-vz2-alpha-remember` s Secure, HttpOnly, SameSite=Lax a cestou /. Na stejné doméně prohlížeč posílá obě cookie, aplikace čte jen svou a databáze ověřuje prostředí. Oddělené hostitele upřednostnit pro silnější izolaci.
- MariaDB uchovává SHA-256 náhodného 256bitového tokenu, jeho předchozí otisk, otisk účtu, samostatnou hodnotu CSRF pro záložky a expiraci v sekundách Unixu. Při obnově serializuje rotaci zámek řádku. Předchozí token platí ještě 30 sekund pro dobíhající požadavky, které neposílají starou cookie zpět. V tomto okně je možné i opakované použití předchozího tokenu. Platnost se posouvá na 90 dní od ověřeného požadavku, včetně požadavků aplikace na pozadí. Čistě offline použití lhůtu neposune.
- Aktivní účet a otisk se kontrolují při použití. Změna hesla nebo deaktivace i ze starší Alfy zneplatní přístup při další kontrole. Role se načítá z users. Smazání účtu odstraní záznamy přes cizí klíč. Odhlášení po kontrole CSRF maže příslušný záznam i cookie. Jednotlivé zařízení lze zneplatnit smazáním jeho řádku podle ID a prostředí. Expirované řádky se uklízejí při vydání a průběžně při provozu, neplatný otisk při použití.
- Zákaz zápisu obsahu přes `VZ2_WRITES_ENABLED=false` zůstává účinný. Připojení musí nadále povolit dosavadní autentizační zápisy (last_login a počítadlo pokusů) a čtení, vytvoření, aktualizaci a mazání v auth_devices. Úplně read-only databázový účet nestačí.

## Bezpečný postup nasazení

1. Doložit manifest Alfy a Bety, zálohu a možnost obnovy. Ověřit migraci 007, typ users.id, InnoDB, čas serverů, HTTPS, domény a správná prostředí. Na kopii vyzkoušet cílové PHP 8.1. Verzovaný config.vz2.php má zápis zapnutý. Před zpřístupněním Bety nastavit a ověřit zákaz zápisu obsahu. Zachovat serverový config.php.
2. **Pouze po výslovném schválení produkční migrace** spustit jednou [017_remember.sql](../../migrations/017_remember.sql) na společné databázi. Přidává jedinou tabulku. Ověřit schéma a oprávnění. Starší Alfa ji nepoužívá. Bez migrace novou verzi nezpřístupňovat.
3. Připravit úplný balíček Bety přes `_pomocne/tools/vz2_release.js`, zkontrolovat manifest včetně php/inc/remember.php a výjimky konfigurace. Nasadit pouze na Betu při údržbě. Ověřit autentizaci, odmítnutí zápisů, souběh s Alfou a [praktické scénáře](vz2.7-testovaci-plan.md). Alfu řešit až samostatně.
4. Při potížích uzavřít Betu, vrátit její předchozí balíček a konfiguraci, zachovat zákaz zápisu a ověřit běžný login. Po schválení zneplatnit pouze řádky Bety před opětovným zapnutím. Tabulku ponechat, starší verze ji ignoruje. Neobnovovat celou sdílenou databázi přes novější data Alfy.

## Ověření implementace

V izolovaném prostředí PHP 8.4.27, MariaDB 11.8.6 a Chromium 151 prošly následující kontroly. PHP 8.1 je cílová verze, v tomto prostředí nebyla k dispozici.

| Sada v `_pomocne/tests` | Výsledek |
| --- | --- |
| `auth_integration.php` | 167 kontrol účtů, rolí, hosta, správy a omezení pokusů |
| `vz2_integration.test.js` | 206 kontrol včetně dvou instalací se společnou databází a úložištěm relací. Alfa odmítla i přejmenované ID Bety. |
| `VZ2_TEST_SUITE=remember` | 32 kontrol včetně migrace 017, dvou procesů PHP, rotace, CSRF, odhlášení, zákazu zápisu, deaktivace a změny hesla |
| `VZ2_TEST_SUITE=share` | 32 kontrol sdílených odkazů, návratu po přihlášení a navigace |
| `session_cookie.test.js`, `vz2_identity.browser.test.js` | Hlavičky cookies, přihlašovací formulář v obou motivech a pěti rozměrech |
| `_pomocne/tools/check_help.php` | 91 kartiček, bez chyb a upozornění |

Sada remember používá kopii webu, lokální testovací databázi, simulovanou hodnotu HTTPS a důvěryhodný loopback. Chromium bylo ukončeno a znovu spuštěno se stejným profilem. Test poté cíleně odstranil relační cookie a prokázal obnovu pouze trvalou cookie i její smazání odhlášením. Expirace byla vynucena změnou času platnosti testovacího řádku. Skutečný TLS hosting, restart telefonu a fyzické přejímky zůstávají otevřené.

Pro opakování z kořene projektu s vyhrazenou lokální MariaDB na portu 13306 a PHP s mysqli v PATH:

```sh
export PHP_BIN="$(command -v php)" PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH="$(command -v chromium)"
export VZ2_TEST_DB_PORT=13306 AUTH_TEST_DB_PORT=13306
php _pomocne/tests/auth_integration.php
node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=remember node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=share node _pomocne/tests/vz2_integration.test.js
node _pomocne/tests/session_cookie.test.js
node _pomocne/tests/vz2_identity.browser.test.js
php _pomocne/tools/check_help.php
```
