<?php
// Shared dialog assets for pages outside the main Zkušebna.
require_once __DIR__ . '/card_help.php';
$helpRoot = dirname(__DIR__, 2);
?>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css" media="print" onload="this.media='all'">
<?php foreach (['vz2-punk', 'vz2-song-map-symbol', 'card-help'] as $helpStyle): ?>
<link rel="stylesheet" href="css/<?= $helpStyle ?>.css?v=<?= filemtime($helpRoot . '/css/' . $helpStyle . '.css') ?>">
<?php endforeach; ?>
<script type="application/json" id="card-help-data"><?= card_help_json_for_page() ?></script>
<?php foreach (['vz2-song-map-model', 'vz2-song-map-svg', 'card-help'] as $helpScript): ?>
<script defer src="js/<?= $helpScript ?>.js?v=<?= filemtime($helpRoot . '/js/' . $helpScript . '.js') ?>"></script>
<?php endforeach; ?>
