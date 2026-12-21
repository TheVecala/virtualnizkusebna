'use strict';
// Static index, synthetic catalogue, Playwright interception even for POST. No server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const indexFixture = require('./vz2_index_fixture');
const plays = require('./vz2_index_plays_fixture');
const config = {userId:1, csrf:'fixture', write:true, admin:true, canCreate:true, canReorder:true, canUpload:true, cachePrefix:'t6:'};
const wav = Buffer.alloc(44 + 8000 * 40 * 2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const hash = createHash('sha256').update(wav).digest('hex');
const file = id => ({ id, url: '/sample' + id + '.wav', original_name: 'sample' + id + '.wav', format: 'wav', state: 'available', sha256: hash, byte_size: wav.length, duration_ms: 40000 });
const recording = (id, collection_id, kind, ids) => ({ id, collection_id, kind, title: 'Nahrávka ' + id, lifecycle: 'active', audio_state: 'available', author: 'Tester', revision: 1, timestamps_revision: 1, duration_ms: 40000, summary: '', files: ids.map(file) });
const editable = {can_edit:true, can_remove:true, can_move:true, can_replace:true};
const collections = ['Kapela','Prázdná','Zkouška','Archiv'].map((title,i) =>
    ({id:i+1, title, kind:i===2?'rehearsal':'song', lifecycle:'active', author:'Tester', recordings_revision:8}));
const recordings = [recording(12,1,'single',[12]),recording(20,1,'multitrack',[20,21]),
    recording(13,1,'single',[13]), recording(14,1,'single',[14]), recording(11,3,'single',[11])];
for (const r of recordings) Object.assign(r,editable);
recordings[2].files[0].url = null;
recordings[2].files[0].state = recordings[2].audio_state = 'deleted';
const catalog = {ok:true, userId:1, collections, recordings,
    recording_links:[{id:7, source_recording_id:11, clip_recording_id:14, song_collection_id:1, rehearsal_collection_id:3,
        start_ms:3000,end_ms:9000,start_body:'Zahrání'}],
    attachments:[{id:8, collection_id:1, original_name:'text.png', mime_type:'image/png', url:'/file?id=8', state:'available', ...editable}],
    orders:['song','rehearsal'].map(kind => ({kind,revision:1})), operations:[]};
const url = 'http://index.test/index.php?v=2&collection_id=1';
(async () => {
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium'});
    try {
        const page = await browser.newPage({viewport:{width:1440,height:950}});
        page.setDefaultTimeout(9000);
        const errors = [], writes = [];
        page.on('pageerror', e => errors.push(e.message));
        let lists = 0, downloads = 0, failList = false;
        await page.route('**/*', route => {
            const req = route.request(), u = new URL(req.url()), p = u.pathname;
            if (u.hostname !== 'index.test') return route.abort();
            if (req.method() !== 'GET') {
                writes.push([p,req.headers()['x-csrf-token'],req.postDataJSON()]);
                return route.fulfill({status:403,json:{ok:false,error:'Odmítnuto v testu'}});
            }
            if (p === '/index.php') return route.fulfill({contentType:'text/html',body:indexFixture(config)});
            if (/^\/(js|css|meat)\//.test(p)) return route.fulfill({contentType:p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'image/png',
                body:fs.readFileSync(path.join(root,p))});
            if (p === '/php/ajax/vz2.php') return route.fulfill({json:u.searchParams.get('action')==='mixer'?{ok:true,multitracks:[]}:catalog});
            if (p === '/file') return route.fulfill({contentType:'image/png',body:fs.readFileSync(path.join(root,'meat/ikona_text.png'))});
            if (p === '/php/ajax/vz2_content.php') return route.fulfill({json:{ok:true,map:null,document:null,
                version:{body:'Text ' + u.searchParams.get('collection_id')},posts:[],thread:{id:1},can_edit:false}});
            if (p === '/php/ajax/vz2_timestamps.php') return route.fulfill({json:{ok:true,
                recording_id:Number(u.searchParams.get('recording_id')),entries:[],timestamps_revision:1}});
            if (p === '/php/ajax/vz2_plays.php') {
                if (!u.searchParams.has('id')) {
                    lists++;
                    if (failList) return route.fulfill({status:503,body:''});
                }
                const data = plays(u,catalog,config);
                const full = data.items?.['recording:11'];
                if (full && config.write) full.actions.add_to_playlist = full.actions.play;
                return route.fulfill({json:data});
            }
            if (p.endsWith('.wav')) {
                downloads++;
                const start = Number(req.headers().range?.match(/^bytes=(\d+)-/)?.[1] || 0);
                return route.fulfill({status:206,contentType:'audio/wav',body:wav.subarray(start),
                    headers:{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+(wav.length-1)+'/'+wav.length}});
            }
            return route.fulfill({status:204,body:''});
        });
        const row = id => page.locator('#index-plays [data-item="' + id + '"]');
        const single = row('recording:12'), media = '#index-recordings-now audio';
        const search = page.locator('#index-plays input[type=search]');
        const workspace = name => page.locator('[data-workspace-target="'+name+'"]:visible').click();
        const active = () => page.evaluate(s => document.querySelector(s) === window.saved && !saved.paused,media);
        await page.goto(url + '&recording_id=12&view=audio&time_ms=7250');
        await single.locator('input[type=range]').waitFor();
        assert.equal(await single.locator('input[type=range]').inputValue(),'7250');
        const headings = page.locator('#index-plays .vz2-plays-group-toggle');
        const views = page.locator('#index-plays [data-view]');
        assert.equal(await views.count(), 0);
        assert.deepEqual(await headings.allTextContents(), ['Bez přiřazené zkoušky', 'Zkouška']);
        assert.equal(await single.locator('.vz2-plays-badge').textContent(), 'Kapela');
        assert.equal(downloads,0);
        assert.equal(await page.locator('#content audio').count(),0);
        assert.equal(await row('recording:13').locator('.vz2-local-play').count(),0);
        assert.equal(await row('recording:14').count(),0);
        assert.equal(await row('play:7').count(),1);
        assert.equal(await page.locator('#recording-20').count(),1);
        await page.waitForFunction(() => document.querySelector('#lyrics-content pre')?.textContent === 'Text 1');
        assert.equal(await page.locator('#song-map-content').evaluate(el => el.hidden),false);
        assert.match(await page.textContent('#discussion-content'),/Zatím žádné příspěvky/);
        const image = page.locator('#attachment-body-8 img');
        assert.equal(await image.getAttribute('src'),null);
        await page.click('[aria-controls="attachment-body-8"]');
        assert(await image.evaluate(async el=>{await el.decode();return el.naturalWidth>0;}));
        await single.locator('.vz2-local-play').click();
        await page.waitForFunction(s => document.querySelector(s)?.currentTime >= 7.25 && !document.querySelector(s).paused, media);
        await page.evaluate(s => { window.saved = document.querySelector(s); },media);
        const input = await page.context().newCDPSession(page);
        await input.send('Emulation.setTouchEmulationEnabled', {enabled:true, maxTouchPoints:3});
        for (const [width,height] of [[390,844],[844,390],[1024,768],[768,1024]]) {
            await page.setViewportSize({width,height});
            await page.waitForFunction(side=>document.body.hasAttribute('data-side')===side,width!==390);
            assert(await active());
        }
        await input.send('Emulation.setTouchEmulationEnabled', {enabled:false});
        await page.setViewportSize({width:1440,height:950});
        await page.locator('body[data-layout=desktop]').waitFor();
        assert(await active());
        await page.locator('#index-plays').locator('.search-disclosure > summary').click();
        await search.fill('nenalezeno');
        await page.locator('.vz2-local-summary').waitFor();
        assert(await active());
        await page.click('#song-files > summary');
        assert(await active());
        assert.deepEqual(await page.locator('#song-files > article[id]').evaluateAll(nodes => nodes.map(n=>n.id)),
            ['recording-12','recording-13','recording-14']);
        assert.equal(await page.locator('#recording-20 .recording-track-order').count(),2);
        assert.equal(await page.locator('#recording-13 .recording-looper-entry').count(),0);
        assert.match(await page.textContent('#recording-actions-13'),/Nahrát náhradu/);
        for (const action of ['Přejmenovat soubor','Přesunout','Nahradit soubor','Odstranit audio','Úplně smazat'])
            assert((await page.textContent('#recording-actions-12')).includes(action),action);
        assert.match(await page.textContent('#attachment-body-8'),/Upravit.*Přesunout.*Odstranit přílohu/);
        await page.click('#recording-12 .recording-toggle');
        await page.click('#recording-12 [aria-label="Posunout níže"]');
        await page.getByText('Odmítnuto v testu').waitFor();
        assert.deepEqual(writes,[['/php/ajax/vz2.php','fixture',{action:'reorder',ids:[20,12,13,14],scope:'recordings',collection_id:1,revision:8}]]);
        assert(await active());
        await page.click('#song-files > summary');
        assert.equal(await search.inputValue(),'nenalezeno');
        await search.fill('');
        await page.click('[data-desktop-panel=recordings]');
        await page.locator('.vz2-local-summary').waitFor();
        assert(await active());
        await page.click('[data-desktop-panel=recordings]');
        await single.locator('.vz2-local-controls').waitFor();
        const reload = () => page.evaluate(() => document.getElementById('recordings-reload').click());
        recordings[0].title = 'Nový popisek';
        await reload();
        await single.getByText('Nový popisek',{exact:false}).first().waitFor();
        assert(await active());
        failList = true;
        await reload();
        await page.getByText(/Aktualizace se nezdařila/).waitFor();
        assert(await active());
        failList = false;
        await reload();
        await page.getByText(/Aktualizace se nezdařila/).waitFor({state:'hidden'});
        await row('play:7').locator('[aria-label="Akce nahrávky"]').click();
        await page.getByText('Najít ve zkoušce',{exact:true}).click();
        await page.locator('#recording-body-11').waitFor();
        assert.equal(await page.locator(media).count(),0);
        assert.equal(await page.locator('#recordings-manage,#recordings-browse,#rehearsal-files audio').count(),0);
        await page.evaluate(() => { window.Vz2IndexPlaylists.add = payload => { window.playlistRecording = payload.source.recording_id; }; });
        await page.click('#recording-11 .recording-playlist');
        assert.equal(await page.evaluate(() => window.playlistRecording),11);
        await page.click('#recording-11 .recording-toggle');
        assert(await page.locator('#recording-body-11').isHidden());
        assert.equal(await row('recording:11').count(),0);
        await row('play:7').waitFor();
        assert.equal(await single.count(),0);
        await page.waitForFunction(() => document.querySelector('#lyrics-content pre')?.textContent === 'Text 3');
        assert.equal(await page.locator('#song-map-content').evaluate(el => el.hidden),true);
        assert.equal(await page.locator('#rehearsal-timestamps').evaluate(el => el.hidden),false);
        assert.equal(await views.count(), 0);
        assert.deepEqual(await headings.allTextContents(), ['Kapela']);
        assert.deepEqual(await page.locator('#index-plays [data-item]').evaluateAll(rows => rows.map(n => n.dataset.item)),
            ['play:7']);
        await headings.first().click();
        assert.equal(await row('play:7').count(),0);
        assert(await page.locator('#recording-11').isVisible());
        await page.locator('#index-plays').locator('.search-disclosure > summary').click();
        await search.fill('Kapela');
        await page.locator('#recording-11').waitFor({state:'hidden'});
        await search.fill('');
        await page.locator('#recording-11').waitFor();
        await headings.first().click();
        await page.goBack();
        await single.locator('input[type=range]').waitFor();
        assert.equal(await single.locator('input[type=range]').inputValue(),'7250');
        assert.equal(await page.locator(media).count(),0);
        await page.goForward();
        await page.locator('#recording-11 .recording-toggle[aria-expanded=false]').waitFor();
        await workspace('songs');
        await single.waitFor();
        await page.locator('#collections button[title="Prázdná"]').click();
        await page.getByText('Tento celek zatím nemá žádné nahrávky.').waitFor();
        await page.click('#upload-open');
        assert(await page.locator('#upload-dialog form').isVisible());
        await page.keyboard.press('Escape');
        console.log('PASS T6/T5/T11a: physical time link, clip identity, metadata refresh, filtered reorder + 403, attachments, panel, owner, empty upload');
        for (const role of ['muzikant','host']) {
            Object.assign(config,{write:role==='muzikant',admin:false,canReorder:false,canUpload:false,canCreate:false});
            recordings[0].can_edit = recordings[0].can_remove = recordings[0].can_move = recordings[0].can_replace = false;
            await page.goto(url);
            await single.waitFor();
            await page.click('#song-files > summary');
            assert.equal(await page.locator('#upload-open:disabled, #create-collection-open:disabled').count(),2);
            assert.equal(await page.locator('.recording-order-controls button:enabled, #recording-12 .recording-caption-edit:enabled, #recording-actions-12 .danger:enabled').count(),0);
            assert(await page.locator('#recording-12 .permission-locked:disabled').count() >= 4);
            assert.equal(await page.locator('#recording-12 .recording-menu-toggle').count(),0);
            assert(await page.locator('#recording-12 .recording-caption-edit.permission-locked').isDisabled());
            assert.equal(await page.locator('#recording-14 .recording-caption-edit').isEnabled(),role==='muzikant');
            await page.click('#song-files > summary');
        }
        console.log('PASS T6: synthetic writer and guest catalogue permissions');
        const devTools = await page.context().newCDPSession(page);
        async function metrics() {
            await devTools.send('HeapProfiler.collectGarbage');
            const { usedSize } = await devTools.send('Runtime.getHeapUsage');
            const { nodes, jsEventListeners } = await devTools.send('Memory.getDOMCounters');
            return { usedSize, nodes, jsEventListeners };
        }
        const baseline = await metrics();
        const before = lists, audioBefore = downloads;
        const t = Date.now();
        await page.evaluate(async () => {
            for (let i=0;i<100;i++) {
                for (const title of ['Prázdná','Kapela']) {
                    document.querySelector('#collections button[title="'+title+'"]').click();
                    await new Promise(resolve=>requestAnimationFrame(resolve));
                    if (document.getElementById('collection-title-name').textContent !== title) throw Error(title);
                }
                document.querySelector('#song-files > summary').click();
                document.querySelector('#song-files > summary').click();
            }
        });
        assert.equal(lists,before);
        assert.equal(downloads,audioBefore);
        assert.equal(await page.locator('.vz2-local-summary').count(),1);
        assert.equal(await page.locator('#index-plays .vz2-plays').count(),1);
        console.log('PASS T12a: 100 cycles, no additional plays or audio requests', Date.now()-t,'ms');
        console.log('Chromium metrics before / after', baseline, await metrics());
        for (let i=100;i<2601;i++) recordings.push(recording(i,4,'single',[i]));
        await page.goto(url);
        await single.waitFor();
        assert.equal(await page.locator('#index-plays [data-item]').count(),3);
        // Previously selected songs must never restrict the rehearsal workspace.
        await page.evaluate(() => localStorage.setItem('vz2:plays:v1:t6%3A:index:rehearsal',
            JSON.stringify({view:'rehearsal',songs:[4]})));
        await page.goto(url + '&recording_id=11&view=audio&time_ms=3200');
        await page.locator('#recording-11 .recording-toggle[aria-expanded=false]').waitFor();
        await row('play:7').waitFor();
        const picker = page.locator('#index-plays .vz2-plays-picker');
        assert(await picker.isHidden());
        assert(await row('play:7').isVisible());
        assert.equal(await row('recording:11').count(),0);
        await page.reload();
        await page.waitForFunction(()=>window.Vz2Player.getState()?.id === '11' && window.Vz2Player.getState().phase === 'ready');
        assert.equal(await row('recording:11').count(),0);
        await page.waitForFunction(()=>Math.abs(document.querySelector('#looper-audio').currentTime-3.2)<.1);
        assert(await page.locator('#looper-audio').evaluate(a=>a.paused));
        assert(await page.locator('#recording-11').isVisible());
        const afterExplicitLink = downloads;
        assert.equal(await views.count(), 0);
        assert(await picker.isHidden());
        await page.goto(url);
        await single.waitFor();
        for (const width of [390,820,1440]) {
            await page.setViewportSize({width,height:900});
            await page.evaluate(() => Vz2Layout.revealRecording());
            await single.waitFor();
            assert(await page.locator('#index-plays').evaluate(el=>el.scrollWidth <= el.clientWidth+1), 'overflow '+width);
        }
        assert.equal(downloads,afterExplicitLink);
        assert.equal(writes.length,1);
        assert.deepEqual(errors,[]);
        console.log('PASS T12a: >2500 entries, scoped DOM and fit at 390 / 820 / 1440, no implicit audio');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
