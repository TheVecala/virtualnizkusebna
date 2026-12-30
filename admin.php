<?php
require_once __DIR__ . '/php/inc/session.php';
app_session_start();
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/php/inc/vz2_core.php';
auth_require_admin();
header('Cache-Control: no-store');
require_once __DIR__ . '/php/inc/admin_storage.php';

$storageError = '';
$storage = null;
try {
    $storage = admin_vz2_storage_report();
} catch (Throwable $e) {
    $storageError = 'Evidenci obsahu zkušebny se nepodařilo načíst.';
}

$error = '';
$notice = $_SESSION['admin_notice'] ?? '';
unset($_SESSION['admin_notice']);
$available = true;
$users = [];
$guest = [];
try {
    $db = auth_db();
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        auth_check_csrf($_POST);
        $db->begin_transaction();
        try {
            // Jeden společný zámek chrání účty a přechodná pravidla hesel
            // při současném ukládání z více oken nebo z alfa a beta verze.
            $guest = auth_settings($db, true);
            auth_refresh_session();
            if (!auth_is_admin()) {
                $db->rollback();
                auth_require_admin();
            }
            $action = auth_input($_POST, 'action');
            if (vz2_enabled()) vz2_ready(true);
            if ($action === 'member') {
                $prior = (!vz2_enabled() || empty($_POST['id'])) ? null : (vz2_rows($db,'SELECT username,name,role,active FROM users WHERE id=? FOR UPDATE',[(int)$_POST['id']])[0] ?? null);
                $memberId = auth_save_member($db, $_POST, $guest);
                if (vz2_enabled()) {
                    $member = vz2_one($db, 'SELECT username,name,role,active FROM users WHERE id=?', [$memberId]);
                    vz2_log($db, empty($_POST['id']) ? 'user.created' : 'user.updated', 'user', $memberId, $member['name'],
                        'Role: ' . $member['role'] . '; aktivní: ' . $member['active'],
                        changes:$prior ? vz2_changes($prior,$member) : null);
                }
            } elseif ($action === 'guest') {
                auth_save_guest($db, $_POST, $guest);
                if (vz2_enabled()) vz2_log($db, 'auth.guest_changed', 'auth_settings', 1, 'Přístup hosta',
                    'Povolen: ' . (($_POST['guest_enabled'] ?? '') === '1' ? 'ano' : 'ne'), changes:vz2_changes($guest,['guest_enabled'=>(int)(($_POST['guest_enabled']??'')==='1')]));
            } else {
                throw new InvalidArgumentException('Neplatná akce.');
            }
            $db->commit();
        } catch (Throwable $e) {
            $db->rollback();
            throw $e;
        }
        auth_refresh_session();
        if (!auth_is_admin()) {
            header('Location: index.php', true, 303);
            exit;
        }
        $_SESSION['admin_notice'] = 'Změny byly uloženy.';
        header('Location: admin.php#uzivatele', true, 303);
        exit;
    }
} catch (Vz2Error $e) {
    $error = $e->getMessage();
    http_response_code($e->status);
} catch (InvalidArgumentException $e) {
    $error = $e->getMessage();
    http_response_code(422);
} catch (Throwable $e) {
    $error = 'Administrace nyní není dostupná. Zkuste to později.';
    $available = false;
    http_response_code(503);
    error_log('Zkušebna: chyba při načítání nebo ukládání administrace.');
}
if ($available) {
    try {
        $users = $db->query('SELECT id, username, name, role, active FROM users ORDER BY active DESC, name, id')->fetch_all(MYSQLI_ASSOC);
        $guest = auth_settings($db);
    } catch (Throwable $e) {
        $error = 'Administrace nyní není dostupná. Zkuste to později.';
        $available = false;
        http_response_code(503);
    }
}

function admin_member_form(array $user, bool $finalized): void {
    $isNew = empty($user['id']);
    $prefix = $isNew ? 'new' : 'user-' . (int) $user['id'];
    // Preserve non-secret fields after a validation error, never submitted passwords.
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && ($_POST['action'] ?? '') === 'member'
        && ($_POST['id'] ?? '') === ($isNew ? '' : (string) $user['id'])) {
        foreach (['name', 'username', 'role'] as $field) {
            if (isset($_POST[$field]) && is_string($_POST[$field])) $user[$field] = $_POST[$field];
        }
        $user['active'] = ($_POST['active'] ?? '') === '1' ? 1 : 0;
    }
    ?>
    <form method="post" action="admin.php#uzivatele" class="admin-form">
      <input type="hidden" name="csrf" value="<?= auth_h(auth_csrf_token()) ?>">
      <input type="hidden" name="action" value="member">
      <input type="hidden" name="id" value="<?= $isNew ? '' : (int) $user['id'] ?>">
      <div class="form-fields">
        <label for="<?= $prefix ?>-name">Zobrazované jméno<input id="<?= $prefix ?>-name" name="name" maxlength="100" value="<?= auth_h($user['name']) ?>" required autocomplete="off"></label>
        <label for="<?= $prefix ?>-username">Uživatelské jméno<input id="<?= $prefix ?>-username" name="username" minlength="3" maxlength="32" value="<?= auth_h($user['username'] ?? '') ?>" required autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="<?= $prefix ?>-username-hint"></label>
        <label for="<?= $prefix ?>-role">Role<select id="<?= $prefix ?>-role" name="role"><option value="muzikant" <?= $user['role'] === 'muzikant' ? 'selected' : '' ?>>muzikant</option><option value="admin" <?= $user['role'] === 'admin' ? 'selected' : '' ?>>admin</option></select></label>
        <label for="<?= $prefix ?>-password">Nové heslo<input id="<?= $prefix ?>-password" type="password" name="password" minlength="3" autocomplete="new-password" <?= $isNew ? 'required' : '' ?>></label>
        <label for="<?= $prefix ?>-confirmation">Potvrzení hesla<input id="<?= $prefix ?>-confirmation" type="password" name="password_confirmation" minlength="3" autocomplete="new-password" <?= $isNew ? 'required' : '' ?>></label>
      </div>
      <label class="check-label"><input type="checkbox" name="active" value="1" <?= (int) $user['active'] ? 'checked' : '' ?>> Aktivní účet</label>
      <p class="form-hint" id="<?= $prefix ?>-username-hint">Uživatelské jméno: 3–32 znaků bez diakritiky a mezer, začíná písmenem nebo číslicí. Povolena je také tečka, pomlčka a podtržítko. Velikost písmen se nerozlišuje; jméno host je vyhrazené pro hosty.</p>
      <p class="form-hint">Heslo alespoň 3 znaky, nejvýše 72 bajtů (diakritika zabere více).<?= $isNew ? '' : ' Prázdné ponechá současné heslo.' ?><?= !$isNew && !$finalized ? ' Při opětovné aktivaci zadejte heslo znovu pro kontrolu shody s jinými přístupy.' : '' ?></p>
      <button type="submit"><?= $isNew ? 'Přidat člena' : 'Uložit změny' ?></button>
    </form>
    <?php
}
?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>">
<head>
  <meta charset="utf-8">
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>

  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Administrace · Zkušebna DK!</title>
  <link rel="stylesheet" href="css/themes.css?v=<?= filemtime(__DIR__ . '/css/themes.css') ?>">
  <link rel="stylesheet" href="css/help.css?v=<?= filemtime(__DIR__ . '/css/help.css') ?>">
  <link rel="stylesheet" href="css/admin.css?v=<?= filemtime(__DIR__ . '/css/admin.css') ?>">
<link rel="stylesheet" href="css/vz2-select.css?v=<?=filemtime(__DIR__.'/css/vz2-select.css')?>">
<script defer src="js/vz2-select.js?v=<?=filemtime(__DIR__.'/js/vz2-select.js')?>"></script>
  <?php require __DIR__ . '/php/inc/card_help_assets.php'; ?>
</head>
<body class="admin-page">
  <a class="skip-link" href="#obsah">Přeskočit na obsah</a>
  <header class="help-header">
    <a class="help-brand" href="index.php"><span>ZKUŠEBNA</span><small>ADMINISTRACE</small></a>
    <a class="back-link" href="index.php">← Zpět do zkušebny</a>
  </header>
  <div class="help-layout">
    <aside class="help-nav" aria-label="Sekce administrace"><strong>Administrace</strong><nav><a href="#uzivatele" class="active">Uživatelé</a><a href="#server">Server</a><a href="#nastaveni">Nastavení</a><a href="admin-help.php">Přehled nápovědy</a></nav></aside>
    <main id="obsah" class="help-content">
      <h1>Administrace</h1>
      <p><a href="admin-help.php">Přehled nápovědy</a></p>
      <?php if (vz2_enabled()): ?><p><a href="index.php?v=2">VZ2 — nahrávky, operace a deník</a></p><?php endif; ?>
      <?php if ($error): ?><p class="admin-message error" role="alert"><?= auth_h($error) ?></p><?php endif; ?>
      <?php if ($notice): ?><p class="admin-message" role="status"><?= auth_h($notice) ?></p><?php endif; ?>
      <?php if ($available): ?>
      <section id="uzivatele" class="help-section">
        <h2>Uživatelé</h2>
        <h3>Členové kapely</h3>
        <div class="member-list">
          <?php foreach ($users as $user): ?>
          <details class="member-row" <?= $error && ($_POST['action'] ?? '') === 'member' && ($_POST['id'] ?? '') === (string) $user['id'] ? 'open' : '' ?>>
            <summary><span class="member-name"><?= auth_h($user['name']) ?></span><span class="member-role"><?= auth_h($user['role']) ?></span><span class="member-status"><?= (int) $user['active'] ? 'aktivní' : 'neaktivní' ?></span><span class="edit-label">Upravit</span></summary>
            <?php admin_member_form($user, auth_username_login_finalized($guest)); ?>
          </details>
          <?php endforeach; ?>
        </div>
        <details class="add-member" <?= $error && ($_POST['action'] ?? '') === 'member' && ($_POST['id'] ?? '') === '' ? 'open' : '' ?>>
          <summary>+ Přidat člena</summary>
          <?php admin_member_form(['id' => null, 'username' => '', 'name' => '', 'role' => 'muzikant', 'active' => 1], auth_username_login_finalized($guest)); ?>
        </details>
        <div class="guest-access">
          <h3>Přístup pro hosty</h3>
          <p>Hosté se přihlašují uživatelským jménem <strong>host</strong> a společným heslem.</p>
          <form method="post" action="admin.php#uzivatele" class="admin-form">
            <input type="hidden" name="csrf" value="<?= auth_h(auth_csrf_token()) ?>">
            <input type="hidden" name="action" value="guest">
            <label class="check-label"><input type="checkbox" name="guest_enabled" value="1" <?= (int) $guest['guest_enabled'] ? 'checked' : '' ?>> Povolit hostovský přístup</label>
            <p class="form-hint">Heslo <?= $guest['guest_password_hash'] ? 'je nastavené.' : 'zatím není nastavené.' ?><?= !auth_username_login_finalized($guest) ? ' Při zapnutí zadejte heslo a potvrzení pro kontrolu shody s členy.' : ' Prázdné ponechá současné heslo.' ?></p>
            <details <?= $error && ($_POST['action'] ?? '') === 'guest' ? 'open' : '' ?>><summary>Změnit / zadat heslo</summary>
              <div class="form-fields">
                <label>Nové heslo<input type="password" name="password" minlength="3" autocomplete="new-password"></label>
                <label>Potvrzení hesla<input type="password" name="password_confirmation" minlength="3" autocomplete="new-password"></label>
              </div>
              <p class="form-hint">Heslo alespoň 3 znaky, nejvýše 72 bajtů (diakritika zabere více).</p>
            </details>
            <button type="submit">Uložit přístup hostů</button>
          </form>
        </div>
      </section>
      <?php endif; ?>
      <?php require __DIR__ . '/php/inc/admin_storage_view.php'; ?>
      <section id="nastaveni" class="help-section placeholder-section"><h2>Nastavení</h2><p>Zatím bez nastavení.</p></section>
    </main>
  </div>
</body>
</html>
