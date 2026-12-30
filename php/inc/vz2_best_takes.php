<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_catalog.php';

function vz2_best_take_songs(mysqli $db): array {
    $songs = vz2_rows($db, "SELECT c.id,c.title FROM vz2_collections c
        WHERE c.kind='song' AND c.lifecycle='active'
        ORDER BY c.sort_order,c.id");
    foreach ($songs as &$song) $song['id'] = (int)$song['id'];
    return $songs;
}

function vz2_best_take_owners(mysqli $db): array {
    $users = vz2_rows($db, "SELECT id,name FROM users WHERE active=1 AND role='muzikant' ORDER BY name,id");
    foreach ($users as &$user) $user['id'] = (int)$user['id'];
    return $users;
}

function vz2_best_take_viewer(): ?int {
    return ($_SESSION['role'] ?? '') === 'muzikant' ? vz2_actor() : null;
}

function vz2_best_takes_overview(mysqli $db): array {
    $counted = vz2_counted_play_sql();
    $winners = vz2_rows($db, "SELECT ranked.song_id,ranked.owner_id,ranked.owner_name,ranked.play_id FROM (
        SELECT l.song_collection_id song_id,l.owner_user_id owner_id,u.name owner_name,p.id play_id,
            ROW_NUMBER() OVER (PARTITION BY l.id ORDER BY i.position) rank_number
        FROM vz2_best_take_lists l JOIN vz2_collections c ON c.id=l.song_collection_id
        JOIN vz2_best_take_items i ON i.list_id=l.id
        JOIN vz2_rehearsal_plays p ON p.id=i.play_id AND p.song_collection_id=l.song_collection_id AND $counted
        LEFT JOIN users u ON u.id=l.owner_user_id
        WHERE c.kind='song' AND c.lifecycle='active' AND (l.owner_user_id IS NULL OR (u.active=1 AND u.role='muzikant'))
    ) ranked WHERE ranked.rank_number=1 ORDER BY ranked.owner_name,ranked.owner_id,ranked.song_id");
    foreach ($winners as &$winner) {
        $winner['song_id'] = (int)$winner['song_id'];
        $winner['owner_id'] = $winner['owner_id'] === null ? null : (int)$winner['owner_id'];
        $winner['play_id'] = (int)$winner['play_id'];
    }
    unset($winner);
    $ids = array_values(array_unique(array_column($winners, 'play_id')));
    $viewerId = vz2_best_take_viewer();
    $songs = array_column(vz2_best_take_songs($db), null, 'id');
    $catalogIds = array_keys($songs);
    $owners = array_column(vz2_best_take_owners($db), null, 'id');
    $orders = array_column(vz2_rows($db, "SELECT o.user_id,o.song_ids,o.revision FROM vz2_best_take_song_orders o
        JOIN users u ON u.id=o.user_id WHERE u.active=1 AND u.role='muzikant'"), null, 'user_id');
    foreach ($owners as $id => &$owner) {
        $stored = json_decode($orders[$id]['song_ids'] ?? '[]', true, 32, JSON_THROW_ON_ERROR);
        $owner['song_ids'] = array_values(array_merge(array_intersect($stored, $catalogIds), array_diff($catalogIds, $stored)));
    }
    unset($owner);
    $preferred = $owners[$viewerId ?? 0]['song_ids'] ?? $catalogIds;
    return ['songs'=>array_map(static fn($id) => $songs[$id], $preferred), 'catalog_song_ids'=>$catalogIds,
        'owners'=>array_values($owners), 'viewer_id'=>$viewerId,
        'winners'=>$winners, 'plays'=>vz2_best_take_plays($db, null, $ids),
        'can_order'=>$viewerId !== null && defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true,
        'song_order_revision'=>(int)($orders[$viewerId ?? 0]['revision'] ?? 1)];
}

function vz2_best_takes_read(mysqli $db, ?int $songId): array {
    $songs = vz2_best_take_songs($db);
    $songId ??= $songs[0]['id'] ?? null;
    $viewerId = vz2_best_take_viewer();
    $canEdit = defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true && $viewerId !== null && ma_pravo('reorder');
    $result = ['songs'=>$songs, 'song_id'=>$songId, 'can_edit'=>$canEdit, 'viewer_id'=>$viewerId,
        'plays'=>[], 'play_ids'=>[], 'revision'=>1, 'lists'=>[]];
    if ($songId === null) return $result;
    if (!in_array($songId, array_column($songs, 'id'), true)) throw new Vz2Error('Skladba není dostupná.', 404);

    $counted = vz2_counted_play_sql();
    $ranking = vz2_rows($db, "SELECT l.owner_key,l.revision,p.id play_id FROM vz2_best_take_lists l
        LEFT JOIN vz2_best_take_items i ON i.list_id=l.id
        LEFT JOIN vz2_rehearsal_plays p ON p.id=i.play_id AND p.song_collection_id=l.song_collection_id AND $counted
        WHERE l.song_collection_id=? ORDER BY l.owner_key,i.position", [$songId]);
    $lists = [0=>['owner_id'=>null, 'owner_name'=>null, 'revision'=>1, 'play_ids'=>[]]];
    if ($viewerId !== null) {
        $lists[$viewerId] = ['owner_id'=>$viewerId, 'owner_name'=>$_SESSION['user_name'], 'revision'=>1, 'play_ids'=>[]];
    }
    foreach (vz2_best_take_owners($db) as $user) {
        $lists[$user['id']] ??= ['owner_id'=>$user['id'], 'owner_name'=>$user['name'], 'revision'=>1, 'play_ids'=>[]];
    }
    foreach ($ranking as $item) {
        $owner = (int)$item['owner_key'];
        if (!isset($lists[$owner])) continue;
        $lists[$owner]['revision'] = (int)$item['revision'];
        if ($item['play_id'] !== null) $lists[$owner]['play_ids'][] = (int)$item['play_id'];
    }
    $result['lists'] = array_values($lists);
    $result['revision'] = $lists[0]['revision'];
    $result['play_ids'] = $lists[0]['play_ids'];
    $result['plays'] = vz2_best_take_plays($db, $songId);
    return $result;
}

function vz2_best_take_save_song_order(array $in): array {
    return vz2_write(function (mysqli $db) use ($in): array {
        $userId = vz2_best_take_viewer();
        if ($userId === null) throw new Vz2Error('Osobní pořadí ukládají pouze muzikanti.', 403);
        $ids = $in['song_ids'] ?? null;
        if (!is_array($ids) || !array_is_list($ids)) throw new Vz2Error('Neplatné pořadí skladeb.');
        $ids = array_map('vz2_id', $ids);
        if (count($ids) !== count(array_unique($ids))) throw new Vz2Error('Každá skladba smí být v pořadí jednou.');
        $existing = vz2_rows($db, 'SELECT revision FROM vz2_best_take_song_orders WHERE user_id=? FOR UPDATE', [$userId]);
        $revision = (int)($existing[0]['revision'] ?? 1);
        $valid = array_column(vz2_best_take_songs($db), 'id');
        if ($revision !== vz2_id($in['revision'] ?? null) || count($ids) !== count($valid) || array_diff($ids, $valid)) {
            throw new Vz2Error('Pořadí nebo seznam skladeb se mezitím změnily. Obnovte přehled.', 409);
        }
        ++$revision;
        vz2_query($db, 'INSERT INTO vz2_best_take_song_orders(user_id,song_ids,revision,updated_at) VALUES (?,?,?,UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE song_ids=VALUES(song_ids),revision=VALUES(revision),updated_at=VALUES(updated_at)',
            [$userId, json_encode($ids, JSON_THROW_ON_ERROR), $revision]);
        return ['song_order_revision'=>$revision];
    });
}

function vz2_best_take_plays(mysqli $db, ?int $songId, array $ids = []): array {
    if ($songId === null && !$ids) return [];
    $filter = $songId !== null ? 'p.song_collection_id=?' : 'p.id IN ('.implode(',', array_fill(0, count($ids), '?')).')';
    $counted = vz2_counted_play_sql();
    $countedEarlier = vz2_counted_play_sql('earlier');
    $plays = vz2_rows($db, "SELECT p.id,p.source_recording_id,p.clip_recording_id,
        COALESCE(h.title,p.rehearsal_title_snapshot) rehearsal_title,st.body start_body,st.time_ms start_ms,et.time_ms end_ms,
        CASE WHEN p.source_recording_id IS NOT NULL THEN (
            SELECT COUNT(*) + 1 FROM vz2_rehearsal_plays earlier
            JOIN vz2_recordings earlier_recording ON earlier_recording.id=earlier.source_recording_id
            JOIN vz2_timestamps earlier_start ON earlier_start.id=earlier.start_timestamp_id
            WHERE earlier.song_collection_id=p.song_collection_id AND earlier.rehearsal_collection_id=p.rehearsal_collection_id
                AND $countedEarlier
                AND (earlier_recording.sort_order,earlier_recording.id,earlier_start.time_ms,earlier.id) < (r.sort_order,r.id,st.time_ms,p.id)
        ) END attempt_number
        FROM vz2_rehearsal_plays p
        JOIN vz2_collections h ON h.id=p.rehearsal_collection_id
        LEFT JOIN vz2_recordings r ON r.id=p.source_recording_id
        LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id
        LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id
        WHERE $filter AND $counted ORDER BY h.sort_order DESC,h.id DESC,r.sort_order,r.id,st.time_ms,p.id", $songId !== null ? [$songId] : $ids);
    $recordingIds = array_values(array_unique(array_filter(array_merge(
        array_column($plays, 'source_recording_id'), array_column($plays, 'clip_recording_id')
    ))));
    $recordings = [];
    if ($recordingIds) {
        vz2_root();
        $placeholders = implode(',', array_fill(0, count($recordingIds), '?'));
        $rows = vz2_rows($db, "SELECT id,collection_id,kind,title,duration_ms,lifecycle FROM vz2_recordings
            WHERE id IN ($placeholders)", $recordingIds);
        foreach ($rows as $recording) $recordings[$recording['id']] = $recording + ['files'=>[]];
        foreach (vz2_rows($db, "SELECT * FROM vz2_audio_files WHERE recording_id IN ($placeholders)
            ORDER BY recording_id,sort_order,id", $recordingIds) as $file) {
            $recordings[$file['recording_id']]['files'][] = vz2_file_public($file, 'audio');
        }
    }

    $result = [];
    foreach ($plays as $play) {
        $source = $recordings[$play['source_recording_id']] ?? null;
        $clip = $recordings[$play['clip_recording_id']] ?? null;
        $original = $source ?? $clip;
        $start = (int)$play['start_ms'];
        $end = (int)$play['end_ms'];
        $hasRange = $source && $end > $start && ($source['duration_ms'] === null || $start < (int)$source['duration_ms']);
        $audio = vz2_best_take_audio($clip) ?? ($hasRange ? vz2_best_take_audio($source, $start, $end) : null);
        $label = trim($play['start_body'] ?? '');
        if ($label === '↑') $label = '';
        $result[] = [
            'id'=>(int)$play['id'], 'rehearsal_title'=>$play['rehearsal_title'],
            'attempt_number'=>$play['attempt_number'] === null ? null : (int)$play['attempt_number'],
            'file_name'=>$audio['file_name'] ?? vz2_best_take_filename($original),
            'label'=>$label ?: (trim($clip['title'] ?? '') ?: trim($source['title'] ?? '')),
            'audio'=>$audio,
        ];
    }
    return $result;
}

function vz2_best_take_filename(?array $recording): string {
    return implode(', ', array_column($recording['files'] ?? [], 'original_name')) ?: ($recording['title'] ?? '');
}

function vz2_best_take_audio(?array $recording, int $start = 0, ?int $end = null): ?array {
    if (!$recording || $recording['lifecycle'] !== 'active') return null;
    $files = array_values(array_filter($recording['files'], static fn($file) => $file['url'] !== null));
    if (!$files) return null;
    $audio = ['file_name'=>vz2_best_take_filename($recording), 'start_ms'=>$start, 'end_ms'=>$end];
    if ($recording['kind'] === 'multitrack') {
        $audio['files'] = $files;
        $audio['mix'] = ['id'=>(int)$recording['id'], 'name'=>$audio['file_name'],
            'metadataUrl'=>'php/ajax/vz2.php?action=mixer&id='.$recording['id']];
        require_once __DIR__.'/vz2_share.php';
        $audio['mixer_url'] = 'index.php?'.http_build_query(['v'=>2, 'share_v'=>1, 'target'=>'mixer',
            'dataset'=>vz2_share_dataset(), 'recording_id'=>$recording['id'], 'view'=>'mixer',
            'manifest_sha256'=>vz2_share_manifest($recording['files']), 'time_ms'=>$start]);
    } else {
        $audio['file'] = $files[0];
    }
    return $audio;
}

function vz2_best_takes_save(array $in): array {
    return vz2_write(function (mysqli $db) use ($in): array {
        vz2_permission('reorder');
        $actor = vz2_best_take_viewer();
        if ($actor === null) throw new Vz2Error('Výběry nahrávek upravují pouze muzikanti.', 403);
        $ownerId = isset($in['owner_id']) ? vz2_id($in['owner_id']) : null;
        if ($ownerId !== null && $ownerId !== $actor) throw new Vz2Error('Upravit můžete jen svůj osobní výběr.', 403);
        $songId = vz2_id($in['song_id'] ?? null);
        $song = vz2_collection($db, $songId);
        if ($song['kind'] !== 'song') throw new Vz2Error('Vyberte skladbu.');
        vz2_active($song);
        $playIds = $in['play_ids'] ?? null;
        if (!is_array($playIds) || !array_is_list($playIds)) throw new Vz2Error('Neplatný seznam nahrávek.');
        $playIds = array_map('vz2_id', $playIds);
        if (count($playIds) !== count(array_unique($playIds))) throw new Vz2Error('Každá nahrávka smí být ve výběru jednou.');

        $lists = vz2_rows($db, 'SELECT id,revision FROM vz2_best_take_lists WHERE song_collection_id=? AND owner_key=? FOR UPDATE', [$songId, $ownerId ?? 0]);
        $list = $lists[0] ?? ['id'=>null, 'revision'=>1];
        if ((int)$list['revision'] !== vz2_id($in['revision'] ?? null)) {
            throw new Vz2Error('Pořadí mezitím někdo upravil. Obnovte seznam a zkuste to znovu.', 409);
        }
        $counted = vz2_counted_play_sql();
        $valid = array_map('intval', array_column(vz2_rows($db,
            "SELECT p.id FROM vz2_rehearsal_plays p WHERE p.song_collection_id=? AND $counted", [$songId]), 'id'));
        if (array_diff($playIds, $valid)) throw new Vz2Error('Některá nahrávka už ke skladbě nepatří. Obnovte seznam.', 409);

        $revision = (int)$list['revision'] + 1;
        $previous=array_column(vz2_rows($db,"SELECT i.play_id FROM vz2_best_take_items i JOIN vz2_rehearsal_plays p ON p.id=i.play_id
            WHERE i.list_id=? AND p.song_collection_id=? AND $counted ORDER BY i.position",[$list['id'],$songId]),'play_id');
        $reservedPositions = [];
        if ($list['id'] === null) {
            vz2_query($db, 'INSERT INTO vz2_best_take_lists(song_collection_id,owner_user_id,revision,updated_by,updated_at)
                VALUES (?,?,?,?,UTC_TIMESTAMP())', [$songId, $ownerId, $revision, $actor]);
            $listId = (int)$db->insert_id;
        } else {
            $listId = (int)$list['id'];
            vz2_query($db, 'UPDATE vz2_best_take_lists SET revision=?,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [$revision, $actor, $listId]);
            $reservedPositions = array_flip(array_column(vz2_rows($db, "SELECT i.position
                FROM vz2_best_take_items i JOIN vz2_rehearsal_plays p ON p.id=i.play_id
                WHERE i.list_id=? AND NOT (p.song_collection_id <=> ? AND $counted)", [$listId,$songId]), 'position'));
            vz2_query($db, "DELETE i FROM vz2_best_take_items i JOIN vz2_rehearsal_plays p ON p.id=i.play_id
                WHERE i.list_id=? AND p.song_collection_id=? AND $counted", [$listId,$songId]);
        }
        $position = 1;
        foreach ($playIds as $playId) {
            while (isset($reservedPositions[$position])) ++$position;
            vz2_query($db, 'INSERT INTO vz2_best_take_items(list_id,play_id,position) VALUES (?,?,?)', [$listId,$playId,$position]);
            ++$position;
        }
        vz2_log($db, 'best_takes.saved', 'collection', $songId, $song['title'],
            ($ownerId === null ? 'Sdílený výběr' : 'Osobní výběr').' · Vybrané nahrávky: '.count($playIds), changes:$previous===$playIds?[]:['items']);
        return ['revision'=>$revision, 'play_ids'=>$playIds];
    });
}
