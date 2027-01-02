<?php
declare(strict_types=1);

function vz2_song_map_writes_v4(): bool {
    return vz2_song_map_writes_v3() && defined('VZ2_SONG_MAP_V4_WRITES') && VZ2_SONG_MAP_V4_WRITES === true;
}

function vz2_map_ref(array $index, $ref) {
    if (!is_string($ref) || !isset($index[$ref])) throw new Vz2Error('Neplatný odkaz v Tabelatuře.');
    return $index[$ref];
}

// Validate all parts. Only the first drum part is displayed in overview and Hraní.
function vz2_song_map_project(stdClass $map): stdClass {
    vz2_song_map_keys($map, ['schema_version','meters','parts','default_meter_ref','sections','details']);
    $seen = $meters = $signatures = $parts = $scores = $details = $sections = [];
    if (!is_array($map->meters) || !is_array($map->parts) || !is_array($map->sections)
        || count($map->sections) > 200 || !is_array($map->details) || count($map->details) > 8192) {
        throw new Vz2Error('Neplatné katalogy nebo sekce.');
    }
    foreach ($map->meters as $entry) {
        vz2_song_map_keys($entry, ['id','numerator','denominator','groups']);
        vz2_song_map_id($entry->id, $seen);
        $meter = clone $entry;
        unset($meter->id);
        vz2_song_map_meter($meter, true, true);
        $key = $meter->numerator.'/'.$meter->denominator.':'.implode('+', $meter->groups);
        if (isset($signatures[$key])) throw new Vz2Error('Duplicitní metrum.');
        $signatures[$key] = true;
        $meters[$entry->id] = $meter;
    }
    vz2_map_ref($meters, $map->default_meter_ref);
    foreach ($map->parts as $part) {
        vz2_song_map_keys($part, ['id','type','name']);
        vz2_song_map_id($part->id, $seen);
        if (!is_string($part->type) || !preg_match('/\A[a-z][a-z0-9_]{0,31}\z/', $part->type)
            || !is_string($part->name) || preg_match_all('/./us', $part->name) > 200) throw new Vz2Error('Neplatný part.');
        vz2_text($part->name);
        $parts[$part->id] = $part->type;
    }
    if (($map->parts[0]->type ?? null) !== 'drums') throw new Vz2Error('Chybí bicí part.');
    $primary = $map->parts[0]->id;
    foreach ($map->details as $d) {
        vz2_song_map_keys($d, ['id','part_id','type','version','meter_ref','data']);
        vz2_song_map_id($d->id, $seen);
        if (vz2_map_ref($parts, $d->part_id) !== 'drums' || $d->type !== 'drum_grid') throw new Vz2Error('Neplatný typ detailu.');
        vz2_song_map_keys($d->data, ['grid','rows']);
        $score = (object)['id'=>$d->id,'version'=>$d->version,'meter'=>vz2_map_ref($meters, $d->meter_ref),
            'grid'=>$d->data->grid,'rows'=>$d->data->rows];
        vz2_song_map_catalog([$score], true);
        $scores[$d->id] = $d;
        if ($d->part_id === $primary) $details[] = $score;
    }
    $count = 0;
    foreach ($map->sections as $section) {
        vz2_song_map_keys($section, ['id','name','default_meter_ref','bars']);
        vz2_song_map_id($section->id, $seen);
        if ($section->default_meter_ref !== null) vz2_map_ref($meters, $section->default_meter_ref);
        if (!is_array($section->bars)) throw new Vz2Error('Neplatné takty.');
        $bars = [];
        foreach ($section->bars as $b) {
            vz2_song_map_keys($b, ['id','meter_ref','parts']);
            vz2_song_map_id($b->id, $seen);
            if (++$count > 8192 || !is_array($b->parts) || ($b->parts[0]->part_id ?? null) !== $primary) throw new Vz2Error('Neplatný takt.');
            $used = [];
            foreach ($b->parts as $p) {
                vz2_song_map_keys($p, ['part_id','overview','detail']);
                if (vz2_map_ref($parts, $p->part_id) !== 'drums' || isset($used[$p->part_id])) throw new Vz2Error('Neplatný part taktu.');
                $used[$p->part_id] = true;
                vz2_song_map_keys($p->overview, ['type','kind','base','marks','unresolved_fill']);
                if ($p->overview->type !== 'drum_symbols') throw new Vz2Error('Neplatný typ zápisu.');
                $bar = clone $p->overview;
                unset($bar->type);
                $bar->id = $b->id;
                $bar->meter = vz2_map_ref($meters, $b->meter_ref);
                $bar->detail = $p->detail;
                vz2_song_map_rhythm($bar, true);
                if (is_string($p->detail)) {
                    if (strlen($p->detail) > 65536) throw new Vz2Error('Příliš dlouhý detail.');
                } else {
                    vz2_song_map_keys($p->detail, ['ref']);
                    $score = vz2_map_ref($scores, $p->detail->ref);
                    if ($score->part_id !== $p->part_id || $score->meter_ref !== $b->meter_ref) throw new Vz2Error('Nesoulad partu nebo metra detailu.');
                }
                if ($p->part_id === $primary) $bars[] = $bar;
            }
        }
        $sections[] = (object)['id'=>$section->id,'name'=>vz2_text($section->name),'bars'=>$bars];
    }
    return (object)['schema_version'=>4,'sections'=>$sections,'details'=>$details];
}

// Preserve the original song metadata as a seed. Display only meters in use.
function vz2_song_map_used_meters(stdClass $map): array {
    $used = [];
    $scores = array_column($map->details ?? [], null, 'id');
    foreach ($map->sections as $section) foreach ($section->bars as $bar) {
        $meter = $bar->meter ?? $scores[$bar->detail->ref ?? '']->meter ?? null;
        if ($meter) $used[$meter->numerator.'/'.$meter->denominator] = true;
    }
    return array_keys($used);
}

function vz2_song_map_meter_index(mysqli $db): array {
    $index = [];
    $rows = vz2_query($db, "SELECT d.collection_id,v.body FROM vz2_documents d
        JOIN vz2_document_versions v ON v.document_id=d.id AND v.revision=d.current_revision
        WHERE d.kind='song_map'");
    $rows->bind_result($collectionId, $body);
    while ($rows->fetch()) {
        try {
            $map = vz2_song_map_decode($body);
            if ($map->schema_version === 4) $map = vz2_song_map_project($map);
            $index[$collectionId] = vz2_song_map_used_meters($map);
        } catch (Vz2Error $e) {
            // A damaged or future snapshot must not block the rest of the catalog.
        }
    }
    return $index;
}
