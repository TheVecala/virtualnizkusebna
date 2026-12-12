# Nahrávky – etapa 3

Výchozí stav je ověřený základ 2D na commitu `e3d4b9b75cdb3f93b434f64e9694d05f5ce23718`. Samostatná stránka `nahravky.php` je v hlavním menu a používá přihlášení VZ2. Po přihlášení se uživatel vrátí na původní stránku. Zobrazení, filtry, skupiny, preference, offline tečky a detail poskytuje komponenta z etapy 2C nad čtecím API v1.

Stránka zapojuje společný přehrávací modul Playlistů v režimu jedné položky. Po výběru ověří aktuální zdroj pomocí detailu API a nabídne poslech bez opuštění seznamu. Úplný úsek se přehrává od začátku ke konci, otevřený od začátku do konce souboru. Opakování se samo nezapne. Výpadek sítě umožní použít již známou a přesně odpovídající kopii v zařízení. Nové zamítnutí serverem má přednost. Kliknutí na nedostupnou položku otevře její detail.

Menu podle oprávnění nabídne poslech, přidání do existujícího playlistu, otevření originálu v Úsecích na zvolené pozici, stažení celého zdrojového souboru či výstřižku a uložení do zařízení. Přidání používá existující zápis s kontrolou revize. Ponechá pořadí a identity původních položek. Pro nový playlist je k dispozici stávající stránka Playlisty. Odkaz na Úseky přidává volitelnou pozici do existujícího odkazu na celou nahrávku. Společný seznam zůstává zapojený pouze na stránce Nahrávky.

Ověření probíhá v izolované MariaDB 11.4.12 s migrací 016 a PHP řady 8.1. Integrační sada `VZ2_TEST_SUITE=recordings-page node _pomocne/tests/vz2_integration.test.js` předpokládá `PHP_BIN`, vyhrazený `VZ2_TEST_DB_PORT` a dostupné Chromium. Pro výstup snímku lze nastavit `VZ2_RECORDINGS_SCREENSHOT`. [Prohlížečový test](../../tests/vz2_recordings_page.browser.js)

Prošlo 29 kontrol cílené sady včetně skutečného přehrávání v Chromium při šířce 350 px, 204 kontrol obecné HTTP regrese a 20 kontrol playlistových zahrání. Prošly syntaktické kontroly změněného PHP a JS. Úvodní načtení seznamu potřebuje funkční přístup k API. Offline kopie se použije pro zdroj z již načteného seznamu. Safari a nasazený hosting zůstávají k ověření.
