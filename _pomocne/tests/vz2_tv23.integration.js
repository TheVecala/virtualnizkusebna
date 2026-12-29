'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { mixed, v1, id, text } = require('./vz2_tv21.fixture');

module.exports = async ({ base, clients, request, good, check, web }) => {
    const endpoint = 'php/ajax/vz2_content.php';
    const create = title => good('admin', { action:'collection_create', kind:'song', title });
    const one = await create('TV2.3 zdroj'), two = await create('TV2.3 cíl');
    const read = async (song, revision) => {
        const response = await request(clients.admin, endpoint + '?' + new URLSearchParams({
            action:'document', kind:'song_map', collection_id:song.id, ...(revision ? { revision } : {})
        }));
        assert.equal(response.status, 200);
        return JSON.parse(response.json().version.body);
    };
    const write = (song, fields) => request(clients.admin, endpoint, {
        action:'document_save', kind:'song_map', collection_id:song.id, song_map_schema:3, current_revision:0, ...fields
    });
    const original = structuredClone(mixed);
    const empty = { ...v1.sections[0].bars[0], detail:'', id:id(8) };
    original.sections[0].bars.push(empty, { ...empty, id:id(9), meter:original.details[0].meter });
    const target = structuredClone(v1);
    target.sections[0].bars.push(empty);
    const config = path.join(web, 'config.php'), settings = fs.readFileSync(config, 'utf8');
    const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath() });
    try {
        assert.equal((await write(one, { body:JSON.stringify(original) })).status, 403);
        fs.writeFileSync(config, settings + "\ndefine('VZ2_SONG_MAP_V3_WRITES',true);\n");
        const first = await write(one, { body:JSON.stringify(original) });
        assert.equal(first.status, 200, first.text);
        assert.equal((await write(two, { body:JSON.stringify(target) })).status, 200);
        const page = await browser.newPage({viewport:{width:1440,height:940}});
        const [name, value] = clients.admin.cookie.split('=');
        await page.context().addCookies([{name,value,url:base}]);
        await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(base + 'index.php?v=2&collection_id=' + one.id);
        await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
        const toggle = page.locator('[data-desktop-panel=tablature]');
        if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click();
        const host = page.locator('#song-map-content'), bars = host.locator('.song-map-bar');
        const dialog = name => page.getByRole('dialog',{name,exact:true});
        const editor = dialog('Upravit takt'), grid = dialog('Detail taktu');
        const click = (where, name) => where.getByRole('button',{name,exact:true}).click();
        const action = name => click(host,name);
        const edit = name => click(editor,name);
        const bar = i => bars.nth(i).click();
        const save = async rev => {
            await action('Uložit tabelaturu');
            await host.getByText('Tabelatura uložena · verze '+rev,{exact:true}).waitFor();
        };
        const apply = () => action('Použít detail na vybrané takty');
        const warning = dialog('Připojit detail');
        await bar(1);
        assert.match(await grid.innerText(), /počet taktů 2/);
        await click(grid,'Zavřít');
        await action('Edit');
        await bar(1);
        assert.match(await editor.innerText(), /počet taktů 2/);
        await edit('Kopírovat detail');
        assert(await bars.nth(0).isDisabled());
        assert(await bars.nth(4).isDisabled());
        await bar(2); await bar(3); await apply();
        assert.match(await warning.innerText(), /3\/4.*4\/4/);
        await click(warning, 'Zrušit');
        assert(await host.locator('.song-map-undo').isDisabled());
        await apply();
        await click(warning, 'Připojit');
        await bar(3);
        assert.match(await editor.innerText(), /počet taktů 4/);
        await edit('Zrušit');
        await save(2);
        const shared = await read(one);
        assert.deepEqual(shared.details, original.details);
        for (const i of [2,3]) {
            assert.equal(shared.sections[0].bars[i].detail.ref, id(10));
            assert.deepEqual(shared.sections[0].bars[i].meter, original.sections[0].bars[i].meter);
        }
        check(true,'TV2.3: share with multiple targets, V1 protection, usage count, cancel and confirm mismatched meters');

        // Replacing an independent target must preserve other owners and be reversible.
        await bar(1); await edit('Kopírovat detail');
        await bar(5); await apply();
        assert.match(await warning.innerText(), /nahrazovaných vazeb je 1/);
        await click(warning, 'Připojit');
        await bar(5);
        assert.match(await editor.innerText(), /počet taktů 5/);
        await edit('Zrušit'); await action('Zpět');
        await bar(5);
        assert.equal(await editor.getByText('Upravit pro všechny').count(),0);
        await edit('Zrušit');
        await action('Úprava pasáží');
        const mismatch = dialog('Odlišné metrum');
        await bar(1); await action('Duplikovat za výběr');
        await click(mismatch,'Zrušit');
        assert.equal(await bars.count(),7);
        await action('Duplikovat za výběr');
        await click(mismatch,'Duplikovat');
        assert.equal(await bars.count(),8);
        await action('Zpět');
        await host.locator('.song-map-select-passage').first().click();
        await action('Kopírovat');
        await host.locator('.song-map-select-passage').last().click();
        await click(dialog('Vložit kopii'),'Vložit za');
        await click(mismatch,'Vložit kopii');
        assert.equal(await bars.count(),11);
        await action('Úprava detailu taktů');
        await bar(1);
        assert.match(await editor.innerText(), /počet taktů 7/);
        await edit('Zrušit'); await action('Zpět');
        assert.equal(await bars.count(),7);
        check(true,'TV2.3: overwrite a link, duplicate a bar and copy an entire section, warning and undo');

        await bar(2); await edit('Upravit pro všechny');
        await grid.locator('.beat-hit').first().click();
        await click(grid, 'Uložit'); await edit('Použít');
        await save(3);
        const updated = await read(one);
        const expected = structuredClone(shared);
        expected.details[0].rows[0].cells[0] = 'cymbal';
        assert.deepEqual(updated, expected);
        await bar(1); await edit('Osamostatnit a upravit');
        assert.equal(await grid.locator('.beat-hit').first().textContent(), 'x');
        await click(grid, 'Zrušit'); await edit('Zrušit');
        assert(await host.locator('.song-map-undo').isDisabled());
        await bar(1); await edit('Osamostatnit a upravit');
        await grid.locator('.beat-hit').nth(1).click();
        await click(grid, 'Uložit'); await edit('Použít');
        await save(4);
        const detached = await read(one);
        const fork = detached.details.at(-1);
        assert.equal(detached.details.length, 4);
        assert.equal(detached.sections[0].bars[1].detail.ref, fork.id);
        assert.notEqual(fork.id, id(10));
        assert.equal(fork.rows[0].cells[1], 'cymbal');
        assert.deepEqual(detached.details.slice(0,3), updated.details);
        check(true,'TV2.3: edit all keeps identity, independent matching score untouched, cancel or commit detach');

        const unlink = async i => {
            await bar(i); await edit('Odpojit detail'); await edit('Odpojit'); await edit('Použít');
        };
        await unlink(1);
        await action('Zpět');
        await bar(1); await edit('Detail taktu');
        assert.equal(await grid.locator('.beat-hit').nth(1).textContent(), 'x');
        await click(grid,'Zrušit'); await edit('Zrušit');
        await unlink(1);
        await unlink(2);
        await save(5);
        const reduced = await read(one);
        assert.deepEqual(reduced.details, updated.details);
        assert.equal(reduced.sections[0].bars[2].detail,'');
        assert.equal(reduced.sections[0].bars[3].detail.ref,id(10));
        assert.equal(reduced.sections[0].bars[0].detail,text);
        check(true,'TV2.3: remove one link or the last, undo restores detached ID and content, other bars intact');

        await bar(3); await edit('Kopírovat do jiné skladby');
        const songName = page.locator('#collections .collection-name').filter({hasText:'TV2.3 cíl'});
        if (!await songName.isVisible()) await page.locator('#catalog-picker').click();
        await songName.click();
        await action('Edit'); await action('Vložit nezávislou kopii');
        assert(await bars.first().isDisabled());
        await bar(1); await apply(); await click(warning,'Připojit');
        await save(2);
        const imported = await read(two);
        const foreign = imported.details[0];
        assert.notEqual(foreign.id, id(10));
        assert.deepEqual(foreign, { ...updated.details[0], id:foreign.id });
        assert.equal(imported.sections[0].bars[1].detail.ref, foreign.id);
        await bar(1); await edit('Detail taktu'); await click(grid,'Vymazat'); await click(grid,'Uložit');
        await edit('Použít'); await save(3);
        assert((await read(two)).details[0].rows.every(row => row.cells.every(hit => hit === null)));
        assert.deepEqual(await read(one), reduced);
        check(true,'TV2.3: navigate to another song in the same tab, import under new ID and edit without touching source');

        const restore = await write(one, { action:'document_restore', document_id:first.json().document.id,
            source_revision:2, current_revision:5 });
        assert.equal(restore.status,200,restore.text);
        for (const [i,snapshot] of [original,shared,updated,detached,reduced,shared].entries()) {
            assert.deepEqual(await read(one,i+1),snapshot);
        }
        assert.deepEqual(await read(one), shared);
        await page.goto(base + 'index.php?v=2&collection_id=' + one.id);
        await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
        if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click();
        await bar(1);
        assert.match(await grid.innerText(), /počet taktů 4/);
        await click(grid,'Zavřít');
        const actions = page.locator('#tablature-actions');
        const menu = actions.getByRole('button',{name:'Nabídka tabelatury'});
        if (await menu.isVisible()) await menu.click();
        await click(actions,'Historie tabelatury');
        const history = dialog('Historie tabelatury');
        await click(history.locator('.song-map-history-row').nth(2),'Zobrazit');
        const viewer = dialog('Verze 4');
        await viewer.locator('.song-map-bar').nth(2).click();
        assert.match(await grid.innerText(), /počet taktů 3/);
        assert.deepEqual(JSON.parse(await grid.locator('textarea').inputValue()),updated.details[0]);
        await click(grid,'Zavřít');
        await click(viewer,'Zavřít Verze 4');
        await click(history,'Zavřít Historie tabelatury');
        assert.deepEqual(errors,[]);
        check(true,'TV2.3: all five original revisions preserved, restore recreates shared graph as revision six');

        await page.context().close();
        const mobile = await browser.newPage({ viewport:{width:360,height:740}, isMobile:true, hasTouch:true });
        mobile.on('pageerror', e => errors.push(e.message));
        await mobile.context().addCookies([{name,value,url:base}]);
        await mobile.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        await mobile.goto(base + 'index.php?v=2&collection_id=' + one.id);
        await mobile.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
        await mobile.locator('[data-mobile-panel=tablature]').tap();
        const panel = mobile.locator('#song-map-content');
        const tap = (where, name) => where.getByRole('button',{name,exact:true}).tap();
        const phoneEditor = mobile.locator('.song-map-editor');
        await tap(panel,'Edit');
        await panel.locator('.song-map-bar').nth(1).tap();
        assert(await phoneEditor.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
        await tap(phoneEditor,'Osamostatnit a upravit');
        await tap(mobile.locator('.beat-editor[open]'),'Uložit');
        assert.match(await phoneEditor.innerText(),/Samostatná kopie/);
        await tap(phoneEditor,'Kopírovat detail');
        await tap(phoneEditor,'Použít a kopírovat');
        assert(await panel.locator('.song-map-bar').nth(1).isDisabled());
        await panel.locator('.song-map-bar').nth(3).tap();
        await tap(panel,'Použít detail na vybrané takty');
        await tap(mobile.getByRole('dialog',{name:'Připojit detail',exact:true}),'Připojit');
        await panel.locator('.song-map-bar').nth(3).tap();
        assert.match(await phoneEditor.innerText(), /počet taktů 2/);
        await tap(phoneEditor,'Zrušit');
        await tap(panel,'Zpět'); await tap(panel,'Zpět');
        assert(await panel.locator('.song-map-undo').isDisabled());
        assert.deepEqual(await read(one),shared);
        assert.deepEqual(errors,[]);
        check(true,'TV2.3: touch layout, unchanged detach, apply and copy the new identity, two undos and no implicit save');
    } finally {
        fs.writeFileSync(config,settings);
        await browser.close();
    }
};
