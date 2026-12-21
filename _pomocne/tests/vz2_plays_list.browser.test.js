'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true,
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath() });
    const files = path.resolve(__dirname, '../..');
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    page.setDefaultTimeout(5000);
    const errors = [], audioRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://plays.test/**', async route => {
        const name = new URL(route.request().url()).pathname;
        if (name.startsWith('/fixture-audio')) {
            audioRequests.push(name);
            return route.fulfill({ status: 404 });
        }
        const types = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css' };
        const target = path.join(files, name);
        try {
            await route.fulfill({ contentType: (types[path.extname(target)] || 'text/plain') + '; charset=utf-8', body: await fs.readFile(target) });
        } catch (_) { await route.fulfill({ status: 404 }); }
    });
    try {
        await page.goto('http://plays.test/_pomocne/tests/vz2_plays_preview.html');
        assert.deepEqual(errors, []);
        assert.deepEqual(await page.evaluate(() => [
            [20,1,'10. února',1], [3,2,'2. března',4], [4,2,'1. dubna',3], [4,2,'1. dubna',1]
        ].map(([id,sort_order,title,n]) => ({owner:{id,sort_order,title}, recording:{id:n,sort_order:n}}))
            .sort(Vz2PlaysModel.linkedOrder).map(r => [r.owner.id,r.recording.id])), [[4,1],[4,3],[3,4],[20,1]]);
        const root = page.locator('#list');
        const row = id => root.locator('[data-item="' + id + '"]');
        const group = name => root.getByRole('button', { name, exact:true });
        const search = root.getByRole('searchbox');
        assert.equal(await root.locator('.vz2-plays-row').count(), 0);
        await group('Sestup').click();
        assert.deepEqual(await root.locator('.vz2-plays-row').evaluateAll(rows => rows.map(row => row.dataset.item)),
            ['play:42','play:45','recording:26']);
        assert.match(await row('play:42').innerText(), /S128.*Nový závěr/s);
        assert.match(await row('play:45').innerText(), /12:45 – 17:20 · S127.mp3/);
        await root.getByRole('button', { name:'Podle zkoušek' }).click();
        assert.equal(await root.locator('.vz2-plays-row').count(), 0);
        await group('S128').click();
        assert.match(await row('recording:15').innerText(), /S128.mp3 · 1:24:36/);
        assert.equal(await row('recording:15').locator('.vz2-plays-badge').count(), 0);
        assert.match(await row('play:43').innerText(), /12:45 – \? · S128.mp3/);
        assert.match(await row('play:44').innerText(), /Nepřiřazeno/);
        assert.equal(await row('play:42').locator('.vz2-plays-badge').evaluate(el => el.style.getPropertyValue('--play-song-color')),
            await page.evaluate(() => Vz2SegmentsModel.color({ song_id:8 }, 15, 'song')));
        await root.getByRole('button', { name:'Podle skladeb' }).click();
        assert.equal(await row('play:42').count(), 1);
        await root.locator('.search-disclosure > summary').click();
        await search.fill('S128_sestup');
        assert.equal(await root.locator('.vz2-plays-row').count(), 1);
        await search.fill('s127_ztraceny');
        assert.equal(await row('play:46').count(), 1);
        assert.match(await row('play:46').innerText(), /…/);
        assert.equal(await row('play:46').locator('button.vz2-plays-main').count(), 0);
        await search.fill('');
        await search.press('Escape');
        assert.equal(await row('play:46').count(), 0);
        // Both views share filters, each retains its own expanded groups.
        await root.getByText('Filtr skladeb', { exact:true }).click();
        const choices = root.locator('.vz2-plays-choices');
        await choices.getByLabel('Kolotoč').check();
        assert.equal(await group('Sestup').count(), 0);
        await choices.getByLabel('Sestup').check();
        assert.equal(await row('play:42').count(), 1);
        await root.getByRole('button', { name:'Podle zkoušek' }).click();
        assert.equal(await row('recording:15').count(), 0);
        assert.equal(await row('play:43').count(), 1);
        assert.equal(await root.getByRole('button', { name:'Odebrat skladbu Sestup' }).count(), 1);
        await root.getByRole('button', { name:'Odebrat skladbu Sestup' }).click();
        assert.equal(await row('play:42').count(), 0);
        await root.locator('.search-disclosure > summary').click();
        await search.fill('pokus');
        assert.equal(await root.locator('.vz2-plays-row').count(), 1);
        await search.fill('');
        await search.press('Escape');
        await choices.getByRole('button', { name:'Vymazat filtr' }).click();
        assert.equal(await row('recording:15').count(), 1);
        await root.getByText('Filtr skladeb', { exact:true }).click();
        await row('play:42').getByRole('button', { name:'Podrobnosti nahrávky' }).click();
        await row('play:42').getByText('Návrat k původnímu tempu.').waitFor();
        assert.equal(await page.locator('#event').innerText(), '');
        await row('play:42').getByRole('button', { name:'Akce nahrávky' }).click();
        await page.keyboard.press('Escape');
        assert.equal(await row('play:42').getByRole('button', { name:'Akce nahrávky' }).getAttribute('aria-expanded'), 'false');
        await row('play:42').getByRole('button', { name:'Akce nahrávky' }).click();
        await row('play:42').getByRole('button', { name:'Stáhnout výstřižek' }).click();
        assert.match(await page.locator('#event').innerText(), /play:42 · download/);

        // Real IndexedDB and Vz2Downloads. An invalid version cannot produce a local dot.
        const save = async (id, correct) => page.evaluate(async ({ id, correct }) => {
            const files = Vz2PlaysFixture.fixture().files;
            const f = files[id];
            const store = idbKeyval.createStore('zkusebna-vz2-cache', 'audio');
            await idbKeyval.set(VZ2.cachePrefix + 'audio:' + id + ':' + (correct ? f.sha256 : 'wrong'), new Blob(['test']), store);
            const channel = new BroadcastChannel(VZ2.cachePrefix + 'audio-cache');
            channel.postMessage(null);
            channel.close();
        }, { id, correct });
        await save(60, false);
        assert.equal(await row('play:42').getByRole('img').getAttribute('aria-label'), 'Ze sítě');
        await save(60, true);
        await row('play:42').getByRole('img', { name:'V zařízení' }).waitFor();
        await save(49, true);
        await group('S127').click();
        assert.equal(await row('play:46').getByRole('img').getAttribute('aria-label'), 'Audio nedostupné');
        await row('play:42').locator('.vz2-plays-main').click();
        assert.match(await page.locator('#event').innerText(), /play:42 · play · 0 ms/);
        const screenshots = process.env.VZ2_PLAYS_SCREENSHOTS;
        if (screenshots) await page.screenshot({ path:path.join(screenshots,'plays-desktop.png'), fullPage:true });
        await page.setViewportSize({ width: 350, height: 750 });
        await root.getByRole('button', { name:'Podle skladeb' }).click();
        assert.equal(await row('play:42').count(), 1);
        assert(await root.evaluate(el => el.scrollWidth <= el.clientWidth));
        if (screenshots) await page.screenshot({ path:path.join(screenshots,'plays-mobile.png'), fullPage:true });

        await page.reload();
        assert.equal(await root.locator('[data-view=song]').getAttribute('aria-pressed'), 'true');
        assert.equal(await root.locator('.vz2-plays-row').count(), 0);
        await page.locator('#context').selectOption('playlists');
        await root.getByRole('button', { name:'Podle zkoušek' }).click();
        assert.equal(await root.locator('[data-view=rehearsal]').getAttribute('aria-pressed'), 'true');
        await root.getByRole('button', { name:'Podle skladeb' }).click();
        assert(await root.getByLabel('Pouze dostupné nahrávky').isChecked());
        await group('Sestup').click();
        await row('play:42').locator('.vz2-plays-main').click();
        assert.match(await page.locator('#event').innerText(), /add_to_playlist/);
        assert.equal(await row('play:42').count(), 1);
        await group('Kolotoč').click();
        assert.equal(await row('play:43').locator('button.vz2-plays-main').count(), 0);
        assert.equal(await row('play:46').count(), 0);
        await page.locator('#context').selectOption('segments');
        await group('Sestup').click();
        await row('play:42').locator('.vz2-plays-main').click();
        assert.match(await page.locator('#event').innerText(), /open_original · 312000 ms/);
        await page.locator('#context').selectOption('matrix');
        assert.equal(await root.locator('.vz2-plays-group-toggle').count(), 0);
        assert.equal(await root.locator('.vz2-plays-row').count(), 1);
        await row('play:42').locator('.vz2-plays-main').click();
        assert.match(await page.locator('#event').innerText(), /play:42 · play/);
        await page.locator('#context').selectOption('recordings');
        assert(!await root.getByLabel('Pouze dostupné nahrávky').isChecked());
        assert.equal(await root.locator('.vz2-plays-row').count(), 0);
        await root.getByLabel('Pouze dostupné nahrávky').check();
        await root.getByText('Filtr skladeb', { exact:true }).click();
        await root.locator('.vz2-plays-choices').getByLabel('Sestup').check();
        await page.reload();
        assert(await root.getByLabel('Pouze dostupné nahrávky').isChecked());
        assert.equal(await root.getByRole('button', { name:'Odebrat skladbu Sestup' }).count(), 1);
        assert.equal(await root.locator('.vz2-plays-row').count(), 0);
        console.log('PASS views, order, permissions, variants, filters, keyboard, mobile, real IndexedDB');

        const additional = await page.evaluate(async () => {
            const host = document.createElement('div'), other = document.createElement('div');
            document.body.append(host, other);
            const data = Vz2PlaysFixture.fixture();
            let detailCalls = 0, release, failList = false;
            const options = { context:'recordings', environment:'separate', data,
                loadList: async () => { if (failList) throw Error(); return data; },
                loadDetail: (id, { signal }) => {
                    detailCalls++;
                    if (detailCalls === 1) return Promise.reject(Error());
                    if (detailCalls === 3) return new Promise(resolve => { release = () => resolve(Vz2PlaysFixture.detail(data,id)); });
                    return Promise.resolve(Vz2PlaysFixture.detail(data,id));
                } };
            const list = Vz2PlaysList.create(host, options);
            const second = Vz2PlaysList.create(other, options);
            const tick = () => new Promise(resolve => setTimeout(resolve, 0));
            const find = (selector) => host.querySelector(selector);
            const open = () => find('.vz2-plays-group-toggle').click();
            const toggle = () => find('[aria-label="Podrobnosti nahrávky"]').click();
            open();
            if (detailCalls !== 0 || other.querySelector('.vz2-plays-row')) throw Error('Eager detail or shared expansion');
            toggle();
            await tick();
            find('.vz2-plays-detail button').click();
            await tick();
            if (!find('.vz2-plays-detail').textContent.includes('Dechová pauza')) throw Error('Detail retry');
            toggle(); toggle();
            if (detailCalls !== 2) throw Error('Detail not cached');
            failList = true;
            await list.reload();
            if (!find('.vz2-plays-row') || !find('.vz2-plays-notice').textContent.includes('poslední')) throw Error('Refresh lost list');
            list.setData(data);
            toggle();
            list.setData(data);
            release();
            await tick();
            if (!find('.vz2-plays-detail').hidden || find('.vz2-plays-detail').textContent) throw Error('Stale detail');
            list.setRestriction(item => item.id === 'play:42');
            if (host.querySelectorAll('.vz2-plays-row').length !== 1) throw Error('Restriction');
            let stale, current;
            list.configure({ autoLoad:false, loadList: () => new Promise(resolve => { stale = resolve; }) });
            const refreshing = list.reload();
            list.configure({ autoLoad:true, loadList: () => new Promise(resolve => { current = resolve; }) });
            current(data);
            await tick();
            stale({ ...data, items:{}, groups:{ song:[], rehearsal:[] } });
            await refreshing;
            await tick();
            if (!find('.vz2-plays-row')) throw Error('Stale list');
            list.destroy();
            second.destroy();
            if (host.children.length || other.children.length) throw Error('Destroy');
            host.remove(); other.remove();
            return detailCalls;
        });
        assert.equal(additional, 3);
        assert.deepEqual(errors, []);
        assert.deepEqual(audioRequests, []);
        const metrics = await page.evaluate(() => {
            const host = document.createElement('div');
            document.body.append(host);
            const data = Vz2PlaysFixture.fixture('recordings', true);
            const start = performance.now();
            const instance = Vz2PlaysList.create(host, { data, environment:'benchmark' });
            const init = performance.now() - start;
            const collapsed = host.querySelectorAll('.vz2-plays-row').length;
            const from = performance.now();
            host.querySelector('.vz2-plays-group-toggle').click();
            const opened = performance.now() - from;
            const rendered = host.querySelectorAll('.vz2-plays-row').length;
            const search = host.querySelector('input[type=search]');
            const filter = performance.now();
            search.value = 'Pokus 2499';
            search.dispatchEvent(new Event('input'));
            const searched = performance.now() - filter;
            const matches = host.querySelectorAll('.vz2-plays-row').length;
            instance.destroy();
            host.remove();
            return { total:Object.keys(data.items).length, collapsed, rendered, matches, init, opened, searched };
        });
        assert.equal(metrics.total, 2508);
        assert.equal(metrics.collapsed, 0);
        assert.equal(metrics.matches, 1);
        assert(metrics.rendered < metrics.total);
        console.log('MEASURE', JSON.stringify(metrics));
        console.log('PASS lazy details, refresh, lifecycle and 2,500-play benchmark');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
