<?php
declare(strict_types=1);
require_once __DIR__.'/php/inc/session.php';
app_session_start();
header('Cache-Control: no-store');
require_once __DIR__.'/config.php';
require_once __DIR__.'/php/inc/vz2_core.php';
try { vz2_ready(); vz2_login(); }
catch (Vz2Error $e) {
    http_response_code($e->status);
    echo '<p>'.auth_h($e->getMessage()).'</p><a href="index.php">Zpět do zkušebny</a>';
    exit;
}
require_once __DIR__.'/php/inc/card_help.php';
$help = card_help_page_catalog();
$guide = $help['guide'];
$start = $help['cards']->{$guide['start']};
?>
<!doctype html>
<html lang="<?=auth_h($help['language'])?>" data-theme="<?=site_theme()?>">
<head>
<meta charset="utf-8">
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?=auth_h($help['ui']->map)?> (beta) · Zkušebna DK!</title>
<link rel="stylesheet" href="css/themes.css?v=<?=filemtime(__DIR__.'/css/themes.css')?>">
<link rel="stylesheet" href="css/help-map.css?v=<?=filemtime(__DIR__.'/css/help-map.css')?>">
<?php require __DIR__.'/php/inc/card_help_assets.php'; ?>
</head>
<body>
<main class="guide-map">
<a href="index.php">← Zpět do zkušebny</a>
<h1><?=auth_h($help['ui']->map)?> <small class="beta-badge">beta</small></h1>
<button data-guide aria-haspopup="dialog"><?=auth_h($start['title'])?></button>
<div class="guide-branches">
<?php foreach ($start['links'] as $link): ?>
<section>
<h2><?=auth_h($link->label)?></h2>
<?php foreach ($guide['routes']->{$link->target} ?? [] as $index => $id): ?>
<button data-guide="<?=auth_h($link->target)?>" data-step="<?=$index?>" aria-haspopup="dialog"><?=auth_h($help['cards']->$id['title'])?></button>
<?php endforeach; ?>
</section>
<?php endforeach; ?>
</div>
</main>
</body>
</html>
