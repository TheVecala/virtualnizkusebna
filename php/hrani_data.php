<?php
declare(strict_types=1);
require_once __DIR__.'/inc/vz2_catalog.php';
require_once __DIR__.'/inc/vz2_content.php';
require_once __DIR__.'/inc/vz2_overview.php';

// Read-only adapter for the current beta schema; no legacy paths or mutations.
function hrani_song(array $row): array {
    $details = vz2_song_details_decode($row);
    return [
        'id'=>(string)$row['id'], 'title'=>$row['title'],
        'description'=>$details['song_description'], 'tempos'=>$details['song_tempos'], 'meters'=>$details['song_meters'],
        'hasText'=>(bool)$row['has_text'], 'hasTab'=>(bool)$row['has_tab'],
        'recordings'=>(int)$row['recording_count'], 'documents'=>(int)$row['attachment_count'],
    ];
}

function hrani_catalog(mysqli $db): array {
    $rows = vz2_rows($db, "SELECT c.id,c.title,c.song_description,c.song_tempos,c.song_meters,
        EXISTS(SELECT 1 FROM vz2_documents d WHERE d.collection_id=c.id AND d.kind='lyrics_chords') has_text,
        EXISTS(SELECT 1 FROM vz2_documents d WHERE d.collection_id=c.id AND d.kind='tablature') has_tab,
        (SELECT COUNT(*) FROM vz2_recordings r WHERE r.collection_id=c.id AND r.lifecycle='active') recording_count,
        (SELECT COUNT(*) FROM vz2_attachments a WHERE a.collection_id=c.id AND a.state IN ('available','deleted')) attachment_count
        FROM vz2_collections c WHERE c.kind='song' AND c.lifecycle='active' ORDER BY c.sort_order,c.id");
    $meters = vz2_song_map_meter_index($db);
    return array_map(static function ($row) use ($meters) {
        $song = hrani_song($row);
        $song['meters'] = $meters[$song['id']] ?? $song['meters'];
        return $song;
    }, $rows);
}

function hrani_notes(mysqli $db, int $id): array {
    try {
        $discussion = vz2_discussion_read($db, ['collection_id'=>$id]);
        $notes = array_map(static fn(array $post): array => [
            'text'=>$post['body'],
        ], $discussion['posts']);
        return ['available'=>true, 'items'=>$notes];
    } catch (Vz2Error $error) {
        if ($error->status !== 404) throw $error;
        return ['available'=>true, 'items'=>[]];
    }
}

function hrani_song_files(mysqli $db, int $id, bool $includeAssigned = false): array {
    $recordings = vz2_rows($db, "SELECT id,title,kind,collection_id FROM vz2_recordings
        WHERE collection_id=? AND lifecycle='active' ORDER BY sort_order,id", [$id]);
    if ($includeAssigned) {
        $assigned = vz2_rows($db, "SELECT r.id,r.title,r.kind,r.collection_id,r.summary,h.title rehearsal_title,
                st.body start_body,st.time_ms start_ms,et.time_ms end_ms
            FROM vz2_rehearsal_plays p
            JOIN vz2_recordings r ON r.id=p.source_recording_id
            JOIN vz2_collections h ON h.id=r.collection_id
            JOIN vz2_timestamps st ON st.id=p.start_timestamp_id
            JOIN vz2_timestamps et ON et.id=p.end_timestamp_id
            WHERE p.song_collection_id=? AND h.kind='rehearsal' AND h.lifecycle='active' AND r.lifecycle='active'
                AND et.time_ms>st.time_ms
            ORDER BY h.sort_order,h.id,r.sort_order,r.id,st.time_ms,p.id", [$id]);
        $recordings = array_merge($recordings, $assigned);
    }
    $byRecording = [];
    if ($recordings) {
        $ids = array_values(array_unique(array_column($recordings, 'id')));
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $audio = vz2_rows($db, "SELECT * FROM vz2_audio_files WHERE recording_id IN ($placeholders)
            ORDER BY recording_id,sort_order,id", $ids);
        foreach ($audio as $file) $byRecording[$file['recording_id']][] = $file;
    }
    $files = [];
    foreach ($recordings as $recording) {
        $tracks = $byRecording[$recording['id']] ?? [];
        $name = $recording['title'] ?: ($tracks[0]['title'] ?? 'Nahrávka');
        $sources = array_map(static fn($track) => vz2_file_public($track, 'audio'), $tracks);
        $file = ['name'=>$name, 'audio'=>true, 'url'=>null, 'sources'=>$sources];
        if ($includeAssigned) $file['fileNames'] = array_column($tracks, 'original_name');
        if (isset($recording['rehearsal_title'])) {
            $label = trim($recording['start_body']);
            $file += [
                'rehearsalTitle'=>$recording['rehearsal_title'], 'startMs'=>(int)$recording['start_ms'],
                'endMs'=>(int)$recording['end_ms'], 'label'=>$label === '↑' ? '' : $label,
                'summary'=>$recording['summary'],
            ];
        }
        if ($recording['kind'] === 'multitrack') {
            // Keep multitracks in the existing mixer instead of playing stems as a mix.
            require_once __DIR__.'/inc/vz2_share.php';
            $query = ['v'=>2,'share_v'=>1,'target'=>'mixer','dataset'=>vz2_share_dataset(),
                'recording_id'=>$recording['id'],'view'=>'mixer','manifest_sha256'=>vz2_share_manifest($sources)];
            if (isset($file['startMs'])) $query['time_ms'] = $file['startMs'];
            $file['openUrl'] = 'index.php?'.http_build_query($query);
        } else {
            $public = $sources[0] ?? null;
            $file['url'] = $public['url'] ?? null;
            $file['state'] = $public['state'] ?? 'missing';
        }
        $files[] = $file;
    }
    $attachments = vz2_rows($db, "SELECT * FROM vz2_attachments WHERE collection_id=? AND state IN ('available','deleted') ORDER BY id", [$id]);
    foreach ($attachments as $file) {
        $public = vz2_file_public($file, 'attachment');
        $files[] = ['name'=>$public['display_name'], 'audio'=>false, 'url'=>$public['url'], 'state'=>$public['state']];
    }
    return $files;
}

function hrani_detail(mysqli $db, int $id): array {
    $song = vz2_one($db, "SELECT id,title FROM vz2_collections WHERE id=? AND kind='song' AND lifecycle='active'", [$id]);
    $text = vz2_document_read($db, ['collection_id'=>$id, 'kind'=>'lyrics_chords']);
    $tab = vz2_document_read($db, ['collection_id'=>$id, 'kind'=>'tablature']);
    return ['id'=>(string)$song['id'], 'title'=>$song['title'],
        'text'=>$text['version']['body'] ?? '', 'tab'=>$tab['version']['body'] ?? '',
        'files'=>hrani_song_files($db, $id), 'notes'=>hrani_notes($db, $id)];
}
