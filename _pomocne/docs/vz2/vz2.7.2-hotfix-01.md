# VZ2.7.2 – Hotfix 01

Výchozí větev `vz2.7.2-2a`, commit `63ef02699e3b09ea5c446f0a88252701d309ef04`.

## L01 – Hodnocení během vytváření pasáže v Looperu

Každý palec je časová poznámka. Její zápis zvýší společnou revizi značek nahrávky
(`timestamps_revision`). Editor pasáže dříve odesílal revizi z okamžiku otevření,
takže po vlastním hodnocení dostal při ukládání HTTP 409.

Úložiště značek nyní při oznámení úspěšného zápisu předá editoru i údaje požadavku.
Editor pasáže v Looperu přijme novou revizi jen tehdy, když zápis palce vycházel
z revize rozpracované pasáže na stejné nahrávce a zvýšil ji právě o jednu.
Pokud se palec ještě ukládá, editor před odesláním pasáže počká na výsledek.
Časy, název i volba nadřazeného úseku zůstávají v editoru.

Načtení seznamu ani palec přidaný až po cizí změně neposunou zastaralou revizi
pasáže. Při skutečném konfliktu zůstává návrh k porovnání. Kontroly na serveru
a databázové schéma se nemění.

## U03 – Palce v Úsecích

Samostatné Úseky i Úseky uvnitř Zkušebny používají `Vz2Ratings` v režimu
`expandable`. Poznámky obsahující pouze 👍 nebo 👎 tvoří jeden řádek teček
na stejné časové ose jako úseky. Textové poznámky, včetně těch s palcem a dalším
textem, zůstávají mezi bodovými značkami.

Klepnutím na počty palců se zobrazí řádky autorů, vlastní hodnocení je první.
Volba rozbalení se pamatuje pro uživatele a nahrávku. Klepnutí na tečku nastaví
původní čas i při přiblížení. Volba „Poznámky a hranice“ řídí také viditelnost
hodnocení.

## Ověření

V izolovaném testovacím prostředí s PHP, vyhrazenou lokální MariaDB a Chromium
nastavte `PHP_BIN`, `VZ2_TEST_DB_PORT` a podle potřeby `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

```sh
VZ2_TEST_SUITE=hotfix01 node _pomocne/tests/vz2_integration.test.js
VZ2_TEST_SUITE=timestamp-intervals node _pomocne/tests/vz2_integration.test.js
node _pomocne/tests/vz2_segments.browser.test.js
node _pomocne/tests/vz2_looper_drawer.browser.test.js
php _pomocne/tools/check_help.php
```

Cílená sada kontroluje opakované hodnocení včetně zpožděného zápisu, časové
hranice a vazbu uložené pasáže, konflikt se změnou jiného účtu a zachování
návrhu. V obou zobrazeních Úseků kontroluje barvy teček, autory, skok na čas,
přiblížení a filtr poznámek při rozměrech 1440 × 900 a 390 × 844.
