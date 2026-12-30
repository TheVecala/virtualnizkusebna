<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_catalog.php';

function vz2_history_right(): bool {
    return defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true && !empty($_SESSION['user_id'])
        && ($_SESSION['role'] ?? '') !== 'host' && (auth_is_admin() || ma_pravo('comment'));
}

function vz2_history_recording(?array $r, bool $includeDetails = true): ?array {
    if (!$r) return null;
    return ['id'=>(int)$r['id'], 'collection_id'=>(int)$r['collection_id'], 'kind'=>$r['kind'],
        'duration_ms'=>$r['duration_ms']===null?null:(int)$r['duration_ms'], 'title'=>$r['title'],
        'summary'=>$includeDetails ? $r['summary'] : null, 'audio_state'=>$r['audio_state'], 'files'=>$r['files']];
}

function vz2_history_data(mysqli $db, bool $includeDetails = true): array {
    $catalog=vz2_catalog();
    $collections=[]; foreach($catalog['collections'] as $c)$collections[(int)$c['id']]=$c;
    $recordings=[]; foreach($catalog['recordings'] as $r)$recordings[(int)$r['id']]=$r;
    $counted = vz2_counted_play_sql();
    $plays=vz2_rows($db,"SELECT p.*,COALESCE(s.title,p.song_title_snapshot) song_title,COALESCE(h.title,p.rehearsal_title_snapshot) rehearsal_title,
        sr.title source_title,cr.title clip_title,st.time_ms start_ms,st.body start_body,st.created_by start_owner,et.time_ms end_ms
        FROM vz2_rehearsal_plays p
        LEFT JOIN vz2_collections s ON s.id=p.song_collection_id LEFT JOIN vz2_collections h ON h.id=p.rehearsal_collection_id
        LEFT JOIN vz2_recordings sr ON sr.id=p.source_recording_id LEFT JOIN vz2_recordings cr ON cr.id=p.clip_recording_id
        LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id WHERE $counted ORDER BY p.id");
    foreach($plays as &$p){
        foreach(['id','rehearsal_collection_id','song_collection_id','revision'] as $k)$p[$k]=(int)$p[$k];
        foreach(['source_recording_id','start_timestamp_id','end_timestamp_id','clip_recording_id','start_ms','end_ms'] as $k)$p[$k]=$p[$k]===null?null:(int)$p[$k];
        $source=$p['source_recording_id']?($recordings[$p['source_recording_id']]??null):null;
        $clip=$p['clip_recording_id']?($recordings[$p['clip_recording_id']]??null):null;
        $p['source']=vz2_history_recording($source, $includeDetails);
        $p['clip']=vz2_history_recording($clip, $includeDetails);
        $p['notes']=[];
        if($includeDetails && $p['source_recording_id'] && $p['start_ms']!==null && $p['end_ms']!==null)foreach($source['timestamps']??[] as $t)if($t['kind']==='note' && $t['time_ms'] >= $p['start_ms'] && $t['time_ms'] < $p['end_ms'])$p['notes'][]=$t;
        $p['can_edit']=vz2_history_right() && ($p['start_owner']===null || vz2_timestamp_right((int)$p['start_owner']));
        unset($p['start_owner']);
    } unset($p);
    $usedStarts = array_flip(array_filter(array_column($plays, 'start_timestamp_id')));
    $clipLinks = array_column(vz2_rows($db, 'SELECT clip_recording_id,rehearsal_collection_id,song_collection_id,start_timestamp_id
        FROM vz2_rehearsal_plays WHERE clip_recording_id IS NOT NULL'), null, 'clip_recording_id');
    $intervals=[];
    foreach($catalog['recordings'] as $r){
        $c=$collections[(int)$r['collection_id']]??null;if(!$c || $c['kind']!=='rehearsal' || $c['lifecycle']!=='active' || $r['lifecycle']!=='active')continue;
        foreach($r['annotations'] as $item)if($item['kind']==='take' && $item['status']==='complete' && !isset($usedStarts[$item['timestamp_id']])){
            $intervals[]=['recording_id'=>(int)$r['id'],'recording_title'=>vz2_recording_display_name($r),'rehearsal_collection_id'=>(int)$r['collection_id'],'rehearsal_title'=>$c['title'],'start_timestamp_id'=>$item['timestamp_id'],'end_timestamp_id'=>$item['end_timestamp_id'],'start_ms'=>$item['start_ms'],'end_ms'=>$item['end_ms'],'start_body'=>$item['label'],'can_assign'=>$item['can_edit']];
        }
    }
    $clips = [];
    foreach ($catalog['recordings'] as $r) {
        $collection = $collections[(int)$r['collection_id']] ?? null;
        if (!$collection || $collection['kind'] !== 'song') continue;
        $link = $clipLinks[$r['id']] ?? null;
        if ($link && ($link['start_timestamp_id'] !== null || $link['song_collection_id'] !== null)) continue;
        $clips[] = [
            'id'=>(int)$r['id'], 'collection_id'=>(int)$r['collection_id'],
            'collection_title'=>$collection['title'], 'title'=>vz2_recording_display_name($r),
            'audio_state'=>$r['audio_state'],
            'rehearsal_collection_id'=>$link ? (int)$link['rehearsal_collection_id'] : null,
        ];
    }
    $historicSongs=array_map('intval',array_column($plays,'song_collection_id'));
    return ['songs'=>array_values(array_filter($catalog['collections'],fn($c)=>$c['kind']==='song' && ($c['lifecycle']==='active' || in_array((int)$c['id'],$historicSongs,true)))),
        'rehearsals'=>array_values(array_filter($catalog['collections'],fn($c)=>$c['kind']==='rehearsal' && $c['lifecycle']==='active')),
        'plays'=>$plays,'unassigned_intervals'=>$intervals,'unassigned_clips'=>$clips,'can_edit'=>vz2_history_right()];
}

function vz2_history_read(bool $includeDetails = true): array { return vz2_history_data(vz2_db(), $includeDetails); }

function vz2_history_clip(mysqli $db, int $clipId, ?int $songId, ?int $playId = null): void {
    $recording = vz2_one($db, 'SELECT * FROM vz2_recordings WHERE id=? FOR UPDATE', [$clipId]);
    vz2_active($recording);
    vz2_idle($db, 'recording', $clipId);
    $collection = vz2_collection($db, (int)$recording['collection_id']);
    if ($collection['lifecycle'] === 'deleting') throw new Vz2Error('Skladba má rozpracovanou operaci.', 409);
    if ($collection['kind'] !== 'song' || ($songId !== null && (int)$collection['id'] !== $songId)) {
        throw new Vz2Error('Výstřižek nepatří do vybrané skladby.');
    }
    $link = vz2_rows($db, 'SELECT id FROM vz2_rehearsal_plays WHERE clip_recording_id=? FOR UPDATE', [$clipId])[0] ?? null;
    if ($link && (int)$link['id'] !== $playId) {
        throw new Vz2Error('Výstřižek je již propojený s jiným pokusem.', 409);
    }
}

function vz2_history_update_play(mysqli $db, array $in, string $action): void {
    $play = vz2_one($db, 'SELECT * FROM vz2_rehearsal_plays WHERE id=? FOR UPDATE', [vz2_id($in['id'] ?? null)]);
    vz2_revision($play, $in['revision'] ?? null);
    $id = (int)$play['id'];
    $rehearsal = vz2_collection($db, (int)$play['rehearsal_collection_id']);
    vz2_active($rehearsal);
    $recording = null;
    $start = null;
    if ($play['source_recording_id'] !== null) {
        $recording = vz2_recording($db, (int)$play['source_recording_id']);
        vz2_active($recording);
        vz2_idle($db, 'recording', (int)$recording['id']);
        $start = vz2_one($db, "SELECT * FROM vz2_timestamps WHERE id=? AND recording_id=? AND kind='song_start' FOR UPDATE",
            [$play['start_timestamp_id'],$recording['id']]);
        vz2_permission('comment', (int)$start['created_by']);
    }
    $title = $play['song_title_snapshot'] ?? $play['rehearsal_title_snapshot'];
    if ($action === 'delete_play') {
        if ($start) {
            vz2_timestamp_delete_take($db, $start, $play, true, true);
            vz2_query($db, 'UPDATE vz2_recordings SET timestamps_revision=timestamps_revision+1 WHERE id=?', [$recording['id']]);
        } else {
            vz2_query($db, 'DELETE FROM vz2_rehearsal_plays WHERE id=?', [$id]);
            vz2_log($db, 'history.deleted', 'rehearsal_play', $id, $title, play:$play);
        }
        return;
    }
    if ($action === 'delete') {
        // The existing Matrix action removes assignment while preserving the original markers.
        if ($start) {
            vz2_query($db, 'UPDATE vz2_timestamps SET song_collection_id=NULL,revision=revision+1,
                updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [vz2_actor(),$start['id']]);
            vz2_timestamp_sync_history($db, $recording, (int)$start['id']);
            vz2_query($db, 'UPDATE vz2_recordings SET timestamps_revision=timestamps_revision+1 WHERE id=?', [$recording['id']]);
        } else {
            vz2_query($db, 'UPDATE vz2_rehearsal_plays SET song_collection_id=NULL,song_title_snapshot=NULL,
                revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [vz2_actor(),$id]);
            vz2_log($db, 'history.unassigned', 'rehearsal_play', $id, $title, changes:['song_collection_id'],play:$play);
        }
        return;
    }
    $songId = $play['song_collection_id'] === null ? null : (int)$play['song_collection_id'];
    if (vz2_timestamp_optional_id($in['song_collection_id'] ?? null) !== $songId
        || vz2_id($in['rehearsal_collection_id'] ?? null) !== (int)$rehearsal['id']) {
        throw new Vz2Error('Historickou skladbu ani zkoušku nelze tiše přeřadit.', 409);
    }
    $clipId = vz2_timestamp_optional_id($in['clip_recording_id'] ?? null);
    if ($clipId === null && !$start) {
        throw new Vz2Error('Výstřižek je jediným zdrojem tohoto pokusu. Můžete jej nahradit nebo odebrat pokus z historie.', 409);
    }
    if ($clipId !== null && $clipId !== (int)$play['clip_recording_id']) {
        vz2_history_clip($db, $clipId, $songId, $id);
    }
    vz2_query($db, 'UPDATE vz2_rehearsal_plays SET clip_recording_id=?,revision=revision+1,
        updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [$clipId,vz2_actor(),$id]);
    vz2_log($db, 'history.updated', 'rehearsal_play', $id, $title, changes:vz2_changes($play,['clip_recording_id'=>$clipId]));
}

function vz2_history_assign(mysqli $db, array $in): void {
    $song = vz2_collection($db, vz2_id($in['song_collection_id'] ?? null));
    $rehearsal = vz2_collection($db, vz2_id($in['rehearsal_collection_id'] ?? null));
    if ($song['kind'] !== 'song' || $rehearsal['kind'] !== 'rehearsal') {
        throw new Vz2Error('Vyberte skladbu a zkoušku z katalogu.');
    }
    if ($song['lifecycle'] === 'deleting') throw new Vz2Error('Skladba má rozpracovanou operaci.', 409);
    vz2_active($rehearsal);
    $songId = (int)$song['id'];
    $sourceId = vz2_timestamp_optional_id($in['source_recording_id'] ?? null);
    $startId = vz2_timestamp_optional_id($in['start_timestamp_id'] ?? null);
    $endId = vz2_timestamp_optional_id($in['end_timestamp_id'] ?? null);
    $clipId = vz2_timestamp_optional_id($in['clip_recording_id'] ?? null);
    $actor = vz2_actor();
    if ($sourceId !== null) {
        $recording = vz2_recording($db, $sourceId);
        vz2_active($recording);
        vz2_idle($db, 'recording', $sourceId);
        if ((int)$recording['collection_id'] !== (int)$rehearsal['id']) {
            throw new Vz2Error('Zdroj při zařazení nepatří do vybrané zkoušky.');
        }
        if ($startId === null || $endId === null) throw new Vz2Error('Vyberte kompletní úsek.');
        $start = vz2_one($db, 'SELECT * FROM vz2_timestamps WHERE id=? FOR UPDATE', [$startId]);
        $end = vz2_one($db, 'SELECT * FROM vz2_timestamps WHERE id=? FOR UPDATE', [$endId]);
        if ((int)$start['recording_id'] !== $sourceId || (int)$end['recording_id'] !== $sourceId
            || $start['kind'] !== 'song_start' || $end['kind'] !== 'song_end'
            || (int)$end['paired_timestamp_id'] !== $startId || (int)$end['time_ms'] <= (int)$start['time_ms']) {
            throw new Vz2Error('Úsek není platná propojená dvojice.');
        }
        vz2_permission('comment', (int)$start['created_by']);
        $play = vz2_rows($db, 'SELECT * FROM vz2_rehearsal_plays WHERE start_timestamp_id=? FOR UPDATE', [$startId])[0] ?? null;
        if ($play && $play['song_collection_id'] !== null) throw new Vz2Error('Úsek je již přiřazen. Obnovte historii.', 409);
        if ($clipId !== null) {
            vz2_history_clip($db, $clipId, $songId, $play ? (int)$play['id'] : null);
            if ($play) vz2_query($db, 'UPDATE vz2_rehearsal_plays SET clip_recording_id=? WHERE id=?', [$clipId,$play['id']]);
        }
        vz2_query($db, 'UPDATE vz2_timestamps SET song_collection_id=?,revision=revision+1,
            updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [$songId,$actor,$startId]);
        vz2_timestamp_sync_history($db, $recording, $startId);
        if ($clipId !== null && !$play) {
            vz2_query($db, 'UPDATE vz2_rehearsal_plays SET clip_recording_id=? WHERE start_timestamp_id=?', [$clipId,$startId]);
        }
        vz2_query($db, 'UPDATE vz2_recordings SET timestamps_revision=timestamps_revision+1 WHERE id=?', [$sourceId]);
        return;
    }
    if ($startId !== null || $endId !== null) throw new Vz2Error('Časy vyžadují zdrojovou nahrávku.');
    if ($clipId === null) throw new Vz2Error('Vyberte kompletní úsek nebo výstřižek.');
    $unassigned = vz2_rows($db, 'SELECT id FROM vz2_rehearsal_plays WHERE clip_recording_id=?
        AND rehearsal_collection_id=? AND start_timestamp_id IS NULL AND song_collection_id IS NULL FOR UPDATE',
        [$clipId,$rehearsal['id']])[0] ?? null;
    $id = $unassigned ? (int)$unassigned['id'] : null;
    vz2_history_clip($db, $clipId, $songId, $id);
    if ($id === null) {
        vz2_query($db, 'INSERT INTO vz2_rehearsal_plays(rehearsal_collection_id,song_collection_id,rehearsal_title_snapshot,
            song_title_snapshot,clip_recording_id,created_by,updated_by,created_at,updated_at)
            VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',
            [$rehearsal['id'],$songId,$rehearsal['title'],$song['title'],$clipId,$actor,$actor]);
        vz2_log($db, 'history.created', 'rehearsal_play', (int)$db->insert_id, $song['title']);
    } else {
        vz2_query($db, 'UPDATE vz2_rehearsal_plays SET song_collection_id=?,song_title_snapshot=?,
            revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?', [$songId,$song['title'],$actor,$id]);
        vz2_log($db, 'history.updated', 'rehearsal_play', $id, $song['title'], changes:['song_collection_id']);
    }
}

function vz2_history_write(array $in, bool $includeDetails = true): array {
    return vz2_write(function(mysqli $db) use ($in, $includeDetails): array {
        if (!vz2_history_right()) throw new Vz2Error('Historii smí upravovat člen s právem zapisovat poznámky.', 403);
        $action = $in['action'] ?? '';
        if ($action === 'create') {
            vz2_history_assign($db, $in);
        } elseif (in_array($action, ['update','delete','delete_play'], true)) {
            vz2_history_update_play($db, $in, $action);
        } else {
            throw new Vz2Error('Neznámá operace historie.');
        }
        return vz2_history_data($db, $includeDetails);
    });
}
