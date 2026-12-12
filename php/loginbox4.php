<?php
require_once __DIR__ . '/inc/session.php';
app_session_start();
require_once __DIR__ . "/../config.php";

header('Cache-Control: no-store');
$login_action = $_SERVER['PHP_SELF'];
$standalone_return = null;
if (in_array($_GET['continue'] ?? null, ['srovnavac', 'playlisty', 'soubory', 'nahravky', 'matice'], true)) {
    $destination = $_GET['continue'];
    $idKey = ['playlisty'=>'playlist_id', 'srovnavac'=>'song_id'][$destination] ?? null;
    $standalone_query = $idKey !== null && is_string($_GET[$idKey] ?? null) ? [$idKey=>$_GET[$idKey]] : [];
    $login_action .= '?'.http_build_query(['v'=>'2', 'continue'=>$destination] + $standalone_query);
    $standalone_return = $destination.'.php'.($standalone_query ? '?'.http_build_query($standalone_query) : '');
}
$login_username = is_string($_POST['username'] ?? null) ? $_POST['username'] : '';
$wrong_credentials = false;
$login_error = '';
if (isset($_POST['submit_single'])) {
    try {
        $zadani_hesla = is_string($_POST['heslo'] ?? null) ? $_POST['heslo'] : '';
        if (auth_login($login_username, $zadani_hesla)) {
            unset($_SESSION['chyba_prihlaseni_single']);
            $deep_link_query = $_SESSION['deep_link_after_login'] ?? '';
            unset($_SESSION['deep_link_after_login']);
            $after_login = $standalone_return ?? ('/index.php' . ($deep_link_query !== '' ? '?' . $deep_link_query : ''));
            header('Location: ' . $after_login);
            exit;
        }
        $wrong_credentials = true;
        $login_error = 'Nesprávné uživatelské jméno nebo heslo.';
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
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Zkušebna DK!</title>
    <style><?php readfile(__DIR__ . '/../css/themes.css'); ?></style>
    <style>
        :root { background: var(--color-background); color: var(--color-text); font: 14px/1.6 system-ui, sans-serif; }
        * { box-sizing: border-box; }
        body { margin: 0; padding: max(28px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) max(28px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left)); }
        .login-shell { display: flex; flex-direction: column; width: min(100%, 420px); min-height: calc(100vh - 56px); min-height: calc(100dvh - 56px); margin: auto; }
        .login-brand { display: flex; align-items: center; gap: 10px; color: var(--color-text-muted); font-size: 11px; font-weight: 650; letter-spacing: .12em; }
        .login-brand b { color: var(--color-primary); font-size: 13px; letter-spacing: .03em; }
        .login-brand span { border-left: 1px solid var(--color-divider); padding-left: 10px; }
        .login-content { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; padding: 40px 0; text-align: center; }
        .login-wave { display: flex; align-items: center; gap: 6px; height: 52px; margin-bottom: 29px; }
        .login-wave span { width: 5px; height: 12px; border-radius: 4px; background: var(--color-primary); }
        .login-wave span:nth-child(2), .login-wave span:nth-child(6) { height: 24px; }
        .login-wave span:nth-child(3), .login-wave span:nth-child(5) { height: 38px; }
        .login-wave span:nth-child(4) { height: 50px; }
        h1 { margin: 0; font: 700 clamp(36px, 10vw, 54px)/1.12 system-ui, sans-serif; letter-spacing: -.045em; }
        h1 span { color: var(--color-primary); }
        .login-subtitle { margin: 20px 0 0; color: var(--color-text-muted); }
        form { width: min(100%, 320px); margin-top: 32px; text-align: left; }
        label { display: block; margin-bottom: 8px; font-weight: 600; }
        input + label { margin-top: 18px; }
        input { width: 100%; min-width: 0; min-height: 48px; padding: 11px 14px; border: 1px solid var(--color-divider); border-radius: 6px; background: var(--color-login-input-bg); color: var(--color-text); font: 16px/1.5 system-ui, sans-serif; }
        input[aria-invalid="true"] { border-color: var(--color-danger); }
        .login-error { margin: 14px 0 0; color: var(--color-danger); overflow-wrap: anywhere; }
        button { display: block; width: 100%; min-height: 48px; margin-top: 18px; padding: 12px 16px; border: 1px solid var(--color-primary); border-radius: 6px; background: var(--color-primary); color: var(--color-on-primary); font: 650 14px/1.5 system-ui, sans-serif; cursor: pointer; }
        button:hover { background: var(--color-primary-hover); border-color: var(--color-primary-hover); }
        :focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; }
        @media (max-height: 600px) { .login-content { padding: 28px 0; } .login-wave { height: 38px; margin-bottom: 20px; } .login-wave span { max-height: 38px; } h1 { font-size: 36px; } form { margin-top: 24px; } }
    </style>
</head>
<body>
<main class="login-shell">
    <div class="login-brand"><b>DK</b><span>VIRTUÁLNÍ ZKUŠEBNA</span></div>
    <section id="formular_prihlaseni" class="login-content" aria-labelledby="login-title">
        <div class="login-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
        <h1 id="login-title">Zkušebna<br><span>DK!</span></h1>
        <p class="login-subtitle">Vstup pro kapelu</p>
        <form action="<?= auth_h($login_action) ?>" method="post">
            <label for="login-username">Uživatelské jméno</label>
            <input id="login-username" type="text" name="username" value="<?= auth_h(substr($login_username, 0, 128)) ?>" maxlength="32" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus<?php if ($wrong_credentials) echo ' aria-invalid="true"'; ?><?php if ($login_error !== '') echo ' aria-describedby="login-error"'; ?>>
            <label for="login-password">Heslo</label>
            <input id="login-password" type="password" name="heslo" autocomplete="current-password" required<?php if ($wrong_credentials) echo ' aria-invalid="true"'; ?><?php if ($login_error !== '') echo ' aria-describedby="login-error"'; ?>>
            <?php if ($login_error !== ''): ?>
            <p id="login-error" class="login-error" role="alert"><?php echo htmlspecialchars($login_error, ENT_QUOTES, 'UTF-8'); ?></p>
            <?php endif; ?>
            <button type="submit" name="submit_single" value="1">Vstoupit do zkušebny</button>
        </form>
    </section>
</main>
</body>
</html>
