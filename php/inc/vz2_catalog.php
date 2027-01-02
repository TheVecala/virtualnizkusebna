<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_storage.php';
require_once __DIR__.'/vz2_song_map.php';
require_once __DIR__.'/vz2_timestamps.php';

function vz2_file_public(array $f,string $type,?string $verifiedRoot=null):array {
    $status=$f['state'];
    $available=false;
    if($status==='available'){
        try{
            $available=is_file(vz2_path($f['relative_path'],false,$verifiedRoot));
            if(!$available)$status='missing';
        }catch(Vz2Error $e){
            if($e->status!==422)throw $e;
            $status='unsafe_path';
        }
    }
    $format=$type==='audio'?($f['format']??pathinfo($f['original_name'],PATHINFO_EXTENSION)):pathinfo($f['original_name'],PATHINFO_EXTENSION);
    $displayName=$f['title']?:$f['original_name'];
    if($format!=='' && !str_ends_with(strtolower($displayName),'.'.strtolower($format)))$displayName.='.'.$format;
    return ['id'=>(int)$f['id'],'title'=>$f['title'],'display_name'=>$displayName,'original_name'=>$f['original_name'],
        'format'=>$format,'mime_type'=>$f['mime_type'],'byte_size'=>(int)$f['byte_size'],
        'sha256'=>$f['sha256'],'duration_ms'=>isset($f['duration_ms'])?(int)$f['duration_ms']:null,
        'sort_order'=>(int)($f['sort_order']??0),'state'=>$status,'deleted_at'=>$f['deleted_at'],
        'deleted_by'=>$f['deleted_by']===null?null:(int)$f['deleted_by'],
        'url'=>$available?'php/ajax/vz2_files.php?type='.$type.'&id='.$f['id'].'&hash='.$f['sha256']:null];
}
function vz2_recording_display_name(array $recording):string {
    $names=array_values(array_filter(array_map(fn($f)=>$f['display_name']??($f['original_name']?:$f['title']),$recording['files']??[])));
    return $names?implode(', ',$names):($recording['title']?:'Nahrávka');
}
function vz2_catalog():array {
    $db=vz2_db();vz2_root();
    $collections=vz2_rows($db,'SELECT c.*,u.name author FROM vz2_collections c JOIN users u ON u.id=c.created_by ORDER BY '.vz2_collection_order('c'));
    $mapMeters = vz2_song_map_meter_index($db);
    $canEditDetails=auth_is_admin() || ma_pravo('comment');
    foreach($collections as &$c){
        if (isset($mapMeters[$c['id']])) $c['map_meters'] = $mapMeters[$c['id']];
        $c=array_replace($c,vz2_song_details_decode($c));unset($c['storage_slug']);
        $c['can_edit']=auth_is_admin() || (ma_pravo('rename_val') && (int)$c['created_by']===(int)($_SESSION['user_id']??0));
        $c['can_edit_details']=$canEditDetails;
    }unset($c);
    $recordings=vz2_rows($db,'SELECT r.*,u.name author,s.name summary_author,e.name summary_editor FROM vz2_recordings r JOIN users u ON u.id=r.created_by LEFT JOIN users s ON s.id=r.summary_created_by LEFT JOIN users e ON e.id=r.summary_updated_by ORDER BY r.collection_id,r.sort_order,r.id');
    $timestamps=vz2_timestamp_entries_by_recording($db,$recordings);
    $allFiles=vz2_rows($db,'SELECT * FROM vz2_audio_files ORDER BY recording_id,sort_order,id');$byRecording=[];
    foreach($allFiles as $f)$byRecording[$f['recording_id']][]=vz2_file_public($f,'audio');
    foreach($recordings as &$r){
        unset($r['storage_dir']);$r['files']=$byRecording[$r['id']]??[];
        $r['can_edit']=auth_is_admin() || (ma_pravo('edit_recording_label') && (int)$r['created_by']===(int)($_SESSION['user_id']??0));
        $r['can_remove']=auth_is_admin() || (ma_pravo('delete_file') && (int)$r['created_by']===(int)($_SESSION['user_id']??0));
        $r['can_replace']=$r['can_remove'] && (auth_is_admin() || ma_pravo('upload'));
        $r['can_move']=auth_is_admin() || (ma_pravo('move_file') && (int)$r['created_by']===(int)($_SESSION['user_id']??0));
        $states=array_column($r['files'],'state');
        $r['audio_state']=$states && count(array_unique($states))===1?$states[0]:'partial';
        $r['timestamps']=$timestamps[$r['id']]??[];
        $r['annotation_version']=1;$r['annotations']=vz2_timestamp_annotations($r,$r['timestamps']);
    }unset($r);
    $attachments=vz2_rows($db,'SELECT a.*,u.name author FROM vz2_attachments a JOIN users u ON u.id=a.created_by ORDER BY a.id');
    foreach($attachments as &$a){$a=array_merge($a,vz2_file_public($a,'attachment'));unset($a['relative_path']);
        $a['can_edit']=auth_is_admin() || (ma_pravo('edit_recording_label') && (int)$a['created_by']===(int)($_SESSION['user_id']??0));
        $a['can_remove']=auth_is_admin() || (ma_pravo('delete_file') && (int)$a['created_by']===(int)($_SESSION['user_id']??0));
        $a['can_move']=auth_is_admin() || (ma_pravo('move_file') && (int)$a['created_by']===(int)($_SESSION['user_id']??0));
    }unset($a);
    $ops=vz2_rows($db,"SELECT id,target_id,target_type,target_title,action,state,error_code,actor_id FROM vz2_file_operations WHERE state<>'completed'".(auth_is_admin()?'':' AND actor_id=?').' ORDER BY id DESC',auth_is_admin()?[]:[(int)($_SESSION['user_id']??0)]);
    $counted = vz2_counted_play_sql();
    $links=vz2_rows($db,"SELECT p.id,p.song_collection_id,p.rehearsal_collection_id,p.source_recording_id,p.clip_recording_id,p.start_timestamp_id,p.end_timestamp_id,st.time_ms start_ms,st.body start_body,et.time_ms end_ms
        FROM vz2_rehearsal_plays p LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id
        LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id WHERE $counted ORDER BY p.id");
    foreach($links as &$link)foreach(['id','song_collection_id','rehearsal_collection_id','source_recording_id','clip_recording_id','start_timestamp_id','end_timestamp_id','start_ms','end_ms'] as $key)$link[$key]=$link[$key]===null?null:(int)$link[$key];
    unset($link);
    return ['collections'=>$collections,'orders'=>vz2_rows($db,'SELECT * FROM vz2_collection_orders'),
        'recordings'=>$recordings,'recording_links'=>$links,'attachments'=>$attachments,'operations'=>$ops];
}
function vz2_mixer(?int $id=null):array {
    $catalog=vz2_catalog();$items=[];
    foreach($catalog['recordings'] as $r){
        if($r['kind']!=='multitrack' || $r['lifecycle']!=='active' || ($id!==null && (int)$r['id']!==$id))continue;
        $tracks=[];
        foreach($r['files'] as $f)$tracks[]=['file'=>'a'.$f['id'].'.'.$f['format'],'name'=>$f['display_name'],'originalName'=>$f['original_name'],'order'=>$f['sort_order'],
            'url'=>rtrim(SITE_URL,'/').'/php/ajax/vz2_files.php?type=audio&id='.$f['id'].'&hash='.$f['sha256'],
            'fileId'=>$f['id'],'byteSize'=>$f['byte_size'],'sha256'=>$f['sha256'],'unavailable'=>$f['state']!=='available'];
        $items[]=['id'=>(string)$r['id'],'name'=>vz2_recording_display_name($r),'version'=>1,'created'=>str_replace(' ','T',$r['created_at']).'Z',
            'audioDeleted'=>$r['audio_state']==='deleted','audioUnavailable'=>$r['audio_state']!=='available',
            'audioPartial'=>$r['audio_state']==='partial' && in_array('available',array_column($r['files'],'state'),true),'tracks'=>$tracks,
            'metadataUrl'=>'php/ajax/vz2.php?action=mixer&id='.$r['id']];
    }
    if($id!==null){if(!$items)throw new Vz2Error('Vícestopá nahrávka neexistuje.',404);return ['multitrack'=>$items[0]];}
    return ['multitracks'=>$items];
}
