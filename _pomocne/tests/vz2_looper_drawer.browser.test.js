'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const theme = process.env.VZ2_TEST_THEME === 'light' ? 'light' : 'dark';
const source = fs.readFileSync(path.join(root, 'index.php'), 'utf8');
const markup = source.slice(source.indexOf('<section id="player-shell"'), source.indexOf('<div id="workspace-frame">'))
    .replace('data-mode="empty"', 'data-mode="looper"')
    .replace('id="player-body" hidden', 'id="player-body"')
    .replace('id="looper-panel" hidden', 'id="looper-panel"')
    .replace('id="looper-wave-scroll" hidden', 'id="looper-wave-scroll"');
const data = { ok: true, recording_id: 1, title: 'Zkouška', can_create: true, timestamps_revision: 1, duration_ms: 100000,
    entries: Array.from({ length: 80 }, (_, i) => ({ id: i + 1, time_ms: i * 1000, kind: 'note', body: 'Značka ' + i,
        author: 'Tester', editor: 'Tester', created_by: 1, updated_by: 1, revision: 1,
        created_at: '2026-09-26 12:00:00', updated_at: '2026-09-26 12:00:00', can_edit: true, can_delete: true })) };
(async () => {
    const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, chromium.executablePath(),
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));
    const browser = await chromium.launch({ headless: true, executablePath });
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        const errors = []; page.on('pageerror', e => errors.push(e.message));
        await page.route('http://looper.test/**', route => route.fulfill({ contentType: 'text/html', body: '<html></html>' }));
        await page.goto('http://looper.test/');
        for (const width of [320, 390, 767, 960, 1440]) {
            await page.evaluate(() => localStorage.removeItem('vz2-timestamp-add-view'));
            await page.setViewportSize({ width, height: 844 });
            await page.setContent(`<style>${fs.readFileSync(path.join(root, 'css/themes.css'), 'utf8')}${fs.readFileSync(path.join(root, 'css/vz2.css'), 'utf8')}</style>${markup}<div>Obsah aplikace</div>`);
            await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
            assert.equal(await page.locator('#player-shell').evaluate(node => getComputedStyle(node).getPropertyValue('--color-player-bg').trim()),
                theme === 'light' ? '#FFFFFF' : '#292F2B');
            await page.evaluate(value => {
                window.VZ2 = { cachePrefix: 'test-', csrf: 'test' };
                window.timestampWrites = [];
                delete window.seekTime;
                window.fetch = async (_url, options) => {
                    if (options?.body) window.timestampWrites.push(JSON.parse(options.body));
                    return { ok: true, json: async () => structuredClone(value) };
                };
                const wave = document.getElementById('looper-wave'); wave.height = 90; wave.style.height = '90px';
                document.getElementById('looper-wave-track').style.height = '90px';
            }, data);
            await page.addScriptTag({ path: path.join(root, 'js/vz2-notices.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-model.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-ratings.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-store.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-playback.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-note-editor.js') });
            await page.addStyleTag({ path: path.join(root, 'css/vz2-timestamp-editor.css') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-controls.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-editor.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-controls.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamps.js') });
            await page.evaluate(() => {
                window.notes = Vz2Timestamps.mount(document.getElementById('looper-timestamps'), 1,
                    { canPlay: () => true, currentTimeMs: () => 3000, durationMs: () => 100000, seek: ms => { window.seekTime = ms; }, playRange: async ms => { window.playTime = ms; } });
            });
            await page.waitForFunction(() => window.notes.list);
            const actions = page.locator('.looper-timestamp-actions');
            const notes = page.locator('#looper-timestamps');
            const editor = notes.locator('.annotation-inline'), label = editor.locator('[name=label]');
            const note = actions.getByRole('button', { name: 'poznámka', exact: true });
            const save = editor.getByRole('button', { name: 'Uložit poznámku' });
            const wave = page.locator('#looper-wave');
            const before = await wave.boundingBox();
            assert(await actions.isVisible());
            assert(!await notes.isVisible());
            for (const control of await actions.locator('button:visible').all()) {
                await control.scrollIntoViewIfNeeded();
                const box = await control.boundingBox();
                assert(box.x >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= 844);
            }
            await note.click();
            await editor.waitFor();
            assert(await editor.evaluate(e => !e.matches(':modal') && e.querySelector('.annotation-close') === document.activeElement));
            assert(await save.isVisible());
            assert.equal(await editor.locator('form').getAttribute('autocomplete'), 'off');
            await label.fill('Rozepsaná poznámka');
            await editor.locator('[data-edit-time=start]').click();
            const time = editor.locator('[name=start]');
            assert.match(await time.inputValue(), /00:03/);
            assert(await editor.evaluate(e => e.querySelector('.annotation-fine-start button') === document.activeElement));
            for (const [step, expected] of [['+1', '00:04'], ['−1', '00:03']]) {
                await editor.getByRole('button', {name:'Začátek ' + step + ' s', exact:true}).click();
                assert((await time.inputValue()).includes(expected));
            }
            await time.fill('00:12');
            await editor.locator('.annotation-fine summary').click();
            await editor.locator('[data-capture=start]').click();
            assert.equal(await label.inputValue(), 'Rozepsaná poznámka');
            await actions.getByRole('button', { name:'Obnovit značky' }).click();
            assert.equal(await label.inputValue(), 'Rozepsaná poznámka');
            await actions.getByRole('button', { name:/palec nahoru/ }).click();
            await page.waitForFunction(() => timestampWrites.at(-1)?.body === '👍');
            assert.equal(await label.inputValue(), 'Rozepsaná poznámka');
            assert(await actions.getByRole('button', { name:/palec dolů/ }).isVisible());
            await label.press('Escape');
            await page.locator('.draft-guard [value=stay]').click();
            assert.equal(await label.inputValue(), 'Rozepsaná poznámka');
            await page.setViewportSize({width, height:544});
            await label.focus();
            await save.scrollIntoViewIfNeeded();
            const footer = await save.boundingBox();
            assert(footer.y >= 0 && footer.y + footer.height <= 545, 'save reachable with reduced keyboard viewport');
            assert(await wave.isVisible());
            if (width === 320) await label.press('Enter'); else await save.click();
            await page.waitForFunction(() => timestampWrites.at(-1)?.body === 'Rozepsaná poznámka');
            assert.deepEqual(await page.evaluate(() => {
                const { kind, time_ms, body } = timestampWrites.at(-1);
                return { kind, time_ms, body };
            }), { kind:'note', time_ms:3000, body:'Rozepsaná poznámka' });
            assert.equal(await label.inputValue(), '');
            assert.equal(await page.evaluate(() => window.seekTime), undefined);
            await page.setViewportSize({width,height:844});
            await label.fill('Přesný čas');
            await editor.locator('[data-edit-time=start]').click();
            await time.fill('00:05.123');
            await editor.locator('.annotation-close').click();
            await page.locator('.draft-guard [value=save]').click();
            await editor.waitFor({state:'detached'});
            assert.equal(await page.evaluate(() => timestampWrites.at(-1).time_ms), 5123);
            assert(await note.evaluate(b => b === document.activeElement));
            await notes.locator('.ts-time').last().click();
            await page.waitForFunction(() => window.playTime === 79000);
            await actions.getByRole('button', {name:'Zavřít časové značky'}).click();
            assert.deepEqual(await wave.boundingBox(), before);
            await actions.getByRole('button', {name:'Otevřít časové značky'}).click();
            await page.keyboard.press('Escape');
            assert(!await notes.isVisible());
            await page.evaluate(() => document.getElementById('player-shell').classList.add('player-fullscreen'));
            await notes.waitFor();
            assert(await notes.locator('details').evaluate(n => n.open));
            await actions.getByRole('button', {name:'skladba', exact:true}).click();
            await label.fill('Koncept při změně šířky');
            await page.setViewportSize({width:width === 320 ? 1440 : 320,height:844});
            assert.equal(await label.inputValue(), 'Koncept při změně šířky');
            await page.setViewportSize({width,height:844});
            await notes.locator('.ts-time').first().click();
            await page.waitForFunction(() => window.playTime === 0);
            await editor.locator('.annotation-close').click();
            await page.locator('.draft-guard [value=discard]').click();
            await editor.waitFor({state:'detached'});
            await notes.getByRole('button', {name:'Upravit', exact:true}).first().click();
            assert.equal(await label.inputValue(), 'Značka 0');
            await editor.locator('.annotation-close').click();
            await editor.waitFor({state:'detached'});
            await page.evaluate(() => notes.export());
            await page.locator('.vz2-timestamp-export').waitFor();
            await page.locator('.ts-export-close').first().click();
            if (process.env.LOOPER_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.LOOPER_SCREENSHOT_DIR, 'looper-' + width + '.png')});
            await page.evaluate(() => window.notes.destroy());
            assert.equal(await actions.count(), 0);
            console.log(`Looper drawer ${width}px: PASS`);
        }
        await page.setViewportSize({ width: 1440, height: 844 });
        await page.evaluate(() => localStorage.removeItem('vz2-timestamp-add-view'));
        await page.setContent(`<style>${fs.readFileSync(path.join(root, 'css/vz2.css'), 'utf8')}</style><div class="recording-body" id="recording-body-1"><button id="recording-play" type="button">Přehrát</button></div>`);
        await page.evaluate(value => {
            window.VZ2 = { csrf: 'test' };
            window.recordingClicks = 0;
            document.getElementById('recording-play').onclick = () => { window.recordingClicks++; };
            window.fetch = async (_url, options) => {
                if (options?.body) window.recordingWrite = JSON.parse(options.body);
                return { ok: true, json: async () => structuredClone(value) };
            };
        }, data);
        await page.addScriptTag({ path: path.join(root, 'js/vz2-notices.js') });
        await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-model.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-ratings.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-store.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-playback.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-note-editor.js') });
            await page.addStyleTag({ path: path.join(root, 'css/vz2-timestamp-editor.css') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-controls.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamp-editor.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-controls.js') });
            await page.addScriptTag({ path: path.join(root, 'js/vz2-timestamps.js') });
        await page.evaluate(() => {
            window.recordingNotes = Vz2Timestamps.mount(document.getElementById('recording-body-1'), 1,
                { canPlay: () => true, currentTimeMs: () => 5123, durationMs: () => 100000, seek: () => {}, playRange: async () => {} });
        });
        await page.waitForFunction(() => window.recordingNotes.list);
        const recording = page.locator('#recording-body-1'), interval = page.locator('.vz2-interval-editor');
        await recording.locator('summary').click();
        await recording.getByRole('button', { name:'Přidat značku' }).click();
        await interval.waitFor();
        assert(await interval.evaluate(e => e.matches(':modal') && !!e.querySelector('.annotation-player')));
        await interval.locator('[name=label]').fill('Pokus testu');
        await interval.locator('[data-edit-time=end]').click();
        await interval.locator('[name=end]').fill('00:10');
        await interval.getByRole('button', {name:'Uložit úsek'}).click();
        await page.waitForFunction(() => window.recordingWrite);
        assert.deepEqual(await page.evaluate(() => [recordingWrite.action, recordingWrite.kind, recordingWrite.time_ms, recordingWrite.end_time_ms]), ['save_interval','song_start',5123,10000]);
        await interval.locator('.annotation-close').click();
        await recording.getByRole('button', {name:'Upravit',exact:true}).first().click();
        await interval.waitFor();
        await page.setViewportSize({width:390,height:844});
        assert.equal(await interval.locator('[name=label]').inputValue(), 'Značka 0');
        await interval.locator('.annotation-close').click();
        await recording.locator('#recording-play').click();
        assert.equal(await page.evaluate(() => recordingClicks), 1);
        await page.evaluate(() => recordingNotes.destroy());
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
