<?php
declare(strict_types=1);

require_once __DIR__.'/vz2_play_sources.php';

// Shared narrow projection over the catalog tables, for collection or play IDs
// derived by the server. Detail uses the same queries with bounded scopes.
function vz2_plays_collections(mysqli $db, ?array $ids = null): array {
    [$where, $params] = vz2_plays_scope('id', $ids);
    return array_column(vz2_rows($db, "SELECT id,kind,title,sort_order,lifecycle
        FROM vz2_collections WHERE (lifecycle='active' OR (kind='song' AND lifecycle='archived'))$where
        ORDER BY sort_order,id", $params), null, 'id');
}

function vz2_plays_scope(string $column, ?array $ids): array {
    if ($ids === null) return ['', []];
    if (!$ids) return [' AND 0=1', []];
    $params = array_values(array_unique($ids));
    return [" AND $column IN (".implode(',', array_fill(0, count($params), '?')).')', $params];
}

function vz2_plays_recordings(mysqli $db, ?array $ids = null, bool $standalone = false): array {
    [$where, $params] = vz2_plays_scope('r.id', $ids);
    $summary = $ids === null ? '' : ',r.summary';
    $unlinked = $standalone ? " AND r.kind='single' AND r.lifecycle='active'
        AND (c.lifecycle='active' OR (c.kind='song' AND c.lifecycle='archived'))
        AND linked.id IS NULL" : '';
    return array_column(vz2_rows($db, "SELECT r.id,r.collection_id,r.kind,r.title,r.sort_order,r.duration_ms,r.lifecycle,
        c.kind collection_kind,c.lifecycle collection_state,linked.id clip_play_id$summary
        FROM vz2_recordings r JOIN vz2_collections c ON c.id=r.collection_id
        LEFT JOIN vz2_rehearsal_plays linked ON linked.clip_recording_id=r.id
        WHERE 1=1$where$unlinked ORDER BY r.sort_order,r.id", $params), null, 'id');
}

function vz2_plays_file_rows(mysqli $db, ?array $ids = null): array {
    [$where, $params] = vz2_plays_scope('f.recording_id', $ids);
    return vz2_rows($db, "SELECT f.id,f.recording_id,f.title,f.original_name,f.relative_path,f.format,
        f.mime_type,f.byte_size,f.sha256,f.duration_ms,f.sort_order,f.state,f.deleted_at,f.deleted_by
        FROM vz2_audio_files f JOIN vz2_recordings r ON r.id=f.recording_id AND r.kind='single'
        JOIN vz2_collections c ON c.id=r.collection_id
        WHERE r.lifecycle='active' AND (c.lifecycle='active' OR (c.kind='song' AND c.lifecycle='archived'))$where
        ORDER BY f.recording_id,f.sort_order,f.id", $params);
}

function vz2_plays_rows(mysqli $db, ?int $id = null): array {
    // Limit a detail's attempt numbering to the play's own rehearsal and song.
    $scope = $id === null ? '' : ' JOIN vz2_rehearsal_plays target ON target.id=?
        AND target.rehearsal_collection_id=p.rehearsal_collection_id
        AND target.song_collection_id <=> p.song_collection_id';
    $where = $id === null ? '' : ' WHERE ranked.id=?';
    return vz2_rows($db, "WITH ranked AS (
        SELECT p.id,p.song_collection_id,p.rehearsal_collection_id,p.song_title_snapshot,p.rehearsal_title_snapshot,
            p.source_recording_id,p.clip_recording_id,p.start_timestamp_id,
            st.time_ms start_ms,st.body start_body,et.time_ms end_ms,
            CASE WHEN st.id IS NOT NULL AND p.song_collection_id IS NOT NULL THEN ROW_NUMBER() OVER (
                PARTITION BY p.rehearsal_collection_id,p.song_collection_id
                ORDER BY st.id IS NULL,r.sort_order,r.id,st.time_ms,p.id
            ) END attempt_number
        FROM vz2_rehearsal_plays p$scope
        JOIN vz2_collections h ON h.id=p.rehearsal_collection_id AND h.kind='rehearsal' AND h.lifecycle='active'
        LEFT JOIN vz2_recordings r ON r.id=p.source_recording_id
        LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id AND st.recording_id=r.id AND st.kind='song_start'
        LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id AND et.paired_timestamp_id=st.id
            AND et.recording_id=r.id AND et.kind='song_end' AND et.time_ms>st.time_ms
    ) SELECT * FROM ranked$where ORDER BY id", $id === null ? [] : [$id, $id]);
}

function vz2_plays_start_numbers(mysqli $db, ?array $recordingIds = null): array {
    [$where, $params] = vz2_plays_scope('recording_id', $recordingIds);
    return array_column(vz2_rows($db, "SELECT id,ROW_NUMBER() OVER (
        PARTITION BY recording_id ORDER BY time_ms,id) AS position
        FROM vz2_timestamps WHERE kind='song_start'$where", $params), 'position', 'id');
}

function vz2_plays_item(array $row, bool $isPlay, array $recordings, array $collections,
    array $files, array $startNumbers, string $context, bool $canEditPlaylist): ?array {
    $play = $isPlay ? $row : null;
    $id = (int)$row['id'];
    $original = $recordings[$play['source_recording_id'] ?? 0] ?? null;
    $clip = $recordings[$play['clip_recording_id'] ?? 0] ?? null;
    if ($play !== null && ($original['kind'] ?? null) !== 'single' && ($clip['kind'] ?? null) !== 'single') return null;

    $kind = $play !== null ? 'play' : ($row['collection_kind'] === 'rehearsal' ? 'rehearsal_recording' : 'recording');
    $songId = $play !== null ? vz2_play_int($play['song_collection_id']) : ($kind === 'recording' ? (int)$row['collection_id'] : null);
    $rehearsalId = $play !== null ? (int)$play['rehearsal_collection_id'] : ($kind === 'rehearsal_recording' ? (int)$row['collection_id'] : null);
    $start = vz2_play_int($play['start_ms'] ?? null);
    $end = vz2_play_int($play['end_ms'] ?? null);
    $label = vz2_timestamp_custom_label($play['start_body'] ?? null);
    $attempt = $play['attempt_number'] ?? null;
    $section = $startNumbers[$play['start_timestamp_id'] ?? 0] ?? null;
    $labelOrigin = match (true) {
        $label !== null => 'manual',
        $attempt !== null => 'attempt',
        $section !== null => 'section',
        $kind === 'recording' => 'recording_title',
        default => null
    };
    $label = match ($labelOrigin) {
        'attempt' => 'Pokus '.$attempt,
        'section' => 'Úsek '.$section,
        'recording_title' => trim($row['title']),
        default => $label
    };
    if ($label === '') $label = null;
    $sources = [
        'original'=>vz2_play_source($original, $files, $start, $end, true),
        'clip'=>vz2_play_source($clip, $files, 0, null, false),
        'recording'=>$play === null ? vz2_play_source($row, $files, 0, null, false) : null
    ];
    // The existing playlist writer accepts archived audio via play links.
    // Its standalone recording path requires an active collection.
    $playlistRecording = $play === null && $row['collection_state'] === 'active';
    $resolved = vz2_play_resolve($sources, $context, $canEditPlaylist, $playlistRecording);
    $shownKey = $resolved['preferred_source'] ?? $resolved['actions']['play']['source'];
    if ($shownKey === null) {
        foreach ($sources as $key => $source) {
            if (isset($source['file_id'])) {
                $shownKey = $key;
                break;
            }
        }
        $shownKey ??= $original !== null ? 'original' : ($clip !== null ? 'clip' : 'recording');
    }
    $shown = $sources[$shownKey];
    $shownFile = $files[$shown['recording_id']] ?? null;
    $sortRecording = $start === null && $play !== null ? null : ($original ?? ($play === null ? $row : null));
    $songSnapshot = $play['song_title_snapshot'] ?? null;
    $rehearsalSnapshot = $play['rehearsal_title_snapshot'] ?? null;
    return [
        'id'=>($play !== null ? 'play:' : 'recording:').$id, 'kind'=>$kind, 'play_id'=>$play === null ? null : $id,
        'song_id'=>$songId, 'song_title'=>$collections[$songId]['title'] ?? $songSnapshot, 'song_title_snapshot'=>$songSnapshot,
        'rehearsal_id'=>$rehearsalId, 'rehearsal_title'=>$collections[$rehearsalId]['title'] ?? $rehearsalSnapshot,
        'rehearsal_title_snapshot'=>$rehearsalSnapshot,
        'label'=>$label, 'label_origin'=>$label === null ? null : $labelOrigin,
        'range'=>['start_ms'=>$start, 'end_ms'=>$end,
            'completeness'=>$start === null ? 'none' : ($end === null ? 'open' : 'complete')],
        'sources'=>$sources,
        'technical'=>['source'=>$shownKey, 'file_name'=>$shownFile['display_name'] ?? null,
            'start_ms'=>$shown['start_ms'] ?? null, 'end_ms'=>$shown['end_ms'] ?? null,
            'duration_ms'=>$shown['duration_ms'] ?? null],
        'sort'=>['recording_order'=>isset($sortRecording) ? (int)$sortRecording['sort_order'] : null,
            'recording_id'=>isset($sortRecording) ? (int)$sortRecording['id'] : null, 'id'=>$id],
        'has_detail'=>true
    ] + $resolved;
}

function vz2_plays_group_data(array $items, array $collections, string $mode): array {
    $groups = [];
    foreach ($items as $item) {
        if ($mode === 'song' && $item['kind'] === 'rehearsal_recording') continue;
        $collectionId = $item[$mode.'_id'];
        $key = $mode.':'.($collectionId ?? 'none');
        $groups[$key] ??= ['id'=>$key, 'collection_id'=>$collectionId, 'title'=>$item[$mode.'_title']
            ?? ($mode === 'song' ? 'Bez přiřazené skladby' : 'Bez přiřazené zkoušky'), 'item_ids'=>[]];
        $groups[$key]['item_ids'][] = $item['id'];
    }
    $order = static fn(?int $id) => $collections[$id]['sort_order'] ?? PHP_INT_MAX;
    $compare = static function (?int $a, ?int $b) use ($mode, $order): int {
        if ($a === null || $b === null) return ($a === null) <=> ($b === null);
        return ([$order($a), $a] <=> [$order($b), $b]) * ($mode === 'song' ? 1 : -1);
    };
    uasort($groups, static fn($a, $b) => $compare($a['collection_id'], $b['collection_id']));
    $withinRehearsal = static function (array $item): array {
        $time = $item['range']['start_ms'];
        return [$item['kind'] === 'rehearsal_recording' ? 0 : ($time !== null ? 1 : 2),
            $item['sort']['recording_order'] ?? PHP_INT_MAX, $item['sort']['recording_id'] ?? PHP_INT_MAX,
            $time ?? PHP_INT_MAX, $item['sort']['id']];
    };
    foreach ($groups as &$group) {
        usort($group['item_ids'], static function (string $x, string $y) use ($items, $mode, $order, $withinRehearsal): int {
            $a = $items[$x];
            $b = $items[$y];
            if ($mode === 'song') {
                $ra = $a['rehearsal_id'];
                $rb = $b['rehearsal_id'];
                $rehearsal = (($ra === null) <=> ($rb === null)) ?: ([$order($rb), $rb] <=> [$order($ra), $ra]);
                if ($rehearsal !== 0) return $rehearsal;
            }
            return $withinRehearsal($a) <=> $withinRehearsal($b);
        });
    }
    unset($group);
    return array_values($groups);
}

function vz2_plays_public_files(array $items, array $files): object {
    $used = [];
    foreach ($items as $item) {
        foreach ($item['sources'] as $source) {
            if (isset($source['file_id'])) $used[$source['file_id']] = $files[$source['recording_id']];
        }
    }
    return (object)$used;
}

function vz2_plays_list(mysqli $db, string $context, bool $canEditPlaylist, string $root): array {
    $collections = vz2_plays_collections($db);
    $recordings = vz2_plays_recordings($db);
    $plays = vz2_plays_rows($db);
    $startNumbers = vz2_plays_start_numbers($db);
    $files = vz2_play_project_files(vz2_plays_file_rows($db), $recordings, $root);
    $items = [];
    foreach ($recordings as $r) {
        if ($r['kind'] !== 'single' || !vz2_play_recording_readable($r) || $r['clip_play_id'] !== null) continue;
        $item = vz2_plays_item($r, false, $recordings, $collections, $files, [], $context, $canEditPlaylist);
        $items[$item['id']] = $item;
    }
    foreach ($plays as $play) {
        $item = vz2_plays_item($play, true, $recordings, $collections, $files, $startNumbers, $context, $canEditPlaylist);
        if ($item !== null) $items[$item['id']] = $item;
    }
    $metadata = ['song'=>[], 'rehearsal'=>[]];
    foreach ($collections as $c) {
        $metadata[$c['kind']][] = ['id'=>(int)$c['id'], 'title'=>$c['title'],
            'sort_order'=>(int)$c['sort_order'], 'lifecycle'=>$c['lifecycle']];
    }
    return ['songs'=>$metadata['song'], 'rehearsals'=>array_reverse($metadata['rehearsal']),
        'files'=>vz2_plays_public_files($items, $files), 'items'=>(object)$items,
        'groups'=>['song'=>vz2_plays_group_data($items, $collections, 'song'),
            'rehearsal'=>vz2_plays_group_data($items, $collections, 'rehearsal')]];
}

function vz2_plays_detail(mysqli $db, array $identity, string $context, bool $canEditPlaylist, string $root): array {
    [$type, $id] = $identity;
    $play = null;
    $startNumbers = [];
    if ($type === 'play') {
        $play = vz2_plays_rows($db, $id)[0] ?? null;
        if ($play === null) throw new Vz2Error('Položka již neexistuje.', 404);
        $recordings = vz2_plays_recordings($db, array_filter([$play['source_recording_id'], $play['clip_recording_id']]));
        $row = $play;
        $collectionIds = array_filter([$play['song_collection_id'], $play['rehearsal_collection_id']]);
        if ($play['start_timestamp_id'] !== null && $play['attempt_number'] === null) {
            $startNumbers = vz2_plays_start_numbers($db, [$play['source_recording_id']]);
        }
    } else {
        $recordings = vz2_plays_recordings($db, [$id], true);
        $row = $recordings[$id] ?? null;
        if ($row === null) throw new Vz2Error('Položka již neexistuje.', 404);
        $collectionIds = [$row['collection_id']];
    }
    $collections = vz2_plays_collections($db, $collectionIds);
    $files = vz2_play_project_files(vz2_plays_file_rows($db, array_keys($recordings)), $recordings, $root);
    $item = vz2_plays_item($row, $play !== null, $recordings, $collections, $files, $startNumbers, $context, $canEditPlaylist);
    if ($item === null) throw new Vz2Error('Položka již neexistuje.', 404);
    $notes = [];
    $details = [];
    foreach ($item['sources'] as $key => $source) {
        $details[$key] = null;
        if ($source === null) continue;
        $r = $recordings[$source['recording_id']];
        if ($r['kind'] !== 'single' || !vz2_play_recording_readable($r)) continue;
        $details[$key] = ['id'=>(int)$r['id'], 'title'=>$r['title'], 'summary'=>$r['summary']];
    }
    if ($details['recording'] !== null) {
        $notes = vz2_plays_notes($db, $details['recording']['id']);
    } elseif ($details['original'] !== null && $item['range']['completeness'] === 'complete') {
        $notes = vz2_plays_notes($db, $details['original']['id'], $item['range']);
    }
    return ['item'=>$item, 'files'=>vz2_plays_public_files([$item], $files), 'detail'=>['recordings'=>$details,'notes'=>$notes]];
}

function vz2_plays_notes(mysqli $db, int $recordingId, ?array $range = null): array {
    $bounds = $range === null ? '' : ' AND time_ms>=? AND time_ms<?';
    $params = $range === null ? [$recordingId] : [$recordingId, $range['start_ms'], $range['end_ms']];
    $notes = vz2_rows($db, "SELECT id,time_ms,body,note_text FROM vz2_timestamps
        WHERE recording_id=? AND kind='note'$bounds ORDER BY time_ms,id", $params);
    foreach ($notes as &$note) {
        $note['id'] = (int)$note['id'];
        $note['time_ms'] = (int)$note['time_ms'];
    }
    unset($note);
    return $notes;
}

function vz2_plays_read(mysqli $db, string $context, ?array $identity, bool $canEditPlaylist): array {
    $root = vz2_root();
    $db->begin_transaction(MYSQLI_TRANS_START_READ_ONLY | MYSQLI_TRANS_START_WITH_CONSISTENT_SNAPSHOT);
    try {
        $result = $identity === null ? vz2_plays_list($db, $context, $canEditPlaylist, $root)
            : vz2_plays_detail($db, $identity, $context, $canEditPlaylist, $root);
        $db->commit();
        return ['version'=>1, 'context'=>$context] + $result;
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}
