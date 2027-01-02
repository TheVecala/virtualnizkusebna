<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_core.php';
require_once __DIR__.'/vz2_song_map_v4.php';

/** Only the semantic snapshot is stored; symbols and bar numbers belong to the UI. */
function vz2_song_map_keys($value, array $keys): void {
    if (!$value instanceof stdClass) throw new Vz2Error('Neplatný objekt Tabelatury.');
    $actual = array_keys(get_object_vars($value)); sort($actual); sort($keys);
    if ($actual !== $keys) throw new Vz2Error('Neplatná pole Tabelatury.');
}
function vz2_song_map_id($value, array &$seen): void {
    if (!is_string($value) || !preg_match('/\A[0-9a-f]{32}\z/', $value) || isset($seen[$value])) {
        throw new Vz2Error('Tabelatura obsahuje neplatné nebo opakované ID.');
    }
    $seen[$value] = true;
}
function vz2_song_map_collection(array $collection): void {
    if (($collection['kind'] ?? null) !== 'song') throw new Vz2Error('Tabelatura patří skladbě, nikoli zkoušce.');
}
function vz2_song_map_writes_v3(): bool {
    return defined('VZ2_SONG_MAP_V3_WRITES') && VZ2_SONG_MAP_V3_WRITES === true;
}

function vz2_song_map_json(stdClass $value): string {
    return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

function vz2_song_map_meter($meter, bool $detail = false, bool $extended = false): int {
    vz2_song_map_keys($meter, ['numerator','denominator','groups']);
    $allowed = [4 => [2,3,4,5,6], 8 => $detail ? [3,6,7,9,12] : [6,7,9]];
    if (!is_int($meter->denominator) || ($extended
        ? !is_int($meter->numerator) || $meter->numerator < 1 || $meter->numerator > 32 || !in_array($meter->denominator, [1,2,4,8,16,32,64], true)
        : !in_array($meter->numerator, $allowed[$meter->denominator] ?? [], true))
        || !is_array($meter->groups) || !$meter->groups) {
        throw new Vz2Error('Neplatné metrum.');
    }
    foreach ($meter->groups as $group) {
        if (!is_int($group) || $group < 1 || $group > $meter->numerator) throw new Vz2Error('Neplatné členění metra.');
    }
    if (array_sum($meter->groups) !== $meter->numerator) throw new Vz2Error('Členění neodpovídá metru.');
    return $meter->numerator;
}

function vz2_song_map_instrument(stdClass $row): void {
    if (!in_array($row->instrument, [null,'HH','RD','CR','SD','BD','T1','T2','FT','CH','SP','HF'], true)
        || !is_string($row->label) || preg_match('/[\x00-\x1f\x7f]/', $row->label)
        || preg_match_all('/./us', $row->label) > 200) {
        throw new Vz2Error('Neplatný nástroj nebo název řádku.');
    }
}

function vz2_song_map_catalog($details, bool $extended = false): array {
    if (!is_array($details) || count($details) > 8192) throw new Vz2Error('Neplatný katalog detailů.');
    $ids = [];
    foreach ($details as $detail) {
        vz2_song_map_keys($detail, ['id','version','meter','grid','rows']);
        vz2_song_map_id($detail->id, $ids);
        if ($detail->version !== 2 || !is_array($detail->rows) || strlen(vz2_song_map_json($detail)) > 65536) {
            throw new Vz2Error('Neplatná verze, řádky nebo velikost detailu V2 (nejvýše 64 KiB).');
        }
        $units = vz2_song_map_meter($detail->meter, true, $extended);
        if ($extended) {
            vz2_song_map_keys($detail->grid, ['positions_per_unit']);
            $steps = $detail->grid->positions_per_unit;
            if (!is_int($steps) || $steps < 1 || $steps > 16) throw new Vz2Error('Neplatné dělení.');
        } else {
            vz2_song_map_keys($detail->grid, ['subdivision']);
            $steps = match ($detail->grid->subdivision) {
                'eighth' => 8 / $detail->meter->denominator,
                'triplet' => 3,
                'sixteenth' => 16 / $detail->meter->denominator,
                'sextuplet' => 6,
                'thirtySecond' => 32 / $detail->meter->denominator,
                default => throw new Vz2Error('Neplatné rytmické členění detailu.')
            };
        }
        $rowIds = [];
        foreach ($detail->rows as $row) {
            vz2_song_map_keys($row, ['id','instrument','label','cells']);
            vz2_song_map_id($row->id, $rowIds);
            vz2_song_map_instrument($row);
            if (!is_array($row->cells) || count($row->cells) !== $units * $steps) {
                throw new Vz2Error('Počet pozic neodpovídá metru a členění detailu.');
            }
            foreach ($row->cells as $hit) {
                if (!in_array($hit, [null,'cymbal','cymbalAccent','drum','drumAccent','ghost','flam','dot'], true)) {
                    throw new Vz2Error('Neplatný úder v detailu.');
                }
            }
        }
    }
    return $ids;
}

// json_decode keeps only the last occurrence of a repeated key. Count original
// key terminators (escaped quotes excluded) before accepting the decoded tree.
function vz2_song_map_key_count(string $json): int {
    $plain = str_replace(['\\\\','\\"'], '', $json);
    return substr_count(preg_replace('/"[^"]*"/', '', $plain), ':');
}

function vz2_song_map_decode($body): stdClass {
    if (!is_string($body) || strlen($body) > 1048576 || preg_match('//u', $body) !== 1) {
        throw new Vz2Error('Tabelatura může mít nejvýše 1 MiB v UTF-8.');
    }
    try { $map = json_decode($body, false, 16, JSON_THROW_ON_ERROR); }
    catch (JsonException $e) { throw new Vz2Error('Tabelatura neobsahuje platný JSON.'); }
    if (($map->schema_version ?? null) === 4) vz2_song_map_project($map);
    else vz2_song_map_validate_legacy($map);
    $result = vz2_song_map_json($map);
    if (vz2_song_map_key_count($body) !== vz2_song_map_key_count($result)) throw new Vz2Error('Opakované pole Tabelatury.');
    if (strlen($result) > 1048576) throw new Vz2Error('Tabelatura může mít nejvýše 1 MiB v UTF-8.');
    return $map;
}

function vz2_song_map_validate_legacy($map): void {
    $v3 = ($map->schema_version ?? null) === 3;
    vz2_song_map_keys($map, $v3 ? ['schema_version','sections','details'] : ['schema_version','sections']);
    $catalog = $v3 ? vz2_song_map_catalog($map->details) : [];
    if (!in_array($map->schema_version, [1, 2, 3], true) || !is_array($map->sections) || count($map->sections) > 200) {
        throw new Vz2Error('Neplatná verze nebo počet sekcí Tabelatury.');
    }
    $seen = []; $count = 0;
    foreach ($map->sections as $section) {
        vz2_song_map_keys($section, ['id','name','bars']);
        vz2_song_map_id($section->id, $seen);
        $section->name = vz2_text($section->name);
        if (!is_array($section->bars) || ($map->schema_version === 1 && !$section->bars)) throw new Vz2Error('Sekce musí obsahovat alespoň jeden takt.');
        foreach ($section->bars as $bar) {
            if (++$count > 8192) throw new Vz2Error('Tabelatura může obsahovat nejvýše 8192 taktů.');
            if ($map->schema_version >= 2) vz2_song_map_rhythm($bar);
            else vz2_song_map_v1_bar($bar);
            vz2_song_map_id($bar->id, $seen);
            if ($v3 && $bar->detail instanceof stdClass) {
                vz2_song_map_keys($bar->detail, ['ref']);
                if (!is_string($bar->detail->ref) || !isset($catalog[$bar->detail->ref])) {
                    throw new Vz2Error('Takt odkazuje na neexistující detail.');
                }
            } elseif (!is_string($bar->detail) || preg_match('//u', $bar->detail) !== 1 || strlen($bar->detail) > 65536) {
                throw new Vz2Error('Detail taktu musí být prostý UTF-8 text do 64 KiB.');
            }
        }
    }
}

function vz2_song_map_body($body): string {
    return vz2_song_map_json(vz2_song_map_decode($body));
}

function vz2_song_map_v1_bar($bar): void {
    vz2_song_map_keys($bar, ['id','base','fill','crash','special','detail']);
    if (!in_array($bar->base, [null,'hihat','ride'], true) || !is_int($bar->fill)
        || $bar->fill < 0 || $bar->fill > 4 || !is_bool($bar->crash)
        || !in_array($bar->special, [null,'unknown','pause','stop'], true)) {
        throw new Vz2Error('Neplatná sémantika taktu.');
    }
    if ($bar->special !== null) $valid = $bar->base === null && $bar->fill === 0 && !$bar->crash;
    elseif ($bar->fill === 4) $valid = $bar->base === null && !$bar->crash;
    else $valid = $bar->base !== null && !($bar->crash && $bar->fill !== 0);
    if (!$valid) throw new Vz2Error('Tato kombinace taktu není součástí Tabelatury V1.');
}

function vz2_song_map_rhythm($bar, bool $extended = false): void {
    vz2_song_map_keys($bar, ['id','kind','base','meter','marks','unresolved_fill','detail']);
    if (!in_array($bar->kind, ['rhythm','unknown','pause','stop'], true)
        || !in_array($bar->base, [null,'hihat','ride'], true)
        || !in_array($bar->unresolved_fill, [null,1,2,3,4], true)
        || !is_array($bar->marks)) {
        throw new Vz2Error('Neplatný rytmus taktu.');
    }
    if ($bar->kind !== 'rhythm' && ($bar->base !== null || $bar->marks || $bar->unresolved_fill !== null)) {
        throw new Vz2Error('Neplatné značky zvláštního taktu.');
    }
    if ($bar->kind === 'rhythm' && $bar->base === null && $bar->unresolved_fill !== 4) {
        throw new Vz2Error('Taktu chybí rytmický základ.');
    }
    $units = $bar->meter === null ? 1 : vz2_song_map_meter($bar->meter, false, $extended);
    $previous = 0;
    foreach ($bar->marks as $mark) {
        vz2_song_map_keys($mark, ['unit','state','crash']);
        if (!is_int($mark->unit) || $mark->unit <= $previous || $mark->unit > $units
            || !in_array($mark->state, [null,'fill','pause'], true) || !is_bool($mark->crash)
            || ($mark->state === null && !$mark->crash) || ($bar->meter === null && $mark->state !== null)) {
            throw new Vz2Error('Neplatná pozice nebo značka taktu.');
        }
        $previous = $mark->unit;
    }
}

/** Upgrade only legacy bar rhythms. Preserve schema 3 and the original detail format. */
function vz2_song_map_for_write($body): stdClass {
    $map = vz2_song_map_decode($body);
    if ($map->schema_version !== 1) return $map;

    $map->schema_version = 2;
    foreach ($map->sections as $section) {
        foreach ($section->bars as &$bar) {
            $bar = (object) [
                'id' => $bar->id,
                'kind' => $bar->special ?? 'rhythm',
                'base' => $bar->base,
                'meter' => null,
                'marks' => $bar->crash ? [(object) ['unit' => 1, 'state' => null, 'crash' => true]] : [],
                'unresolved_fill' => $bar->fill ?: null,
                'detail' => $bar->detail,
            ];
        }
        unset($bar);
    }
    return vz2_song_map_decode(vz2_song_map_json($map));
}

function vz2_song_map_v2_body($body): string {
    return vz2_song_map_json(vz2_song_map_for_write($body));
}
