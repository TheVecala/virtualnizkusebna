'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { id, v1, text } = require('./vz2_tv21.fixture');

module.exports = async ({ base, clients, request, good, check, web }) => {
    const endpoint = 'php/ajax/vz2_content.php';
    const song = await good('admin', { action:'collection_create', kind:'song', title:'TV2.2' });
    const query = { kind:'song_map', collection_id:song.id };
    const get = async () => (await request(clients.admin, endpoint + '?' + new URLSearchParams({ action:'document', ...query }))).json();
    const map = structuredClone(v1);
    const bars = map.sections[0].bars;
    bars.push({ ...bars[0], id:id(3), detail:'', meter:{ numerator:5, denominator:4, groups:[3,2] } });
    const first = await request(clients.admin, endpoint, {
        action:'document_save', ...query, current_revision:0, body:JSON.stringify(map)
    });
    assert.equal(first.status, 200, first.text);
    assert.equal((await get()).can_edit_v2, false);
    const config = path.join(web, 'config.php'), original = fs.readFileSync(config, 'utf8');
    const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath() });
    const errors = [];
    const button = (where, name) => where.getByRole('button', { name, exact:true });
    const click = (where, name) => button(where, name).click();
    async function open(touch = false) {
        const page = await browser.newPage({ viewport:touch ? { width:390, height:844 } : { width:1440, height:940 },
            isMobile:touch, hasTouch:touch });
        page.setDefaultTimeout(20000);
        const [name, value] = clients.admin.cookie.split('=');
        await page.context().addCookies([{ name, value, url:base }]);
        await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        page.on('pageerror', e => errors.push(e.message));
        if (touch) await page.addInitScript(() => {
            Object.defineProperty(screen.orientation, 'lock', { value:() => Promise.reject(new Error('unsupported')) });
        });
        await page.goto(base + 'index.php?v=2&collection_id=' + song.id);
        await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
        if (touch) await page.locator('[data-mobile-panel=tablature]').click();
        else {
            const toggle = page.locator('[data-desktop-panel=tablature]');
            if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click();
        }
        const host = page.locator('#song-map-content'), bar = host.locator('.song-map-bar').nth(1);
        await click(host, 'Edit');
        await bar.click();
        const editor = page.locator('.song-map-editor');
        await click(editor, 'Detail taktu');
        const grid = page.locator('.beat-editor[open]');
        await grid.waitFor();
        return { page, host, bar, editor, grid, cells:grid.locator('.beat-hit'), rows:grid.locator('.beat-name'),
            keys:grid.locator('.beat-keys button'), meter:grid.getByLabel('Metrum detailu'), division:grid.getByLabel('Rytmické členění') };
    }
    try {
        const old = await open();
        assert.equal(await old.grid.locator('.beat-score').count(), 0);
        await old.page.close();
        // This config belongs exclusively to the temporary copy and database of the integration runner.
        fs.writeFileSync(config, original + "\ndefine('VZ2_SONG_MAP_V3_WRITES',true);\n");
        assert.equal((await get()).can_edit_v2, true);
        check(true, 'TV2.2: guarded server keeps original editor, isolated server explicitly enables V2');
        const { page, host, bar, editor, grid, cells, rows, keys, meter, division } = await open();
        const action = name => click(grid, name);
        const settings = grid.locator('.beat-row-settings');
        const hit = index => cells.nth(index).click();
        const confirm = async (trigger, accept, pattern) => {
            let question;
            page.once('dialog', async dialog => {
                question = dialog.message();
                if (accept) await dialog.accept();
                else await dialog.dismiss();
            });
            await trigger();
            assert.match(question, pattern);
        };
        assert.equal(await meter.inputValue(), '5/4');
        assert.equal(await division.inputValue(), 'sixteenth');
        assert.equal(await cells.count(), 60);
        assert.equal(await editor.locator('textarea').count(), 0);
        await hit(0);
        await action('Zrušit');
        await click(editor, 'Detail taktu');
        assert.equal(await cells.first().textContent(), '-');
        await hit(0);
        await action('Uložit');
        await click(editor, 'Zrušit');
        await click(editor, 'Zahodit');
        await bar.click();
        await click(editor, 'Detail taktu');
        assert.equal(await cells.first().textContent(), '-');
        check(true, 'TV2.2: inherits bar meter, no notes, cancelling grid or parent discards pending hits');

        const glyphs = ['x','X','o','O','(o)','f','-','.'];
        assert.deepEqual(await keys.allTextContents(), glyphs);
        for (const [i, glyph] of glyphs.entries()) {
            if (glyph === '-') await hit(i);
            await keys.nth(i).click();
            await hit(i);
            assert.equal(await cells.nth(i).textContent(), glyph);
        }
        await hit(8);
        await hit(19);
        assert.equal(await cells.nth(8).textContent(), '.');
        await action('Vymazat');
        assert.equal(await grid.locator('.beat-hit[data-empty=false]').count(), 0);
        await action('Zpět');
        assert.deepEqual((await cells.allTextContents()).slice(0,8), glyphs);
        await confirm(() => division.selectOption('eighth'), false, /pozice 2/);
        assert.equal(await division.inputValue(), 'sixteenth');
        await confirm(() => division.selectOption('eighth'), true, /pozice 2/);
        assert.deepEqual((await cells.allTextContents()).slice(0,5), ['x','o','(o)','-','.']);
        await action('Zpět');
        await confirm(() => meter.selectOption('3/4'), false, /pozice 20/);
        assert.equal(await meter.inputValue(), '5/4');
        await confirm(() => meter.selectOption('3/4'), true, /pozice 20/);
        assert.equal(await cells.count(), 36);
        check(true, 'TV2.2: persistent palette, ghost, erase, clear, undo and explicit loss decisions for meter and grid');

        await action('+ Řádek');
        assert.equal(await rows.last().textContent(), 'Řádek 4');
        await hit(36);
        await rows.last().click();
        const instrument = settings.locator('select');
        assert.equal(await instrument.locator('option').count(), 12);
        await instrument.selectOption('RD');
        await click(settings, 'Použít');
        await rows.last().click();
        await instrument.selectOption('HH');
        await settings.locator('input').fill('Druhá HH');
        await click(settings, 'Použít');
        await rows.last().dragTo(rows.first());
        assert.deepEqual(await rows.allTextContents(), ['Druhá HH','HH','SD','BD']);
        assert.equal(await cells.first().textContent(), '.');
        await rows.first().click();
        await confirm(() => click(settings, 'Odstranit řádek'), false, /včetně úderů/);
        await confirm(() => click(settings, 'Odstranit řádek'), true, /včetně úderů/);
        assert.equal(await rows.count(), 3);
        await action('Zpět');
        assert.equal(await rows.count(), 4);
        await rows.last().click();
        await click(settings, 'Odstranit řádek');
        assert.equal(await rows.count(), 3);
        await action('Zpět');
        check(true, 'TV2.2: add, rename, duplicate instruments, drag, remove empty or populated row and undo');
        await action('Uložit');
        await click(editor, 'Použít');
        await click(host, 'Uložit tabelaturu');
        await host.getByText('Tabelatura uložena · verze 2', { exact:true }).waitFor();
        const saved = JSON.parse((await get()).version.body);
        assert.equal(saved.schema_version, 3);
        const score = saved.details[0];
        assert.equal(saved.sections[0].bars[0].detail, text);
        assert.deepEqual(saved.sections[0].bars[1].meter, bars[1].meter);
        assert.equal(saved.sections[0].bars[1].detail.ref, score.id);
        assert.equal(score.meter.numerator, 3);
        assert.deepEqual(score.rows.map(row => row.instrument), ['HH','HH','SD','BD']);
        assert.equal(score.rows[0].cells[0], 'dot');
        assert.deepEqual(score.rows[1].cells.slice(0,8), ['cymbal','cymbalAccent','drum','drumAccent','ghost','flam',null,'dot']);
        const read = await page.evaluate(score => {
            const notation = window.Vz2BeatScore.render(score);
            return [notation.querySelectorAll('button, input, select').length,
                notation.querySelectorAll('.beat-hit')[16].textContent, notation.querySelectorAll('.beat-start').length];
        }, score);
        assert.deepEqual(read, [0,'(o)',12]);
        await page.context().close();
        const next = await open();
        assert.equal(await next.rows.first().textContent(), 'Druhá HH');
        assert.equal(await next.cells.nth(16).textContent(), '(o)');
        await next.cells.nth(1).click();
        await click(next.grid, 'Uložit');
        await click(next.editor, 'Použít');
        await click(next.host, 'Uložit tabelaturu');
        await next.host.getByText('Tabelatura uložena · verze 3', { exact:true }).waitFor();
        score.rows[0].cells[1] = 'cymbal';
        assert.deepEqual(JSON.parse((await get()).version.body), saved);
        check(true, 'TV2.2: real save, reload, second revision preserves all IDs, V1 and bar meter, read renderer has no controls');
        await next.page.context().close();
        await testTouch(await open(true), check, button);
        assert.deepEqual(errors, []);
    } finally {
        fs.writeFileSync(config, original);
        await browser.close();
    }
};

async function testTouch({page, grid, rows, keys, cells, division}, check, button) {
    for (const [width, height] of [[390,844],[844,390],[320,568],[568,320],[768,1024],[1024,768]]) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(([w,h]) => {
            const rect = document.querySelector('.beat-editor').getBoundingClientRect();
            return Math.abs(w - rect.width) < 1 && Math.abs(h - rect.height) < 1;
        }, [width, height]);
        assert(await grid.evaluate(d => d.scrollWidth <= d.clientWidth + 1 && d.scrollHeight <= d.clientHeight + 1 &&
            [...d.querySelectorAll('.beat-keys button,.beat-actions > *')].every(node => node.offsetHeight >= 40 && node.offsetWidth >= 40) &&
            [...d.querySelectorAll('.beat-hit')].every(node => node.offsetHeight >= 40 && node.offsetWidth >= 22)));
        assert(await grid.locator('.beat-viewport').evaluate(v => v.scrollWidth <= v.clientWidth + 1),
            'Ordinary 5/4 sixteenth-note bar fits the available width');
        await keys.nth(4).tap();
        await cells.nth(2).tap();
        assert.equal(await cells.nth(2).textContent(), '(o)');
        await button(grid, 'Zpět').tap();
        assert.equal(await cells.nth(2).textContent(), '-');
        if (width === 390 || width === 844) {
            const cdp = await page.context().newCDPSession(page);
            const point = async header => {
                const rect = await header.boundingBox();
                return { x:rect.x + rect.width / 2, y:rect.y + rect.height / 2 };
            };
            const from = await point(rows.first()), to = await point(rows.nth(2));
            const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
            await send('touchStart', from);
            await send('touchMove', { x:(from.x + to.x) / 2, y:(from.y + to.y) / 2 });
            await send('touchMove', to);
            // Rest on the destination before lifting, so Chromium treats this as a drop, not a fling.
            await rows.nth(2).and(grid.locator('.beat-drop')).waitFor();
            await page.waitForTimeout(250);
            await send('touchEnd');
            await rows.nth(2).filter({hasText:'Druhá HH'}).waitFor();
            assert.equal(await rows.nth(2).textContent(), 'Druhá HH');
            await cdp.detach();
            await button(grid, 'Zpět').tap();
            assert.equal(await rows.first().textContent(), 'Druhá HH');
            await rows.first().tap();
            await grid.locator('.beat-row-settings').waitFor();
            await page.keyboard.press('Escape');
            await grid.locator('.beat-row-settings').waitFor({state:'hidden'});
            assert(await grid.isVisible());
        }
        if (process.env.BEAT_SHOTS) await page.screenshot({path:'/tmp/tv22-'+width+'.png'});
    }
    check(true, 'TV2.2: simulated touch taps and drag, phone and tablet, both orientations, rejected orientation lock');
    await page.setViewportSize({ width:390, height:844 });
    await division.selectOption('thirtySecond');
    for (let i = 0; i < 17; i++) await button(grid, '+ Řádek').tap();
    assert.equal(await rows.count(), 21);
    assert(await grid.locator('.beat-viewport').evaluate(v => v.scrollHeight > v.clientHeight && v.scrollWidth > v.clientWidth));
    await cells.last().tap();
    assert.equal(await cells.last().textContent(), '(o)');
    check(true, 'TV2.2: 21 rows, two-axis scrolling, last 32nd-note cell reachable');
}
