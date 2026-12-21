'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

module.exports = async ({ base, clients, request, check, compact, song, rehearsal, old, archived, songs, rehearsals,
    ids, sourcePath, clip, original, multi, timedStart }) => {
    const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(),
        args:['--autoplay-policy=no-user-gesture-required'] });
    try {
        const page = await browser.newPage({ hasTouch:true, viewport:{ width:1440, height:1000 } });
        page.setDefaultTimeout(7500);
        const requests = [], errors = [];
        page.on('request', r => requests.push({ url:new URL(r.url()), type:r.resourceType() }));
        page.on('pageerror', e => errors.push(e.message));
        const get = id => page.locator('#' + id);
        const list = get('history-list');
        const play = id => row(id).locator('.vz2-local-play');
        const matrix = get('history-matrix');
        const row = id => list.locator('[data-item="' + id + '"]');
        const button = id => row(id).locator('button.vz2-plays-main');
        const count = (songId = song, rehearsalId = rehearsal) => matrix.locator('[data-song-id="' + songId + '"][data-rehearsal-id="' + rehearsalId + '"] button');
        const isProjection = url => url.pathname.endsWith('/vz2_plays.php') && !url.searchParams.has('id');
        const isHistory = url => url.pathname.endsWith('/vz2_history.php') && url.searchParams.get('view') === 'matrix';
        const projectionRequests = () => requests.filter(({url}) => isProjection(url));
        const details = () => requests.filter(({url}) => url.pathname.endsWith('/vz2_plays.php') && url.searchParams.has('id'));
        const media = () => requests.filter(({url,type}) => type === 'media' || /vz2_(files|peaks)\.php/.test(url.pathname));
        const shots = process.env.VZ2_MATRIX_SCREENSHOTS;
        if (shots) fs.mkdirSync(shots, { recursive:true });
        const shot = async name => { if (shots) await page.screenshot({ path:path.join(shots, name + '.png') }); };
        async function login(who, url = 'matice.php') {
            const [name, ...value] = clients[who].cookie.split('=');
            await page.context().addCookies([{ url:base, name, value:value.join('=') }]);
            await page.goto(base + url);
        }
        async function closeCell() {
            await list.getByRole('button', { name:'Zavřít seznam', exact:true }).click();
            await list.waitFor({ state:'hidden' });
            await get('history-audio').locator('audio').waitFor({ state:'detached' });
        }
        const options = id => row(id).getByRole('button', { name:'Akce nahrávky' });
        async function edit(id) {
            await options(id).click();
            await row(id).getByRole('button', { name:'Upravit vazbu', exact:true }).click();
            await get('history-detail').waitFor();
        }
        async function waitAudio(from, to) {
            await page.waitForFunction(([from, to]) => {
                const audio = document.querySelector('#history-audio audio');
                return audio && !audio.paused && audio.currentTime >= from && audio.currentTime < to;
            }, [from,to]);
        }

        await page.goto(base + 'matice.php');
        assert.equal(new URL(page.url()).searchParams.get('continue'), 'matice');
        const initialResponse = page.waitForResponse(r => isHistory(new URL(r.url())));
        const startedAt = performance.now();
        await login('admin');
        await matrix.locator('table').waitFor();
        const gridTime = Math.round(performance.now() - startedAt);
        const historyBytes = (await (await initialResponse).body()).length;
        assert.equal(await matrix.locator('td').count(), compact.songs.length * compact.rehearsals.length);
        assert.equal(await projectionRequests().length, 0);
        assert.equal(details().length, 0);
        assert.equal(media().length, 0);
        assert.equal(await get('app-shell').count(), 0);
        assert.equal(await count().textContent(), String(compact.plays.filter(p => p.song_collection_id === song
            && p.rehearsal_collection_id === rehearsal).length));
        await shot('01-desktop');
        const viewport = await matrix.evaluate(el => ({ width:el.clientWidth, tableWidth:el.scrollWidth, height:el.clientHeight,
            tableHeight:el.scrollHeight, elements:el.querySelectorAll('td').length }));
        assert(viewport.tableWidth > viewport.width && viewport.tableHeight > viewport.height);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

        await get('history-orientation').click();
        assert.equal(await matrix.locator('th').first().textContent(), 'Skladba');
        await shot('02-transpozice');
        await get('history-orientation').click();
        await count().press('Enter');
        await button(ids.linked).waitFor();
        assert.equal(await projectionRequests().length, 1);
        assert.equal(details().length, 0);
        assert.equal(media().length, 0);
        assert.equal(await list.locator('.vz2-plays-row').count(), 4);
        for (const id of [ids.open, ids.openLinked, ids.standalone, ids.multi, ids.clip]) assert.equal(await row(id).count(), 0, id);
        for (const id of [ids.linked, ids.plain, ids.clipOnly, ids.hybrid]) assert.equal(await row(id).count(), 1, id);
        assert.equal(await list.locator('.matrix-multitrack').count(), 2);
        const set = id => list.locator('.matrix-multitrack[data-play-id="' + id.split(':')[1] + '"]');
        assert.equal(await set(ids.hybrid).getByRole('link').count(), 1);
        assert(await list.locator('.vz2-plays-toolbar').isHidden());
        const mixer = set(ids.multi).getByRole('link');
        const mixerTarget = new URL(await mixer.getAttribute('href'), base);
        assert.equal(mixerTarget.searchParams.get('recording_id'), String(multi));
        assert.equal(mixerTarget.searchParams.get('view'), 'mixer');
        assert.equal(mixerTarget.searchParams.get('time_ms'), '500');
        await shot('03-sloucena-bunka');
        await page.setViewportSize({ width:820, height:900 });
        await shot('04-vice-zahrani');
        await page.setViewportSize({ width:1440, height:1000 });

        const multiDetails = set(ids.multi).getByText('Podrobnosti vícestopé nahrávky', { exact:true });
        assert.equal(requests.filter(({url}) => url.pathname.endsWith('/vz2_timestamps.php')).length, 0);
        await multiDetails.click();
        await list.getByText('Popis původní vícestopé sady.', { exact:true }).waitFor();
        await list.getByText('Poznámka k jednotlivým stopám', { exact:false }).waitFor();
        await multiDetails.click();

        await row(ids.linked).getByRole('button', { name:'Podrobnosti nahrávky' }).click();
        await row(ids.linked).getByText('Uvnitř', { exact:false }).waitFor();
        assert.equal(details().length, 1);
        assert.match(await row(ids.linked).innerText(), /Delší popis pro detail/);
        assert.doesNotMatch(await row(ids.linked).innerText(), /Za koncem/);
        await shot('05-detail-zahrani');

        const data = (await request(clients.admin, 'php/ajax/vz2_plays.php?context=matrix')).json();
        const preferred = data.files[data.items[ids.linked].sources.clip.file_id];
        assert.equal(preferred.original_name, 'Propojený výstřižek.wav');
        await play(ids.linked).press('Enter');
        await waitAudio(0, .8);
        assert.equal(await get('history-audio').locator('audio').getAttribute('src'), preferred.url);
        await play(ids.plain).press('Enter');
        await waitAudio(.5, 1.4);
        assert.equal(await get('history-audio').locator('audio').count(), 1);
        await row(ids.plain).getByText('Nahrávka dohrála.').waitFor();
        assert(await get('history-audio').locator('audio').evaluate(audio => audio.paused && audio.currentTime < 1.65));

        const source = data.files[data.items[ids.plain].sources.original.file_id];
        await page.evaluate(async file => {
            const response = await fetch(file.url);
            await Vz2Downloads.enqueue(file, { blob:await response.blob() });
        }, source);
        await row(ids.plain).getByRole('img', { name:'V zařízení' }).waitFor();
        await page.route(url => url.searchParams.get('id') === ids.plain, route => route.abort(), { times:1 });
        await play(ids.plain).press('Enter');
        await waitAudio(.5, 1.4);
        assert.match(await get('history-audio').locator('audio').getAttribute('src'), /^blob:/);
        await play(ids.plain).press('Enter'); // pause, the following Play must revalidate
        fs.renameSync(sourcePath, sourcePath + '.held');
        try {
            await play(ids.plain).press('Enter');
            await list.getByText('Audio už není dostupné.', { exact:false }).waitFor();
            assert.equal(await get('history-audio').locator('audio').count(), 0);
            await row(ids.plain).getByRole('img', { name:'Audio nedostupné' }).waitFor();
        } finally { fs.renameSync(sourcePath + '.held', sourcePath); }
        await closeCell();
        assert(await count().evaluate(el => el === document.activeElement));
        const afterDenial = projectionRequests().length;
        await count(song, old).press('Enter');
        await button(ids.old).waitFor();
        assert.equal(await row(ids.linked).count(), 0);
        assert.equal(projectionRequests().length, afterDenial);
        await closeCell();

        await count(archived).press('Enter');
        await row(ids.historic).waitFor();
        assert.equal(await button(ids.historic).getAttribute('aria-label').then(label => label.startsWith('Detail nahrávky')), true);
        await shot('06-historie-bez-audia');
        await closeCell();
        check(true, 'browser: counts, transpose, lazy flat projection, linked/clip-only/history/multi, detail, accurate playback and offline/server authorization');

        await get('history-reload').click();
        await count().press('Enter');
        await button(ids.linked).waitFor();
        const beforeEdit = projectionRequests().length;
        await edit(ids.linked);
        await get('history-clip-select').selectOption('');
        await get('history-detail').getByRole('button', { name:'Odpojit výstřižek' }).click();
        await row(ids.linked).locator('.vz2-plays-technical').filter({hasText:'První původní soubor'}).waitFor();
        assert.equal(projectionRequests().length, beforeEdit + 1);
        assert.equal(await count().textContent(), String(compact.plays.filter(p => p.song_collection_id === song
            && p.rehearsal_collection_id === rehearsal).length));
        await edit(ids.linked);
        await get('history-clip-select').selectOption(String(clip));
        await get('history-detail').getByRole('button', { name:'Připojit výstřižek' }).click();
        await row(ids.linked).locator('.vz2-plays-technical').filter({hasText:'Propojený výstřižek.wav'}).waitFor();
        await options(ids.linked).click();
        const sections = page.waitForURL(/useky\.php/);
        await row(ids.linked).getByRole('button', { name:'Otevřít v Úsecích' }).click();
        await sections;
        const params = new URL(page.url()).searchParams;
        assert.equal(params.get('recording_id'), String(original));
        assert.equal(params.get('segment_id'), 't' + timedStart);
        await page.locator('#segments-selected-title').getByText('Ruční začátek').waitFor();
        assert.equal(await page.locator('#segments-audio').evaluate(audio => audio.paused), true);
        check(true, 'browser: clip edit, same play ID/count, precise link into standalone Úseky');

        await login('admin');
        await count().press('Enter');
        await button(ids.linked).waitFor();
        const previousCount = Number(await count().textContent());
        await edit(ids.linked);
        await get('history-clip-select').selectOption('');
        await get('history-detail').getByRole('button', { name:'Odpojit výstřižek' }).click();
        await row(ids.linked).locator('.vz2-plays-technical').filter({hasText:'První původní soubor'}).waitFor();
        await edit(ids.linked);
        page.once('dialog', dialog => dialog.accept());
        await get('history-detail').getByRole('button', { name:'Odebrat úsek z historie' }).click();
        await list.waitFor();
        await row(ids.linked).waitFor({ state:'detached' });
        assert.equal(Number(await count().textContent()), previousCount - 1);
        await get('history-list-add').click();
        await get('history-add').locator('[data-candidate^="i:' + original + ':' + timedStart + ':"]').getByRole('button', { name:'Přidat' }).click();
        await get('history-add').getByRole('button', { name:'Hotovo' }).click();
        await button(ids.linked).waitFor();
        assert.equal(Number(await count().textContent()), previousCount);
        check(true, 'browser: unassignment and adding the same interval update the grid and retain play identity');

        await login('guest');
        await count().press('Enter');
        await button(ids.linked).waitFor();
        assert(await get('history-list-add').isDisabled());
        await options(ids.linked).click();
        assert.equal(await row(ids.linked).getByRole('button', { name:'Upravit vazbu' }).isDisabled(), true);
        await closeCell();
        await login('alice');
        await count().press('Enter');
        await button(ids.linked).waitFor();
        assert(await get('history-list-add').isVisible());
        await options(ids.linked).click();
        assert.equal(await row(ids.linked).getByRole('button', { name:'Upravit vazbu' }).count(), 1);
        await closeCell();

        await page.setViewportSize({ width:820, height:900 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.setViewportSize({ width:390, height:844 });
        const mobileFilter = get('history-filter').locator('summary');
        assert(await mobileFilter.locator('svg').isVisible());
        await mobileFilter.tap();
        const songsBox = get('history-song-filter'), rehearsalsBox = get('history-rehearsal-filter');
        const allSongs = get('history-song-filter-all'), allRehearsals = get('history-rehearsal-filter-all');
        assert((await rehearsalsBox.boundingBox()).x < (await songsBox.boundingBox()).x);
        for (const [box,all] of [[songsBox,allSongs],[rehearsalsBox,allRehearsals]]) {
            assert(await all.isChecked());
            assert.equal(await box.locator('input:not(:checked)').count(),0);
            await box.locator('input').first().uncheck();
            assert(await all.evaluate(el => el.indeterminate && !el.checked));
        }
        const expected = (await songsBox.locator(':checked').count()) * (await rehearsalsBox.locator(':checked').count());
        assert.equal(await matrix.locator('td').count(),expected);
        await page.reload();
        await matrix.locator('table').waitFor();
        await mobileFilter.tap();
        assert.equal(await matrix.locator('td').count(),expected);
        for (const [box,all] of [[songsBox,allSongs],[rehearsalsBox,allRehearsals]]) {
            assert(!await box.locator('input').first().isChecked());
            await all.tap();
            assert.equal(await box.locator('input:not(:checked)').count(),0);
        }
        await allSongs.uncheck();
        assert.equal(await matrix.locator('td').count(),0);
        await page.reload();
        await matrix.locator('.history-empty').waitFor();
        await mobileFilter.tap();
        assert.equal(await songsBox.locator('input:checked').count(),0);
        await songsBox.locator('label').filter({ hasText:'Žádaná skladba' }).tap();
        assert.equal(await matrix.locator('thead th').count(), 2);
        await get('history-song-filter-all').tap();
        await get('history-song-filter-close').tap();
        const audioFilter = page.locator('#history-controls .history-check');
        assert(await audioFilter.locator('svg').isVisible());
        await audioFilter.tap();
        assert(await get('history-audio-filter').isChecked());
        await audioFilter.tap();
        await shot('07-mobil');
        const edge = count(songs.at(-1), rehearsals.at(-1));
        await edge.tap();
        await list.waitFor();
        assert(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth));
        await page.keyboard.press('Escape');
        await list.waitFor({ state:'hidden' });
        assert(await edge.evaluate(el => el === document.activeElement));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.setViewportSize({ width:1440, height:1000 });
        const slow = await page.context().newCDPSession(page);
        await slow.send('Network.enable');
        await slow.send('Network.emulateNetworkConditions', {
            offline:false, latency:180, downloadThroughput:190 * 1024, uploadThroughput:80 * 1024, connectionType:'cellular3g'
        });
        const slowStart = performance.now();
        await login('admin');
        await matrix.locator('table').waitFor();
        const slowGrid = Math.round(performance.now() - slowStart);
        const beforeSlow = projectionRequests().length;
        const cellStart = performance.now();
        // A completed projection is intentionally cached. Hold the request until
        // close even when the browser takes longer to click than the network RTT.
        async function closeDuring(match, open) {
            let release;
            const gate = new Promise(resolve => { release = resolve; });
            await page.route(match, async route => {
                await gate;
                await route.continue().catch(() => {}); // The cell may already have aborted.
            }, { times:1 });
            const pending = page.waitForRequest(r => match(new URL(r.url())));
            try {
                await open();
                const request = await pending;
                const cancelled = page.waitForEvent('requestfailed', r => r === request);
                await closeCell();
                release();
                await cancelled;
            } finally { release(); }
        }
        await closeDuring(isProjection, () => count().press('Enter'));
        const firstProjection = page.waitForResponse(r => isProjection(new URL(r.url())));
        await count(song, old).press('Enter');
        await button(ids.old).waitFor();
        const cellTime = Math.round(performance.now() - cellStart);
        const projectionBytes = (await (await firstProjection).body()).length;
        assert.equal(projectionRequests().length, beforeSlow + 2);
        assert.equal(await row(ids.linked).count(), 0);
        const oldDetail = url => url.searchParams.get('id') === ids.old && url.pathname.endsWith('/vz2_plays.php');
        await closeDuring(oldDetail, () => row(ids.old).getByRole('button', { name:'Podrobnosti nahrávky' }).click());
        await count().press('Enter');
        await button(ids.linked).waitFor();
        assert.equal(await row(ids.old).count(), 0);
        assert.equal(await list.locator('.vz2-plays-detail:visible').count(), 0);
        await closeCell();
        assert.equal(await get('history-plays').locator('.vz2-plays').count(), 0);
        await slow.detach();

        await page.route(url => isProjection(url), route => route.fulfill({ status:503 }), { times:1 });
        await get('history-reload').click();
        await page.waitForFunction(() => !document.querySelector('#history-reload').disabled);
        await count().press('Enter');
        await list.getByRole('button', { name:'Zkusit znovu' }).click();
        await button(ids.linked).waitFor();
        check(true, 'browser: throttled large grid, aborted pending projection on close, aborted obsolete detail and retry');
        const toMixer = page.waitForURL(/view=mixer/);
        await set(ids.multi).getByRole('link').click();
        await toMixer;
        await page.waitForFunction(id => {
            const state = window.MultitrackApp?.getState();
            return Number(state?.id) === id && document.body.classList.contains('mix-workspace') && state.phase === 'ready';
        }, multi);
        check(true, 'browser: standalone mixer link opens the original recording in the index');

        assert.deepEqual(errors, []);
        check(true, 'browser: guest, musician, admin, tablet and mobile, edge cell, keyboard and focus restoration');
        console.log(JSON.stringify({ matrixCells:viewport.elements, historyBytes, projectionBytes, gridTimeMs:gridTime,
            slowGridTimeMs:slowGrid, slowCellTimeMs:cellTime, latencyMs:180, downloadKiBPerSecond:190, uploadKiBPerSecond:80 }));
    } finally { await browser.close(); }
};
