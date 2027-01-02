'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const Model = require('../../js/vz2-song-map-model');
const { mixed } = require('./vz2_tv21.fixture');

module.exports = async ({ base, clients, request, good, db, check, web }) => {
    const config = web + '/config.php', original = fs.readFileSync(config,'utf8');
    const configure = (enabled, env = 'beta') => fs.writeFileSync(config,
        original.replace("define('VZ2_ENVIRONMENT','beta')", "define('VZ2_ENVIRONMENT','" + env + "')") +
        "\ndefine('VZ2_SONG_MAP_V3_WRITES',true);\ndefine('VZ2_SONG_MAP_V4_WRITES'," + enabled + ");\n");
    const song = await good('admin',{ action:'collection_create', kind:'song', title:'T06 + T07' });
    const endpoint = 'php/ajax/vz2_content.php', fields = { kind:'song_map', collection_id:song.id };
    const get = async () => (await request(clients.admin,endpoint+'?'+new URLSearchParams({action:'document', ...fields}))).json();
    let document_id = null;
    const post = (body, current_revision, more = {}, user = 'admin') => request(clients[user],endpoint,{
        action:'document_save', ...fields, document_id, current_revision, song_map_schema:4, body, ...more
    });
    const restore = (rev, source_revision) => post(null, rev, { action:'document_restore', source_revision });
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath()});
    try {
        configure(false);
        const first = await post(Model.validate(mixed),0,{song_map_schema:3});
        assert.equal(first.status,200,first.text);
        document_id = first.json().document.id;
        const draft = new Model.Draft(mixed);
        draft.upgrade(Model.customMeter('4/4'), () => 'detail');
        const body = Model.serialize(draft.map);
        assert.equal((await post(body,1)).status,403);
        configure(true);
        assert.equal((await post(body,1,{song_map_schema:3})).status,409);
        assert.equal((await post(body,1,{},'guest')).status,403);
        const saved = await post(body,1);
        assert.equal(saved.status,200,saved.text);
        assert.equal((await post(body,1)).status,409);
        assert.equal((await post(Model.validate(mixed),2)).status,409);
        assert.equal((await post(body.replace('"drum_grid"', '"other"'),2)).status,400);
        configure(false,'alpha');
        assert.equal((await get()).can_edit,false);
        assert.equal((await restore(2,1)).status,403);
        configure(true,'alpha');
        assert.equal((await restore(2,1)).status,200);
        assert.deepEqual(JSON.parse((await get()).version.body),mixed);
        assert.equal((await restore(3,2)).status,200);
        assert.deepEqual(JSON.parse((await get()).version.body),JSON.parse(body));
        const rows = db('SELECT body FROM vz2_document_versions WHERE document_id=? ORDER BY revision',[document_id]);
        assert.equal(rows.length,4);
        assert.equal(rows[0].body,first.json().version.body);
        assert.equal(rows[1].body,saved.json().version.body);
        check(true,'V4 gate, stale client, guest, conflict, older and V4 restores, unchanged history');

        const page = await browser.newPage({viewport:{width:1440,height:940}});
        page.setDefaultTimeout(7000);
        const [name,value] = clients.admin.cookie.split('=');
        await page.context().addCookies([{name,value,url:base}]);
        await page.route('**/*',route=>route.request().url().startsWith(base) ? route.continue() : route.abort());
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('dialog', d => d.accept('1'));
        await page.goto(base+'index.php?v=2&collection_id='+song.id);
        const host = page.locator('#song-map-content');
        const click = (where,name) => where.getByRole('button',{name,exact:true}).click();
        await page.locator('#song-details').getByText('4/4 + 3/4').waitFor();
        const toggle = page.locator('[data-desktop-panel="tablature"]');
        if (await toggle.getAttribute('aria-pressed')==='false') await toggle.click();
        await host.locator('[data-start-edit]').click();
        await host.locator('.song-map-bar').nth(1).click();
        const bar = page.locator('.song-map-editor');
        await click(bar,'Osamostatnit a upravit');
        const grid = page.getByRole('dialog',{name:'Detail taktu',exact:true});
        await grid.getByLabel('Metrum taktu').selectOption('7/8');
        await click(grid,'Uložit');
        await click(bar,'Použít');
        await click(host,'Úprava pasáží');
        await click(host,'Metrum');
        const meter = page.getByRole('dialog',{name:'Metrum',exact:true});
        await meter.getByLabel('Rozsah').selectOption('default');
        await meter.getByLabel('Rychlá volba').selectOption('17/16');
        await click(meter,'Použít metrum');
        await click(host,'Zápis poslechem');
        await host.locator('[data-type="HH"]').click();
        const saving = page.waitForResponse(r=>r.url().endsWith('vz2_content.php') && r.request().method()==='POST');
        await click(host,'Uložit tabelaturu');
        const response = await saving;
        assert.equal(response.status(),200,await response.text());
        const result = new Model.Draft((await get()).version.body);
        assert.equal(result.sections.at(-1).bars.at(-1).meter.numerator,17);
        const edited = result.sections[0].bars[1];
        assert.equal(edited.meter.numerator,7);
        assert.equal(result.usage(edited.detail.ref),1);
        assert.equal(result.sections[1].bars[0].meter.numerator,3);
        assert.deepEqual(errors,[]);
        check(true,'Chromium edits one shared score, changes default, records and persists V4');
    } finally { fs.writeFileSync(config,original); await browser.close(); }
};
