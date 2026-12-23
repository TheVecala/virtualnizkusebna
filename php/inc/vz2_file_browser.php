<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_catalog.php';

function vz2_file_browser_tree(mysqli $db): array {
    vz2_root();
    $groups = [
        'song' => ['name'=>'Skladby', 'children'=>[]],
        'rehearsal' => ['name'=>'Zkoušky', 'children'=>[]],
        'archive' => ['name'=>'Archiv', 'children'=>[]],
    ];
    $collections = [];
    foreach (vz2_rows($db, "SELECT id,kind,title,lifecycle FROM vz2_collections
        WHERE lifecycle IN ('active','archived') ORDER BY ".vz2_collection_order('',true)) as $collection) {
        $group = $collection['lifecycle'] === 'archived' ? 'archive' : $collection['kind'];
        $id = (int)$collection['id'];
        $groups[$group]['children'][$id] = ['name'=>$collection['title'], 'children'=>[]];
        $collections[$id] =& $groups[$group]['children'][$id]['children'];
    }

    $recordings = [];
    $audio = vz2_rows($db, "SELECT f.*,r.collection_id,r.kind recording_kind,r.title recording_title,c.lifecycle collection_state
        FROM vz2_audio_files f JOIN vz2_recordings r ON r.id=f.recording_id
        JOIN vz2_collections c ON c.id=r.collection_id
        WHERE f.state='available' AND r.lifecycle='active'
            AND (c.lifecycle='active' OR (c.lifecycle='archived' AND c.kind='song'))
        ORDER BY r.collection_id,r.sort_order,r.id,f.sort_order,f.id");
    foreach ($audio as $row) {
        $file = vz2_file_public($row, 'audio');
        if (!$file['url']) continue;
        $entry = ['name'=>$file['display_name'], 'kind'=>'audio', 'url'=>$file['url'].'&download=1',
            'type'=>strtoupper($file['format']), 'byte_size'=>$file['byte_size'], 'audio'=>array_intersect_key($file, array_flip(['id','sha256','byte_size','original_name','url']))];
        $collectionId = (int)$row['collection_id'];
        if ($row['collection_state'] === 'active') {
            $entry['open'] = 'index.php?'.http_build_query([
                'v'=>2, 'collection_id'=>$collectionId, 'recording_id'=>$row['recording_id'],
                'view'=>$row['recording_kind'] === 'multitrack' ? 'mixer' : 'looper',
            ]);
            $entry['open_label'] = $row['recording_kind'] === 'multitrack' ? 'Otevřít v mixéru' : 'Otevřít v editoru';
        }
        if ($row['recording_kind'] === 'multitrack') {
            $recordingId = (int)$row['recording_id'];
            if (!isset($recordings[$recordingId])) {
                $collections[$collectionId][] = ['name'=>$row['recording_title'] ?: 'Vícestopá nahrávka', 'children'=>[]];
                $recordings[$recordingId] =& $collections[$collectionId][array_key_last($collections[$collectionId])]['children'];
            }
            $recordings[$recordingId][] = $entry;
        } else $collections[$collectionId][] = $entry;
    }

    $attachments = vz2_rows($db, "SELECT a.* FROM vz2_attachments a JOIN vz2_collections c ON c.id=a.collection_id
        WHERE a.state='available' AND c.lifecycle='active' ORDER BY a.collection_id,a.title,a.id");
    foreach ($attachments as $row) {
        $file = vz2_file_public($row, 'attachment');
        if (!$file['url']) continue;
        $kind = match ($file['mime_type']) {
            'text/plain' => 'text',
            'application/pdf' => 'pdf',
            'image/jpeg', 'image/png', 'image/gif' => 'image',
            default => 'other',
        };
        $entry = ['name'=>$file['display_name'], 'kind'=>$kind, 'type'=>strtoupper($file['format']), 'byte_size'=>$file['byte_size'], 'url'=>$file['url']];
        if ($kind === 'image') $entry['url'] .= '&preview=1';
        if ($kind === 'text') $entry['preview'] = $file['url'];
        $collections[(int)$row['collection_id']][] = $entry;
    }

    $documentTypes = ['lyrics_chords'=>'Text a akordy', 'tablature'=>'Tabulatura',
        'rehearsal_starts'=>'Začátky skladeb', 'song_map'=>'Tabelatura'];
    $documents = vz2_rows($db, "SELECT d.collection_id,d.kind,d.title,OCTET_LENGTH(v.body) byte_size
        FROM vz2_documents d JOIN vz2_collections c ON c.id=d.collection_id
        JOIN vz2_document_versions v ON v.document_id=d.id AND v.revision=d.current_revision
        WHERE c.lifecycle IN ('active','archived')
        ORDER BY d.collection_id,d.title,d.id");
    foreach ($documents as $doc) {
        $collections[(int)$doc['collection_id']][] = [
            'name'=>$doc['kind'] === 'song_map' && $doc['title'] === 'Mapa skladby' ? 'Tabelatura' : $doc['title'],
            'kind'=>$doc['kind'] === 'song_map' ? 'other' : 'text',
            'type'=>$documentTypes[$doc['kind']], 'byte_size'=>(int)$doc['byte_size'],
            'document'=>'php/ajax/vz2_content.php?'.http_build_query([
                'action'=>'document', 'collection_id'=>$doc['collection_id'], 'kind'=>$doc['kind'],
            ]),
        ];
    }

    foreach ($groups as &$group) {
        $group['children'] = array_values(array_filter($group['children'], static fn($collection) => $collection['children']));
    }
    unset($group);
    return array_values(array_filter($groups, static fn($group) => $group['children']));
}
