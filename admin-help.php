<?php
declare(strict_types=1);

require_once __DIR__ . '/php/inc/session.php';
app_session_start();
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/php/inc/vz2_core.php';
auth_require_admin();
header('Cache-Control: no-store');
require_once __DIR__ . '/php/inc/card_help.php';
$help = card_help_page_catalog();
$label = static fn(string $key): string => auth_h($help['admin']->$key ?? $key);
?>
<!doctype html>
<html lang="<?= auth_h($help['language']) ?>" data-theme="<?= site_theme() ?>">
<head>
  <meta charset="utf-8">
  <?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>

  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= $label('title') ?> · Zkušebna DK!</title>
  <link rel="stylesheet" href="css/themes.css?v=<?= filemtime(__DIR__ . '/css/themes.css') ?>">
  <link rel="stylesheet" href="css/help.css?v=<?= filemtime(__DIR__ . '/css/help.css') ?>">
  <link rel="stylesheet" href="css/admin.css?v=<?= filemtime(__DIR__ . '/css/admin.css') ?>">
  <link rel="stylesheet" href="css/vz2-song-map-symbol.css?v=<?= filemtime(__DIR__ . '/css/vz2-song-map-symbol.css') ?>">
  <link rel="stylesheet" href="css/multitrack.css?v=<?= filemtime(__DIR__ . '/css/multitrack.css') ?>">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
  <link rel="stylesheet" href="css/vz2-punk.css?v=<?= filemtime(__DIR__ . '/css/vz2-punk.css') ?>">
  <link rel="stylesheet" href="css/card-help.css?v=<?= filemtime(__DIR__ . '/css/card-help.css') ?>">
  <link rel="stylesheet" href="css/admin-help.css?v=<?= filemtime(__DIR__ . '/css/admin-help.css') ?>">
</head>
<body class="admin-page">
  <a class="skip-link" href="#obsah">Přeskočit na obsah</a>
  <header class="help-header">
    <a class="help-brand" href="index.php"><span>ZKUŠEBNA</span><small>ADMINISTRACE</small></a>
    <a class="back-link card-help-admin-back" href="admin.php">← Administrace</a>
  </header>
  <div class="help-layout">
    <aside class="help-nav" aria-label="Sekce administrace">
      <strong>Administrace</strong>
      <nav><a href="admin.php#uzivatele">Uživatelé</a><a href="admin.php#server">Server</a><a href="admin.php#nastaveni">Nastavení</a>
        <a href="admin-help.php" class="active" aria-current="page"><?= $label('title') ?></a></nav>
    </aside>
    <main id="obsah" class="help-content card-help-admin">
      <h1><?= $label('title') ?></h1>
      <details class="card-help-checks">
        <summary id="help-check-summary"><?= $label('checks') ?></summary>
        <div id="help-check-results"></div>
      </details>
      <div class="card-help-admin-modes" role="group" aria-label="<?= $label('modes') ?>">
        <button type="button" aria-pressed="true" aria-controls="help-tree" id="help-show-tree"><?= $label('tree') ?></button>
        <button type="button" aria-pressed="false" aria-controls="help-list" id="help-show-list"><?= $label('list') ?></button>
      </div>
      <div class="card-help-admin-grid">
        <div class="card-help-admin-browser">
          <div id="help-tree"></div>
          <div id="help-list" hidden>
            <details class="search-disclosure">
              <summary aria-label="<?= $label('filter') ?>" title="<?= $label('filter') ?>"><span class="search-icon" aria-hidden="true"></span></summary>
              <input id="help-filter" type="search" aria-label="<?= $label('filter') ?>" placeholder="<?= $label('filter') ?>" autocomplete="off">
            </details>
            <p id="help-count" role="status"></p>
            <div id="help-groups"></div>
          </div>
        </div>
        <section id="help-detail" aria-labelledby="help-detail-title" hidden></section>
      </div>
      <noscript><p><?= $label('noscript') ?></p></noscript>
    </main>
  </div>
  <script type="application/json" id="card-help-data" data-admin><?= card_help_json_for_page(true) ?></script>
  <script defer src="js/vz2-song-map-model.js?v=<?= filemtime(__DIR__ . '/js/vz2-song-map-model.js') ?>"></script>
  <script defer src="js/vz2-song-map-svg.js?v=<?= filemtime(__DIR__ . '/js/vz2-song-map-svg.js') ?>"></script>
  <script defer src="js/card-help.js?v=<?= filemtime(__DIR__ . '/js/card-help.js') ?>"></script>
  <script defer src="js/vz2-controls.js?v=<?= filemtime(__DIR__ . '/js/vz2-controls.js') ?>"></script>
  <script defer src="js/admin-help.js?v=<?= filemtime(__DIR__ . '/js/admin-help.js') ?>"></script>
</body>
</html>
