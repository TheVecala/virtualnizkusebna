<?php
declare(strict_types=1);

const CARD_HELP_DIR = __DIR__ . '/../../help';

function card_help_text($value): bool {
    return is_string($value) && trim($value) !== '';
}

function card_help_id($value): bool {
    return is_string($value) && preg_match('/\A[a-z][a-z0-9_]*\z/', $value) === 1;
}

function card_help_icon($value): bool {
    return is_string($value) && preg_match('/\A[a-z][a-z0-9-]*\z/', $value) === 1;
}

function card_help_runs($value): bool {
    if (!is_array($value) || !$value) return false;
    foreach ($value as $run) {
        if (is_string($run) || ($run instanceof stdClass && card_help_text($run->strong ?? null)
            && (!isset($run->icon) || card_help_icon($run->icon)))) continue;
        return false;
    }
    return true;
}

function card_help_control($control): bool {
    if (!$control instanceof stdClass || !is_string($control->type ?? null)) return false;
    switch ($control->type ?? null) {
        case 'play':
            return in_array($control->source ?? null, ['offline', 'web'], true);
        case 'button':
            return card_help_text($control->label ?? null)
                && is_bool($control->highlight ?? false) && is_bool($control->stored ?? false)
                && (!isset($control->icon) || card_help_icon($control->icon));
        case 'range':
            return card_help_text($control->label ?? null)
                && is_int($control->value ?? null) && $control->value >= 0 && $control->value <= 100;
        default:
            return false;
    }
}

// Return a diagnostic for an invalid component, or null for a usable one.
function card_help_block_error($block, array $art): ?string {
    if (!$block instanceof stdClass || !is_string($block->type ?? null)) return 'Položka obsahu musí mít platný typ.';
    switch ($block->type ?? null) {
        case 'paragraph':
        case 'warning':
            return card_help_runs($block->runs ?? null) ? null : 'Neplatný text odstavce.';
        case 'example':
            if (!is_array($block->controls ?? null) || !$block->controls
                || array_filter($block->controls, static fn($c) => !card_help_control($c))
                || (isset($block->title) && !card_help_text($block->title))
                || (isset($block->runs) && !card_help_runs($block->runs))) {
                return 'Neplatná ukázka ovládání.';
            }
            return null;
        case 'image':
            return card_help_id($block->art ?? null) && isset($art[$block->art]) && card_help_text($block->alt ?? null)
                ? null : 'Obrázek musí mít existující ID ilustrace a alternativní text.';
        case 'icon_rows':
        case 'comparison':
            if (!is_array($block->items ?? null) || !$block->items
                || ($block->type === 'comparison' && count($block->items) !== 2)) return 'Neplatný seznam ikon.';
            foreach ($block->items as $item) {
                if (!$item instanceof stdClass || !card_help_icon($item->icon ?? null) || !card_help_text($item->title ?? null)
                    || ($block->type === 'icon_rows' ? !card_help_runs($item->runs ?? null) : !card_help_text($item->caption ?? null))) {
                    return 'Neplatný řádek ilustrace.';
                }
            }
            return null;
        case 'matrix_example':
            $songs = $block->songs ?? null;
            $rehearsals = $block->rehearsals ?? null;
            $counts = $block->counts ?? null;
            if (!card_help_text($block->axis ?? null) || !is_array($songs) || !$songs || !is_array($rehearsals) || !$rehearsals
                || array_filter(array_merge($songs, $rehearsals), static fn($label) => !card_help_text($label))
                || !is_array($counts) || count($counts) !== count($songs)) return 'Neplatná ukázka matice.';
            foreach ($counts as $row) {
                if (!is_array($row) || count($row) !== count($rehearsals)
                    || array_filter($row, static fn($n) => !is_int($n) || $n < 0)) return 'Neplatné počty záznamů v ukázce matice.';
            }
            return null;
        case 'song_map':
            if (!card_help_text($block->alt ?? null) || !is_array($block->sections ?? null) || !$block->sections) {
                return 'Neplatná ukázka Tabelatury.';
            }
            $symbols = ['hihat', 'ride', 'fill', 'pause', 'crash', 'stop', 'rest'];
            foreach ($block->sections as $section) {
                if (!$section instanceof stdClass || !card_help_text($section->title ?? null)
                    || !is_array($section->bars ?? null) || !$section->bars || count($section->bars) > 8
                    || array_filter($section->bars, static fn($bar) => !in_array($bar, $symbols, true))) {
                    return 'Neplatná sekce nebo symbol Tabelatury.';
                }
            }
            return null;
        case 'icon':
            return card_help_icon($block->name ?? null) && card_help_text($block->label ?? null)
                ? null : 'Ikona musí mít název Tabler a textový popisek.';
        case 'download_flow':
            if (!is_array($block->entries ?? null) || !$block->entries
                || array_filter($block->entries, static fn($s) => !card_help_text($s))) {
                return 'Ukázka stažení potřebuje názvy skladeb.';
            }
            return null;
        default:
            return 'Neznámý typ obsahu.';
    }
}

function card_help_json(string $dir, string $file, array &$errors) {
    $path = $dir . '/' . $file;
    if (!is_readable($path) || ($json = file_get_contents($path)) === false) {
        $errors[] = "$file: soubor nelze načíst.";
        return null;
    }
    try {
        return json_decode($json, false, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        $errors[] = "$file: neplatný JSON (" . $error->getMessage() . ').';
        return null;
    }
}

function card_help_localize($value, array $messages, array &$errors, string $id, bool $isText = false) {
    if (is_string($value) && $isText) {
        $key = substr($value, 1);
        if (str_starts_with($value, '@') && card_help_id($key) && isset($messages[$key]) && is_string($messages[$key])) {
            return $messages[$key];
        }
        $errors[] = "$id: chybí platný překlad pro $value.";
        return null;
    }
    if (is_array($value)) {
        $localized = [];
        foreach ($value as $item) $localized[] = card_help_localize($item, $messages, $errors, $id, $isText);
        return $localized;
    }
    if ($value instanceof stdClass) {
        $localized = new stdClass();
        foreach ($value as $key => $item) {
            $textFields = ['title', 'label', 'alt', 'axis', 'caption', 'runs', 'strong', 'entries', 'songs', 'rehearsals'];
            $localized->$key = card_help_localize($item, $messages, $errors, $id, in_array($key, $textFields, true));
        }
        return $localized;
    }
    return $value;
}

function card_help_illustrations(string $dir, $data, $messages, array &$errors): array {
    $art = [];
    if (!$data instanceof stdClass) $errors[] = 'Chybí katalog ilustrací.';
    foreach ((array) $data as $id => $image) {
        $file = $image->file ?? null;
        $box = $image->viewBox ?? null;
        if (!card_help_id($id) || !is_string($file) || !preg_match('/\A[a-z0-9][a-z0-9_-]*\.(svg|png|jpe?g|webp|avif)\z/', $file)
            || !is_file($dir . '/images/' . $file) || !is_array($box) || count($box) !== 2
            || array_filter($box, static fn($n) => !is_int($n) || $n <= 0) || !(($image->labels ?? null) instanceof stdClass)) {
            $errors[] = "Ilustrace $id: neplatný nebo nedostupný podklad.";
            continue;
        }
        $labels = [];
        foreach ($image->labels as $key => $position) {
            $label = $messages->$id->$key ?? null;
            if (!card_help_id($key) || !is_array($position) || count($position) !== 3
                || !is_int($position[0]) || !is_int($position[1]) || !in_array($position[2], ['start', 'middle', 'end'], true)
                || !card_help_text($label)) {
                $errors[] = "Ilustrace $id: neplatná pozice nebo překlad popisku $key.";
                continue;
            }
            $labels[] = ['x' => $position[0], 'y' => $position[1], 'anchor' => $position[2], 'label' => $label];
        }
        $badge = $image->badge ?? null;
        if ($badge !== null && (!is_array($badge) || count($badge) !== 4
            || array_filter($badge, static fn($n) => !is_int($n) || $n < 0)
            || $badge[0] + $badge[2] > $box[0] || $badge[1] + $badge[3] > $box[1])) {
            $errors[] = "Ilustrace $id: neplatné rozměry odznáčku.";
            $badge = null;
        }
        $art[$id] = ['badge' => $badge, 'file' => $file, 'viewBox' => $box, 'labels' => $labels];
    }
    return $art;
}

function card_help_catalog(string $dir = CARD_HELP_DIR, string $language = 'cs'): array {
    $errors = $warnings = $areas = $contexts = $cards = $seen = [];
    $config = card_help_json($dir, 'catalog.json', $errors);
    if (!preg_match('/\A[a-z]{2}(?:-[a-zA-Z0-9]+)*\z/', $language)) throw new InvalidArgumentException('Neplatný jazyk nápovědy.');
    $localeFile = 'locales/' . $language . '.json';
    $locale = card_help_json($dir, $localeFile, $errors);
    $ui = (array) ($locale->ui ?? []);
    foreach (['help', 'close', 'back', 'home', 'continue', 'unavailable', 'missing_intro', 'download_flow', 'context', 'guide_home', 'map', 'pages'] as $key) {
        if (!card_help_text($ui[$key] ?? null)) {
            $errors[] = "$localeFile: chybí text rozhraní $key.";
            $ui[$key] = $key;
        }
    }
    $admin = (array) ($locale->admin ?? []);
    foreach (['title', 'checks', 'modes', 'tree', 'list', 'filter', 'noscript', 'missing_card', 'empty', 'id', 'area', 'topics',
        'source', 'translation', 'main', 'preview', 'incoming', 'outgoing', 'entries', 'detail', 'cycle', 'reference',
        'missing_intro', 'contexts', 'no_matches', 'count', 'summary', 'checked', 'errors', 'warnings', 'passed'] as $key) {
        if (!card_help_text($admin[$key] ?? null)) {
            $errors[] = "$localeFile: chybí text přehledu $key.";
            $admin[$key] = $key;
        }
    }
    $art = card_help_illustrations($dir, card_help_json($dir, 'images/catalog.json', $errors), $locale->art ?? null, $errors);
    if (!$config instanceof stdClass) $errors[] = 'catalog.json: očekává se objekt katalogu.';
    $intro = $config->intro ?? null;
    if (!card_help_id($intro)) {
        $errors[] = 'catalog.json: chybí platné ID úvodní kartičky.';
        $intro = '';
    }
    foreach ((array) ($config->areas ?? []) as $area) {
        if (card_help_id($area) && card_help_text($locale->areas->$area ?? null)) $areas[$area] = $locale->areas->$area;
        else $errors[] = 'catalog.json: neplatná oblast nebo chybějící překlad.';
    }
    if (!$areas || !is_array($config->areas ?? null)) $errors[] = 'catalog.json: chybí seznam oblastí.';

    foreach ((array) ($config->contexts ?? []) as $key => $target) {
        if (card_help_id($key) && card_help_id($target) && card_help_text($locale->contexts->$key ?? null)) {
            $contexts[$key] = (object) ['label' => $locale->contexts->$key, 'target' => $target];
        } else {
            $errors[] = "catalog.json: neplatný kontextový vstup nebo jeho překlad $key.";
        }
    }
    if (!(($config->contexts ?? null) instanceof stdClass)) $errors[] = 'catalog.json: chybí mapa kontextových vstupů.';

    $files = glob($dir . '/cards/*.json') ?: [];
    if (!$files) $errors[] = 'Ve složce cards chybí tematické JSON soubory.';
    foreach ($files as $path) {
        $area = basename($path, '.json');
        $file = 'cards/' . basename($path);
        if (!isset($areas[$area])) $errors[] = "$file: soubor nemá oblast v catalog.json.";
        $rows = card_help_json($dir, $file, $errors);
        if (!is_array($rows) || !$rows) {
            $errors[] = "$file: očekává se neprázdné pole kartiček.";
            continue;
        }
        foreach ($rows as $index => $row) {
            $number = $index + 1;
            $prefix = "$file, kartička $number";
            if (!$row instanceof stdClass || !card_help_id($row->id ?? null)) {
                $errors[] = "$prefix: chybí platné ID.";
                continue;
            }
            $id = $row->id;
            $prefix .= " ($id)";
            if (isset($seen[$id])) {
                $errors[] = "$prefix: duplicitní ID, už je v " . $seen[$id] . '.';
                continue;
            }
            $seen[$id] = $file;
            $row = card_help_localize($row, (array) ($locale->cards->$id ?? []), $errors, $id);
            if (!card_help_text($row->title ?? null)) $errors[] = "$prefix: chybí nadpis.";
            $topics = $row->topics ?? null;
            if (!is_array($topics) || !$topics || array_filter($topics, static fn($t) => !card_help_id($t))) {
                $errors[] = "$prefix: chybí platná tematická metadata.";
                $topics = [];
            }
            $content = [];
            if (!is_array($row->content ?? null) || !$row->content) $errors[] = "$prefix: chybí obsah.";
            foreach (is_array($row->content ?? null) ? $row->content : [] as $block) {
                $problem = card_help_block_error($block, $art);
                if ($problem !== null) $errors[] = "$prefix: $problem";
                else $content[] = $block;
            }
            $links = [];
            if (!is_array($row->links ?? null) || count($row->links) < 1 || count($row->links) > 3) {
                $errors[] = "$prefix: očekává se 1 až 3 navigační tlačítka.";
            }
            foreach (is_array($row->links ?? null) ? $row->links : [] as $link) {
                if ($link instanceof stdClass && card_help_text($link->label ?? null) && card_help_id($link->target ?? null)) {
                    $links[] = $link;
                } else {
                    $errors[] = "$prefix: odkaz musí mít popisek a platné cílové ID.";
                }
            }
            if (isset($row->hideGuideTitle) && !is_bool($row->hideGuideTitle)) $errors[] = "$prefix: hideGuideTitle musí být boolean.";
            $cards[$id] = [
                'hideGuideTitle' => ($row->hideGuideTitle ?? false) === true,
                'id' => $id, 'title' => card_help_text($row->title ?? null) ? $row->title : $id,
                'area' => $area, 'file' => 'help/' . $file, 'topics' => $topics, 'content' => $content, 'links' => $links,
            ];
        }
    }

    $incoming = array_fill_keys(array_keys($cards), []);
    foreach ($cards as $card) {
        foreach ($card['links'] as $link) {
            if (isset($cards[$link->target])) {
                $incoming[$link->target][] = ['source' => $card['id'], 'label' => $link->label];
            } else {
                $errors[] = $card['id'] . ": tlačítko „{$link->label}“ odkazuje na neexistující kartičku {$link->target}.";
            }
        }
    }
    if (!isset($cards[$intro])) $errors[] = 'Úvodní kartička v katalogu neexistuje.';
    $entries = isset($cards[$intro]) ? [$intro] : [];
    // The guide card's links supply the labels, order and first step of each route.
    $start = $config->guide->start ?? null;
    $tails = $config->guide->routes ?? null;
    $routes = [];
    if (!card_help_id($start) || !isset($cards[$start]) || !$tails instanceof stdClass) {
        $errors[] = 'catalog.json: chybí rozcestník nebo trasy průvodce.';
    } else {
        $entries[] = $start;
        foreach ($cards[$start]['links'] as $link) {
            $first = $link->target;
            $steps = $tails->$first ?? null;
            if (!is_array($steps) || isset($routes[$first])) {
                $errors[] = "Průvodce: chybějící nebo duplicitní trasa $first.";
                continue;
            }
            $ids = [$first];
            foreach ($steps as $step) {
                if (!card_help_id($step) || !isset($cards[$step]) || $step === $start || in_array($step, $ids, true)) {
                    $errors[] = "Průvodce: neplatný nebo opakovaný krok v trase $first.";
                    continue;
                }
                $ids[] = $step;
            }
            if (isset($cards[$first]) && $first !== $start) $routes[$first] = $ids;
        }
        if (!$routes || count($routes) !== count((array) $tails)) $errors[] = 'Průvodce: trasy neodpovídají rozcestníku.';
    }
    foreach ($contexts as $key => $entry) {
        if (isset($cards[$entry->target])) $entries[] = $entry->target;
        else $errors[] = "Kontext $key odkazuje na neexistující kartičku {$entry->target}.";
    }
    $reachable = [];
    $pending = $entries;
    while ($pending) {
        $id = array_pop($pending);
        if (isset($reachable[$id])) continue;
        $reachable[$id] = true;
        foreach ($cards[$id]['links'] as $link) {
            if (isset($cards[$link->target]) && !isset($reachable[$link->target])) $pending[] = $link->target;
        }
    }
    foreach ($cards as $id => $card) {
        if (!isset($reachable[$id])) $warnings[] = "$id: kartička není dostupná z žádného vstupního bodu.";
        if (!$incoming[$id] && !in_array($id, $entries, true)) $warnings[] = "$id: kartička nemá příchozí vazbu.";
    }

    return [
        'guide' => ['start' => $start, 'routes' => (object) $routes],
        'intro' => $intro, 'areas' => (object) $areas, 'contexts' => (object) $contexts, 'cards' => (object) $cards,
        'art' => (object) $art, 'ui' => (object) $ui, 'admin' => (object) $admin, 'language' => $language, 'localeFile' => 'help/' . $localeFile,
        'incoming' => (object) $incoming, 'errors' => $errors, 'warnings' => $warnings, 'fileCount' => count($files) + 3,
    ];
}

function card_help_page_catalog(): array {
    static $catalog;
    return $catalog ??= card_help_catalog();
}

function card_help_json_for_page(bool $admin = false): string {
    $catalog = card_help_page_catalog();
    if (!$admin) unset($catalog['errors'], $catalog['warnings'], $catalog['incoming'], $catalog['fileCount'], $catalog['admin'], $catalog['localeFile']);
    // JSON in a script element must never contain a literal closing script tag.
    return json_encode($catalog, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
}
