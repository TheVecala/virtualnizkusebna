'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { mixed, id, text } = require('./vz2_tv21.fixture');
const checkScore = require('./vz2_score_reader');

module.exports = async ({base,clients,request,good,check,web,temp}) => {
    const song = await good('admin',{action:'collection_create',kind:'song',title:'TV2.4'});
    const map = structuredClone(mixed);
    const [first, same, blank] = map.details;
    const dense = { ...structuredClone(first),id:id(13),meter:{numerator:5,denominator:4,groups:[3,2]},
        grid:{subdivision:'thirtySecond'} };
    for (const row of dense.rows) row.cells.push(...Array(28).fill(null));
    dense.rows[0].cells[39] = 'ghost';
    dense.rows[0].label = 'Závěrečný úder <test>';
    map.details.push(dense);
    blank.rows = [structuredClone(first.rows[1])];
    const bars = map.sections[1].bars;
    bars.push({...bars[1],id:id(8)}, {...bars[2],id:id(9),detail:{ref:dense.id}});
    const config = path.join(web,'config.php'), original = fs.readFileSync(config,'utf8');
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath()});
    const errors = [];
    const query = {kind:'song_map',collection_id:song.id};
    const endpoint = 'php/ajax/vz2_content.php';
    const read = async () => (await request(clients.admin,endpoint+'?'+new URLSearchParams({action:'document',...query}))).json();
    const click = (where,name) => where.getByRole('button',{name,exact:true}).click();
    const auth = async (page,user) => {
        const [name,value] = clients[user].cookie.split('=');
        await page.context().addCookies([{name,value,url:base}]);
    };
    async function open(mobile) {
        const page = await browser.newPage({viewport:mobile ? {width:360,height:740} : {width:1440,height:940},
            isMobile:mobile,hasTouch:mobile});
        await auth(page,'admin');
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',route=>route.request().url().startsWith(base) ? route.continue() : route.abort());
        const host = page.locator('#song-map-content'), cells = host.locator('.song-map-bar');
        const dialog = name=>page.getByRole('dialog',{name,exact:true});
        const load = async () => {
            await page.goto(base+'index.php?v=2&collection_id='+song.id);
            await page.waitForFunction(()=>!document.documentElement.classList.contains('vz2-booting') ||
                document.querySelector('#vz2-boot.is-failed'));
            assert.deepEqual(errors,[]);
            assert.equal(await page.locator('#vz2-boot.is-failed').count(),0,await page.locator('#message').textContent());
            if (mobile) await page.locator('[data-mobile-panel=tablature]').click();
            else {
                const toggle = page.locator('[data-desktop-panel=tablature]');
                if (await toggle.getAttribute('aria-pressed')==='false') await toggle.click();
            }
            await cells.first().waitFor();
        };
        await load();
        const actions = page.locator('#tablature-actions');
        const menu = async label => {
            const toggle = actions.getByRole('button',{name:'Nabídka tabelatury'});
            if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
            await click(actions,label);
        };
        const frame = index => cells.nth(index).evaluate(el=>{
            const style = getComputedStyle(el,'::before');
            return [style.borderTopWidth, style.borderTopColor, getComputedStyle(el.querySelector('svg')).color];
        });
        return {page,host,cells,load,menu,frame,dialog};
    }
    const colors = 'Barvy sdílených detailů';
    try {
        fs.writeFileSync(config,original + "\ndefine('VZ2_SONG_MAP_V3_WRITES',true);\n");
        const saved = await request(clients.admin,endpoint,{...query,action:'document_save',current_revision:0,
            song_map_schema:3,body:JSON.stringify(map)});
        assert.equal(saved.status,200,saved.text);
        const {page,host,cells,load,menu,frame,dialog} = await open(false);
        const marked = index=>cells.nth(index).evaluate(el=>el.classList.contains('has-detail'));
        assert.equal(await host.locator('.song-map-bar.has-detail').count(),6);
        assert.equal(await marked(4),false);
        const ring = await frame(1);
        assert.equal(ring[0],'1px');
        await menu(colors);
        const before = await frame(1);
        assert.equal(before[0],'0px');
        assert.equal(ring[2],before[2]);
        await load();
        assert.equal((await frame(1))[0],'0px', 'Explicit opt-out survives reload');
        await menu(colors);
        assert.deepEqual(await frame(1),ring);
        assert.deepEqual(await frame(2),ring);
        assert.notEqual((await frame(3))[1],ring[1]);
        for (const i of [0,4,6]) assert.equal((await frame(i))[0],'0px');
        await page.keyboard.press('Escape');
        await page.screenshot({path:path.join(temp,'frames.png')});
        await load();
        assert.deepEqual(await frame(1),ring);
        check(true,'TV2.4: default on, persisted opt-out, per-ID 1px frames, independent content marker, no SVG recoloring, reload');

        await menu('Výpis detailů');
        const list = dialog('Výpis detailů skladby');
        const items = list.locator('.song-map-detail-item');
        assert.equal(await items.count(),0);
        await list.getByLabel('Počet taktů na řádek').selectOption('2');
        await click(list,'Zobrazit výpis');
        assert.equal(await items.count(),4);
        const useLinks = list.locator('.song-map-detail-use');
        assert.equal(await items.first().locator('pre').textContent(),text);
        await checkScore(items.nth(1),first);
        await checkScore(items.nth(2),same);
        await checkScore(items.nth(3),dense);
        assert.equal(await items.locator('button').count(),0);
        assert.deepEqual(await useLinks.nth(1).locator('button').allTextContents(),['Sloka · takt 2','Refrén · takt 3']);
        for (const unique of [true,false]) {
            const pending = page.waitForEvent('download');
            await click(list,unique ? 'TXT · unikátní detaily' : 'TXT · všechny výskyty');
            const file = await pending;
            assert.equal(file.suggestedFilename(), 'TV2-4-detaily-' + (unique ? 'unikatni' : 'vse') + '.txt');
            const body = fs.readFileSync(await file.path(),'utf8');
            assert(body.includes(text));
            assert(body.includes('TV2.4 — revize 1'));
            assert(body.includes('Závěrečný úder <test>'));
            assert.deepEqual([...body.matchAll(/D\d+ · V[12]/g)].map(m=>m[0].slice(0,3)),
                unique ? ['D01','D02','D03','D04'] : ['D01','D02','D02','D03','D03','D04']);
        }
        check(true,'T04: both downloaded TXT files preserve original V1, V2 identity, revision and order');
        await click(useLinks.nth(1),'Refrén · takt 3');
        await list.waitFor({state:'hidden'});
        assert(await cells.nth(2).evaluate(el=>el===document.activeElement));
        check(true,'TV2.4: list groups by identity, two identical scores stay distinct, links return to individual bars');

        await cells.nth(1).click();
        const detail = dialog('Detail taktu');
        await checkScore(detail,first);
        assert.equal(await detail.locator('textarea,.beat-keys,.beat-actions').count(),0);
        await detail.screenshot({path:path.join(temp,'score.png')});
        await click(detail,'Zavřít');
        await click(host,'Edit');
        assert.deepEqual(await frame(1),ring);
        await cells.nth(1).click();
        const editor = dialog('Upravit takt');
        await checkScore(editor,first);
        await click(editor,'Upravit pro všechny');
        await click(detail,'Vymazat'); await click(detail,'Uložit'); await click(editor,'Použít');
        assert.equal(await marked(1),false);
        assert.equal(await marked(2),false);
        assert.equal(await marked(3),true);
        assert.deepEqual(await frame(1),ring);
        await click(host,'Zpět');
        assert(await marked(1));
        await cells.nth(4).click();
        await checkScore(editor,blank);
        await click(editor,'Detail taktu');
        await detail.locator('.beat-hit').first().click(); await click(detail,'Uložit'); await click(editor,'Použít');
        assert(await marked(4));
        await click(host,'Zpět');
        assert.equal(await marked(4),false);
        await click(host,'Zápis poslechem');
        await cells.nth(1).click();
        await checkScore(detail,first);
        await click(detail,'Zavřít');
        check(true,'TV2.4: player, bar editor preview, listening mode and immediate content markers through undo');

        await click(host,'Úprava pasáží');
        await cells.nth(1).click();
        assert.equal(await cells.nth(1).getAttribute('aria-pressed'),'true');
        assert.equal((await frame(1))[1],ring[1]);
        assert.notEqual(await cells.nth(1).evaluate(el=>getComputedStyle(el).backgroundColor),
            await cells.nth(2).evaluate(el=>getComputedStyle(el).backgroundColor));
        await click(host,'Duplikovat za výběr');
        await click(dialog('Odlišné metrum'),'Duplikovat');
        for (const i of [1,2,3]) assert.equal((await frame(i))[1],ring[1]);
        await click(host,'Zpět');
        await menu(colors);
        assert.equal((await frame(1))[0],'0px');
        assert(await marked(1));
        await page.keyboard.press('Escape');
        await load();
        assert.equal((await frame(1))[0],'0px');
        await menu(colors);
        await auth(page,'guest');
        await load();
        assert.equal((await frame(1))[0],'0px');
        assert.equal(await host.locator('[data-start-edit]').count(),0);
        check(true,'TV2.4: selection, duplicate and undo, disabled preference persists and accounts stay isolated');
        // A 5/4 score with three rows of 40 positions reaches the initial limit at 100 uses.
        await page.evaluate(score => {
            const read = window.Vz2BeatScore.listReader([score]);
            let entry;
            for (let i=0; i<100; i++) entry = read(score.id);
            const test = document.createElement('section');
            test.id = 'long-list';
            test.append(entry,read(score.id));
            document.body.append(test);
        },dense);
        const limit = page.locator('#long-list');
        assert.equal(await limit.locator(':scope > .beat-reader').count(),1);
        const lazy = limit.locator('details');
        assert.equal(await lazy.locator('.beat-reader').count(),0);
        await lazy.evaluate(el=>{el.open=true;});
        await checkScore(lazy,dense);
        await lazy.evaluate(el=>{el.open=false;});
        await lazy.locator('.beat-reader').waitFor({state:'detached'});
        check(true,'TV2.4: long lists defer scores after 12000 cells and release them when collapsed');
        await page.context().close();

        fs.writeFileSync(config,original);
        const phone = await open(true);
        assert.equal(await phone.host.locator('[data-start-edit]').count(),0);
        assert.equal((await phone.frame(1))[0],'1px');
        await phone.cells.last().tap();
        const view = phone.dialog('Detail taktu');
        await checkScore(view,dense);
        const scroll = view.locator('.beat-reader');
        assert(await scroll.evaluate(el => el.scrollWidth > el.clientWidth && el.clientWidth > 200));
        await scroll.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
        assert(await scroll.evaluate(el=>{
            const box = el.getBoundingClientRect();
            const header = el.querySelector('.beat-name').getBoundingClientRect();
            const end = el.querySelectorAll('.beat-hit')[39].getBoundingClientRect();
            return header.left >= box.left && end.right <= box.right + 1 && end.left > header.right;
        }));
        await phone.page.screenshot({path:path.join(temp,'phone.png')});
        await click(view,'Zavřít');
        check(true,'TV2.4: disabled server writes, mobile read-only controls, dense score scroll and sticky labels');

        for (const route of ['prehled.php','live.php#song='+song.id,'soubory.php']) {
            await phone.page.goto(base+route);
            if (route==='prehled.php') {
                await phone.page.locator('#overview-generate').click();
                const entries = phone.page.locator('.overview-entry-map-detail');
                await checkScore(entries.last(),dense);
                assert.equal(await entries.count(),4);
                const toggle = phone.page.getByRole('checkbox',{name:'Jen unikátní detaily'});
                assert(await toggle.isChecked());
                const repeated = entries.nth(1);
                assert((await repeated.textContent()).includes('Sloka · takt 2'));
                assert((await repeated.textContent()).includes('Refrén · takt 3'));
                await toggle.uncheck();
                assert.equal(await entries.count(),6);
                await toggle.check();
                assert.equal(await entries.count(),4);
            } else if (route==='soubory.php') {
                const file = phone.page.locator('button[data-preview*="kind=song_map"]');
                await file.evaluate(node=>{
                    for (let parent=node.parentElement;parent;parent=parent.parentElement) if (parent.tagName==='DETAILS') parent.open=true;
                });
                await file.click();
                await phone.page.locator('#file-preview .beat-reader').first().waitFor();
                assert.equal(await phone.page.locator('#file-preview .beat-reader').count(),3);
                assert.deepEqual(JSON.parse(await phone.page.locator('#file-preview details pre').textContent()),map);
            } else {
                await phone.page.locator('[data-song-view="map"]').click();
                const jump = phone.page.getByRole('button',{name:'Refrén · takt 3',exact:true});
                await jump.click();
                assert(await phone.page.locator('.simple-bar').nth(2).evaluate(node=>node===document.activeElement));
                const barsToggle = phone.page.getByRole('checkbox',{name:'Zobrazit takty',exact:true});
                await barsToggle.uncheck();
                assert(await jump.isDisabled());
                await barsToggle.check();
                const entries = phone.page.locator('.simple-bar-detail');
                await checkScore(entries.last(),dense);
                assert.equal(await entries.count(),4);
                const toggle = phone.page.getByRole('checkbox',{name:'Jen unikátní detaily'});
                assert(await toggle.isChecked());
                const repeated = entries.nth(1);
                assert((await repeated.textContent()).includes('Sloka · takt 2'));
                assert((await repeated.textContent()).includes('Refrén · takt 3'));
                await toggle.uncheck();
                assert.equal(await entries.count(),6);
                await toggle.check();
                assert.equal(await entries.count(),4);
            }
            assert(await phone.page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),route);
        }
        assert.equal((await read()).document.current_revision,1);
        assert.deepEqual(JSON.parse((await read()).version.body),map);
        assert.deepEqual(errors,[]);
        check(true,'TV2.4: mobile Overview, Live and Files, source data available, no horizontal page overflow or document writes');
    } finally {
        fs.writeFileSync(config,original);
        await browser.close();
    }
};
