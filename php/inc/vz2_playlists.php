<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_play_sources.php';

function vz2_playlists_can_edit(): bool {
    return defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true
        && !empty($_SESSION['user_id']) && (auth_is_admin()
            || (($_SESSION['role'] ?? '') === 'muzikant' && ma_pravo('reorder')));
}

// Resolve whole recordings and matrix plays through the same public source contract.
function vz2_playlist_sources(mysqli $db): array {
    $recordings = vz2_rows($db, "SELECT r.id,r.title,r.lifecycle,c.id collection_id,c.title source,c.kind collection_kind,c.lifecycle collection_lifecycle
        FROM vz2_recordings r JOIN vz2_collections c ON c.id=r.collection_id
        WHERE r.kind='single' ORDER BY ".vz2_collection_order('c').",r.sort_order,r.id");
    $files = vz2_rows($db, "SELECT f.* FROM vz2_audio_files f JOIN vz2_recordings r ON r.id=f.recording_id
        WHERE r.kind='single' ORDER BY f.sort_order,f.id");
    $byRecording = [];
    foreach ($files as $file) {
        $public = vz2_file_public($file, 'audio');
        if (!isset($byRecording[$file['recording_id']]) || (!$byRecording[$file['recording_id']]['url'] && $public['url'])) {
            $byRecording[$file['recording_id']] = $public;
        }
    }
    $result = [];
    foreach ($recordings as $r) {
        $file = $byRecording[$r['id']] ?? null;
        $available = $r['lifecycle'] === 'active' && $r['collection_lifecycle'] === 'active' && !empty($file['url']);
        $result[(int)$r['id']] = ['recording_id'=>(int)$r['id'],
            'title'=>$r['title'] ?: ($file['display_name'] ?? 'Nahrávka'), 'source'=>$r['source'],
            'group_id'=>$r['collection_kind'].':'.$r['collection_id'], 'group_kind'=>$r['collection_kind'],
            'song_title'=>$r['collection_kind'] === 'song' ? $r['source'] : null,
            'item_kind'=>'recording', 'play_id'=>null, 'playback_kind'=>'file',
            'start_ms'=>0, 'end_ms'=>null, 'file_name'=>$file['display_name'] ?? '',
            'status'=>$available ? 'available' : (($file['state'] ?? 'deleted') === 'deleted' ? 'deleted' : 'unavailable'),
            'available'=>$available, 'file'=>$available ? $file : null,
            'duration_ms'=>$available ? $file['duration_ms'] : null];
    }
    return $result;
}

function vz2_playlist_plays(mysqli $db): array {
    $recordings = [];
    foreach (vz2_rows($db, "SELECT r.*,c.lifecycle collection_state,c.kind collection_kind FROM vz2_recordings r
        JOIN vz2_collections c ON c.id=r.collection_id") as $r) $recordings[$r['id']] = $r + ['files'=>[]];
    $files = [];
    foreach (vz2_rows($db, 'SELECT * FROM vz2_audio_files ORDER BY sort_order,id') as $f) {
        $id = (int)$f['recording_id'];
        $file = vz2_file_public($f, 'audio');
        $recordings[$id]['files'][] = $file;
        if (!isset($files[$id]['url']) && ($file['url'] !== null || !isset($files[$id]))) $files[$id] = $file;
    }
    $plays = vz2_rows($db, 'SELECT p.*,s.title song_title,h.title rehearsal_title,
        st.time_ms start_ms,et.time_ms end_ms,st.body label FROM vz2_rehearsal_plays p
        LEFT JOIN vz2_collections s ON s.id=p.song_collection_id
        LEFT JOIN vz2_collections h ON h.id=p.rehearsal_collection_id
        LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id
        LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id ORDER BY h.sort_order DESC,h.id DESC,p.id');
    $result = [];
    foreach ($plays as $p) {
        $source = $recordings[$p['source_recording_id']] ?? null;
        $clip = $recordings[$p['clip_recording_id']] ?? null;
        $candidates = [
            'original'=>vz2_play_source($source, $files, vz2_play_int($p['start_ms']), vz2_play_int($p['end_ms']), true),
            'clip'=>vz2_play_source($clip, $files, 0, null, false),
        ];
        $key = vz2_play_resolve($candidates, 'playlists', true, false)['actions']['add_to_playlist']['source'];
        $selected = $candidates[$key] ?? null;
        $recordingId = $selected['recording_id'] ?? null;
        $chosen = $files[$recordingId] ?? null;
        $kind = $key === 'original' || (!$key && !$clip) ? 'segment' : 'clip';
        $start = $selected['start_ms'] ?? 0;
        $end = $selected['end_ms'] ?? null;
        $deleted = true;
        foreach ([$source,$clip] as $r) if ($r) foreach ($r['files'] as $f) if ($f['state'] !== 'deleted') $deleted = false;
        $label = trim($p['label'] ?? '');
        $name = $p['song_title'] ?? $p['song_title_snapshot'];
        if ($name === null) {
            $name = $label !== '' && $label !== '↑' ? $label : 'Nepřiřazená nahrávka';
        } elseif ($label !== '' && $label !== '↑' && $label !== $name) {
            $name .= ' · '.$label;
        }
        $result['play:'.$p['id']] = ['item_kind'=>'play', 'play_id'=>(int)$p['id'], 'recording_id'=>$recordingId,
            'group_id'=>'rehearsal:'.($p['rehearsal_collection_id'] ?? $p['rehearsal_title_snapshot']), 'group_kind'=>'rehearsal',
            'song_title'=>$p['song_title'] ?? $p['song_title_snapshot'],
            'title'=>iconv_substr($name, 0, 500, 'UTF-8'), 'source'=>$p['rehearsal_title'] ?? $p['rehearsal_title_snapshot'],
            'file_name'=>$chosen['display_name'] ?? ($clip['files'][0]['display_name'] ?? $source['files'][0]['display_name'] ?? ''),
            'playback_kind'=>$kind, 'start_ms'=>$start, 'end_ms'=>$end,
            'available'=>$chosen !== null, 'status'=>$chosen ? 'available' : ($deleted ? 'deleted' : 'unavailable'),
            'file'=>$chosen, 'duration_ms'=>$chosen ? ($end === null ? $chosen['duration_ms'] : $end-$start) : null];
    }
    return $result;
}

function vz2_playlist_all_sources(mysqli $db): array {
    return vz2_playlist_sources($db) + vz2_playlist_plays($db);
}

function vz2_playlist_source_key(array $item): string {
    return ($item['item_kind'] ?? 'recording') === 'play' ? 'play:'.($item['play_id'] ?? '') : (string)($item['recording_id'] ?? '');
}

function vz2_playlist_read(mysqli $db, int $id, ?array $sources = null): array {
    $playlist = vz2_one($db, 'SELECT p.*,u.name author,e.name editor FROM vz2_playlists p
        JOIN users u ON u.id=p.created_by JOIN users e ON e.id=p.updated_by WHERE p.id=?', [$id]);
    foreach (['id','revision','created_by','updated_by'] as $key) $playlist[$key] = (int)$playlist[$key];
    $sources ??= vz2_playlist_all_sources($db);
    $playlist['items'] = [];
    foreach (vz2_rows($db, 'SELECT id,position,recording_id,item_kind,play_id,title_snapshot,source_snapshot,file_name_snapshot FROM vz2_playlist_items WHERE playlist_id=? ORDER BY position,id', [$id]) as $item) {
        $source = $sources[vz2_playlist_source_key($item)] ?? ['item_kind'=>$item['item_kind'], 'play_id'=>$item['play_id'] === null ? null : (int)$item['play_id'],
            'file_name'=>$item['file_name_snapshot'], 'status'=>'deleted', 'playback_kind'=>$item['item_kind'] === 'play' ? 'segment' : 'file',
            'start_ms'=>0, 'end_ms'=>null, 'recording_id'=>$item['recording_id'] === null ? null : (int)$item['recording_id'],
            'title'=>$item['title_snapshot'], 'source'=>$item['source_snapshot'], 'available'=>false, 'file'=>null, 'duration_ms'=>null];
        $playlist['items'][] = ['id'=>(int)$item['id'], 'position'=>(int)$item['position']] + $source;
    }
    return $playlist;
}

function vz2_playlists_read(array $query): array {
    $db = vz2_db();
    $db->begin_transaction(MYSQLI_TRANS_START_READ_ONLY);
    try {
        $result = ['can_edit'=>vz2_playlists_can_edit()];
        if (($query['view'] ?? '') === 'source') {
            $type = $query['type'] ?? 'recording';
            if (!in_array($type, ['recording','play'], true)) throw new Vz2Error('Neplatný typ položky.');
            $sources = $type === 'play' ? vz2_playlist_plays($db) : vz2_playlist_sources($db);
            $key = ($type === 'play' ? 'play:' : '').vz2_id($query['id'] ?? null);
            $result['recording'] = $sources[$key] ?? null;
        } elseif (($query['view'] ?? '') === 'sources') {
            $result['recordings'] = array_values(array_filter(vz2_playlist_all_sources($db), fn($r) => $r['available']));
        } elseif (isset($query['id'])) {
            $result['playlist'] = vz2_playlist_read($db, vz2_id($query['id']));
        } else {
            $result['playlists'] = vz2_rows($db, 'SELECT p.id,p.title,p.description,p.revision,p.updated_at,u.name author,
                (SELECT COUNT(*) FROM vz2_playlist_items i WHERE i.playlist_id=p.id) item_count
                FROM vz2_playlists p JOIN users u ON u.id=p.created_by ORDER BY p.updated_at DESC,p.id DESC');
            foreach ($result['playlists'] as &$row) foreach (['id','revision','item_count'] as $key) $row[$key] = (int)$row[$key];
            unset($row);
        }
        $db->commit();
        return $result;
    } catch (Throwable $e) { $db->rollback(); throw $e; }
}

function vz2_playlists_write(array $in): array {
    return vz2_write(function (mysqli $db) use ($in): array {
        vz2_permission('reorder');
        if (!vz2_playlists_can_edit()) throw new Vz2Error('Playlisty nemáte právo upravovat.', 403);
        $action = $in['action'] ?? '';
        if (!in_array($action, ['create','save','delete'], true)) throw new Vz2Error('Neznámá operace playlistu.');
        $id = $action === 'create' ? null : vz2_id($in['id'] ?? null);
        $existing = [];
        if ($id !== null) {
            $playlist = vz2_one($db, 'SELECT * FROM vz2_playlists WHERE id=? FOR UPDATE', [$id]);
            vz2_revision($playlist, $in['revision'] ?? null);
            $existing = array_column(vz2_rows($db, 'SELECT * FROM vz2_playlist_items WHERE playlist_id=? ORDER BY position', [$id]), null, 'id');
        }
        if ($action === 'delete') {
            vz2_query($db, 'DELETE FROM vz2_playlists WHERE id=?', [$id]);
            vz2_log($db, 'playlist.deleted', 'playlist', $id, $playlist['title']);
            return ['id'=>$id];
        }
        $title = vz2_text($in['title'] ?? null);
        $description = vz2_text($in['description'] ?? '', 4000, true);
        if ($action === 'save' && !array_key_exists('items', $in)) throw new Vz2Error('Chybí položky playlistu.');
        $items = $in['items'] ?? [];
        if (!is_array($items) || !array_is_list($items) || count($items) > 500) throw new Vz2Error('Playlist může mít nejvýše 500 položek.');
        $sources = vz2_playlist_all_sources($db);
        $validated = []; $seen = [];
        foreach ($items as $item) {
            if (!is_array($item)) throw new Vz2Error('Neplatná položka playlistu.');
            if (isset($item['id'])) {
                $itemId = vz2_id($item['id']);
                if (!isset($existing[$itemId]) || isset($seen[$itemId])) throw new Vz2Error('Položka nepatří do playlistu nebo je uvedena vícekrát.', 409);
                $seen[$itemId] = true;
                $validated[] = $existing[$itemId]; // Identity is immutable; retain unavailable entries.
            } else {
                $isPlay = isset($item['play_id']);
                if ($isPlay && isset($item['recording_id'])) throw new Vz2Error('Vyberte nahrávku nebo pokus, ne oba zdroje.');
                $target = vz2_id($item[$isPlay ? 'play_id' : 'recording_id'] ?? null);
                $source = $sources[($isPlay ? 'play:' : '').$target] ?? null;
                if (!$source || !$source['available']) throw new Vz2Error('Přidat lze pouze dostupnou jednostopou nahrávku nebo pokus.', 422);
                $validated[] = ['id'=>null, 'recording_id'=>$isPlay ? null : $target, 'play_id'=>$isPlay ? $target : null,
                    'item_kind'=>$isPlay ? 'play' : 'recording', 'file_name_snapshot'=>$source['file_name'],
                    'title_snapshot'=>$source['title'], 'source_snapshot'=>$source['source']];
            }
        }
        if ($id === null) {
            vz2_query($db, 'INSERT INTO vz2_playlists(title,description,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())', [$title,$description,vz2_actor(),vz2_actor()]);
            $id = (int)$db->insert_id;
        } else {
            vz2_query($db, 'UPDATE vz2_playlists SET title=?,description=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [$title,$description,vz2_actor(),$id]);
        }
        foreach ($existing as $itemId => $old) if (!isset($seen[$itemId])) vz2_query($db, 'DELETE FROM vz2_playlist_items WHERE id=?', [$itemId]);
        foreach ($validated as $position => $item) {
            if ($item['id'] !== null) vz2_query($db, 'UPDATE vz2_playlist_items SET position=? WHERE id=?', [$position,$item['id']]);
            else vz2_query($db, 'INSERT INTO vz2_playlist_items(playlist_id,recording_id,title_snapshot,source_snapshot,position,item_kind,play_id,file_name_snapshot) VALUES (?,?,?,?,?,?,?,?)', [$id,$item['recording_id'],$item['title_snapshot'],$item['source_snapshot'],$position,$item['item_kind'],$item['play_id'],$item['file_name_snapshot']]);
        }
        vz2_log($db, 'playlist.'.$action, 'playlist', $id, $title, 'Počet položek: '.count($items),
            changes:isset($playlist) ? vz2_changes($playlist+['items'=>array_column($existing,'id')],
                ['title'=>$title,'description'=>$description,'items'=>array_column($validated,'id')]) : null);
        return ['playlist'=>vz2_playlist_read($db, $id, $sources), 'can_edit'=>true];
    });
}
