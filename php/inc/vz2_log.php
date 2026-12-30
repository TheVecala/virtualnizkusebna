<?php
declare(strict_types=1);

// Values never enter the audit payload. Compare the normalized columns of the locked record.
function vz2_changes(array $before, array $after): array {
    $changed=[];
    foreach ($after as $key=>$value) {
        if (($before[$key] ?? '') !== ($value ?? '')) $changed[]=$key;
    }
    return $changed;
}
const VZ2_CHANGE_LABELS = [
    'title'=>'název','summary'=>'popisek','description'=>'popis','song_description'=>'popis',
    'song_tempos'=>'BPM','song_meters'=>'metrum','order'=>'pořadí','items'=>'položky a pořadí',
    'collection_id'=>'umístění','revision'=>'revize dokumentu','body'=>'obsah','kind'=>'typ',
    'time_ms'=>'začátek','end_time_ms'=>'konec','paired_timestamp_id'=>'párování',
    'source_recording_id'=>'zdrojová nahrávka','start_timestamp_id'=>'počáteční značka',
    'end_timestamp_id'=>'konec','parent_timestamp_id'=>'nadřazený úsek','passage_type'=>'typ pasáže',
    'song_collection_id'=>'skladba','rehearsal_collection_id'=>'zkouška','note_text'=>'poznámka',
    'clip_recording_id'=>'výstřižek','name'=>'jméno','username'=>'přihlašovací jméno',
    'active'=>'aktivita účtu','role'=>'role','guest_enabled'=>'povolení hosta','audio'=>'zvuk'
];
const VZ2_CHANGE_FIELDS = [
    'collection.renamed'=>['title'],'audio.renamed'=>['title'],'audio.replaced'=>['audio'],
    'recording.updated'=>['title','summary'],'attachment.updated'=>['title','summary'],
    'recording.moved'=>['collection_id'],'attachment.moved'=>['collection_id'],
    'song.details_updated'=>['song_description','song_tempos','song_meters'],
    'rehearsal.description_updated'=>['song_description'],'document.version_created'=>['revision','title'],
    'user.updated'=>['username','name','active','role'],'auth.guest_changed'=>['guest_enabled'],
    'playlist.save'=>['title','description','items'],'beat_template.updated'=>['name','body'],
    'discussion.post_updated'=>['body'],'best_takes.saved'=>['items'],
    'history.updated'=>['song_collection_id','rehearsal_collection_id','clip_recording_id','end_timestamp_id'],
    'history.reassigned'=>['song_collection_id'],'history.unassigned'=>['song_collection_id','end_timestamp_id','source_recording_id','start_timestamp_id'],
    'timestamp.updated'=>['kind','time_ms','body','paired_timestamp_id','end_time_ms','passage_type','note_text','song_collection_id','parent_timestamp_id'],
    'collections.reordered'=>['order'],'tracks.reordered'=>['order'],'recordings.reordered'=>['order']
];

// Persist before the first filesystem step. Retries reuse the original server ID.
function vz2_mark_batch(mysqli $db,int $operation): void {
    vz2_query($db,"UPDATE vz2_file_operations SET batch_id=? WHERE id=? AND batch_id IS NULL
        AND (SELECT COUNT(*) FROM vz2_file_operation_items WHERE operation_id=? AND file_type<>'cache')>1",
        [bin2hex(random_bytes(16)),$operation,$operation]);
}

function vz2_log_transaction(bool $begin=false): string {
    static $id=null;
    if($begin || $id===null)$id=bin2hex(random_bytes(16));
    return $id;
}

function vz2_log(mysqli $db,string $action,string $type,int $id,string $title,string $detail='',
    ?int $operation=null,?int $actor=null,?array $changes=null,?int $collection=null,
    ?int $recording=null,?array $origin=null,?array $play=null,?string $batch=null,?int $song=null): void {
    $actor ??= vz2_actor();
    $user=vz2_one($db,'SELECT name FROM users WHERE id=?',[$actor]);
    $environment=VZ2_ENVIRONMENT;
    $files=null;
    $meta=['v'=>1];
    if (!$operation) $meta['transaction_id']=vz2_log_transaction();
    if ($operation) {
        $op=vz2_one($db,'SELECT actor_id,environment,batch_id FROM vz2_file_operations WHERE id=? AND actor_id=?',[$operation,$actor]);
        $batch=$op['batch_id'];
        $environment=$op['environment'];
        if (in_array($action,['audio.removed','attachment.removed','audio.replaced'],true)) $files=1;
        if (in_array($action,['upload_recording.completed','upload_attachment.completed'],true)) {
            $files=(int)vz2_one($db,"SELECT COUNT(*) n FROM vz2_file_operation_items WHERE operation_id=? AND state='done' AND file_type<>'cache'",[$operation])['n'];
        }
    }
    if ($type==='collection' || $type==='recordings') $collection=$id;
    if ($type==='recording' || $type==='tracks') $recording=$id;
    if ($type==='document') {
        $doc=vz2_one($db,'SELECT collection_id,kind,current_revision FROM vz2_documents WHERE id=?',[$id]);
        $collection=$doc['collection_id'];
        $meta['document_kind']=$doc['kind'];
        $meta['revision']=(int)$doc['current_revision'];
    }
    if ($type==='attachment' || $type==='audio') {
        $file=$type==='audio' ? vz2_one($db,'SELECT original_name,recording_id FROM vz2_audio_files WHERE id=?',[$id])
            : vz2_one($db,'SELECT original_name,collection_id FROM vz2_attachments WHERE id=?',[$id]);
        $meta['file']=$file['original_name'];
        $collection=$file['collection_id']??null;
        $recording=$file['recording_id']??null;
    }
    if ($type==='rehearsal_play') {
        $play ??= vz2_rows($db,'SELECT * FROM vz2_rehearsal_plays WHERE id=?',[$id])[0]??null;
        $collection=$play['rehearsal_collection_id']??null;
        $recording=$play['source_recording_id']??$play['clip_recording_id']??null;
        $song=$play['song_collection_id']??null;
    }
    if ($type==='timestamp' && $action!=='timestamp.deleted') $song=vz2_rows($db,'SELECT song_collection_id FROM vz2_timestamps WHERE id=?',[$id])[0]['song_collection_id']??null;
    if ($recording) {
        $rec=vz2_rows($db,'SELECT collection_id,title FROM vz2_recordings WHERE id=?',[$recording])[0]??null;
        $collection ??= $rec['collection_id']??null;
        $meta['recording_id']=$recording;
        $meta['recording_title']=($rec['title']??'') ?: (vz2_rows($db,'SELECT original_name FROM vz2_audio_files WHERE recording_id=? ORDER BY sort_order,id LIMIT 1',[$recording])[0]['original_name']??'');
    }
    if (!empty($song) && $song!==$collection) {
        $meta['song_id']=$song;
        $meta['song_title']=vz2_one($db,'SELECT title FROM vz2_collections WHERE id=?',[$song])['title'];
    }
    if ($collection) {
        $parent=vz2_one($db,'SELECT kind,title FROM vz2_collections WHERE id=?',[$collection]);
        $meta['collection_kind']=$parent['kind'];
    }
    if ($origin && $origin['id']!==$collection) {
        $meta+=['from_id'=>$origin['id'],'from_kind'=>$origin['kind'],'from_title'=>$origin['title']];
    }
    if ($action==='history.reassigned') $changes=['song_collection_id'];
    if ($action==='audio.replaced') $changes=['audio'];
    if ($changes!==null && isset(VZ2_CHANGE_FIELDS[$action])) {
        $meta['changed']=array_values(array_intersect(VZ2_CHANGE_FIELDS[$action],$changes));
    }
    vz2_query($db,'INSERT INTO vz2_activity_log (actor_id,actor_name,occurred_at,environment,action,target_type,target_id,target_title,detail,operation_id,
        collection_id_snapshot,collection_title_snapshot,metadata_json,batch_id,processed_files)
        VALUES (?,?,UTC_TIMESTAMP(),?,?,?,?,?,?,?,?,?,?,?,?)',
        [$actor,$user['name'],$environment,$action,$type,$id,$title,$detail,$operation,$collection,$parent['title']??null,
         json_encode($meta,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$batch,$files]);
}
