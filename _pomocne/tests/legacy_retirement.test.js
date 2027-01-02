'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const removed = read('_pomocne/deploy/vz1-retirement/removed-files.txt').trim().split(/\r?\n/);
for (const file of removed) assert(!fs.existsSync(path.join(root, file)), 'Retired file survives: ' + file);
const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes:true }).flatMap(entry => {
    const name = dir + '/' + entry.name;
    return entry.isDirectory() ? (name === 'php/vendor' ? [] : walk(name)) : [name];
});
const runtime = ['index.php','admin.php','help.php',...walk('php'),...walk('js'),...walk('css')];
for (const file of runtime.filter(f => /\.(php|js|css)$/.test(f))) {
    const text = read(file);
    for (const old of removed) {
        // The removed root page shares its basename with the active php/ajax/vz2.php API.
        if (old === 'vz2.php') continue;
        assert(!text.includes(old), file + ' references retired path ' + old);
    }
    assert(!/VZ2_ONLY|jQuery|modal_multitrack|storage_refresh/.test(text), 'Legacy branch remains in ' + file);
}
for (const page of ['index.php','admin.php','help.php','php/loginbox4.php']) {
    for (const match of read(page).matchAll(/(?:src|href)="((?:js|css|meat)\/[^"?<]+)/g)) {
        assert(fs.existsSync(path.join(root, match[1])), page + ' missing asset: ' + match[1]);
    }
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vz1-release-test-'));
const out = path.join(temp, 'bundle');
execFileSync(process.execPath, [path.join(root, '_pomocne/tools/vz2_release.js'), out], { cwd:root, windowsHide:true });
const manifest = JSON.parse(fs.readFileSync(path.join(out,'manifest.json')));
assert.deepEqual(manifest.removed_files, removed);
const version = execFileSync('git', ['tag', '--points-at', 'HEAD'], { cwd:root, encoding:'utf8' })
    .split(/\r?\n/).find(tag => /^VZ[0-9]+(?:\.[0-9]+)+$/.test(tag));
assert.equal(manifest.version, version || null);
assert.equal(manifest.required_migration, '019');
assert.equal(manifest.required_song_map_schema, 2);
assert.deepEqual(manifest.supported_song_map_schemas, [1,2,3,4]);
for (const file of manifest.support_files) {
    const bytes = fs.readFileSync(path.join(out, file.path));
    assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'), file.sha256);
    assert(!manifest.files.some(runtime => runtime.path === file.path), 'SQL and deployment docs stay outside web root');
}
assert(manifest.support_files.some(file => file.path === '2_migrace/010_vz2_song_details.sql'));
for (const file of ['2_migrace/016_vz2_play_identity.sql', '2_migrace/018_vz2_beat_templates.sql', '2_migrace/019_vz2_activity.sql', '2_migrace/seznam-zahrani-kontrola.sql',
    '2_migrace/seznam-zahrani-etapa-2.md', '2_migrace/tabelatura-v4.md', '2_migrace/song-map-cutover.md', '2_migrace/song-map-inventory.sql',
    '2_migrace/vz2_song_map_migrate.php', 'CHANGELOG.md', 'seznam-zahrani-etapa-7-nasazeni.md',
    'seznam-zahrani-etapa-7-hosting.md', 'seznam-zahrani-etapa-7-uat.md']) {
    assert(manifest.support_files.some(item => item.path === file));
}
assert(manifest.files.some(f => f.path === 'php/login/connect.php'));
assert(manifest.files.some(f => f.path === 'js/multitrack.js'));
assert(manifest.files.some(f => f.path === 'maintenance.html'));
for (const name of ['playlisty.php', 'php/ajax/vz2_playlists.php', 'js/vz2-playlist-store.js', 'js/vz2-playlist-queue.js', 'prehled.php', 'useky.php', 'nahravky.php', 'matice.php', 'php/inc/vz2_overview_view.php', 'php/inc/vz2_segments_view.php', 'config.theme.php', 'config.vz2.php']) {
    assert(manifest.files.some(f => f.path === name), 'Complete release omits application file: ' + name);
}
assert.deepEqual(manifest.preserved_server_files, ['config.php']);
assert.equal(fs.readFileSync(path.join(out, '1_soubory/config.vz2.php'), 'utf8'), read('config.vz2.php'));
assert(!manifest.files.some(f => f.path === 'vz2.php'));
for (const file of manifest.files) {
    assert(!removed.includes(file.path));
    assert(!['config.php', '.gitignore', 'AGENTS.md'].includes(file.path));
    assert(!/^(user\/|_vz2_storage\/|_pomocne\/|\.codex-|tools\/)/.test(file.path));
    assert(fs.existsSync(path.join(out, '1_soubory', file.path)));
}
console.log(`PASS retirement: ${removed.length} absent paths; references and ${manifest.runtime_files} packaged files verified. Bundle: ${out}`);

// A private synthetic repository exercises new paths without modifying the user's tree.
const fixture = path.join(temp, 'source');
fs.mkdirSync(fixture);
const put = (name, content) => {
    const target = path.join(fixture, name);
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.writeFileSync(target, content);
};
const fixtureGit = (...args) => execFileSync('git', args, {cwd:fixture, windowsHide:true, stdio:'pipe'});
for (const name of ['index.php','php/auth.php','php/loginbox4.php','php/ajax/vz2.php','js/multitrack.js',
    'nový přehled.php','novy-adresar/asset.webmanifest','.htaccess']) put(name, 'fixture: ' + name);
put('config.php', 'PRIVATE TEST CONFIGURATION');
put('config.vz2.php', "<?php define('VZ2_ENVIRONMENT', 'beta');\n");
put('.gitignore', '/_pomocne/dist/\n');
put('_pomocne/AGENTS.md', 'Development instructions, not web content.');
put('_pomocne/tools/vz2_release.js', read('_pomocne/tools/vz2_release.js'));
put('_pomocne/deploy/vz1-retirement/removed-files.txt', read('_pomocne/deploy/vz1-retirement/removed-files.txt'));
put('_pomocne/deploy/current/README.cs.md', read('_pomocne/deploy/current/README.cs.md'));
for (const file of ['_pomocne/migrations/015_vz2_playlist_plays.sql', '_pomocne/migrations/011_vz2_audio_replacement.sql', '_pomocne/migrations/012_vz2_best_takes.sql', '_pomocne/migrations/013_vz2_best_take_song_orders.sql', '_pomocne/migrations/014_vz2_playlists.sql', '_pomocne/docs/vz2/playlists.md', '_pomocne/migrations/010_vz2_song_details.sql', '_pomocne/docs/vz2/song-details-v2.1.1.md',
    '_pomocne/migrations/016_vz2_play_identity.sql', '_pomocne/migrations/018_vz2_beat_templates.sql', '_pomocne/migrations/019_vz2_activity.sql', '_pomocne/sql/seznam-zahrani-kontrola.sql', '_pomocne/docs/vz2/seznam-zahrani-etapa-2.md',
    '_pomocne/docs/vz2/seznam-zahrani-etapa-7-nasazeni.md', '_pomocne/docs/vz2/seznam-zahrani-etapa-7-hosting.md',
    '_pomocne/docs/vz2/seznam-zahrani-etapa-7-uat.md',
    '_pomocne/docs/vz2/tabelatura-v4.md', '_pomocne/docs/vz2/song-map-cutover.md', '_pomocne/sql/song-map-inventory.sql',
    '_pomocne/tools/vz2_song_map_migrate.php', '_pomocne/CHANGELOG.md']) put(file, read(file));
fixtureGit('init', '--quiet');
fixtureGit('add', '--', '.');
fixtureGit('-c','user.name=Release test','-c','user.email=release-test@example.invalid','commit','--quiet','-m','Fixture');
const build = destination => execFileSync(process.execPath,
    [path.join(fixture, '_pomocne/tools/vz2_release.js'), destination], {cwd:fixture, windowsHide:true, stdio:'pipe'});
const synthetic = path.join(temp, 'synthetic-bundle');
build(synthetic);
const syntheticFiles = JSON.parse(fs.readFileSync(path.join(synthetic,'manifest.json'))).files.map(file => file.path);
assert.deepEqual(syntheticFiles.sort(), ['index.php','php/auth.php','php/loginbox4.php','php/ajax/vz2.php',
    'js/multitrack.js','config.vz2.php','nový přehled.php','novy-adresar/asset.webmanifest','.htaccess'].sort());
assert(!fs.existsSync(path.join(synthetic, '1_soubory/config.php')));
assert.equal(fs.readFileSync(path.join(synthetic, '1_soubory/config.vz2.php'), 'utf8'),
    fs.readFileSync(path.join(fixture, 'config.vz2.php'), 'utf8'));
put('unreviewed.php', 'Unreviewed code');
assert.throws(() => build(path.join(temp,'untracked-bundle')), /Review and track new runtime files/);
fs.unlinkSync(path.join(fixture,'unreviewed.php'));
fs.unlinkSync(path.join(fixture,'nový přehled.php'));
assert.throws(() => build(path.join(temp,'missing-bundle')), /Tracked runtime file is missing/);
assert.throws(() => build(path.join(fixture,'dist','bundle')), /belong under _pomocne/);
console.log('PASS release: new directories, Unicode paths and webserver files included; private configuration, helper files, unreviewed/missing code and misplaced output guarded.');
