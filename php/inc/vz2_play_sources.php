<?php
declare(strict_types=1);

require_once __DIR__.'/vz2_catalog.php';

function vz2_play_recording_readable(array $recording): bool {
    return $recording['lifecycle'] === 'active'
        && vz2_file_collection_readable($recording['collection_state'], $recording['collection_kind'], 'audio');
}

// Input is ordered by recording, track order and file ID. Find the first
// readable file, keeping the first known unavailable file if none is readable.
function vz2_play_project_files(array $rows, array $recordings, string $root): array {
    $files = [];
    foreach ($rows as $row) {
        $id = (int)$row['recording_id'];
        if (!isset($recordings[$id]) || !vz2_play_recording_readable($recordings[$id])
            || isset($files[$id]['url'])) continue;
        if (isset($files[$id]) && $row['state'] !== 'available') continue;
        try {
            $file = vz2_file_public($row, 'audio', $root);
        } catch (Vz2Error $e) {
            if ($e->status !== 422) throw $e;
            $row['state'] = 'unsafe_path';
            $file = vz2_file_public($row, 'audio', $root);
        }
        unset($file['deleted_by']);
        $files[$id] ??= $file;
        if ($file['url'] !== null) $files[$id] = $file;
    }
    return $files;
}

function vz2_play_source(?array $recording, array $files, ?int $start, ?int $end, bool $isOriginal): ?array {
    if ($recording === null) return null;
    $id = (int)$recording['id'];
    $file = $files[$id] ?? null;
    $state = $recording['kind'] === 'multitrack' ? 'multitrack' :
        (!vz2_play_recording_readable($recording) ? 'restricted' : ($file['state'] ?? 'no_file'));
    $duration = $file['duration_ms'] ?? vz2_play_int($recording['duration_ms']);
    if ($isOriginal && $end !== null && $duration !== null) $end = min($end, $duration);
    if ($state === 'available' && $isOriginal && ($start === null
        || ($duration !== null && $start >= $duration) || ($end !== null && $end <= $start))) {
        $state = 'out_of_range';
    }
    return ['recording_id'=>$id, 'file_id'=>$file['id'] ?? null, 'state'=>$state,
        'start_ms'=>$start, 'end_ms'=>$end, 'duration_ms'=>$duration, 'available'=>$state === 'available'];
}

function vz2_play_int($value): ?int {
    return $value === null ? null : (int)$value;
}

function vz2_play_action(?string $source, bool $permitted = true): array {
    return ['possible'=>$source !== null, 'permitted'=>$permitted,
        'allowed'=>$source !== null && $permitted, 'source'=>$source];
}

function vz2_play_resolve(array $sources, string $context, bool $canEditPlaylist, bool $playlistRecording): array {
    $original = !empty($sources['original']['available']) ? 'original' : null;
    $clip = !empty($sources['clip']['available']) ? 'clip' : null;
    $recording = !empty($sources['recording']['available']) ? 'recording' : null;
    $playback = $clip ?? $original ?? $recording;
    $playlist = $clip ?? ($original !== null && $sources['original']['end_ms'] !== null ? $original : null) ?? ($playlistRecording ? $recording : null);
    $preferred = match ($context) {
        'segments' => $original ?? $clip ?? $recording,
        'playlists' => $playlist,
        default => $playback
    };
    // A context's primary action can differ from its preview action.
    $preview = $preferred ?? $playback;
    $physical = $preview ?? (!empty($sources['original']['file_id']) && $sources['original']['state'] === 'out_of_range' ? 'original' : null);
    $actions = [
        'play'=>vz2_play_action($preview),
        'open_original'=>vz2_play_action($original),
        'add_to_playlist'=>vz2_play_action($playlist, $canEditPlaylist),
        'download'=>vz2_play_action($physical) + ['scope'=>$physical === null ? null : ($physical === 'clip' ? 'clip_file' : 'recording_file')],
        'keep_offline'=>vz2_play_action($physical),
        'detail'=>['possible'=>true, 'permitted'=>true, 'allowed'=>true, 'source'=>null]
    ];
    $states = array_column(array_filter($sources), 'state');
    $reasons = array_values(array_intersect(['deleted','missing','out_of_range','unsafe_path','deleting','pending','restricted','no_file'], $states));
    return ['preferred_source'=>$preferred, 'available'=>$playback !== null,
        'unavailable_reasons'=>$playback === null ? $reasons : [], 'actions'=>$actions];
}
