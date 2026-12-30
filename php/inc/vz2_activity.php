<?php
declare(strict_types=1);

const VZ2_LOG_CATEGORIES = [
    'add'=>['Přidání','plus'], 'edit'=>['Úprava','pencil'], 'remove'=>['Odstranění','trash'],
    'file'=>['Nahrání nebo nahrazení','upload'], 'other'=>['Ostatní','adjustments-horizontal']
];
const VZ2_LOG_OBJECTS = [
    'beat_template'=>'Šablona nástrojů', 'collection'=>'Skladba nebo zkouška', 'recording'=>'Nahrávka', 'attachment'=>'Příloha',
    'audio'=>'Zvukový soubor', 'timestamp'=>'Časová značka', 'document'=>'Dokument',
    'rehearsal_play'=>'Zahrání', 'playlist'=>'Playlist', 'discussion_post'=>'Příspěvek',
    'user'=>'Účet', 'auth_settings'=>'Přístup hosta', 'collections'=>'Seznam skladeb nebo zkoušek',
    'recordings'=>'Seznam nahrávek', 'tracks'=>'Seznam stop'
];
const VZ2_LOG_ACTIONS = [
    'beat_template.created'=>['add','vytvořil šablonu nástrojů'],
    'beat_template.updated'=>['edit','upravil šablonu nástrojů'],
    'collection.created'=>['add','vytvořil položku'],
    'collection.renamed'=>['edit','přejmenoval položku na'],
    'collection.archived'=>['remove','archivoval skladbu'],
    'song.details_updated'=>['edit','upravil údaje skladby'],
    'rehearsal.description_updated'=>['edit','upravil popis zkoušky'],
    'best_takes.saved'=>['edit','uložil výběr zahrání skladby'],
    'recording.created'=>['add','přidal nahrávku'],
    'recording.moved'=>['edit','přesunul nahrávku'],
    'recording.updated'=>['edit','upravil nahrávku'],
    'attachment.moved'=>['edit','přesunul přílohu'],
    'attachment.updated'=>['edit','upravil přílohu'],
    'attachment.removed'=>['remove','odstranil přílohu'],
    'audio.renamed'=>['edit','přejmenoval stopu na'],
    'audio.removed'=>['remove','odstranil zvukový soubor'],
    'audio.replaced'=>['file','nahradil zvukový soubor'],
    'upload_recording.completed'=>['file','nahrál nahrávku'],
    'upload_attachment.completed'=>['file','nahrál přílohu'],
    'remove_audio.completed'=>['remove','odstranil zvuk nahrávky'],
    'remove_attachment.completed'=>['remove','dokončil odstranění přílohy'],
    'delete_recording.completed'=>['remove','smazal nahrávku'],
    'delete_collection.completed'=>['remove','smazal položku'],
    'collections.reordered'=>['edit','změnil pořadí v seznamu'],
    'recordings.reordered'=>['edit','změnil pořadí nahrávek v'],
    'tracks.reordered'=>['edit','změnil pořadí stop v nahrávce'],
    'timestamp.created'=>['add','přidal značku v nahrávce'],
    'timestamp.updated'=>['edit','upravil značku v nahrávce'],
    'timestamp.deleted'=>['remove','odstranil značku v nahrávce'],
    'history.created'=>['add','přidal zahrání'],
    'history.updated'=>['edit','upravil zahrání'],
    'history.reassigned'=>['edit','změnil přiřazení zahrání'],
    'history.unassigned'=>['edit','zrušil přiřazení zahrání'],
    'history.deleted'=>['remove','odstranil zahrání'],
    'document.version_created'=>['edit','uložil verzi dokumentu'],
    'discussion.post_created'=>['add','přidal příspěvek do diskuse'],
    'discussion.post_updated'=>['edit','upravil příspěvek v diskusi'],
    'discussion.post_deleted'=>['remove','odstranil příspěvek z diskuse'],
    'playlist.create'=>['add','vytvořil playlist'],
    'playlist.save'=>['edit','uložil playlist'],
    'playlist.deleted'=>['remove','odstranil playlist'],
    'user.created'=>['add','vytvořil účet'],
    'user.updated'=>['edit','upravil účet'],
    'auth.guest_changed'=>['other','změnil nastavení']
];

// Never forward the raw extension, including on a future or malformed row.
function vz2_activity_properties(array $row): array {
    $meta=json_decode($row['metadata_json']??'',true,6);
    if (!is_array($meta) || ($meta['v']??null)!==1 || !isset(VZ2_LOG_ACTIONS[$row['action']])) return [];
    $result=[];
    $parent=match($meta['collection_kind']??null){'song'=>'Skladba','rehearsal'=>'Zkouška',default=>null};
    if($parent && $row['collection_id_snapshot']) $result[$parent]=$row['collection_title_snapshot'].' (#'.$row['collection_id_snapshot'].')';
    $type=$row['target_type'];
    if(in_array($type,['recording','tracks','audio','timestamp','rehearsal_play'],true)
        && is_int($meta['recording_id']??null) && is_string($meta['recording_title']??null))
        $result['Nahrávka']=$meta['recording_title'].' (#'.$meta['recording_id'].')';
    if(in_array($type,['timestamp','rehearsal_play'],true) && is_int($meta['song_id']??null) && is_string($meta['song_title']??null))
        $result['Přiřazená skladba']=$meta['song_title'].' (#'.$meta['song_id'].')';
    if(in_array($type,['audio','attachment'],true) && is_string($meta['file']??null)) $result['Soubor']=$meta['file'];
    if(in_array($row['action'],['recording.moved','attachment.moved'],true) && is_int($meta['from_id']??null) && is_string($meta['from_title']??null))
        $result['Odkud']=$meta['from_title'].' (#'.$meta['from_id'].')';
    if($type==='document' && is_string($meta['document_kind']??null) && is_int($meta['revision']??null)){
        $result['Dokument']=['lyrics_chords'=>'Text a akordy','song_map'=>'Mapa skladby','rehearsal_starts'=>'Začátky','tablature'=>'Tabulatura'][$meta['document_kind']]??'Dokument';
        $result['Revize']=$meta['revision'];
    }
    $allowed=VZ2_CHANGE_FIELDS[$row['action']]??[];
    if($allowed && is_array($meta['changed']??null) && array_is_list($meta['changed'])){
        $names=[];
        foreach($meta['changed'] as $field){
            if(!in_array($field,$allowed,true))return [];
            $names[]=VZ2_CHANGE_LABELS[$field];
        }
        $result['Změněná pole']=$names?implode(', ',$names):'Bez změny sledovaných polí';
    }
    if($row['processed_files']!==null) $result['Zpracované soubory']=$row['processed_files'];
    return $result;
}

function vz2_activity_entry(array $row): array {
    $row['properties']=vz2_activity_properties($row);
    unset($row['metadata_json']);
    [$category,$verb] = VZ2_LOG_ACTIONS[$row['action']] ?? ['other','provedl změnu'];
    $object = VZ2_LOG_OBJECTS[$row['target_type']] ?? 'Jiný objekt';
    if ($row['target_type'] === 'collection' && isset($row['target']['kind'])) {
        $song = $row['target']['kind'] === 'song';
        $object = $song ? 'Skladba' : 'Zkouška';
        $verb = str_replace('položku',$song ? 'skladbu' : 'zkoušku',$verb);
    }
    $local = (new DateTimeImmutable($row['occurred_at'], new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('Europe/Prague'));
    return $row + [
        'category'=>$category, 'icon'=>VZ2_LOG_CATEGORIES[$category][1], 'verb'=>$verb,
        'object'=>$object,
        'day'=>$local->format('Y-m-d'), 'time'=>$local->format('H:i'), 'exact'=>$local->format('j. n. Y H:i:s T')
    ];
}

function vz2_activity_day($value): DateTimeImmutable {
    $day = is_string($value) && preg_match('/\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z/',$value) ? DateTimeImmutable::createFromFormat('!Y-m-d', $value, new DateTimeZone('Europe/Prague')) : false;
    if (!$day || $day->format('Y-m-d') !== $value || $value < '1001-01-01' || $value > '9999-12-30') {
        throw new Vz2Error('Zkontrolujte zadané datum.');
    }
    return $day;
}

function vz2_activity_bounds(array $query, DateTimeImmutable $day): array {
    [$from,$to] = match ($query['period'] ?? '') {
        '' => [null,null],
        'today' => [$day,$day],
        'yesterday' => [$day->modify('-1 day'),$day->modify('-1 day')],
        'week' => [$day->modify('-6 days'),$day],
        'month' => [$day->modify('-29 days'),$day],
        'custom' => [vz2_activity_day($query['from'] ?? null), vz2_activity_day($query['to'] ?? null)],
        default => throw new Vz2Error('Neplatné období.')
    };
    if ($from > $to) throw new Vz2Error('Začátek období musí předcházet konci.');
    $utc = new DateTimeZone('UTC');
    return [$from?->setTimezone($utc)->format('Y-m-d H:i:s'), $to?->modify('+1 day')->setTimezone($utc)->format('Y-m-d H:i:s')];
}

// The parent and assigned song are separate dimensions. A move belongs to
// its destination. Broken or unsupported extensions have no secondary identity.
function vz2_activity_source(): string {
    return "(SELECT x.*,
        IF(parent_kind='song',collection_id_snapshot,assigned) song_key,
        IF(parent_kind='song',collection_title_snapshot,assigned_title) song_label,
        IF(parent_kind='rehearsal',collection_id_snapshot,NULL) rehearsal_key,
        IF(parent_kind='rehearsal',collection_title_snapshot,NULL) rehearsal_label
        FROM (SELECT a.*, JSON_VALUE(valid_meta,'$.collection_kind') parent_kind,
            IF(target_type IN ('timestamp','rehearsal_play') AND JSON_VALUE(valid_meta,'$.song_id') REGEXP '^[1-9][0-9]{0,9}$',
                CAST(JSON_VALUE(valid_meta,'$.song_id') AS UNSIGNED),NULL) assigned,
            JSON_VALUE(valid_meta,'$.song_title') assigned_title
            FROM (SELECT l.*,IF(JSON_TYPE(JSON_EXTRACT(IF(JSON_VALID(metadata_json),metadata_json,NULL),'$.v'))='INTEGER' AND JSON_EXTRACT(IF(JSON_VALID(metadata_json),metadata_json,NULL),'$.v')=1,
                metadata_json,NULL) valid_meta FROM vz2_activity_log l) a) x) events";
}

function vz2_activity_options(mysqli $db): array {
    $options = ['actor'=>[], 'object'=>[], 'category'=>[]];
    $source=vz2_activity_source();
    foreach(['song','rehearsal'] as $kind){
        $options[$kind]=[];
        $sql="SELECT {$kind}_key k,{$kind}_label label FROM $source
            JOIN (SELECT MAX(id) latest FROM $source WHERE {$kind}_key IS NOT NULL GROUP BY {$kind}_key) s ON id=latest ORDER BY label,k";
        foreach(vz2_rows($db,$sql) as $row) $options[$kind][]=[$row['k'],$row['label'].' (#'.$row['k'].')'];
    }
    $actors = vz2_rows($db, 'SELECT actor_id,actor_name FROM vz2_activity_log
        JOIN (SELECT MAX(id) last_id FROM vz2_activity_log GROUP BY actor_id) latest ON id=last_id ORDER BY actor_name,actor_id');
    foreach ($actors as $actor) {
        $options['actor'][] = [$actor['actor_id'], $actor['actor_name'].' (#'.$actor['actor_id'].')'];
    }
    $types = $categories = [];
    foreach (vz2_rows($db, 'SELECT DISTINCT target_type,action FROM vz2_activity_log') as $row) {
        $type = $row['target_type'];
        $types[$type] = VZ2_LOG_OBJECTS[$type] ?? $type;
        $categories[VZ2_LOG_ACTIONS[$row['action']][0] ?? 'other'] = true;
    }
    asort($types);
    foreach ($types as $key=>$label) $options['object'][] = [$key,$label];
    foreach (VZ2_LOG_CATEGORIES as $key=>[$label]) {
        if (isset($categories[$key])) $options['category'][] = [$key,$label];
    }
    return $options;
}

function vz2_activity_filters(array $query, DateTimeImmutable $today): array {
    $where = []; $params = [];
    foreach(['song','rehearsal'] as $kind){
        if(isset($query[$kind])){
            $where[]=$kind.'_key=?';
            $params[]=vz2_id($query[$kind]);
        }
    }
    if(isset($query['environment'])){
        if(!in_array($query['environment'],['alpha','beta'],true)) throw new Vz2Error('Neplatné prostředí.');
        $where[]='environment=?';
        $params[]=$query['environment'];
    }
    if (isset($query['actor'])) {
        $where[] = 'actor_id=?';
        $params[] = vz2_id($query['actor']);
    }
    if (isset($query['object'])) {
        $where[] = 'target_type=?';
        $params[] = vz2_text($query['object'],40);
    }
    if (isset($query['category'])) {
        $category = $query['category'];
        if (!is_string($category) || !isset(VZ2_LOG_CATEGORIES[$category])) throw new Vz2Error('Neplatný druh operace.');
        // Unknown actions belong to "other" as well.
        $other = $category === 'other';
        $actions = array_keys(array_filter(VZ2_LOG_ACTIONS, fn($a) => ($a[0] === $category) !== $other));
        $where[] = 'action '.($other ? 'NOT ' : '').'IN ('.implode(',',array_fill(0,count($actions),'?')).')';
        array_push($params,...$actions);
    }
    $term = vz2_text($query['q'] ?? '',200,true);
    if ($term !== '') {
        $where[] = '(LOCATE(?,target_title)>0 OR LOCATE(?,actor_name)>0 OR LOCATE(?,detail)>0 OR LOCATE(?,collection_title_snapshot)>0 OR LOCATE(?,song_label)>0)';
        array_push($params,$term,$term,$term,$term,$term);
    }
    [$from,$until] = vz2_activity_bounds($query,$today);
    if ($from) {
        $where[] = 'occurred_at>=? AND occurred_at<?';
        array_push($params,$from,$until);
    }
    return [$where,$params];
}

// Keep BIGINT IDs as decimal strings across PHP and JavaScript.
function vz2_activity_id($value): string {
    if (!is_string($value) || !preg_match('/\A[1-9][0-9]{0,19}\z/', $value)
        || (strlen($value) === 20 && strcmp($value,'18446744073709551615') > 0)) throw new Vz2Error('Neplatné číslo záznamu.');
    return $value;
}

// Resolve the visible page in one batch. Never interpret a title or detail as an ID.
function vz2_activity_targets(mysqli $db, array $ids): array {
    if (!$ids) return [];
    $marks = implode(',',array_fill(0,count($ids),'CAST(? AS UNSIGNED)'));
    $rows = vz2_rows($db,"SELECT l.id,l.action,l.target_type,l.target_id,
            c.id collection_id,c.kind,d.kind document_kind,r.id recording_id,
            t.id timestamp_id,t.kind marker_kind,t.paired_timestamp_id,
            a.id attachment_id,p.id playlist_id
        FROM vz2_activity_log l
        LEFT JOIN vz2_discussion_posts post ON l.target_type='discussion_post' AND post.id=l.target_id
        LEFT JOIN vz2_discussion_threads thread ON thread.id=post.thread_id
        LEFT JOIN vz2_playlists p ON l.target_type='playlist' AND p.id=l.target_id
        LEFT JOIN vz2_documents d ON l.target_type='document' AND d.id=l.target_id
        LEFT JOIN vz2_attachments a ON l.target_type='attachment' AND a.id=l.target_id AND a.state='available'
        LEFT JOIN vz2_audio_files f ON l.target_type='audio' AND f.id=l.target_id AND f.state='available'
        LEFT JOIN vz2_rehearsal_plays h ON l.target_type='rehearsal_play' AND h.id=l.target_id
        LEFT JOIN vz2_timestamps t ON t.id=IF(l.target_type='timestamp',l.target_id,h.start_timestamp_id)
        LEFT JOIN vz2_recordings r ON r.lifecycle='active' AND r.id=CASE
            WHEN l.target_type IN ('recording','tracks') THEN l.target_id
            ELSE COALESCE(t.recording_id,f.recording_id,h.clip_recording_id) END
        LEFT JOIN vz2_collections c ON c.lifecycle='active' AND c.id=CASE
            WHEN l.target_type IN ('collection','recordings') THEN l.target_id
            ELSE COALESCE(r.collection_id,d.collection_id,a.collection_id,thread.collection_id) END
        WHERE l.id IN ($marks)",$ids);
    $targets = [];
    foreach ($rows as $row) {
        $action = $row['action'];
        if (!isset(VZ2_LOG_ACTIONS[$action]) || (VZ2_LOG_ACTIONS[$action][0] === 'remove' && $action !== 'remove_audio.completed')) continue;
        $id = $row['id'];
        if ($row['playlist_id']) {
            $targets[$id] = ['playlist_id'=>$row['playlist_id'],'label'=>'Otevřít playlist'];
            continue;
        }
        if (!$row['collection_id']) continue;
        $target = ['collection_id'=>$row['collection_id'], 'kind'=>$row['kind']];
        if ($row['target_type']==='discussion_post') {
            $target+=['panel'=>'discussion','label'=>'Otevřít diskusi'];
        } elseif ($row['timestamp_id']) {
            $marker = $row['marker_kind']==='song_end' ? ($row['paired_timestamp_id'] ?? $row['timestamp_id']) : $row['timestamp_id'];
            $target += ['recording_id'=>$row['recording_id'],'segment_id'=>'t'.$marker,'label'=>'Otevřít úsek'];
        } elseif ($row['recording_id']) {
            $target += ['recording_id'=>$row['recording_id'],'label'=>'Najít nahrávku'];
        } elseif ($row['attachment_id']) {
            $target += ['attachment_id'=>$row['attachment_id'],'label'=>'Najít přílohu'];
        } elseif ($row['document_kind']) {
            if ($row['document_kind']==='song_map' && $row['kind']==='song') {
                $target += ['panel'=>'tablature','label'=>'Otevřít mapu skladby'];
            } elseif ($row['document_kind']==='lyrics_chords') {
                $target += ['panel'=>'lyrics','label'=>'Otevřít dokument'];
            } else continue;
        } elseif ($row['target_type']==='recordings') {
            $target += ['panel'=>'recordings','label'=>'Otevřít nahrávky'];
        } else {
            $target['label'] = $row['kind']==='song' ? 'Otevřít skladbu' : 'Otevřít zkoušku';
        }
        $targets[$id] = $target;
    }
    return $targets;
}

function vz2_activity_page(mysqli $db, array $query): array {
    if (isset($query['access'])) return ['userId'=>vz2_actor()];
    if (isset($query['target'])) {
        $id = vz2_activity_id($query['target']);
        return ['target'=>vz2_activity_targets($db,[$id])[$id] ?? null,'userId'=>vz2_actor()];
    }
    $today = isset($query['day']) ? vz2_activity_day($query['day']) : new DateTimeImmutable('today', new DateTimeZone('Europe/Prague'));
    $snapshot = isset($query['snapshot']) ? vz2_activity_id($query['snapshot'])
        : (string)vz2_one($db,'SELECT COALESCE(MAX(id),0) last_id FROM vz2_activity_log')['last_id'];
    [$where,$params] = vz2_activity_filters($query,$today);
    $where[] = 'id<=CAST(? AS UNSIGNED)';
    $params[] = $snapshot;
    $children = isset($query['operation']) || isset($query['batch']);
    if (isset($query['batch'])) {
        if(!is_string($query['batch']) || !preg_match('/^[a-f0-9]{32}$/D',$query['batch']) || !in_array($query['group_env']??null,['alpha','beta'],true))
            throw new Vz2Error('Neplatná dávka.');
        $where[]='batch_id=? AND actor_id=? AND environment=?';
        array_push($params,$query['batch'],vz2_id($query['group_actor']??null),$query['group_env']);
    } elseif ($children) {
        $where[] = 'operation_id=? AND actor_id=?';
        array_push($params,vz2_id($query['operation']),vz2_id($query['group_actor'] ?? null));
        if(isset($query['group_env'])){
            if(!in_array($query['group_env'],['alpha','beta'],true)) throw new Vz2Error('Neplatné prostředí.');
            $where[]='environment=?';
            $params[]=$query['group_env'];
        }
    }
    $filter = implode(' AND ',$where);
    $source=isset($query['song']) || isset($query['rehearsal']) || isset($query['q']) ? vz2_activity_source() : 'vz2_activity_log';
    $mode=$query['mode']??'timeline';
    if(!in_array($mode,['timeline','table','summary','charts'],true))throw new Vz2Error('Neplatné zobrazení.');
    if ($mode==='summary' || $mode==='charts') {
        require_once __DIR__.'/vz2_activity_summary.php';
        $result=['summary'=>vz2_activity_summary($db,$filter,$params,vz2_activity_bounds($query,$today)),
            'snapshot'=>$snapshot,'today'=>$today->format('Y-m-d'),'userId'=>vz2_actor()];
        if(isset($query['options']))$result['options']=vz2_activity_options($db);
        return $result;
    }
    $table=$mode==='table' && !$children;
    $order='occurred_at DESC,id DESC';
    $offset=0;
    if($table){
        $field=match($query['sort']??'time'){
            'time'=>'occurred_at','actor'=>'actor_name','action'=>'action','title'=>'target_title',
            'collection'=>'collection_title_snapshot','environment'=>'environment',
            default=>throw new Vz2Error('Neplatné řazení.')
        };
        $dir=match($query['direction']??'desc'){'asc'=>'ASC','desc'=>'DESC',default=>throw new Vz2Error('Neplatný směr.')};
        $order="$field $dir,id $dir";
        if(isset($query['offset']))$offset=vz2_id($query['offset']);
    }
    $cursor = '';
    if (!$table && isset($query['before'])) {
        $before = vz2_activity_id($query['before']);
        $time = vz2_one($db,'SELECT occurred_at FROM vz2_activity_log WHERE id=CAST(? AS UNSIGNED)',[$before])['occurred_at'];
        $cursor = ' AND (occurred_at<? OR (occurred_at=? AND id<CAST(? AS UNSIGNED)))';
        array_push($params,$time,$time,$before);
    }
    // Rank before pagination. Apply the cursor after ranking, otherwise an older
    // member of a group would appear again as the head of the next page.
    if ($children) {
        $sql = "SELECT l.*,1 group_size FROM vz2_activity_log l JOIN (SELECT id child_id FROM $source WHERE $filter $cursor ORDER BY occurred_at DESC,id DESC LIMIT 51) c ON l.id=c.child_id ORDER BY occurred_at DESC,id DESC";
    } else {
        $extra=$table && $field!=='occurred_at' ? ",$field" : '';
        $outer=$table ? "l.$field $dir,l.id $dir" : 'l.occurred_at DESC,l.id DESC';
        $sql = "SELECT l.*,p.group_size FROM (
            SELECT id,occurred_at,group_size $extra FROM (
                SELECT id,occurred_at $extra,
                    ROW_NUMBER() OVER (op ORDER BY occurred_at DESC,id DESC) AS position_in_group,
                    COUNT(*) OVER op AS group_size
                FROM $source WHERE $filter
                WINDOW op AS (PARTITION BY actor_id,environment,batch_id,IF(batch_id IS NULL,operation_id,NULL),IF(operation_id IS NULL AND batch_id IS NULL,id,0))
            ) ranked WHERE position_in_group=1 $cursor
            ORDER BY $order LIMIT 51 OFFSET $offset
        ) p JOIN vz2_activity_log l ON l.id=p.id ORDER BY $outer";
    }
    $entries = vz2_rows($db,$sql,$params);
    $more = count($entries) > 50;
    if ($more) array_pop($entries);
    $targets = vz2_activity_targets($db,array_column($entries,'id'));
    foreach ($entries as &$entry) {
        $entry['id'] = (string)$entry['id'];
        $entry['target'] = $targets[$entry['id']] ?? null;
    }
    unset($entry);
    $result = ['entries'=>array_map('vz2_activity_entry',$entries), 'today'=>$today->format('Y-m-d'),
        'yesterday'=>$today->modify('-1 day')->format('Y-m-d'), 'userId'=>vz2_actor(), 'snapshot'=>$snapshot,
        'before'=>$more ? ($table ? $offset+50 : end($entries)['id']) : null];
    if (isset($query['options'])) $result['options'] = vz2_activity_options($db);
    return $result;
}
