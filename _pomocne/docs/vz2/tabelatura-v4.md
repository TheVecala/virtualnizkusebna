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
