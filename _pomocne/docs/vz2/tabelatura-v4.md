# Tabelatura V4 (T06 a T07)

Výchozí stav e58712c6. Draft a vykreslovače používají přímo údaje bicích.
V3 dovoluje mezi taktem a grafickým detailem odlišné metrum i členění.
Čtení historie proto zůstává samostatné. Převod proběhne v konceptu při editaci,
zápis až při uložení nové revize. Databáze i zámek dokumentu zůstávají stejné.

## Formát

Dokument obsahuje schema_version 4, default_meter_ref, meters, parts, sections
a details. ID jsou 32 malých hexadecimálních znaků, unikátní v dokumentu
(ID řádků v rámci detailu). Katalog meters má id, numerator 1–32, denominator
1/2/4/8/16/32/64 a groups s kladnými celými členy v součtu rovném čitateli.
Shodná trojice má jediné ID. Sekce má id, name, default_meter_ref (null pro
dědění) a bars. Takt má pouze id, meter_ref a parts.

Definice partu má id, type, name. První part je drums, jeho obsah v taktu
má part_id, overview typu drum_symbols (kind, base, marks, unresolved_fill)
a detail (původní text včetně prázdného nebo objekt ref). Další party mohou
být bez zápisu. Detail v katalogu má id, part_id, type drum_grid, version 2,
meter_ref a data s grid a rows. Sdílení vyžaduje stejný part i meter_ref.

Jednotkou je 1/denominator celé noty. grid.positions_per_unit je celé 1–16,
řádek má numerator × positions_per_unit buněk (nejvýše 512).
Původní eighth, sixteenth a thirtySecond mají 8, 16 a 32 děleno jmenovatelem,
triplet a sextuplet vždy 3 a 6. Pozice i od nuly má čas
i / (denominator × positions_per_unit). Značky užívají jedničkové číslování
jednotek. Členění nemění časy.

## Zpracování

- Model.parse a Model.validate pracují s dokumentem pro přenos. Draft.map je
  pracovní pohled prvního bicího partu. Model.serialize jej převede zpět
  a před odesláním ověří celý dokument. Další bicí party mohou mít odlišné
  řádky i dělení. Pro jiné nástroje lze zatím uložit definici partu bez
  zápisu. Nový typ vyžaduje obsluhu a validátor v JS i PHP.
- Zůstávají limity 1 MiB na dokument, 200 sekcí, 8192 taktů a 8192 detailů.
  Jeden T1 a jeden rozbalený grafický detail mají limit 64 KiB každý.
  Překročení limitu při převodu zastaví operaci před zápisem.
- První hodnota z údajů skladby určí výchozí metrum, při absenci 4/4.
  V původním taktu bez metra má přednost metrum jeho grafického detailu.
  Při rozporu se volí jedno metrum pro všechna použití detailu. Lze zadat
  i společné metrum ručně. Převod se zruší, pokud by zvolená mřížka ztratila
  úder nebo značku. Zvolte širší takt nebo jemnější jednotku. Původní text
  zůstává beze změny včetně konců řádků. Nahrazení T1 je ruční.
- Úprava pasáží → Metrum mění buď výchozí hodnotu pro budoucí zápisy,
  nebo výslovně vybrané takty. Kopie zachovává metrum zdroje. Při sdílení
  přes hranici výběru se lze rozhodnout pro oddělení, všechna propojená
  použití nebo zrušení. Osamostatněná skupina nadále sdílí jeden detail.
  Změna se vrací jedním krokem Zpět. Dělení se mění v grafickém detailu.
- Přehled meter zobrazuje použité zlomky podle prvního výskytu, bez duplicit.
  Původní hodnoty song_meters zůstávají zachované. Neznámé nebo vadné
  dokumenty se zobrazí jako zdroj pouze ke čtení.

## Koordinované nasazení na alfu a betu

1. Doložte aktuální verze obou instalací, společnou DB, stav migrací až po
   019 a ostatní zapisující klienty. Zálohujte kód, konfigurace a DB včetně
   vz2_documents a vz2_document_versions. Ověřte obnovu na izolované kopii.
   V4 nevyžaduje další SQL. Nespouštějte starý hromadný převod na schéma 2.
2. Sestavte z čistého commitu pomocí
   `node _pomocne/tools/vz2_release.js _pomocne/dist/vz4 full`.
   Na izolované kopii otestujte obě konfigurace, čtení starších revizí,
   převod včetně rozporů, uložení, souběžnou úpravu, obnovu a návrat
   do režimu pouze pro čtení. Porovnejte staré revize bajt po bajtu.
3. Během společné odstávky zastavte i zápisy přes API. Nasaďte obsah
   1_soubory na oba weby. Zachovejte místní config.php, SITE_URL, úložiště,
   dataset a oprávnění. V config.vz2.php nastavte VZ2_ENVIRONMENT na alpha
   nebo beta podle cíle. Na obou ponechte VZ2_SONG_MAP_V4_WRITES=false.
   Ověřte manifesty, obnovte PHP cache a načtěte nové skripty v prohlížeči.
4. Na obou instalacích ověřte shodnou podporu V4, čtení historie, Přehled
   a Hraní. S vypnutým příznakem musí server odmítnout zápis V4 i obnovení
   z V4 nebo přes V4. Dokud některý klient neumí V4, zápis nepovolujte.
5. Teprve po ověření obou webů zapněte na obou VZ2_SONG_MAP_V3_WRITES
   a VZ2_SONG_MAP_V4_WRITES. Zachovejte politiku VZ2_WRITES_ENABLED.
   Obnovte cache, ověřte can_write_v4, uzavřete staré karty, obnovte provoz.
   Kontrolujte první schválenou revizi na obou webech. Běžné uložení vyžaduje
   song_map_schema 4 i dokument V4. Obnova z historie vytvoří další revizi,
   která může mít starší formát (V1 se jako dosud strukturálně převádí na V2).
6. Při problémech zastavte zápisy a na obou vypněte VZ2_SONG_MAP_V4_WRITES.
   Ponechte čtečky V4. Při potřebě úplného zákazu změn vypněte také
   VZ2_WRITES_ENABLED. Po prvním zápisu V4 se nevracejte ke kódu bez podpory
   V4. Historii nepřepisujte. Uložte manifesty a skutečné hodnoty příznaků.

## Testy

Z kořene repozitáře spusťte `node _pomocne/tests/vz2_v4.test.js` s PHP v PATH
nebo PHP_BIN a `node _pomocne/tests/vz2_song_map_layout.browser.test.js`
s Playwright a Chromium. Pro HTTP test s dočasnou DB použijte
`VZ2_TEST_SUITE=v4 node _pomocne/tests/vz2_integration.test.js`.
Nastavte PHP_BIN s mysqli, PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH a
VZ2_TEST_DB_PORT na samostatnou lokální testovací MariaDB mimo port 3306.
