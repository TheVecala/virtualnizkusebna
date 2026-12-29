<?php
declare(strict_types=1);

const VZ2_LOG_CATEGORIES = [
    'add'=>['Přidání','plus'], 'edit'=>['Úprava','pencil'], 'remove'=>['Odstranění','trash'],
    'file'=>['Nahrání nebo nahrazení','upload'], 'other'=>['Ostatní','adjustments-horizontal']
];
const VZ2_LOG_OBJECTS = [
    'collection'=>'Skladba nebo zkouška', 'recording'=>'Nahrávka', 'attachment'=>'Příloha',
    'audio'=>'Zvukový soubor', 'timestamp'=>'Časová značka', 'document'=>'Dokument',
    'rehearsal_play'=>'Zahrání', 'playlist'=>'Playlist', 'discussion_post'=>'Příspěvek',
    'user'=>'Účet', 'auth_settings'=>'Přístup hosta', 'collections'=>'Seznam skladeb nebo zkoušek',
    'recordings'=>'Seznam nahrávek', 'tracks'=>'Seznam stop'
];
const VZ2_LOG_ACTIONS = [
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

function vz2_activity_entry(array $row): array {
    [$category,$verb] = VZ2_LOG_ACTIONS[$row['action']] ?? ['other','provedl změnu'];
    $local = (new DateTimeImmutable($row['occurred_at'], new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('Europe/Prague'));
    return $row + [
        'category'=>$category, 'icon'=>VZ2_LOG_CATEGORIES[$category][1], 'verb'=>$verb,
        'object'=>VZ2_LOG_OBJECTS[$row['target_type']] ?? 'Jiný objekt',
        'day'=>$local->format('Y-m-d'), 'time'=>$local->format('H:i'), 'exact'=>$local->format('j. n. Y H:i:s T')
    ];
}

function vz2_activity_page(mysqli $db, array $query): array {
    $today = new DateTimeImmutable('today', new DateTimeZone('Europe/Prague'));
    $before = isset($query['before']) ? vz2_id($query['before']) : null;
    $entries = vz2_rows($db, 'SELECT * FROM vz2_activity_log'.($before ? ' WHERE id<?' : '').' ORDER BY id DESC LIMIT 50', $before ? [$before] : []);
    return ['entries'=>array_map('vz2_activity_entry',$entries), 'today'=>$today->format('Y-m-d'),
        'yesterday'=>$today->modify('-1 day')->format('Y-m-d'), 'userId'=>vz2_actor()];
}
