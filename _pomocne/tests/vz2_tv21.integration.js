'use strict';
const checkScore = require('./vz2_score_reader');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {id,text,legacy,v1,v2,mixed,broken,unknown} = require('./vz2_tv21.fixture');

module.exports = async ({base,clients,request,good,db,check,web}) => {
    const endpoint = 'php/ajax/vz2_content.php';
    const song = await good('admin',{action:'collection_create',kind:'song',title:'TV2.1'});
    const query = {kind:'song_map',collection_id:song.id};
    const get = async (revision,fields={}) => (await request(clients.admin,endpoint+'?'+new URLSearchParams({
        action:'document',...query,...(revision ? {revision} : {}),...fields
    }))).json();
    const post = (body,current_revision,extra={},user='admin') => request(clients[user],endpoint,{
        action:'document_save',...query,song_map_schema:3,body:JSON.stringify(body),current_revision,...extra
    });
    const restore = (source_revision,current_revision,extra={}) => post(null,current_revision,{
        action:'document_restore',source_revision,document_id:doc,...extra
    });
    const config = path.join(web,'config.php'), original = fs.readFileSync(config,'utf8');
    // Only the disposable PHP server's config changes. The same test DB is used by both environments.
    const configure = (name,enabled) => fs.writeFileSync(config,
        original.replace("define('VZ2_ENVIRONMENT','beta')","define('VZ2_ENVIRONMENT','"+name+"')")
            + "\ndefine('VZ2_SONG_MAP_V3_WRITES',"+enabled+");\n");
    assert.equal((await post(v2,0,{VZ2_SONG_MAP_V3_WRITES:true})).status,403);
    assert.equal((await get()).document,null);
    const first = await post(legacy,0);
    assert.equal(first.status,200,first.text);
    const doc = first.json().document.id, identity = {document_id:doc};
    assert.equal(JSON.parse(first.json().version.body).sections[0].bars[0].detail,text);
    assert.equal((await post(mixed,1,identity)).status,403);
    check(true,'TV2.1: missing server flag denies schema 3 even with client override, legacy write preserves text');

    // Simulate pre-existing raw history including an unsupported and a damaged revision.
    const snapshots = [legacy,unknown,broken,v2,mixed].map(value=>JSON.stringify(value,null,2));
    snapshots.forEach((body,i)=>db('INSERT INTO vz2_document_versions(document_id,revision,body,created_by,created_at) VALUES (?,?,?,1,UTC_TIMESTAMP())',[doc,i+2,body]));
    const pointAt = rev => db('UPDATE vz2_documents SET current_revision=? WHERE id=?',[rev,doc]);
    const versions = () => db('SELECT revision,body FROM vz2_document_versions WHERE document_id=? ORDER BY revision',[doc]);
    pointAt(6);
    const before = versions();
    const errors = [];
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath()});
    try {
        const page = await browser.newPage({viewport:{width:1440,height:940}});
        const [name,value] = clients.admin.cookie.split('=');
        await page.context().addCookies([{name,value,url:base}]);
        await page.route('**/*',route=>route.request().url().startsWith(base) ? route.continue() : route.abort());
        page.on('pageerror',e=>errors.push(e.message));
        async function load() {
            await page.goto(base+'index.php?v=2&collection_id='+song.id);
            await page.waitForFunction(()=>!document.documentElement.classList.contains('vz2-booting'));
            const toggle = page.locator('[data-desktop-panel="tablature"]');
            if (await toggle.getAttribute('aria-pressed')==='false') await toggle.click();
            assert.deepEqual(errors,[]);
        }
        const host = page.locator('#song-map-content'), bars = host.locator('.song-map-bar');
        const dialog = name=>page.getByRole('dialog',{name,exact:true});
        const button = (where,name)=>where.getByRole('button',{name,exact:true});
        const click = (where,name)=>button(where,name).click();
        const field = dialog('Detail taktu').locator('textarea');
        for (const rev of [3,4]) {
            pointAt(rev);
            const unsupported = await get();
            assert(unsupported.map_error && !unsupported.can_edit);
            assert.equal(unsupported.version.body,snapshots[rev-2]);
            assert.equal((await post(v1,rev,identity)).status,400);
            assert.equal((await restore(1,rev)).status,400);
            await load();
            assert.equal(await host.locator('pre').textContent(),snapshots[rev-2]);
            assert.equal(await host.locator('[data-start-edit]').count(),0);
        }
        pointAt(6);
        check(true,'TV2.1: malformed and future snapshots preserved verbatim in read-only mode');
        for (const environment of ['alpha','beta']) {
            configure(environment,false);
            const response = await get();
            assert.equal(response.can_edit,false);
            assert.equal(response.version.body,snapshots[4]);
            for (const body of [mixed,v1,legacy]) assert.equal((await post(body,6,identity)).status,403);
            for (const rev of [1,5]) assert.equal((await restore(rev,6)).status,403);
            assert.deepEqual(versions(),before);
            const overview = (await request(clients.guest,'php/ajax/vz2_overview.php')).json().songs.find(s=>s.id===song.id);
            const live = (await request(clients.guest,'live.php?data=1&content=info&song='+song.id)).json();
            for (const songData of [overview,live]) {
                assert.deepEqual(songData.map_details,mixed.details);
                const details = songData.entries.filter(e=>e.type==='map_detail');
                assert.deepEqual(details.map(e=>e.detail_ref),[undefined,id(10),id(10),id(11)]);
                assert.equal(details[0].body,text);
                assert(details.every(e=>typeof e.body==='string' && !e.body.includes('[object Object]')));
            }
            check(true,'TV2.1: '+environment+' fixture reads mixed catalog in Overview and Live, blocks save, downgrade and restore');
        }
        await load();
        await bars.first().waitFor();
        assert.equal(await host.locator('[data-start-edit]').count(),0);
        await bars.nth(1).click();
        await checkScore(dialog('Detail taktu'),mixed.details[0]);
        await click(dialog('Detail taktu'),'Zavřít');
        const actions = page.locator('#tablature-actions');
        const menu = button(actions,'Nabídka tabelatury');
        if (await menu.isVisible()) await menu.click();
        await click(actions,'Historie tabelatury');
        const history = dialog('Historie tabelatury');
        for (const rev of [2,3,4,5,6]) {
            await click(history.locator('.song-map-history-row').nth(6-rev),'Zobrazit');
            const viewer = dialog('Verze '+rev);
            if ([3,4].includes(rev)) assert.equal(await viewer.locator('pre').textContent(),snapshots[rev-2]);
            else {
                await viewer.locator('.song-map-bar').nth(rev===6 ? 2 : 0).click();
                if (rev===2) assert.equal(await field.inputValue(),text.replace(/\r\n?/g,'\n'));
                else await checkScore(dialog('Detail taktu'),v2.details[0]);
                await click(dialog('Detail taktu'),'Zavřít');
            }
            await click(viewer,'Zavřít Verze '+rev);
        }
        await click(history,'Zavřít Historie tabelatury');
        check(true,'TV2.1: Chromium previews V1, V2, shared, damaged and future historical snapshots');

        await page.goto(base+'live.php#song='+song.id);
        await page.locator('[data-song-view="map"]').click();
        await page.locator('.simple-bar-detail').first().waitFor({state:'attached'});
        assert.equal(await page.locator('.simple-bar-detail').count(),4);
        await checkScore(page.locator('.simple-bar-detail').nth(1),mixed.details[0]);
        assert.equal(await page.locator('.simple-bar-detail pre').textContent(),text);
        await page.goto(base+'prehled.php');
        await page.locator('#overview-generate').click();
        await page.locator('.overview-map-bar').first().waitFor();
        assert.equal(await page.locator('.overview-entry-map-detail').count(),4);
        assert.equal(await page.locator('.overview-map-bar.has-detail').count(),4);
        await checkScore(page.locator('.overview-entry-map-detail').nth(1),mixed.details[0]);
        check(true,'TV2.1: mixed read-only fallback in Live and Overview excludes empty scores');

        configure('beta',true);
        assert.equal((await post(v1,6,identity)).status,409);
        assert.equal((await post(mixed,6,{...identity,song_map_schema:undefined})).status,409);
        assert.equal((await post(mixed,6,identity,'guest')).status,403);
        assert.equal((await post(mixed,5,identity)).status,409);
        assert.equal((await post(broken,6,identity)).status,400);
        for (const rev of [3,4]) assert.equal((await restore(rev,6)).status,400);
        assert.deepEqual(versions(),before);
        check(true,'TV2.1: enabled test server rejects old client, guest, conflict, damaged body and invalid restore atomically');
        await load();
        await click(host,'Edit');
        await bars.nth(1).click();
        const editor = dialog('Upravit takt');
        assert.equal(await editor.locator('textarea').count(),0);
        await click(editor,'Ride');
        await click(editor,'Použít');
        const save = async rev => {
            await click(host,'Uložit tabelaturu');
            await host.getByText('Tabelatura uložena · verze '+rev,{exact:true}).waitFor();
        };
        await save(7);
        const updated = structuredClone(mixed);
        updated.sections[0].bars[1].base='ride';
        assert.deepEqual(JSON.parse((await get()).version.body),updated);
        await bars.first().click();
        await editor.getByText('Text a poznámka',{exact:true}).click();
        await editor.locator('textarea').fill('V1 po úpravě');
        await click(editor,'Použít');
        await save(8);
        updated.sections[0].bars[0].detail='V1 po úpravě';
        assert.deepEqual(JSON.parse((await get()).version.body),updated);
        check(true,'TV2.1: Chromium saves a bar property and edits V1 without altering any V2 rows, meters or links');
        configure('alpha',true);
        assert.deepEqual(JSON.parse((await get()).version.body),updated);
        assert.equal((await restore(2,8)).status,200);
        configure('alpha',false);
        assert.equal((await restore(6,9)).status,403);
        configure('alpha',true);
        assert.equal((await restore(6,9)).status,200);
        assert.deepEqual(JSON.parse((await get()).version.body),mixed);
        assert.deepEqual(versions().slice(0,6),before);
        assert.equal(versions().length,10);
        assert.deepEqual(errors,[]);
        check(true,'TV2.1: cross-configuration reload, gate on restore source, shared identity restored in a new revision, history intact');
    } finally {
        fs.writeFileSync(config,original);
        await browser.close();
    }
};
