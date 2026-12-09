<?php
declare(strict_types=1);
require_once __DIR__.'/php/inc/session.php';
app_session_start();
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/php/hrani_data.php';
header('Cache-Control: no-store');

$isData = isset($_GET['data']);
if ($isData) header('Content-Type: application/json; charset=utf-8');
try {
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
        header('Allow: GET, HEAD');
        throw new Vz2Error('Hráčské zobrazení je pouze pro čtení.', 405);
    }
    vz2_ready();
    vz2_login();
    session_write_close();
    $db = vz2_db();
    $db->begin_transaction(MYSQLI_TRANS_START_READ_ONLY | MYSQLI_TRANS_START_WITH_CONSISTENT_SNAPSHOT);
    try {
        if (!$isData) {
            $result = hrani_catalog($db);
        } else {
            $songId = vz2_id($_GET['song'] ?? null);
            if (($_GET['content'] ?? '') === 'info') {
                $result = vz2_overview_data($db, $songId)['songs'][0] ?? null;
                if (!$result) throw new Vz2Error('Skladba není dostupná.', 404);
                unset($result['created_at']);
                foreach ($result['entries'] as &$entry) {
                    unset($entry['author'], $entry['at'], $entry['end_author'], $entry['end_at']);
                }
                unset($entry);
                $result['files'] = hrani_song_files($db, $songId, true);
            } else {
                $result = hrani_detail($db, $songId);
            }
        }
        $db->commit();
    } catch (Throwable $error) {
        $db->rollback();
        throw $error;
    }
    if ($isData) {
        echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        exit;
    }
    $songs = $result;
} catch (Throwable $error) {
    $status = $error instanceof Vz2Error ? $error->status : 500;
    if (!$isData && $status === 401) {
        header('Location: index.php?v=2', true, 302);
        exit;
    }
    http_response_code($status);
    $message = $error instanceof Vz2Error ? $error->getMessage() : 'Podklady se nepodařilo načíst. Zkuste obnovit stránku.';
    if ($isData) echo json_encode(['error'=>$message], JSON_UNESCAPED_UNICODE);
    else echo '<p>'.auth_h($message).'</p><a href="index.php?v=2">Zpět do zkušebny</a>';
    exit;
}
?>
<!doctype html>
<html lang="cs">
<head>
  <meta charset="utf-8">
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#10171d">
  <title>zkušebna live!</title>
  <link rel="stylesheet" href="css/vz2-song-map-symbol.css?v=<?=hash_file('sha256', __DIR__.'/css/vz2-song-map-symbol.css')?>">
  <link rel="stylesheet" href="css/vz2-overview-render.css?v=<?=filemtime(__DIR__.'/css/vz2-overview-render.css')?>">
  <link rel="stylesheet" href="css/themes.css?v=<?=filemtime(__DIR__.'/css/themes.css')?>">
  <script>window.VZ2=<?=json_encode(['cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'], JSON_HEX_TAG | JSON_THROW_ON_ERROR)?>;</script>
  <?php foreach (['vz2-cache','vz2-downloads','vz2-audio'] as $name): ?>
  <script defer src="js/<?=$name?>.js?v=<?=filemtime(__DIR__.'/js/'.$name.'.js')?>"></script>
  <?php endforeach; ?>
  <link rel="stylesheet" href="css/hrani.css?v=<?=filemtime(__DIR__.'/css/hrani.css')?>">
  <script src="js/vz2-song-map-model.js?v=<?=filemtime(__DIR__.'/js/vz2-song-map-model.js')?>" defer></script>
  <script defer src="js/vz2-song-map-svg.js?v=<?=hash_file('sha256', __DIR__.'/js/vz2-song-map-svg.js')?>"></script>
  <script src="js/vz2-timestamp-model.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-model.js')?>" defer></script>
  <script src="js/vz2-overview-render.js?v=<?=filemtime(__DIR__.'/js/vz2-overview-render.js')?>" defer></script>
  <script src="js/hrani.js?v=<?=filemtime(__DIR__.'/js/hrani.js')?>" defer></script>
</head>
<body data-layout="overview" data-distance="normal">
  <a class="skip-link" href="#main">Přejít na obsah</a>
  <header class="app-header">
    <a class="brand" href="simple.php" aria-label="zkušebna live! – seznam skladeb">zkušebna<span class="brand-live" aria-hidden="true">live!</span></a>
    <div id="song-view-controls" class="segmented content-control" role="group" aria-label="Obsah skladby" hidden>
      <button type="button" data-song-view="map" aria-pressed="true">Mapa</button>
      <button type="button" data-song-view="info" aria-pressed="false">Nahrávky</button>
      <button type="button" data-song-view="default" aria-pressed="false">Text</button>
    </div>
    <button type="button" id="header-menu-toggle" class="header-menu-toggle quiet-button" aria-label="Nastavení zobrazení" aria-controls="header-menu" aria-expanded="false">
      <span aria-hidden="true">⚙</span>
    </button>
    <div id="header-menu" class="header-menu">
      <div class="segmented layout-control" role="group" aria-label="Kompaktnost zobrazení">
        <button type="button" data-layout="compact" aria-pressed="false">Kompaktní</button>
        <button type="button" data-layout="overview" aria-pressed="true">Přehled</button>
        <button type="button" data-layout="large" aria-pressed="false">Velká tlačítka</button>
      </div>
      <div class="header-actions">
        <div class="segmented distance-control" role="group" aria-label="Vzdálenost obrazovky">
          <button type="button" data-distance="normal" aria-pressed="true">Běžné</button>
          <button type="button" data-distance="wall" aria-pressed="false">Na zeď</button>
        </div>
        <button type="button" id="fullscreen" class="quiet-button" hidden>Celá obrazovka</button>
      </div>
    </div>
    <?php $standalonePage = 'simple.php'; require __DIR__ . '/php/inc/vz2_page_menu.php'; ?>
  </header>
  <main id="main" tabindex="-1">
    <section id="list-view" aria-labelledby="list-title">
      <div class="list-heading"><h1 id="list-title">Skladby</h1><span id="song-count" class="count" aria-live="polite"></span></div>
      <div class="list-columns" aria-hidden="true"><span>Skladba</span><span>Info</span><span>Nahrávky</span></div>
      <div id="song-list" class="song-list"></div>
      <p id="list-empty" class="empty-state" hidden></p>
    </section>
    <section id="detail-view" aria-labelledby="song-title" hidden>
      <div class="song-heading">
        <a href="#" id="back-to-list" class="quiet-button">Seznam skladeb</a>
        <span id="song-position" class="eyebrow"></span>
        <h1 id="song-title" tabindex="-1"></h1>
      </div>
      <p id="detail-status" class="empty-state" role="status" hidden></p>
      <button id="retry" type="button" class="quiet-button" hidden>Zkusit znovu</button>
      <div id="song-content" class="song-content" hidden>
        <div class="score-column">
          <section class="panel" id="text-panel"><h2>Text a akordy</h2><pre id="song-text" class="score"></pre></section>
          <p id="no-score" class="empty-state" hidden>Text zatím není vložený.</p>
        </div>
        <section class="panel"><h2>Poznámky ke skladbě</h2><p class="section-caption">Posledních až 20 poznámek</p><div id="song-notes"></div></section>
      </div>
      <section id="song-info" class="song-content" aria-label="Nahrávky a další podklady" hidden>
        <div class="reference-column">
          <section class="panel"><h2>Nahrávky <span id="recording-count" class="count"></span></h2><div id="recordings"></div></section>
          <section class="panel" id="documents-panel"><h2>Další podklady</h2><div id="documents"></div></section>
        </div>
        <div id="song-overview"></div>
      </section>
      <section id="song-extra" aria-label="Mapa skladby" hidden></section>
      <nav class="song-navigation" aria-label="Přechod mezi skladbami"><button type="button" id="previous-song">Předchozí skladba<span></span></button><button type="button" id="next-song">Další skladba<span></span></button></nav>
    </section>
    <noscript><p class="empty-state">Pro hráčské zobrazení zapněte JavaScript. <a href="index.php">Otevřít běžnou zkušebnu</a></p></noscript>
  </main>
  <script type="application/json" id="song-data"><?php echo json_encode($songs, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE); ?></script>
</body>
</html>
