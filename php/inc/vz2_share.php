<?php
declare(strict_types=1);

function vz2_share_contract(): array {
    static $contract;
    return $contract ??= json_decode(file_get_contents(__DIR__.'/../../js/vz2-share-contract.json'), true, 16, JSON_THROW_ON_ERROR);
}

function vz2_share_dataset(): string {
    return hash('sha256', VZ2_DATASET_KEY);
}

function vz2_share_fields_valid(string $page, array $p): bool {
    $target = $p['target'] ?? '';
    $rule = vz2_share_contract()[$page][$target] ?? null;
    if (($p['share_v'] ?? '') !== '1' || !$rule ||
        (isset($p['dataset']) && $p['dataset'] !== vz2_share_dataset())) return false;
    $allowed = ['share_v', 'target', 'dataset'];
    if ($page === 'index.php') {
        $allowed[] = 'v';
        if (isset($p['v']) && $p['v'] !== '2') return false;
    }
    foreach (explode(' ', $rule) as $field) {
        $name = ltrim($field, '?');
        $allowed[] = $name;
        if (!isset($p[$name])) {
            if ($field === $name) return false;
            continue;
        }
        $value = $p[$name];
        if (str_ends_with($name, '_ms') && (!preg_match('/\A(?:0|[1-9][0-9]{0,15})\z/', $value) || (float)$value > 9007199254740991)) return false;
        if ($name !== 'segment_id' && str_ends_with($name, '_id') &&
            (!preg_match('/\A[1-9][0-9]{0,9}\z/', $value) || (float)$value > 4294967295)) return false;
        if (in_array($name, ['sha256','manifest_sha256'], true) && !preg_match('/\A[0-9a-f]{64}\z/', $value)) return false;
    }
    if (array_diff(array_keys($p), $allowed)) return false;
    $source = $p['source'] ?? null;
    if ($source !== null && (!in_array($source, ['recording','original','clip'], true) ||
        (isset($p['play_id']) !== ($source !== 'recording')))) return false;
    if (isset($p['view'])) {
        $views = match ($target) {
            'mixer' => ['mixer'],
            'range', 'loop', 'timestamp' => ['looper'],
            default => $page === 'index.php' ? ['audio','looper'] : ['audio']
        };
        if (!in_array($p['view'], $views, true)) return false;
    }
    if (isset($p['listen']) && ($p['listen'] !== '1' || $p['view'] !== 'looper' || $source !== 'recording')) return false;
    if (isset($p['kind']) && $p['kind'] !== $target) return false;
    if (isset($p['workspace']) && $p['workspace'] !== match ($target) {
        'cell' => 'history', 'segments' => 'segments', default => 'playlists'
    }) return false;
    if (isset($p['start_ms']) && (float)$p['start_ms'] >= (float)$p['end_ms']) return false;
    if (isset($p['segment_id']) && !preg_match('/\A(?:recording|t[1-9][0-9]{0,9})\z/', $p['segment_id'])) return false;
    if ($target === 'segments' && (isset($p['file_id']) !== isset($p['sha256']) ||
        (isset($p['time_ms']) && !isset($p['file_id'])))) return false;
    if ($target === 'playlist_item') {
        foreach (['recording_id','file_id','sha256','source'] as $name) {
            if (isset($p[$name]) !== isset($p['item_time_ms'])) return false;
        }
        if (isset($p['play_id']) && !isset($p['item_time_ms'])) return false;
    }
    return true;
}

/** Parse raw query before PHP can collapse duplicate keys or bracket parameters. */
function vz2_share_query(string $page, string $query, bool $continuation = false): ?array {
    if (strlen($query) > 4096) return null;
    $params = [];
    foreach (explode('&', $query) as $part) {
        if ($part === '') continue;
        [$key,$value] = array_pad(explode('=', $part, 2), 2, '');
        if (preg_match('/%(?![0-9a-f]{2})/i', $part)) return null;
        $key = urldecode($key);
        $value = urldecode($value);
        if (!preg_match('/\A[a-z0-9_]+\z/', $key) || preg_match('/[\x00-\x1f\x7f]/', $value) ||
            (isset($params[$key]) && $params[$key] !== $value)) return null;
        $params[$key] = $value;
    }
    if (isset($params['continue'])) {
        if (!$continuation || $params['continue'].'.php' !== $page) return null;
        unset($params['continue']);
        if ($page !== 'index.php') unset($params['v']);
    }
    if (isset($params['share_v']) || isset($params['target'])) {
        return vz2_share_fields_valid($page, $params) ? $params : null;
    }
    $legacy = match ($page) {
        'index.php' => ['v','collection_id','recording_id','time_ms','view','kind','listen','workspace','segment_id','keep_collection','edit_timestamps'],
        'useky.php' => ['recording_id','segment_id','time_ms'],
        'playlisty.php' => ['playlist_id'],
        'srovnavac.php' => ['song_id'],
        default => []
    };
    return array_intersect_key($params, array_flip($legacy));
}

function vz2_share_manifest(array $files): string {
    usort($files, static fn($a,$b) => [(int)$a['sort_order'],(int)$a['id']] <=> [(int)$b['sort_order'],(int)$b['id']]);
    return hash('sha256', implode("\n", array_map(static fn($file) =>
        (int)$file['id'].':'.$file['sha256'].':'.(int)$file['byte_size'], $files)));
}

function vz2_share_config(): array {
    $base = defined('VZ2_SHARE_BASE_URL') ? VZ2_SHARE_BASE_URL : null;
    $target = defined('VZ2_SHARE_TARGET_DATASET_KEY') ? VZ2_SHARE_TARGET_DATASET_KEY : null;
    return ['schema'=>vz2_share_contract(), 'dataset'=>vz2_share_dataset(),
        'base'=>$target === VZ2_DATASET_KEY && defined('VZ2_SHARE_TARGET_VERSION') && VZ2_SHARE_TARGET_VERSION === 1 ? $base : null];
}

function vz2_share_assets(): void {
    echo '<script type="application/json" id="vz2-share-config">',
        json_encode(vz2_share_config(), JSON_HEX_TAG|JSON_THROW_ON_ERROR), '</script>';
    echo '<script defer src="js/vz2-share.js?v=', filemtime(__DIR__.'/../../js/vz2-share.js'), '"></script>';
}

function vz2_share_login_redirect(string $page): never {
    $params = vz2_share_query($page.'.php', $_SERVER['QUERY_STRING'] ?? '');
    if ($params === null) {
        http_response_code(400);
        exit('Odkaz není platný nebo odkazuje na jiné prostředí.');
    }
    header('Location: index.php?'.http_build_query(['v'=>'2','continue'=>$page] + $params), true, 302);
    exit;
}
