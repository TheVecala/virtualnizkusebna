<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_catalog.php';

function vz2_playlists_can_edit(): bool {
    return defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true
        && !empty($_SESSION['user_id']) && (auth_is_admin()
            || (($_SESSION['role'] ?? '') === 'muzikant' && ma_pravo('reorder')));
}

// A reusable catalog of playable single recordings; no timestamp/history payload.
function vz2_playlist_sources(mysqli $db): array {
    $recordings = vz2_rows($db, "SELECT r.id,r.title,r.lifecycle,c.title source,c.lifecycle collection_lifecycle
        FROM vz2_recordings r JOIN vz2_collections c ON c.id=r.collection_id
        WHERE r.kind='single' ORDER BY c.kind,c.sort_order,r.sort_order,r.id");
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
            'available'=>$available, 'file'=>$available ? $file : null,
            'duration_ms'=>$available ? $file['duration_ms'] : null];
    }
    return $result;
}

function vz2_playlist_read(mysqli $db, int $id, ?array $sources = null): array {
    $playlist = vz2_one($db, 'SELECT p.*,u.name author,e.name editor FROM vz2_playlists p
        JOIN users u ON u.id=p.created_by JOIN users e ON e.id=p.updated_by WHERE p.id=?', [$id]);
    foreach (['id','revision','created_by','updated_by'] as $key) $playlist[$key] = (int)$playlist[$key];
    $sources ??= vz2_playlist_sources($db);
    $playlist['items'] = [];
    foreach (vz2_rows($db, 'SELECT * FROM vz2_playlist_items WHERE playlist_id=? ORDER BY position,id', [$id]) as $item) {
        $source = $sources[$item['recording_id']] ?? ['recording_id'=>$item['recording_id'] === null ? null : (int)$item['recording_id'],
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
            $sources = vz2_playlist_sources($db);
            $result['recording'] = $sources[vz2_id($query['id'] ?? null)] ?? null;
        } elseif (($query['view'] ?? '') === 'sources') {
            $result['recordings'] = array_values(array_filter(vz2_playlist_sources($db), fn($r) => $r['available']));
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
            $existing = array_column(vz2_rows($db, 'SELECT * FROM vz2_playlist_items WHERE playlist_id=?', [$id]), null, 'id');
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
        $sources = vz2_playlist_sources($db);
        $validated = []; $seen = [];
        foreach ($items as $item) {
            if (!is_array($item)) throw new Vz2Error('Neplatná položka playlistu.');
            if (isset($item['id'])) {
                $itemId = vz2_id($item['id']);
                if (!isset($existing[$itemId]) || isset($seen[$itemId])) throw new Vz2Error('Položka nepatří do playlistu nebo je uvedena vícekrát.', 409);
                $seen[$itemId] = true;
                $validated[] = $existing[$itemId]; // Identity is immutable; retain unavailable entries.
            } else {
                $recordingId = vz2_id($item['recording_id'] ?? null);
                $source = $sources[$recordingId] ?? null;
                if (!$source || !$source['available']) throw new Vz2Error('Přidat lze pouze dostupnou jednostopou nahrávku.', 422);
                $validated[] = ['id'=>null, 'recording_id'=>$recordingId, 'title_snapshot'=>$source['title'], 'source_snapshot'=>$source['source']];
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
            else vz2_query($db, 'INSERT INTO vz2_playlist_items(playlist_id,recording_id,title_snapshot,source_snapshot,position) VALUES (?,?,?,?,?)', [$id,$item['recording_id'],$item['title_snapshot'],$item['source_snapshot'],$position]);
        }
        vz2_log($db, 'playlist.'.$action, 'playlist', $id, $title, 'Počet položek: '.count($items));
        return ['playlist'=>vz2_playlist_read($db, $id, $sources), 'can_edit'=>true];
    });
}
