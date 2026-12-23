'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, firefox, webkit } = require('playwright');

const host = 'vz2_plays_api_test.html';
const api = 'php/ajax/vz2_plays.php';
const isDetail = url => new URL(url).searchParams.has('id');
async function withPage({ base, web, clients }, run) {
    fs.copyFileSync(path.join(__dirname, host), path.join(web, host));
    const engine = { chromium, firefox, webkit }[process.env.VZ2_PLAYS_ENGINE || 'chromium'];
    const browser = await engine.launch({ executablePath: process.env.VZ2_PLAYS_EXECUTABLE ||
        (engine === chromium ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined) });
    try {
        const page = await browser.newPage({ viewport:{ width:1320, height:950 } });
        const errors = [], requests = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('request', r => requests.push(r.url()));
        page.setDefaultTimeout(7500);
        const login = async (who = 'alice') => {
            const [name, ...parts] = clients[who].cookie.split('=');
            await page.context().addCookies([{ url:base, name, value:parts.join('=') }]);
            await page.goto(base + host);
        };
        await login();
        await run({ page, login, requests, errors });
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
}

exports.scenarios = async function (args, fixture) {
    const { ids, readList, readDetail, htmlLabel } = fixture;
    const { check } = args;
    await withPage(args, async ({ page, login, requests }) => {
        const list = page.locator('#list');
        const group = name => list.getByRole('button', { name, exact:true });
        const row = id => list.locator('[data-item="' + id + '"]');
        const detailButton = id => row(id).getByRole('button', { name:'Podrobnosti nahrávky' });
        const main = id => row(id).locator('button.vz2-plays-main');
        const search = list.getByRole('searchbox');
        const count = (detail = false) => requests.filter(url => url.includes(api) && isDetail(url) === detail).length;
        const response = pred => page.waitForResponse(r => r.url().includes(api) && pred(r.url()));
        const mount = async (context, opts = {}) => {
            const next = response(url => !isDetail(url));
            await page.evaluate(({ context, opts }) => mountPlays({ context, ...opts, ...(opts.cell ? {
                restrict: i => i.song_id === opts.cell[0] && i.rehearsal_id === opts.cell[1] } : {}) }), { context, opts });
            assert.equal((await next).status(), 200);
            await list.locator('.vz2-plays-picker, .vz2-plays-rows').first().waitFor({ state:'attached' });
            await page.waitForFunction(() => !document.querySelector('.vz2-plays-notice')?.hasAttribute('data-loading'));
        };
        const reload = () => page.evaluate(() => plays.reload());
        const view = mode => list.locator('[data-view="' + mode + '"]').click();
        const open = async name => {
            const toggle = group(name);
            if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
        };
        const details = id => row(id).locator('.vz2-plays-detail');
        const source = id => row(id).getByRole('img');
        const last = () => page.evaluate(() => playActions[playActions.length - 1]);
        const callCount = () => page.evaluate(() => playActions.length);
        const expectAction = async (model, id, action) => {
            const i = model.items[id];
            const rule = i.actions[action];
            const source = i.sources[rule.source];
            const payload = await last();
            assert.deepEqual(payload, { id, name:action, item:i, rule, source, file:model.files[source.file_id] });
        };
        const snapshots = process.env.VZ2_PLAYS_SCREENSHOTS;
        const shot = async name => { if (snapshots) await page.screenshot({ path:path.join(snapshots, name + '.png'), fullPage:true }); };
        const widths = async width => {
            await page.setViewportSize({ width:width + 24, height:900 });
            await page.locator('main').evaluate((main, width) => { main.style.width = width + 'px'; }, width);
            assert.equal(await list.locator('.vz2-plays').evaluate(el => el.clientWidth), width);
            assert(await list.evaluate(el => el.scrollWidth <= el.clientWidth));
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        };

        assert(!requests.some(r => r.includes('vz2_files') || r.includes('vz2_peaks')));
        await mount('recordings');
        const model = await readList('recordings');
        const starts = count();
        assert.equal(count(true), 0);
        assert.equal(await row(ids.timed).count(), 0);
        const noMedia = () => assert(!requests.some(r => r.includes('vz2_files') || /waveform|vz2_peaks/.test(r)));
        noMedia();
        assert.deepEqual(await list.locator('.vz2-plays-group-toggle').allTextContents(), model.groups.song.map(g => g.title));
        await open('Žádaná skladba');
        await open('Archivovaná skladba');
        await open('Bez přiřazené skladby');
        const songContainer = group('Žádaná skladba');
        const groupRows = songContainer.locator('../..').locator('[data-item]');
        assert.deepEqual(await groupRows.evaluateAll(rows => rows.map(el => el.dataset.item)),
            model.groups.song.find(g => g.collection_id === ids.song).item_ids);
        assert.equal(await row(ids.clip).count(), 0);
        assert.equal(await row(ids.multi).count(), 0);
        assert.match(await row(ids.hybrid).innerText(), /Jednostopý výstup/);
        assert.match(await row(ids.clipOnly).innerText(), /…/);
        assert.match(await row(ids.historic).innerText(), /Archivní výstřižek/);
        assert.match(await row(ids.lifecycle).innerText(), /Úsek 6/);
        assert.match(await row(ids.timed).innerText(), /Ruční začátek.*Propojený výstřižek/s);
        assert.equal(await source(ids.historic).getAttribute('aria-label'), 'Audio nedostupné');
        await widths(1200);
        await shot('01-skladby-desktop');
        await view('rehearsal');
        await open('Novější zkouška');
        const order = await group('Novější zkouška').locator('../..').locator('[data-item]').evaluateAll(rows => rows.map(el => el.dataset.item));
        assert.deepEqual(order, model.groups.rehearsal.find(g => g.collection_id === ids.rehearsal).item_ids);
        assert.deepEqual(order.slice(0, 3), [ids.original,ids.long,ids.timed]);
        assert.match(await row(ids.long).innerText(), /1:24:36/);
        assert.equal(await row(ids.timed).count(), 1);
        assert.deepEqual(await list.locator('.vz2-plays-group-toggle').allTextContents(), model.groups.rehearsal.map(g => g.title));
        await shot('02-zkousky-desktop');
        for (const width of [800,500,350,300]) await widths(width);
        await shot('03-panel-300');
        await widths(350);
        await shot('04-mobil-350');
        await widths(800);
        const opened = await callCount();
        await row(ids.timed).locator('.vz2-plays-badge').click();
        assert.equal(await callCount(), opened, 'informational badge must not trigger the main action');
        await main(ids.timed).focus();
        assert(await main(ids.timed).evaluate(el => el.matches(':focus-visible') || document.activeElement === el));
        await page.keyboard.press('Enter');
        await expectAction(model, ids.timed, 'play');
        await page.keyboard.press('Tab');
        assert.equal(await detailButton(ids.timed).evaluate(el => el === document.activeElement), true);
        await detailButton(ids.timed).press('Enter');
        await details(ids.timed).getByText('Uvnitř', { exact:false }).waitFor();
        assert.match(await details(ids.timed).innerText(), /Delší popis pro detail.*Poznámka k výstřižku/s);
        assert(!/Za koncem|Po neuzavřeném/.test(await details(ids.timed).innerText()));
        assert.equal(count(true), 1);
        await detailButton(ids.timed).click();
        await detailButton(ids.timed).click();
        assert.equal(count(true), 1);
        const menu = row(ids.timed).getByRole('button', { name:'Akce nahrávky' });
        await menu.click();
        await page.keyboard.press('Escape');
        assert.equal(await menu.evaluate(el => el === document.activeElement), true);
        assert.equal(await menu.getAttribute('aria-expanded'), 'false');
        await shot('06-detail');
        check(true, 'live API → both ordered views and lazy detail; keyboard, listed responsive widths and no startup media');

        await list.getByText('Filtr skladeb', { exact:true }).click();
        const picker = list.locator('.vz2-plays-choices');
        await picker.getByLabel('Žádaná skladba').check();
        await picker.getByLabel('Archivovaná skladba').check();
        assert.equal(await row(ids.long).count(), 0);
        await list.getByLabel('Pouze dostupné nahrávky').check();
        assert.equal(await row(ids.historic).count(), 0);
        await list.locator('.search-disclosure > summary').click();
        await search.fill('prvni PUVODNI');
        assert.equal(await row(ids.timed).count(), 1);
        await search.fill('PROPOJENY VYSTRIZEK');
        assert.equal(await list.locator('[data-item]').count(), 1);
        await search.fill('');
        await search.press('Escape');
        assert.equal(await row(ids.hybrid).count(), 1);
        await shot('05-vice-skladeb');
        await list.getByRole('button', { name:'Odebrat skladbu Archivovaná skladba' }).click();
        await picker.getByRole('button', { name:'Vymazat filtr' }).click();
        await list.getByLabel('Pouze dostupné nahrávky').uncheck();
        assert.equal(await row(ids.long).count(), 1);
        assert.equal(count(), starts);
        await view('song');
        assert.equal(await row(ids.timed).count(), 1);
        await view('rehearsal');
        assert.equal(await row(ids.timed).count(), 1);
        await detailButton(ids.historic).click();
        await details(ids.historic).getByText('Audio bylo odstraněno.').waitFor();
        await shot('07-historie-a-otevrene');
        check(true, 'live filters, accent-insensitive search of both files, independent expansion and no refetch');

        await mount('playlists');
        await open('Žádaná skladba');
        const playlist = await readList('playlists');
        assert.equal(await list.getByLabel('Pouze dostupné nahrávky').isChecked(), true);
        const clipSource = row(ids.timed);
        const beforeNode = await clipSource.elementHandle();
        const beforeScroll = await page.evaluate(() => scrollY);
        await main(ids.timed).click();
        await expectAction(playlist, ids.timed, 'add_to_playlist');
        assert(await clipSource.evaluate((el, before) => el === before, beforeNode));
        assert.equal(await page.evaluate(() => scrollY), beforeScroll);
        await clipSource.getByRole('button', { name:'Akce nahrávky' }).click();
        await clipSource.getByRole('button', { name:'Poslechnout' }).click();
        await expectAction(playlist, ids.timed, 'play');
        assert.equal(await main(ids.open).count(), 1);
        assert.equal(await main(ids.lifecycle).count(), 0);
        await shot('08-playlisty');
        await mount('segments');
        await open('Žádaná skladba');
        await main(ids.timed).click();
        await expectAction(await readList('segments'), ids.timed, 'open_original');
        await mount('matrix', { cell:[ids.song,ids.rehearsal] });
        assert.equal(await list.locator('.vz2-plays-group-toggle').count(), 0);
        assert.equal(await row(ids.oldPlay).count(), 0);
        await main(ids.timed).click();
        await expectAction(await readList('matrix'), ids.timed, 'play');
        await shot('09-matice');
        await page.evaluate(({ song, rehearsal }) => {
            const other = document.createElement('div');
            other.id = 'other';
            document.body.append(other);
            window.secondPlays = Vz2PlaysList.create(other, { context:'matrix',
                restrict: i => i.song_id === song && i.rehearsal_id === rehearsal });
        }, ids);
        await page.locator('#other [data-item="' + ids.timed + '"]').waitFor();
        await page.evaluate(() => {
            secondPlays.setRestriction(() => false);
            secondPlays.destroy();
        });
        assert.equal(await page.locator('#other .vz2-plays-watch').count(), 0);
        assert.equal(await row(ids.timed).count(), 1);
        await login('guest');
        await mount('playlists');
        await open('Žádaná skladba');
        assert.equal(await main(ids.timed).count(), 0);
        assert.equal(await row(ids.timed).getByRole('button', { name:'Akce nahrávky' }).count(), 1);
        await login();
        await mount('recordings');
        assert.equal(await list.locator('[data-view=rehearsal]').getAttribute('aria-pressed'), 'true');
        await list.getByText('Filtr skladeb', { exact:true }).click();
        await picker.getByLabel('Žádaná skladba').check();
        await list.getByLabel('Pouze dostupné nahrávky').check();
        await page.reload();
        await mount('recordings');
        assert.equal(await list.locator('[data-view=rehearsal]').getAttribute('aria-pressed'), 'true');
        assert.equal(await list.locator('.vz2-plays-chip').count(), 1);
        assert.equal(await list.getByLabel('Pouze dostupné nahrávky').isChecked(), true);
        assert.equal(await list.locator('[data-item]').count(), 0);
        await mount('recordings', { environment:'alpha' });
        assert.equal(await list.locator('[data-view=song]').getAttribute('aria-pressed'), 'true');
        await page.evaluate(() => localStorage.setItem('vz2:plays:v1:bad:recordings', '{"view":"bad","songs":[999,"2"],"availableOnly":37}'));
        await mount('recordings', { environment:'bad' });
        assert.equal(await list.locator('[data-view=song]').getAttribute('aria-pressed'), 'true');
        assert.equal(await list.locator('.vz2-plays-chip').count(), 0);
        await page.evaluate(() => Object.defineProperty(window,'localStorage',{ configurable:true, get() { throw new Error('test'); } }));
        await mount('recordings', { environment:'blocked' });
        await view('rehearsal');
        assert.equal(await list.locator('[data-view=rehearsal]').getAttribute('aria-pressed'), 'true');
        await page.evaluate(() => delete window.localStorage);
        check(true, 'all four live callback payloads, guest restriction, playlist scroll and preference isolation/fallback');

        await login();
        await mount('recordings', { environment:'lifecycle' });
        await open('Žádaná skladba');
        await open('Bez přiřazené skladby');
        const actual = async (id, fields) => {
            await reload();
            const projection = await readList('recordings');
            const item = projection.items[id];
            assert(item);
            for (const [key, value] of Object.entries(fields)) assert.deepEqual(item[key], value);
            assert.equal(await row(id).count(), 1);
            return item;
        };
        await fixture.updateLife({ songId:ids.song, start:5500, end:6000, body:htmlLabel });
        await actual(ids.lifecycle, { song_id:ids.song, label:htmlLabel, range:{ start_ms:5500,end_ms:6000,completeness:'complete' } });
        assert.equal(await row(ids.lifecycle).locator('.vz2-plays-label').textContent(), htmlLabel);
        assert.equal(await row(ids.lifecycle).locator('.vz2-plays-label :is(b,script)').count(), 0);
        await fixture.updateLife({ songId:null, start:5600, end:6200, body:'' });
        await actual(ids.lifecycle, { song_id:null, range:{ start_ms:5600,end_ms:6200,completeness:'complete' } });
        await fixture.updateLife({ songId:ids.song, start:5600, end:6200, body:'Přesunutelný pokus' });
        await actual(ids.lifecycle, { song_id:ids.song, label:'Přesunutelný pokus' });
        await fixture.attach(fixture.replacement);
        await actual(ids.lifecycle, { preferred_source:'clip' });
        assert.equal(await row(ids.replacement).count(), 0);
        await fixture.attach(fixture.alternative);
        await actual(ids.lifecycle, { preferred_source:'clip' });
        assert.equal(await row(ids.replacement).count(), 1);
        assert.equal(await row(ids.standalone).count(), 0);
        await fixture.attach(null);
        await actual(ids.lifecycle, { preferred_source:'original' });
        assert.equal(await row(ids.replacement).count(), 1);
        await fixture.detachOnly();
        assert.equal((await readDetail(ids.clipOnly)).item.preferred_source, 'clip');
        await fixture.assertBlockedDeletion();
        check(true, 'write-to-DOM stable identity, literal HTML label, attach/detach and blocked destructive deletion');

        // Capture every offline variant using the real file response and the existing IndexedDB store.
        const initial = await readDetail(ids.timed);
        const clipFile = initial.files[initial.item.sources.clip.file_id];
        const origFile = initial.files[initial.item.sources.original.file_id];
        await fixture.staleFile(clipFile);
        await page.evaluate(async file => {
            window.seedPlaysAudio = async (f, hash, validSize, prepareOnly = false) => {
                const store = idbKeyval.createStore('zkusebna-vz2-cache','audio');
                const bytes = validSize ? await (await fetch(f.url)).blob() : new Blob(['short fixture']);
                await idbKeyval.set(VZ2.cachePrefix + 'audio:' + f.id + ':' + hash, bytes, store);
                if (!prepareOnly) plays.refreshAvailability();
            };
            await seedPlaysAudio(file, 'f'.repeat(64), true, true);
            await seedPlaysAudio(file, 'e'.repeat(64), true, true);
            await seedPlaysAudio(file, file.sha256, false);
        }, clipFile);
        assert.equal(await source(ids.timed).getAttribute('aria-label'), 'Ze sítě');
        await page.evaluate(async file => seedPlaysAudio(file, file.sha256, true), clipFile);
        await row(ids.timed).getByRole('img', { name:'V zařízení' }).waitFor();
        await fixture.replaceClipAudio();
        await actual(ids.timed, { preferred_source:'clip' });
        await row(ids.timed).getByRole('img', { name:'Ze sítě' }).waitFor();
        const replaced = await readDetail(ids.timed);
        const newClip = replaced.files[clipFile.id];
        assert.notEqual(newClip.sha256, clipFile.sha256);
        assert.equal(await page.evaluate(async url => (await fetch(url)).status, clipFile.url), 409);
        await page.evaluate(async file => seedPlaysAudio(file, file.sha256, true), newClip);
        await row(ids.timed).getByRole('img', { name:'V zařízení' }).waitFor();
        await page.evaluate(async file => seedPlaysAudio(file, file.sha256, true), origFile);
        await row(ids.lifecycle).getByRole('img', { name:'V zařízení' }).waitFor();
        await row(ids.open).getByRole('img', { name:'Ze sítě' }).waitFor();
        await fixture.physicalState('clip', true);
        try {
            await actual(ids.timed, { preferred_source:'original' });
            await row(ids.timed).getByRole('img', { name:'V zařízení' }).waitFor();
            fixture.physicalState('original', true);
            try {
                await actual(ids.timed, { available:false, preferred_source:null });
                assert.equal(await source(ids.timed).getAttribute('aria-label'), 'Audio nedostupné');
            } finally { fixture.physicalState('original', false); }
        } finally { fixture.physicalState('clip', false); }
        fixture.physicalState('original', true);
        try { await actual(ids.timed, { preferred_source:'clip' }); }
        finally { fixture.physicalState('original', false); }
        await fixture.removeTimedAudio();
        await actual(ids.timed, { preferred_source:'original' });
        assert.equal((await readDetail(ids.timed)).item.sources.clip.state, 'deleted');
        assert.equal(await page.evaluate(async url => (await fetch(url)).status, clipFile.url), 410);
        fixture.verifyPlaylist();
        await page.route('**/php/ajax/vz2_plays.php?*', route => route.abort('failed'), { times:1 });
        await reload();
        assert.match(await list.getByRole('status').innerText(), /poslední načtený seznam/);
        await row(ids.timed).getByRole('img', { name:'V zařízení' }).waitFor();
        await list.getByRole('button', { name:'Zkusit znovu' }).click();
        await list.getByRole('status').waitFor({ state:'hidden' });
        check(true, 'real IndexedDB identity, hash and size; missing source permutations, actual server deletion and transient network loss');

        await page.route('**/php/ajax/vz2_plays.php?*', async route => {
            assert(isDetail(route.request().url()));
            await route.abort('failed');
        }, { times:1 });
        await detailButton(ids.timed).click();
        await details(ids.timed).getByRole('button', { name:'Zkusit znovu' }).click();
        await details(ids.timed).getByText('Uvnitř', { exact:false }).waitFor();
        await reload();
        const slow = new Promise(resolve => {
            void page.route('**/php/ajax/vz2_plays.php?*', async route => {
                const captured = await route.fetch();
                resolve(() => route.fulfill({ response:captured }).catch(() => {}));
            }, { times:1 });
        });
        await detailButton(ids.timed).click();
        const release = await slow;
        await page.evaluate(() => plays.destroy());
        await release();
        assert.equal(await list.locator('.vz2-plays').count(), 0);
        await mount('recordings', { environment:'lifecycle' });
        await open('Žádaná skladba');
        await fixture.move();
        await actual(ids.lifecycle, { rehearsal_id:ids.old });
        await fixture.deleteLifecycle();
        await reload();
        assert.equal(await row(ids.lifecycle).count(), 0);
        await readDetail(ids.lifecycle, 'recordings', 404);
        check(true, 'real detail failure/retry, delayed response after destroy, source move and intentional play deletion');
    });
};

exports.measure = async function (args, scale, id) {
    await withPage(args, async ({ page, requests }) => {
        if (scale === 'large-slow' && (process.env.VZ2_PLAYS_ENGINE || 'chromium') === 'chromium') {
            const cdp = await page.context().newCDPSession(page);
            await cdp.send('Network.emulateNetworkConditions', {
                offline:false, latency:120, downloadThroughput:2_000_000, uploadThroughput:1_000_000
            });
        }
        const metrics = await page.evaluate(async id => {
            const now = () => performance.now();
            const elapsed = start => Math.round((now() - start) * 100) / 100;
            let start = now();
            const url = 'php/ajax/vz2_plays.php?context=recordings';
            const response = await fetch(url);
            const json = await response.text();
            const http = elapsed(start);
            start = now();
            const data = JSON.parse(json);
            const parse = elapsed(start);
            start = now();
            mountPlays({ data, environment:'benchmark' });
            const init = elapsed(start);
            const count = selector => document.querySelectorAll('#list ' + selector).length;
            const collapsed = count('[data-item]');
            const initialElements = count('*');
            start = now();
            document.querySelector('.vz2-plays-group-toggle').click();
            const opening = elapsed(start);
            const expanded = count('[data-item]');
            const openedElements = count('*');
            start = now();
            document.querySelector('[data-view=rehearsal]').click();
            const view = elapsed(start);
            start = now();
            document.querySelector('.vz2-plays-available input').click();
            const filter = elapsed(start);
            document.querySelector('[data-view=song]').click();
            const input = document.querySelector('.vz2-plays-search');
            start = now();
            input.value = Object.keys(data.items).length > 1000 ? 'Pokus 2001' : 'Ruční začátek';
            input.dispatchEvent(new Event('input'));
            const search = elapsed(start);
            const matches = count('[data-item]');
            if (matches !== 1) throw Error('Vyhledávání má vrátit jednu položku, vrátilo ' + matches);
            start = now();
            const detail = await fetch(url + '&id=' + encodeURIComponent(id));
            if ((await detail.json()).item?.id !== id) throw Error('Neplatný detail v měření');
            return { items:Object.keys(data.items).length, http, parse, init, collapsed, initialElements, opening,
                expanded, openedElements, view, filter, search, matches, detail:elapsed(start) };
        }, id);
        assert.equal(metrics.collapsed, 0);
        assert.equal(requests.filter(r => r.includes(api)).length, 2);
        assert(!requests.some(r => r.includes('vz2_files') || r.includes('vz2_peaks')));
        console.log('MEASURE browser ' + scale + ' ' + JSON.stringify(metrics));
    });
};

exports.measureMatrix = async function (args, server) {
    await withPage(args, async ({ page, requests }) => {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Performance.enable');
        const metrics = async () => {
            await cdp.send('HeapProfiler.collectGarbage');
            const dom = await cdp.send('Memory.getDOMCounters');
            const sample = (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'JSHeapUsedSize');
            return { nodes:dom.nodes, listeners:dom.jsEventListeners, heapBytes:sample.value };
        };
        const before = performance.now();
        await page.goto(args.base + 'matice.php');
        await page.locator('#history-matrix table').waitFor();
        const gridMs = Math.round(performance.now()-before);
        const cells = await page.locator('#history-matrix td').count();
        assert(cells >= 2000 && server.plays >= 2500);
        const populatedCell = page.locator('#history-matrix .history-count:not(.is-empty)').first();
        const opened = performance.now();
        await populatedCell.click();
        await page.locator('#history-plays [data-item]').first().waitFor();
        const cellMs = Math.round(performance.now()-opened);
        const close = page.getByRole('button', { name:'Zavřít seznam', exact:true });
        await close.click();
        const beforeRepeated = await metrics();
        for (let i=0;i<12;i++) {
            await populatedCell.press('Enter');
            await page.locator('#history-plays [data-item]').first().waitFor();
            await close.click();
            await page.locator('#history-plays .vz2-plays').waitFor({ state:'detached' });
        }
        const afterRepeated = await metrics();
        const projections = requests.filter(r => r.includes(api) && !isDetail(r)).length;
        assert.equal(projections,1);
        assert.equal(await page.locator('#history-audio audio').count(),0);
        assert(!requests.some(r => r.includes('vz2_files') || r.includes('vz2_peaks')));
        console.log('MEASURE matrix audit ' + JSON.stringify({ ...server, cells, gridMs, cellMs,
            beforeRepeated, afterRepeated, projections }));
    });
};
