'use strict';
// Real HTTP + PHP + MariaDB, in a private temporary copy. Never loads site config.
// PHP_BIN and VZ2_TEST_DB_PORT (dedicated localhost, not 3306) are mandatory.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const php = process.env.PHP_BIN;
const dbPort = Number(process.env.VZ2_TEST_DB_PORT);
const vz2TableCount = 20;
const playMigrationSuite = process.env.VZ2_TEST_SUITE === 'play-migration';
const playsBrowserSuite = process.env.VZ2_TEST_SUITE === 'plays-browser';
const recordingsPageSuite = process.env.VZ2_TEST_SUITE === 'recordings-page';
const matrixPageSuite = process.env.VZ2_TEST_SUITE === 'matrix-page';
const segmentsPickerSuite = process.env.VZ2_TEST_SUITE === 'segments-picker';
const playlistPickerSuite = process.env.VZ2_TEST_SUITE === 'playlist-picker';
assert(php && Number.isInteger(dbPort) && dbPort > 1024 && dbPort < 65536 && dbPort !== 3306, 'Set PHP_BIN and dedicated VZ2_TEST_DB_PORT');
const root = path.resolve(__dirname, '..', '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vz2-integration-'));
const web = path.join(temp, 'web');
const media = path.join(temp, 'media');
const database = 'vz2_test_' + crypto.randomBytes(6).toString('hex');
fs.mkdirSync(web); fs.mkdirSync(media);
// PHP's development server otherwise sends a missing root-level .php URL to index.php.
// Model the deployed document root: real files execute, missing paths are 404.
const router = path.join(temp, 'router.php');
fs.writeFileSync(router, `<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/' || is_file($_SERVER['DOCUMENT_ROOT'] . $path)) return false;
http_response_code(404); echo 'Not found';
`);
const write = (name, value) => { fs.mkdirSync(path.dirname(name), { recursive: true }); fs.writeFileSync(name, value); };
const phpString = value => "'" + String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
for (const dir of ['php', 'js', 'css', 'meat', 'help']) fs.cpSync(path.join(root, dir), path.join(web, dir), { recursive: true });
for (const dir of ['migrations', 'tools']) fs.cpSync(path.join(root, '_pomocne', dir), path.join(web, dir), { recursive: true });
for (const file of ['index.php', 'admin.php', 'admin-help.php', 'help.php', 'help-map.php', 'prehled.php', 'useky.php', 'srovnavac.php', 'playlisty.php', 'nahravky.php', 'matice.php', 'navod-playlist.php', 'soubory.php', 'live.php', 'simple.php', 'hrani.php', 'config.theme.php', 'maintenance.html']) fs.copyFileSync(path.join(root, file), path.join(web, file));
if (process.env.VZ2_TEST_SUITE === 'share') fs.symlinkSync(web, path.join(web, 'instalace'), 'junction');
write(path.join(media, '.vz2-storage-id'), database);
write(path.join(temp, 'db.php'), `<?php
if(PHP_SAPI!=='cli')exit;
mysqli_report(MYSQLI_REPORT_ERROR|MYSQLI_REPORT_STRICT);
$db=new mysqli('127.0.0.1','root',${phpString(process.env.VZ2_TEST_DB_PASS || '')},'',${dbPort});
$db->set_charset('utf8mb4');
$command=json_decode(stream_get_contents(STDIN),true,32,JSON_THROW_ON_ERROR);
if($command['action']==='init'){
 $db->query('CREATE DATABASE ${database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');$db->select_db('${database}');
 $db->query("SET SESSION sql_mode='NO_ENGINE_SUBSTITUTION,NO_ZERO_DATE'");
 foreach(['001_personal_accounts.sql','002_vz2.sql','003_vz2_discussion_body.sql','004_vz2_song_map.sql','005_vz2_rehearsal_history.sql','006_vz2_rehearsal_starts.sql','007_login_usernames.sql','008_login_usernames_finalize.sql','009_timestamp_intervals.sql','010_vz2_song_details.sql','011_vz2_audio_replacement.sql','012_vz2_best_takes.sql','013_vz2_best_take_song_orders.sql','014_vz2_playlists.sql','015_vz2_playlist_plays.sql'${playMigrationSuite ? '' : ",'016_vz2_play_identity.sql'"},'018_vz2_beat_templates.sql','019_vz2_activity.sql'] as $file){$db->multi_query(file_get_contents(${phpString(path.join(web, 'migrations') + '/')}.$file));do{if($r=$db->store_result())$r->free();}while($db->more_results()&&$db->next_result());}
 foreach([['Admin','admin','admin-test'],['Alice','muzikant','alice-test'],['Bob','muzikant','bob-test']] as $u){$s=$db->prepare('INSERT INTO users(username,name,role,password_hash) VALUES (?,?,?,?)');$s->execute([strtolower($u[0]),$u[0],$u[1],password_hash($u[2],PASSWORD_DEFAULT)]);}
 $s=$db->prepare('UPDATE auth_settings SET guest_enabled=1,guest_password_hash=? WHERE id=1');$s->execute([password_hash('guest-test',PASSWORD_DEFAULT)]);
 echo json_encode(['version'=>$db->server_info,'mode'=>$db->query('SELECT @@SESSION.sql_mode')->fetch_row()[0]]);
}elseif(in_array($command['action'],['migrate_plays','backfill_plays'],true)){
 $db->select_db('${database}');$sql=file_get_contents(${phpString(path.join(web, 'migrations', '016_vz2_play_identity.sql'))});
 if($command['action']==='backfill_plays')$sql=substr($sql,strpos($sql,'START TRANSACTION;'));
 try{
  $db->multi_query($sql);$inserted=null;
  do{if($r=$db->store_result()){if($row=$r->fetch_assoc())$inserted=$row['inserted_plays']??$inserted;$r->free();}}while($db->more_results()&&$db->next_result());
  echo json_encode(['inserted'=>$inserted===null?null:(int)$inserted]);
 }catch(mysqli_sql_exception $e){echo json_encode(['code'=>$e->getCode(),'error'=>$e->getMessage()]);}
}elseif($command['action']==='migrate_song_details'){
 $db->select_db('${database}');$db->multi_query(file_get_contents(${phpString(path.join(web, 'migrations', '010_vz2_song_details.sql'))}));
 do{if($r=$db->store_result())$r->free();}while($db->more_results()&&$db->next_result());echo '{}';
}elseif($command['action']==='drop'){$db->query('DROP DATABASE ${database}');echo '{}';}
elseif($command['action']==='runtime_mode'){
 $defaultMode=$db->query('SELECT @@SESSION.sql_mode')->fetch_row()[0];
 require ${phpString(path.join(web, 'config.php'))};
 $connection=auth_db();
 $authMode=$connection->query('SELECT @@SESSION.sql_mode')->fetch_row()[0];
 $connection->query('CREATE TEMPORARY TABLE strict_probe (v VARCHAR(1)) ENGINE=InnoDB');
 $rejected=false;
 try{$connection->query("INSERT INTO strict_probe VALUES ('too long')");}catch(mysqli_sql_exception $e){if($e->getCode()!==1406)throw $e;$rejected=true;}
 require ${phpString(path.join(web, 'php/inc/vz2_core.php'))};
 echo json_encode(['defaultMode'=>$defaultMode,'authMode'=>$authMode,'vz2Mode'=>vz2_db()->query('SELECT @@SESSION.sql_mode')->fetch_row()[0],'rejected'=>$rejected,'sameConnection'=>$connection===vz2_db()]);
}
else{$db->select_db('${database}');$s=$db->prepare($command['sql']);$s->execute($command['params']??[]);$r=$s->get_result();echo json_encode($r?$r->fetch_all(MYSQLI_ASSOC):['affected'=>$s->affected_rows,'id'=>$db->insert_id]);}
`);
function db(sql, params = []) { return JSON.parse(execFileSync(php, [path.join(temp, 'db.php')], { input: JSON.stringify({ action: 'query', sql, params }), windowsHide: true, timeout: 15000 }).toString()); }
function dbAction(action) { return JSON.parse(execFileSync(php, [path.join(temp, 'db.php')], { input: JSON.stringify({ action }), windowsHide: true, timeout: 30000 }).toString()); }
let checks = 0;
function check(ok, label) { assert(ok, label); console.log('OK ' + (++checks) + ': ' + label); }
function wav(seconds = 1) {
    const n = 8000 * seconds, b = Buffer.alloc(44 + n * 2);
    b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
    b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b;
}
(async () => {
    let server, created = false;
    const socket = require('node:net').createServer();
    await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
    const port = socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    const base = 'http://127.0.0.1:' + port + '/';
    write(path.join(web, 'config.php'), `<?php
define('DB_HOST','127.0.0.1:${dbPort}');define('DB_USER','root');define('DB_PASS',${phpString(process.env.VZ2_TEST_DB_PASS || '')});define('DB_NAME','${database}');
define('SITE_URL','${base.slice(0, -1)}');define('MAIL_FROM','test@example.invalid');
define('VZ2_ENABLED',true);define('VZ2_WRITES_ENABLED',true);define('VZ2_ENVIRONMENT','beta');define('VZ2_DATASET_KEY','${database}');define('VZ2_STORAGE_ROOT',${phpString(media)});
define('VZ2_PUBLIC_ROOT',${phpString(web)});define('VZ2_STORAGE_ACCESS','private');
$GLOBALS['PRAVA']=['host'=>[],'muzikant'=>['edit_text','upload','comment','reorder','move_file','delete_file','create_val','rename_val','edit_recording_label'],'admin'=>['edit_text','upload','comment','reorder','move_file','delete_file','create_val','rename_val','delete_val','edit_recording_label']];
function ma_pravo(string $p):bool{return in_array($p,$GLOBALS['PRAVA'][$_SESSION['role']??'']??[],true);}
require_once __DIR__.'/config.theme.php';
require_once __DIR__.'/php/auth.php';auth_refresh_session();
`);
    const clients = Object.fromEntries(['admin', 'alice', 'bob', 'guest', 'anon'].map(n => [n, {}]));
    async function request(client, url, fields, options = {}) {
        const headers = { Connection: 'close', Cookie: client.cookie || '', ...(options.headers || {}) };
        let body;
        if (fields instanceof FormData) body = fields;
        else if (fields) { body = options.form ? new URLSearchParams(fields).toString() : JSON.stringify(fields); headers['Content-Type'] = options.form ? 'application/x-www-form-urlencoded' : 'application/json'; }
        if (fields && !options.noCsrf) headers['X-CSRF-Token'] = client.csrf || '';
        const r = await fetch(base + url, { method: fields ? 'POST' : 'GET', body, headers, redirect: 'manual', signal: AbortSignal.timeout(Number(process.env.VZ2_TEST_HTTP_TIMEOUT_MS || 15000)) });
        if (r.headers.get('set-cookie')) client.cookie = r.headers.get('set-cookie').split(';')[0];
        const buffer = Buffer.from(await r.arrayBuffer()), text = buffer.toString();
        return { status: r.status, text, buffer, headers: r.headers, json: () => JSON.parse(text) };
    }
    async function login(name, prefix = '') {
        const c = prefix ? {} : clients[name];
        const url = prefix + 'index.php?v=2';
        await request(c, url);
        const r = await request(c, url, { submit_single: '1', username: name === 'guest' ? 'host' : name, heslo: name + '-test' }, { form: true });
        assert.equal(r.status, 302, r.text);
        assert.match(r.headers.get('set-cookie') || '', /; HttpOnly/i, 'login cookie must be HttpOnly');
        assert.match(r.headers.get('set-cookie') || '', /; SameSite=Lax/i, 'login cookie must use SameSite=Lax');
        const page = await request(c, url);
        assert.equal(page.status, 200, page.text);
        c.csrf = JSON.parse(page.text.match(/window.VZ2=(.*?);/)[1]).csrf;
        return c;
    }
    const api = (who, fields, options) => request(clients[who], 'php/ajax/vz2.php', fields, options);
    async function good(who, fields) { const r = await api(who, fields); assert(r.status < 300, r.text); return r.json(); }
    const catalog = who => good(who);
    async function upload(who, collection, title, kind = 'single', names = ['take.wav'], bodies = [wav()], requestKey = crypto.randomBytes(16).toString('hex')) {
        const form = new FormData(); Object.entries({ action: 'upload', collection_id: collection, title, kind, file_count: names.length, request_key: requestKey }).forEach(([k, v]) => form.append(k, String(v)));
        names.forEach((n, i) => form.append('files[]', new Blob([bodies[i]]), n));
        return api(who, form);
    }
    try {
        console.log('TEMP ' + temp);
        const init = dbAction('init'); created = true; console.log('MariaDB ' + init.version);
        if (playMigrationSuite) {
            const container = process.env.VZ2_TEST_DB_CONTAINER;
            const restore = container ? require('./vz2_plays_restore.integration')({ container, database, root, check }) : null;
            require('./vz2_play_identity_migration.integration')({ db, dbAction, check, restore });
        }
        check(db("SHOW TABLES LIKE 'vz2_%'").length === vz2TableCount, `migrations create ${vz2TableCount} VZ2 tables`);
        const requiredModes = ['STRICT_TRANS_TABLES','ERROR_FOR_DIVISION_BY_ZERO','NO_ENGINE_SUBSTITUTION'];
        const hasRequiredModes = mode => requiredModes.every(m => mode.split(',').includes(m));
        check(hasRequiredModes(init.mode) && init.mode.split(',').includes('NO_ZERO_DATE'), 'migration enables strict mode from a non-strict session and preserves additional modes');
        const runtimeMode = dbAction('runtime_mode');
        if (process.env.VZ2_TEST_EXPECT_NONSTRICT_DEFAULT === '1') check(!runtimeMode.defaultMode.includes('STRICT_'), 'test server reproduces non-strict hosting default');
        check(hasRequiredModes(runtimeMode.authMode) && hasRequiredModes(runtimeMode.vz2Mode) && runtimeMode.sameConnection, 'login, admin and VZ2 share a configured strict connection');
        check(runtimeMode.rejected, 'application connection rejects silent VARCHAR truncation');
        const preflight = execFileSync(php, [path.join(web, 'tools', 'vz2_preflight.php')], {windowsHide:true}).toString();
        check(preflight.includes(`${vz2TableCount} VZ2 tables`) && !preflight.includes('FAIL'), 'read-only preflight succeeds against isolated configuration');
        // This fixture changes config between requests to test read-only deployment.
        // Direct output avoids filling a pipe while synchronous fixture queries block Node.
        const log = fs.openSync(path.join(temp, 'http.log'), 'a');
        try {
            server = spawn(php, ['-d', 'opcache.enable=0', '-d', 'disable_functions=link', '-d', 'session.save_path=' + temp, '-d', 'upload_max_filesize=8M', '-d', 'post_max_size=32M', '-S', '127.0.0.1:' + port, '-t', web, router], { cwd: web, windowsHide: true, stdio: ['ignore', log, log] });
        } finally { fs.closeSync(log); }
        for (let i = 0; i < 50; i++) { try { await request(clients.anon, 'index.php?v=2'); break; } catch (_) { await new Promise(r => setTimeout(r, 100)); } }
        if (process.env.VZ2_TEST_SUITE === 'remember') {
            await require('./remember.integration')({ web, temp, db, check, base, php });
            console.log('PASS ' + checks + ' checks');
            return;
        }
        for (const name of ['admin', 'alice', 'bob', 'guest']) await login(name);
        for (const name of ['anon', 'alice', 'guest']) {
            check((await request(clients[name], 'admin-help.php')).status === 403, 'help overview denies ' + name);
        }
        const helpOverview = await request(clients.admin, 'admin-help.php');
        check(helpOverview.status === 200 && helpOverview.text.includes('<h1>Přehled nápovědy</h1>'), 'administrator sees the help overview');
        check(helpOverview.headers.get('cache-control') === 'no-store', 'help overview is not cached');
        check((await request(clients.admin, 'admin.php')).text.includes('href="admin-help.php"'), 'administration links to the help overview');
        if (process.argv.includes('--card-help')) {
            const content = 'php/ajax/vz2_content.php';
            const marker = 'Obsah integračního testu ' + crypto.randomUUID();
            const thread = (await request(clients.alice, content + '?action=discussion&scope=ideas')).json().thread;
            assert.equal((await request(clients.alice, content, { action: 'post_create', thread_id: thread.id, body: marker })).status, 200);
            assert((await request(clients.alice, content + '?action=discussion&scope=ideas')).text.includes(marker));
            const guestPage = (await request(clients.guest, 'index.php')).text;
            const publicHelp = JSON.parse(guestPage.match(/id="card-help-data">([\s\S]*?)<\/script>/)[1]);
            assert(publicHelp.cards.collaboration_intro);
            assert.equal((await request(clients.anon, 'help-map.php')).status, 401);
            assert(!guestPage.includes('href="admin.php"'));
            assert((await request(clients.admin, 'index.php')).text.includes('href="admin.php"'));
            const submenu = guestPage.match(/<details class="shell-pages">([\s\S]*?)<\/details>/)[1];
            assert.deepEqual([...submenu.matchAll(/href="([^"]+)"/g)].map(match => match[1]), [
                'nahravky.php', 'matice.php', 'live.php', 'playlisty.php', 'srovnavac.php',
                'useky.php', 'prehled.php', 'soubory.php', 'help-map.php',
            ]);
            assert.equal(publicHelp.admin, undefined);
            check(!JSON.stringify(publicHelp).includes(marker) && !(await request(clients.admin, 'admin-help.php')).text.includes(marker),
                'both help catalogues contain static examples without live posts or admin audit data');
            const { chromium } = require('playwright');
            const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath() });
            try {
                const page = await browser.newPage();
                const errors = [];
                page.on('pageerror', e => errors.push(e.message));
                await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
                const map = await request(clients.guest, 'help-map.php');
                assert.equal(map.status, 200);
                await page.route(base + 'help-map.php', route => route.fulfill({ contentType: 'text/html', body: map.text }));
                await page.goto(base + 'help-map.php');
                for (const width of [360, 1280]) {
                    await page.setViewportSize({ width, height: 800 });
                    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
                    const nodes = page.locator('.guide-map [data-guide]');
                    assert.equal(await nodes.count(), 11);
                    for (const node of await nodes.all()) {
                        await node.click();
                        assert.equal(await page.locator('#card-help-title').textContent(), await node.textContent());
                        await page.keyboard.press('Escape');
                    }
                }
                check(true, 'guest can open every guide node on mobile and desktop');
                const helpUrl = base + 'admin-help.php';
                // Use the administrator's real authenticated PHP response and served assets.
                await page.route(helpUrl, route => route.fulfill({ contentType: 'text/html', body: helpOverview.text }));
                await page.goto(helpUrl);
                await page.evaluate(() => sessionStorage.setItem('vz2:card-help:v1', '["intro","looper_intro"]'));
                assert.match(await page.locator('#help-check-summary').textContent(), /0 chyb · 0 upozornění/);
                const intro = page.locator('#help-tree > details').first();
                assert.equal(await intro.getAttribute('open'), null);
                await intro.locator(':scope > summary').click();
                await intro.locator('summary').filter({ hasText: 'Další funkce' }).click();
                await page.getByText('odkaz na kartičku', { exact: false }).first().waitFor();
                await intro.locator('summary').filter({ hasText: 'Nahrávky zkoušek' }).click();
                await intro.locator('summary').filter({ hasText: 'Přehrávání úseků' }).click();
                await intro.getByText('· cyklus', { exact: true }).first().waitFor();
                await page.locator('#help-show-list').click();
                const directory = path.join(root, 'help', 'cards');
                const total = fs.readdirSync(directory).filter(file => file.endsWith('.json'))
                    .reduce((n, file) => n + JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')).length, 0);
                assert.equal(await page.locator('#help-count').textContent(), 'Zobrazeno ' + total + ' z ' + total + ' kartiček.');
                await page.locator('#help-list .search-disclosure > summary').click();
                await page.locator('#help-filter').fill('offline_full_recording');
                assert.equal(await page.locator('#help-count').textContent(), 'Zobrazeno 1 z ' + total + ' kartiček.');
                await page.locator('#help-filter').fill('smycka');
                assert(await page.locator('#help-groups').getByRole('button', { name: 'Pusť si skladbu ve smyčce.' }).isVisible());
                await page.locator('#help-filter').fill('jedna nahravka');
                await page.locator('#help-groups').getByRole('button', { name: 'Jedna nahrávka, více skladeb' }).click();
                const detail = page.locator('#help-detail');
                assert.match(await detail.locator('dl').textContent(), /recordings_full[\s\S]*help\/cards\/recordings\.json/);
                await detail.locator('img').evaluate(img => img.decode());
                await detail.getByRole('button', { name: /„Přehrávání úseků“ →/ }).click();
                assert.equal(await detail.locator('h2').textContent(), 'Co je úsek nahrávky?');
                await detail.getByRole('button', { name: 'Otevřít modální náhled' }).click();
                const dialog = page.locator('#card-help-dialog');
                assert.equal(await dialog.locator('h2').textContent(), 'Co je úsek nahrávky?');
                await dialog.getByRole('button', { name: 'Looper', exact: true }).click();
                await dialog.getByRole('button', { name: 'Úvod', exact: true }).click();
                await page.keyboard.press('Escape');
                assert(await dialog.isHidden());
                assert.equal(await page.evaluate(() => sessionStorage.getItem('vz2:card-help:v1')), '["intro","looper_intro"]');
                await page.locator('#help-filter').fill('collaboration_intro');
                await page.locator('#help-groups').getByRole('button', { name: publicHelp.cards.collaboration_intro.title }).click();
                await detail.locator('img').evaluate(img => img.decode());
                await detail.getByRole('button', { name: 'Otevřít modální náhled' }).click();
                assert.equal(await dialog.locator('.card-help-next').count(), 3);
                await page.keyboard.press('Escape');
                await page.locator('#help-filter').fill('songmap_intro');
                await page.locator('#help-groups').getByRole('button', { name: 'Neztrať se ve skladbě' }).click();
                assert.equal(await detail.locator('.card-help-map-bars svg').count(), 24);
                await detail.getByRole('button', { name: 'Otevřít modální náhled' }).click();
                assert.equal(await dialog.locator('.card-help-next .ti-chevron-right').count(), 3);
                assert.equal(await dialog.locator('.card-help-map-bars svg').count(), 24);
                await page.keyboard.press('Escape');
                for (const [id, phrase] of [['songmap_play', '12 barev'], ['songmap_edit', '1 MiB']]) {
                    await page.locator('#help-filter').fill(id);
                    await page.locator('#help-groups').getByRole('button', { name: publicHelp.cards[id].title }).click();
                    await detail.getByRole('button', { name: 'Otevřít modální náhled' }).click();
                    assert((await dialog.textContent()).includes(phrase));
                    await page.keyboard.press('Escape');
                }
                await page.locator('#help-filter').fill('management_delete_audio');
                await page.locator('#help-groups').getByRole('button', { name: 'Co zůstane po odstranění audia?' }).click();
                assert(await detail.locator('.card-help-warning').isVisible());
                await detail.getByRole('button', { name: 'Otevřít modální náhled' }).click();
                assert(await dialog.locator('.card-help-warning').isVisible());
                await page.keyboard.press('Escape');
                for (const [file, role, trigger, title] of [
                    ['admin.php', 'admin', '#server-storage-help', 'Správa Zkušebny'],
                    ['soubory.php', 'guest', '#file-browser-help', 'Kde najdeš jednotlivé soubory?'],
                ]) {
                    const response = await request(clients[role], file);
                    assert.equal(response.status, 200);
                    await page.route(base + file, route => route.fulfill({ contentType: 'text/html', body: response.text }));
                    await page.goto(base + file);
                    await page.locator(trigger).click();
                    assert.equal(await dialog.locator('h2').textContent(), title);
                    await page.keyboard.press('Escape');
                    assert(await dialog.isHidden());
                }
                check(true, 'storage administration and file browser open contextual help');
                assert.deepEqual(errors, []);
                check(true, 'help overview tree, cycles, duplicate references, filter, links, artwork and isolated interactive preview');
            } finally { await browser.close(); }
            return;
        }
        check((await request(clients.admin, 'vz2.php')).status === 404, 'removed page entry point is unavailable');
        const entryPath = path.join(web, 'index.php');
        const normalEntry = fs.readFileSync(entryPath, 'utf8');
        const maintenanceEntry = normalEntry.replace('$maintenanceMode = false;', '$maintenanceMode = true;');
        assert.notEqual(maintenanceEntry, normalEntry, 'maintenance switch must be present in index.php');
        write(entryPath, maintenanceEntry);
        try {
            for (const url of ['', 'index.php?v=2&recording_id=42']) {
                const response = await request(clients.admin, url);
                check(response.status === 302 && response.headers.get('location') === 'maintenance.html',
                    'maintenance switch redirects ' + (url || '/') + ' before rendering the application');
            }
            check((await request(clients.anon, 'maintenance.html')).status === 200, 'maintenance target exists');
        } finally { write(entryPath, normalEntry); }
        check((await request(clients.admin, 'index.php?v=2')).status === 200, 'application resumes after maintenance switch is disabled');
        if (process.env.VZ2_TEST_SUITE === 'hotfix01') {
            await require('./vz2_hotfix01.browser')({base, clients, good, request, upload, wav, check});
            console.log('PASS L01 + U03: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'activity') {
            await require('./vz2_activity.integration')({ base, clients, good, request, db, check, upload, wav });
            console.log('PASS activity suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'index-recordings') {
            await require('./vz2_recordings.browser')({ base, clients, good, request, db, check, temp, upload, wav });
            console.log('PASS index recordings suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'share') {
            await require('./vz2_share.integration')({base,clients,request,good,upload,wav,db,check});
            console.log('PASS sharing suite: ' + checks + ' checks'); return;
        }
        if (playMigrationSuite || process.env.VZ2_TEST_SUITE === 'play-identity') {
            await require('./vz2_play_identity.integration')({ clients, request, good, upload, wav, db, check, media });
            console.log('PASS stable play identity suite: ' + checks + ' checks'); return;
        }
        if (playsBrowserSuite || recordingsPageSuite || playlistPickerSuite || segmentsPickerSuite || matrixPageSuite || process.env.VZ2_TEST_SUITE === 'plays') {
            await require('./vz2_plays.integration')({ clients, request, good, upload, wav, db, check, media, web, php, temp, base, integrated: playsBrowserSuite, recordingsPage: recordingsPageSuite, playlistPicker: playlistPickerSuite, segmentsPicker: segmentsPickerSuite, matrixPage: matrixPageSuite });
            console.log('PASS shared plays suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'audit-workflow') {
            await require('./vz2_audit_workflow.browser')({ base, clients, request, good, upload, wav, db, check, media });
            console.log('PASS cross-page audit workflow: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'file-browser') {
            await require('./vz2_file_browser.integration')({ base, clients, request, good, upload, wav, db, check, media, root });
            console.log('PASS file browser suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'playlist-plays') {
            await require('./vz2_playlist_plays.integration')({ base, clients, request, good, upload, wav, db, check, web });
            console.log('PASS playlist plays suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'playlists') {
            await require('./vz2_playlists.integration')({ base, clients, request, good, upload, wav, db, check, web });
            console.log('PASS playlists suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'best-takes') {
            await require('./vz2_best_takes.integration')({ base, clients, request, good, upload, wav, db, check });
            console.log('PASS best takes suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'hrani') {
            await require('./hrani.integration')({ clients, request, good, upload, wav, db, check });
            console.log('PASS playing view suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'audio-replacement') {
            await require('./vz2_audio_replacement.integration')({ base, clients, request, good, upload, wav, db, media, check, temp });
            console.log('PASS audio replacement suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'song-details') {
            await require('./vz2_song_details.integration')({ base, clients, request, good, db, check,
                migrate: () => dbAction('migrate_song_details') });
            console.log('PASS song details suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'timestamp-intervals') {
            await require('./vz2_timestamp_intervals.integration')({ request, clients, good, upload, wav, db, check });
            if (process.env.VZ2_TEST_BROWSER === 'timestamps') await require('./vz2_timestamps.browser')({ base, clients, good, upload, wav, request, db, media, check, temp });
            if (process.env.VZ2_TEST_BROWSER === 'delete-link') await require('./vz2_delete_link.browser')({ base, clients, good, upload, wav, request, db, check });
            console.log('PASS timestamp interval suite: ' + checks + ' checks'); return;
        }
        if (process.env.VZ2_TEST_SUITE === 'wave-boundaries') {
            await require('./vz2_wave_boundaries.browser')({ base, clients, good, request, check, temp, upload, wav });
            console.log('PASS wave boundaries: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'songmap-migration') {
            await require('./vz2_song_map_migration.integration')({ request, clients, db, good, check, database, dbPort, php, root });
            console.log('PASS song map migration: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'tv26') {
            await require('./vz2_tv26.integration')({ base, clients, request, good, check, web, temp, db, login });
            console.log('PASS TV2.6: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'tv25') {
            await require('./vz2_tv25.integration')({ base, clients, request, good, check, web, temp, db });
            console.log('PASS TV2.5: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'tv24') {
            await require('./vz2_tv24.integration')({ base, clients, request, good, check, web, temp });
            console.log('PASS TV2.4: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'tv23') {
            await require('./vz2_tv23.integration')({ base, clients, request, good, check, web });
            console.log('PASS TV2.3: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'tv22') {
            await require('./vz2_tv22.integration')({ base, clients, request, good, check, web });
            console.log('PASS TV2.2: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'v4') {
            await require('./vz2_v4.integration')({ base, clients, request, good, db, check, web });
            console.log('PASS V4: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'tv21') {
            await require('./vz2_tv21.integration')({ base, clients, request, good, db, check, web });
            console.log('PASS TV2.1: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'songmap') {
            await require('./vz2_song_map.integration')({ request, clients, db, good, check });
            await require('./vz2_song_map.browser')({ base, clients, good, request, db, check, temp });
            await require('./vz2_bar_detail.browser')({ base, clients, good, request, db, check, temp });
            console.log('PASS song map/detail integration: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'history') {
            await require('./vz2_history.integration')({ base, clients, request, good, upload, wav, db, check, browser: process.env.VZ2_TEST_BROWSER === 'history' });
            console.log('PASS history integration: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'overview') {
            await require('./vz2_overview.integration')({ base, clients, request, good, db, check,
                browser: process.env.VZ2_TEST_BROWSER === 'overview' });
            console.log('PASS overview integration: ' + checks + ' checks');
            return;
        }
        if (process.env.VZ2_TEST_SUITE === 'cleanup' || process.env.VZ2_TEST_BROWSER === 'cleanup') {
            const collection = await good('admin', { action: 'collection_create', kind: 'song', title: 'Retirement fixture' });
            const recording = await upload('admin', collection.id, 'Retained audio');
            assert.equal(recording.status, 201, recording.text);
            await require('./vz2_cutover.integration')({ base, clients, request, db, check, temp, web, media, php, write });
            console.log('PASS retirement integration: ' + checks + ' checks');
            return;
        }
        for (const who of ['anon','guest','alice']) {
            const denied = await request(clients[who], 'tools/vz2_preflight.php');
            check(denied.status===403 && !denied.text.includes(database) && !denied.text.includes(media), 'browser preflight denies '+who+' without diagnostic details');
        }
        check((await request(clients.admin,'tools/vz2_preflight.php',{})).status===405, 'browser preflight accepts only read-only GET');
        const configBeforePreflight = fs.readFileSync(path.join(web,'config.php'),'utf8');
        write(path.join(web,'config.php'), configBeforePreflight.replace("define('VZ2_WRITES_ENABLED',true)","define('VZ2_WRITES_ENABLED',false)"));
        try {
            const browserCheck = await request(clients.admin,'tools/vz2_preflight.php');
            const report = browserCheck.json();
            assert.equal(browserCheck.status,200,browserCheck.text);
            assert.equal(report.details.writes_enabled,false,browserCheck.text);
            check(browserCheck.status===200 && report.ok && report.details.database===database
                && report.details.tables.length===vz2TableCount && report.details.writes_enabled===false
                && hasRequiredModes(report.details.session_sql_mode), 'admin browser preflight checks real strict connection and storage with writes disabled');
            check((await api('admin',{action:'collection_create',kind:'song',title:'Read only'})).status===403
                && db('SELECT id FROM vz2_collections').length===0 && db('SELECT id FROM vz2_activity_log').length===0,
                'read-only deployment rejects writes and diagnostics leave content/audit untouched');
            check((await request(clients.admin,'php/ajax/vz2_timestamps.php',{action:'create',recording_id:1,timestamps_revision:1,kind:'note',time_ms:0,body:'Read only'})).status===403,
                'timestamp endpoint obeys read-only deployment switch');
            check((await request(clients.admin,'php/ajax/vz2_content.php',{action:'document_save',collection_id:1,kind:'lyrics_chords',current_revision:0,title:'Text',body:'Read only'})).status===403
                && (await request(clients.admin,'php/ajax/vz2_content.php',{action:'post_create',thread_id:1,body:'Read only'})).status===403,'documents and discussion obey read-only deployment switch');
            const readOnlyConfig = fs.readFileSync(path.join(web,'config.php'),'utf8');
            const withoutEnabled = readOnlyConfig.replace("define('VZ2_ENABLED',true);",'');
            const optionalConfig = path.join(web,'config.vz2.php');
            try {
                write(path.join(web,'config.php'),withoutEnabled);
                const missingConfig = await request(clients.admin,'tools/vz2_preflight.php');
                check(missingConfig.status===503 && !missingConfig.json().details.configuration.config_vz2_exists
                    && !missingConfig.json().details.configuration.enabled_defined,
                    'disabled preflight diagnoses an absent config without discarding details');
                write(optionalConfig,"<?php define('VZ2_ENABLED',true);");
                const unloadedConfig = await request(clients.admin,'tools/vz2_preflight.php');
                check(unloadedConfig.status===503 && unloadedConfig.json().details.configuration.config_vz2_exists
                    && !unloadedConfig.json().details.configuration.config_vz2_loaded
                    && !unloadedConfig.json().details.configuration.enabled_defined,
                    'preflight distinguishes an uploaded config from one loaded by the app and does not load it itself');
                write(path.join(web,'config.php'),withoutEnabled.replace('<?php',"<?php require_once __DIR__.'/config.vz2.php';"));
                const loadedConfig = await request(clients.admin,'tools/vz2_preflight.php');
                check(loadedConfig.status===200 && loadedConfig.json().details.configuration.config_vz2_loaded
                    && loadedConfig.json().details.configuration.enabled
                    && hasRequiredModes(loadedConfig.json().details.session_sql_mode),
                    'loading optional config before auth enables real application strict connection');
                write(optionalConfig,"<?php define('VZ2_ENABLED',false);");
                const falseConfig = await request(clients.admin,'tools/vz2_preflight.php');
                check(falseConfig.status===503 && falseConfig.json().details.configuration.config_vz2_loaded
                    && falseConfig.json().details.configuration.enabled_defined
                    && falseConfig.json().details.configuration.enabled_type==='boolean'
                    && !falseConfig.json().details.configuration.enabled,
                    'preflight distinguishes a loaded config with explicitly disabled VZ2');
            } finally {
                write(path.join(web,'config.php'),readOnlyConfig);
                if (fs.existsSync(optionalConfig)) fs.unlinkSync(optionalConfig);
            }
            db('RENAME TABLE vz2_activity_log TO vz2_unexpected_log');
            try {
                const wrongTables = await request(clients.admin,'tools/vz2_preflight.php');
                check(wrongTables.status===503 && wrongTables.json().ok===false
                    && wrongTables.json().checks.some(c=>!c.ok && c.label.includes('exact names')),
                    'preflight rejects wrong table names even when the count matches');
            } finally { db('RENAME TABLE vz2_unexpected_log TO vz2_activity_log'); }
            db("DELETE FROM vz2_collection_orders WHERE kind='rehearsal'");
            try {
                const noSeed = await request(clients.admin,'tools/vz2_preflight.php');
                check(noSeed.status===503 && noSeed.json().checks.some(c=>!c.ok && c.label==='Collection order seed'), 'preflight rejects missing order seed');
            } finally { db("INSERT INTO vz2_collection_orders(kind) VALUES ('rehearsal')"); }
            write(path.join(media,'.vz2-storage-id'),'wrong-dataset');
            try {
                const badMarker = await request(clients.admin,'tools/vz2_preflight.php');
                check(badMarker.status===503 && badMarker.json().ok===false, 'preflight rejects mismatched storage dataset');
            } finally { write(path.join(media,'.vz2-storage-id'),database); }
            db("UPDATE users SET role='muzikant' WHERE id=1");
            try {
                check((await request(clients.admin,'tools/vz2_preflight.php')).status===403, 'preflight refreshes an admin role revoked in SQL');
            } finally { db("UPDATE users SET role='admin' WHERE id=1"); }
        } finally { write(path.join(web,'config.php'),configBeforePreflight); }
        const probePackage = require('../tools/vz2_storage_http_check').prepare(path.join(temp,'probe-package'));
        fs.cpSync(path.join(probePackage,'public','_vz2_storage'),path.join(temp,'_vz2_storage'),{recursive:true});
        check((await request(clients.anon,'tools/vz2_storage_probe.php')).status===403 && (await request(clients.guest,'tools/vz2_storage_probe.php')).status===403, 'temporary filesystem probe requires current admin identity');
        check((await request(clients.admin,'tools/vz2_storage_probe.php',{csrf:'invalid'},{form:true})).status===422, 'temporary filesystem probe requires CSRF for scratch writes');
        const fsProbe=await request(clients.admin,'tools/vz2_storage_probe.php',{csrf:clients.admin.csrf},{form:true});
        check(fsProbe.status===200 && fsProbe.text.includes('Kontrola souborů prošla'), 'admin can run pre-migration filesystem checks through the browser endpoint');
        check((await api('anon')).status === 401, 'anonymous API denied');
        check((await api('guest', { action: 'collection_create', kind: 'song', title: 'Denied' })).status === 403, 'guest write denied');
        check((await api('alice', { action: 'collection_create', kind: 'song', title: 'Denied' }, { noCsrf: true })).status === 403, 'CSRF required');
        const a = await good('alice', { action: 'collection_create', kind: 'song', title: 'První skladba' });
        const b = await good('bob', { action: 'collection_create', kind: 'rehearsal', title: 'Zkouška B' });
        check(!fs.existsSync(path.join(media, 'skladby')), 'collection without audio creates no folder');
        check((await catalog('guest')).collections.length === 2, 'guest can read both empty collections');
        const logout = await api('guest', {action:'logout'});
        assert.match(logout.headers.get('set-cookie') || '', /; HttpOnly/i);
        assert.match(logout.headers.get('set-cookie') || '', /; SameSite=Lax/i);
        check(logout.status === 200 && (await api('guest')).status === 401, 'guest logout invalidates API session and preserves cookie flags');
        await login('guest');
        check((await api('bob', { action: 'collection_rename', id: a.id, revision: 1, title: 'Cizí' })).status === 403, 'direct HTTP foreign rename denied');
        await good('admin', { action: 'collection_rename', id: a.id, revision: 1, title: 'Nový název' });
        let c = (await catalog('alice')).collections.find(x => Number(x.id) === a.id);
        check(Number(c.created_by) === 2 && Number(c.updated_by) === 1, 'admin edit preserves original author');
        check((await api('alice', { action: 'collection_rename', id: a.id, revision: 1, title: 'Stale' })).status === 409, 'stale revision conflicts');
        const uploadKey = crypto.randomBytes(16).toString('hex');
        let result = await upload('alice', b.id, 'Moje nahrávka', 'single', ['same.wav'], [wav()], uploadKey);
        assert.equal(result.status, 201, result.text); const rId = result.json().id;
        result = await upload('alice', b.id, 'Moje nahrávka', 'single', ['same.wav'], [wav()], uploadKey);
        check(result.status === 201 && result.json().id === rId, 'idempotent upload returns the same recording');
        check((await upload('alice', b.id, 'Moje nahrávka', 'single', ['same.wav'], [wav(2)], uploadKey)).status === 409, 'same upload key rejects changed file content');
        let r = (await catalog('alice')).recordings.find(x => Number(x.id) === rId);
        check(r.duration_ms === 1000 && Number(r.created_by) === 2 && r.kind === 'single', 'upload into foreign collection records verified duration and author');
        const fId = r.files[0].id, originalPath = db('SELECT relative_path FROM vz2_audio_files WHERE id=?', [fId])[0].relative_path;
        const range = await request(clients.alice, r.files[0].url, undefined, { headers: { Range: 'bytes=0-3' } });
        check(range.status === 206 && range.text === 'RIFF' && range.headers.get('content-range').startsWith('bytes 0-3/'), 'authorized Range streaming');
        check((await request(clients.anon, r.files[0].url)).status === 401, 'file endpoint requires current login');
        check((await api('bob', { action: 'recording_update', id: rId, revision: r.revision, title: 'Cizí', summary: '' })).status === 403, 'collection ownership does not own child recording');
        await good('alice', { action: 'recording_update', id: rId, revision: r.revision, title: 'Přejmenováno', summary: 'Zápis zůstane' });
        r = (await catalog('alice')).recordings.find(x => Number(x.id) === rId);
        await good('alice', { action: 'recording_move', id: rId, revision: r.revision, collection_id: a.id });
        check(db('SELECT relative_path FROM vz2_audio_files WHERE id=?', [fId])[0].relative_path === originalPath, 'rename and move preserve physical path and file identity');
        result = await upload('alice', a.id, 'Jednostopý mix', 'multitrack', ['same.wav'], [wav(2)]);
        assert.equal(result.status, 201, result.text); const mixId = result.json().id;
        check((await catalog('alice')).recordings.find(x => Number(x.id) === mixId).kind === 'multitrack', 'one-track mixer retains explicit kind');
        const mixer = await request(clients.alice, 'php/ajax/vz2.php?action=mixer&id=' + mixId);
        check(mixer.status === 200 && mixer.json().multitrack.tracks[0].fileId > 0, 'mixer reads the SQL catalog');
        result = await upload('alice', a.id, 'Špatná sada', 'multitrack', ['bad.wav'], [Buffer.from('not wave')]);
        check(result.status === 422, 'invalid audio signature rejected');
        result = await upload('alice', a.id, 'Textová příloha', 'attachment', ['notes.txt'], [Buffer.from('Ahoj, zkouška')]);
        assert.equal(result.status, 201, result.text); const attachmentId = result.json().id;
        let attachment = (await catalog('alice')).attachments.find(x => Number(x.id) === attachmentId);
        check(attachment, 'non-audio attachment stays in its own catalog');
        const textPreview = await request(clients.alice, attachment.url + '&preview=1');
        check(textPreview.status === 200 && textPreview.headers.get('content-disposition').startsWith('attachment;'), 'text attachments still download when preview is requested');
        result = await upload('alice', a.id, 'Obrázek', 'attachment', ['preview.png'], [fs.readFileSync(path.join(root, 'meat/ikona_text.png'))]);
        assert.equal(result.status, 201, result.text);
        const imageAttachment = (await catalog('alice')).attachments.find(x => Number(x.id) === result.json().id);
        const imagePreview = await request(clients.alice, imageAttachment.url + '&preview=1');
        const imageDownload = await request(clients.alice, imageAttachment.url + '&preview=1&download=1');
        check(imageAttachment.mime_type === 'image/png' && imagePreview.status === 200
            && imagePreview.headers.get('content-type') === 'image/png'
            && imagePreview.headers.get('content-disposition').startsWith('inline;')
            && imagePreview.buffer.equals(fs.readFileSync(path.join(root, 'meat/ikona_text.png'))), 'image preview opens inline with original bytes');
        check(imageDownload.status === 200 && imageDownload.headers.get('content-disposition').startsWith('attachment;'), 'image download remains available');
        check((await request(clients.anon, imageAttachment.url + '&preview=1')).status === 401, 'image preview requires login');
        await good('alice', { action: 'remove_attachment', id: imageAttachment.id, revision: imageAttachment.revision, confirm: imageAttachment.title, request_key: crypto.randomBytes(16).toString('hex') });
        const attachmentPath = db('SELECT relative_path FROM vz2_attachments WHERE id=?', [attachmentId])[0].relative_path;
        check((await api('bob', { action: 'remove_attachment', id: attachmentId, revision: attachment.revision, confirm: attachment.title, request_key: crypto.randomBytes(16).toString('hex') })).status === 403, 'foreign attachment cannot be deleted');
        await good('alice', { action: 'remove_attachment', id: attachmentId, revision: attachment.revision, confirm: attachment.title, request_key: crypto.randomBytes(16).toString('hex') });
        check(!fs.existsSync(path.join(media, attachmentPath)) && !db('SELECT id FROM vz2_attachments WHERE id=?', [attachmentId]).length
            && db("SELECT id FROM vz2_activity_log WHERE target_type='attachment' AND target_id=?", [attachmentId]).length > 0, 'deleting an attachment removes its file and catalog row while retaining the audit log');
        result = await upload('alice', a.id, 'Stará prázdná příloha', 'attachment', ['old.txt'], [Buffer.from('Starý soubor')]);
        assert.equal(result.status, 201, result.text); const oldAttachmentId = result.json().id;
        const oldPath = db('SELECT relative_path FROM vz2_attachments WHERE id=?', [oldAttachmentId])[0].relative_path;
        fs.unlinkSync(path.join(media, oldPath));
        db("UPDATE vz2_attachments SET state='deleted',deleted_by=created_by,deleted_at=UTC_TIMESTAMP(),revision=revision+1 WHERE id=?", [oldAttachmentId]);
        attachment = (await catalog('alice')).attachments.find(x => Number(x.id) === oldAttachmentId);
        await good('alice', { action: 'remove_attachment', id: oldAttachmentId, revision: attachment.revision, confirm: attachment.title, request_key: crypto.randomBytes(16).toString('hex') });
        check(!db('SELECT id FROM vz2_attachments WHERE id=?', [oldAttachmentId]).length, 'a previously removed attachment can also be cleared from the catalog');
        let order = (await catalog('alice')).collections.find(x => Number(x.id) === a.id).recordings_revision;
        check((await api('alice', { action: 'reorder', scope: 'recordings', collection_id: a.id, revision: order, ids: [rId, rId] })).status === 409, 'reorder rejects duplicate or foreign IDs');
        await good('bob', { action: 'reorder', scope: 'recordings', collection_id: a.id, revision: order, ids: [mixId, rId] });
        check((await api('alice', { action: 'reorder', scope: 'recordings', collection_id: a.id, revision: order, ids: [rId, mixId] })).status === 409, 'shared reorder permits member but detects conflicts');
        db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,created_by,updated_by,created_at,updated_at) VALUES (?,'note',100,'Zachovat zápis',2,2,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rId]);
        r = (await catalog('alice')).recordings.find(x => Number(x.id) === rId);
        check((await api('bob', { action: 'remove_audio', id: rId, revision: r.revision, confirm: r.title, request_key: crypto.randomBytes(16).toString('hex') })).status === 403, 'foreign audio deletion denied');
        await good('alice', { action: 'remove_audio', id: rId, revision: r.revision, confirm: r.title, request_key: crypto.randomBytes(16).toString('hex') });
        r = (await catalog('alice')).recordings.find(x => Number(x.id) === rId);
        check(r.audio_state === 'deleted' && r.duration_ms === 1000 && r.timestamps.length === 1 && r.summary === 'Zápis zůstane', 'audio removal preserves recording, duration, summary and timestamps');
        check(!fs.existsSync(path.join(media, originalPath)) && Number(r.files[0].deleted_by) === 2 && r.files[0].deleted_at, 'physical removal and deletion authorship');
        check((await request(clients.alice, 'php/ajax/vz2_files.php?type=audio&id=' + fId)).status === 410, 'removed file cannot play');
        check((await api('bob', { action: 'delete_recording', id: rId, revision: r.revision, confirm: r.title, request_key: crypto.randomBytes(16).toString('hex') })).status === 403, 'foreign recording cannot be fully deleted');
        await good('alice', { action: 'delete_recording', id: rId, revision: r.revision, confirm: r.title, request_key: crypto.randomBytes(16).toString('hex') });
        check(db('SELECT id FROM vz2_recordings WHERE id=?', [rId]).length === 0 && db("SELECT id FROM vz2_activity_log WHERE target_type='recording' AND target_id=?", [rId]).length > 0, 'full deletion retains readable activity log');
        result = await upload('alice', a.id, 'Smazat celý upload', 'single', ['whole.wav'], [wav(2)]);
        assert.equal(result.status, 201, result.text); const wholeId = result.json().id;
        const whole = (await catalog('alice')).recordings.find(x => Number(x.id) === wholeId);
        const wholePath = db('SELECT relative_path FROM vz2_audio_files WHERE recording_id=?', [wholeId])[0].relative_path;
        await good('alice', { action: 'delete_recording', id: wholeId, revision: whole.revision, confirm: whole.title, request_key: crypto.randomBytes(16).toString('hex') });
        check(!fs.existsSync(path.join(media, wholePath)) && !db('SELECT id FROM vz2_recordings WHERE id=?', [wholeId]).length, 'uploader can fully delete the file and its recording');
        let mix = (await catalog('alice')).recordings.find(x => Number(x.id) === mixId);
        const mixPath = db('SELECT relative_path FROM vz2_audio_files WHERE recording_id=?', [mixId])[0].relative_path;
        fs.renameSync(path.join(media, mixPath), path.join(media, mixPath + '.held'));
        check((await catalog('alice')).recordings.find(x => Number(x.id) === mixId).audio_state === 'missing', 'unexpected missing audio distinguished');
        fs.mkdirSync(path.join(media, mixPath));
        result = await api('alice', { action: 'remove_audio', id: mixId, revision: mix.revision, confirm: mix.title, request_key: crypto.randomBytes(16).toString('hex') });
        check(result.status === 409, 'partial filesystem failure is reported, not false success');
        const op = (await catalog('alice')).operations.find(x => Number(x.target_id) === mixId);
        fs.rmdirSync(path.join(media, mixPath)); fs.renameSync(path.join(media, mixPath + '.held'), path.join(media, mixPath));
        await good('alice', { action: 'retry', operation_id: Number(op.id) });
        await good('alice', { action: 'retry', operation_id: Number(op.id) });
        check(db("SELECT id FROM vz2_activity_log WHERE operation_id=? AND action='audio.removed'", [op.id]).length === 1, 'recovery is idempotent and logs each successful removal once');
        const logResponse = await request(clients.admin, 'php/ajax/vz2.php?action=log');
        check(logResponse.status === 200 && !logResponse.text.includes('password_hash') && (await request(clients.alice, 'php/ajax/vz2.php?action=log')).status === 403, 'activity log restricted and sanitized');
        let adminPage = await request(clients.admin, 'admin.php');
        let adminToken = adminPage.text.match(/name="csrf" value="([a-f0-9]+)"/)[1];
        let account = await request(clients.admin, 'admin.php', {action:'member',csrf:adminToken,id:'3',username:'bob',name:'Bob Nový',role:'muzikant',active:'1',password:'',password_confirmation:''}, {form:true});
        check(account.status===303 && db("SELECT * FROM vz2_activity_log WHERE target_type='user' AND target_id=3").length===1, 'account administration and audit commit together');
        await require('./vz2_audio_replacement.integration')({ base, clients, request, good, upload, wav, db, media, check, temp });
        await require('./vz2_timestamps.integration')({ request, clients, db, good, upload, check, login });
        await require('./vz2_timestamp_intervals.integration')({ request, clients, good, upload, wav, db, check });
        await require('./vz2_history.integration')({ base, clients, request, good, upload, wav, db, check, browser: ['1', 'history'].includes(process.env.VZ2_TEST_BROWSER) });
        await require('./vz2_content.integration')({ request, clients, db, good, check, login });
        await require('./vz2_rehearsal_starts.integration')({ request, clients, db, good, check });
        await require('./vz2_song_map.integration')({ request, clients, db, good, check });
        const marker=path.join(media,'.vz2-storage-id');fs.renameSync(marker,marker+'.held');
        check((await catalog('admin').then(()=>false,()=>true)), 'missing dataset marker stops catalog filesystem access');
        fs.renameSync(marker+'.held',marker);
        db('UPDATE users SET active=0 WHERE id=2');
        check((await api('alice')).status === 401, 'deactivation invalidates existing AJAX session');
        // Deletion also handles the document/current-version foreign-key cycle.
        db('INSERT INTO vz2_documents(collection_id,kind,title,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())', [b.id,'lyrics_chords','Text',3,3]);
        const documentId = db("SELECT id FROM vz2_documents WHERE collection_id=? AND kind='lyrics_chords'",[b.id])[0].id;
        db('INSERT INTO vz2_document_versions(document_id,revision,body,created_by,created_at) VALUES (?,1,?,3,UTC_TIMESTAMP())', [documentId,'Verze 1']);
        db('UPDATE vz2_documents SET current_revision=1 WHERE id=?', [documentId]);
        c = (await catalog('admin')).collections.find(x => Number(x.id) === b.id);
        await good('admin', { action:'delete_collection',id:b.id,revision:c.revision,confirm:c.title,request_key:crypto.randomBytes(16).toString('hex') });
        check(db('SELECT * FROM vz2_document_versions WHERE document_id=?',[documentId]).length===0 && db("SELECT * FROM vz2_discussion_threads WHERE global_key='ideas'").length===1, 'explicit collection deletion handles document cycle and preserves global ideas');
        result = await upload('admin', a.id, 'Neúplná sada', 'multitrack', ['left.wav','right.wav'], [wav(),wav(2)]);
        assert.equal(result.status,201,result.text); const partialId = result.json().id;
        const partialFile = db('SELECT relative_path FROM vz2_audio_files WHERE recording_id=? ORDER BY id',[partialId])[0].relative_path;
        fs.renameSync(path.join(media,partialFile),path.join(media,partialFile+'.held'));
        const partialMixer = (await request(clients.admin,'php/ajax/vz2.php?action=mixer&id='+partialId)).json().multitrack;
        check(partialMixer.tracks.length===2 && partialMixer.audioUnavailable===true && !partialMixer.audioDeleted, 'missing track stays in mixer identity and prevents falsely complete playback');
        fs.renameSync(path.join(media,partialFile+'.held'),path.join(media,partialFile));
        if (process.env.VZ2_TEST_UPLOAD_PEAKS === '1') await require('./vz2_upload_peaks.browser')({ base, clients, good, wav, db, media, check });
        if (['1', 'timestamps'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_timestamps.browser')({ base, clients, good, upload, wav, request, db, media, check, temp });
        if (['1', 'content'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_content.browser')({ base, clients, good, request, db, check, temp, upload, wav });
        if (['1','songmap'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_song_map.browser')({ base, clients, good, request, db, check, temp });
        if (process.env.VZ2_TEST_BROWSER === '1') await require('./vz2_navigation.browser')({ base, clients, good, request, db, check, temp, upload, wav });
        if (['1', 'layout'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_layout.browser')({ base, clients, good, request, db, check, temp, upload, wav });
        if (['1', 'recordings'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_recordings.browser')({ base, clients, good, request, db, check, temp, upload, wav });
        if (['1', 'player'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_player.browser')({ base, clients, good, request, db, check, temp, upload, wav });
        if (['1', 'ideas'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_ideas.browser')({ base, clients, good, request, check, temp, upload, wav });
        if (['1', 'restored'].includes(process.env.VZ2_TEST_BROWSER)) await require('./vz2_restored_behaviors.browser')({ base, clients, good, wav, db, check });
        await require('./vz2_cutover.integration')({ base, clients, request, db, check, temp, web, media, php, write });
        console.log('PASS ' + checks + ' checks; isolated HTTP URL ' + base);
        if (process.env.VZ2_TEST_KEEP === '1') {
            await upload('admin',a.id,'Zkouška — pracovní nahrávka','single',['kytara.wav'],[wav(10)]);
            await upload('admin',a.id,'Zkouška — vícestopá nahrávka','multitrack',['basa.wav','bici.wav'],[wav(10),wav(10)]);
            console.log('KEEP: test server and private DB retained for browser verification; stop via Ctrl+C.');
            await new Promise(resolve => process.on('SIGINT', resolve));
        }
    } finally {
        if (server) server.kill();
        if (created) dbAction('drop');
        console.log('Diagnostics retained at ' + temp);
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
