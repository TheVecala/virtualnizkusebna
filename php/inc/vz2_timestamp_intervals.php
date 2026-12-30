<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_timestamp_model.php';

function vz2_timestamp_ms($value, array $recording, ?int $existing = null): int {
    if(!is_int($value) || $value<0 || $value>604800000 || ($value!==$existing && $recording['duration_ms']!==null && $value>(int)$recording['duration_ms']))
        throw new Vz2Error('Čas musí být celé milisekundy v rozsahu nahrávky (nejvýše 7 dní).');
    return $value;
}
function vz2_timestamp_optional_id($value): ?int { return $value===null || $value===''?null:vz2_id($value); }

// Validate the entire recording after a proposed mutation, inside its lock and
// transaction. Moving either boundary can invalidate a child, so it is never clipped.
function vz2_timestamp_validate_graph(mysqli $db, array $recording): void {
    // Stored bounds may exceed a replacement's duration. Validate relationships,
    // while each mutation separately validates any newly entered time.
    $recording['duration_ms']=null;
    $rows=vz2_rows($db,'SELECT * FROM vz2_timestamps WHERE recording_id=? FOR UPDATE',[$recording['id']]);
    $by=[];$ends=[];foreach($rows as $row){$by[(int)$row['id']]=$row;if($row['paired_timestamp_id'])$ends[(int)$row['paired_timestamp_id']]=$row;}
    foreach($rows as $row){
        $start=(int)$row['time_ms'];vz2_timestamp_ms($start,$recording);
        if($row['end_time_ms']!==null){
            $end=vz2_timestamp_ms((int)$row['end_time_ms'],$recording);
            if($row['kind']!=='passage' || $end<=$start)throw new Vz2Error('Konec pasáže musí být po jejím začátku.');
        }
        if($row['paired_timestamp_id']){
            $pair=$by[(int)$row['paired_timestamp_id']]??null;
            if($row['kind']!=='song_end' || !$pair || $pair['kind']!=='song_start' || (int)$pair['time_ms']>=$start)
                throw new Vz2Error('Začátek musí být ve stejné nahrávce a před koncem.');
        }
        if($row['parent_timestamp_id']){
            $parent=$by[(int)$row['parent_timestamp_id']]??null;
            if($row['kind']!=='passage' || !$parent || $parent['kind']!=='song_start')throw new Vz2Error('Pasáž musí odkazovat na úsek ve stejné nahrávce.');
            $parentEnd=$ends[(int)$parent['id']]['time_ms']??null;
            if($start<(int)$parent['time_ms'] || ($parentEnd!==null && ($start>=(int)$parentEnd || ($row['end_time_ms']!==null && (int)$row['end_time_ms']>(int)$parentEnd))))
                throw new Vz2Error('Pasáž musí ležet uvnitř přiřazeného úseku. Upravte její hranice nebo přiřazení.');
        }
    }
}

// A start in a rehearsal owns the identity. Assignment and the end are projections of its markers.
function vz2_timestamp_sync_history(mysqli $db, array $recording, int $startId): void {
    $rehearsal = vz2_collection($db, (int)$recording['collection_id']);
    if ($rehearsal['kind'] !== 'rehearsal') return;
    vz2_active($rehearsal);
    $start = vz2_one($db, "SELECT * FROM vz2_timestamps WHERE id=? AND recording_id=? AND kind='song_start'", [$startId,$recording['id']]);
    $existing = vz2_rows($db, 'SELECT * FROM vz2_rehearsal_plays WHERE start_timestamp_id=? FOR UPDATE', [$startId])[0] ?? null;
    $endId = vz2_rows($db, "SELECT id FROM vz2_timestamps WHERE paired_timestamp_id=? AND kind='song_end'", [$startId])[0]['id'] ?? null;
    $songId = $start['song_collection_id'];
    $songTitle = $songId === null ? null : vz2_collection($db, (int)$songId)['title'];
    $actor = vz2_actor();
    if ($existing) {
        if ($songId !== null && $existing['clip_recording_id'] !== null && $existing['song_collection_id'] !== $songId) {
            $clip = vz2_one($db, 'SELECT collection_id FROM vz2_recordings WHERE id=? FOR UPDATE', [$existing['clip_recording_id']]);
            if ((int)$clip['collection_id'] !== (int)$songId) {
                throw new Vz2Error('Nejprve odpojte výstřižek původní skladby v historii.', 409);
            }
        }
        $songSnapshot = $existing['song_collection_id'] === $songId ? $existing['song_title_snapshot'] : $songTitle;
        $rehearsalSnapshot = (int)$existing['rehearsal_collection_id'] === (int)$rehearsal['id']
            ? $existing['rehearsal_title_snapshot'] : $rehearsal['title'];
        vz2_query($db, 'UPDATE vz2_rehearsal_plays SET song_collection_id=?,song_title_snapshot=?,
            rehearsal_collection_id=?,rehearsal_title_snapshot=?,end_timestamp_id=?,
            revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?',
            [$songId,$songSnapshot,$rehearsal['id'],$rehearsalSnapshot,$endId,$actor,$existing['id']]);
        vz2_log($db, 'history.updated', 'rehearsal_play', (int)$existing['id'], $songTitle ?? $rehearsal['title'], changes:vz2_changes($existing,['song_collection_id'=>$songId,'rehearsal_collection_id'=>$rehearsal['id'],'end_timestamp_id'=>$endId]));
        return;
    }
    vz2_query($db, 'INSERT INTO vz2_rehearsal_plays(rehearsal_collection_id,song_collection_id,rehearsal_title_snapshot,
        song_title_snapshot,source_recording_id,start_timestamp_id,end_timestamp_id,created_by,updated_by,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',
        [$rehearsal['id'],$songId,$rehearsal['title'],$songTitle,$recording['id'],$startId,$endId,$actor,$actor]);
    vz2_log($db, 'history.created', 'rehearsal_play', (int)$db->insert_id, $songTitle ?? $rehearsal['title']);
}

function vz2_timestamp_delete_rows(mysqli $db, array $rows): void {
    foreach ($rows as $row) {
        vz2_permission('comment', (int)$row['created_by']);
        if (vz2_rows($db, 'SELECT id FROM vz2_timestamps WHERE parent_timestamp_id=?', [$row['id']])) {
            throw new Vz2Error('Úsek obsahuje přiřazené pasáže. Nejprve je odpojte nebo odstraňte.', 409);
        }
    }
    foreach (array_reverse($rows) as $row) {
        if ($row['kind'] === 'song_end' && $row['paired_timestamp_id'] !== null) {
            // Release the FK before deleting this marker. The caller synchronizes the remaining start.
            vz2_query($db, 'UPDATE vz2_rehearsal_plays SET end_timestamp_id=NULL
                WHERE start_timestamp_id=? AND end_timestamp_id=?', [$row['paired_timestamp_id'],$row['id']]);
        }
        vz2_query($db, 'UPDATE vz2_timestamps SET paired_timestamp_id=NULL,revision=revision+1,
            updated_by=?,updated_at=UTC_TIMESTAMP() WHERE paired_timestamp_id=?', [vz2_actor(),$row['id']]);
        vz2_query($db, 'DELETE FROM vz2_timestamps WHERE id=?', [$row['id']]);
    }
}

function vz2_timestamp_delete_take(mysqli $db, array $start, ?array $play, bool $deletePlay, bool $confirmed): ?array {
    if ($play && !$deletePlay && !$confirmed && $play['song_collection_id'] !== null && $play['end_timestamp_id'] !== null) {
        throw new Vz2Error('Úsek je propojený se skladbou v matici.', 409, 'timestamp_history_linked');
    }
    $ends = vz2_rows($db, 'SELECT * FROM vz2_timestamps WHERE paired_timestamp_id=? FOR UPDATE', [$start['id']]);
    $keptClip = $play && !$deletePlay && $play['clip_recording_id'] !== null;
    if ($keptClip) {
        vz2_query($db, 'UPDATE vz2_rehearsal_plays SET source_recording_id=NULL,start_timestamp_id=NULL,
            end_timestamp_id=NULL,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?',
            [vz2_actor(),$play['id']]);
    } elseif ($play) {
        vz2_query($db, 'DELETE FROM vz2_rehearsal_plays WHERE id=?', [$play['id']]);
    }
    vz2_timestamp_delete_rows($db, [$start,...$ends]);
    if (!$play) return null;
    $title = $play['song_title_snapshot'] ?? $play['rehearsal_title_snapshot'];
    if ($deletePlay) {
        vz2_log($db, 'history.deleted', 'rehearsal_play', (int)$play['id'], $title, play:$play);
    } else {
        vz2_log($db, 'history.unassigned', 'rehearsal_play', (int)$play['id'], $title, 'Odstraněn zdrojový úsek',
            changes:vz2_changes($play,['source_recording_id'=>null,'start_timestamp_id'=>null,'end_timestamp_id'=>null]));
    }
    return ['id'=>(int)$play['id'],'kept_clip'=>$keptClip];
}

function vz2_timestamp_convert_start(mysqli $db, int $startId): void {
    $play = vz2_rows($db, 'SELECT p.*, EXISTS(SELECT 1 FROM vz2_playlist_items i WHERE i.play_id=p.id)
        OR EXISTS(SELECT 1 FROM vz2_best_take_items i WHERE i.play_id=p.id) AS in_use
        FROM vz2_rehearsal_plays p WHERE p.start_timestamp_id=? FOR UPDATE', [$startId])[0] ?? null;
    if (!$play) return;
    // The raw editor can still correct a provisional start entered as the wrong marker type.
    if ($play['song_collection_id'] !== null || $play['end_timestamp_id'] !== null
        || $play['clip_recording_id'] !== null || $play['in_use']) {
        throw new Vz2Error('Typ propojeného začátku nelze změnit. Nejprve odstraňte zdrojový úsek.', 409);
    }
    vz2_query($db, 'DELETE FROM vz2_rehearsal_plays WHERE id=?', [$play['id']]);
    vz2_log($db, 'history.deleted', 'rehearsal_play', (int)$play['id'], $play['rehearsal_title_snapshot'], 'Opraven typ nepřiřazené značky', play:$play);
}

function vz2_timestamp_mutate(array $in): array {
    return vz2_write(function(mysqli $db)use($in):array{
        $action=$in['action']??'';
        if(!in_array($action,['create','update','delete','save_interval','delete_interval'],true))throw new Vz2Error('Neznámá operace.');
        $id=vz2_id($in['recording_id']??null);$recording=vz2_recording($db,$id);vz2_active($recording);vz2_idle($db,'recording',$id);vz2_permission('comment');
        $interval=$action==='save_interval' || $action==='delete_interval';
        $deleting=$action==='delete' || $action==='delete_interval';
        $creating=$action==='create' || ($action==='save_interval' && !array_key_exists('id',$in));
        $row=null;
        if(!$creating){$row=vz2_one($db,'SELECT * FROM vz2_timestamps WHERE id=? AND recording_id=? FOR UPDATE',[vz2_id($in['id']??null),$id]);vz2_permission('comment',(int)$row['created_by']);vz2_revision($row,$in['revision']??null);}
        vz2_revision($recording,$in['timestamps_revision']??null,'timestamps_revision');
        $affected=[];$detachedHistory=[];
        if($row && $row['paired_timestamp_id'])$affected[]=(int)$row['paired_timestamp_id'];
        if($deleting){
            $play = $row['kind'] === 'song_start'
                ? (vz2_rows($db, 'SELECT * FROM vz2_rehearsal_plays WHERE start_timestamp_id=? FOR UPDATE', [$row['id']])[0] ?? null)
                : null;
            if ($row['kind'] === 'song_start' && ($interval || $play)) {
                $change = vz2_timestamp_delete_take($db, $row, $play, false, ($in['remove_history_links'] ?? false) === true);
                if ($change) $detachedHistory[] = $change;
            } else {
                vz2_timestamp_delete_rows($db, [$row]);
            }
            $timestampId=(int)$row['id'];$kind=$row['kind'];$time=(int)$row['time_ms'];
        }else{
            $kind=$in['kind']??'';
            if(!in_array($kind,$interval?['song_start','passage']:['song_start','song_end','passage','note'],true))throw new Vz2Error('Neplatný typ zápisu.');
            if($interval && $row && $kind!==$row['kind'])throw new Vz2Error('Typ existujícího intervalu nelze změnit.');
            if ($row && $row['kind'] === 'song_start' && $kind !== 'song_start') {
                vz2_timestamp_convert_start($db, (int)$row['id']);
            }
            if ($row && $row['kind'] === 'song_end' && $kind !== 'song_end'
                && vz2_rows($db, 'SELECT id FROM vz2_rehearsal_plays WHERE end_timestamp_id=?', [$row['id']])) {
                throw new Vz2Error('Typ konce úseku nelze změnit. Konec můžete odebrat.', 409);
            }
            $time=vz2_timestamp_ms($in['time_ms']??null,$recording,isset($row['time_ms'])?(int)$row['time_ms']:null);
            $type=$kind==='passage'?($in['passage_type']??$row['passage_type']??'custom'):null;
            if($type!==null && (!is_string($type) || !isset(vz2_passage_types()[$type])))throw new Vz2Error('Neplatný typ pasáže.');
            $body=$in['body']??null;
            if($interval && is_string($body) && trim($body)==='')$body=$kind==='song_start'?'↑':vz2_passage_types()[$type];
            $body=vz2_text($body,4000);
            $note=vz2_text($in['note_text']??$row['note_text']??'',4000,true);
            $song=$kind==='song_start'?vz2_timestamp_optional_id(array_key_exists('song_collection_id',$in)?$in['song_collection_id']:($row['song_collection_id']??null)):null;
            if($song){$s=vz2_collection($db,$song);if($s['kind']!=='song' || ($s['lifecycle']!=='active' && (int)($row['song_collection_id']??0)!==$song))throw new Vz2Error('Vyberte aktivní skladbu z katalogu.');}
            $parent=$kind==='passage'?vz2_timestamp_optional_id(array_key_exists('parent_timestamp_id',$in)?$in['parent_timestamp_id']:($row['parent_timestamp_id']??null)):null;
            $endMs=$kind==='passage'?(array_key_exists('end_time_ms',$in)?$in['end_time_ms']:(isset($row['end_time_ms'])?(int)$row['end_time_ms']:null)):null;
            if($kind==='passage' && !$row && !array_key_exists('end_time_ms',$in))$endMs=null;
            if($endMs!==null)$endMs=vz2_timestamp_ms($endMs,$recording,isset($row['end_time_ms'])?(int)$row['end_time_ms']:null);
            $pair=null;
            if($kind==='song_end'){
                $pair=vz2_timestamp_optional_id(array_key_exists('paired_timestamp_id',$in)?$in['paired_timestamp_id']:($row['paired_timestamp_id']??null));
                if($creating && !array_key_exists('paired_timestamp_id',$in)){
                    $c=vz2_rows($db,"SELECT s.id FROM vz2_timestamps s LEFT JOIN vz2_timestamps e ON e.paired_timestamp_id=s.id WHERE s.recording_id=? AND s.kind='song_start' AND s.time_ms<? AND e.id IS NULL",[$id,$time]);if(count($c)===1)$pair=(int)$c[0]['id'];
                }
                if($pair){
                    $start=vz2_one($db,'SELECT * FROM vz2_timestamps WHERE id=?',[$pair]);
                    if((int)$start['recording_id']!==$id || $start['kind']!=='song_start' || (int)$start['time_ms']>=$time)throw new Vz2Error('Začátek musí být ve stejné nahrávce a před koncem.');
                    if(vz2_rows($db,'SELECT id FROM vz2_timestamps WHERE paired_timestamp_id=? AND id<>?',[$pair,$row['id']??0]))throw new Vz2Error('Tento začátek už má jiný konec.',409);
                    $affected[]=$pair;
                }
            }
            if($parent){$p=vz2_one($db,'SELECT * FROM vz2_timestamps WHERE id=?',[$parent]);if((int)$p['recording_id']!==$id || $p['kind']!=='song_start')throw new Vz2Error('Pasáž musí patřit úseku ve stejné nahrávce.');}
            $values=[$kind,$time,$body,$pair,$endMs,$type,$note,$song,$parent,vz2_actor()];
            if($creating){
                vz2_query($db,'INSERT INTO vz2_timestamps(kind,time_ms,body,paired_timestamp_id,end_time_ms,passage_type,note_text,song_collection_id,parent_timestamp_id,updated_by,recording_id,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',array_merge($values,[$id,vz2_actor()]));$timestampId=(int)$db->insert_id;
            }else{
                $timestampId=(int)$row['id'];vz2_query($db,'UPDATE vz2_timestamps SET kind=?,time_ms=?,body=?,paired_timestamp_id=?,end_time_ms=?,passage_type=?,note_text=?,song_collection_id=?,parent_timestamp_id=?,updated_by=?,revision=revision+1,updated_at=UTC_TIMESTAMP() WHERE id=?',array_merge($values,[$timestampId]));
            }
            $changes=vz2_changes($row??[],array_combine(
                ['kind','time_ms','body','paired_timestamp_id','end_time_ms','passage_type','note_text','song_collection_id','parent_timestamp_id'],
                array_slice($values,0,9)));
            if($kind==='song_start')$affected[]=$timestampId;
            if($interval && $kind==='song_start' && array_key_exists('end_time_ms',$in)){
                $ends=vz2_rows($db,'SELECT * FROM vz2_timestamps WHERE paired_timestamp_id=? FOR UPDATE',[$timestampId]);$end=$ends[0]??null;
                if($end)vz2_permission('comment',(int)$end['created_by']);
                if($in['end_time_ms']!==null){
                    $endTime=vz2_timestamp_ms($in['end_time_ms'],$recording,isset($end['time_ms'])?(int)$end['time_ms']:null);
                    if($endTime<=$time)throw new Vz2Error('Konec úseku musí být po začátku.');
                    if(($end['time_ms']??null)!==$endTime)$changes[]='end_time_ms';
                    if($end)vz2_query($db,'UPDATE vz2_timestamps SET time_ms=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?',[$endTime,vz2_actor(),$end['id']]);
                    else vz2_query($db,"INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,paired_timestamp_id,created_by,updated_by,created_at,updated_at) VALUES (?,'song_end',?,'↓',?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())",[$id,$endTime,$timestampId,vz2_actor(),vz2_actor()]);
                }elseif($end){
                    $changes[]='end_time_ms';
                    vz2_timestamp_delete_rows($db, [$end]);
                }
            }
        }
        vz2_timestamp_validate_graph($db,$recording);
        foreach(array_unique($affected) as $startId)vz2_timestamp_sync_history($db,$recording,$startId);
        vz2_query($db,'UPDATE vz2_recordings SET timestamps_revision=timestamps_revision+1 WHERE id=?',[$id]);
        vz2_log($db,'timestamp.'.($deleting?'deleted':($creating?'created':'updated')),'timestamp',$timestampId,$recording['title'],'Nahrávka #'.$id.'; '.$kind.' @ '.$time.' ms',
            recording:$id, song:$deleting ? $row['song_collection_id'] : null, changes:($creating || $deleting) ? null : $changes);
        $result=vz2_timestamp_list($db,$id);
        if($creating)$result['created_timestamp_id']=$timestampId;
        if($detachedHistory)$result['detached_history_links']=$detachedHistory;
        return $result;
    });
}
