<?php
declare(strict_types=1);

// Aggregate UTC hours first. This keeps local calendar boundaries correct even
// when the database has no timezone tables (including the repeated autumn hour).
function vz2_activity_series(array $hours,array $bounds): array {
    $zone=new DateTimeZone('Europe/Prague');
    $local=static fn($time)=>(new DateTimeImmutable($time,new DateTimeZone('UTC')))->setTimezone($zone)->setTime(0,0);
    if(!$hours)return ['unit'=>'day','values'=>[]];
    $start=$local($bounds[0]??$hours[0]['hour_utc']);
    $end=$bounds[1] ? $local($bounds[1])->modify('-1 day') : $local(end($hours)['hour_utc']);
    $days=$start->diff($end)->days+1;
    $unit=$days<=45?'day':($days<=210?'week':'month');
    $anchor=static fn($date)=>match($unit){
        'day'=>$date,'week'=>$date->modify('monday this week'),'month'=>$date->modify('first day of this month')
    };
    $values=[];
    // Avoid materialising centuries of empty buckets for an arbitrary custom range.
    if($days<=3660)for($date=$anchor($start);$date<=$end;$date=$date->modify("+1 $unit")){
        $values[$date->format('Y-m-d')]=0;
    }
    foreach($hours as $hour){
        $key=$anchor($local($hour['hour_utc']))->format('Y-m-d');
        $values[$key]=($values[$key]??0)+(int)$hour['n'];
    }
    $rows=[];
    foreach($values as $key=>$count){
        $date=new DateTimeImmutable($key,$zone);
        $from=max($start,$date);
        $to=min($end,$date->modify("+1 $unit")->modify('-1 day'));
        $rows[]=['label'=>$from->format('j. n. Y').($to>$from?' – '.$to->format('j. n. Y'):''),
            'count'=>$count,'from'=>$from->format('Y-m-d'),'to'=>$to->format('Y-m-d')];
    }
    return ['unit'=>$unit,'values'=>$rows];
}

function vz2_activity_summary(mysqli $db,string $filter,array $params,array $bounds): array {
    $source=vz2_activity_source();
    $base="FROM $source WHERE $filter";
    $totals=vz2_one($db,"SELECT COUNT(*) events_count,
        COUNT(DISTINCT actor_id,environment,operation_id) file_ops,
        COUNT(DISTINCT actor_id,environment,IF(operation_id IS NULL,JSON_VALUE(valid_meta,'$.transaction_id'),NULL)) other_ops,
        COUNT(DISTINCT actor_id,environment,batch_id) batches,
        SUM(processed_files) files,
        COUNT(IF(valid_meta IS NULL,1,NULL)) legacy_count,
        COUNT(IF(operation_id IS NULL AND JSON_VALUE(valid_meta,'$.transaction_id') IS NULL,1,NULL)) unknown_ops
        $base",$params);
    $legacy=(int)$totals['legacy_count'];
    $ops=(int)$totals['file_ops']+(int)$totals['other_ops'];
    $result=['events'=>(int)$totals['events_count'],'operations'=>$ops?:($totals['unknown_ops']?null:0),
        'unknown_operations'=>(int)$totals['unknown_ops'],'legacy'=>$legacy,
        'batches'=>$totals['batches']?:($legacy?null:0),
        'files'=>$totals['files']===null?null:(int)$totals['files']];
    foreach(['actor'=>['actor_id','actor_name'],'object'=>['target_type',null],'environment'=>['environment',null],
        'song'=>['song_key','song_label'],'rehearsal'=>['rehearsal_key','rehearsal_label']] as $group=>[$field,$label]){
        // Use the last matching event's label, never a current title from the catalogue.
        $sql="SELECT $field k,COUNT(*) n,MAX(id) latest $base GROUP BY $field";
        if($label)$sql="SELECT g.k,g.n,events.$label label FROM ($sql) g JOIN $source ON events.id=g.latest";
        $result[$group]=[];
        foreach(vz2_rows($db,$sql.' ORDER BY n DESC,k',$params) as $row){
            $key=$row['k'];
            $name=match($group){
                'object'=>VZ2_LOG_OBJECTS[$key]??$key,
                'environment'=>$key==='alpha'?'Alfa':'Beta',
                default=>$key===null?'Bez vazby nebo nezjištěno':$row['label'].' (#'.$key.')'
            };
            $result[$group][]=['key'=>$key,'label'=>$name,'count'=>(int)$row['n']];
        }
    }
    $counts=[];
    foreach(vz2_rows($db,"SELECT action,COUNT(*) n $base GROUP BY action",$params) as $row){
        $key=VZ2_LOG_ACTIONS[$row['action']][0]??'other';
        $counts[$key]=($counts[$key]??0)+(int)$row['n'];
    }
    $result['category']=[];
    arsort($counts);
    foreach($counts as $key=>$count)$result['category'][]=['key'=>$key,'label'=>VZ2_LOG_CATEGORIES[$key][0],'count'=>$count];
    $hours=vz2_rows($db,"SELECT DATE_FORMAT(occurred_at,'%Y-%m-%d %H:00:00') hour_utc,COUNT(*) n $base GROUP BY hour_utc ORDER BY hour_utc",$params);
    return $result+vz2_activity_series($hours,$bounds);
}
