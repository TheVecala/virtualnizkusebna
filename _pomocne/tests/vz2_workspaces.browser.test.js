'use strict';
// Actual application assets with isolated API fixtures; no live site or database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const { execFileSync } = require('node:child_process');
const help = JSON.parse(execFileSync(process.env.PHP_BIN || 'php', [
    '-r', 'require "php/inc/card_help.php"; echo card_help_json_for_page();',
], { cwd: root, encoding: 'utf8' }));
const config = { userId: 17, csrf: 'test', write: true, admin: true, canCreate: true, canUpload: true, canReorder: true, cachePrefix: 'workspaces-test:' };
if (process.argv.includes('--mobile-looper')) config.loopStepMs = 25;
const matrixLayout = process.argv.includes('--matrix-layout');
const mobileRecordings = process.argv.includes('--mobile-recordings');
if (mobileRecordings) Object.assign(config, {write:false, admin:false, canCreate:false, canUpload:false, canReorder:false});
const share = execFileSync(process.env.PHP_BIN || 'php', [
    '-r', 'define("VZ2_DATASET_KEY", "workspaces-test"); require "php/inc/vz2_share.php"; vz2_share_assets();',
], { cwd: root, encoding: 'utf8' });
const html = require('./vz2_index_fixture')(config, { help, share });
const wav = Buffer.alloc(44 + 8000 * 180 * 2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const hash = createHash('sha256').update(wav).digest('hex');
const collections = ['Nová skladba', 'Poslední vlak', 'Zkouška 8. října', 'Zkouška 1. října'].map((title, index) => ({ id: index + 1, title, kind: index < 2 ? 'song' : 'rehearsal', lifecycle: 'active', author: 'Petr', recordings_revision: 1 }));
const file = id => ({ id, url: '/sample.wav', state: 'available', original_name: 'zkouška.wav', title: 'zkouška', sha256: hash, byte_size: wav.length, duration_ms: 180000, mime: 'audio/wav' });
const recordings = [
    { id: 11, collection_id: 3, kind: 'single', lifecycle: 'active', audio_state: 'available', title: 'Celá zkouška', revision: 1, author: 'Petr', duration_ms: 180000, files: [file(1)], can_edit: true, can_move: true },
    { id: 12, collection_id: 3, kind: 'multitrack', lifecycle: 'active', audio_state: 'available', title: 'Společný mix', revision: 1, author: 'Klára', duration_ms: 180000, files: [file(2), { ...file(5), original_name: 'basa.wav', title: 'basa' }] },
    { id: 13, collection_id: 1, kind: 'single', lifecycle: 'active', audio_state: 'available', title: 'Domácí nahrávka', revision: 1, author: 'Petr', duration_ms: 180000, files: [file(3)], can_move: true },
    { id: 14, collection_id: 3, kind: 'single', lifecycle: 'active', audio_state: 'available', title: '', revision: 1, author: 'Petr', duration_ms: 180000, files: [{ ...file(4), original_name: 'bez-popisku.wav', title: 'bez-popisku' }], can_edit: true }
];
const links = [{ id: 3, song_collection_id: 1, rehearsal_collection_id: 3, source_recording_id: 11, clip_recording_id: null, start_ms: 15000, start_body: 'Další pokus', end_ms: 20000 },
    { id: 1, song_collection_id: 1, rehearsal_collection_id: 3, source_recording_id: 11, clip_recording_id: null, start_ms: 5000, start_body: 'Začátek skladby', end_ms: 10000 },
    { id: 2, song_collection_id: 1, rehearsal_collection_id: 3, source_recording_id: null, clip_recording_id: 13, start_ms: null, end_ms: null }];
const catalog = { ok: true, userId: config.userId, collections, recordings, recording_links: links, attachments: [], operations: [], orders: [{ kind: "song", revision: 1 }, { kind: "rehearsal", revision: 1 }] };
const matrix = { ok: true, userId: config.userId, songs: collections.slice(0, 2), rehearsals: collections.slice(2), can_edit: true, plays: [
    { id: 3, song_collection_id: 1, rehearsal_collection_id: 3, song_title: 'Nová skladba', rehearsal_title: 'Zkouška 8. října', source_recording_id: 11, source: recordings[0], start_ms: 15000, end_ms: 20000, start_body: 'Další pokus', notes: [] },
    { id: 1, song_collection_id: 1, rehearsal_collection_id: 3, song_title: 'Nová skladba', rehearsal_title: 'Zkouška 8. října', source_recording_id: 11, source: recordings[0], start_ms: 5000, end_ms: 10000, start_body: 'Začátek skladby', notes: [{ time_ms: 6000, body: 'Poznámka' }], can_edit: true },
    { id: 2, song_collection_id: 1, rehearsal_collection_id: 3, clip_recording_id: 13, clip: recordings[2] },
    { id: 4, song_collection_id: 2, rehearsal_collection_id: 3, song_title: 'Poslední vlak', rehearsal_title: 'Zkouška 8. října', source_recording_id: 11, source: recordings[0], clip: recordings[2], clip_recording_id: 13, start_ms: 20000, end_ms: 30000, start_body: 'Připojený výstřižek', notes: [] },
    { id: 5, song_collection_id: 1, rehearsal_collection_id: 4, song_title: 'Nová skladba', rehearsal_title: 'Zkouška 1. října', source_recording_id: 44, source: { ...recordings[0], id: 44, collection_id: 4, audio_state: 'deleted', files: [{ ...file(44), state: 'deleted', url: null }] }, start_ms: 40000, end_ms: 50000, start_body: 'Smazaná nahrávka', notes: [] }
], unassigned_intervals: [], unassigned_clips: [] };
for (const play of matrix.plays) {
    play.source_recording_id ??= null;
    play.clip_recording_id ??= null;
    play.start_ms ??= null;
    play.end_ms ??= null;
}
const timestampRows = [
    { id: 101, time_ms: 1000, kind: 'song_start', body: 'Začátek výstřižku' },
    { id: 102, time_ms: 2000, kind: 'song_end', paired_timestamp_id: 101, body: 'Konec výstřižku' }
].map(row => ({ author: 'Petr', editor: 'Petr', created_by: 1, updated_by: 1, revision: 1,
    created_at: '2026-10-16 10:00:00', updated_at: '2026-10-16 10:00:00', can_edit: false, can_delete: false, ...row }));
function gate() { let release; const promise = new Promise(resolve => release = resolve); return { promise, release }; }
(async () => {
    const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath() });
    const errors = [], confirmations = [], deletionDialogs = [], recordingDeletions = [];
    const carNotes = [];
    let carTimestampRevision = 1;
    let audioRequests = 0, peakRequests = 0, overviewRequests = 0, overviewFailure = false;
    let holdMixer = null, mixerRequested = null, holdAudio = null;
    const mobileScroll = process.argv.includes('--mobile-scroll');
    const mobileLooper = process.argv.includes('--mobile-looper');
    const touchLayout = process.argv.includes('--touch-layout');
    const context = await browser.newContext(process.argv.includes('--beat-touch') || mobileScroll || mobileLooper || touchLayout || mobileRecordings || matrixLayout
        ? { viewport: { width: 390, height: 680 }, isMobile: true, hasTouch: true }
        : { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', async dialog => {
        confirmations.push(dialog.message());
        if (dialog.message().includes('odstranit položku') || dialog.message().includes('Odstranit soubory') || dialog.message().includes('Úplně smazat nahrávku')) deletionDialogs.push(dialog.type());
        const filename = ['old.jpg', 'active.jpg'].find(name => dialog.message().includes(name));
        await dialog.accept(filename);
    });
    const savedMaps = new Map(), timestampFixtures = new Map();
    await context.route('https://cdn.jsdelivr.net/**', r => r.abort());
    await context.route('http://vz2-workspaces.test/**', async route => {
        const url = new URL(route.request().url()), json = value => route.fulfill({ json: value });
        if (url.pathname === '/index.php') return route.fulfill({ contentType: 'text/html', body: html });
        if (/^\/(css|js|meat|help)\//.test(url.pathname)) {
            const target = path.join(root, url.pathname);
            return route.fulfill({ contentType: url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.js') ? 'text/javascript' : url.pathname.endsWith('.svg') ? 'image/svg+xml' : 'image/png', body: fs.readFileSync(target) });
        }
        if (url.pathname === '/sample.wav') {
            audioRequests++;
            if (holdAudio) await holdAudio.promise;
            const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');
            if (range) {
                const start = Number(range[1]), end = range[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
                return route.fulfill({ status: 206, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${wav.length}` }, body: wav.subarray(start, end + 1) });
            }
            return route.fulfill({ contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes' }, body: wav });
        }
        if (url.pathname === '/php/ajax/vz2_plays.php') {
            const data = url.searchParams.get('context') === 'matrix'
                ? { ...catalog, recordings: [...recordings, matrix.plays[4].source], recording_links: matrix.plays }
                : catalog;
            return route.fulfill({ json: require('./vz2_index_plays_fixture')(url, { recording_links: [], ...data }, config) });
        }
        if (url.pathname === '/php/ajax/vz2.php') {
            if (route.request().method() === 'POST') {
                const input = route.request().postDataJSON();
                if (input.action === 'recording_update') {
                    const recording = recordings.find(row => row.id === input.id);
                    recording.title = input.title;
                    recording.revision++;
                }
                if (input.action === 'track_update') {
                    const recording = recordings.find(row => row.id === input.id);
                    recording.files.find(entry => entry.id === input.file_id).title = input.title;
                    recording.revision++;
                }
                if (input.action === 'remove_attachment') {
                    assert.equal(input.confirm, catalog.attachments.find(entry => entry.id === input.id)?.original_name);
                    catalog.attachments.splice(catalog.attachments.findIndex(entry => entry.id === input.id), 1);
                }
                if (input.action === 'remove_audio' || input.action === 'delete_recording') {
                    const recording = recordings.find(entry => entry.id === input.id);
                    assert.equal(input.confirm, recording.title || recording.files[0].original_name);
                    recordingDeletions.push(input.action);
                    if (input.action === 'remove_audio') {
                        recording.audio_state = 'deleted';
                        recording.files[0].state = 'deleted';
                        recording.files[0].url = null;
                        recording.revision++;
                    } else recordings.splice(recordings.indexOf(recording), 1);
                }
                return json({ ok: true });
            }
            if (url.searchParams.get('action') !== 'mixer') return json(catalog);
            if (!url.searchParams.has('id')) {
                return json({ ok: true, multitracks: [{ id: 12, name: 'Společný mix' }] });
            }
            mixerRequested?.release(); if (holdMixer) await holdMixer.promise;
            return json({ ok: true, multitrack: { version: 1, id: 12, name: 'Společný mix', created: '2026-10-08', tracks: [
                { file: 'sample.wav', originalName: 'zkouška.wav', fileId: 2, sha256: hash, byteSize: wav.length, name: 'Kapela', order: 1, url: '/sample.wav' },
                { file: 'basa.wav', originalName: 'basa.wav', fileId: 5, sha256: hash, byteSize: wav.length, name: 'Basa', order: 2, url: '/sample.wav' }
            ] } });
        }
        if (url.pathname === '/php/ajax/vz2_content.php') {
            const query = route.request().method() === 'POST' ? route.request().postDataJSON() : Object.fromEntries(url.searchParams);
            if (query.kind === 'song_map') {
                if (query.action === 'document_save') savedMaps.set(String(query.collection_id), query.body);
                const body = savedMaps.get(String(query.collection_id));
                return json({ ok: true, can_edit: true, document: body ? { id: 7, current_revision: 1 } : null, version: body ? { body } : null });
            }
            if (query.action === 'document') return json({ ok: true, can_edit: true, document: { title: 'Text a akordy', current_revision: 1 }, version: { body: ('Ukázkový text a akordy\n').repeat(70) } });
            return json({ ok: true, can_create: true, thread: { id: 9, global_key: query.scope === 'ideas' ? 'ideas' : null, title: 'Diskuse' }, posts: [], next_before: null });
        }
        if (url.pathname === '/php/ajax/vz2_history.php') return json(matrix);
        if (url.pathname === '/php/ajax/vz2_overview.php') {
            overviewRequests++;
            if (overviewFailure) return json({ ok: false, error: 'Výpis se nepodařilo načíst.' });
            return json({ ok: true, generated_at: '2026-10-25T10:00:00Z',
                rehearsals: [{ ...collections[2], entries: [], played_songs: [] },
                    ...(mobileScroll ? matrix.rehearsals.slice(2).map(item => ({ ...item, entries: [], played_songs: [] })) : [])],
                songs: [{ ...collections[0], entries: [{ type: 'document', kind: 'lyrics_chords', label: 'Text', body: 'Text z přehledu' }], played_songs: [] },
                    ...(mobileScroll ? matrix.songs.slice(2).map(item => ({ ...item, entries: [], played_songs: [] })) : [])] });
        }
        if (url.pathname === '/php/ajax/vz2_timestamps.php') {
            const input = route.request().method() === 'POST' ? route.request().postDataJSON() : null;
            const recordingId = Number(input?.recording_id || url.searchParams.get('recording_id'));
            if (input?.action === 'create') {
                assert.equal(input.timestamps_revision, carTimestampRevision);
                assert.equal(input.kind, 'note');
                carNotes.push({ id: 200 + carNotes.length, recording_id: recordingId, kind: 'note', time_ms: input.time_ms, body: input.body,
                    author: 'Petr', editor: 'Petr', created_by: 1, updated_by: 1, revision: 1, can_edit: false, can_delete: false,
                    created_at: '2026-10-23 10:00:00', updated_at: '2026-10-23 10:00:00' });
                carTimestampRevision++;
            }
            const fixture = timestampFixtures.get(recordingId);
            const entries = fixture?.entries || ([11, 12].includes(recordingId) ? timestampRows : []);
            return json({ ok: true, recording_id: recordingId, songs: collections.slice(0, 2), title: recordings.find(r => r.id === recordingId)?.title, entries: [...entries, ...carNotes.filter(row => row.recording_id === recordingId)], duration_ms: 180000, timestamps_revision: carTimestampRevision, can_create: fixture?.canCreate ?? true, source_filename: 'zkouška.wav' });
        }
        if (url.pathname === '/php/ajax/vz2_peaks.php') { peakRequests++; return json({ ok: true, peaks: [0.1, 0.6, 0.2, 0.8, 0.1], duration_ms: 180000 }); }
        return route.fulfill({ status: 204, body: '' });
    });
    const nav = name => page.locator(`[data-workspace-target="${name}"]:visible`);
    const sidebarWorkspaceLabels = ['Skladby', 'Zkoušky', 'Playlisty', 'Matice', 'Úseky', 'Mixér'];
    async function switchTo(name) {
        if (await page.locator(`.shell-menu:not([open]) [data-workspace-target="${name}"]`).count()) {
            await page.locator('.shell-menu > summary').click();
        }
        await nav(name).click();
        await page.waitForFunction(workspace => document.body.dataset.workspace === workspace, name);
    }
    async function verifySidebarNavigation(active) {
        const navigation = page.locator('#sidebar-slot #workspace-navigation');
        assert.deepEqual(await navigation.locator('[data-workspace-target]').allTextContents(), sidebarWorkspaceLabels);
        const views = navigation.getByRole('group', { name: 'Pohledy', exact: true });
        assert.deepEqual(await views.getByRole('button').allTextContents(), sidebarWorkspaceLabels.slice(3));
        assert.equal(await navigation.locator('button > .workspace-nav-icon[aria-hidden=true]:visible').count(), 6);
        assert(await views.evaluate(group => {
            const [first, ...rest] = group.querySelectorAll('button');
            return getComputedStyle(group).borderTopWidth === '1px' && getComputedStyle(first).borderRadius === '0px'
                && rest.every(button => getComputedStyle(button).borderInlineStartWidth === '1px');
        }), 'The three views share one frame with dividers');
        assert.equal(await page.locator('[data-workspace-target][aria-pressed=true]').getAttribute('data-workspace-target'), active);
        assert(await navigation.evaluate(nav => {
            const bounds = nav.getBoundingClientRect();
            return [...nav.querySelectorAll('button')].every(button => {
                const box = button.getBoundingClientRect();
                return box.width > 0 && box.right <= bounds.right + 1 && button.scrollWidth <= button.clientWidth + 1;
            });
        }), 'All six buttons and labels fit the sidebar navigation');
        const rows = await navigation.locator('[data-workspace-target]').evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().top)));
        assert.deepEqual(rows, [rows[0], rows[0], rows[0], rows[3], rows[3], rows[3]]);
        assert(rows[3] > rows[0]);
        assert.equal(await navigation.locator('#segments-reload').count(), 0);
    }
    async function verifyMobileNavigation(active) {
        const navigation = page.locator('#mobile-dock #workspace-navigation');
        assert.deepEqual(await navigation.locator('button').allTextContents(), sidebarWorkspaceLabels);
        assert.equal(await navigation.locator('.workspace-views button').count(), 3);
        assert.equal(await page.locator('[data-workspace-target][aria-pressed=true]').getAttribute('data-workspace-target'), active);
        assert.equal(await page.locator('#catalog-dialog [data-workspace-target]').count(), 0);
        assert(await navigation.evaluate(nav => {
            const box = nav.getBoundingClientRect();
            return [...nav.querySelectorAll('button')].every(button => {
                const card = button.getBoundingClientRect(), icon = button.querySelector('.workspace-nav-icon').getBoundingClientRect();
                return Math.abs(card.top - box.top) < 1 && Math.abs(card.bottom - box.bottom) < 1
                    && card.left >= box.left && card.right <= box.right + 1 && button.scrollWidth <= button.clientWidth + 1
                    && icon.height > 0 && getComputedStyle(button).flexDirection === 'column';
            });
        }), 'The six cards with icons fit in one row above the content');
    }
    async function verifyPanelControls(panel) {
        const controls = panel.locator(':scope > .panel-header > .panel-view-controls');
        const reload = controls.getByRole('button', { name: 'Obnovit data', exact: true });
        assert(await reload.locator('svg').isVisible());
        assert(await controls.evaluate(group => {
            const header = group.parentElement.getBoundingClientRect();
            const reload = group.querySelector('.panel-refresh-button').getBoundingClientRect();
            const fullscreen = group.querySelector('.panel-fullscreen-button').getBoundingClientRect();
            if (group.querySelector('.workspace-back')) {
                return fullscreen.left - header.left <= 10 && fullscreen.top - header.top <= 10
                    && fullscreen.right < reload.left && reload.right <= header.right;
            }
            return reload.right <= fullscreen.left && reload.top === fullscreen.top
                && fullscreen.right <= header.right && header.right - fullscreen.right <= 14;
        }), `The refresh and maximize/return controls fit in #${await panel.getAttribute('id')}`);
        return reload;
    }
    const verifySegmentsReload = () => verifyPanelControls(page.locator('#segments-workspace'));
    async function checkDrawer(selector, position, content) {
        await page.waitForFunction(({ selector, position, content }) => {
            const rect = host => document.querySelector(host).getBoundingClientRect();
            const drawer = rect(selector), workspace = rect('#workspace'), player = rect('#player-shell');
            const topbar = rect('#topbar'), sidebar = rect('#sidebar-slot');
            const top = position === 'top' ? player.bottom : workspace.top;
            const bottom = position === 'top' ? workspace.bottom : player.top;
            const targets = content === '#content-area'
                ? [...document.querySelectorAll('#content-area > .panel:not([hidden])')].map(panel => panel.getBoundingClientRect())
                : [rect(content)];
            const layered = targets.every(box => {
                const visibleTop = Math.max(drawer.top, box.top), visibleBottom = Math.min(drawer.bottom, box.bottom);
                const point = document.elementFromPoint((box.left + box.right) / 2, (visibleTop + visibleBottom) / 2);
                return visibleBottom > visibleTop && !!point?.closest(selector);
            });
            return drawer.top >= top && drawer.top >= topbar.bottom && drawer.top <= top + 8 &&
                drawer.bottom <= bottom && drawer.bottom >= bottom - 8 &&
                drawer.left >= sidebar.right && drawer.right <= workspace.right &&
                drawer.width >= workspace.width - 16 && layered;
        }, { selector, position, content });
    }
    async function ready() { await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting')); }
    async function waitForMobileDrawer() {
        await page.waitForFunction(() => {
            const drawer = document.querySelector('#catalog-dialog');
            return drawer.open && drawer.getBoundingClientRect().left === 0
                && drawer.getAnimations().every(animation => animation.playState === 'finished');
        });
    }
    async function shot(name) { if (process.env.WORKSPACE_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.WORKSPACE_SCREENSHOT_DIR, name + '.png') }); }
    async function recordingPickerLayout() {
        const layout = await page.locator('#segments-recordings-pane').evaluate(pane => {
            const box = selector => pane.querySelector(selector).getBoundingClientRect();
            const search = box('.search-disclosure > summary');
            const filter = box('#segments-collection');
            const list = box('#segments-recordings');
            return {
                ordered: search.height > 0 && search.bottom <= filter.top && filter.bottom <= list.top,
                positions: [search.top, filter.top, list.top],
                listHeight: list.height,
                rowHeight: box('#segments-recordings label').height,
                sidebarScroll: pane.closest('#tool-sidebar-slot').scrollTop
            };
        });
        assert(layout.ordered && layout.listHeight >= layout.rowHeight && layout.sidebarScroll === 0, JSON.stringify(layout));
        return layout;
    }
    async function verifyMobileScroll() {
        page.setDefaultTimeout(5000);
        for (let i = 1; i <= 28; i++) {
            const song = { ...collections[0], id: 100 + i, title: `Skladba ${i}` };
            const rehearsal = { ...collections[2], id: 200 + i, title: `Zkouška ${i}` };
            collections.push(song, rehearsal);
            matrix.songs.push(song);
            matrix.rehearsals.push(rehearsal);
            recordings.push({ ...recordings[0], id: 300 + i, collection_id: rehearsal.id, title: `Nahrávka ${i}`, files: [file(300 + i)] });
        }
        const input = await context.newCDPSession(page);
        const drawer = page.locator('#catalog-dialog');
        const opener = page.locator('#sidebar-open'), closer = drawer.locator('#sidebar-close');
        const open = async () => {
            await opener.click();
            await waitForMobileDrawer();
        };
        async function swipeUp(x, y, distance) {
            await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
            for (let step = 1; step <= 5; step++) {
                await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - Math.round(distance * step / 5) }] });
            }
            await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        async function scrollToLast(scrollSelector, startSelector, lastSelector) {
            const start = page.locator(startSelector).first();
            await start.waitFor();
            const box = await start.boundingBox();
            const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
            const distance = Math.min(y - 55, 150);
            assert(distance >= 30 && y < page.viewportSize().height, `The initial touch hits ${startSelector}`);
            await swipeUp(x, y, distance);
            await page.waitForFunction(selector => document.querySelector(selector).scrollTop > 0, scrollSelector,
                { timeout: 2500 }).catch(() => assert.fail(`Touch on ${startSelector} must scroll ${scrollSelector}`));
            const scroller = page.locator(scrollSelector), scrollBox = await scroller.boundingBox();
            const reachedLast = () => scroller.evaluate((node, selector) => {
                const last = node.querySelector(selector), bounds = node.getBoundingClientRect(), row = last.getBoundingClientRect();
                return row.height > 0 && row.top >= bounds.top && row.bottom <= bounds.bottom + 1
                    && last.contains(document.elementFromPoint(row.x + row.width / 2, row.y + row.height / 2));
            }, lastSelector);
            for (let step = 0; step < 12 && !await reachedLast(); step++) {
                const startY = Math.round(scrollBox.y + scrollBox.height * .65);
                const travel = Math.min(startY - 24, Math.max(140, Math.round(scrollBox.height * .6)));
                await swipeUp(Math.round(scrollBox.x + scrollBox.width / 2), startY, travel);
            }
            assert(await reachedLast(), `Touch scrolling must reach ${lastSelector}`);
            if (await drawer.isVisible()) {
                assert((await closer.boundingBox()).y - (await drawer.boundingBox()).y < 15, 'Close stays at the top of the drawer after scrolling');
            }
        }
        await page.goto('http://vz2-workspaces.test/index.php?v=2');
        await ready();
        await open();
        await scrollToLast('#collections', '#collections .collection', '#collections .collection:last-child');
        await closer.click();
        await switchTo('history');
        await open();
        for (const kind of ['song','rehearsal']) {
            const id = '#history-' + kind + '-filter';
            await scrollToLast(id, id + ' label', id + ' label:last-child');
        }
        await closer.click();
        await switchTo('segments');
        await verifyMobileNavigation('segments');
        await open();
        await drawer.locator('#segments-sources > summary').click();
        await drawer.locator('#segments-recordings label').first().waitFor();
        for (const viewport of [{ width: 390, height: 680 }, { width: 767, height: 320 }, { width: 1200, height: 480 }]) {
            await page.setViewportSize(viewport);
            const side = viewport.width > viewport.height;
            await page.waitForFunction(side => document.body.hasAttribute('data-side') === side, side);
            const controls = page.locator('#sidebar-slot');
            if (viewport.height === 320) {
                await controls.getByRole('tab', { name: 'Nastavení', exact: true }).click();
                assert.equal(await controls.locator('#segments-view,#segments-color').count(), 0);
                assert.equal(await controls.locator('#segments-scale').inputValue(), 'shared');
                assert.equal(await controls.locator('#segments-zoom').count(), 0);
                await controls.getByRole('tab', { name: 'Výběr nahrávek', exact: true }).click();
                assert(await controls.getByRole('button', { name: 'Vybrat zobrazené', exact: true }).isVisible());
            }
            if (side) await controls.evaluate(node => node.scrollTop = node.scrollHeight);
            await controls.locator('#segments-recordings-pane').evaluate(node => node.scrollTop = node.scrollHeight);
            await page.locator('#segments-recordings').evaluate(list => { list.scrollTop = 0; });
            const before = await recordingPickerLayout();
            await scrollToLast('#segments-recordings', '#segments-recordings label', 'label:last-child');
            assert.deepEqual((await recordingPickerLayout()).positions, before.positions, 'Search and filter stay fixed while recordings scroll');
        }
        await page.setViewportSize({ width: 390, height: 680 });
        await open();
        await drawer.locator('#segments-collection').click();
        const filter = page.getByRole('dialog', { name: 'Skladby a zkoušky', exact: true });
        const filteredIds = () => drawer.locator('#segments-recordings input').evaluateAll(inputs => inputs.map(input => input.value));
        await filter.getByRole('button', { name: 'Všechny skladby', exact: true }).click();
        assert.deepEqual(await filteredIds(), ['13']);
        await filter.getByRole('button', { name: 'Všechny zkoušky', exact: true }).click();
        const rehearsalIds = await filteredIds();
        assert(rehearsalIds.includes('328') && !rehearsalIds.includes('13'));
        await filter.getByRole('button', { name: 'Všechny', exact: true }).click();
        assert.equal((await filteredIds()).length, rehearsalIds.length + 1);
        await filter.getByRole('checkbox', { name: 'Nová skladba', exact: true }).check();
        await filter.getByRole('checkbox', { name: 'Zkouška 28', exact: true }).check();
        assert.deepEqual(await filteredIds(), ['328', '13']);
        await page.keyboard.press('Escape');
        await filter.waitFor({ state: 'hidden' });
        assert(await drawer.isVisible());
        await closer.click();
        const reload = await verifySegmentsReload();
        await Promise.all([page.waitForResponse(response => response.url().includes('vz2.php?action=catalog')), reload.click()]);
        await page.waitForFunction(() => !document.getElementById('segments-reload').disabled);
        await open();
        assert.deepEqual(await filteredIds(), ['328', '13']);
        await drawer.locator('#segments-collection').click();
        assert(await filter.getByRole('checkbox', { name: 'Nová skladba', exact: true }).isChecked());
        assert(await filter.getByRole('checkbox', { name: 'Zkouška 28', exact: true }).isChecked());
        await filter.getByRole('button', { name: 'Zavřít filtr nahrávek', exact: true }).click();
        await drawer.getByRole('tab', { name: 'Nastavení', exact: true }).click();
        await drawer.getByRole('checkbox', { name: 'Popisky', exact: true }).uncheck();
        await closer.click();
        await switchTo('overview');
        await page.locator('#overview-output').waitFor();
        await verifyMobileNavigation('overview');
        await open();
        await drawer.getByRole('tab', { name: 'Vlastní výběr', exact: true }).click();
        await scrollToLast('#tool-sidebar-slot', '#overview-filters .overview-filter-group label', '#overview-song-options label:last-child');
        await closer.click();
        await page.setViewportSize({ width: 740, height: 390 });
        await page.locator('body[data-side]').waitFor();
        await switchTo('rehearsals');
        const sidebar = page.locator('#sidebar-slot');
        await sidebar.evaluate(node => node.scrollTop = node.scrollHeight);
        await scrollToLast('#collections', '#collections .collection', '#collections .collection:last-child');
        await sidebar.getByRole('button', { name: 'Zkouška 28', exact: true }).click();
        await drawer.waitFor({ state: 'hidden' });
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 28');
        assert.deepEqual(errors, []);
        console.log('PASS: mobile touch scrolling reaches the last catalog item, Matrix filters, Sections options and Overview filters');
    }
    async function verifyDesktopLayout() {
        page.setDefaultTimeout(8000);
        collections[0].song_description = 'Zkušební popis skladby';
        collections[2].song_description = 'Pracovní poznámka ke zkoušce';
        for (let i = 0; i < 16; i++) {
            matrix.songs.push({ id: 100 + i, title: 'Skladba ' + i });
            matrix.rehearsals.push({ id: 200 + i, title: 'Zkouška ' + i });
        }
        await page.goto('http://vz2-workspaces.test/index.php?v=2'); await ready();
        await verifySidebarNavigation('songs');
        assert.equal(await page.locator('#topbar #workspace-navigation').count(), 0);
        assert.equal(await page.locator('.shell-menu [data-workspace-target="segments"], .shell-menu [data-workspace-target="mixer"]').count(), 0);
        await switchTo('ideas');
        assert(await page.locator('#ideas-controls').isVisible());
        await switchTo('songs');
        const choose = title => page.locator('#collections .collection > button').filter({ hasText: title }).click();
        await choose('Poslední vlak');
        const catalogPicker = page.locator('#catalog-picker'), catalogDialog = page.locator('#catalog-dialog');
        const plainTitle = page.locator('#collection-title > #collection-title-name');
        await page.getByRole('heading', { name: /Poslední vlak/ }).waitFor();
        await plainTitle.click();
        assert.equal(await catalogDialog.isVisible(), false);
        assert.equal(await catalogPicker.isVisible(), false);
        await page.setViewportSize({ width: 1199, height: 900 });
        await catalogPicker.getByText('Poslední vlak', { exact: true }).click();
        await catalogDialog.waitFor({ state: 'visible' });
        await page.setViewportSize({ width: 1440, height: 900 });
        await catalogDialog.waitFor({ state: 'hidden' });
        await plainTitle.waitFor();
        await choose('Nová skladba');
        await page.locator('#song-details').getByText('Zkušební popis skladby', { exact: true }).waitFor();
        await page.locator('#lyrics-content .document-preview').waitFor();
        const discussion = page.locator('[data-desktop-panel="discussion"]');
        const recordingsWidth = (await page.locator('#panel-recordings').boundingBox()).width;
        await discussion.click();
        assert(await page.locator('#panel-discussion').isVisible());
        assert((await page.locator('#panel-recordings').boundingBox()).width < recordingsWidth);
        for (const panel of ['recordings', 'lyrics', 'tablature', 'discussion']) {
            const toggle = page.locator(`[data-desktop-panel="${panel}"]`);
            await toggle.click();
            assert.equal(await page.locator('#panel-' + panel).isVisible(), false);
            await toggle.click();
            assert(await page.locator('#panel-' + panel).isVisible());
        }
        await switchTo('rehearsals');
        await choose('Zkouška 1. října');
        await plainTitle.getByText('Zkouška 1. října', { exact: true }).waitFor();
        await choose('Zkouška 8. října');
        await page.locator('#song-details').getByText('Pracovní poznámka ke zkoušce', { exact: true }).waitFor();
        const looperRecording = page.locator('#recording-11');
        await looperRecording.locator('.recording-toggle').click();
        await looperRecording.getByRole('button', { name: /Otevřít v editoru/i }).click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        await page.locator('#looper-view-wave').click();
        const normalWaveHeight = (await page.locator('#looper-wave').boundingBox()).height;
        const controls = page.locator('#looper-action-row .looper-timestamp-actions');
        const positionButton = position => page.locator(`#player-shell [data-player-position="${position}"]`);
        const collapse = page.locator('#player-collapse');
        const checkCollapseDirection = async (position, expanded) => {
            assert.equal(await collapse.getAttribute('aria-expanded'), String(expanded));
            assert(await collapse.locator(expanded ? '.ti-chevron-up' : '.ti-chevron-down').count());
            assert.equal(await collapse.locator('i').evaluate(icon => getComputedStyle(icon).rotate), position === 'bottom' ? '180deg' : 'none');
        };
        const visiblePanels = page.locator('#content-area > .panel:visible');
        const panelBoxes = () => visiblePanels.evaluateAll(panels => panels.map(panel => panel.getBoundingClientRect().toJSON()));
        assert.equal(await visiblePanels.count(), 4);
        assert.equal(await positionButton('bottom').getAttribute('aria-pressed'), 'true');
        await checkCollapseDirection('bottom', true);
        assert(await page.locator('#player-shell').evaluate(player => player.getBoundingClientRect().top >= document.getElementById('workspace-frame').getBoundingClientRect().bottom));
        assert.equal(await page.locator('#mixer-beta').isVisible(), false);
        assert(await page.locator('#player-shell .player-header').evaluate(header => {
            const bounds = node => node.getBoundingClientRect();
            const [up, down, maximize] = [...header.querySelectorAll('.player-position-button, #player-fullscreen')].map(bounds);
            return up.right < down.left && down.right < maximize.left && bounds(header).right - maximize.right <= 11
                && Math.abs(up.y - maximize.y) < 1 && Math.abs(down.y - maximize.y) < 1;
        }), 'Docking arrows and the maximize button are grouped at the right edge');
        await positionButton('top').click();
        await checkCollapseDirection('top', true);
        const topPanels = await panelBoxes();
        await controls.getByRole('button', { name: 'Otevřít časové značky' }).click();
        await checkDrawer('#looper-timestamps', 'top', '#content-area');
        assert.deepEqual(await panelBoxes(), topPanels, 'Opening timestamps leaves all four panels in place');
        await page.locator('#looper-timestamps .ts-song_start').getByRole('button', { name: 'Smyčka' }).click();
        await page.waitForFunction(() => window.Vz2TimestampPlayback.state()?.repeat);
        await page.evaluate(() => {
            window.testAudio = document.getElementById('looper-audio');
            window.testLoop = window.Vz2TimestampPlayback.state();
            window.testTimestampList = document.querySelector('#looper-timestamps .ts-list');
        });
        await positionButton('bottom').click();
        await checkDrawer('#looper-timestamps', 'bottom', '#content-area');
        assert(await page.evaluate(() => document.getElementById('looper-audio') === window.testAudio && !window.testAudio.paused &&
            window.Vz2TimestampPlayback.state() === window.testLoop && !!window.testLoop?.repeat &&
            document.querySelector('#looper-timestamps .ts-list') === window.testTimestampList));
        await page.locator('#looper-timestamps .ts-song_start').getByRole('button', { name: 'Smyčka' }).click();
        await page.waitForFunction(() => window.Vz2TimestampPlayback.state()?.repeat);
        const bottomPanels = await panelBoxes();
        await controls.getByRole('button', { name: 'Zavřít časové značky' }).click();
        assert.deepEqual(await panelBoxes(), bottomPanels, 'Closing the bottom drawer leaves panels in place');
        await page.locator('#looper-play').click();
        await page.locator('#looper-forward').click();
        await page.locator('#looper-play').click();
        const beforeDock = await page.evaluate(() => window.testAudio.currentTime);
        await positionButton('top').click();
        await positionButton('bottom').click();
        await collapse.click();
        await checkCollapseDirection('bottom', false);
        assert(await positionButton('top').isVisible() && await positionButton('bottom').isVisible());
        await page.locator('#player-fullscreen').click();
        assert.deepEqual(await page.locator('#player-shell').boundingBox(), { x: 0, y: 0, ...page.viewportSize() });
        assert(await page.evaluate(() => !document.fullscreenElement && !!document.elementFromPoint(10, 10)?.closest('#player-shell')));
        assert(await page.locator('#looper-timestamps .ts-song_start').isVisible());
        assert((await page.locator('#looper-wave').boundingBox()).height > normalWaveHeight);
        await page.keyboard.press('Escape');
        assert.equal(await positionButton('bottom').getAttribute('aria-pressed'), 'true');
        assert((await page.evaluate(() => window.Vz2Player.getState())).collapsed);
        assert(await page.evaluate(time => document.getElementById('looper-audio') === window.testAudio &&
            !window.testAudio.paused && window.testAudio.currentTime >= time, beforeDock));
        await page.locator('#player-collapse').click();
        const waveWidth = await page.locator('#looper-wave').evaluate(wave => wave.width);
        await page.setViewportSize({ width: 1200, height: 380 });
        await page.waitForFunction(width => document.getElementById('looper-wave').width < width, waveWidth);
        await switchTo('history');
        await page.locator('.history-table').waitFor();
        await checkCollapseDirection('bottom', true);
        await collapse.click();
        await checkCollapseDirection('bottom', false);
        assert(await page.evaluate(() => document.getElementById('looper-audio') === window.testAudio && !window.testAudio.paused));
        await collapse.click();
        assert(await page.locator('#history-matrix').evaluate(matrix => {
            matrix.scrollTo(matrix.scrollWidth, matrix.scrollHeight);
            const scrolled = matrix.scrollTop > 0 && matrix.scrollLeft > 0;
            matrix.scrollTo(0, 0);
            return scrolled;
        }));
        await controls.getByRole('button', { name: 'Otevřít časové značky' }).click();
        await checkDrawer('#looper-timestamps', 'bottom', '#history-matrix');
        await positionButton('top').click();
        await checkDrawer('#looper-timestamps', 'top', '#history-matrix');
        const matrixBounds = await page.locator('#history-matrix').boundingBox();
        await page.keyboard.press('Escape');
        assert.deepEqual(await page.locator('#history-matrix').boundingBox(), matrixBounds);
        console.log('PASS: Looper position changes preserve live audio, waveform, loop and timestamps; drawers cover panels and matrix within the desktop workspace');

        await page.locator('.history-header .panel-view-controls #history-orientation').click();
        assert.equal(await page.locator('#history-orientation').getAttribute('aria-pressed'), 'true');
        await page.locator('#history-audio-filter').check();
        assert(await page.locator('#history-sidebar-slot #history-song-filter').isVisible());
        assert(await page.locator('#history-sidebar-slot #history-rehearsal-filter').isVisible());
        await page.locator('#history-song-filter-all').uncheck();
        await page.locator('#history-rehearsal-filter-all').uncheck();
        await page.locator('#history-song-filter input[value="1"]').check();
        await page.locator('#history-rehearsal-filter input[value="3"]').check();
        const cells = page.locator('#history-matrix td');
        assert.equal(await cells.count(), 1);
        assert.equal(await cells.first().getAttribute('data-song-id'), '1');
        assert.equal(await cells.first().getAttribute('data-rehearsal-id'), '3');
        await page.locator('#history-orientation').click();
        assert.equal(await cells.count(), 1);
        assert.equal(await cells.first().getAttribute('data-rehearsal-id'), '3');
        await page.locator('td[data-song-id="1"][data-rehearsal-id="3"] .history-count').click();
        await page.locator('#history-list').waitFor();
        await page.locator('#history-list [data-history-close]').click();
        await switchTo('songs'); await switchTo('history');
        assert(await page.locator('#history-audio-filter').isChecked());
        assert.equal(await cells.count(), 1);
        assert(await page.locator('#history-sidebar-slot #history-filter').evaluate(filter => filter.open));
        await page.locator('#history-sidebar-slot').getByRole('button', { name: 'Nezařazené', exact: true }).click();
        await page.locator('#history-unassigned').waitFor();
        await page.locator('#history-unassigned [data-history-close]').click();
        await page.locator('#history-rehearsal-filter-all').click();
        assert.equal(await cells.count(), matrix.rehearsals.length);
        assert(await page.locator('#history-song-filter input[value="1"]').isChecked());

        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator('#looper-options > summary').click();
        await page.locator('#looper-close').click();
        await switchTo('rehearsals');
        // Mixer has its own transport and occupies the workspace until Back.
        const mixerRecording = page.locator('#recording-12');
        const mixer = page.locator('#mt-mixer'), mixToggle = page.locator('#mt-mixer-toggle');
        await mixerRecording.locator('.recording-toggle').click();
        await mixerRecording.getByRole('button', { name: /Otevřít v Mixéru/i }).click();
        await page.waitForFunction(() => MultitrackApp.getState()?.id === '12' && MultitrackApp.getState().phase === 'ready');
        assert.equal(await page.locator('#player-shell').isVisible(), false);
        assert.equal(await page.locator('#mixer-panel .beta-badge').innerText(), 'beta');
        await page.click('#mt-play');
        await page.waitForFunction(() => MultitrackApp.getState().playing);
        const mixerTime = await page.evaluate(() => MultitrackApp.getState().position);
        await mixToggle.click();
        await mixer.waitFor();
        assert.equal(await mixer.locator('.mt-channel').count(), 2);
        assert.equal(await mixToggle.getAttribute('aria-expanded'), 'true');
        const muteTrack = mixer.locator('.mt-channel').first().getByRole('button', { name: /Mute/ });
        await muteTrack.click();
        assert((await page.evaluate(() => MultitrackApp.getState())).tracks[0].muted);
        await mixToggle.click();
        assert.equal(await mixer.isVisible(), false);
        assert.equal(await mixToggle.getAttribute('aria-expanded'), 'false');
        assert(await page.evaluate(time => {
            const state = MultitrackApp.getState();
            return state.id === '12' && state.playing && state.position >= time;
        }, mixerTime));
        await page.click('#mixer-back');
        assert(await page.evaluate(() => !MultitrackApp.getState().playing && MultitrackApp.getState().tracks[0].muted));
        for (const workspace of ['songs', 'rehearsals', 'history', 'segments', 'overview', 'rehearsals']) {
            await switchTo(workspace);
            assert(await page.evaluate(() => !MultitrackApp.getState().playing));
        }
        for (const [width, height] of [[1440, 900], [1200, 600], [1199, 600], [1024, 768], [768, 600], [740, 390], [390, 844], [320, 520]]) {
            await page.setViewportSize({ width, height });
            await page.waitForFunction(layout => document.body.dataset.layout === layout, width >= 1200 ? 'desktop' : width >= 768 ? 'tablet' : 'mobile');
            assert.equal(await page.locator('#sidebar-slot').isVisible(), width >= 1200);
            assert.equal(await page.locator('#mobile-dock').isVisible(), width < 768);
            assert.equal(await catalogPicker.isVisible(), width < 1200);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1));
        }
        assert.deepEqual(errors, []);
        console.log('PASS: desktop navigation, drawer and panel layout, independent Mixer controls and pause on return');
    }
    async function verifyEmbeddedWorkspaces() {
        page.setDefaultTimeout(8000);
        timestampRows.push({ ...timestampRows[0], id: 103, time_ms: 8000, kind: 'note', body: 'Poznámka pro druhý výběr' });
        for (const row of timestampRows) row.can_edit = row.can_delete = true;
        recordings[0].timestamps = timestampRows;
        await page.goto('http://vz2-workspaces.test/index.php?v=2&recording_id=11&view=looper');
        await ready();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        await page.locator('#looper-action-row button[aria-controls="looper-timestamps"]').click();
        await page.locator('#looper-timestamps').getByRole('button', { name: 'Smyčka' }).click();
        await page.waitForFunction(() => window.Vz2TimestampPlayback.state()?.repeat);
        await page.locator('#looper-action-row button[aria-controls="looper-timestamps"]').click();
        const expandedPlayerBounds = await page.locator('#player-shell').boundingBox();
        await page.evaluate(() => {
            window.workspaceAudio = document.getElementById('looper-audio');
            window.workspaceLoop = window.Vz2TimestampPlayback.state();
        });
        const main = page.getByRole('region', { name: 'Hlavní panel', exact: true });
        const sections = main.getByRole('region', { name: 'Úseky nahrávek', exact: true });
        const overview = main.getByRole('region', { name: 'Kompaktní přehled', exact: true });
        const sidebar = page.locator('#tool-sidebar-slot');
        const segmentControls = sidebar.getByRole('group', { name: 'Ovládání úseků', exact: true });
        const recordingTab = sidebar.getByRole('tab', { name: 'Výběr nahrávek', exact: true });
        const settingsTab = sidebar.getByRole('tab', { name: 'Nastavení', exact: true });
        const overviewSettings = sidebar.getByRole('group', { name: 'Nastavení přehledu', exact: true });
        const overviewPresets = overviewSettings.getByRole('tab', { name: 'Předvolby', exact: true });
        const overviewCustom = overviewSettings.getByRole('tab', { name: 'Vlastní výběr', exact: true });
        // Since the transport split in stage 4, changing workspace leaves the
        // desktop Looper open. Check continuity before collapsing it explicitly.
        await switchTo('segments');
        assert.deepEqual(await page.locator('#player-shell').boundingBox(), expandedPlayerBounds);
        assert(await page.evaluate(() => window.workspaceAudio === document.getElementById('looper-audio')
            && !window.workspaceAudio.paused && window.workspaceLoop === window.Vz2TimestampPlayback.state()));
        await page.locator('#player-collapse').click();
        await page.locator('#player-shell.player-collapsed').waitFor();
        const playerBounds = await page.locator('#player-shell').boundingBox();
        assert(playerBounds.height < expandedPlayerBounds.height);
        const layoutMatches = async () => {
            assert.deepEqual(await page.locator('#player-shell').boundingBox(), playerBounds);
            assert(await page.locator('#topbar').isVisible() && await page.locator('#workspace-navigation').isVisible());
            assert(await page.evaluate(() => window.workspaceAudio === document.getElementById('looper-audio')
                && !window.workspaceAudio.paused && window.workspaceLoop === window.Vz2TimestampPlayback.state()));
        };
        await verifySidebarNavigation('segments');
        assert.match(page.url(), /workspace=segments/);
        assert.equal(await sections.locator('#segments-downloads, .download-manager').count(), 0);
        assert.equal(await sections.locator('#segments-controls').count(), 0);
        assert.equal(await recordingTab.getAttribute('aria-selected'), 'true');
        const pickerPane = sidebar.getByRole('tabpanel', { name: 'Výběr nahrávek', exact: true });
        assert.equal(await pickerPane.getByRole('button', { name: 'Obnovit data' }).count(), 0);
        await verifySegmentsReload();
        await pickerPane.locator('#segments-sources > summary').click();
        assert.equal(await segmentControls.locator('#segments-color').isVisible(), false);
        await pickerPane.locator('input[name=segment-recording][value="11"]').check();
        await recordingPickerLayout();
        await pickerPane.locator('#segments-source-tools .search-disclosure > summary').click();
        await pickerPane.locator('#segments-search').fill('Celá zkouška');
        await pickerPane.locator('#segments-source-tools .search-disclosure > summary').click();
        assert.equal(await pickerPane.locator('#segments-recordings label').count(), 1);
        await recordingTab.press('ArrowRight');
        assert.equal(await settingsTab.getAttribute('aria-selected'), 'true');
        assert.equal(await pickerPane.isVisible(), false);
        assert.equal(await segmentControls.locator('#segments-view,#segments-color').count(), 0);
        assert.equal(await segmentControls.locator('#segments-scale').inputValue(), 'shared');
        assert.equal(await segmentControls.locator('#segments-zoom').count(), 0);
        const switches = await segmentControls.locator('.segments-switches').boundingBox();
        const view = await segmentControls.locator('label:has(#segments-scale)').boundingBox();
        assert(switches.y + switches.height <= view.y, 'Wave and Kompaktní are above the other settings');
        await segmentControls.getByRole('checkbox', { name: 'Popisky', exact: true }).uncheck();
        await settingsTab.press('Home');
        assert.equal(await pickerPane.locator('#segments-search').inputValue(), 'Celá zkouška');
        assert(await pickerPane.locator('input[name=segment-recording][value="11"]').isChecked());
        await recordingTab.press('End');
        await page.evaluate(() => { window.segmentTabsBeforeResize = document.getElementById('segments-tabs'); });
        await page.locator('.shell-menu > summary').click();
        await page.locator('.shell-pages summary').click();
        const betaLinks = page.locator('.shell-menu .shell-beta-link');
        assert.deepEqual(await betaLinks.evaluateAll(links => links.map(link => [
            link.getAttribute('href'), link.querySelector('.beta-badge')?.textContent
        ])), ['nahravky.php', 'matice.php', 'live.php', 'playlisty.php', 'srovnavac.php', 'useky.php', 'prehled.php', 'soubory.php', 'help-map.php'].map(href => [href, 'beta']));
        assert(await betaLinks.last().isVisible());
        await page.getByRole('button', { name: 'Správa souborů v zařízení', exact: true }).click();
        const offlineFiles = page.getByRole('region', { name: 'Správa souborů v zařízení', exact: true });
        await offlineFiles.getByRole('heading', { name: 'Soubory v zařízení', exact: true }).waitFor();
        await offlineFiles.getByRole('button', { name: 'Zavřít správu souborů' }).click();
        assert(await sections.isVisible());
        const segment = sections.locator('[data-segment-id="t101"]');
        await segment.click();
        assert.equal(await sections.locator('#segments-selected-time').textContent(), '00:01 – 00:02');
        const openLooper = sections.getByRole('link', { name: 'Otevřít v editoru', exact: true });
        const link = new URL(await openLooper.getAttribute('href'), page.url());
        assert.deepEqual(['share_v','recording_id','file_id','sha256','target','view','time_ms'].map(k => link.searchParams.get(k)),
            ['1','11','1',hash,'time','looper','1000']);
        const editorActions = sections.locator('#segments-delete, #segments-new-take, #segments-new-note, #segments-new-passage, #segments-loop');
        assert.equal(await editorActions.filter({ visible: true }).count(), 5);
        assert(await sections.getByRole('button', { name: 'Upravit úsek', exact: true }).isVisible());
        await sections.locator('.panel-fullscreen-button').click();
        assert(await sections.locator('#segments-controls').isVisible());
        assert.equal(await sections.locator('#segments-selected-time').textContent(), '00:01 – 00:02');
        await page.keyboard.press('Escape');
        assert.equal(await settingsTab.getAttribute('aria-selected'), 'true');
        await layoutMatches();

        assert.equal(overviewRequests, 0, 'The overview waits until the workspace is opened');
        await switchTo('overview');
        await verifySidebarNavigation('overview');
        assert.equal(await overview.locator('#overview-controls').count(), 0);
        assert.equal(await segmentControls.isVisible(), false);
        assert.equal(await page.locator('#overview-generate').count(), 0);
        assert.equal(await overviewPresets.getAttribute('aria-selected'), 'true');
        await overview.getByText('Text z přehledu', { exact: true }).waitFor();
        await overviewPresets.press('ArrowRight');
        assert.equal(await overviewCustom.getAttribute('aria-selected'), 'true');
        assert.equal(await overviewSettings.locator('#overview-filters summary').isVisible(), false);
        await overviewSettings.locator('input[data-filter="show_author"]').uncheck();
        await overviewPresets.click();
        await overviewSettings.getByRole('button', { name: 'Jen texty' }).click();
        assert.equal(await overview.locator('#overview-rehearsals').count(), 1);
        assert.equal(await overview.locator('#overview-rehearsals').isVisible(), false);
        assert.equal(overviewRequests, 1);
        await layoutMatches();
        const maximizeOverview = overview.locator('.panel-fullscreen-button');
        await maximizeOverview.click();
        await page.emulateMedia({ media: 'print' });
        assert(await overview.getByText('Text z přehledu').isVisible());
        assert.equal(await page.locator('#player-shell').isVisible(), false);
        assert.equal(await maximizeOverview.isVisible(), false);
        assert.equal(await overview.evaluate(node => getComputedStyle(node).position), 'static');
        await page.emulateMedia({ media: 'screen' });
        await maximizeOverview.click();
        await layoutMatches();
        await overview.getByRole('link', { name: 'Nová skladba', exact: true }).click();
        await page.waitForFunction(() => document.body.dataset.workspace === 'songs');
        await layoutMatches();
        await Promise.all([
            page.waitForResponse(response => response.url().includes('/php/ajax/vz2_overview.php') && response.ok()),
            page.goBack()
        ]);
        await overview.getByText('Text z přehledu', { exact: true }).waitFor();
        assert.equal(overviewRequests, 2, 'Returning to the overview refreshes the snapshot');
        assert.equal(await overviewSettings.getByRole('button', { name: 'Jen texty' }).getAttribute('aria-pressed'), 'true');
        await page.goBack();
        await sections.locator('#segments-selected-title').waitFor();
        await layoutMatches();
        await page.locator('#looper-play').click();
        await sections.locator('#segments-play').click();
        await page.waitForFunction(() => !document.getElementById('segments-audio').paused);
        await openLooper.click();
        await page.waitForFunction(() => {
            const player = window.Vz2Player.getState();
            return document.body.dataset.workspace === 'segments' && player?.mode === 'looper' && player.id === '11'
                && player.range?.start === 1000 && player.range.end === 2000 && !player.playing
                && player.position >= 1 && player.position <= 2 && document.getElementById('segments-audio').paused;
        });
        assert(await page.evaluate(() => window.workspaceAudio === document.getElementById('looper-audio')
            && Math.abs(window.workspaceAudio.currentTime - document.getElementById('segments-audio').currentTime) < .15));
        assert.equal(await sections.locator('#segments-selected-time').textContent(), '00:01 – 00:02');
        await sections.locator('#segments-play').click();
        await page.waitForFunction(() => !document.getElementById('segments-audio').paused);
        await switchTo('overview');
        assert(await page.locator('#segments-audio').evaluate(audio => audio.paused));

        await page.setViewportSize({ width: 1200, height: 480 });
        await overviewCustom.click();
        assert(await sidebar.evaluate(node => {
            node.scrollTop = node.scrollHeight;
            return node.scrollTop > 0 && node.scrollWidth <= node.clientWidth + 1;
        }));
        await page.setViewportSize({ width: 1199, height: 650 });
        await overview.getByRole('button', { name: 'Jen texty' }).waitFor();
        assert.equal(await overview.locator('#overview-tabs').isVisible(), false);
        assert(await overview.locator('#overview-filters summary').isVisible());
        assert.equal(await overview.locator('input[data-filter="show_author"]').isChecked(), false);
        await switchTo('segments');
        assert.equal(await sections.locator('#segments-tabs').isVisible(), false);
        assert(await sections.locator('#segments-scale').isVisible() && await sections.locator('#segments-source-tools .search-disclosure > summary').isVisible());
        assert(await sections.locator('#segments-sources > summary').isVisible());
        await verifySegmentsReload();
        await page.setViewportSize({ width: 390, height: 844 });
        await switchTo('overview');
        assert(await overview.isVisible());
        const opener = page.locator('#sidebar-open'), drawer = page.locator('#catalog-dialog');
        const close = drawer.locator('#sidebar-close');
        await opener.click();
        assert.equal(await overview.locator('#overview-controls').count(), 0);
        assert.equal(await overviewCustom.getAttribute('aria-selected'), 'true');
        assert.equal(await overviewSettings.locator('input[data-filter="show_author"]').isChecked(), false);
        await overviewPresets.click();
        assert.equal(await overviewSettings.getByRole('button', { name: 'Jen texty' }).getAttribute('aria-pressed'), 'true');
        await close.click();
        await switchTo('segments');
        assert(await sections.isVisible());
        assert.equal(await sections.locator('#segments-controls').count(), 0);
        await verifySegmentsReload();
        await page.locator('#looper-play').click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.playing);
        for (const [width, height] of [[320, 568], [360, 800], [390, 844], [740, 390], [767, 320]]) {
            await page.setViewportSize({ width, height });
            await opener.click();
            await waitForMobileDrawer();
            const box = await drawer.boundingBox();
            const brand = await page.locator('#topbar .brand').boundingBox();
            const hamburger = await page.locator('#topbar .shell-menu').boundingBox();
            assert.deepEqual(box, { x: 0, y: 16, width: width - 16, height: height - 32 }, 'Drawer leaves equal gaps at the top, bottom and right');
            assert(Math.abs(brand.x + brand.width / 2 - width / 2) < 1 && hamburger.x > brand.x + brand.width);
            await verifyMobileNavigation('segments');
            assert(await page.evaluate(() => window.segmentTabsBeforeResize === document.getElementById('segments-tabs')));
            assert.equal(await settingsTab.getAttribute('aria-selected'), 'true');
            assert.equal(await segmentControls.locator('#segments-color').count(), 0);
            assert.equal(await segmentControls.getByRole('checkbox', { name: 'Popisky', exact: true }).isChecked(), false);
            await recordingTab.click();
            assert.equal(await pickerPane.locator('#segments-search').inputValue(), 'Celá zkouška');
            assert(await pickerPane.locator('input[name=segment-recording][value="11"]').isChecked());
            await settingsTab.click();
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            assert(await sidebar.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
            if (width === 320) await page.keyboard.press('Escape');
            else if (width === 390) await page.mouse.click(width / 2, 8);
            else if (width === 740) await page.mouse.click(width - 4, height / 2);
            else await page.mouse.click(width / 2, height - 8);
            await drawer.waitFor({ state: 'hidden' });
            await page.waitForFunction(() => document.activeElement?.id === 'sidebar-open'
                && document.activeElement.getAttribute('aria-expanded') === 'false');
        }
        await switchTo('ideas');
        assert(await page.locator('#ideas-workspace').isVisible());
        assert.equal(await page.locator('#sidebar-open').isVisible(), false);
        assert.equal(await page.locator('#mobile-dock [aria-pressed=true]').count(), 0);
        assert.equal(await page.locator('#show-ideas').getAttribute('aria-pressed'), 'true');
        await switchTo('songs');
        await opener.click();
        await drawer.locator('#collections').getByRole('button', { name: 'Poslední vlak', exact: true }).click();
        await drawer.waitFor({ state: 'hidden' });
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Poslední vlak');
        await switchTo('rehearsals');
        await opener.click();
        await drawer.locator('#collections .collection > button').filter({ hasText: 'Zkouška 1. října' }).click();
        await drawer.waitFor({ state: 'hidden' });
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 1. října');
        assert(await page.evaluate(() => window.workspaceAudio === document.getElementById('looper-audio') && !window.workspaceAudio.paused));
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#catalog-picker').click();
        await drawer.getByRole('button', { name: /Nová zkouška/ }).click();
        await page.getByRole('dialog', { name: 'Nová zkouška' }).waitFor();
        await page.locator('#create-collection-cancel').click();
        assert(await drawer.isVisible());
        await close.click();
        await opener.click();
        await page.setViewportSize({ width: 768, height: 650 });
        await drawer.waitFor({ state: 'hidden' });
        assert.equal(await opener.isVisible(), false);
        const tabletNav = page.locator('#topbar #workspace-navigation');
        assert(await tabletNav.getByRole('button', { name: 'Úseky', exact: true }).isVisible());
        assert(await tabletNav.getByRole('button', { name: 'Mixér', exact: true }).isVisible());
        assert(await page.locator('#topbar').evaluate(topbar => topbar.scrollWidth <= topbar.clientWidth + 1));
        await page.locator('#catalog-picker').click();
        assert(await drawer.locator('#collections').isVisible());
        assert.equal(await drawer.locator('#workspace-navigation').count(), 0);
        await page.locator('#catalog-close').click();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('http://vz2-workspaces.test/index.php?v=2&workspace=segments&recording_id=13');
        await ready();
        await opener.click();
        await segmentControls.locator('#segments-sources > summary').click();
        await segmentControls.locator('input[name=segment-recording][value="13"]:checked').waitFor();
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()), null);
        await segmentControls.locator('input[name=segment-recording][value="11"]').check();
        await close.click();
        // A transfer is staged before the editor commits it. The URL still describes
        // the Segments workspace, so observe the actual pending requests instead.
        holdAudio = gate();
        const requestEditor = () => Promise.all([page.waitForRequest('**/sample.wav'), openLooper.click()]);
        try {
            await segment.click();
            await requestEditor();
            assert.equal(await page.evaluate(() => window.Vz2Player.getState()), null);
            // Enter selects the exact note. A mouse click seeks to a pixel on the timeline.
            await sections.locator('[data-segment-id="t103"]').press('Enter');
            await requestEditor();
        } finally { holdAudio.release(); holdAudio = null; }
        const looperAtSelectedNote = () => page.waitForFunction(() => {
            const player = window.Vz2Player.getState();
            return document.body.dataset.workspace === 'segments' && player?.mode === 'looper' && player.id === '11'
                && player.phase === 'ready' && Math.abs(player.position - 8) < .1;
        });
        await looperAtSelectedNote();
        assert.equal(await sections.locator('#segments-selected-title').textContent(), 'Poznámka pro druhý výběr');
        await page.reload();
        await ready();
        await looperAtSelectedNote();
        overviewFailure = true;
        await page.goto('http://vz2-workspaces.test/index.php?v=2&workspace=overview');
        await ready();
        await page.getByText('Výpis se nepodařilo načíst.', { exact: true }).waitFor();
        overviewFailure = false;
        await overview.getByRole('button', { name: 'Zkusit znovu', exact: true }).click();
        await overview.getByText('Text z přehledu', { exact: true }).waitFor();
        assert.equal(await page.locator('#overview-retry').isVisible(), false);
        assert.deepEqual(errors, []);
        console.log('PASS: embedded workspaces, shared sidebar controls, mobile drawer at 320–767 px, catalogue selection, focus and tablet transition; Looper continues playing');
    }
    async function verifySongMapMenu() {
        page.setDefaultTimeout(8000);
        await page.setViewportSize({ width: 390, height: 844 });
        savedMaps.set('1', JSON.stringify({ schema_version: 1, sections: [{
            id: 'section-1', name: 'Intro', bars: [{ id: 'bar-1', base: 'ride', fill: null, crash: false, special: null, detail: '' }]
        }] }));
        for (const fallback of [false, true]) {
            if (fallback) await page.addInitScript(() => {
                for (const name of ['showPopover', 'hidePopover', 'togglePopover']) delete HTMLElement.prototype[name];
                const matches = Element.prototype.matches;
                Element.prototype.matches = function (selector) {
                    if (selector === ':popover-open') throw new DOMException('The string did not match the expected pattern.', 'SyntaxError');
                    return matches.call(this, selector);
                };
            });
            await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=1'); await ready();
            await page.locator('[data-mobile-panel=tablature]').click();
            await page.locator('#song-map-content .song-map-bar').waitFor();
            const toggle = page.getByRole('button', { name: 'Nabídka tabelatury', exact: true });
            const menu = page.locator('#song-map-actions-menu');
            assert.equal(await menu.evaluate(element => element.hasAttribute('data-menu-fallback')), fallback);
            assert(await menu.isHidden());
            await toggle.click();
            await menu.waitFor();
            const map = page.locator('#song-map-content .song-map');
            const oldSize = await map.evaluate(element => element.style.getPropertyValue('--song-map-icon-size'));
            await menu.getByRole('button', { name: 'Zmenšit velikost ikon' }).click();
            assert.notEqual(await map.evaluate(element => element.style.getPropertyValue('--song-map-icon-size')), oldSize);
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            await page.keyboard.press('Escape');
            await menu.waitFor({ state: 'hidden' });
            assert(await toggle.evaluate(element => element === document.activeElement));
            await toggle.click();
            await menu.waitFor();
            const bounds = await menu.boundingBox();
            await page.mouse.click(bounds.x - 8, bounds.y + bounds.height / 2);
            await menu.waitFor({ state: 'hidden' });
            assert(await page.locator('#song-map-content .song-map-bar').isVisible());
        }
        assert.deepEqual(errors, []);
        console.log('PASS: song map renders and its menu works with and without native popovers');
    }
    async function verifySectionControls() {
        page.setDefaultTimeout(8000);
        await page.goto('http://vz2-workspaces.test/index.php?v=2'); await ready();
        await page.locator('[data-desktop-panel="discussion"]').click();
        async function reloadPanel(id, api, query = {}) {
            const panel = page.locator('#' + id);
            const reload = await verifyPanelControls(panel);
            await Promise.all([
                page.waitForResponse(response => {
                    const url = new URL(response.url());
                    return response.ok() && url.pathname === `/php/ajax/vz2${api}.php`
                        && Object.entries(query).every(([key, value]) => url.searchParams.get(key) === value);
                }),
                reload.click()
            ]);
            await reload.and(page.locator(':enabled')).waitFor();
        }
        await reloadPanel('panel-recordings', '', { action: 'catalog' });
        await reloadPanel('panel-lyrics', '_content', { kind: 'lyrics_chords' });
        await reloadPanel('panel-tablature', '_content', { kind: 'song_map' });
        const map = page.locator('#song-map-content');
        const createMap = map.getByRole('button', { name: 'Edit', exact: true });
        await createMap.click();
        await map.getByRole('button', { name: 'Úprava pasáží', exact: true }).click();
        await map.getByRole('button', { name: '+ Sekce', exact: true }).click();
        await page.getByRole('textbox', { name: 'Název sekce' }).fill('Test rozpracované tabelatury');
        await page.getByRole('button', { name: 'Vytvořit sekci' }).click();
        await page.locator('#tablature-reload').click();
        await page.getByRole('button', { name: 'Zůstat', exact: true }).click();
        assert(await map.getByText('Test rozpracované tabelatury', { exact: true }).isVisible());
        await Promise.all([
            page.waitForResponse(response => response.url().includes('kind=song_map') && response.ok()),
            (async () => {
                await page.locator('#tablature-reload').click();
                await page.getByRole('button', { name: 'Zahodit změny', exact: true }).click();
            })()
        ]);
        await createMap.waitFor();
        await reloadPanel('panel-discussion', '_content', { action: 'discussion' });
        await switchTo('rehearsals');
        await page.locator('#rehearsal-timestamps .ts-list li').first().waitFor();
        await reloadPanel('panel-tablature', '_timestamps', { recording_id: '11' });
        await switchTo('ideas');
        await page.locator('#ideas-write textarea').fill('Rozepsaný nápad');
        await reloadPanel('ideas-workspace', '_content', { action: 'discussion' });
        assert.equal(await page.locator('#ideas-write textarea').inputValue(), 'Rozepsaný nápad');
        await switchTo('history');
        await reloadPanel('history-workspace', '_history');
        for (const [width, layout] of [[1440, 'desktop'], [1199, 'tablet'], [320, 'mobile']]) {
            await page.setViewportSize({ width, height: 568 });
            await page.waitForFunction(expected => document.body.dataset.layout === expected, layout);
            for (const [key, api, query] of [['segments', '', { action: 'catalog' }], ['overview', '_overview', {}]]) {
                await switchTo(key);
                const panel = page.locator(`#${key}-workspace`);
                await verifyPanelControls(panel);
                const maximize = panel.locator('.panel-fullscreen-button');
                await maximize.click();
                assert.equal(await maximize.getAttribute('aria-pressed'), 'true');
                assert(await panel.evaluate(node => {
                    const box = node.getBoundingClientRect();
                    return !document.fullscreenElement && box.top === 0 && box.left === 0 &&
                        Math.abs(box.width - innerWidth) <= 1 && Math.abs(box.height - innerHeight) <= 1;
                }));
                assert(await panel.locator(`#${key}-controls`).isVisible());
                await reloadPanel(`${key}-workspace`, api, query);
                if (key === 'segments') await page.keyboard.press('Escape');
                else await maximize.click();
                assert.equal(await maximize.getAttribute('aria-pressed'), 'false');
                const slot = page.locator(layout === 'tablet' ? `#${key}-controls-slot` : '#tool-sidebar-slot');
                assert.equal(await slot.locator(`#${key}-controls`).count(), 1);
            }
        }
        await switchTo('songs');
        for (const key of ['recordings', 'lyrics', 'tablature', 'discussion']) {
            await page.locator(`[data-mobile-panel="${key}"]`).click();
            const panel = page.locator('#panel-' + key);
            await verifyPanelControls(panel);
            if (key === 'recordings') continue; // Separate upload and management controls.
            const header = await panel.locator(':scope > .panel-header').evaluate(node => {
                const title = node.querySelector('.workspace-heading').getBoundingClientRect();
                const controls = node.querySelector('.panel-view-controls').getBoundingClientRect();
                const actions = node.querySelector('.panel-header-actions');
                const height = node.getBoundingClientRect().height;
                // The mobile collection picker can occupy its own row above the controls.
                return {height, toolbar: height - (title.bottom <= controls.top ? title.height : 0),
                    fits: !actions || actions.scrollWidth <= actions.clientWidth + 1};
            });
            assert(header.height <= 100 && header.toolbar < 65 && header.fits, JSON.stringify({key, ...header}));
        }
        assert.deepEqual(errors, []);
        console.log('PASS: refresh in all eight sections; Segments and Overview maximize on desktop, tablet and mobile');
    }
    async function verifyMouseLayout() {
        page.setDefaultTimeout(5000);
        await page.goto('http://vz2-workspaces.test/index.php?v=2&recording_id=11&view=looper');
        await ready();
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready');
        const player = page.locator('#player-shell');
        const panels = page.locator('#content-area > .panel:visible');
        const toggle = id => page.locator('[data-desktop-panel=' + id + ']');
        assert.equal(await panels.count(), 4);
        for (const [id, count] of [['discussion',3], ['tablature',2], ['lyrics',1]]) {
            await toggle(id).click();
            assert.equal(await panels.count(), count);
        }
        assert(await toggle('recordings').isDisabled());
        for (const id of ['discussion','tablature','lyrics']) await toggle(id).click();
        await page.locator('#looper-play').click();
        await page.waitForFunction(() => Vz2Player.getState().playing);
        const audio = await page.locator('#looper-audio').elementHandle();
        for (const [width, height, count] of [[1200,600,4],[1280,550,4],[1199,640,2],[1121,640,2],[1120,640,2],[1051,640,2],[1050,640,2],[768,640,2],[767,640,1],[1440,900,4]]) {
            await page.setViewportSize({ width, height });
            await page.waitForFunction(n => document.querySelectorAll('#content-area > .panel:not([hidden])').length === n, count);
            assert.equal(await page.locator('body[data-side]').count(), 0);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            assert(await audio.evaluate(node => node === document.querySelector('#looper-audio') && !node.paused));
            if (count === 2) {
                const bar = page.locator('#topbar');
                assert(await bar.evaluate(n => n.scrollWidth <= n.clientWidth + 1), 'Top bar at ' + width);
                const actions = bar.locator('#workspace-navigation button, #car-mode-menu-open, .shell-menu > summary');
                assert.equal(await actions.count(), 9);
                assert(await actions.evaluateAll(nodes => nodes.every(node => {
                    const box = node.getBoundingClientRect();
                    return box.width > 0 && box.left >= 0 && box.right <= innerWidth && node.scrollWidth <= node.clientWidth + 1;
                })), 'Navigation and both actions fit at ' + width);
            }
            if (count !== 4) continue;
            const headings = await panels.locator(':scope > .panel-header h2').evaluateAll(nodes =>
                nodes.map(n => [getComputedStyle(n).fontSize, n.scrollWidth <= n.clientWidth]));
            assert.deepEqual(headings, Array(4).fill(['12px', true]), 'Panel titles fit at ' + width);
            assert(await page.locator('#index-plays .vz2-plays-label').first().evaluate(n => n.clientWidth > 0 && n.clientWidth >= n.scrollWidth));
            for (const position of ['top', 'bottom']) {
                await player.locator('button[data-player-position=' + position + ']').click();
                const frame = await page.locator('#workspace-frame').boundingBox(), bar = await player.boundingBox();
                assert(position === 'top' ? bar.y + bar.height <= frame.y : bar.y >= frame.y + frame.height);
            }
        }
        assert.deepEqual(errors, []);
        console.log('PASS: mouse layouts, 1–4 panels, compact windows and both Looper positions');
    }
    async function verifyMobileRecordings() {
        page.setDefaultTimeout(5000);
        await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3');
        await ready();
        const filters = page.locator('#recordings-filters');
        const search = page.locator('#index-plays .vz2-plays-search');
        const panel = page.locator('#panel-recordings');
        const rows = panel.locator('#index-plays [data-item]');
        for (const [width, height] of [[480,320], [568,320], [844,390], [667,375], [740,360]]) {
            await page.setViewportSize({ width, height });
            await filters.waitFor();
            await rows.first().waitFor();
            const metrics = await panel.evaluate(panel => {
                const rect = panel.getBoundingClientRect();
                const rows = [...panel.querySelectorAll('#index-plays [data-item]')].map(n => n.getBoundingClientRect());
                const header = panel.querySelector('.panel-header');
                return {
                    first: rows[0].top, visible: rows.filter(r => r.top >= rect.top && r.bottom <= rect.bottom).length,
                    fits: header.scrollWidth <= header.clientWidth && header.scrollHeight <= header.clientHeight &&
                        panel.querySelector('.panel-body').scrollWidth <= rect.width
                };
            });
            assert(metrics.first <= 195 && metrics.visible >= 2 && metrics.fits, JSON.stringify({ width, ...metrics }));
            const text = await panel.evaluate(panel => {
                const size = selector => parseFloat(getComputedStyle(panel.querySelector(selector)).fontSize);
                return ['.panel-header h2', '.whole-recording .recording-menu-toggle', '.vz2-plays-badge', '.vz2-plays-technical'].map(size);
            });
            const compact = width <= 568;
            assert.deepEqual(text, compact ? [13, 13, 10.8, 11.475] : [13, 13, 12, 12.75]);
            assert.equal(await panel.locator('.whole-recording .vz2-local-play, .whole-recording audio').count(),0);
            assert(await page.locator('#topbar #readonly-status').isVisible());
            assert.equal(await search.isVisible(), false);
            await shot('recordings-landscape-' + width);
        }
        await filters.tap();
        await page.locator('#index-plays').locator('.search-disclosure > summary').click();
        await search.fill('pokus');
        await filters.tap();
        assert.equal(await filters.getAttribute('aria-expanded'), 'false');
        assert.equal(await search.isVisible(), false);
        assert.equal(await rows.count(), 1);
        assert(await page.locator('#rehearsal-files').getByRole('button').count() === 0);
        await panel.locator('.panel-fullscreen-button').tap();
        await filters.focus();
        await page.keyboard.press('Enter');
        assert.equal(await search.inputValue(), 'pokus');
        await page.keyboard.press('Escape');
        await page.setViewportSize({width:390,height:844});
        await filters.waitFor({state:'hidden'});
        assert(await page.locator('#workspace-notices #readonly-status').isVisible());
        if (!await search.isVisible()) await page.locator('#index-plays .search-disclosure > summary').tap();
        assert.equal(await search.inputValue(), 'pokus');
        await page.setViewportSize({width:568,height:320});
        await filters.waitFor();
        assert.equal(await filters.getAttribute('aria-expanded'), 'true');
        await search.fill('');
        const available = page.locator('#index-plays .vz2-plays-available input');
        await available.check();
        await filters.tap();
        await filters.tap();
        assert(await available.isChecked());
        assert.equal(await page.locator('#index-plays [data-view]').count(), 0);
        assert.equal(await page.locator('#recordings-browse,#recordings-manage').count(),0);
        assert.deepEqual(errors, []);
        console.log('PASS: compact landscape recordings, filters, keyboard, search and read-only state across rotation');
    }
    async function verifyTouchLayout() {
        page.setDefaultTimeout(5000);
        await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3');
        await ready();
        const panels = page.locator('#content-area > [data-panel]:visible');
        const selected = () => panels.evaluateAll(nodes => nodes.map(n => n.dataset.panel).sort());
        const choose = id => page.locator('[data-desktop-panel=' + id + ']').tap();
        async function resize(width, height, count, side = width > height || width >= 600) {
            await page.setViewportSize({ width, height });
            await page.waitForFunction(side => document.body.hasAttribute('data-side') === side, side);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const geometry = await page.evaluate(() => {
                const box = id => document.getElementById(id).getBoundingClientRect();
                const rail = box('sidebar-slot'), right = box('workspace-frame'), bar = box('player-shell');
                return {
                    fits: document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight,
                    split: rail.width > 0 && rail.right <= right.left && right.right >= innerWidth - 1 &&
                        bar.right <= right.left && bar.bottom >= innerHeight - 8 && box('topbar').right <= right.left
                };
            });
            assert(geometry.fits, 'Document fits ' + width);
            if (!count) return;
            assert.equal(geometry.split, side, 'Side layout at ' + width);
            const phone = side && height < 600;
            if (phone && width < 720) {
                await page.locator('.shell-menu > summary').tap();
                assert.equal(await page.locator('.shell-menu #workspace-navigation button:visible').count(), 6);
                await page.keyboard.press('Escape');
            } else if (phone) {
                const buttons = page.locator('.layout > #workspace-navigation button:visible');
                assert.equal(await buttons.count(), 6);
                assert(await buttons.evaluateAll(nodes => nodes.every(n =>
                    n.getBoundingClientRect().right <= document.querySelector('#sidebar-slot').getBoundingClientRect().left)));
            } else {
                assert.equal(await page.locator('#sidebar-slot #workspace-navigation button:visible').count(), side ? 6 : 0);
            }
            const slot = phone ? '#workspace-frame' : '#sidebar-slot';
            assert.equal(await page.locator(slot + ' [data-desktop-panel]:visible').count(), side ? 4 : 0);
            assert.equal(await panels.count(), count);
            const widths = await panels.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().width));
            assert(Math.max(...widths) - Math.min(...widths) <= 1);
            assert(await panels.first().evaluate((panel, count) =>
                panel.clientWidth * count >= document.querySelector('#workspace-frame').clientWidth - 32, count));
        }
        for (const [w, h, count] of [[320,568,1], [568,320,1], [390,844,1], [844,390,1], [768,1024,1],
            [1024,768,2], [820,1180,1], [1180,820,2], [1024,1366,1], [1366,1024,2], [900,650,1], [1024,599,1], [1024,600,2], [1024,768,2]]) {
            await resize(w, h, count);
            const button = panels.first().locator('.panel-fullscreen-button');
            await button.tap();
            assert.deepEqual(await panels.first().boundingBox(), { x: 0, y: 0, width: w, height: h });
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('.panel-fullscreen').count(), 0);
            assert(await button.evaluate(el => document.activeElement === el));
        }
        for (const width of [568, 844]) {
            await resize(width, 320, 1);
            await switchTo('songs');
            for (const id of ['lyrics', 'tablature', 'discussion', 'recordings']) {
                await choose(id);
                assert.deepEqual(await selected(), [id]);
                const buttons = page.locator('#workspace-frame [data-desktop-panel]:visible');
                assert.equal(await buttons.count(), 4);
                assert(await buttons.evaluateAll(nodes => nodes.every(node => {
                    const r = node.getBoundingClientRect();
                    const frame = document.querySelector('#workspace-frame').getBoundingClientRect();
                    return r.left >= frame.left && r.right <= frame.right && r.top < frame.top + 44;
                })));
            }
            await switchTo('rehearsals');
        }
        await resize(1024, 768, 2);
        await choose('lyrics');
        await resize(1024, 768, 1);
        assert.deepEqual(await selected(), ['recordings']);
        await choose('lyrics');
        await choose('discussion');
        assert.deepEqual(await selected(), ['discussion', 'lyrics']);
        await resize(768, 1024, 1);
        assert.deepEqual(await selected(), ['discussion']);
        await resize(1024, 768, 2);
        assert.deepEqual(await selected(), ['discussion', 'lyrics']);
        await page.locator('#show-mixer').tap();
        await page.setViewportSize({ width: 768, height: 1024 });
        await page.locator('#mixer-back').tap();
        await resize(1024, 768, 2);
        assert.deepEqual(await selected(), ['discussion', 'lyrics']);
        await switchTo('ideas');
        const draft = page.locator('#ideas-write textarea');
        await draft.fill('Rozepsaná sloka');
        await draft.evaluate(el => el.setSelectionRange(3, 5));
        for (const [w, h] of [[390,844], [390,320], [844,390], [768,1024]]) {
            // A soft keyboard reduces the available height without rotating the phone.
            await resize(w, h, undefined, w !== 390);
            assert.deepEqual(await draft.evaluate(el => [el.value, el.selectionStart, el.selectionEnd]), ['Rozepsaná sloka', 3, 5]);
        }
        assert.deepEqual(errors, []);
        console.log('PASS: touch panel layout, rotation, maximize, panel choices, Mixer return and draft selection');
    }
    async function verifyNotices() {
        page.setDefaultTimeout(7500);
        await page.setViewportSize({width:844,height:390});
        await page.goto('http://vz2-workspaces.test/index.php?v=2&recording_id=11&view=looper');
        await ready();
        await page.waitForFunction(() => window.Vz2Player?.getState()?.phase === 'ready');
        await page.evaluate(() => {
            document.documentElement.dataset.theme = 'dark';
            if (!Vz2Player.getState().fullscreen) document.querySelector('#player-fullscreen').click();
            Vz2Player.seek(2);
            document.querySelector('#looper-a').click();
        });
        const boxes = () => page.evaluate(() => ['player-shell','looper-panel','looper-play','looper-range',
            'looper-seek','looper-action-row'].map(id => document.getElementById(id).getBoundingClientRect().toJSON()));
        const before = await boxes();
        const warning = page.locator('#looper-boundary-warning');
        const loop = page.locator('#looper-loop');
        await loop.click();
        await warning.waitFor();
        assert.deepEqual(await boxes(), before);
        const first = await warning.evaluateHandle(node => node.getAnimations()[0]);
        assert.equal(await first.evaluate(animation => animation.effect.getTiming().iterations), 2);
        await loop.click();
        assert(await first.evaluate(animation => animation === document.querySelector('#looper-boundary-warning').getAnimations()[0]));
        await warning.locator('.message-close').press('Enter');
        await loop.click();
        assert(await warning.isHidden());
        assert.deepEqual(await page.evaluate(() => Vz2Player.getState().range), {start:2000,end:null});
        await page.click('#looper-clear');
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.click('#looper-a');
        await loop.click();
        assert(await warning.isVisible());
        assert.equal(await warning.evaluate(node => node.getAnimations().length), 0);
        await page.evaluate(() => Vz2Player.seek(12));
        await page.click('#looper-b');
        assert(await warning.isHidden());
        const long = 'Přístup byl zamítnut. ' + 'Zkontrolujte oprávnění k této nahrávce. '.repeat(15);
        const notify = (text,level) => page.evaluate(([value,kind]) => {
            Vz2Notices.show(document.getElementById('looper-error'), value, kind, document.getElementById('looper-panel'));
        }, [text,level]);
        const host = page.locator('#looper-error');
        for (const [width,height,theme] of [[844,390,'dark'],[320,568,'light'],[1024,768,'dark']]) {
            await page.setViewportSize({width,height});
            await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
            await page.waitForTimeout(200);
            const stable = await boxes();
            await notify(long,'error');
            await notify(long,'error');
            assert.equal(await host.locator('[role=status]').count(),1);
            await host.locator('.message-more').press('Enter');
            assert.equal(await host.locator('.message-more').getAttribute('aria-expanded'),'true');
            assert.deepEqual(await boxes(),stable);
            await page.keyboard.press('Escape');
            assert.equal(await host.locator('.message-more').getAttribute('aria-expanded'),'false');
            await page.click('#looper-play');
            await page.waitForFunction(() => Vz2Player.getState().playing);
            await page.click('#looper-play');
            await host.locator('.message-close').click();
            assert(await host.isHidden());
            assert.deepEqual(await boxes(),stable);
            await notify('');
        }
        await page.mouse.move(0,0);
        await notify('Uloženo.', 'success');
        await host.waitFor();
        await host.waitFor({state:'hidden'});
        assert.deepEqual(errors, []);
        console.log('PASS G06: bounds, deduplication, dismissal, recovery, motion, keyboard, detail, playback and expiry');
    }
    async function verifyLoopAdjustment() {
        page.setDefaultTimeout(7500);
        const base = 'http://vz2-workspaces.test/index.php?v=2&recording_id=11&view=looper';
        const range = () => page.evaluate(() => Vz2Player.getState().range);
        const loop = page.locator('#looper-loop');
        const adjust = (edge, direction) => page.locator(`#looper-range [data-edge="${edge}"][data-direction="${direction}"]`);
        const earlier = adjust('start', -1), later = adjust('start', 1);
        const shorten = adjust('end', -1), extend = adjust('end', 1);
        const mark = (seconds, edge) => page.evaluate(([seconds, edge]) => {
            Vz2Player.seek(seconds);
            document.getElementById('looper-' + edge).click();
        }, [seconds, edge]);
        await page.goto(base);
        await ready();
        await page.waitForFunction(() => window.Vz2Player?.getState()?.phase === 'ready');
        assert.equal(await page.locator('#looper-range [data-edge]:disabled').count(), 4);
        await loop.click();
        assert(await page.locator('#looper-audio').evaluate(a => a.loop));
        await loop.click();
        await mark(.05, 'b');
        assert.deepEqual(await range(), {start:0,end:50});
        assert(await earlier.isDisabled() && later.isDisabled() && shorten.isDisabled());
        await extend.press('Enter');
        assert.deepEqual(await range(), {start:0,end:100});
        await page.click('#looper-clear');
        await mark(1, 'a');
        assert(await shorten.isDisabled() && extend.isDisabled());
        await later.click();
        assert.deepEqual(await range(), {start:1050,end:null});
        await mark(180, 'b');
        assert(await extend.isDisabled());
        await mark(12, 'b');
        await page.click('#looper-view-wave');
        await page.locator('#looper-wave').waitFor();
        await loop.click();
        await shorten.click();
        assert.deepEqual(await range(), {start:1050,end:11950});
        assert(await page.locator('#looper-audio').evaluate(a => a.paused));
        await page.click('#looper-play');
        await page.waitForFunction(() => Vz2TimestampPlayback.state()?.repeat);
        const audio = await page.locator('#looper-audio').elementHandle();
        await audio.evaluate(a => {
            window.loopState = Vz2TimestampPlayback.state();
            a.addEventListener('pause', () => a.dataset.paused = 'yes', {once:true});
        });
        const edge = page.locator('#looper-wave-markers .looper-draft-edge').first();
        const old = await edge.evaluate(n => n.style.left);
        await earlier.click();
        assert.notEqual(await edge.evaluate(n => n.style.left), old);
        await page.click('#looper-zoom-in');
        await extend.click();
        assert.deepEqual(await range(), {start:1000,end:12000});
        const link = await page.evaluate(() => {
            const item = Vz2Player.shareOptions().find(choice => choice.target.target === 'loop');
            return Vz2Share.encode(item.target,true);
        });
        await later.hover();
        const box = await later.boundingBox();
        await page.mouse.move(box.x + box.width/2, box.y + box.height/2);
        await page.mouse.down();
        await page.waitForFunction(() => Vz2Player.getState().range.start >= 1150);
        await page.mouse.up();
        const held = await range();
        await page.waitForTimeout(300);
        assert.deepEqual(await range(), held);
        assert(await audio.evaluate(a => a === document.querySelector('#looper-audio') && !a.paused && !a.dataset.paused &&
            window.loopState === Vz2TimestampPlayback.state() && loopState.item.start_ms === Vz2Player.getState().range.start));
        await loop.click();
        assert.deepEqual(await range(), held);
        await page.goto(link);
        await ready();
        await page.waitForFunction(() => window.Vz2Player?.getState()?.range?.end === 12000);
        assert.deepEqual(await range(), {start:1000,end:12000});
        assert.equal(await loop.getAttribute('aria-pressed'), 'true');
        await page.click('#looper-clear');
        assert.equal(await range(), null);
        assert.equal(await loop.getAttribute('aria-pressed'), 'false');
        const saved = page.locator('#looper-timestamps .ts-song_start').getByRole('button', { name:'Smyčka' });
        if (!await saved.isVisible()) await page.click('#player-shell button[aria-controls="looper-timestamps"]');
        await saved.click();
        await page.waitForFunction(() => window.Vz2TimestampPlayback.state()?.repeat);
        const marker = await page.evaluateHandle(() => Vz2TimestampPlayback.state().item);
        const start = await marker.evaluate(item => item.start_ms);
        await later.click();
        assert.equal(await marker.evaluate(item => item.start_ms), start);
        assert(await marker.evaluate(item => {
            const state = Vz2TimestampPlayback.state();
            return state.repeat && state.item !== item && state.item.sharedRange &&
                state.item.start_ms === item.start_ms + 50 && state.item.end_ms === item.end_ms;
        }));
        assert.deepEqual(errors, []);
        console.log('PASS: loop limits, keyboard, mouse, hold, waveform, zoom, active audio and shared loop');
    }
    async function verifyMobileLooper() {
        page.setDefaultTimeout(8000);
        const player = page.locator('#player-shell'), collapse = player.locator('#player-collapse');
        const body = player.locator('#player-body'), timestamps = player.locator('#looper-timestamps');
        const toggle = player.locator('button[aria-controls="looper-timestamps"]');
        const dockedBelowContent = () => page.waitForFunction(() => {
            const player = document.querySelector('#player-shell').getBoundingClientRect();
            const frame = document.querySelector('#workspace-frame').getBoundingClientRect();
            return player.top >= frame.bottom && player.bottom >= innerHeight - 8 && player.bottom <= innerHeight
                && document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight;
        });
        await page.goto('http://vz2-workspaces.test/index.php?v=2'); await ready();
        await dockedBelowContent();
        await page.goto('http://vz2-workspaces.test/index.php?v=2&recording_id=11&view=looper'); await ready();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        await page.evaluate(() => {
            Vz2Player.seek(2);
            document.querySelector('#looper-a').click();
            Vz2Player.seek(42);
            document.querySelector('#looper-b').click();
            Vz2Player.seek(4);
            document.querySelector('#looper-loop').click();
        });
        await player.locator('[data-edge=start][data-direction="1"]').tap();
        await player.locator('[data-edge=end][data-direction="-1"]').tap();
        const range = await page.evaluate(() => Vz2Player.getState().range);
        assert.deepEqual(range, { start:2025, end:41975 });
        await player.locator('#looper-play').click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.playing);
        const audio = await page.locator('#looper-audio').elementHandle();
        const requests = audioRequests;
        await audio.evaluate(node => node.addEventListener('pause', () => node.dataset.interrupted = 'true'));
        for (const [width, height] of [[390, 844], [320, 568], [740, 390], [767, 320], [768, 600], [1199, 650]]) {
            await page.setViewportSize({ width, height });
            if (width > height) {
                await page.locator('body[data-side] #player-shell.player-fullscreen').waitFor();
                assert.deepEqual(await player.boundingBox(), { x: 0, y: 0, width, height });
                assert(await timestamps.isVisible());
                await player.locator('#player-fullscreen').tap();
                const bar = await player.boundingBox(), frame = await page.locator('#workspace-frame').boundingBox();
                assert(bar.x + bar.width <= frame.x && bar.y + bar.height >= height - 8);
                assert.equal(await body.isVisible(), false);
                assert(await collapse.evaluate(el => document.activeElement === el));
                if (width === 740) {
                    const panel = page.locator('#panel-recordings');
                    await panel.locator('.panel-fullscreen-button').tap();
                    await page.evaluate(() => Vz2Player.openTimestamps());
                    await page.locator('#player-shell.player-fullscreen').waitFor();
                    await page.locator('#player-fullscreen').tap();
                    assert.deepEqual(await panel.boundingBox(), { x: 0, y: 0, width, height });
                    await page.keyboard.press('Escape');
                }
                await collapse.tap();
                assert.deepEqual(await player.boundingBox(), { x: 0, y: 0, width, height });
                assert.deepEqual(await page.evaluate(() => Vz2Player.getState().range), range);
                assert.equal(await player.locator('#looper-loop').getAttribute('aria-pressed'), 'true');
                assert(await audio.evaluate(node => node === document.querySelector('#looper-audio') &&
                    !node.paused && !node.dataset.interrupted && node.currentTime >= 4));
                assert.equal(audioRequests, requests);
                continue;
            }
            await dockedBelowContent();
            await collapse.click();
            assert.equal(await body.isVisible(), false);
            assert.equal(await collapse.locator('.ti-chevron-down').evaluate(icon => getComputedStyle(icon).rotate), '180deg');
            const collapsed = await player.boundingBox();
            await collapse.click();
            assert(await body.isVisible());
            assert.equal(await collapse.locator('.ti-chevron-up').evaluate(icon => getComputedStyle(icon).rotate), '180deg');
            const expanded = await player.boundingBox();
            assert(expanded.y < collapsed.y);
            assert(Math.abs(expanded.y + expanded.height - collapsed.y - collapsed.height) <= 1);
            await player.locator('#looper-view-wave').click();
            assert(await player.locator('#looper-wave').isVisible());
            await toggle.click();
            await page.waitForFunction(() => {
                const bounds = selector => document.querySelector(selector).getBoundingClientRect();
                const drawer = bounds('#looper-timestamps'), bar = bounds('#player-shell');
                const hit = document.elementFromPoint(drawer.left + 4, drawer.top + drawer.height / 2);
                return drawer.top >= bounds('#topbar').bottom && drawer.height > 60 && drawer.bottom <= bar.top
                    && bar.top - drawer.bottom <= 8 && hit?.closest('#looper-timestamps');
            });
            await timestamps.locator('.ts-song_start').waitFor();
            if (width === 390) {
                await player.locator('#looper-action-row').getByRole('button', { name: 'poznámka', exact: true }).click();
                const editor = timestamps.locator('.vz2-annotation-editor');
                await editor.locator('[name=label]').waitFor();
                await editor.locator('.annotation-close').click();
            }
            await player.locator('#looper-options summary').click();
            const menu = player.locator('#looper-menu');
            assert(await menu.evaluate(node => {
                const box = node.getBoundingClientRect(), anchor = node.previousElementSibling.getBoundingClientRect();
                const topbar = document.getElementById('topbar').getBoundingClientRect();
                return box.bottom < anchor.top && box.top >= topbar.bottom
                    && node.contains(document.elementFromPoint(box.left + 8, box.top + 8));
            }), 'The Looper menu opens above its toggle and stays usable over the timestamp drawer');
            await player.locator('#looper-options summary').click();
            await page.keyboard.press('Escape');
            assert.equal(await timestamps.isVisible(), false);
            assert(await audio.evaluate(node => node === document.getElementById('looper-audio') && !node.paused && node.currentTime > 0));
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await dockedBelowContent();
        await player.locator('#player-fullscreen').click();
        assert.deepEqual(await player.boundingBox(), { x: 0, y: 0, ...page.viewportSize() });
        assert(await timestamps.isVisible());
        await player.locator('#player-fullscreen').click();
        await dockedBelowContent();
        // Ordinary navigation keeps the current editor state (12C).
        await switchTo('history');
        assert(await body.isVisible());
        await collapse.tap();
        assert.equal(await body.isVisible(), false);
        assert(await audio.evaluate(node => node === document.getElementById('looper-audio') && !node.paused));
        assert.deepEqual(errors, []);
        console.log('PASS: portrait drawer and side Looper across rotations with active A/B loop; timestamps, editor, menu, fullscreen and continuous audio');
    }
    async function verifyLinkedSegments() {
        page.setDefaultTimeout(8000);
        const [later, first] = links;
        recordings[0].timestamps = [first, later].flatMap((link, index) => {
            const startId = 111 + index * 2;
            link.start_timestamp_id = startId;
            return [
                { ...timestampRows[0], id: startId, song_collection_id: link.song_collection_id, time_ms: link.start_ms, body: link.start_body },
                { ...timestampRows[1], id: startId + 1, paired_timestamp_id: startId, time_ms: link.end_ms }
            ];
        });
        await page.setViewportSize({ width: 320, height: 720 });
        await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=1'); await ready();
        const group = page.locator('.linked-recordings');
        const cards = group.locator('.linked-recording-card');
        assert(await group.getByRole('heading', { name: 'Úseky ze zkoušek', exact: true }).isVisible());
        assert.deepEqual(await cards.locator('.recording-title').allTextContents(), ['Úsek 00:05–00:10', 'Úsek 00:15–00:20']);
        await cards.first().locator('.recording-toggle').click();
        const source = cards.first().getByRole('button', { name: 'Najít ve zkoušce', exact: true });
        assert.equal(await cards.getByRole('button', { name: 'Otevřít v úsecích', exact: true }).count(), 0);
        await source.click();
        await page.waitForFunction(() => document.body.dataset.workspace === 'rehearsals');
        assert.equal(await page.locator('#recording-11 .recording-toggle').getAttribute('aria-expanded'), 'true');
        await page.goBack();
        await cards.first().getByRole('button', { name: 'Otevřít v editoru', exact: true }).click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready' && Math.abs(window.Vz2Player.getState().position - 5) < .1);
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Nová skladba');
        await page.locator('#looper-play').click();
        const audio = await page.locator('#looper-audio').elementHandle();
        const assertSelection = async (id, name, range) => {
            await page.locator(`#segments-panel [data-segment-id="t${id}"][aria-pressed=true]`).waitFor();
            assert.equal(await page.locator('#segments-selected-title').textContent(), name);
            assert.equal(await page.locator('#segments-selected-time').textContent(), range);
            assert.equal(await page.locator('body').getAttribute('data-workspace'), 'segments');
        };
        await page.getByRole('button', { name: 'Porovnat úseky', exact: true }).click();
        await page.locator('#segments-panel [data-segment-id="recording"][aria-pressed=true]').waitFor();
        await page.locator(`#segments-panel [data-segment-id="t${later.start_timestamp_id}"]`).click();
        await assertSelection(later.start_timestamp_id, 'Další pokus', '00:15 – 00:20');
        assert(await audio.evaluate(node => node === document.getElementById('looper-audio') && !node.paused && node.currentTime < 15));
        await page.locator('#sidebar-open').click();
        await waitForMobileDrawer();
        await page.locator('#segments-tab-settings').click();
        await page.locator('#segments-tab-recordings').click();
        await page.locator('#segments-recordings input[value="14"]').check();
        await page.locator('#sidebar-close').click();
        await page.goBack();
        await page.locator('#player-collapse').click();
        await page.getByRole('button', { name: 'Porovnat úseky', exact: true }).click();
        await page.locator('#segments-panel [data-segment-id="recording"][aria-pressed=true]').waitFor();
        assert.equal(await page.locator('#segments-panel .segment-recording').count(), 2);
        await page.reload(); await ready();
        await page.locator('#segments-panel [data-segment-id="recording"][aria-pressed=true]').waitFor();
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Nová skladba');
        assert.deepEqual(errors, []);
        console.log('PASS: linked rehearsal segment labels, adjacent links, exact selection on cold and warm routes, reload and background audio');
    }
    async function verifyRehearsalClips() {
        page.setDefaultTimeout(8000);
        recordings[2].duration_ms = null;
        recordings.push({ ...recordings[2], id: 15, collection_id: 2, title: 'Samostatný soubor druhého pokusu', duration_ms: 180000,
            files: [{ ...file(5), title: 'druhý-pokus', original_name: 'druhý-pokus.wav' }] });
        links.push({ ...links[0], id: 4, song_collection_id: 2, clip_recording_id: 15, start_timestamp_id: 115 });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3'); await ready();
        const group = page.locator('.linked-recordings');
        assert(await group.getByRole('heading', { name: 'Výstřižky ze zkoušky (samostatný soubor)', exact: true }).isVisible());
        assert.deepEqual(await group.locator('.linked-interval-note').allTextContents(), ['Domácí nahrávka', 'Další pokus']);
        const cards = group.locator('.linked-recording-card');
        const assertFullClip = async (id, range) => {
            await page.getByRole('region', { name: 'Vybraný úsek', exact: true }).waitFor();
            assert.equal(await page.locator('#segments-selected-title').textContent(), 'Celá nahrávka');
            assert.equal(await page.locator('#segments-selected-time').textContent(), range);
            assert.match(await page.locator('#segments-open').getAttribute('href'), new RegExp(`recording_id=${id}.*time_ms=0`));
            assert.equal(await page.locator('body').getAttribute('data-workspace'), 'segments');
        };
        const detached = cards.first();
        await detached.locator('.recording-toggle').click();
        await detached.getByRole('button', { name: 'Otevřít v editoru', exact: true }).click();
        await page.getByRole('button', { name: 'Porovnat úseky', exact: true }).click();
        await assertFullClip(13, 'Délka neznámá');
        await page.goBack();
        const paired = cards.last();
        await paired.locator('.recording-toggle').click();
        await page.waitForFunction(() => {
            const audio = [...document.querySelectorAll('.linked-recording-card audio')].at(-1);
            return audio?.readyState >= 1 && audio.currentTime < .1;
        });
        assert.equal(await paired.locator('.vz2-audio-transport input').getAttribute('max'), '180');
        await paired.getByRole('button', { name: 'Otevřít v editoru', exact: true }).click();
        await page.waitForFunction(() => {
            const player = window.Vz2Player.getState();
            return player?.id === '15' && player.phase === 'ready' && player.position < .1;
        });
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 8. října');
        await page.getByRole('button', { name: 'Porovnat úseky', exact: true }).click();
        await assertFullClip(15, '00:00 – 03:00');
        const baseline = page.locator('#segments-panel [data-recording-id="15"][data-segment-id="recording"][aria-pressed=true]');
        await baseline.waitFor();
        await page.reload(); await ready();
        await assertFullClip(15, '00:00 – 03:00');
        await baseline.waitFor();
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 8. října');
        assert.deepEqual(errors, []);
        console.log('PASS: rehearsal clips show their captions and open the whole standalone file in Looper and Segments');
    }
    async function verifyRehearsalTimestamps() {
        page.setDefaultTimeout(8000);
        const [start, end] = timestampRows.map(row => ({ ...row, can_edit: true, can_delete: true }));
        timestampFixtures.set(11, { entries: [start, end,
            { ...start, id: 103, kind: 'passage', body: 'Sloka zkoušky', time_ms: 1250, end_time_ms: 1500, parent_timestamp_id: 101, passage_type: 'verse' },
            { ...start, id: 104, kind: 'song_end', body: 'Nespárovaný konec zkoušky', time_ms: 3000 }] });
        timestampFixtures.set(12, { entries: [], canCreate: false });
        recordings[3].files[0] = { ...recordings[3].files[0], url: null, state: 'deleted' };
        recordings[3].audio_state = 'deleted';
        timestampFixtures.set(14, { entries: [{ ...start, id: 105, kind: 'note', body: 'Poznámka po smazání audia', time_ms: 4000 }] });
        const mediaRequests = [];
        page.on('request', request => {
            if (['/sample.wav', '/php/ajax/vz2_peaks.php'].includes(new URL(request.url()).pathname)) mediaRequests.push(request.url());
        });
        await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3'); await ready();
        const panel = page.getByRole('region', { name: 'Časové značky', exact: true });
        const groups = panel.locator('.vz2-timestamps');
        assert.equal(await groups.count(), 3);
        assert.equal(await groups.locator('.ts-heading').first().textContent(), 'zkouška.wav');
        await groups.first().getByText('Sloka zkoušky', { exact: false }).waitFor();
        await groups.first().getByText('Nespárovaný konec zkoušky', { exact: false }).waitFor();
        await groups.last().getByText('Poznámka po smazání audia', { exact: true }).waitFor();
        assert.equal(await groups.first().locator('.ts-song_start .ts-time').textContent(), '00:01 – 00:02');
        assert.match(await groups.first().locator('.ts-song_start p').evaluate(node => node.firstChild.textContent), /· 00:01$/);
        assert(!/délka/.test(await groups.first().locator('.ts-song_start p').textContent()));
        assert.equal(await panel.locator('button[data-playback], audio, video').count(), 0);
        await groups.nth(1).getByText('Zatím žádné časové značky.', { exact: true }).waitFor();
        const edit = group => group.getByRole('button', { name: 'Edit', exact: true });
        assert.deepEqual(await groups.getByRole('button').allTextContents(), ['Edit', 'Edit', 'Edit']);
        assert(await edit(groups.nth(1)).isDisabled());
        assert.deepEqual(mediaRequests, []);
        await page.setViewportSize({ width: 320, height: 720 });
        await page.getByRole('button', { name: 'Časové značky', exact: true }).click();
        assert(await panel.locator('.panel-body').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
        const maximize = panel.locator('.panel-fullscreen-button');
        await maximize.click();
        await edit(groups.last()).click();
        const drawer = page.locator('#looper-timestamps.ts-drawer-open');
        await drawer.getByText('Poznámka po smazání audia', { exact: true }).waitFor();
        assert.equal(await maximize.getAttribute('aria-pressed'), 'false');
        assert.equal(await page.evaluate(() => Vz2Player.getState()?.id), '14');
        assert.equal(await page.locator('#looper-audio').count(), 0);
        await page.locator('#looper-action-row').getByRole('button', { name: 'poznámka', exact: true }).click();
        const editor = page.getByRole('dialog', { name: 'Nová poznámka', exact: true });
        assert.equal(await editor.locator('.annotation-player, audio, video').count(), 0);
        await editor.locator('[data-edit-time="start"]').click();
        await editor.locator('[name=start]').fill('00:06');
        await editor.getByRole('textbox', { name: 'Text poznámky' }).fill('Přidáno ručně bez audia');
        await editor.getByRole('button', { name: 'Uložit poznámku', exact: true }).click();
        await editor.getByText('✓ Uloženo · Nová značka', { exact: true }).waitFor();
        await editor.getByRole('button', { name: 'Zavřít editor' }).click();
        const added = groups.last().locator('li').filter({ hasText: 'Přidáno ručně bez audia' });
        await added.waitFor();
        assert.equal(await added.locator('.ts-time').textContent(), '00:06');
        await page.keyboard.press('Escape');
        timestampFixtures.get(12).canCreate = true;
        await panel.locator('#tablature-reload').click();
        await edit(groups.nth(1)).click();
        await drawer.getByText('Zatím žádné časové značky.', { exact: true }).waitFor();
        assert.deepEqual(await page.evaluate(() => {
            const player = Vz2Player.getState(); return [player.mode, player.id, player.phase];
        }), ['looper', '12', 'archived']);
        await page.keyboard.press('Escape');
        assert.deepEqual(mediaRequests, []);

        await page.evaluate(() => window.Vz2App.openRecording(11, 20000));
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        await page.locator('#looper-play').click();
        await page.waitForFunction(() => {
            const audio = document.getElementById('looper-audio');
            return audio && !audio.paused && audio.currentTime >= 19.9;
        });
        const media = await page.locator('#looper-audio').elementHandle();
        await page.getByRole('button', { name: 'Časové značky', exact: true }).click();
        await page.locator('#player-collapse').click();
        const beforeEdit = await media.evaluate(audio => audio.currentTime);
        await edit(groups.first()).click();
        await drawer.waitFor();
        const playback = await media.evaluate(audio => ({ same: audio === document.getElementById('looper-audio'), paused: audio.paused, position: audio.currentTime }));
        assert(playback.same && !playback.paused && playback.position >= beforeEdit - .1, JSON.stringify({ beforeEdit, playback }));
        await drawer.locator('.ts-song_start').getByRole('button', { name: 'Upravit', exact: true }).click();
        const editTake = page.getByRole('dialog', { name: 'Upravit úsek', exact: true });
        await editTake.waitFor();
        assert.equal(await editTake.locator('.annotation-player').count(), 0);
        await editTake.getByRole('button', { name: 'Zavřít editor' }).click();
        await editTake.waitFor({ state: 'detached' });
        assert(await media.evaluate(audio => audio === document.getElementById('looper-audio') && !audio.paused));
        await page.keyboard.press('Escape');
        await drawer.waitFor({ state: 'hidden' });
        await switchTo('songs');
        assert.equal(await page.locator('#rehearsal-timestamps .vz2-timestamps').count(), 0);
        assert.equal(await page.locator('#panel-tablature h2').textContent(), 'Tabelatura');
        assert.deepEqual(errors, []);
        console.log('PASS: audio-free rehearsal preview, only Edit per recording, active Looper handoff without seeking, and manual editing in Looper');
    }
    try {
        if (process.argv.includes('--listen')) {
            page.setDefaultTimeout(7500);
            await verifyListen();
            await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=1');
            await ready();
            for (const [play, recording, duration] of [[1,11,5],[2,13,180]]) {
                const row = page.locator('#index-plays [data-item="play:'+play+'"]');
                await row.locator('[aria-label="Akce nahrávky"]').click();
                await row.getByRole('button',{name:'Rychlý poslech',exact:true}).click();
                await page.waitForFunction(()=>Vz2CarMode.getState()?.phase==='ready');
                assert.deepEqual(await page.evaluate(()=>{
                    const state=Vz2CarMode.getState();
                    return [state.item.recording_id,state.duration,state.position,Vz2Player.getState()];
                }),[recording,duration,0,null]);
                if (play===1) assert.match(await page.textContent('#car-caption'),/Začátek skladby/);
                const caption = await page.textContent('#car-caption');
                await page.click('#car-share');
                const dialog = page.locator('#vz2-share-dialog');
                await dialog.getByRole('button',{name:play===1?'Úsek':'Výstřižek',exact:true}).click();
                const link = new URL(await dialog.locator('input').inputValue());
                assert.equal(link.searchParams.get('play_id'),String(play));
                assert.equal(link.searchParams.get('source'),play===1?'original':'clip');
                await dialog.getByText('Zavřít',{exact:true}).click();
                await page.click('#car-close');
                assert(await row.isVisible());
                await page.goto(link.href);
                await page.waitForFunction(()=>window.Vz2CarMode?.getState()?.phase==='ready');
                assert.equal(await page.textContent('#car-caption'),caption);
                assert.deepEqual(await page.evaluate(()=>{
                    const state=Vz2CarMode.getState();
                    return [state.item.recording_id,state.duration,state.position,state.playing];
                }),[recording,duration,0,false]);
                await page.click('#car-close');
                await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=1');
                await ready();
                await row.waitFor();
                assert(await row.isVisible());
            }
            assert.deepEqual(errors,[]);
            console.log('PASS: segment and clip from recording actions');
            return;
        }
        if (process.argv.includes('--notices')) { await verifyNotices(); return; }
        if (process.argv.includes('--loop-adjust')) { await verifyLoopAdjustment(); return; }
        if (mobileScroll) { await verifyMobileScroll(); return; }
        if (mobileLooper) { await verifyMobileLooper(); return; }
        if (matrixLayout) {
            page.setDefaultTimeout(9000);
            for (let i=0;i<32;i++) {
                matrix.songs.push({id:100+i,title:'Nová dlouhá skladba '+i});
                matrix.rehearsals.push({id:200+i,title:'Zkouška '+i+'. října'});
            }
            await page.goto('http://vz2-workspaces.test/index.php?v=2&workspace=history');
            await ready();
            await page.locator('#history-matrix table').waitFor();
            const swap = page.locator('.panel-view-controls #history-orientation');
            const full = page.locator('#history-workspace .panel-fullscreen-button');
            for (const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[844,390],[667,375],[568,320],[480,320]]) {
                await page.setViewportSize({width,height});
                await page.waitForFunction(w => document.documentElement.clientWidth === w,width);
                if (width < height && width < 600) {
                    await page.locator('#sidebar-open').click();
                    await waitForMobileDrawer();
                }
                const filters = page.locator('#history-sidebar-slot .history-filter-menu');
                await filters.waitFor();
                await shot('matrix-'+width);
                const geometry = await filters.evaluate(el => {
                    const [left,right] = [...el.querySelectorAll('section')].map(n=>n.getBoundingClientRect());
                    const side = document.querySelector('#sidebar-slot');
                    return {fits:left.x>=0 && left.right<=right.left && left.y===right.y && right.right<=side.getBoundingClientRect().right+1,
                        scroll:side.scrollHeight-side.clientHeight,overflow:el.scrollWidth-el.clientWidth,
                        height:el.querySelector('.history-filter-list').clientHeight};
                });
                assert(geometry.fits && geometry.overflow<=1 && geometry.height>=60,JSON.stringify({width,geometry}));
                if (width < height && width < 600) await page.locator('#sidebar-close').click();
                assert.equal(await page.locator('#history-orientation').count(),1);
                await swap.tap();
                assert.equal(await page.locator('.history-axis').textContent(),'Skladba');
                await full.tap();
                await swap.tap();
                assert.equal(await page.locator('.history-axis').textContent(),'Zkouška');
                if (width <= 767) {
                    assert(await page.locator('#history-filter > summary svg').isVisible());
                    assert(await page.locator('#history-controls .history-check svg').isVisible());
                }
                await page.locator('#history-filter > summary').tap();
                const menu = page.locator('#history-controls-slot .history-filter-menu');
                const bounds = await menu.boundingBox();
                await shot('matrix-full-'+width);
                assert(bounds.x>=0 && bounds.x+bounds.width<=width && bounds.y+bounds.height<=height,
                    JSON.stringify({width,height,bounds}));
                await page.locator('#history-song-filter-close').tap();
                await full.tap();
            }
            assert.deepEqual(errors,[]);
            console.log('PASS matrix layout and fullscreen axes on 8 touch viewports');
            return;
        }
        if (mobileRecordings) { await verifyMobileRecordings(); return; }
        if (touchLayout) { await verifyTouchLayout(); return; }
        if (process.argv.includes('--desktop-panels')) { await verifyMouseLayout(); return; }
        if (process.argv.includes('--dialog-focus')) {
            page.setDefaultTimeout(5000);
            await page.setViewportSize({width:1440, height:900});
            await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3');
            await ready();
            await page.locator('#recording-11 .recording-toggle[aria-expanded=false]').click();
            await page.locator('#recording-11 .recording-menu-toggle').click();
            const action = page.locator('#recording-actions-11 [data-card-help]');
            const helpDialog = page.locator('#card-help-dialog');
            for (const theme of ['light', 'dark']) {
                await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
                await action.press('Enter');
                await helpDialog.waitFor();
                assert(await helpDialog.evaluate(d => d.contains(document.activeElement)
                    && d.scrollWidth <= d.clientWidth + 1));
                await page.keyboard.press('Escape');
                await helpDialog.waitFor({state:'hidden'});
                assert(await action.evaluate(n => n === document.activeElement));
            }
            assert.deepEqual(errors, []);
            console.log('PASS: nested help dialog, Escape and keyboard focus in both themes');
            return;
        }
        if (process.argv.includes('--card-help')) {
            page.setDefaultTimeout(8000);
            await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3');
            await ready();
            const dialog = page.locator('#card-help-dialog');
            const title = () => dialog.locator('h2').textContent();
            const openMain = async () => {
                await page.locator('.shell-menu > summary').click();
                await page.locator('.shell-menu button[data-card-help]').click();
            };
            const go = name => dialog.getByRole('button', { name, exact: true }).click();
            const intro = help.cards.intro.title;
            const expectClose = async () => dialog.waitFor({ state: 'hidden' });
            await openMain();
            assert.equal(await title(), intro);
            assert.equal(await dialog.locator('[data-play-source]').count(), 2);
            assert.notEqual(...await dialog.locator('[data-play-source]').evaluateAll(nodes => nodes.map(n => getComputedStyle(n).color)));
            await go('Jak stáhnout?');
            assert.equal(await title(), help.cards.offline_download.title);
            await go('Co se stahuje?');
            assert.equal(await title(), help.cards.offline_full_recording.title);
            await go('Zpět');
            assert.equal(await title(), help.cards.offline_download.title);
            await dialog.getByRole('button', { name: 'Zavřít nápovědu' }).click();
            await expectClose();
            assert.equal(await page.locator('.shell-menu > summary').evaluate(n => n === document.activeElement), true);
            await openMain();
            assert.equal(await title(), help.cards.offline_download.title);
            await page.keyboard.press('Escape');
            await expectClose();
            await page.reload();
            await ready();
            await openMain();
            assert.equal(await title(), help.cards.offline_download.title);
            await go('Zpět');
            assert.equal(await title(), intro);
            await page.keyboard.press('Escape');
            await page.evaluate(() => sessionStorage.setItem('vz2:card-help:v1', '["intro","missing"]'));
            await openMain();
            assert.equal(await title(), intro);
            await go('Další funkce');
            await go('Úvod');
            assert.equal(await title(), intro);
            assert(await dialog.getByRole('button', { name: 'Zpět', exact: true }).isDisabled());
            await page.keyboard.press('Escape');

            for (const [width, height] of [[1440, 900], [800, 700], [320, 480], [320, 260]]) {
                await page.setViewportSize({ width, height });
                await openMain();
                await go('Další funkce');
                await go('Poslech a procvičování');
                await go('Vícestopé nahrávky');
                const bounds = await dialog.evaluate(n => {
                    const { x, y, width, height } = n.getBoundingClientRect();
                    const navigation = n.querySelector('.card-help-navigation');
                    const buttons = [...navigation.querySelectorAll('.card-help-next')].map(b => {
                        const r = b.getBoundingClientRect();
                        const arrow = b.querySelector('.ti-chevron-right').getBoundingClientRect();
                        return { y: r.top, w: r.width, h: r.height, overflow: b.scrollWidth > b.clientWidth,
                            arrow: arrow.width > 0 && arrow.right <= r.right && arrow.left >= r.left };
                    });
                    return { x, y, width, height, buttons, divider: getComputedStyle(navigation).borderTopWidth, overflow: n.scrollWidth > n.clientWidth };
                });
                assert(bounds.x >= 0 && bounds.y >= 0 && bounds.y + bounds.height <= height && bounds.x + bounds.width <= width);
                assert(Math.abs(bounds.x - (width - bounds.width) / 2) <= 1 && Math.abs(bounds.y - (height - bounds.height) / 2) <= 1);
                assert.equal(bounds.width, width >= 440 ? 440 : width - 24);
                assert.equal(bounds.overflow, false);
                assert.equal(bounds.buttons.length, 3);
                assert.equal(bounds.divider, '1px');
                assert.equal(await dialog.locator('.card-help-next-label').textContent(), 'POKRAČUJ NA');
                for (const b of bounds.buttons) assert(b.arrow && !b.overflow && b.y === bounds.buttons[0].y && b.h === bounds.buttons[0].h && Math.abs(b.w - bounds.buttons[0].w) < 1);
                await go('Úvod');
                await page.keyboard.press('Escape');
            }
            await page.setViewportSize({ width: 320, height: 600 });
            await page.locator('#player-help').click();
            assert.equal(await title(), help.cards.recordings_player.title);
            await page.keyboard.press('Escape');
            // Traverse the actual graph using only navigation buttons, with an explicit
            // visited set so links back to a previously tested card cannot loop.
            const visited = new Set();
            async function traverse(id) {
                visited.add(id);
                const card = help.cards[id];
                assert.equal(await title(), card.title);
                assert.equal(await dialog.locator('.card-help-next').count(), card.links.length);
                assert.equal(await dialog.locator('.card-help-next .ti-chevron-right').count(), card.links.length);
                assert(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth));
                for (const image of await dialog.locator('img').all()) await image.evaluate(img => img.decode());
                for (const block of card.content) {
                    if (block.type === 'song_map') {
                        assert.equal(await dialog.locator('.card-help-map-bars svg').count(), block.sections.reduce((sum, section) => sum + section.bars.length, 0));
                    }
                    if (block.type === 'matrix_example') {
                        assert.equal(await dialog.locator('.card-help-matrix tbody td').count(), block.songs.length * block.rehearsals.length);
                    }
                }
                for (const link of card.links) {
                    if (visited.has(link.target)) continue;
                    await dialog.locator('.card-help-navigation').getByRole('button', { name: link.label, exact: true }).click();
                    await traverse(link.target);
                    await go('Zpět');
                    assert.equal(await title(), card.title);
                }
            }
            await openMain();
            await go('Úvod');
            const actionsDuringHelp = [];
            const recordRequest = req => {
                if (req.method() !== 'GET' || req.resourceType() === 'media' || /sample\.wav|vz2_files\.php/.test(req.url())) {
                    actionsDuringHelp.push([req.method(), req.url()]);
                }
            };
            page.on('request', recordRequest);
            await traverse('intro');
            assert(![...visited].some(id => help.cards[id].area === 'guide'));
            await page.keyboard.press('Escape');
            const saved = await page.evaluate(() => sessionStorage.getItem('vz2:card-help:v1'));
            await page.locator('.shell-menu > summary').click();
            await page.locator('.shell-pages summary').click();
            assert.equal(await page.locator('.shell-pages a:visible').count(), 9);
            await page.locator('.shell-pages summary').click();
            await page.locator('.shell-menu > nav > [data-guide]').click();
            assert.equal(await title(), help.cards.guide_intro.title);
            assert(await dialog.locator('h2').isHidden());
            assert.equal(await dialog.getAttribute('aria-labelledby'), 'card-help-title');
            const positions = await dialog.locator('.card-help-next').evaluateAll(nodes =>
                nodes.map(node => node.getBoundingClientRect().top));
            assert.equal(positions.length, 3);
            assert.equal(new Set(positions).size, 1);
            assert(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth));
            visited.add(help.guide.start);
            await dialog.locator('.card-help-next').first().click();
            await go(help.ui.guide_home);
            assert.equal(await title(), help.cards.guide_intro.title);
            const routes = [
                ['recordings_full', 'recordings_segments'],
                ['intro', 'offline_full_recording', 'offline_download'],
                ['guide_recordings', 'guide_rehearsals', 'guide_songs', 'song_recordings_select', 'recordings_player'],
            ];
            assert.deepEqual(Object.values(help.guide.routes), routes);
            for (const [index, ids] of routes.entries()) {
                const branch = dialog.locator('.card-help-next').nth(index);
                await branch.click();
                await go('Zpět');
                assert.equal(await title(), help.cards.guide_intro.title);
                await branch.click();
                for (const [i, id] of ids.entries()) {
                    visited.add(id);
                    if (id === 'guide_recordings') {
                        await go(help.cards.guide_songs.title);
                        assert.equal(await title(), help.cards.guide_songs.title);
                        await go('Zpět');
                    }
                    assert.equal(await title(), help.cards[id].title);
                    if (i) {
                        await go('Zpět');
                        assert.equal(await title(), help.cards[ids[i - 1]].title);
                        await go(help.cards[id].title);
                    }
                    assert.equal(await dialog.locator('h2').isHidden(), id === 'guide_recordings');
                    const nextTitle = help.cards[ids[i + 1]]?.title ?? 'Zpět na začátek';
                    await dialog.locator('.card-help-navigation').getByRole('button', { name: nextTitle, exact: true }).click();
                }
                assert.equal(await title(), help.cards.guide_intro.title);
            }
            assert.equal(await page.evaluate(() => sessionStorage.getItem('vz2:card-help:v1')), saved);
            page.off('request', recordRequest);
            assert.deepEqual(actionsDuringHelp, []);
            assert.equal(visited.size, Object.keys(help.cards).length);
            await page.keyboard.press('Escape');
            await page.setViewportSize({ width: 1440, height: 900 });
            const contextHelp = async (selector, id) => {
                await page.locator(selector).click();
                assert.equal(await title(), help.cards[id].title);
                await page.keyboard.press('Escape');
            };
            await contextHelp('#collection-help[data-card-help=rehearsals]', 'rehearsals_browse');
            assert(await page.locator('#songmap-help').isHidden());
            assert(await page.locator('#lyrics-help').isHidden());
            await switchTo('songs');
            await contextHelp('#collection-help[data-card-help=songs]', 'songs_intro');
            await contextHelp('#lyrics-help', 'lyrics_intro');
            await contextHelp('#songmap-help', 'songmap_intro');
            if (await page.locator('#panel-discussion').isHidden()) await page.locator('[data-desktop-panel=discussion]:visible').click();
            await contextHelp('#discussion-help', 'discussion_intro');
            await page.locator('#discussion-actions').getByRole('button', { name: 'Napsat příspěvek' }).click();
            await contextHelp('.post-composer [data-card-help=discussion]', 'discussion_intro');
            assert(await page.locator('.post-composer').isVisible());
            await page.keyboard.press('Escape');
            await page.locator('#lyrics-actions button').first().click();
            const documentEditor = page.locator('.document-editor-header');
            await contextHelp('.document-editor-header [data-card-help=document_history]', 'collaboration_versions');
            assert(await documentEditor.isVisible());
            await page.keyboard.press('Escape');
            await switchTo('ideas');
            await contextHelp('#ideas-help', 'ideas_intro');
            await switchTo('history');
            await contextHelp('#matrix-help', 'matrix_intro');
            await switchTo('rehearsals');
            await page.locator('#upload-open').click();
            await contextHelp('#upload-dialog [data-card-help=upload]', 'management_upload');
            await page.locator('#upload-dialog [data-card-help=upload]').click();
            await dialog.locator('img[src$="upload_dialog.png"]').evaluate(img => img.decode());
            await page.keyboard.press('Escape');
            assert(await page.locator('#upload-dialog').isVisible());
            await page.locator('#upload-dialog label').filter({ hasText: /^Příloha$/ }).click();
            await contextHelp('#upload-dialog [data-card-help=attachments]', 'management_attachments');
            assert(await page.locator('#upload-dialog').isVisible());
            await page.keyboard.press('Escape');
            await page.locator('.shell-menu > summary').click();
            await page.locator('#show-offline').click();
            await page.locator('#offline-files [data-card-help="offline"]').click();
            assert.equal(await title(), help.cards.offline_storage.title);
            assert(await dialog.getByRole('button', { name: 'Zpět', exact: true }).isDisabled());
            await page.keyboard.press('Escape');
            assert(await page.locator('#offline-files').isVisible());
            await page.locator('[data-close-utility="offline-files"]').click();

            await page.locator('#player-help').click();
            assert.equal(await title(), help.cards.recordings_player.title);
            await page.keyboard.press('Escape');
            await page.locator('#recording-11 .recording-menu-toggle').click();
            const recordingActions = page.locator('#recording-actions-11');
            await recordingActions.locator('[data-card-help]').click();
            assert.equal(await title(), help.cards.management_operations.title);
            await page.keyboard.press('Escape');
            await expectClose();
            assert(await recordingActions.isVisible());
            assert(await recordingActions.locator('[data-card-help]').evaluate(n => n === document.activeElement));
            await recordingActions.locator('[data-card-help]').click();
            await dialog.getByRole('button', { name: 'Zavřít nápovědu' }).click();
            assert(await recordingActions.isVisible());
            await page.keyboard.press('Escape');
            assert(await recordingActions.isHidden());

            // Opening contextual help leaves the transport untouched and makes no audio requests.
            await page.locator('#recording-11 .recording-menu-toggle').click();
            await recordingActions.locator('.recording-looper-entry').click();
            await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
            await page.locator('#looper-action-row').getByRole('button', { name: 'poznámka', exact: true }).click();
            const noteEditor = page.locator('.vz2-annotation-editor[data-kind=note]');
            await contextHelp('.vz2-annotation-editor[data-kind=note] [data-card-help=comments]', 'collaboration_comments');
            assert(await noteEditor.isVisible());
            await noteEditor.locator('.annotation-close').click();
            const openDrawer = page.locator('#looper-action-row button[aria-controls=looper-timestamps][aria-expanded=true]');
            if (await openDrawer.count()) await openDrawer.click();
            const player = page.locator('#player-help');
            await page.locator('#looper-play').click();
            await page.waitForFunction(() => window.Vz2Player.getState()?.playing);
            const beforeLooper = audioRequests;
            await player.click();
            assert.equal(await title(), help.cards.looper_intro.title);
            await go('Výběr úseku');
            assert(await page.evaluate(() => window.Vz2Player.getState()?.playing));
            await page.keyboard.press('Escape');
            assert.equal(audioRequests, beforeLooper);
            await page.locator('#looper-play').click();
            await page.locator('#player-fullscreen[aria-pressed=true]').click();
            await page.locator('#recording-12 .recording-toggle[aria-expanded=false]').click();
            await page.locator('#recording-12 .recording-menu-toggle').click();
            await page.locator('#recording-actions-12 [data-card-help="multitrack"]').click();
            assert.equal(await title(), help.cards.multitrack_intro.title);
            await page.keyboard.press('Escape');
            await page.keyboard.press('Escape');
            await page.locator('#recording-12 [aria-label="Otevřít v Mixéru"]').click();
            await page.waitForFunction(() => window.MultitrackApp.getState()?.id === '12' && window.MultitrackApp.getState()?.phase === 'ready');
            await page.locator('#mt-play').click();
            await page.waitForFunction(() => window.MultitrackApp.getState()?.playing);
            const beforeMixer = audioRequests;
            const state = await page.evaluate(() => window.MultitrackApp.getState()?.phase);
            await page.locator('[data-card-help=mixer]').click();
            assert.equal(await title(), help.cards.mixer_intro.title);
            await go('Offline poslech mixu');
            assert(await dialog.locator('.card-help-controls').evaluateAll(rows => rows.length > 0 && rows.every(n => n.inert)));
            await page.keyboard.press('Escape');
            assert.equal(await page.evaluate(() => window.MultitrackApp.getState()?.phase), state);
            assert.equal(audioRequests, beforeMixer);
            assert(await page.evaluate(() => window.MultitrackApp.getState()?.playing));

            const untrusted = '<img src="/sample.wav"><em>text</em>';
            const modified = structuredClone(help);
            modified.cards.intro.content.push({ type: 'paragraph', runs: [untrusted] });
            await context.route('http://vz2-workspaces.test/index.php?help_literal=1', route => route.fulfill({
                contentType: 'text/html',
                body: html.replace(JSON.stringify(help), JSON.stringify(modified).replaceAll('<', '\\u003c')),
            }));
            await page.goto('http://vz2-workspaces.test/index.php?help_literal=1');
            await ready();
            await page.evaluate(() => sessionStorage.removeItem('vz2:card-help:v1'));
            await openMain();
            assert(await dialog.getByText(untrusted, { exact: true }).isVisible());
            assert.equal(await dialog.locator('img, em').count(), 0);
            assert.deepEqual(errors, []);
            console.log('PASS: card help, navigation, storage, responsive layout, artwork, nested dialog and transport isolation');
            return;
        }
        if (process.argv.includes('--beat-grid')) {
            page.setDefaultTimeout(6000);
            const touch = process.argv.includes('--beat-touch');
            const detail = 'Poznámka\nHH | ---- ---- ---- ---- |\nSD | ---- ---- ---- ---- |\nBD | ---- ---- ---- ---- |';
            savedMaps.set('1', JSON.stringify({schema_version:1, sections:[{
                id:'section-1',name:'Intro',bars:[{id:'bar-1',base:'ride',fill:null,crash:false,special:null,detail}]
            }]}));
            const map = page.locator('#song-map-content');
            const grid = page.locator('.beat-editor[open]');
            const cells = grid.locator('.beat-grid button');
            const keys = grid.locator('.beat-keys button');
            const press = el => touch ? el.tap() : el.click();
            const action = name => press(grid.getByRole('button',{name,exact:true}));
            const open = async () => {
                await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=1');
                await ready();
                if (touch) await page.locator('[data-mobile-panel=tablature]').click();
                await map.getByRole('button',{name:'Edit',exact:true}).click();
                await map.locator('.song-map-bar').first().click();
                await page.locator('.edit-hits').click();
                await grid.waitFor();
            };
            await open();
            assert.equal(await cells.count(),48);
            assert.deepEqual(await keys.allTextContents(),['x','X','o','O','(o)','f','-','.']);
            for (const [width,height] of touch ? [[320,568],[568,320],[768,1024],[1024,768],[844,390],[390,680]] : [[1440,900]]) {
                await page.setViewportSize({width,height});
                await page.waitForTimeout(140);
                const box = await grid.boundingBox();
                console.log(width,height,box);
                assert(touch ? Math.abs(box.width-width)<1 && Math.abs(box.height-height)<1 : box.width>1000 && box.width<width);
                assert(await grid.evaluate(d => d.querySelector('.beat-viewport').scrollWidth <= d.querySelector('.beat-viewport').clientWidth+1));
                assert(await grid.evaluate(d => !d.querySelector('input,textarea') && !document.activeElement.matches('textarea,input') &&
                    d.clientWidth >= d.scrollWidth-1 && d.clientHeight >= d.scrollHeight-1 &&
                    [...d.querySelectorAll('.beat-keys button')].every(b=>b.offsetHeight>=40 && b.offsetWidth>=40)));
                if (process.env.BEAT_SHOTS) await page.screenshot({path:'/tmp/beat-'+width+'.png'});
                await press(keys.nth(4));
                await press(cells.nth(1));
                assert.equal(await cells.nth(1).textContent(),'(o)');
                await action('Zpět');
            }
            await press(cells.nth(0)); await press(cells.nth(1));
            await press(keys.nth(3)); await press(cells.nth(0));
            assert.equal(await cells.nth(0).textContent(),'O');
            await press(keys.nth(6)); await press(cells.nth(0));
            assert.equal(await cells.nth(0).textContent(),'-');
            await action('Vymazat');
            assert.equal(await cells.nth(1).textContent(),'-');
            await action('Zpět');
            await action('Uložit');
            await page.locator('.song-map-editor-actions').getByText('Použít',{exact:true}).click();
            await map.getByRole('button',{name:'Uložit tabelaturu',exact:true}).click();
            await map.getByText(/Tabelatura uložena/).waitFor();
            assert.equal(JSON.parse(savedMaps.get('1')).sections[0].bars[0].detail, detail.replace('----','-(o)--'));
            await open();
            assert.equal(await cells.nth(1).textContent(),'(o)');
            await action('Vymazat'); await action('Zrušit');
            await page.locator('.edit-hits').click();
            assert.equal(await cells.nth(1).textContent(),'(o)');
            await page.keyboard.press('Escape');
            await grid.waitFor({state:'hidden'});
            await page.locator('.song-map-editor-actions').getByText('Zrušit',{exact:true}).click();
            assert(await map.locator('.song-map-bar').first().isVisible());
            for (const [meter, count] of [['3/4',12],['7/8',14],['12/8',24]]) {
                const record = JSON.parse(savedMaps.get('1'));
                record.sections[0].bars[0].detail = require('../../js/vz2-bar-detail').template(meter);
                savedMaps.set('1', JSON.stringify(record));
                await open();
                assert.equal(await cells.count(),count*3);
                assert.equal(await grid.locator('small').last().evaluate(n=>n.parentNode.querySelectorAll('.beat-start').length),3*parseInt(meter));
                await action('Zrušit');
            }
            assert.deepEqual(errors,[]);
            console.log('PASS beat editor, undo, cancel and map save/reload');
            return;
        }
        if (process.argv.includes('--stage-one')) {
            page.setDefaultTimeout(9000);
            await page.goto('http://vz2-workspaces.test/index.php?v=2');
            await ready();
            assert.equal(await page.locator('#workspace-navigation button').count(), 6);
            assert.equal(await page.locator('.shell-menu #show-ideas').count(), 0);
            await switchTo('ideas');
            await switchTo('songs');
            for (const [width, height] of [[1440,900], [320,640], [390,844], [844,390], [768,1024], [1024,768]]) {
                await page.setViewportSize({ width, height });
                await page.waitForTimeout(150);
                const controls = await page.locator('#topbar .mode-switch,#show-ideas,.shell-menu > summary').evaluateAll(nodes =>
                    nodes.map(n => { const r = n.getBoundingClientRect(); return [r.left,r.right,r.top,r.bottom]; }));
                assert(controls.every(([l,r]) => l >= 0 && r <= width && r > l) &&
                    controls[0][1] <= controls[1][0] && controls[1][1] <= controls[2][0], JSON.stringify(controls));
                const toggle = page.getByRole('switch', {name:'Simple mode',exact:true});
                const checkSwitch = async (container, checked) => {
                    const target = page.locator(container).getByRole('switch', {name:'Simple mode',checked});
                    await target.waitFor();
                    await page.waitForTimeout(170);
                    const geometry = await target.evaluate(b => {
                        const track = getComputedStyle(b,'::before'), thumb = getComputedStyle(b,'::after');
                        const r = b.getBoundingClientRect();
                        const collision = [...b.parentElement.children].some(el => {
                            if (el === b || !el.offsetWidth) return false;
                            const s = el.getBoundingClientRect();
                            return r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom;
                        });
                        return [r.width,r.height,track.width,track.height,thumb.right,collision];
                    });
                    console.log(width,container,geometry);
                    assert(geometry[0] < 92 && geometry[1] >= 40);
                    assert.deepEqual(geometry.slice(2),['34px','18px',checked?'2px':'18px',false]);
                };
                await checkSwitch('#topbar',false);
                if (width === 1440) await toggle.press('Space');
                else await toggle.locator('span').click();
                await checkSwitch('#car-picker',true);
                const back = page.locator('#car-picker [role="switch"]');
                if (width === 1440) await back.press('Enter');
                else await back.click();
                await page.waitForFunction(()=>document.querySelector('#car-mode-menu-open').getAttribute('aria-checked')==='false');
                await page.locator('#car-picker').waitFor({state:'hidden'});
                await page.locator('.shell-menu > summary').click();
                const menu = page.locator('.shell-menu > nav');
                const before = await menu.boundingBox();
                await page.locator('.shell-pages summary').click();
                const links = await page.locator('.shell-page-links').boundingBox();
                assert.deepEqual(await menu.boundingBox(), before);
                assert(links.x >= 0 && links.y + links.height <= height && links.x + links.width <= width);
                if (width > 640) assert(links.x + links.width <= before.x);
                await page.keyboard.press('Escape');
                assert(await menu.isVisible());
                await page.keyboard.press('Escape');
                assert(await menu.isHidden());
            }
            await page.setViewportSize({ width:390, height:844 });
            for (const workspace of ['songs', 'rehearsals', 'playlists', 'history', 'segments', 'overview']) {
                await switchTo(workspace);
                assert.equal(await page.locator('#topbar #sidebar-open').count(), 0);
                await page.locator('#sidebar-open').click();
                await page.locator('#catalog-dialog').waitFor();
                await page.locator('#sidebar-close').click();
            }
            await page.setViewportSize({ width:1440, height:900 });
            await page.locator('#show-mixer').click();
            await page.locator('#mixer-back').waitFor();
            assert.equal(await page.locator('#show-mixer').getAttribute('aria-pressed'), 'true');
            await page.locator('#mixer-back').click();
            await switchTo('overview');
            await switchTo('segments');
            const clear = page.locator('#segments-clear');
            if (await clear.isEnabled()) await clear.click();
            timestampFixtures.set(14, { entries: [{ ...timestampRows[0], id: 114, recording_id: 14,
                body: 'Rozpracovaný úsek', can_edit: true, can_delete: true }] });
            for (const [id, start, play] of [[121,5000,1],[123,15000,3]]) {
                timestampRows.push({...timestampRows[0],id,time_ms:start,history_play_id:play},
                    {...timestampRows[1],id:id+1,time_ms:start+5000,paired_timestamp_id:id});
            }
            const group = page.locator('#segments-plays .vz2-plays-group').filter({hasText:'Zkouška 8. října'}).first();
            const toggle = group.locator('h3 .vz2-plays-group-toggle');
            const add = group.locator('h3 .plays-add');
            await add.click();
            await page.waitForFunction(() => document.querySelectorAll('#segments-panel .segment-recording').length === 3);
            const picked = page.locator('#segments-panel .is-picked');
            assert.equal(await picked.count(), 2);
            assert.equal(await page.locator('#segments-panel .is-picked[data-segment-id="t101"]').count(), 0);
            await add.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
            assert.equal(await page.locator('#segments-panel .segment-recording').count(), 3);
            await page.setViewportSize({width:390,height:540});
            await page.waitForTimeout(200);
            const cdp = await context.newCDPSession(page);
            await cdp.send('Emulation.setTouchEmulationEnabled', {enabled:true,maxTouchPoints:2});
            const plot = page.locator('#segments-panel .segment-plot[data-recording-id="11"]');
            const content = page.locator('.segments-content');
            const position = () => plot.getAttribute('aria-valuenow');
            async function gesture(dx, dy) {
                await plot.evaluate(p => p.scrollIntoView({block:'center'}));
                const box = await plot.boundingBox();
                const send = (type, fraction) => cdp.send('Input.dispatchTouchEvent', {type,
                    touchPoints:type === 'touchEnd' ? [] : [{x:box.x+box.width*.3+dx*fraction,y:box.y+22+dy*fraction,id:1}]});
                await send('touchStart',0);
                if (dx || dy) for(let i=1;i<=8;i++) await send('touchMove',i/8);
                await send('touchEnd',1);
                await page.waitForTimeout(200);
            }
            await gesture(0,0);
            const tap = Number(await position());
            assert(tap > 0, 'tap seeks');
            await gesture(90,0);
            const drag = Number(await position());
            assert(drag > tap,'drag seeks');
            await plot.evaluate(p => p.scrollIntoView({block:'center'}));
            const scroll = await content.evaluate(c=>c.scrollTop);
            await gesture(2,-90);
            assert.equal(Number(await position()),drag);
            assert(await content.evaluate(c=>c.scrollTop)>scroll,'vertical gesture scrolls');
            assert.equal(await picked.count(),2);
            await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
            await page.setViewportSize({width:1440,height:900});
            await page.locator('[data-remove-recording="11"]').click();
            assert.equal(await page.locator('#segments-panel .segment-recording').count(), 2);
            assert.equal(await picked.count(), 0);
            await toggle.click();
            await group.locator('li .plays-add').first().click();
            await page.locator('#segments-panel [data-recording-id="11"]').first().waitFor();
            await page.locator('#segments-panel [data-segment-id="t101"]').click();
            assert(await page.locator('#segments-delete').isDisabled());
            assert(await page.locator('#segments-edit').isDisabled());
            for (const kind of ['take','note','passage']) {
                await page.locator('#segments-new-' + kind).click();
                const dialog = page.locator('dialog.vz2-annotation-editor[open]');
                await dialog.waitFor();
                await dialog.locator('.annotation-close').click();
                await dialog.waitFor({state:'hidden'});
            }
            await page.locator('#segments-selection').waitFor();
            assert.equal(await page.locator('#segments-mute,#segments-volume').count(), 0);
            for (const [width,height] of [[1440,900],[768,1024],[1024,768],[320,640],[844,390]]) {
                await page.setViewportSize({width,height});
                await page.waitForTimeout(150);
                const bounds = await page.evaluate(() => {
                    const content = document.querySelector('.segments-content');
                    const player = document.querySelector('#segments-selection');
                    const top = player.getBoundingClientRect().top;
                    content.scrollTop = content.scrollHeight;
                    const rect = player.getBoundingClientRect();
                    return {top,after:rect.top,bottom:rect.bottom,list:content.getBoundingClientRect().bottom,
                        height:rect.height,overflow:document.documentElement.scrollWidth - innerWidth};
                });
                assert(bounds.height > 0 && bounds.bottom <= height + 1 && bounds.top === bounds.after
                    && bounds.list <= bounds.top + 1 && bounds.overflow <= 1, JSON.stringify({width,bounds}));
            }
            await page.setViewportSize({width:1440, height:900});
            await page.locator('#segments-panel [data-segment-id="t114"]').click();
            for (const action of ['edit','finish']) {
                await page.locator('#segments-' + action).click();
                const dialog = page.locator('dialog.vz2-annotation-editor[open]');
                await dialog.locator('.annotation-close').click();
                await dialog.waitFor({state:'hidden'});
            }
            const deletion = page.waitForRequest(r => r.url().endsWith('/vz2_timestamps.php') && r.method() === 'POST');
            await page.locator('#segments-delete').click();
            const payload = (await deletion).postDataJSON();
            assert.equal(payload.action, 'delete_interval');
            assert.equal(payload.id, 114);
            assert.deepEqual(errors, []);
            console.log('PASS: navigation, submenu, batch, removal and pinned player');
            return;
        }
        if (process.argv.includes('--desktop-layout')) { await verifyDesktopLayout(); return; }
        if (process.argv.includes('--embedded-workspaces')) { await verifyEmbeddedWorkspaces(); return; }
        if (process.argv.includes('--song-map-menu')) { await verifySongMapMenu(); return; }
        if (process.argv.includes('--section-controls')) { await verifySectionControls(); return; }
        if (process.argv.includes('--linked-segments')) { await verifyLinkedSegments(); return; }
        if (process.argv.includes('--rehearsal-clips')) { await verifyRehearsalClips(); return; }
        if (process.argv.includes('--rehearsal-timestamps')) { await verifyRehearsalTimestamps(); return; }
        await page.goto('http://vz2-workspaces.test/index.php?v=2'); await ready();
        assert.equal(await page.locator('#content-area > .panel:visible').count(), 3);
        assert.equal(await page.locator('#player-title').textContent(), '');
        for (const width of [320, 390, 767, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForFunction(layout => document.body.dataset.layout === layout, width < 768 ? 'mobile' : 'desktop');
            const emptyPlayer = await page.evaluate(() => {
                const shell = document.querySelector('#player-shell').getBoundingClientRect();
                const label = document.querySelector('#player-mode').getBoundingClientRect();
                const controls = document.querySelector('.looper-header-controls').getBoundingClientRect();
                return { height: shell.height, sameRow: Math.abs(label.y + label.height / 2 - controls.y - controls.height / 2) < 3,
                    inside: controls.right <= shell.right - 1, overflow: document.documentElement.scrollWidth > innerWidth + 1,
                    playerRight: shell.right, controlsRight: controls.right };
            });
            assert(emptyPlayer.sameRow && emptyPlayer.inside && !emptyPlayer.overflow && emptyPlayer.height < 70, `Empty player fits in one row at ${width}: ${JSON.stringify(emptyPlayer)}`);
        }
        await page.setViewportSize({ width: 320, height: 900 });
        assert(await page.locator('#player-shell .player-emblem').isVisible(), 'The empty player shows its logo');
        await page.locator('#player-mode').click();
        assert(await page.locator('#card-help-dialog').isVisible(), 'Clicking the empty player title opens help');
        await page.locator('.card-help-close').click();
        await page.locator('#player-shell .player-emblem').click();
        assert(await page.locator('#card-help-dialog').isVisible(), 'Clicking the player logo opens help');
        await page.locator('.card-help-close').click();
        await page.locator('#player-shell').click({ position: { x: 2, y: 2 } });
        assert(await page.locator('#card-help-dialog').isVisible(), 'Clicking empty player background opens help');
        await page.locator('.card-help-close').click();
        await page.locator('#looper-play').focus();
        await page.keyboard.press('Enter');
        assert(await page.locator('#card-help-dialog').isVisible(), 'Empty player controls still open help by keyboard');
        await page.locator('.card-help-close').click();
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForFunction(() => document.querySelectorAll('#content-area > .panel:not([hidden])').length === 3);
        const playerBounds = await page.locator('#player-shell').boundingBox(), sidebarBounds = await page.locator('#sidebar-slot').boundingBox();
        const topbarBounds = await page.locator('#topbar').boundingBox();
        assert(sidebarBounds.x + sidebarBounds.width <= playerBounds.x && sidebarBounds.y === topbarBounds.y + topbarBounds.height,
            'The desktop sidebar starts under the topbar, alongside the player');
        await page.locator('#tablature-content').getByRole('button', { name: 'Edit', exact: true }).click();
        await page.getByRole('button', { name: 'Zápis poslechem', exact: true }).click();
        await page.getByRole('button', { name: 'Takt hi-hat', exact: true }).click();
        await switchTo('rehearsals');
        assert.equal(await page.locator('#panel-tablature').isVisible(), true);
        assert.equal(await page.locator('#panel-tablature h2').textContent(), 'Časové značky');
        assert.equal(await page.locator('#panel-lyrics h2').textContent(), 'Zápis ze zkoušky');
        await page.locator('#rehearsal-timestamps').getByText('Začátek výstřižku').first().waitFor();
        await page.locator('#collections .collection > button').filter({ hasText: 'Zkouška 1. října' }).click();
        await switchTo('songs');
        assert.equal(await page.locator('.song-map-bar').count(), 1, 'A rehearsal switch keeps the unfinished song map');
        assert.equal(await page.locator('.song-map-save-state').textContent(), 'Neuloženo');
        await page.locator('#collections .collection > button').filter({ hasText: 'Poslední vlak' }).click();
        await page.getByRole('dialog', { name: 'Neuložené změny', exact: true }).getByRole('button', { name: 'Zůstat', exact: true }).click();
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Nová skladba');
        await page.locator('#song-map-content').getByRole('button', { name: 'Uložit tabelaturu', exact: true }).click();
        await page.getByText('Tabelatura uložena · verze 1', { exact: true }).waitFor();
        console.log('PASS: existing map editor and save; rehearsal has its own panels; draft survives workspace changes, collection guard remains');

        for (const width of [320, 390, 767, 768, 1024, 1199, 1200, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            for (const workspace of ['songs', 'rehearsals', 'history', 'ideas']) {
                await switchTo(workspace);
                if (workspace === 'history') await page.locator('.history-table').waitFor();
                const geometry = await page.evaluate(() => {
                    const rect = selector => document.querySelector(selector).getBoundingClientRect();
                    return { overflow: document.documentElement.scrollWidth > innerWidth + 1,
                        height: document.documentElement.scrollHeight > innerHeight + 1,
                        dockHeight: rect('#mobile-dock').height,
                        playerBelowFrame: rect('#player-shell').top >= rect('#workspace-frame').bottom - 1,
                        topMenuAboveContent: rect('#mobile-dock').bottom <= rect('.workspace-content').top + 1,
                        bottomMenuBelowContent: rect('#mobile-sections-dock').top >= rect('.workspace-content').bottom - 1,
                        menusInsideFrame: rect('#mobile-dock').top >= rect('#workspace-frame').top - 1 &&
                            rect('#mobile-sections-dock').bottom <= rect('#workspace-frame').bottom + 1,
                        frameBorder: getComputedStyle(document.querySelector('#workspace-frame')).borderBottomColor,
                        menuBorder: getComputedStyle(document.querySelector('#mobile-dock')).borderBottomColor };
                });
                assert(!geometry.overflow && !geometry.height, `${workspace}: viewport overflow at ${width}`);
                if (width < 768) {
                    assert(geometry.playerBelowFrame && geometry.topMenuAboveContent, `${workspace}: the empty player belongs below the navigation frame at ${width} px`);
                    if (workspace === 'songs' || workspace === 'rehearsals') {
                        assert(await page.locator('#mobile-panels').isVisible());
                        assert(geometry.bottomMenuBelowContent && geometry.menusInsideFrame && geometry.frameBorder === geometry.menuBorder,
                            `${workspace}: the navigation frame contains both fixed menus and the content at ${width} px: ${JSON.stringify(geometry)}`);
                        const labelsFit = await page.locator('#mobile-panels button:visible .section-button-label').evaluateAll(labels => labels.every(label => label.getBoundingClientRect().width > 0 && label.scrollWidth <= label.clientWidth + 1));
                        assert(labelsFit, `${workspace}: section tab labels fit at ${width} px`);
                    }
                    else if (workspace === 'ideas') {
                        const headerBox = await page.locator('#ideas-workspace .workspace-header').boundingBox();
                        const controlsBox = await page.locator('#ideas-controls').boundingBox();
                        assert(controlsBox.y >= headerBox.y && controlsBox.y + controlsBox.height <= headerBox.y + headerBox.height + 1, `${workspace}: controls fit in one header row`);
                    } else assert.equal(await page.locator('#history-controls').isVisible(), false);
                    assert(geometry.dockHeight < 80, `${workspace}: main navigation stays compact`);
                }
                if (width === 390 || width === 1440) await shot(`${workspace}-${width}`);
            }
        }
        console.log('PASS: all four workspaces at 320–1440 px, no document overflow, main navigation below the player and section navigation below the content');

        await page.setViewportSize({ width: 390, height: 844 });
        await switchTo('history');
        await page.locator('td[data-song-id="1"][data-rehearsal-id="3"] .history-count').click();
        const cell = page.locator('#history-list');
        const attempt = id => cell.locator('[data-item="play:' + id + '"]');
        const cellAudio = cell.locator('audio');
        const closeCell = async () => {
            await cell.locator('[data-history-close]').click();
            await cell.waitFor({ state:'hidden' });
            assert.equal(await cellAudio.count(), 0);
        };
        await attempt(1).waitFor();
        assert.equal(await cell.locator('[data-item]').count(), 3);
        for (const id of [1,3]) {
            assert.match(await attempt(id).textContent(), /Úsek bez výstřižku.*zkouška.wav/);
            assert.match(await attempt(id).textContent(), id === 1 ? /Začátek skladby/ : /Další pokus/);
        }
        assert.match(await attempt(2).textContent(), /Samostatný soubor/);
        assert(await cell.evaluate(list => list.scrollWidth <= list.clientWidth + 1));
        await shot('matrix-list-390');
        await attempt(1).locator('.vz2-plays-main').click();
        assert.equal(await cellAudio.count(), 0, 'Expanding details does not create another player');
        await attempt(1).locator('.vz2-local-play').click();
        await page.waitForFunction(() => document.querySelector('#history-audio audio')?.paused === false);
        assert(await cellAudio.evaluate(a => a.currentTime >= 5 && a.currentTime < 10));
        assert.equal(await attempt(1).locator('input[type=range]').getAttribute('max'), '5000');
        await page.setViewportSize({ width: 320, height: 844 });
        assert(await cell.locator('.vz2-local-controls').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await shot('matrix-player-320');
        await page.setViewportSize({ width: 390, height: 844 });
        await attempt(1).locator('[aria-label="Akce nahrávky"]').click();
        await attempt(1).getByRole('button',{name:'Upravit vazbu',exact:true}).click();
        assert.equal(await page.locator('#history-detail .history-detail-context').textContent(), 'zkouška: Zkouška 8. října × skladba: Nová skladba');
        assert.equal(await page.locator('#history-detail-title').textContent(), 'Začátek skladby');
        assert.equal(await page.locator('#history-detail audio').count(), 0);
        assert(await page.locator('#history-detail .danger').isVisible());
        assert(await page.locator('#history-clip-select').isVisible());
        assert(await page.locator('#history-detail').getByRole('button', { name:'Připojit výstřižek' }).isDisabled());
        await page.locator('#history-detail [data-history-close]').click();
        await closeCell();
        await page.locator('td[data-song-id="2"][data-rehearsal-id="3"] .history-count').click();
        assert.equal(await attempt(4).locator('.history-origin-badge').textContent(), 'Úsek + výstřižek');
        await attempt(4).locator('.vz2-plays-main').click();
        await attempt(4).locator('.vz2-local-play').click();
        await page.waitForFunction(() => document.querySelector('#history-audio audio')?.paused === false);
        assert.equal(await cellAudio.count(), 1);
        await attempt(4).locator('[aria-label="Akce nahrávky"]').click();
        await page.getByText('Přehrát úsek originálu', {exact:true}).click();
        await page.waitForFunction(() => document.querySelector('#history-audio audio')?.currentTime >= 20);
        assert.equal(await cellAudio.count(), 1);
        await closeCell();
        await page.locator('td[data-song-id="1"][data-rehearsal-id="4"] .history-count').click();
        await attempt(5).waitFor();
        assert.equal(await attempt(5).locator('.vz2-local-play').count(), 0);
        assert.equal(await cellAudio.count(), 0);
        await closeCell();
        console.log('PASS: matrix detail shows the shared playback row without an extra play button');

        for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 900 });
            await switchTo('rehearsals');
            assert.equal(await page.locator('#collection-kind-inline').textContent(), 'Zkouška:');
            const titleLayout = await page.evaluate(() => {
                const name = document.querySelector('#collection-title-name');
                const picker = document.querySelector('#catalog-picker');
                const chevron = picker.querySelector('.catalog-chevron');
                const original = name.textContent;
                name.textContent = 'S120 — zkouška s delším názvem složky';
                const nameBox = name.getBoundingClientRect();
                const pickerBox = picker.getBoundingClientRect();
                const chevronBox = chevron.getBoundingClientRect();
                const layout = { wrapped: name.scrollWidth <= name.clientWidth + 1 && nameBox.height > parseFloat(getComputedStyle(name).lineHeight),
                    chevronVisible: chevronBox.right <= pickerBox.right + 1 && chevronBox.left >= nameBox.right - 1 && chevronBox.left - nameBox.right <= 12 };
                name.textContent = original;
                return layout;
            });
            assert(titleLayout.wrapped && titleLayout.chevronVisible, `Long collection names should wrap while the picker arrow stays visible at ${width}`);
            const shortTitle = await page.evaluate(() => {
                const name = document.querySelector('#collection-title-name');
                const picker = document.querySelector('#catalog-picker');
                const original = name.textContent;
                name.textContent = 'Tváře';
                const nameBox = name.getBoundingClientRect();
                const pickerBox = document.querySelector('#catalog-picker').getBoundingClientRect();
                const panel = document.querySelector('#content-area > .panel:not([hidden])');
                const result = { oneLine: nameBox.height < 40, compact: pickerBox.width <= innerWidth && pickerBox.height < 60,
                    inHeader: picker.closest('.panel-header') === panel.querySelector('.panel-header'),
                    button: getComputedStyle(document.querySelector('#catalog-picker')).borderTopWidth !== '0px' };
                name.textContent = original;
                return result;
            });
            assert(shortTitle.oneLine && shortTitle.compact && shortTitle.inHeader && shortTitle.button,
                `Collection picker should fit in the active panel header at ${width}`);
            await switchTo('songs');
            assert.equal(await page.locator('#collection-kind-inline').textContent(), 'Skladba:');
        }
        console.log('PASS: long collection names remain readable with the picker arrow on mobile');

        await page.setViewportSize({ width: 320, height: 900 });
        await switchTo('songs');
        await page.locator('#catalog-picker').click();
        await waitForMobileDrawer();
        const compactCatalog = await page.locator('#catalog-dialog').boundingBox();
        const compactHeading = await page.locator('#catalog-heading-mobile').boundingBox();
        const compactCreate = await page.locator('#create-collection-open').boundingBox();
        const compactClose = await page.locator('#sidebar-close').boundingBox();
        assert.equal(await page.locator('#catalog-heading-mobile').textContent(), 'Skladby');
        assert.equal(compactCatalog.width, 320 - 16);
        assert(compactHeading.x >= compactCatalog.x + 8
            && compactClose.x + compactClose.width <= compactCatalog.x + compactCatalog.width - 9,
            'Catalog header has padding and fits at 320 px');
        assert(Math.abs(compactHeading.y + compactHeading.height / 2 - compactCreate.y - compactCreate.height / 2) < 2, 'Song title and creation button share one row at 320 px');
        await page.locator('#sidebar-close').click();

        await page.setViewportSize({ width: 320, height: 900 });
        await switchTo('songs');
        for (const panel of ['lyrics', 'tablature', 'discussion']) {
            await page.locator(`[data-mobile-panel=${panel}]`).click();
            assert(await page.locator(`#panel-${panel}`).isVisible());
            const fit = await page.evaluate(() => {
                const header = document.querySelector('#content-area > .panel:not([hidden]) > .panel-header');
                const tabs = document.querySelector('#mobile-panels').getBoundingClientRect();
                const picker = document.querySelector('#catalog-picker').getBoundingClientRect();
                const actions = header.querySelector('.panel-header-actions').getBoundingClientRect();
                const fullscreen = header.querySelector('.panel-fullscreen-button').getBoundingClientRect();
                return { overflow: document.documentElement.scrollWidth > innerWidth + 1,
                    tabWidth: document.querySelector('#mobile-panels button').getBoundingClientRect().width,
                    headerHeight: header.getBoundingClientRect().height,
                    tabsBelow: tabs.top >= header.getBoundingClientRect().bottom - 2,
                    contained: [picker, actions, fullscreen].every(rect => rect.left >= 0 && rect.right <= innerWidth + 1 &&
                        rect.top >= header.getBoundingClientRect().top - 1 && rect.bottom <= header.getBoundingClientRect().bottom + 1),
                    separate: [actions, fullscreen].every(rect => picker.bottom <= rect.top + 1 || picker.right <= rect.left + 1) };
            });
            assert(!fit.overflow && fit.tabWidth >= 60 && fit.tabsBelow && fit.headerHeight < 180 && fit.contained && fit.separate, `${panel}: bottom section tabs and picker should fit at 320 px: ${JSON.stringify(fit)}`);
            if (panel === 'tablature') await shot('songs-map-320');
        }
        await page.locator('[data-mobile-panel=recordings]').click();
        await page.setViewportSize({ width: 390, height: 844 });
        await switchTo('songs');
        assert.equal(await page.locator('#mobile-panels button:visible').count(), 4);
        assert.deepEqual(await page.locator('#mobile-panels .section-button-label').allTextContents(), ['Nahrávky', 'Text', 'Tabelatura', 'Diskuse']);
        await page.locator('[data-mobile-panel=tablature]').click();
        assert(await page.locator('#panel-tablature').isVisible());
        assert.equal(await page.locator('#mobile-panels').evaluate(node => node.parentElement.id), 'mobile-sections-dock');
        assert.equal(await page.locator('#catalog-picker').evaluate(node => node.closest('.panel').id), 'panel-tablature');
        assert.equal(await page.locator('#mobile-panels [data-mobile-panel=tablature]').getAttribute('aria-pressed'), 'true');
        await page.locator('[data-mobile-panel=recordings]').click();
        console.log('PASS: labeled mobile section tabs switch panels while the collection picker follows the active panel');

        await page.setViewportSize({ width: 390, height: 500 });
        await page.locator('[data-mobile-panel=lyrics]').click();
        await page.waitForFunction(() => {
            const body = document.querySelector('#lyrics-content');
            return body.scrollHeight > body.clientHeight + 100;
        });
        const sectionsBeforeScroll = await page.locator('#mobile-sections-dock').boundingBox();
        const lyricsScroll = await page.locator('#lyrics-content').evaluate(body => { body.scrollTop = 180; return body.scrollTop; });
        const sectionsAfterScroll = await page.locator('#mobile-sections-dock').boundingBox();
        assert(lyricsScroll > 0 && sectionsAfterScroll.y === sectionsBeforeScroll.y, 'The bottom sections stay fixed while the active content scrolls');
        await page.locator('[data-mobile-panel=recordings]').click();

        await page.setViewportSize({ width: 1200, height: 900 });
        assert.equal(await page.locator('#catalog-search').count(), 0);
        for (const [workspace, control, slot] of [
            ['songs', '#desktop-panels', 'collection-header'],
            ['rehearsals', '#desktop-panels', 'collection-header'],
            ['history', '#history-controls', 'history-sidebar-slot'],
            ['ideas', '#ideas-controls', 'ideas-controls-slot']
        ]) {
            await switchTo(workspace);
            assert.equal(await page.locator(control).evaluate(node => node.parentElement.id), slot);
            assert(await page.locator(control).isVisible(), `${workspace} controls should be visible`);
            assert.equal(await page.locator('#collection-header').isVisible(), ['songs', 'rehearsals'].includes(workspace));
            assert.deepEqual(await page.locator('#sidebar-slot #workspace-navigation [data-workspace-target]').allTextContents(), sidebarWorkspaceLabels);
            assert.equal(await page.locator('#topbar #workspace-navigation').count(), 0);
            assert.equal(await page.locator('#topbar #show-ideas').count(), 1);
            const topbar = await page.evaluate(() => {
                const navigation = document.querySelector('#workspace-navigation');
                const sidebar = document.querySelector('#sidebar-slot');
                return { fits: navigation.scrollWidth <= navigation.clientWidth + 1,
                    inside: navigation.getBoundingClientRect().right <= sidebar.getBoundingClientRect().right };
            });
            assert(topbar.fits && topbar.inside, `${workspace} navigation fits in the sidebar at 1200 px`);
            if (workspace === 'songs' || workspace === 'rehearsals') {
                const header = await page.evaluate(() => {
                    const rect = selector => document.querySelector(selector).getBoundingClientRect();
                    const center = selector => { const box = rect(selector); return box.y + box.height / 2; };
                    return { ordered: rect('#workspace-navigation').bottom <= rect('#collections').top,
                        sameRow: Math.abs(center('#collection-header .workspace-heading') - center('#desktop-panels')) < 2 &&
                            rect('#collection-title-name').right <= rect('#desktop-panels').left,
                        sameIcon: ['recordings','lyrics','tablature','discussion'].every(id => {
                            const art = selector => getComputedStyle(document.querySelector(selector + ' .punk')).maskImage;
                            const icon = art('#desktop-panels [data-desktop-panel=' + id + ']');
                            return icon.includes('/meat/vz-punk/') && icon === art('#panel-' + id + ' .panel-header');
                        }) };
                });
                assert(header.ordered && header.sameRow && header.sameIcon, `${workspace} panel controls share the information row: ${JSON.stringify(header)}`);
            }
        }
        await switchTo('songs');
        await page.locator('#desktop-panels [data-desktop-panel=discussion]').click();
        assert(await page.locator('#panel-discussion').isVisible());
        await page.locator('#desktop-panels [data-desktop-panel=discussion]').click();
        console.log('PASS: desktop mode navigation and matrix controls are in the sidebar; panel toggles are in the information row');

        await page.setViewportSize({ width: 390, height: 844 });
        await switchTo('ideas');
        await page.locator('#ideas-write textarea').fill('Rozepsaný nápad');
        await page.locator('[data-idea-section=draw]').click();
        assert(await page.locator('#ideas-draw').isVisible());
        await switchTo('songs'); await switchTo('ideas');
        assert(await page.locator('#ideas-draw').isVisible());
        await page.locator('[data-idea-section=write]').click();
        assert.equal(await page.locator('#ideas-write textarea').inputValue(), 'Rozepsaný nápad');
        await page.setViewportSize({ width: 390, height: 320 });
        await page.locator('#ideas-write').getByRole('button', { name: 'Odeslat', exact: true }).click();
        await page.getByText('Příspěvek uložen.', { exact: true }).waitFor();
        await page.setViewportSize({ width: 390, height: 844 });
        await switchTo('history');
        await page.locator('#history-orientation').click();
        await page.locator('#sidebar-open').click();
        await page.locator('#history-audio-filter').check();
        const filterMenu = await page.locator('#catalog-dialog .history-filter-menu').boundingBox();
        assert(filterMenu.x >= 0 && filterMenu.x + filterMenu.width <= 390, 'Filters fit inside the mobile drawer');
        assert(await page.locator('#history-song-filter label').evaluateAll(labels => labels.every(label => { const box = label.querySelector('input').getBoundingClientRect(); const rect = label.getBoundingClientRect(); return box.left - rect.left < 12 && box.width <= 22; })), 'Checkboxes align at the start of each song row');
        await page.locator('#history-song-filter input[value="1"]').check();
        await page.locator('#history-song-filter input[value="2"]').check();
        assert.equal(await page.locator('#history-song-filter input:checked').count(), 2);
        const fixedNavigation = await page.evaluate(() => {
            const list = document.querySelector('#history-song-filter'), close = document.querySelector('#sidebar-close');
            for (let i = 0; i < 20; i++) { const row = list.firstElementChild.cloneNode(true); row.classList.add('test-extra'); list.append(row); }
            const settings = document.querySelector('#history-sidebar-slot');
            const before = close.getBoundingClientRect().top;
            list.scrollTop = list.scrollHeight;
            return { scrolled: list.scrollTop > 0 && settings.scrollTop === 0, before, after: close.getBoundingClientRect().top };
        });
        assert(fixedNavigation.scrolled && fixedNavigation.before === fixedNavigation.after, 'Matrix filters scroll independently below the fixed navigation');
        await page.evaluate(() => document.querySelectorAll('#history-song-filter .test-extra').forEach(row => row.remove()));
        await page.locator('#sidebar-close').click();
        await page.locator('#sidebar-open').click();
        assert.equal(await page.locator('#history-song-filter input:checked').count(), 2, 'Closing the filter preserves the selection');
        await page.locator('#history-song-filter input[value="2"]').uncheck();
        await page.locator('#history-unassigned-open').click();
        const unassigned = page.locator('#history-unassigned');
        assert((await unassigned.boundingBox()).width <= 390, 'Unassigned items fit inside the mobile viewport');
        await unassigned.locator('[data-history-close]').click();
        await page.locator('#sidebar-close').click();
        await switchTo('songs'); await switchTo('history');
        assert.equal(await page.locator('#history-orientation').getAttribute('aria-pressed'), 'true');
        assert(await page.locator('#history-audio-filter').isChecked());
        assert(await page.locator('#history-song-filter input[value="1"]').isChecked());
        await page.locator('#history-workspace .panel-fullscreen-button').click();
        await page.locator('.history-header .panel-view-controls #history-orientation').waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#history-controls-slot #history-orientation').count(), 0);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator('.history-header .panel-view-controls #history-orientation').waitFor({ state: 'visible' });
        assert(await page.locator('#history-audio-filter').isChecked());
        assert(await page.locator('#history-sidebar-slot #history-song-filter').isVisible());
        assert(await page.locator('#history-sidebar-slot #history-rehearsal-filter').isVisible());
        console.log('PASS: ideas draft and selected section persist; matrix filters persist and use the same controls on mobile, desktop and fullscreen');

        await page.setViewportSize({ width: 390, height: 844 });
        await switchTo('rehearsals');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 1. října');
        await page.locator('#catalog-picker').click();
        assert.equal(await page.locator('#catalog-picker').getAttribute('aria-expanded'), 'true');
        await waitForMobileDrawer();
        const dropdown = await page.locator('#catalog-dialog').boundingBox();
        assert.equal(dropdown.y, 16, 'The title also opens the inset mobile drawer');
        const heading = await page.locator('#catalog-heading-mobile').boundingBox(), create = await page.locator('#create-collection-open').boundingBox();
        assert(Math.abs(heading.y + heading.height / 2 - create.y - create.height / 2) < 2, 'Catalog title and creation button share one row');
        assert(heading.x >= dropdown.x + 8, 'Catalog heading is inset from the dialog border');
        assert.equal(dropdown.width, 390 - 16);
        await shot('catalog-rehearsals-390');
        assert.equal(await page.locator('#collections .collection:visible').count(), 2);
        await page.locator('#collections .collection > button').filter({ hasText: 'Zkouška 8. října' }).click();
        await page.click('[data-mobile-panel=recordings]');
        assert.equal(await page.locator('#recording-11 .recording-title').textContent(), 'Záznam · zkouška.wav');
        assert.equal(await page.locator('#mobile-panels button:visible').count(), 4);
        for (const width of [390, 320]) {
            await page.setViewportSize({ width, height: 844 });
            const tabRows = await page.locator('#mobile-panels button:visible').evaluateAll(buttons =>
                buttons.map(button => Math.round(button.getBoundingClientRect().top)));
            assert.equal(new Set(tabRows).size, 1, `All rehearsal section tabs fit on one row at ${width} px`);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('[data-mobile-panel=recordings]').click();
        assert.equal(await page.locator('#recording-14 .recording-toggle').getAttribute('aria-expanded'), 'false');
        assert.equal(await page.locator('#recording-14 .recording-caption-text').textContent(), 'Přidat popisek');
        await page.click('#recording-14 .recording-toggle');
        await page.locator('#recording-14').getByRole('button', { name: 'Přidat krátký popisek' }).click();
        assert(await page.locator('#editor').isVisible(), 'The pencil opens the editor for a recording without a caption');
        assert.equal(await page.locator('#edit-form [name=title]').inputValue(), '');
        await page.locator('#edit-form [name=title]').fill('Nový popisek');
        await page.keyboard.press('Escape');
        await page.locator('.draft-guard [value=stay]').click();
        assert.equal(await page.locator('#edit-form [name=title]').inputValue(), 'Nový popisek');
        assert(await page.evaluate(() => !dispatchEvent(new Event('beforeunload',{cancelable:true}))));
        await page.locator('#edit-form').getByRole('button', { name: 'Uložit' }).click();
        await page.waitForFunction(() => document.querySelector('#recording-14 .recording-caption-text')?.textContent === 'Nový popisek');
        assert(await page.locator('#recording-14').getByRole('button', { name: 'Upravit krátký popisek' }).isVisible());
        const captionFixture = recordings.pop();
        assert.equal(captionFixture.id, 14);
        assert(await page.locator('#recording-11 .recording-caption').isHidden());
        await page.click('#recording-11 .recording-toggle');
        assert.equal(await page.locator('#recording-11 .recording-caption-text').textContent(), 'Celá zkouška');
        assert.equal(await page.locator('#recording-11 .recording-author').textContent(), 'Vložil Petr');
        assert.equal(await page.locator('#recording-11 .recording-body .vz2-attribution').filter({ hasText: 'Vložil Petr' }).count(), 1);
        await shot('recording-caption-390');
        await page.locator('#recording-11 .recording-caption-edit').click();
        assert(await page.locator('#editor').isVisible(), 'The caption icon opens the existing editor');
        assert.equal(await page.locator('#edit-form [name=title]').inputValue(), 'Celá zkouška');
        await page.locator('#edit-cancel').click();
        assert.equal(await page.locator('#recording-11 .recording-body .recording-order-controls button').count(), 2, 'Ordering arrows are inside the card');
        await page.click('#recording-11 .recording-toggle');
        assert.equal(await page.locator('#recording-11 .recording-actions:visible, #recording-11 .vz2-audio-transport:visible').count(), 0, 'Collapsed recording hides the player and action row');
        await page.locator('#recording-11 .recording-toggle').click();
        assert.equal(await page.locator('#recording-11 .recording-actions > button:visible').count(), 4, 'Looper, offline, car mode and more actions remain on mobile');
        assert.equal(await page.locator('#recording-11 .vz2-audio-trigger').count(), 0, 'No separate player disclosure button');
        const actions = page.locator('#recording-11 .recording-actions');
        for (const name of ['Otevřít v editoru','Podržet v zařízení','Rychlý poslech','Další'])
            assert(await actions.getByRole('button',{name,exact:true}).isVisible());
        assert.equal(await page.locator('#recording-11 audio').count(), 0);
        const localRow = id => page.locator('#index-plays [data-item="' + id + '"]');
        const local = localRow('play:3'), audio = page.locator('#index-recordings-now audio');
        await local.locator('.vz2-local-play').click();
        const playing = () => page.waitForFunction(() => document.querySelector('#index-recordings-now audio')?.paused === false);
        await playing();
        const transport = local.locator('.vz2-local-controls');
        assert(await transport.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        await transport.locator('input').fill('10000');
        assert(await audio.evaluate(a => a.currentTime >= 9.9));
        await local.locator('.vz2-local-play').click();
        assert(await transport.isVisible() && await audio.evaluate(a => a.paused));
        await local.locator('.vz2-local-play').click();
        await playing();
        await page.click('#recording-11 .recording-toggle');
        assert(!await actions.isVisible() && await audio.evaluate(a => !a.paused));
        await page.click('#recording-11 .recording-toggle');
        await local.locator('.vz2-local-play').click();
        assert(await audio.evaluate(a => a.paused));
        assert.equal(await page.locator('#recording-11 .recording-timestamps').count(), 0, 'Timestamp controls belong to the main player');
        await shot('recording-expanded-390');
        await page.locator('#recording-11 .recording-actions').getByRole('button', { name: 'Další' }).click();
        assert.equal(await page.locator('#recording-actions-11 .recording-action-order, #recording-actions-11 .recording-action-edit').count(), 0, 'The actions dialog has no edit or ordering section');
        assert.equal(await page.locator('#recording-actions-11 .recording-action-files').getByRole('button', { name: 'Přesunout' }).count(), 1, 'Move is grouped with file actions');
        await page.locator('#recording-actions-11').getByRole('button', { name: 'Přejmenovat soubor' }).click();
        assert.equal(await page.locator('#edit-form [name=title]').inputValue(), 'zkouška.wav');
        await page.locator('#edit-form [name=title]').fill('Nový název.wav');
        await page.locator('#edit-form').getByRole('button', { name: 'Uložit' }).click();
        await page.waitForFunction(() => document.querySelector('#recording-11 .recording-title')?.textContent === 'Celá nahrávka · Nový název.wav');
        if (await page.locator('#recording-actions-11').isVisible()) await page.locator('#recording-actions-11 .modal-close').click();
        await page.locator('#recording-11').getByRole('button', { name: 'Otevřít v editoru', exact: true }).click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        await page.locator('.looper-timestamp-actions').getByRole('button', { name: 'Otevřít časové značky' }).click();
        await page.locator('#looper-timestamps .ts-song_start').getByRole('button', { name: 'Smyčka' }).click();
        await page.waitForFunction(() => !document.querySelector('#looper-audio').paused);
        await page.locator('#looper-play').click();
        await page.locator('#looper-audio').evaluate(audio => { audio.currentTime = 2.1; });
        await page.waitForTimeout(150);
        assert(await page.locator('#looper-audio').evaluate(audio => audio.paused), 'Manual Looper pause stops its timestamp loop');
        await page.locator('.looper-timestamp-actions').getByRole('button', { name: 'Zavřít časové značky' }).click();
        await page.locator('#looper-action-row .looper-timestamp-actions').getByRole('button', { name: 'skladba', exact: true }).click();
        const editor = page.locator('#looper-timestamps .annotation-inline');
        await editor.waitFor({ state: 'visible' });
        const editorBox = await editor.boundingBox();
        assert(editorBox.x >= 0 && editorBox.y >= 0 && editorBox.x + editorBox.width <= 390 && editorBox.y + editorBox.height <= 844, 'The mobile annotation editor fits the viewport');
        assert(await editor.locator('[name=label]').isVisible(), 'The caption is immediately editable');
        await shot('timestamp-editor-390');
        await editor.locator('.annotation-close').click();
        if (!await page.locator('#looper-timestamps').isVisible())
            await page.locator('#looper-action-row .looper-timestamp-actions').getByRole('button', { name: 'Otevřít časové značky' }).click();
        await page.locator('#looper-view-wave').click();
        const normalWaveHeight = (await page.locator('#looper-wave').boundingBox()).height;
        await page.locator('#player-fullscreen').click();
        assert.equal((await page.locator('#looper-wave').boundingBox()).height, normalWaveHeight, 'Mobile fullscreen preserves waveform height');
        assert(await page.locator('#looper-timestamps .ts-song_start').isVisible(), 'Mobile fullscreen opens timestamps automatically');
        await page.locator('#looper-action-row .looper-timestamp-actions').getByRole('button', { name: 'skladba', exact: true }).click();
        await editor.waitFor({ state: 'visible' });
        const fullscreenEditorBox = await editor.boundingBox();
        assert(fullscreenEditorBox.x >= 0 && fullscreenEditorBox.y >= 0 && fullscreenEditorBox.x + fullscreenEditorBox.width <= 390 && fullscreenEditorBox.y + fullscreenEditorBox.height <= 844, 'The fullscreen annotation editor fits the viewport');
        await shot('timestamp-editor-fullscreen-390');
        await editor.locator('.annotation-close').click();
        await page.locator('#player-fullscreen').click();
        // Pause preserves the 1–2 s interval. A wrap is legitimate during slow
        // navigation, so switch off repeat before testing monotonic progress.
        const repeat = page.locator('#looper-loop');
        if (await repeat.getAttribute('aria-pressed') === 'true') await repeat.click();
        assert.equal(await repeat.getAttribute('aria-pressed'), 'false');
        await page.locator('#looper-play').click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.playing);
        await page.evaluate(() => window.testAudio = document.getElementById('looper-audio'));
        await page.locator('#player-collapse').click();
        const beforeBack = await page.evaluate(() => window.testAudio.currentTime);
        await switchTo('history'); await page.goBack();
        await page.waitForFunction(() => document.body.dataset.workspace === 'rehearsals');
        const backAudio = await page.evaluate(() => ({ time: window.testAudio.currentTime, paused: window.testAudio.paused, same: window.testAudio === document.getElementById('looper-audio') }));
        assert(backAudio.time >= beforeBack && !backAudio.paused && backAudio.same, 'Back to a recording URL must preserve the playing audio: ' + JSON.stringify(backAudio));
        const start = await page.evaluate(() => window.Vz2Player.getState().position);
        for (const workspace of ['songs', 'history', 'ideas', 'rehearsals']) await switchTo(workspace);
        assert(await page.evaluate(() => document.getElementById('looper-audio') === window.testAudio && !window.testAudio.paused && window.testAudio.currentTime > 0));
        assert((await page.evaluate(() => window.Vz2Player.getState().position)) > start);
        await page.locator('#player-title').click();
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 8. října');
        assert(await page.evaluate(() => !window.testAudio.paused));
        await switchTo('ideas');
        await page.locator('#looper-options summary').click(); await page.locator('#looper-close').click();
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()), null);
        assert.equal(await page.locator('body').getAttribute('data-workspace'), 'ideas');
        console.log('PASS: actual Looper audio keeps its element, playback and position across workspaces; source link and close retain browsing context');

        await switchTo('rehearsals'); await page.locator('#recording-12 .recording-toggle').click();
        holdMixer = gate(); mixerRequested = gate();
        await page.locator('#recording-12').getByRole('button', { name: 'Otevřít v Mixéru', exact: true }).click();
        await mixerRequested.promise;
        assert(!await page.locator('#player-shell').isVisible());
        holdMixer.release(); holdMixer = null;
        await page.waitForFunction(() => MultitrackApp.getState()?.id === '12' && MultitrackApp.getState().phase === 'ready');
        await page.setViewportSize({ width: 1440, height: 900 });
        const mixNotes = page.locator('#mixer-timestamps details');
        await mixNotes.waitFor();
        if (!await mixNotes.evaluate(el => el.open)) await mixNotes.locator('summary').click();
        await page.locator('#mixer-timestamps .ts-song_start').getByRole('button', { name: 'Smyčka' }).click();
        await page.waitForFunction(() => window.MultitrackApp.getState()?.playing);
        await page.locator('#mt-play').evaluate(button => button.click());
        await page.evaluate(() => window.MultitrackApp.seek(2.1));
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(() => window.MultitrackApp.getState()?.playing), false, 'Manual Mixer pause stops its timestamp loop');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.click('#mt-play');
        await page.waitForFunction(() => MultitrackApp.getState()?.playing);
        await page.click('#mixer-back');
        assert(await page.evaluate(() => MultitrackApp.getState().id === '12' && !MultitrackApp.getState().playing));
        await switchTo('history'); await switchTo('ideas'); await switchTo('rehearsals');
        assert(await page.evaluate(() => !MultitrackApp.getState().playing));
        await page.goBack();
        await page.waitForFunction(() => document.body.dataset.workspace === 'ideas');
        await page.goForward();
        await page.waitForFunction(() => document.body.dataset.workspace === 'rehearsals');
        await page.reload(); await ready();
        assert.equal(await page.locator('body').getAttribute('data-workspace'), 'rehearsals');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 8. října');
        assert.deepEqual(confirmations, [], 'Browsing must not prompt to stop playback');
        assert.deepEqual(errors, []);
        console.log('PASS: Mixer loads on request and navigation preserves the paused session; Back/Forward and reload restore the workspace');

        await switchTo('songs');
        const interval = localRow('play:1');
        await interval.waitFor();
        assert.match(await interval.textContent(), /Začátek skladby/);
        assert.match(await localRow('play:3').textContent(), /Další pokus/);
        await interval.locator('.vz2-local-play').click();
        await playing();
        assert.equal(await interval.locator('input[type=range]').getAttribute('max'), '5000');
        assert(await audio.evaluate(a => a.currentTime >= 5 && a.currentTime < 10));
        await interval.locator('input[type=range]').fill('4800');
        await page.waitForFunction(() => {
            const a = document.querySelector('#index-recordings-now audio');
            return a.paused && a.currentTime >= 9.95 && a.currentTime <= 10;
        });
        await page.click('#song-files > summary');
        assert.equal(await page.locator('#recording-13').count(), 1);
        assert.equal(await page.locator('#recording-11').count(), 0, 'Linked origin is managed only in its own folder');
        await page.locator('#recording-13 .recording-toggle').click();
        await page.locator('#recording-13 .recording-actions').getByRole('button', { name: 'Další' }).click();
        await page.locator('#recording-actions-13').getByRole('button', { name: 'Přesunout' }).click();
        assert((await page.locator('#move-links-info').textContent()).includes('matici'));
        assert.deepEqual(await page.locator('#move-form select option').allTextContents(), ['Nová skladba', 'Poslední vlak']);
        await page.locator('#move-cancel').click();
        await page.click('#song-files > summary');
        await interval.locator('.vz2-local-open').click();
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready' && Vz2Player.getState().id === '11');
        assert.equal(await page.locator('body').getAttribute('data-workspace'), 'songs');
        await verifyMobileNavigation('songs');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Nová skladba');
        assert(await page.evaluate(() => Vz2Player.getState().position >= 4.9));
        await page.reload(); await ready();
        await interval.locator('[aria-label="Akce nahrávky"]').click();
        await page.getByText('Najít ve zkoušce', {exact:true}).click();
        await page.locator('#recording-body-11').waitFor();
        assert.equal(await page.textContent('#collection-title-name'), 'Zkouška 8. října');
        const clip = localRow('play:2');
        await clip.locator('.vz2-local-open').click();
        await page.waitForFunction(() => Vz2Player.getState()?.id === '13');
        assert.equal(await page.textContent('#collection-title-name'), 'Zkouška 8. října');
        await clip.locator('[aria-label="Akce nahrávky"]').click();
        await page.getByText('Otevřít ve skladbě', {exact:true}).click();
        await page.locator('#recording-body-13').waitFor();
        assert.equal(await page.textContent('#collection-title-name'), 'Nová skladba');
        catalog.attachments.push(
            { id: 21, collection_id: 1, title: '', original_name: 'old.jpg', state: 'deleted', url: null, author: 'Petr', revision: 2, can_remove: true },
            { id: 22, collection_id: 1, title: '', original_name: 'active.jpg', state: 'available', url: '/sample.wav', author: 'Petr', revision: 1, can_remove: true }
        );
        await page.reload(); await ready();
        const oldAttachment = page.locator('.attachment-card').filter({ hasText: 'old.jpg' });
        await oldAttachment.locator('.recording-toggle').click();
        assert((await oldAttachment.textContent()).includes('Soubor odstraněn'));
        await oldAttachment.getByRole('button', { name: 'Smazat položku' }).click();
        await page.waitForFunction(() => !document.querySelector('.attachment-card')?.textContent.includes('old.jpg'));
        const activeAttachment = page.locator('.attachment-card').filter({ hasText: 'active.jpg' });
        await activeAttachment.locator('.recording-toggle').click();
        await activeAttachment.getByRole('button', { name: 'Odstranit přílohu' }).click();
        await page.waitForFunction(() => !document.querySelector('.attachment-card'));
        recordings[2].can_remove = true;
        await page.reload(); await ready();
        await page.click('#song-files > summary');
        await page.evaluate(() => { window.VZ2.admin = false; });
        await page.locator('#recording-13 .recording-toggle').click();
        await page.locator('#recording-13 .recording-actions').getByRole('button', { name: 'Další' }).click();
        await page.locator('#recording-actions-13').getByRole('button', { name: 'Odstranit audio' }).click();
        await page.waitForFunction(() => document.querySelector('#recording-13 .recording-status')?.dataset.state === 'deleted');
        if (await page.locator('#recording-13 .recording-toggle').getAttribute('aria-expanded') === 'false') await page.locator('#recording-13 .recording-toggle').click();
        await page.locator('#recording-13 .recording-actions').getByRole('button', { name: 'Další' }).click();
        assert.equal(await page.evaluate(() => window.VZ2.admin), false);
        assert.equal(await page.locator('#recording-actions-13').getByRole('button', { name: 'Úplně smazat' }).count(), 1, 'Uploader sees full deletion after audio removal');
        await page.locator('#recording-actions-13').getByRole('button', { name: 'Úplně smazat' }).click();
        await page.waitForFunction(() => !document.querySelector('#recording-13'));
        assert.deepEqual(recordingDeletions, ['remove_audio', 'delete_recording']);
        assert.deepEqual(deletionDialogs.slice(-2), ['confirm', 'confirm'], 'Deleting a recording only asks for yes/no confirmation');
        assert.deepEqual(errors, []);
        console.log('PASS: linked recordings, attachment removal, and recording deletion without name entry');
        recordings.push(captionFixture);
        await verifyListen();
    } catch (error) {
        console.error('Browser errors:', errors);
        console.error(await page.locator('#vz2-boot-status, #message').allTextContents());
        await shot('failure'); throw error;
    } finally { holdMixer?.release(); await browser.close(); }

    async function verifyListen() {

        timestampRows.push(...[5000, 10000, 20000, 30000, 40000, 50000].map((timeMs, index) => ({
            id: 110 + index, time_ms: timeMs, kind: 'song_start', body: 'Část ' + (index + 1),
            author: 'Petr', editor: 'Petr', created_by: 1, updated_by: 1, revision: 1, can_edit: false, can_delete: false,
            created_at: '2026-10-23 10:00:00', updated_at: '2026-10-23 10:00:00'
        })));
        timestampRows.push(...[5000, 10000, 20000, 30000, 40000, 50000].map((timeMs, index) => ({
            id: 310 + index, time_ms: timeMs + 9000, kind: 'song_end', paired_timestamp_id: 110 + index, body: '↓',
            author: 'Petr', editor: 'Petr', created_by: 1, updated_by: 1, revision: 1, can_edit: false, can_delete: false,
            created_at: '2026-10-23 10:00:00', updated_at: '2026-10-23 10:00:00'
        })));
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('http://vz2-workspaces.test/index.php?v=2&recording_id=11&view=looper&time_ms=15000');
        await ready();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: value => { window.copiedTimeLink = value; return Promise.resolve(); } } }));
        await page.locator('#looper-options summary').click();
        await page.locator('#looper-copy-link').click();
        const sharing = page.locator('#vz2-share-dialog');
        async function copyTime() {
            await sharing.getByText('Aktuální čas', {exact:true}).click();
            await sharing.getByText('Kopírovat odkaz', {exact:true}).click();
            await sharing.getByText('Odkaz zkopírován.').waitFor();
            const link = new URL(await page.evaluate(() => window.copiedTimeLink));
            assert.equal(link.searchParams.get('share_v'), '1');
            assert.equal(link.searchParams.get('time_ms'), '15000');
            await sharing.getByText('Zavřít',{exact:true}).click();
            return link;
        }
        assert.equal((await copyTime()).searchParams.has('listen'), false);
        await page.setViewportSize({ width:390, height:780 });
        await page.evaluate(()=>Vz2CarMode.openRecording(Vz2App.getCarContext().recordings.find(r=>r.id===11),{},15000));
        await page.click('#car-share');
        const carUrl = await copyTime();
        assert.equal(carUrl.searchParams.get('listen'), '1');
        assert.equal(carUrl.searchParams.get('view'), 'looper');
        await page.click('#car-close');
        await page.click('#looper-play');
        await page.waitForFunction(() => Vz2Player.getState()?.playing);
        await page.evaluate(() => {
            window.playingAudio = document.querySelector('#looper-audio');
            window.playingTicket = Vz2Playback.current();
        });
        const before = [audioRequests, peakRequests];
        await page.evaluate(()=>Vz2CarMode.openRecording(Vz2App.getCarContext().recordings.find(r=>r.id===11),{},15000));
        assert(await page.evaluate(() => !Vz2CarMode.getState().playing && playingTicket === Vz2Playback.current() &&
            playingAudio === document.querySelector('#looper-audio') && !playingAudio.paused));
        assert.equal(peakRequests,before[1]);
        await page.click('#car-close');
        assert(await page.evaluate(() => !playingAudio.paused && playingTicket === Vz2Playback.current()));
        timestampRows.find(r=>r.id===111).song_title = 'VELMI_DLOUHÝ_NÁZEV_'.repeat(10);
        await page.goto(carUrl.href); await ready();
        await page.waitForFunction(() => document.querySelector('#car-mode').open && Vz2CarMode.getState()?.phase === 'ready');
        assert(await page.evaluate(() => !Vz2CarMode.getState().playing && Math.abs(Vz2CarMode.getState().position - 15) < .1));
        for (const width of [390,320]) {
            await page.setViewportSize({width,height:700});
            assert(await page.evaluate(() => {
                const dialog = document.querySelector('#car-mode'), name = document.querySelector('#car-title');
                return dialog.scrollWidth <= dialog.clientWidth + 1 && name.scrollWidth > name.clientWidth &&
                    name.getBoundingClientRect().right <= dialog.getBoundingClientRect().right &&
                    document.querySelector('#car-chapter-list').clientHeight > 100;
            }), 'Long names leave room for actions and chapters at ' + width);
        }
        await shot('car-mode-mobile');
        const chapters = page.locator('#car-chapter-list .car-chapter');
        assert.equal(await chapters.count(), 7);
        await page.click('#car-back');
        assert(Math.abs(await page.evaluate(() => Vz2CarMode.getState().position) - 5) < .1);
        await page.click('#car-forward');
        await page.locator('.car-chapter.is-current').filter({hasText:'Část 2'}).waitFor();
        await chapters.filter({hasText:'Část 3'}).click();
        assert(await page.evaluate(() => !Vz2CarMode.getState().playing && Math.abs(Vz2CarMode.getState().position - 20) < .1));
        await page.click('#car-play');
        await page.evaluate(() => { document.querySelector('#car-audio audio').currentTime = 29.5; });
        await page.waitForFunction(() => Vz2CarMode.getState().playing && Vz2CarMode.getState().position > 30);
        await page.click('#car-recording');
        assert.equal(await page.locator('#car-options button').count(), 2, 'Only original single recordings, no mix or song clip');
        assert(await page.evaluate(() => Vz2CarMode.getState().playing));
        await page.locator('#car-options button').last().click();
        await page.waitForFunction(() => Vz2CarMode.getState()?.id === '14' && Vz2CarMode.getState().phase === 'ready');
        assert(!await page.evaluate(() => Vz2CarMode.getState().playing));
        await page.setViewportSize({width:1440,height:900});
        await page.click('#car-close');
        await page.setViewportSize({width:390,height:780});
        assert(!await page.locator('#car-mode').isVisible());
        await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3'); await ready();
        await page.click('#car-mode-menu-open');
        await page.locator('#car-picker').waitFor();
        await page.locator('#car-options button').first().click();
        await page.waitForFunction(() => Vz2CarMode.getState()?.id === '11' && Vz2CarMode.getState().phase === 'ready');
        assert(!await page.evaluate(() => Vz2CarMode.getState().playing));
        await page.click('#car-close');
        await require('./vz2_open_management')(page.locator('#recording-11'));
        await page.locator('#recording-actions-11').getByRole('button',{name:'Otevřít v přehrávači',exact:true}).click();
        await page.locator('#car-mode').waitFor();
        assert(!await page.evaluate(() => Vz2CarMode.getState().playing));
        await page.click('#car-close');
        assert(await page.locator('#recording-actions-11').isVisible());
        for (const view of ['audio','looper']) {
            await page.goto('http://vz2-workspaces.test/index.php?v=2&recording_id=11&listen=1&time_ms=5000&view=' + view);
            await ready();
            await page.waitForFunction(() => document.querySelector('#car-mode').open && Vz2CarMode.getState()?.phase === 'ready');
            assert(await page.evaluate(() => !Vz2CarMode.getState().playing && Math.abs(Vz2CarMode.getState().position - 5) < .1));
        }
        assert.deepEqual(errors, []);
        console.log('PASS: independent Listen queue, canonical and legacy Listen links, chapters, original picker and continuous playback');
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
