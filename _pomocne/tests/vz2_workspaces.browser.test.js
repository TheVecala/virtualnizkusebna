'use strict';
// Actual application assets with isolated API fixtures; no live site or database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const php = fs.readFileSync(path.join(root, 'index.php'), 'utf8');
const { execFileSync } = require('node:child_process');
const help = JSON.parse(execFileSync(process.env.PHP_BIN || 'php', [
    '-r', 'require "php/inc/card_help.php"; echo card_help_json_for_page();',
], { cwd: root, encoding: 'utf8' }));
const config = { csrf: 'test', write: true, admin: true, canCreate: true, canUpload: true, canReorder: true, cachePrefix: 'workspaces-test:' };
const html = php.slice(php.indexOf('<!doctype html>'))
    .replace("<?php readfile(__DIR__ . '/css/themes.css'); ?>", fs.readFileSync(path.join(root, 'css/themes.css'), 'utf8'))
    .replace(/<\?php require __DIR__ \. '\/(php\/inc\/vz2_(?:(?:overview|segments)_view|page_links)\.php)'; \?>/g,
        (_, file) => fs.readFileSync(path.join(root, file), 'utf8'))
    .replace(/<\?php if \(empty\(\$(segments|overview)Standalone\)\) require __DIR__\.'\/vz2_\1_controls\.php'; \?>/g,
        (_, name) => fs.readFileSync(path.join(root, 'php/inc', 'vz2_' + name + '_controls.php'), 'utf8'))
    .replace(/<\?php if \(!empty\(\$overviewStandalone\)\): \?>[\s\S]*?<\?php endif; \?>/g, '')
    .replace('<?=card_help_json_for_page()?>', JSON.stringify(help).replaceAll('<', '\\u003c'))
    .replace(/<\?=json_encode\(\$config,[\s\S]*?\?>/, JSON.stringify(config)).replace(/<\?[\s\S]*?\?>/g, '');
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
const catalog = { ok: true, collections, recordings, recording_links: links, attachments: [], operations: [], orders: [{ kind: "song", revision: 1 }, { kind: "rehearsal", revision: 1 }] };
const matrix = { ok: true, songs: collections.slice(0, 2), rehearsals: collections.slice(2), can_edit: true, plays: [
    { id: 3, song_collection_id: 1, rehearsal_collection_id: 3, song_title: 'Nová skladba', rehearsal_title: 'Zkouška 8. října', source_recording_id: 11, source: recordings[0], start_ms: 15000, end_ms: 20000, start_body: 'Další pokus', notes: [] },
    { id: 1, song_collection_id: 1, rehearsal_collection_id: 3, song_title: 'Nová skladba', rehearsal_title: 'Zkouška 8. října', source_recording_id: 11, source: recordings[0], start_ms: 5000, end_ms: 10000, start_body: 'Začátek skladby', notes: [{ time_ms: 6000, body: 'Poznámka' }], can_edit: true },
    { id: 2, song_collection_id: 1, rehearsal_collection_id: 3, clip_recording_id: 13, clip: recordings[2] },
    { id: 4, song_collection_id: 2, rehearsal_collection_id: 3, song_title: 'Poslední vlak', rehearsal_title: 'Zkouška 8. října', source_recording_id: 11, source: recordings[0], clip: recordings[2], clip_recording_id: 13, start_ms: 20000, end_ms: 30000, start_body: 'Připojený výstřižek', notes: [] },
    { id: 5, song_collection_id: 1, rehearsal_collection_id: 4, song_title: 'Nová skladba', rehearsal_title: 'Zkouška 1. října', source_recording_id: 44, source: { ...recordings[0], id: 44, audio_state: 'deleted', files: [{ ...file(44), url: null }] }, start_ms: 40000, end_ms: 50000, start_body: 'Smazaná nahrávka', notes: [] }
], unassigned_intervals: [], unassigned_clips: [] };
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
    const context = await browser.newContext(mobileScroll || mobileLooper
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
                mixerRequested?.release(); if (holdMixer) await holdMixer.promise;
                return json({ ok: true, multitracks: [{ id: 12, name: 'Společný mix' }] });
            }
            return json({ ok: true, multitrack: { version: 1, id: 12, name: 'Společný mix', created: '2026-10-08', tracks: [
                { file: 'sample.wav', originalName: 'zkouška.wav', fileId: 2, sha256: hash, name: 'Kapela', order: 1, url: '/sample.wav' },
                { file: 'basa.wav', originalName: 'basa.wav', fileId: 5, sha256: hash, name: 'Basa', order: 2, url: '/sample.wav' }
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
            return json({ ok: true, recording_id: recordingId, entries: [...entries, ...carNotes.filter(row => row.recording_id === recordingId)], duration_ms: 180000, timestamps_revision: carTimestampRevision, can_create: fixture?.canCreate ?? true, source_filename: 'zkouška.wav' });
        }
        if (url.pathname === '/php/ajax/vz2_peaks.php') { peakRequests++; return json({ ok: true, peaks: [0.1, 0.6, 0.2, 0.8, 0.1], duration_ms: 180000 }); }
        return route.fulfill({ status: 204, body: '' });
    });
    const nav = name => page.locator(`[data-workspace-target="${name}"]:visible`);
    const sidebarWorkspaceLabels = ['Skladby', 'Zkoušky', 'Matice', 'Úseky', 'Přehled'];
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
        assert.deepEqual(await views.getByRole('button').allTextContents(), sidebarWorkspaceLabels.slice(2));
        assert.equal(await navigation.locator('button > .workspace-nav-icon[aria-hidden=true]:visible').count(), 5);
        assert(await views.evaluate(group => {
            const [first, ...rest] = group.querySelectorAll('button');
            return getComputedStyle(group).borderTopWidth === '1px' && getComputedStyle(first).borderRadius === '0px'
                && rest.every(button => getComputedStyle(button).borderInlineStartWidth === '1px');
        }), 'The three views share one frame with dividers');
        assert.equal(await navigation.locator('button[aria-pressed=true]').getAttribute('data-workspace-target'), active);
        assert(await navigation.evaluate(nav => {
            const bounds = nav.getBoundingClientRect();
            return [...nav.querySelectorAll('button')].every(button => {
                const box = button.getBoundingClientRect();
                return box.width > 0 && box.right <= bounds.right + 1 && button.scrollWidth <= button.clientWidth + 1;
            });
        }), 'All five buttons and labels fit the sidebar navigation');
        const rows = await navigation.locator('[data-workspace-target]').evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().top)));
        assert.deepEqual(rows, [rows[0], rows[0], rows[2], rows[2], rows[2]]);
        assert(rows[2] > rows[0]);
        assert.equal(await navigation.locator('#segments-reload').count(), 0);
    }
    async function verifyMobileNavigation(active) {
        const navigation = page.locator('#mobile-dock #workspace-navigation');
        assert.deepEqual(await navigation.locator('button').allTextContents(), sidebarWorkspaceLabels);
        assert.equal(await navigation.locator('.workspace-views button').count(), 3);
        assert.equal(await navigation.locator('button[aria-pressed=true]').getAttribute('data-workspace-target'), active);
        assert.equal(await page.locator('#catalog-dialog [data-workspace-target]').count(), 0);
        assert(await navigation.evaluate(nav => {
            const box = nav.getBoundingClientRect();
            return [...nav.querySelectorAll('button')].every(button => {
                const card = button.getBoundingClientRect(), icon = button.querySelector('.workspace-nav-icon').getBoundingClientRect();
                return Math.abs(card.top - box.top) < 1 && Math.abs(card.bottom - box.bottom) < 1
                    && card.left >= box.left && card.right <= box.right + 1 && button.scrollWidth <= button.clientWidth + 1
                    && icon.height > 0 && getComputedStyle(button).flexDirection === 'column';
            });
        }), 'The five cards with icons fit in one row above the content');
    }
    async function verifyPanelControls(panel) {
        const controls = panel.locator(':scope > .panel-header > .panel-view-controls');
        const reload = controls.getByRole('button', { name: 'Obnovit data', exact: true });
        assert(await reload.locator('svg').isVisible());
        assert(await controls.evaluate(group => {
            const header = group.parentElement.getBoundingClientRect();
            const reload = group.querySelector('.panel-refresh-button').getBoundingClientRect();
            const fullscreen = group.querySelector('.panel-fullscreen-button').getBoundingClientRect();
            return reload.right <= fullscreen.left && reload.top === fullscreen.top
                && fullscreen.right <= header.right && header.right - fullscreen.right <= 14;
        }), `The refresh and maximize buttons sit at the right of #${await panel.getAttribute('id')}`);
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
        await scrollToLast('#history-sidebar-slot', '#history-song-filter label', '#history-rehearsal-filter label:last-child');
        await closer.click();
        await switchTo('segments');
        await verifyMobileNavigation('segments');
        await open();
        await drawer.locator('#segments-recordings label').first().waitFor();
        assert.equal(await drawer.locator('#segments-sources > summary').isVisible(), false);
        for (const viewport of [{ width: 390, height: 680 }, { width: 767, height: 320 }, { width: 1200, height: 480 }]) {
            await page.setViewportSize(viewport);
            await page.waitForFunction(width => document.body.dataset.layout === (width < 768 ? 'mobile' : 'desktop'), viewport.width);
            if (viewport.height === 320) {
                await drawer.getByRole('tab', { name: 'Nastavení', exact: true }).click();
                assert.equal(await drawer.locator('#segments-view').inputValue(), 'stack');
                assert.equal(await drawer.locator('#segments-color').inputValue(), 'song');
                assert.equal(await drawer.locator('#segments-scale').inputValue(), 'fit');
                assert.equal(await drawer.locator('#segments-zoom').count(), 0);
                await drawer.getByRole('tab', { name: 'Výběr nahrávek', exact: true }).click();
                assert(await drawer.getByRole('button', { name: 'Vybrat zobrazené', exact: true }).isVisible());
            }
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
        assert.deepEqual(await filteredIds(), ['13', '328']);
        await page.keyboard.press('Escape');
        await filter.waitFor({ state: 'hidden' });
        assert(await drawer.isVisible());
        await closer.click();
        const reload = await verifySegmentsReload();
        await Promise.all([page.waitForResponse(response => response.url().includes('vz2.php?action=catalog')), reload.click()]);
        await page.waitForFunction(() => !document.getElementById('segments-reload').disabled);
        await open();
        assert.deepEqual(await filteredIds(), ['13', '328']);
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
        await switchTo('rehearsals');
        await open();
        await scrollToLast('#collections', '#collections .collection', '#collections .collection:last-child');
        await drawer.getByRole('button', { name: 'Zkouška 28', exact: true }).click();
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
        assert.equal(await page.locator('.shell-menu [data-workspace-target="segments"], .shell-menu [data-workspace-target="overview"]').count(), 0);
        await switchTo('ideas');
        assert(await page.locator('#ideas-controls').isVisible());
        await switchTo('songs');
        const choose = title => page.locator('#collections .collection > button').filter({ hasText: title }).click();
        await choose('Poslední vlak');
        const catalogPicker = page.locator('#catalog-picker'), catalogDialog = page.locator('#catalog-dialog');
        const plainTitle = page.locator('#collection-title > #collection-title-name');
        await page.getByRole('heading', { name: 'Poslední vlak', exact: true }).waitFor();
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

        await page.locator('#history-sidebar-slot #history-orientation').click();
        assert.equal(await page.locator('#history-orientation').getAttribute('aria-pressed'), 'true');
        await page.locator('#history-audio-filter').check();
        assert(await page.locator('#history-sidebar-slot #history-song-filter').isVisible());
        assert(await page.locator('#history-sidebar-slot #history-rehearsal-filter').isVisible());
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
        holdMixer = gate(); mixerRequested = gate();
        const mixerRecording = page.locator('#recording-12');
        const maximize = page.locator('#player-fullscreen');
        const mixer = page.locator('#mt-mixer'), mixToggle = page.locator('#mt-mixer-toggle');
        await mixerRecording.locator('.recording-toggle').click();
        await mixerRecording.getByRole('button', { name: /Otevřít v Mixéru/i }).click();
        await mixerRequested.promise;
        await maximize.click();
        holdMixer.release(); holdMixer = null;
        await mixer.waitFor();
        assert.equal(await mixer.locator('.mt-channel').count(), 2);
        await maximize.click();
        assert.equal(await mixer.isVisible(), false);
        const beta = page.locator('.player-mode-label #mixer-beta');
        assert(await beta.isVisible());
        assert.equal(await beta.textContent(), 'beta');
        assert.equal(await beta.evaluate(node => node.previousElementSibling.textContent), 'Mixér');
        await checkCollapseDirection('top', true);
        await page.locator('#mixer-action-row').getByRole('button', { name: 'Otevřít časové značky' }).click();
        await checkDrawer('#mixer-timestamps', 'top', '#content-area');
        await page.locator('#looper-play').click();
        await page.waitForFunction(() => window.MultitrackApp.getState()?.playing);
        const mixerTime = await page.evaluate(() => window.MultitrackApp.getState().position);
        await positionButton('bottom').click();
        await checkCollapseDirection('bottom', true);
        await checkDrawer('#mixer-timestamps', 'bottom', '#content-area');
        assert.equal(await mixer.isVisible(), false);
        await maximize.click();
        assert.deepEqual(await page.locator('#player-shell').boundingBox(), await page.locator('#workspace').boundingBox());
        assert(await mixer.isVisible());
        assert.equal(await mixToggle.getAttribute('aria-expanded'), 'true');
        assert(await page.locator('#mixer-timestamps .ts-song_start').isVisible());
        await maximize.click();
        assert.equal(await mixer.isVisible(), false);
        await checkDrawer('#mixer-timestamps', 'bottom', '#content-area');
        await positionButton('top').click();
        assert(await page.evaluate(time => {
            const state = window.MultitrackApp.getState();
            return state.id === '12' && state.playing && state.position >= time;
        }, mixerTime));
        await page.locator('#mixer-action-row').getByRole('button', { name: 'Zavřít časové značky' }).click();
        await positionButton('bottom').click();
        await collapse.click();
        await checkCollapseDirection('bottom', false);
        await maximize.click();
        assert(await mixer.isVisible());
        for (const workspace of ['songs', 'rehearsals', 'history', 'segments', 'overview', 'overview']) {
            await switchTo(workspace);
            await page.locator('#player-shell.player-collapsed:not(.player-fullscreen)').waitFor();
            await checkCollapseDirection('bottom', false);
            assert(await page.evaluate(() => window.MultitrackApp.getState()?.playing));
            await collapse.click();
        }
        await switchTo('rehearsals');
        await collapse.click();
        for (const [width, height] of [[1440, 900], [1200, 600], [1199, 600], [1024, 768], [768, 600], [740, 390], [390, 844], [320, 520]]) {
            await page.setViewportSize({ width, height });
            await page.waitForFunction(layout => document.body.dataset.layout === layout, width >= 1200 ? 'desktop' : width >= 768 ? 'tablet' : 'mobile');
            assert.equal(await page.locator('#sidebar-slot').isVisible(), width >= 1200);
            assert.equal(await page.locator('#mobile-dock').isVisible(), width < 768);
            assert.equal(await catalogPicker.isVisible(), width < 1200);
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1));
        }
        await checkCollapseDirection('top', true);
        await maximize.click();
        assert(await mixer.isVisible());
        const muteTrack = mixer.locator('.mt-channel').first().getByRole('button', { name: /Mute/ });
        await muteTrack.click();
        assert((await page.evaluate(() => window.MultitrackApp.getState())).tracks[0].muted);
        await maximize.click();
        assert.equal(await mixer.isVisible(), false);
        await switchTo('songs');
        await checkCollapseDirection('top', false);
        assert(await page.evaluate(() => window.MultitrackApp.getState()?.playing));
        assert.deepEqual(errors, []);
        console.log('PASS: main navigation collapses live players; docking chevrons point the right way; fullscreen opens Mixer controls on desktop and mobile');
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
        await switchTo('segments');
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
        assert.equal(await pickerPane.locator('#segments-sources > summary').isVisible(), false);
        assert.equal(await segmentControls.locator('#segments-color').isVisible(), false);
        await pickerPane.locator('input[name=segment-recording][value="11"]:checked').waitFor();
        await recordingPickerLayout();
        await pickerPane.locator('.search-disclosure > summary').click();
        await pickerPane.locator('#segments-search').fill('Celá zkouška');
        await pickerPane.locator('.search-disclosure > summary').click();
        assert.equal(await pickerPane.locator('#segments-recordings label').count(), 1);
        await recordingTab.press('ArrowRight');
        assert.equal(await settingsTab.getAttribute('aria-selected'), 'true');
        assert.equal(await pickerPane.isVisible(), false);
        assert.equal(await segmentControls.locator('#segments-view').inputValue(), 'stack');
        assert.equal(await segmentControls.locator('#segments-color').inputValue(), 'song');
        assert.equal(await segmentControls.locator('#segments-scale').inputValue(), 'fit');
        assert.equal(await segmentControls.locator('#segments-zoom').count(), 0);
        const switches = await segmentControls.locator('.segments-switches').boundingBox();
        const view = await segmentControls.locator('label:has(#segments-view)').boundingBox();
        assert(switches.y + switches.height <= view.y, 'Wave and Kompaktní are above the other settings');
        await segmentControls.locator('#segments-color').selectOption('recording');
        await segmentControls.getByRole('checkbox', { name: 'Popisky', exact: true }).uncheck();
        await settingsTab.press('Home');
        assert.equal(await pickerPane.locator('#segments-search').inputValue(), 'Celá zkouška');
        assert(await pickerPane.locator('input[name=segment-recording][value="11"]').isChecked());
        await recordingTab.press('End');
        await page.evaluate(() => { window.segmentTabsBeforeResize = document.getElementById('segments-tabs'); });
        await page.locator('.shell-menu > summary').click();
        const betaLinks = page.locator('.shell-menu .shell-beta-link');
        assert.deepEqual(await betaLinks.evaluateAll(links => links.map(link => [
            link.getAttribute('href'), link.querySelector('.beta-badge')?.textContent
        ])), ['live.php', 'playlisty.php', 'srovnavac.php', 'useky.php', 'prehled.php', 'soubory.php'].map(href => [href, 'beta']));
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
        assert.match(await openLooper.getAttribute('href'), /recording_id=11.*view=looper.*time_ms=1000.*workspace=segments/);
        const crossed = sections.locator('#segments-delete, #segments-new-take, #segments-new-note, #segments-new-passage, #segments-loop');
        assert.equal(await crossed.filter({ visible: true }).count(), 0);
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
                && Math.abs(player.position - 1) < .1 && document.getElementById('segments-audio').paused;
        });
        assert(await page.evaluate(() => window.workspaceAudio === document.getElementById('looper-audio')));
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
        assert(await sections.locator('#segments-color').isVisible() && await sections.locator('.search-disclosure > summary').isVisible());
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
            assert.equal(await segmentControls.locator('#segments-color').inputValue(), 'recording');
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
        assert.equal(await page.locator('.shell-menu #show-ideas').getAttribute('aria-pressed'), 'true');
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
        assert(await tabletNav.getByRole('button', { name: 'Přehled', exact: true }).isVisible());
        assert(await page.locator('#topbar').evaluate(topbar => topbar.scrollWidth <= topbar.clientWidth + 1));
        await page.locator('#catalog-picker').click();
        assert(await drawer.locator('#collections').isVisible());
        assert.equal(await drawer.locator('#workspace-navigation').count(), 0);
        await page.locator('#catalog-close').click();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('http://vz2-workspaces.test/index.php?v=2&workspace=segments&recording_id=13');
        await ready();
        await opener.click();
        await segmentControls.locator('input[name=segment-recording][value="13"]:checked').waitFor();
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()), null);
        await segmentControls.locator('input[name=segment-recording][value="11"]').check();
        await close.click();
        holdAudio = gate();
        try {
            await segment.click();
            await openLooper.click();
            await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'loading');
            await sections.locator('[data-segment-id="t103"]').click();
            await openLooper.click();
            await page.waitForFunction(() => new URLSearchParams(location.search).get('time_ms') === '8000');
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
            const toggle = page.getByRole('button', { name: 'Nabídka mapy', exact: true });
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
        await page.getByRole('textbox', { name: 'Název sekce' }).fill('Test rozpracované mapy');
        await page.getByRole('button', { name: 'Vytvořit sekci' }).click();
        await page.locator('#tablature-reload').click();
        await page.getByRole('button', { name: 'Zůstat', exact: true }).click();
        assert(await map.getByText('Test rozpracované mapy', { exact: true }).isVisible());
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
            assert(await panel.locator(':scope > .panel-header').evaluate(header =>
                header.getBoundingClientRect().height < 65 || header.parentElement.id === 'panel-recordings'));
        }
        assert.deepEqual(errors, []);
        console.log('PASS: refresh in all eight sections; Segments and Overview maximize on desktop, tablet and mobile');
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
        await player.locator('#looper-play').click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.playing);
        const audio = await page.locator('#looper-audio').elementHandle();
        for (const [width, height] of [[390, 844], [320, 568], [740, 390], [767, 320], [768, 600], [1199, 650]]) {
            await page.setViewportSize({ width, height });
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
        await player.locator('#player-fullscreen').click();
        assert.deepEqual(await player.boundingBox(), { x: 0, y: 0, ...page.viewportSize() });
        assert(await timestamps.isVisible());
        await player.locator('#player-fullscreen').click();
        await dockedBelowContent();
        await switchTo('history');
        assert.equal(await body.isVisible(), false);
        assert(await audio.evaluate(node => node === document.getElementById('looper-audio') && !node.paused));
        assert.deepEqual(errors, []);
        console.log('PASS: mobile and tablet Looper grow upward from the bottom; timestamps, editor, menu, fullscreen and continuous audio');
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
        await page.locator('#segments-view').selectOption('single');
        await page.locator('#segments-tab-recordings').click();
        await page.locator('#segments-recordings input[value="14"]').check();
        await page.locator('#sidebar-close').click();
        await page.goBack();
        await page.locator('#player-collapse').click();
        await page.getByRole('button', { name: 'Porovnat úseky', exact: true }).click();
        await page.locator('#segments-panel [data-segment-id="recording"][aria-pressed=true]').waitFor();
        assert.equal(await page.locator('#segments-panel .segment-recording').count(), 1);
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
        assert.equal(await page.locator('#panel-tablature h2').textContent(), 'Mapa skladby');
        assert.deepEqual(errors, []);
        console.log('PASS: audio-free rehearsal preview, only Edit per recording, active Looper handoff without seeking, and manual editing in Looper');
    }
    try {
        if (mobileScroll) { await verifyMobileScroll(); return; }
        if (mobileLooper) { await verifyMobileLooper(); return; }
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
                        assert.equal(await dialog.locator('.card-help-matrix tbody td').count(), 20);
                    }
                }
                for (const link of card.links) {
                    if (visited.has(link.target)) continue;
                    await go(link.label);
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
            await contextHelp('#collection-help[data-card-help=rehearsals]', 'rehearsals_intro');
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
            assert(await dialog.locator('.card-help-controls').evaluate(n => n.inert));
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
            await page.locator('#recording-11 .recording-toggle[aria-expanded=false]').click();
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
            await page.locator('#recording-11 .recording-looper-entry').click();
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
            await page.locator('#recording-12 .recording-toggle[aria-expanded=false]').click();
            await page.locator('#recording-12 .recording-menu-toggle').click();
            await page.locator('#recording-actions-12 [data-card-help="multitrack"]').click();
            assert.equal(await title(), help.cards.multitrack_intro.title);
            await page.keyboard.press('Escape');
            await page.keyboard.press('Escape');
            await page.locator('#recording-12 [aria-label="Otevřít v Mixéru"]').click();
            await page.waitForFunction(() => window.Vz2Player.getState()?.mode === 'mixer' && window.Vz2Player.getState()?.phase === 'ready');
            await page.locator('#looper-play').click();
            await page.waitForFunction(() => window.Vz2Player.getState()?.playing);
            const beforeMixer = audioRequests;
            const state = await page.evaluate(() => window.Vz2Player.getState()?.phase);
            await player.click();
            assert.equal(await title(), help.cards.mixer_intro.title);
            await go('Hlasitost, Mute a Solo');
            assert(await dialog.locator('.card-help-controls').evaluate(n => n.inert));
            await page.keyboard.press('Escape');
            assert.equal(await page.evaluate(() => window.Vz2Player.getState()?.phase), state);
            assert.equal(audioRequests, beforeMixer);
            assert(await page.evaluate(() => window.Vz2Player.getState()?.playing));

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
        await page.locator('#song-map-content').getByRole('button', { name: 'Uložit mapu', exact: true }).click();
        await page.getByText('Mapa uložena · verze 1', { exact: true }).waitFor();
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
        assert.equal(await page.locator('#history-list .history-source-group').count(), 1, 'excerpts from one recording share one group');
        assert.equal(await page.locator('#history-list .history-source-group .history-source-title').textContent(), 'Zdroj: zkouška.wav');
        assert.deepEqual(await page.locator('#history-list .history-source-clips .history-list-text strong').allTextContents(), ['Začátek skladby', 'Další pokus'], 'excerpts are ordered by start time and use start timestamp titles');
        assert.equal(await page.locator('#history-list .history-source-clips').getByText('zkouška.wav').count(), 0, 'source filename is shown once in the group heading');
        assert.equal(await page.locator('#history-list .history-list-row').count(), 3, 'standalone clip remains its own row');
        assert.deepEqual(await page.locator('#history-list .history-list-row .history-origin-badge').allTextContents(), ['Úsek bez výstřižku', 'Úsek bez výstřižku', 'Samostatný soubor']);
        assert(await page.locator('#history-list').evaluate(list => list.scrollWidth <= list.clientWidth + 1), 'origin badges fit in the list on mobile');
        await shot('matrix-list-390');
        await page.locator('#history-list .history-list-row').first().click();
        assert.equal(await page.locator('#history-detail .history-detail-context').textContent(), 'zkouška: Zkouška 8. října × skladba: Nová skladba');
        assert.equal(await page.locator('#history-detail-title').textContent(), 'Začátek skladby');
        assert.equal(await page.locator('#history-detail .history-detail-card').count(), 2, 'source and clip use separate cards');
        const sourceCard = page.locator('#history-detail .history-detail-card').first();
        assert.equal(await sourceCard.locator('summary').textContent(), 'Původní nahrávka ze zkoušky');
        assert.equal(await sourceCard.getAttribute('open'), '', 'source card is expanded by default');
        const jump = sourceCard.getByRole('button', { name: 'Přejít na začátek úseku 00:05' });
        assert.equal(await jump.textContent(), 'Úsek 00:05–00:10');
        const lineBounds = await sourceCard.evaluate(card => ({ name: card.querySelector('.history-card-filename').getBoundingClientRect().toJSON(), jump: card.querySelector('.history-range-jump').getBoundingClientRect().toJSON() }));
        assert(Math.abs((lineBounds.name.top + lineBounds.name.bottom) / 2 - (lineBounds.jump.top + lineBounds.jump.bottom) / 2) < 8, `source filename and jump link share one row on mobile: ${JSON.stringify(lineBounds)}`);
        await sourceCard.locator('audio').evaluate(audio => { audio.load(); });
        await page.waitForFunction(() => document.querySelector('#history-detail audio').readyState >= 1);
        await sourceCard.locator('audio').evaluate(audio => { audio.currentTime = 17; });
        await jump.click();
        await page.waitForFunction(() => Math.abs(document.querySelector('#history-detail audio').currentTime - 5) < .1);
        assert.equal(await page.locator('#history-detail .history-add-clip').isVisible(), true);
        assert.equal(await page.locator('#history-detail').getByText('Úpravy').count(), 0);
        assert.equal(await page.locator('#history-detail .history-detail-body > .danger').isVisible(), true);
        await page.locator('#history-detail .history-add-clip').click();
        assert.equal(await page.locator('#history-detail .history-add-clip').isVisible(), false);
        assert.equal(await page.locator('#history-detail .history-detail-card').last().isVisible(), true);
        assert.equal(await page.locator('#history-detail select#history-clip-select').count(), 1);
        assert.equal(await page.locator('#history-detail').getByRole('button', { name: 'Připojit výstřižek' }).isDisabled(), true);
        assert.equal(await page.locator('#history-detail .vz2-audio-trigger, #history-detail .vz2-audio-collapse').count(), 0, 'Matrix detail has no separate play or collapse button');
        assert.equal(await page.locator('#history-detail .vz2-audio-transport:visible').count(), 1, 'Matrix detail shows its player immediately');
        await page.locator('#history-detail .vz2-audio-play-pause').click();
        await page.waitForFunction(() => !document.querySelector('#history-detail audio').paused);
        await shot('matrix-player-390');
        await page.setViewportSize({ width: 320, height: 844 });
        const matrixPlayerFits = await page.locator('#history-detail .vz2-audio-transport').evaluate(element => element.scrollWidth <= element.clientWidth);
        assert(matrixPlayerFits, 'Matrix player fits without horizontal scrolling at 320 px');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#history-detail [data-history-close]').click();
        await page.locator('#history-list [data-history-close]').click();
        await page.locator('td[data-song-id="2"][data-rehearsal-id="3"] .history-count').click();
        assert.equal(await page.locator('#history-list .history-list-row .history-origin-badge').textContent(), 'Úsek + výstřižek');
        await page.locator('#history-list .history-list-row').click();
        assert.equal(await page.locator('#history-detail .history-detail-card').count(), 2, 'attached clip has its own card');
        assert.equal(await page.locator('#history-detail .vz2-audio-transport:visible').count(), 1, 'closed clip card does not show a second player');
        await page.locator('#history-detail .history-detail-card').last().locator('summary').click();
        assert.equal(await page.locator('#history-detail .vz2-audio-transport:visible').count(), 2, 'opening the clip reveals its player');
        await page.locator('#history-detail [data-history-close]').click();
        await page.locator('#history-list [data-history-close]').click();
        await page.locator('td[data-song-id="1"][data-rehearsal-id="4"] .history-count').click();
        await page.locator('#history-list .history-list-row').click();
        assert.equal(await page.locator('#history-detail .history-detail-card').first().locator('summary').textContent(), 'Původní nahrávka ze zkoušky (smazána)');
        assert.equal(await page.locator('#history-detail audio').count(), 0, 'deleted recording has no player');
        await page.locator('#history-detail [data-history-close]').click();
        await page.locator('#history-list [data-history-close]').click();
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
                const layout = { clipped: name.scrollWidth > name.clientWidth + 1,
                    chevronVisible: chevronBox.right <= pickerBox.right + 1 && chevronBox.left >= nameBox.right - 1 && chevronBox.left - nameBox.right <= 12 };
                name.textContent = original;
                return layout;
            });
            assert(titleLayout.clipped && titleLayout.chevronVisible, `Long collection names should shorten while the picker arrow stays visible at ${width}`);
            const shortTitle = await page.evaluate(() => {
                const name = document.querySelector('#collection-title-name');
                const picker = document.querySelector('#catalog-picker');
                const original = name.textContent;
                name.textContent = 'Tváře';
                const nameBox = name.getBoundingClientRect();
                const pickerBox = document.querySelector('#catalog-picker').getBoundingClientRect();
                const panel = document.querySelector('#content-area > .panel:not([hidden])');
                const result = { oneLine: nameBox.height < 40, compact: pickerBox.width < innerWidth * .75,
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
                    oneRow: Math.abs((picker.top + picker.bottom) / 2 - (actions.top + actions.bottom) / 2) < 6 &&
                        Math.abs((picker.top + picker.bottom) / 2 - (fullscreen.top + fullscreen.bottom) / 2) < 6 };
            });
            assert(!fit.overflow && fit.tabWidth >= 60 && fit.tabsBelow && fit.headerHeight < 65 && fit.oneRow, `${panel}: bottom section tabs and picker should fit at 320 px: ${JSON.stringify(fit)}`);
            if (panel === 'tablature') await shot('songs-map-320');
        }
        await page.locator('[data-mobile-panel=recordings]').click();
        await page.setViewportSize({ width: 390, height: 844 });
        await switchTo('songs');
        assert.equal(await page.locator('#mobile-panels button:visible').count(), 4);
        assert.deepEqual(await page.locator('#mobile-panels .section-button-label').allTextContents(), ['Nahrávky', 'Text', 'Mapa', 'Diskuse']);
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
            assert.equal(await page.locator('#topbar .shell-menu #show-ideas').count(), 1);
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
                        sameRow: Math.abs(center('#collection-title-name') - center('#desktop-panels')) < 2,
                        sameIcon: document.querySelector('#desktop-panels [data-desktop-panel=recordings] use').getAttribute('href') === document.querySelector('#panel-recordings .panel-header use').getAttribute('href') };
                });
                assert(header.ordered && header.sameRow && header.sameIcon, `${workspace} panel controls share the information row`);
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
        await page.locator('#sidebar-open').click();
        await page.locator('#history-orientation').click(); await page.locator('#history-audio-filter').check();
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
            settings.scrollTop = settings.scrollHeight;
            return { scrolled: settings.scrollTop > 0 && list.scrollTop === 0, before, after: close.getBoundingClientRect().top };
        });
        assert(fixedNavigation.scrolled && fixedNavigation.before === fixedNavigation.after, 'Matrix settings scroll together below the fixed navigation');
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
        await page.locator('#history-controls-slot #history-orientation').waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#history-controls-slot #history-orientation').count(), 0);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator('#history-sidebar-slot #history-orientation').waitFor({ state: 'visible' });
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
        assert.equal(await page.locator('#recording-11 .recording-title').textContent(), 'zkouška.wav');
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
        await page.locator('#recording-14').getByRole('button', { name: 'Přidat krátký popisek' }).click();
        assert(await page.locator('#editor').isVisible(), 'The pencil opens the editor for a recording without a caption');
        assert.equal(await page.locator('#edit-form [name=title]').inputValue(), '');
        await page.locator('#edit-form [name=title]').fill('Nový popisek');
        await page.locator('#edit-form').getByRole('button', { name: 'Uložit' }).click();
        await page.waitForFunction(() => document.querySelector('#recording-14 .recording-caption-text')?.textContent === 'Nový popisek');
        assert(await page.locator('#recording-14').getByRole('button', { name: 'Upravit krátký popisek' }).isVisible());
        assert.equal(recordings.pop().id, 14, 'The caption fixture does not change later recording-picker tests');
        assert(await page.locator('#recording-11 .recording-caption').isVisible(), 'The short caption is visible while the recording is collapsed');
        assert.equal(await page.locator('#recording-11 .recording-caption-text').textContent(), 'Celá zkouška');
        assert.equal(await page.locator('#recording-11 .recording-author').textContent(), 'Vložil Petr');
        assert.equal(await page.locator('#recording-11 .recording-body .vz2-attribution').filter({ hasText: 'Vložil Petr' }).count(), 0);
        await shot('recording-caption-390');
        await page.locator('#recording-11 .recording-caption-edit').click();
        assert(await page.locator('#editor').isVisible(), 'The caption icon opens the existing editor');
        assert.equal(await page.locator('#edit-form [name=title]').inputValue(), 'Celá zkouška');
        await page.locator('#edit-cancel').click();
        assert.equal(await page.locator('#recording-11 .recording-heading .recording-order-controls button').count(), 2, 'Ordering arrows are beside the filename');
        assert.equal(await page.locator('#recording-11 .recording-actions:visible, #recording-11 .vz2-audio-transport:visible').count(), 0, 'Collapsed recording hides the player and action row');
        await page.locator('#recording-11 .recording-toggle').click();
        assert.equal(await page.locator('#recording-11 .recording-actions > button:visible').count(), 4, 'Looper, offline, car mode and more actions remain on mobile');
        assert.equal(await page.locator('#recording-11 .vz2-audio-trigger').count(), 0, 'No separate player disclosure button');
        assert.deepEqual(await page.locator('#recording-11 .recording-actions > button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') || button.textContent)),
            ['Otevřít v editoru', 'Podržet v zařízení', 'Poslech v autě', 'Další'], 'The action row keeps its controls');
        assert(await page.locator('#recording-11 .vz2-audio-transport').isVisible(), 'Opening the recording reveals the player');
        assert(await page.locator('#recording-11 audio').evaluate(audio => audio.paused), 'Opening the recording waits for Play');
        const playerJoin = await page.evaluate(() => {
            const actions = document.querySelector('#recording-11 .recording-actions').getBoundingClientRect();
            const player = document.querySelector('#recording-11 .vz2-inline-player').getBoundingClientRect();
            return actions.top >= player.bottom;
        });
        assert(playerJoin, 'The player precedes the action row');
        await page.locator('#recording-11 .vz2-audio-play-pause').click();
        await page.waitForFunction(() => !document.querySelector('#recording-11 audio').paused);
        await shot('recording-player-open-390');
        await page.setViewportSize({ width: 320, height: 844 });
        const narrowPlayer = await page.evaluate(() => {
            const transport = document.querySelector('#recording-11 .vz2-audio-transport');
            const actions = [...document.querySelectorAll('#recording-11 .recording-actions > button')].filter(button => button.getClientRects().length);
            const slider = transport.querySelector('input[type=range]').getBoundingClientRect();
            const play = transport.querySelector('.vz2-audio-play-pause').getBoundingClientRect();
            return { overflow: transport.scrollWidth > transport.clientWidth, height: transport.getBoundingClientRect().height,
                sliderWidth: slider.width, oneRow: Math.abs(slider.y + slider.height / 2 - play.y - play.height / 2) < 2,
                actionsFit: actions.every(button => { const box = button.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth; }) };
        });
        await shot('recording-player-open-320');
        assert(!narrowPlayer.overflow && narrowPlayer.oneRow && narrowPlayer.actionsFit && narrowPlayer.sliderWidth > 80 && narrowPlayer.height < 60,
            'Quick playback fits one row at 320 px: ' + JSON.stringify(narrowPlayer));
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#recording-11 .vz2-audio-transport input').fill('10');
        await page.waitForFunction(() => document.querySelector('#recording-11 audio').currentTime >= 9.9);
        assert.equal(await page.locator('#recording-11 .vz2-audio-transport button').count(), 1, 'Quick player only exposes play/pause');
        await page.locator('#recording-11 .vz2-audio-play-pause').click();
        assert(await page.locator('#recording-11 .vz2-audio-transport').isVisible(), 'Pause keeps the player expanded');
        await page.locator('#recording-11 .vz2-audio-play-pause').click();
        await page.waitForFunction(() => !document.querySelector('#recording-11 audio').paused);
        await page.locator('#recording-11 .recording-toggle').click();
        assert.equal(await page.locator('#recording-11 .vz2-audio-transport:visible, #recording-11 .recording-actions:visible').count(), 0, 'Collapsing the card hides player and actions');
        assert.equal(await page.locator('#recording-11 audio').evaluate(audio => audio.paused), false, 'Collapsing preserves playback');
        await page.locator('#recording-11 .recording-toggle').click();
        await page.locator('#recording-11 .vz2-audio-play-pause').click();
        assert.equal(await page.locator('#recording-11 .recording-timestamps').count(), 0, 'Timestamp controls belong to the main player');
        await shot('recording-expanded-390');
        await page.locator('#recording-11 .recording-actions').getByRole('button', { name: 'Další' }).click();
        assert.equal(await page.locator('#recording-actions-11 .recording-action-order, #recording-actions-11 .recording-action-edit').count(), 0, 'The actions dialog has no edit or ordering section');
        assert.equal(await page.locator('#recording-actions-11 .recording-action-files').getByRole('button', { name: 'Přesunout' }).count(), 1, 'Move is grouped with file actions');
        await page.locator('#recording-actions-11').getByRole('button', { name: 'Přejmenovat soubor' }).click();
        assert.equal(await page.locator('#edit-form [name=title]').inputValue(), 'zkouška.wav');
        await page.locator('#edit-form [name=title]').fill('Nový název.wav');
        await page.locator('#edit-form').getByRole('button', { name: 'Uložit' }).click();
        await page.waitForFunction(() => document.querySelector('#recording-11 .recording-title')?.textContent === 'Nový název.wav');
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
        const editor = page.locator('.vz2-annotation-editor');
        await editor.waitFor({ state: 'visible' });
        const editorBox = await editor.boundingBox();
        assert(editorBox.x >= 0 && editorBox.y >= 0 && editorBox.x + editorBox.width <= 390 && editorBox.y + editorBox.height <= 844, 'The mobile annotation editor fits the viewport');
        assert(await editor.locator('[name=label]').isVisible(), 'The caption is immediately editable');
        await shot('timestamp-editor-390');
        await editor.locator('.annotation-close').click();
        await page.locator('#looper-action-row > .looper-timestamp-actions').getByRole('button', { name: 'Otevřít časové značky' }).click();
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
        await mixerRequested.promise; await switchTo('songs'); holdMixer.release(); holdMixer = null;
        await page.waitForFunction(() => window.Vz2Player.getState()?.mode === 'mixer' && window.Vz2Player.getState()?.phase === 'ready');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator('#player-collapse').click();
        const mixerTimestamps = page.locator('#mixer-action-row').getByRole('button', { name: 'Otevřít časové značky' });
        await mixerTimestamps.click();
        await page.waitForFunction(() => {
            const button = document.querySelector('#mixer-timestamps .ts-song_start .ts-action');
            return button && !button.disabled;
        });
        await page.locator('#mixer-timestamps .ts-song_start').getByRole('button', { name: 'Smyčka' }).click();
        await page.waitForFunction(() => window.MultitrackApp.getState()?.playing);
        await page.locator('#mt-play').evaluate(button => button.click());
        await page.evaluate(() => window.MultitrackApp.seek(2.1));
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(() => window.MultitrackApp.getState()?.playing), false, 'Manual Mixer pause stops its timestamp loop');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#looper-play').click(); await page.waitForFunction(() => window.MultitrackApp.getState()?.playing);
        await switchTo('history'); await switchTo('ideas'); await switchTo('rehearsals');
        assert(await page.evaluate(() => window.MultitrackApp.getState()?.playing));
        assert.equal(await page.evaluate(() => window.MultitrackApp.getState().id), '12');
        await page.locator('#looper-options > summary').click(); await page.locator('#looper-close').click();
        assert.equal(await page.evaluate(() => window.MultitrackApp.getState()), null);
        await page.goBack();
        await page.waitForFunction(() => document.body.dataset.workspace === 'ideas');
        await page.goForward();
        await page.waitForFunction(() => document.body.dataset.workspace === 'rehearsals');
        await page.reload(); await ready();
        assert.equal(await page.locator('body').getAttribute('data-workspace'), 'rehearsals');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 8. října');
        assert.deepEqual(confirmations, [], 'Browsing must not prompt to stop playback');
        assert.deepEqual(errors, []);
        console.log('PASS: pending Mixer continues loading while browsing; playing Mixer survives navigation; Back/Forward and reload restore the workspace');

        await switchTo('songs');
        assert.equal(await page.locator('#recording-13').count(), 1, 'Home recording retains its original card');
        const rehearsalGroup = page.locator('.linked-recordings .linked-recording-group');
        assert.equal(await rehearsalGroup.count(), 1, 'Intervals from the same source appear under one recording');
        assert.equal(await rehearsalGroup.locator('.linked-recording-group-title').textContent(), 'Nový název.wav', 'The shared heading uses the current source filename');
        assert.equal(await rehearsalGroup.locator('.recording-caption-text').textContent(), 'Celá zkouška');
        assert.equal(await rehearsalGroup.locator('.recording-author').count(), 1);
        assert.equal(await rehearsalGroup.locator('.linked-recording-group-source').textContent(), 'Zkouška: Zkouška 8. října');
        assert.deepEqual(await rehearsalGroup.locator('.linked-interval-label .recording-title').allTextContents(), ['Úsek 00:05–00:10', 'Úsek 00:15–00:20'], 'Linked intervals are sorted by start time');
        assert.deepEqual(await rehearsalGroup.locator('.linked-interval-note').allTextContents(), ['Začátek skladby', 'Další pokus']);
        assert.equal(await rehearsalGroup.locator('.linked-recording-card .recording-caption, .linked-recording-card .linked-recording-context').count(), 0, 'Interval details do not repeat source metadata');
        const rehearsalInterval = rehearsalGroup.locator('.linked-recording-card').first();
        await rehearsalInterval.locator('.recording-toggle').click();
        assert.equal(await rehearsalInterval.locator('audio').count(), 1, 'The linked interval has an inline player');
        assert.equal(await rehearsalInterval.getByRole('button', { name: /Najít ve zkoušce/ }).count(), 1);
        assert.equal(await rehearsalInterval.getByRole('button', { name: /Smazat|Odstranit|Přesunout|Upravit/ }).count(), 0, 'Source management is absent from the linked card');
        await page.waitForFunction(() => {
            const audio = document.querySelector('.linked-recordings audio');
            return audio && audio.readyState >= 1 && audio.currentTime >= 4.9;
        });
        assert.equal(await rehearsalInterval.locator('.vz2-audio-trigger, .vz2-audio-collapse').count(), 0, 'The linked excerpt has no separate play or collapse button');
        assert.equal(await rehearsalInterval.locator('.vz2-audio-transport:visible').count(), 1, 'The linked excerpt shows its controls directly');
        await rehearsalInterval.locator('.vz2-audio-play-pause').click();
        await page.waitForFunction(() => !document.querySelector('.linked-recordings audio').paused);
        assert.equal(await rehearsalInterval.locator('.vz2-audio-transport input').getAttribute('max'), '5', 'The seek range covers only the excerpt');
        await rehearsalInterval.locator('.vz2-audio-play-pause').click();
        await rehearsalInterval.locator('audio').evaluate(audio => { audio.currentTime = 11; });
        await page.waitForFunction(() => document.querySelector('.linked-recordings audio').currentTime <= 10);
        await rehearsalInterval.locator('audio').evaluate(async audio => { audio.currentTime = 9.8; await Vz2Playback.play(audio); });
        await page.waitForFunction(() => {
            const audio = document.querySelector('.linked-recordings audio');
            return audio.paused && audio.currentTime >= 9.95 && audio.currentTime <= 10;
        });
        await page.locator('#recording-13 .recording-toggle').click();
        await page.locator('#recording-13 .recording-actions').getByRole('button', { name: 'Další' }).click();
        await page.locator('#recording-actions-13').getByRole('button', { name: 'Přesunout' }).click();
        assert((await page.locator('#move-links-info').textContent()).includes('matici'));
        assert.deepEqual(await page.locator('#move-form select option').allTextContents(), ['Nová skladba', 'Poslední vlak']);
        await page.locator('#move-cancel').click();
        await page.locator('.linked-recordings').getByRole('button', { name: 'Otevřít v editoru', exact: true }).first().click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        assert.equal(await page.locator('body').getAttribute('data-workspace'), 'songs');
        await verifyMobileNavigation('songs');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Nová skladba');
        await page.waitForFunction(() => window.Vz2Player.getState()?.position >= 4.9);
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()?.id), '11');
        assert.equal(await page.locator('#recording-13').count(), 1, 'The song recording stays in the folder view');
        assert.equal(new URL(page.url()).searchParams.get('collection_id'), '1');
        assert.equal(new URL(page.url()).searchParams.get('keep_collection'), '1');
        await page.reload(); await ready();
        await page.waitForFunction(() => window.Vz2Player.getState()?.phase === 'ready');
        assert.equal(await page.locator('body').getAttribute('data-workspace'), 'songs');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Nová skladba');
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()?.id), '11');
        await page.locator('.linked-recordings .recording-toggle').first().click();
        await page.locator('.linked-recordings').getByRole('button', { name: /Najít ve zkoušce/ }).first().click();
        assert.equal(await page.locator('#recording-11 .recording-toggle').getAttribute('aria-expanded'), 'true', 'The source recording opens in its rehearsal');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 8. října');
        assert.equal(await page.locator('.linked-recordings li').count(), 1, 'Rehearsal links the song-owned clip without duplicating its own card');
        const songClip = page.locator('.linked-recordings .linked-recording-card');
        await songClip.locator('.recording-toggle').click();
        assert.equal(await songClip.locator('audio').count(), 1, 'The song clip has a full inline player');
        await songClip.getByRole('button', { name: 'Otevřít v editoru', exact: true }).click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.id === '13');
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Zkouška 8. října', 'Opening the player keeps the rehearsal folder');
        await page.locator('.linked-recordings').getByRole('button', { name: /Otevřít ve skladbě/ }).click();
        assert.equal(await page.locator('#collection-title-name').textContent(), 'Nová skladba');
        assert.equal(await page.locator('#recording-13').count(), 1);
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
        assert(await page.locator('#time-link-dialog').isVisible());
        await page.locator('#time-link-copy').click();
        assert.equal(new URL(await page.evaluate(() => window.copiedTimeLink)).searchParams.has('listen'), false);
        await page.locator('#time-link-car').check();
        await page.locator('#time-link-copy').click();
        const carUrl = await page.evaluate(() => window.copiedTimeLink);
        assert.equal(new URL(carUrl).searchParams.get('listen'), '1');
        assert.equal(new URL(carUrl).searchParams.get('view'), 'audio');
        const peaksBeforeCar = peakRequests;
        await page.locator('#time-link-close').click();
        await page.setViewportSize({ width: 390, height: 780 });
        await page.locator('#looper-play').click();
        await page.waitForFunction(() => window.Vz2Player.getState()?.playing);
        await page.locator('#car-mode-menu-open').click();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.phase === 'ready');
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()), null, 'Entering car mode closes Looper');
        assert.equal(await page.evaluate(() => window.Vz2CarMode.getState().playing), false, 'Opening car mode pauses the playing Looper');
        assert.equal(peakRequests, peaksBeforeCar, 'Entering car mode does not load another waveform');
        assert(Math.abs(await page.evaluate(() => window.Vz2CarMode.getState().position) - 15) < 1, 'Entering car mode keeps the current time');
        assert.equal(await page.locator('#car-recording-name').evaluate(name => getComputedStyle(name).fontSize), '23px', 'Short filenames keep the large type');
        await page.locator('#car-close').click();
        const originalCarFileTitle = recordings[0].files[0].title;
        recordings[0].files[0].title = '261005_184052_jen_bicí_čaj_před_nahráváním';
        await page.goto(carUrl); await ready();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.phase === 'ready');
        assert(await page.locator('#car-mode').isVisible());
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()), null, 'The mobile link does not open Looper');
        assert.equal(peakRequests, peaksBeforeCar, 'Car mode does not request waveform peaks');
        assert.equal(await page.evaluate(() => window.Vz2CarMode.getState().playing), false, 'The mobile deep link waits for Play');
        assert(Math.abs(await page.evaluate(() => window.Vz2CarMode.getState().position) - 15) < 1, 'The mobile deep link keeps its time');
        assert.equal(await page.locator('.car-mode-label').innerText(), 'REŽIM\nPOSLECHU');
        assert.equal(await page.locator('#car-close').textContent(), '×');
        assert.equal(await page.locator('.car-recording-row small, .car-recording-row .car-chevron').count(), 0, 'The recording row has no old caption or arrow');
        assert.equal(await page.locator('#car-recording').textContent(), 'Změnit');
        for (const width of [390, 320]) {
            await page.setViewportSize({ width, height: 780 });
            const layout = await page.evaluate(() => {
                const box = selector => document.querySelector(selector).getBoundingClientRect();
                const header = box('.car-header'), label = box('.car-mode-label'), folder = box('#car-folder'), close = box('#car-close');
                const name = box('#car-recording-name'), change = box('#car-recording'), row = box('.car-recording-row'), transport = box('.car-transport');
                return { centered: Math.abs((folder.left + folder.right) / 2 - (header.left + header.right) / 2) < 2,
                    ordered: label.right <= folder.left && folder.right <= close.left && name.right <= change.left,
                    nameSize: parseFloat(getComputedStyle(document.querySelector('#car-recording-name')).fontSize),
                    contained: name.bottom <= row.bottom - 6 && row.bottom < transport.top,
                    lines: name.height / parseFloat(getComputedStyle(document.querySelector('#car-recording-name')).lineHeight),
                    changeWidth: change.width, changeHeight: change.height, overflow: document.querySelector('#car-mode').scrollWidth > innerWidth + 1 };
            });
            assert(layout.centered && layout.ordered && layout.nameSize === 19 && layout.contained && layout.lines <= 2.1
                && layout.changeWidth >= 90 && layout.changeHeight >= 54 && !layout.overflow,
                `Car header and recording selector fit at ${width} px: ${JSON.stringify(layout)}`);
        }
        const carName = page.locator('#car-recording-name');
        const normalName = await carName.textContent();
        await carName.evaluate(name => { name.textContent = 'VELMI_DLOUHÝ_NÁZEV_'.repeat(10) + '.wav'; });
        const extremeName = await carName.evaluate(name => ({ clipped: name.scrollHeight > name.clientHeight + 1,
            lines: name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight),
            inside: name.getBoundingClientRect().bottom < name.closest('.car-recording-row').getBoundingClientRect().bottom }));
        assert(extremeName.clipped && extremeName.lines <= 2.1 && extremeName.inside, 'Extremely long filenames are trimmed inside the recording row: ' + JSON.stringify(extremeName));
        await shot('car-name-extreme-320');
        await carName.evaluate((name, value) => { name.textContent = value; }, normalName);
        await page.locator('#car-chapter-list .car-chapter').first().waitFor();
        assert.equal(await page.locator('#car-chapter-list .car-chapter').count(), 7, 'All song starts are available');
        await page.waitForFunction(() => document.querySelector('#car-chapter-list .car-chapter.is-current')?.textContent.includes('Část 2'));
        await page.setViewportSize({ width: 320, height: 700 });
        assert(await page.evaluate(() => document.querySelector('#car-mode').scrollWidth <= innerWidth + 1 && document.querySelector('#car-chapter-list').clientHeight > 100), 'Car controls and chapters fit a narrow screen');
        await page.setViewportSize({ width: 390, height: 780 });
        await shot('car-mode-mobile');
        await page.locator('#car-back').click();
        assert(Math.abs(await page.evaluate(() => window.Vz2CarMode.getState().position) - 5) < 1);
        await page.locator('#car-forward').click();
        assert(Math.abs(await page.evaluate(() => window.Vz2CarMode.getState().position) - 15) < 1);
        await page.locator('#car-up').click();
        try { await page.waitForFunction(() => document.querySelector('#car-status').textContent.includes('Hodnocení uloženo'), undefined, { timeout: 3000 }); }
        catch (_) { throw new Error('Car rating status: ' + await page.locator('#car-status').textContent() + '; notes: ' + JSON.stringify(carNotes)); }
        assert.equal(carNotes.at(-1)?.body, '👍');
        assert(Math.abs(carNotes.at(-1).time_ms - 15000) < 1000);
        await page.locator('#car-down').click();
        await page.waitForFunction(() => document.querySelector('#car-status').textContent.includes('Hodnocení uloženo') && !document.querySelector('#car-down').disabled);
        assert.equal(carNotes.at(-1)?.body, '👎');
        await page.locator('#car-recording').click();
        await page.locator('#car-picker-folder').click();
        assert(await page.locator('#car-picker-folders').isVisible());
        await shot('car-mode-folders');
        await page.locator('[data-car-kind=song]').click();
        assert(await page.locator('#car-picker-folder-list').getByText('Nová skladba').isVisible());
        assert.equal(await page.evaluate(() => window.Vz2CarMode.getState().id), '11', 'Browsing folders leaves playback intact');
        await page.locator('[data-car-kind=rehearsal]').click();
        await page.locator('#car-picker-folder-list').getByRole('button', { name: /Zkouška 8. října/ }).click();
        assert.equal(await page.locator('#car-picker-recordings .car-picker-row').count(), 2);
        await page.locator('#car-picker-close').click();
        await page.locator('#car-chapter-list .car-chapter').filter({ hasText: 'Část 3' }).click();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.playing && window.Vz2CarMode.getState()?.position >= 19);
        await page.evaluate(() => { document.getElementById('car-audio').currentTime = 23; });
        assert.equal(await page.evaluate(() => window.Vz2CarMode.getState().playing), true, 'Song end does not stop car playback');
        await page.locator('#car-recording').click();
        await page.locator('#car-picker-recordings .car-picker-row').nth(1).click();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.id === '12' && window.Vz2CarMode.getState()?.phase === 'ready');
        assert.equal(await page.evaluate(() => window.Vz2CarMode.getState().playing), false, 'Choosing a recording in car mode waits for Play');
        assert.equal(new URL(page.url()).searchParams.get('listen'), '1', 'Selecting another recording retains car mode');
        assert((await page.locator('#car-recording-name').textContent()).includes('zkouška'));
        await page.locator('#car-close').click();
        recordings[0].files[0].title = originalCarFileTitle;
        assert.equal(new URL(page.url()).searchParams.has('listen'), false);
        assert.equal(await page.locator('#car-mode').isVisible(), false);
        await page.goto('http://vz2-workspaces.test/index.php?v=2&collection_id=3'); await ready();
        await page.locator('#car-mode-menu-open').click();
        assert(await page.locator('#car-picker-folders').isVisible(), 'The main menu car icon opens folder selection without a player');
        await page.locator('[data-car-kind=song]').click();
        await page.locator('#car-picker-folder-list').getByRole('button', { name: /Nová skladba/ }).click();
        const linkedRow = page.locator('#car-picker-recordings .car-picker-row').filter({ hasText: /Nový název|zkouška/ });
        assert.equal(await linkedRow.count(), 1, 'A linked recording appears once in the song folder');
        await linkedRow.click();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.mode === 'audio' && window.Vz2CarMode.getState()?.phase === 'ready');
        assert.equal(await page.evaluate(() => window.Vz2CarMode.getState().playing), false, 'The car mode picker does not autoplay');
        await page.locator('#car-play').click();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.playing);
        assert.equal(peakRequests, peaksBeforeCar, 'Selecting an ordinary recording in car mode skips peaks');
        await page.locator('#car-close').click();
        if (await page.locator('#recording-11 .recording-toggle').getAttribute('aria-expanded') === 'false') await page.locator('#recording-11 .recording-toggle').click();
        await page.locator('#recording-11 .recording-car-entry').click();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.id === '11' && window.Vz2CarMode.getState()?.phase === 'ready');
        assert(await page.locator('#car-mode').isVisible(), 'The recording car icon opens that recording in car mode');
        assert.equal(await page.evaluate(() => window.Vz2CarMode.getState().playing), false, 'The recording car icon waits for Play');
        await page.locator('#car-close').click();
        await page.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: value => { window.copiedTimeLink = value; return Promise.resolve(); } } });
            window.Vz2CarMode.openShare(11, '', 5000);
        });
        await page.locator('#time-link-car').check();
        await page.locator('#time-link-copy').click();
        assert.equal(new URL(await page.evaluate(() => window.copiedTimeLink)).searchParams.get('view'), 'audio', 'Inline car links use the regular audio player');
        await page.locator('#time-link-close').click();
        const oldCarUrl = new URL(carUrl); oldCarUrl.searchParams.set('view', 'looper');
        await page.goto(oldCarUrl.href); await ready();
        await page.waitForFunction(() => window.Vz2CarMode.getState()?.phase === 'ready');
        assert.equal(await page.evaluate(() => window.Vz2Player.getState()), null, 'Older car links also skip Looper');
        assert.equal(peakRequests, peaksBeforeCar, 'Older car links do not request peaks');
        assert.deepEqual(errors, []);
        console.log('PASS: car mode deep link, compact chapters, rating notes, folder chooser, and continuous playback');
    } catch (error) {
        console.error('Browser errors:', errors);
        console.error(await page.locator('#vz2-boot-status, #message').allTextContents());
        await shot('failure'); throw error;
    } finally { holdMixer?.release(); await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
