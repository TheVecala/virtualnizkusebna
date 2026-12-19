<?php
require_once __DIR__ . '/inc/session.php';
app_session_start();
require_once __DIR__ . "/../config.php";

header('Cache-Control: no-store');
require_once __DIR__ . '/inc/vz2_share.php';
$entry = in_array($_GET['continue'] ?? null, ['srovnavac','playlisty','soubory','nahravky','matice','useky'], true)
    ? $_GET['continue'].'.php' : 'index.php';
$rawQuery = $_SERVER['QUERY_STRING'] ?? '';
$returnParams = vz2_share_query($entry, $rawQuery, true);
$badLink = $returnParams === null;
$indexPath = rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/index.php'), '/') . '/index.php';
$login_action = $indexPath . ($entry === 'index.php' || $badLink ? '' :
    '?'.http_build_query(['v'=>'2','continue'=>basename($entry,'.php')] + $returnParams));
$legacyReturn = $indexPath;
if (!$badLink) {
    if ($entry === 'index.php') {
        $legacyReturn .= '?'.http_build_query(['v'=>'2'] + $returnParams);
    } else {
        $legacyReturn = $entry.($returnParams ? '?'.http_build_query($returnParams) : '');
    }
}
$isPost = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
$token = is_string($_POST['share_return'] ?? null) ? $_POST['share_return'] : '';
$now = time();
$pending = array_filter($_SESSION['vz2_login_returns'] ?? [], static fn($job) => $job['expires'] >= $now);
if (!$isPost) {
    $token = bin2hex(random_bytes(16));
    $pending = array_slice($pending, -15, null, true);
    $pending[$token] = ['expires'=>$now + 1800,'url'=>$legacyReturn];
    // Compatibility with old forms that posted only credentials. Versioned links require a form token.
    if (!isset($returnParams['share_v'])) $_SESSION['vz2_legacy_return'] = $legacyReturn;
}
$_SESSION['vz2_login_returns'] = $pending;
$login_username = is_string($_POST['username'] ?? null) ? $_POST['username'] : '';
$wrong_credentials = false;
$login_error = '';
$offerRemember = auth_device_enabled();
if (isset($_POST['submit_single'])) {
    try {
        $zadani_hesla = is_string($_POST['heslo'] ?? null) ? $_POST['heslo'] : '';
        $remember = $_POST['submit_single'] === 'remember';
        if ($remember && !isset($pending[$token])) {
            $login_error = 'Platnost formuláře vypršela. Zadej heslo znovu.';
            $token = bin2hex(random_bytes(16));
            $_SESSION['vz2_login_returns'] = array_slice($pending, -15, null, true);
            $_SESSION['vz2_login_returns'][$token] = ['expires'=>$now + 1800, 'url'=>$legacyReturn];
        } elseif (auth_login($login_username, $zadani_hesla, $remember)) {
            unset($_SESSION['chyba_prihlaseni_single']);
            $after_login = $pending[$token]['url'] ?? $indexPath;
            if ($token === '' && !isset($returnParams['share_v'])) {
                $after_login = $entry === 'index.php' ? ($_SESSION['vz2_legacy_return'] ?? $legacyReturn) : $legacyReturn;
            }
            unset($_SESSION['vz2_login_returns'][$token], $_SESSION['vz2_legacy_return']);
            header('Location: ' . $after_login);
            exit;
        } else {
            $wrong_credentials = true;
            $login_error = 'Nesprávné uživatelské jméno nebo heslo.';
        }
    } catch (AuthLoginRateLimited $e) {
        http_response_code(429);
        header('Retry-After: ' . $e->retryAfter);
        $login_error = 'Příliš mnoho neúspěšných pokusů. Zkuste to znovu za '
            . (int) ceil($e->retryAfter / 60) . ' min.';
    } catch (Throwable $e) {
        http_response_code(503);
        $login_error = 'Přihlášení nyní není dostupné. Zkuste to později.';
        error_log('Zkušebna: přihlášení není dostupné.');
    }
}
?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>">
<head>
    <meta charset="utf-8">
<?php require __DIR__.'/inc/browser_compat.php'; ?>
<?php require __DIR__.'/inc/vz2_identity.php'; ?>

    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Zkušebna DK!</title>
    <style><?php readfile(__DIR__ . '/../css/themes.css'); ?></style>
    <style>
        :root { background: var(--color-background); color: var(--color-text); font: 14px/1.6 system-ui, sans-serif; }
        * { box-sizing: border-box; }
        body { margin: 0; padding: max(28px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) max(28px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left)); }
        .login-shell { display: grid; place-items: center; min-height: calc(100vh - 56px); min-height: calc(100dvh - 56px); }
        .login-content { width: min(100%, 340px); min-width: 0; text-align: center; }
        .login-logo { display: block; width: clamp(120px, 26vh, 256px); height: auto; margin: auto; }
        [data-theme="light"] .login-logo { background: #292f2b; border-radius: 50%; }
        h1 { margin: 8px 0 0; font: 700 clamp(25px, 7vw, 36px)/1.12 system-ui, sans-serif; letter-spacing: -.04em; }
        h1 span { color: var(--color-primary); }
        .login-subtitle { margin: 8px 0 0; color: var(--color-text-muted); }
        form { margin-top: 24px; text-align: left; }
        label { display: block; margin-bottom: 8px; font-weight: 600; }
        input + label { margin-top: 18px; }
        input { width: 100%; min-width: 0; min-height: 48px; padding: 11px 14px; border: 1px solid var(--color-divider); border-radius: 6px; background: var(--color-login-input-bg); color: var(--color-text); font: 16px/1.5 system-ui, sans-serif; }
        input[aria-invalid="true"] { border-color: var(--color-danger); }
        .login-error { margin: 14px 0 0; color: var(--color-danger); overflow-wrap: anywhere; }
        button { display: block; width: 100%; min-height: 48px; margin-top: 18px; padding: 12px 16px; border: 1px solid var(--color-primary); border-radius: 6px; background: var(--color-primary); color: var(--color-on-primary); font: 650 14px/1.5 system-ui, sans-serif; cursor: pointer; }
        button:hover { background: var(--color-primary-hover); border-color: var(--color-primary-hover); }
        :focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; }
        @media (max-height: 540px) and (min-width: 540px) {
            body { padding-block: 12px; }
            .login-shell { min-height: calc(100dvh - 24px); }
            .login-content { width: min(100%, 690px); display: grid; grid-template-columns: 2fr 3fr; align-items: center; gap: 6%; }
            .login-logo { width: min(100%, 46vh); }
            h1 { font-size: 24px; }
            form { margin-top: 0; }
        }
        <?php if (!empty($offerRemember)): ?>
        @media (max-height: 740px) {
            body { padding-block: 8px; }
            .login-shell { min-height: calc(100dvh - 16px); }
            .login-logo { width: min(100%, 16vh); }
            .login-subtitle { line-height: 1.3; }
            form, input + label, button { margin-top: 8px; }
            label { margin-bottom: 4px; }
        }
        <?php endif; ?>
    </style>
</head>
<body>
<main class="login-shell">
    <section id="formular_prihlaseni" class="login-content" aria-labelledby="login-title">
        <div>
            <img class="login-logo" src="meat/vz-punk/logo.png" width="512" height="512" alt="">
            <h1 id="login-title">Virtuální <span>zkušebna</span></h1>
            <?php if (!empty($offerRemember)): ?>
            <p class="login-subtitle">Přihlašovací cookie platí 90 dní od posledního použití nebo do odhlášení. Host má jen běžnou relaci.</p>
            <?php else: ?>
            <p class="login-subtitle">Vstup pro kapelu DK!</p>
            <?php endif; ?>
        </div>
        <form action="<?= auth_h($login_action) ?>" method="post">
            <input type="hidden" name="share_return" value="<?= auth_h($token) ?>">
            <?php if ($badLink): ?><p role="alert">Odkaz není platný nebo odkazuje na jiné prostředí.</p><?php endif; ?>
            <label for="login-username">Uživatelské jméno</label>
            <input id="login-username" type="text" name="username" value="<?= auth_h(substr($login_username, 0, 128)) ?>" maxlength="32" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus<?php if ($wrong_credentials) echo ' aria-invalid="true"'; ?><?php if ($login_error !== '') echo ' aria-describedby="login-error"'; ?>>
            <label for="login-password">Heslo</label>
            <input id="login-password" type="password" name="heslo" autocomplete="current-password" required<?php if ($wrong_credentials) echo ' aria-invalid="true"'; ?><?php if ($login_error !== '') echo ' aria-describedby="login-error"'; ?>>
            <?php if ($login_error !== ''): ?>
            <p id="login-error" class="login-error" role="alert"><?php echo htmlspecialchars($login_error, ENT_QUOTES, 'UTF-8'); ?></p>
            <?php endif; ?>
            <?php if (!empty($offerRemember)): ?>
            <button type="submit" name="submit_single" value="remember">Přihlásit se na 90 dní</button>
            <button type="submit" name="submit_single" value="1">Přihlásit se jen pro tuto relaci</button>
            <?php else: ?>
            <button type="submit" name="submit_single" value="1">Vstoupit do zkušebny</button>
            <?php endif; ?>
        </form>
    </section>
</main>
</body>
</html>
