'use strict';
// Run with VZ2_TEST_SUITE=hotfix01 in the isolated HTTP/MariaDB harness.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

module.exports = async ({base,clients,good,request,upload,wav,check}) => {
    const collection = await good('admin',{action:'collection_create',kind:'rehearsal',title:'Zkouška'});
    const file = await upload('alice',collection.id,'Zkouška','single',['test.wav'],[wav(10)]);
    assert.equal(file.status,201,file.text);
    const id = file.json().id, endpoint = 'php/ajax/vz2_timestamps.php';
    const list = async () => (await request(clients.admin,endpoint+'?recording_id='+id)).json();
    async function write(who, fields) {
        const response = await request(clients[who],endpoint,{recording_id:id,timestamps_revision:(await list()).timestamps_revision,...fields});
        assert(response.status < 300,response.text);
        return response.json();
    }
    const take = await write('alice',{action:'save_interval',kind:'song_start',time_ms:0,end_time_ms:9000,body:'Sloka'});
    const parent = take.created_timestamp_id;
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath()});
    const errors = [];
    async function open(path,width=1440,height=900) {
        const page = await browser.newPage({viewport:{width,height},hasTouch:width<800,isMobile:width<800});
        page.setDefaultTimeout(15000);
        page.setDefaultNavigationTimeout(30000);
        const [name,value] = clients.alice.cookie.split('=');
        await page.context().addCookies([{name,value,url:base}]);
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/*',route => route.request().url().startsWith(base) ? route.continue() : route.abort());
        await page.goto(base+path);
        return page;
    }
    try {
        const page = await open('index.php?v=2&view=looper&recording_id='+id);
        const actions = page.locator('#looper-action-row'), editor = page.locator('#looper-timestamps .annotation-inline');
        const seek = ms => page.locator('#looper-audio').evaluate((audio,ms) => { audio.pause(); audio.currentTime=ms/1000; },ms);
        const capture = async (edge,ms) => {
            await seek(ms);
            await editor.locator('[data-capture='+edge+']').click();
        };
        const save = editor.getByRole('button',{name:'Uložit pasáž'});
        const label = editor.locator('[name=label]');
        const up = actions.getByRole('button',{name:/palec nahoru/});
        const down = actions.getByRole('button',{name:/palec dolů/});
        const posted = action => page.waitForResponse(r => r.url().endsWith(endpoint) &&
            r.request().method()==='POST' && r.request().postDataJSON().action===action);
        async function rate(button,time) {
            await seek(time);
            const response = posted('create');
            await button.click();
            assert.equal((await response).status(),201);
            await page.waitForFunction(()=>!Vz2TimestampStore.saving());
        }
        await actions.getByRole('button',{name:'pasáž',exact:true}).click();
        await editor.locator('[data-choice=parent] button').click();
        await editor.getByRole('option',{name:/Sloka/}).click();
        await capture('start',1000);
        await label.fill('Přechod');
        await rate(up,2100);
        // Keep the last rating in flight until the passage has been submitted.
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await page.route('**/'+endpoint, async route => {
            if (route.request().method()==='POST' && route.request().postDataJSON().action==='create') await gate;
            await route.continue();
        });
        await seek(3200);
        const pending = posted('create');
        await down.click();
        assert.equal(await label.inputValue(),'Přechod');
        await capture('end',4000);
        const saved = posted('save_interval');
        await save.click();
        release();
        assert.equal((await pending).status(),201);
        const result = await saved;
        assert.equal(result.status(),201,await result.text());
        const entries = (await list()).entries;
        const passage = entries.find(e=>e.kind==='passage');
        assert.deepEqual([passage.parent_timestamp_id,passage.time_ms,passage.end_time_ms,passage.body],[parent,1000,4000,'Přechod']);
        assert.deepEqual(entries.filter(e=>e.kind==='note').map(e=>[e.time_ms,e.body]),[[2100,'👍'],[3200,'👎']]);
        check(true,'L01: repeated thumbs preserve draft, parent, exact positions and saved passage');
        await capture('start',5000);
        await label.fill('Návrat');
        await rate(up,5500);
        await write('admin',{action:'save_interval',kind:'song_start',id:parent,revision:1,time_ms:0,end_time_ms:8500,body:'Sloka po úpravě'});
        // A refresh followed by another successful thumb must not rebase a stale draft.
        await page.evaluate(id=>Vz2TimestampStore.reload(id),id);
        await rate(up,6100);
        await capture('end',7000);
        const conflict = posted('save_interval');
        await save.click();
        assert.equal((await conflict).status(),409);
        await editor.locator('.interval-reload').waitFor();
        assert.equal(await label.inputValue(),'Návrat');
        assert.equal((await list()).entries.filter(e=>e.kind==='passage').length,1);
        check(true,'L01: genuine concurrent parent edit returns 409 and preserves the draft');
        await page.close();
        await write('admin',{action:'create',kind:'note',time_ms:6500,body:'👎'});
        const data = await write('alice',{action:'create',kind:'note',time_ms:7300,body:'👍 Tohle tempo sedí'});
        const authorAt = ms => data.entries.find(row => row.time_ms===ms).author;
        for (const [path,width,height] of [['useky.php?',1440,900],['useky.php?',390,844],
            ['index.php?v=2&workspace=segments&',1440,900],['index.php?v=2&workspace=segments&',390,844]]) {
            const view = await open(path+'recording_id='+id+'&segment_id=recording',width,height);
            const card = view.locator('#segments-panel .segment-recording[data-recording-id="'+id+'"]');
            const ratings = card.locator('.ratings-expandable');
            const toggle = ratings.getByRole('button',{name:'Hodnocení podle autorů, pozitivní 3, negativní 2'});
            await toggle.waitFor();
            assert.equal(await ratings.locator('.rating-line').count(),1);
            assert.equal(await card.locator('.segment-note').textContent(),'👍 Tohle tempo sedí');
            const press = async (target,options) => width<800 ? target.tap(options) : target.click(options);
            await press(toggle);
            assert.deepEqual(await ratings.locator('.rating-line > span').allTextContents(),[authorAt(2100),authorAt(6500)]);
            const rail = ratings.locator('canvas').first();
            const plot = card.locator('.segment-plot');
            const box = await rail.boundingBox(), axis = await plot.boundingBox();
            assert(box.width>100 && box.x>=0 && box.x+box.width<=width);
            assert(Math.abs(box.x-axis.x)<1 && Math.abs(box.width-axis.width)<1);
            const end = Number(await plot.getAttribute('data-view-end'));
            await view.waitForFunction(() => {
                const c = document.querySelector('#segments-panel .ratings-expandable canvas');
                return c.width===c.clientWidth && c.height===c.clientHeight;
            });
            for (const [time,sign] of [[2100,'positive'],[3200,'negative']]) {
                const ratio = time/end;
                const colors = await rail.evaluate((canvas,{ratio,sign}) => {
                    const ctx = canvas.getContext('2d');
                    const pixel = ctx.getImageData(Math.round(ratio*canvas.width),canvas.height/2,1,1).data;
                    const css = getComputedStyle(canvas).getPropertyValue('--color-rating-'+sign).trim();
                    return [Array.from(pixel),css.match(/[a-f0-9]{2}/gi).map(hex=>parseInt(hex,16)).concat(255)];
                },{ratio,sign});
                assert.deepEqual(colors[0],colors[1]);
                await press(rail,{position:{x:ratio*box.width,y:box.height/2}});
                assert.equal(await plot.getAttribute('aria-valuenow'),String(time));
            }
            await press(view.locator('#segments-panel .timeline-zoom-controls [aria-label="Přiblížit"]'));
            await card.locator('.segment-plot:not([data-view-start="0"])').waitFor();
            assert.equal(await ratings.locator('.rating-line').count(),3);
            const start = Number(await plot.getAttribute('data-view-start'));
            const until = Number(await plot.getAttribute('data-view-end'));
            assert(start>0 && until<end);
            await press(rail,{position:{x:(5500-start)/(until-start)*box.width,y:box.height/2}});
            assert.equal(await plot.getAttribute('aria-valuenow'),'5500');
            await press(ratings.getByRole('button'));
            assert.equal(await ratings.locator('.rating-line').count(),1);
            await view.locator('#segments-notes').evaluate(input=>input.click());
            assert.equal(await card.locator('.ratings-expandable, .segment-note').count(),0);
            check(true,'U03: colors, authors, full-width axis, exact seek and ordinary note '+path+' '+width+'x'+height);
            await view.close();
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
};
