<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_catalog.php';

function vz2_best_takes_read(mysqli $db, ?int $songId): array {
    $songs = vz2_rows($db, "SELECT c.id,c.title FROM vz2_collections c
        WHERE c.kind='song' AND c.lifecycle='active'
        AND EXISTS (SELECT 1 FROM vz2_rehearsal_plays p WHERE p.song_collection_id=c.id)
        ORDER BY c.sort_order,c.id");
    foreach ($songs as &$song) $song['id'] = (int)$song['id'];
    unset($song);
    $songId ??= $songs[0]['id'] ?? null;
    $canEdit = defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true && !empty($_SESSION['user_id'])
        && ($_SESSION['role'] ?? '') !== 'host' && (auth_is_admin() || ma_pravo('reorder'));
    $result = ['songs'=>$songs, 'song_id'=>$songId, 'can_edit'=>$canEdit, 'plays'=>[], 'play_ids'=>[], 'revision'=>1];
    if ($songId === null) return $result;
    if (!in_array($songId, array_column($songs, 'id'), true)) throw new Vz2Error('Skladba nemá žádná dostupná zahrání v Historii.', 404);

    $ranking = vz2_rows($db, 'SELECT l.revision,p.id play_id FROM vz2_best_take_lists l
        LEFT JOIN vz2_best_take_items i ON i.list_id=l.id
        LEFT JOIN vz2_rehearsal_plays p ON p.id=i.play_id AND p.song_collection_id=l.song_collection_id
        WHERE l.song_collection_id=? AND l.owner_key=0 ORDER BY i.position', [$songId]);
    if ($ranking) {
        $result['revision'] = (int)$ranking[0]['revision'];
        $result['play_ids'] = array_values(array_map('intval', array_filter(array_column($ranking, 'play_id'))));
    }

    $plays = vz2_rows($db, 'SELECT p.id,p.source_recording_id,p.clip_recording_id,
        COALESCE(h.title,p.rehearsal_title_snapshot) rehearsal_title,st.body start_body,st.time_ms start_ms,et.time_ms end_ms
        FROM vz2_rehearsal_plays p
        JOIN vz2_collections h ON h.id=p.rehearsal_collection_id
        LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id
        LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id
        WHERE p.song_collection_id=? ORDER BY h.sort_order,h.id,st.time_ms,p.id', [$songId]);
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
        $result['plays'][] = [
            'id'=>(int)$play['id'], 'rehearsal_title'=>$play['rehearsal_title'],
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
        $audio['mix'] = ['id'=>(int)$recording['id'], 'name'=>$audio['file_name'],
            'metadataUrl'=>'php/ajax/vz2.php?action=mixer&id='.$recording['id']];
        $audio['mixer_url'] = 'index.php?'.http_build_query(['v'=>2, 'collection_id'=>$recording['collection_id'],
            'recording_id'=>$recording['id'], 'view'=>'mixer', 'time_ms'=>$start]);
    } else {
        $audio['file'] = $files[0];
    }
    return $audio;
}

function vz2_best_takes_save(array $in): array {
    return vz2_write(function (mysqli $db) use ($in): array {
        vz2_permission('reorder');
        $songId = vz2_id($in['song_id'] ?? null);
        $song = vz2_collection($db, $songId);
        if ($song['kind'] !== 'song') throw new Vz2Error('Vyberte skladbu.');
        vz2_active($song);
        $playIds = $in['play_ids'] ?? null;
        if (!is_array($playIds) || !array_is_list($playIds)) throw new Vz2Error('Neplatný seznam zahrání.');
        $playIds = array_map('vz2_id', $playIds);
        if (count($playIds) !== count(array_unique($playIds))) throw new Vz2Error('Každé zahrání smí být ve výběru jednou.');

        $lists = vz2_rows($db, 'SELECT id,revision FROM vz2_best_take_lists WHERE song_collection_id=? AND owner_key=0 FOR UPDATE', [$songId]);
        $list = $lists[0] ?? ['id'=>null, 'revision'=>1];
        if ((int)$list['revision'] !== vz2_id($in['revision'] ?? null)) {
            throw new Vz2Error('Pořadí mezitím někdo upravil. Obnovte seznam a zkuste to znovu.', 409);
        }
        $valid = array_map('intval', array_column(vz2_rows($db, 'SELECT id FROM vz2_rehearsal_plays WHERE song_collection_id=?', [$songId]), 'id'));
        if (array_diff($playIds, $valid)) throw new Vz2Error('Některé zahrání už ke skladbě nepatří. Obnovte seznam.', 409);

        $revision = (int)$list['revision'] + 1;
        $actor = vz2_actor();
        if ($list['id'] === null) {
            vz2_query($db, 'INSERT INTO vz2_best_take_lists(song_collection_id,revision,updated_by,updated_at)
                VALUES (?,?,?,UTC_TIMESTAMP())', [$songId, $revision, $actor]);
            $listId = (int)$db->insert_id;
        } else {
            $listId = (int)$list['id'];
            vz2_query($db, 'UPDATE vz2_best_take_lists SET revision=?,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [$revision, $actor, $listId]);
            vz2_query($db, 'DELETE FROM vz2_best_take_items WHERE list_id=?', [$listId]);
        }
        foreach ($playIds as $index => $playId) {
            vz2_query($db, 'INSERT INTO vz2_best_take_items(list_id,play_id,position) VALUES (?,?,?)', [$listId, $playId, $index + 1]);
        }
        vz2_log($db, 'best_takes.saved', 'collection', $songId, $song['title'], 'Vybraná zahrání: '.count($playIds));
        return ['revision'=>$revision, 'play_ids'=>$playIds];
    });
}
