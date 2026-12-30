'use strict';
// Real players and IndexedDB, isolated catalogue/history and silent WAV fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const config = { userId: 17, csrf: 'test', write: false, admin: false, cachePrefix: 'listening-test:' };
const html = require('./vz2_index_fixture')(config);
const wav = Buffer.alloc(44 + 8000 * 40 * 2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const hash = createHash('sha256').update(wav).digest('hex');
const file = id => ({ id, url: '/sample' + id + '.wav', original_name: 'sample' + id + '.wav', format: 'wav', state: 'available', sha256: hash, byte_size: wav.length, duration_ms: 40000 });
const recording = (id, collection_id, kind, ids) => ({ id, collection_id, kind, title: 'Nahrávka ' + id, lifecycle: 'active', audio_state: 'available', author: 'Tester', revision: 1, timestamps_revision: 1, duration_ms: 40000, summary: '', files: ids.map(file) });
const recordings = [recording(11, 2, 'single', [1]), recording(12, 1, 'single', [2]), recording(21, 2, 'multitrack', [3, 4]), recording(22, 1, 'multitrack', [5])];
const collections = [{ id: 1, title: 'Skladba', kind: 'song' }, { id: 2, title: 'Zkouška', kind: 'rehearsal' }].map(c => ({ ...c, lifecycle: 'active', author: 'Tester', recordings_revision: 1 }));
const links = [
    { id: 1, source_recording_id: 11, clip_recording_id: 12, start_timestamp_id: 2, start_ms: 2000, end_ms: 5000, start_body: 'Pokus A' },
    { id: 2, source_recording_id: 21, clip_recording_id: null, start_ms: 7000, end_ms: 10000, start_body: 'Pokus B' },
    { id: 3, source_recording_id: null, clip_recording_id: 22, start_ms: null, end_ms: null }
].map(p => ({ ...p, song_collection_id: 1, rehearsal_collection_id: 2 }));
const projection = id => {
    const r = recordings.find(r => r.id === id);
    return r ? { id: r.id, collection_id: r.collection_id, kind: r.kind, duration_ms: r.duration_ms, title: r.title, summary: r.summary, audio_state: r.audio_state, files: r.files } : null;
};
const matrix = { ok: true, songs: [collections[0]], rehearsals: [collections[1]], can_edit: false, unassigned_intervals: [], unassigned_clips: [],
    plays: links.map(p => ({ ...p, song_title: 'Skladba', rehearsal_title: 'Zkouška', source: projection(p.source_recording_id), clip: projection(p.clip_recording_id), notes: [] })) };
const catalog = { ok: true, collections, recordings, recording_links: links, attachments: [], operations: [], orders: [{ kind: 'song', revision: 1 }, { kind: 'rehearsal', revision: 1 }] };

(async () => {
    const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(), args: ['--autoplay-policy=no-user-gesture-required'] });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 },
        ...(process.argv.includes('--touch') ? {hasTouch:true, isMobile:true} : {}) });
    page.setDefaultTimeout(12000);
    const errors = []; page.on('pageerror', e => {console.error(e);errors.push(e.message);});
    let rejectRating=false, serial=100;
    const entries=Array.from({length:20},(_,i)=>({id:i+1,recording_id:11,kind:'song_start',time_ms:i*2000,
        body:['Začátek zkoušky','Sestup','Labyrint','Oči','Kolotoč','Návrat','Ráno'][i] || 'Úsek '+(i+1),author:'Tester',created_by:18}));
    Object.assign(entries[1],{song_title:"Sestup",body:"Pokus A"});
    Object.assign(entries[2],{song_title:"Labyrint",body:"Nový přechod"});
    for(const time_ms of [1200,3700,5100,5480,9700,14200,17200,17700,24000,30100,33900,35000])
        entries.push({time_ms,id:++serial,recording_id:11,kind:'note',body:serial%3?'👍':'👎',created_by:18,author:'Radek',can_delete:false});
    const rehearsal={entries,timestamps_revision:1}, clip={entries:[],timestamps_revision:1};
    let account = 17, failMix = false, audioRequests = 0, blockAudio = false;
    page.on('dialog', d => d.accept());
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.hostname === 'cdn.jsdelivr.net' && process.env.TABLER_DIST) {
            if (url.pathname.endsWith('tabler-icons.min.css')) return route.fulfill({path:path.join(process.env.TABLER_DIST,'tabler-icons.min.css')});
            if (url.pathname.endsWith('tabler-icons.woff2')) return route.fulfill({path:path.join(process.env.TABLER_DIST,'fonts/tabler-icons.woff2'),headers:{'access-control-allow-origin':'*'}});
        }
        if (url.pathname === '/php/ajax/vz2_peaks.php') return route.fulfill({json:{ok:true,duration_ms:40000,
            peaks:Array.from({length:500},(_,i)=>.1+.55*Math.abs(Math.sin(i*.14)*Math.cos(i*.79)))}});
        if (url.hostname !== 'listening.test') return route.abort();
        if (url.pathname === '/index.php') return route.fulfill({ contentType: 'text/html', body: account === 17 ? html : require('./vz2_index_fixture')({...config,userId:account}) });
        if (/^\/(js|css|meat)\//.test(url.pathname)) return route.fulfill({ contentType: url.pathname.endsWith('.js') ? 'text/javascript' : url.pathname.endsWith('.css') ? 'text/css' : 'image/png', body: fs.readFileSync(path.join(root, url.pathname)) });
        if (/^\/sample\d+\.wav$/.test(url.pathname)) {
            audioRequests++; if (blockAudio) return route.abort();
            const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');
            const start = range ? Number(range[1]) : 0, end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
            return route.fulfill({ status: range ? 206 : 200, contentType: 'audio/wav', body: wav.subarray(start, end + 1),
                headers: { 'accept-ranges': 'bytes', ...(range ? { 'content-range': `bytes ${start}-${end}/${wav.length}` } : {}) } });
        }
        if (url.pathname === '/php/ajax/vz2_plays.php')
            return route.fulfill({ json:require('./vz2_index_plays_fixture')(url, { ...catalog, recording_links:[...links, {...links[0], id:4, clip_recording_id:null}] }, {...config,userId:account}) });
        if (url.pathname === '/php/ajax/vz2.php') {
            if (url.searchParams.get('action') !== 'mixer') return route.fulfill({ json: catalog });
            const id = Number(url.searchParams.get('id')), r = recordings.find(r => r.id === id);
            if (failMix === 'offline') return route.abort();
            if (id && failMix) return route.fulfill({status:503, json:{error:'test failure'}});
            return route.fulfill({ json: id ? { ok: true, multitrack: { version: 1, id, name: r.title, created: '2026-11-01', tracks: r.files.map((f, i) => ({ file: f.original_name, originalName:f.original_name, name:process.argv.includes('--mixer') ? 'S128_Příliš dlouhý společný začátek - Sestup_' + (i ? 'Virbl' : 'Kopák') + '.wav' : 'Stopa ' + (i + 1), order: i, fileId: f.id, sha256: f.sha256, byteSize: f.byte_size, url: f.url })) } }
                : { ok: true, multitracks: recordings.filter(r => r.kind === 'multitrack').map(r => ({ id: r.id, name: r.title })) } });
        }
        if (url.pathname === '/php/ajax/vz2_history.php') return route.fulfill({ json: {...matrix,userId:account} });
        if (url.pathname === '/php/ajax/vz2_timestamps.php') {
            const body=route.request().postDataJSON();
            const id=body?.recording_id || Number(url.searchParams.get('recording_id'));
            const data=id===11 ? rehearsal : clip;
            let created_timestamp_id;
            if(body) {
                if(rejectRating) return route.fulfill({status:503,json:{error:'Chyba zápisu'}});
                assert.equal(body.timestamps_revision,data.timestamps_revision++);
                if(body.action==='delete') data.entries.splice(data.entries.findIndex(r=>r.id===body.id),1);
                else data.entries.push({...body,id:created_timestamp_id=++serial,revision:1,created_by:17,author:'Dušan',can_delete:true});
            }
            const dated=data.entries.map(r=>({revision:1,updated_by:r.created_by,created_at:'2026-01-01 00:00:00',updated_at:'2026-01-01 00:00:00',...r}));
            return route.fulfill({json:{ok:true,recording_id:id,duration_ms:40000,can_create:true,...data,entries:dated,created_timestamp_id}});
        }
        if (url.pathname === '/php/ajax/vz2_content.php') return route.fulfill({ json: { ok: true, document: null, version: null, posts: [], thread: { id: 1 }, can_edit: false } });
        return route.fulfill({ status: 204, body: '' });
    });
    const detail = page.locator('#history-list');
    const attempt = detail.locator('[data-item="play:1"]'), audio = detail.locator('audio');
    const set = id => detail.locator('[data-play-id="' + id + '"] .history-open-mixer');
    async function original() {
        await attempt.locator('[aria-label="Akce nahrávky"]').click();
        await attempt.getByText('Přehrát úsek originálu').click();
    }
    async function playing() { await page.waitForFunction(() => document.querySelector('#history-audio audio')?.paused === false); }
    async function workspace(name) {
        await page.locator(`[data-workspace-target="${name}"]:visible`).click();
        await page.waitForFunction(name => document.body.dataset.workspace === name, name);
    }
    async function openAttempt(id) {
        if (await page.locator('body').getAttribute('data-workspace') !== 'history') await workspace('history');
        if (!await page.locator('#history-list').isVisible()) await page.locator('#history-matrix .history-count').click();
        await (id === 1 ? attempt : set(id)).waitFor();
    }
    async function mediaReady(selector) { await page.waitForFunction(s => [...document.querySelectorAll(s)].length > 0 && [...document.querySelectorAll(s)].every(a => a.readyState >= 1), selector); }
    async function closeDetail() { await detail.locator('[data-history-close]').click(); await detail.waitFor({state:'hidden'}); }
    try {
        if (process.argv.includes('--mixer')) {
            await page.goto('http://listening.test/index.php?collection_id=1');
            await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
            const panel = page.locator('#mixer-panel');
            const row = panel.locator('li:has([data-mix-id="21"])');
            const keep = row.locator('.mix-keep');
            const open = row.locator('.mix-open');
            const ready = () => page.waitForFunction(() => MultitrackApp.getState()?.phase === 'ready');
            const sizes = [[320,568],[390,844],[844,390],[768,1024],[1024,768],[1440,900]];
            async function checkLayout(loaded) {
                for (const [width,height] of sizes) {
                    await page.setViewportSize({width,height});
                    await page.waitForFunction(width => innerWidth === width, width);
                    assert(await panel.evaluate(p => p.scrollWidth <= p.clientWidth + 1 &&
                        p.getBoundingClientRect().bottom <= innerHeight + 1), 'Mixer overflow at ' + width);
                    if (process.env.MIXER_SHOTS) {
                        await page.screenshot({path:path.join(process.env.MIXER_SHOTS, (loaded ? 'mix-' : 'list-') + width + '.png')});
                    }
                    if (loaded) {
                        assert(await page.locator('#mt-tracks').isVisible());
                        await page.locator('#mixer-options summary').click();
                        const options = await page.locator('#mixer-options .toolbar').boundingBox();
                        assert(options.x >= 0 && options.x + options.width <= width + 1);
                        await page.keyboard.press('Escape');
                        assert(await page.locator('#mixer-options .toolbar').isHidden());
                    } else assert(await keep.isVisible() && await open.isVisible());
                }
            }
            await page.locator('#show-mixer').click();
            await row.getByText('Online', {exact:true}).waitFor();
            assert.equal(await panel.locator('.mix-open').count(), 2);
            assert.equal(await panel.locator('#mt-play:visible,#mt-seek:visible,#mt-mixer:visible,#mixer-options:visible').count(), 0);
            assert.match(await row.innerText(), /Nahrávka 21/);
            assert.match(await row.innerText(), /Zkouška/);
            assert.match(await row.innerText(), /Souborů: 2 · 1,22 MB/);
            await checkLayout(false);
            assert.equal(audioRequests, 0);
            await open.click();
            await ready();
            assert.equal(await page.evaluate(() => MultitrackApp.getState().source), 'web');
            assert(await page.locator('#mixer-library').isHidden());
            await checkLayout(true);
            const firstName = page.locator('#mt-tracks .mt-channel-name').first();
            if (process.argv.includes('--touch')) await firstName.tap();
            else await firstName.click();
            assert.match(await page.locator('#track-name-dialog p').innerText(),/S128_.*Kopák.wav · sample3.wav/);
            await page.locator('#track-name-dialog button').click();
            const tracks = page.locator('#mt-tracks');
            const fit = async (width, height, count, compact, scroll) => {
                await page.setViewportSize({width,height});
                await tracks.evaluate((box, count) => {
                    while (box.children.length < count) {
                        const channel = box.firstElementChild.cloneNode(true);
                        channel.querySelector('.mt-channel-name').dataset.name = 'S128_Příliš dlouhý společný začátek - Sestup_kanál ' + box.children.length + '.wav';
                        box.append(channel);
                    }
                    while (box.children.length > count) box.lastElementChild.remove();
                }, count);
                await page.waitForTimeout(140);
                const names = await tracks.locator('.mt-channel-name').evaluateAll(nodes=>nodes.map(el=>
                    [el.textContent,el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight]));
                assert.equal(new Set(names.map(([name])=>name)).size,count);
                assert(names.every(([name,fits])=>fits && !name.endsWith('.wav')));
                assert.match(names[1][0],/….*Virbl$/);
                const state = await tracks.evaluate(box => [
                    box.classList.contains('compact'), box.scrollWidth > box.clientWidth + 1,
                    box.querySelector('.mt-solo').offsetWidth >= 29,
                    box.querySelector('.mt-fader').offsetWidth >= 24
                ]);
                assert.deepEqual(state,[compact,scroll,true,true],width + 'px, ' + count + ' channels ' + state);
            };
            await fit(390,844,8,true,false);
            await fit(844,390,8,false,false);
            await fit(844,390,12,true,false);
            await fit(320,568,8,true,true);
            await fit(768,1024,12,true,false);
            await fit(390,844,2,false,false);
            await page.locator('#mt-play').click();
            await page.waitForFunction(() => MultitrackApp.getState().playing);
            await page.locator('#mt-play').click();
            await page.locator('#mt-forward').click();
            assert(await page.evaluate(() => MultitrackApp.getState().position >= 5));
            await page.locator('#mt-restart').click();
            await page.locator('#mt-mute').click();
            assert.equal(await page.locator('#mt-master-volume').inputValue(),'0');
            await page.locator('#mt-mute').click();
            await page.locator('#mt-tracks .mt-solo').first().click();
            assert(await page.evaluate(() => MultitrackApp.getState().tracks[0].solo));
            await page.locator('#mt-tracks .mt-mute').last().click();
            await page.locator('#mt-tracks .mt-fader').first().press('ArrowDown');
            await page.locator('#mt-master-volume').press('ArrowLeft');
            await page.evaluate(()=>MultitrackApp.seek(12));
            const state = () => page.evaluate(() => [MultitrackApp.getState(),document.querySelector('#mt-master-volume').value]);
            const requests = audioRequests;
            const toggle = page.locator('#mixer-close');
            await page.evaluate(()=>MultitrackApp.play());
            await toggle.click();
            assert((await state())[0].playing);
            await toggle.click();
            await page.evaluate(()=>MultitrackApp.pause());
            const original = await state();
            assert(original[0].position >= 12);
            await toggle.click();
            await toggle.click();
            assert.deepEqual(await state(),original);
            await toggle.click();
            await open.click();
            assert.deepEqual(await state(),original);
            assert.equal(audioRequests,requests);
            await toggle.click();
            failMix = true;
            await page.locator('[data-mix-id="22"]').click();
            await page.locator('#mt-notice').waitFor();
            await page.keyboard.press('Escape');
            await page.locator('#mixer-console').waitFor();
            assert.deepEqual(await state(),original);
            failMix = false;
            await toggle.click();
            const delayed = '**/sample5.wav';
            let release;
            const hold = new Promise(resolve => { release = resolve; });
            await page.route(delayed, async route => { await hold; await route.continue(); });
            const request = page.waitForRequest(delayed);
            await page.locator('[data-mix-id="22"]').click();
            await request;
            await toggle.click();
            release();
            await page.unroute(delayed);
            assert.deepEqual(await state(),original);
            await toggle.click();
            console.log('PASS labels, layout, same recording, settings, failed and cancelled replacement');

            // Hold the real download queue at a known percentage, then interrupt it.
            await page.evaluate(() => {
                const download = Vz2Offline.download;
                Vz2Offline.download = (url, size, progress, signal) => {
                    Vz2Offline.download = download;
                    progress(42);
                    return new Promise((resolve,reject) => signal.addEventListener('abort',
                        () => reject(new DOMException('Zrušeno', 'AbortError')), {once:true}));
                };
            });
            await keep.click();
            await keep.getByText(/42 %/).waitFor();
            await keep.click();
            await row.getByText('Stažení zrušeno.').waitFor();
            await page.route('**/sample4.wav', route => route.abort());
            await keep.click();
            await row.getByText(/Částečně v zařízení/).waitFor();
            await row.locator('.error:not(:empty)').waitFor();
            const remove = row.locator('.mix-remove');
            await remove.click();
            await row.getByText('Online',{exact:true}).waitFor();
            assert.equal(await page.evaluate(async () => (await Vz2Downloads.inventory()).length), 0);
            await keep.click();
            await row.getByText(/Částečně v zařízení/).waitFor();
            await remove.waitFor();
            await page.unroute('**/sample4.wav');
            const before = audioRequests;
            await keep.click();
            await row.locator('.mix-info').getByText('V zařízení', {exact:true}).waitFor();
            assert.equal(audioRequests, before + 1);
            assert.deepEqual(await state(),original);
            assert.equal(await page.evaluate(async () => (await Vz2Downloads.inventory()).length), 2);
            await page.locator('[data-mix-id="22"]').click();
            await page.waitForFunction(()=>MultitrackApp.getState()?.id === '22');
            await toggle.click();
            const afterSwap = audioRequests;
            blockAudio = true;
            failMix = 'offline';
            await page.context().setOffline(true);
            await row.locator('.mix-info').getByText('V zařízení', {exact:true}).waitFor();
            await open.click();
            await page.waitForFunction(()=>MultitrackApp.getState()?.id === '21');
            assert.equal(await page.evaluate(() => MultitrackApp.getState().source),'offline');
            await page.locator('#mt-play').click();
            await page.waitForFunction(() => MultitrackApp.getState().playing);
            assert.equal(audioRequests, afterSwap);
            await page.locator('#mixer-close').click();
            await open.waitFor();
            await remove.click();
            await row.getByText('Online',{exact:true}).waitFor();
            assert.equal(await page.evaluate(async () => (await Vz2Downloads.inventory()).length), 0);
            assert(await keep.isVisible());
            assert.deepEqual(errors, []);
            console.log('PASS percentage, cancel, partial failure, missing files only, offline catalog and playback');
            return;
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('http://listening.test/index.php?listen=1&recording_id=11&view=audio&time_ms=5000');
        await page.waitForFunction(() => Vz2CarMode.getState()?.phase === 'ready');
        await page.locator('#car-play').click();
        await page.waitForFunction(() => Vz2CarMode.getState()?.position > 5.2);
        assert.equal(await page.evaluate(() => Vz2Player.getState()),null);
        await page.click('#car-up');
        await page.waitForSelector('#car-undo');
        assert(await page.evaluate(() => Vz2CarMode.getState().playing));
        await page.click('#car-play');
        await page.click('#car-back');
        await page.click('#car-forward');
        assert.equal(await page.evaluate(() => Vz2CarMode.getState().position),10);
        await page.evaluate(() => {
            for(let i=0;i<10;i++) document.querySelector(i%2?'#car-up':'#car-down').click();
        });
        await page.waitForFunction(() => Vz2TimestampStore.peek(11).timestamps_revision === 12);
        assert.equal(entries.filter(r=>r.time_ms===10000 && r.created_by===17).length,10);
        await page.click('#car-undo');
        await page.waitForFunction(() => Vz2TimestampStore.peek(11).timestamps_revision === 13);
        assert.equal(entries.filter(r=>r.time_ms===10000 && r.created_by===17).length,9);
        rejectRating=true;
        await page.click('#car-down');
        await page.getByText('Chyba zápisu',{exact:true}).waitFor();
        assert(await page.locator('#car-undo').isHidden());
        rejectRating=false;
        await page.click('[data-chapter-id="t2"]');
        assert.equal(await page.textContent('#car-name'),'sample2.wav');
        assert.match(await page.textContent('#car-caption'),/Sestup · Pokus A/);
        await page.click('[data-chapter-id="t3"]');
        assert.equal(await page.textContent('#car-name'),'Labyrint');
        assert.equal(await page.textContent('#car-caption'),'Nový přechod');
        assert.equal(await page.evaluate(() => Vz2CarMode.getState().position),4);
        await page.click('#car-share');
        await page.click('#car-whole');
        assert.equal(new URL(await page.inputValue('#car-url')).searchParams.get('time_ms'),'0');
        await page.click('#car-at');
        assert.equal(new URL(await page.inputValue('#car-url')).searchParams.get('time_ms'),'4000');
        await page.keyboard.press('Escape');
        await page.click('#car-expand');
        await page.click('#car-mode [role="switch"][aria-checked="true"]');
        assert(await page.locator('#car-mode').isHidden());
        assert(!new URL(page.url()).searchParams.has('listen'));
        assert.equal(await page.locator('#car-audio audio').count(),0);
        await page.click('#car-mode-menu-open');
        await page.locator('#car-options button').first().click();
        await page.waitForFunction(() => Vz2CarMode.getState()?.phase==='ready');
        assert.equal(await page.evaluate(() => Vz2CarMode.getState().position),4);
        assert(await page.locator('#car-chapter-list').isHidden());
        await page.click('#car-expand');
        await page.evaluate(()=>document.documentElement.dataset.theme='dark');
        const capture = async name => {
            if(process.env.VZ2_SCREENSHOTS) await page.screenshot({path:path.join(root,'_pomocne/docs/vz2/bod26',name+'.png')});
        };
        for(const [width,height] of [[320,568],[568,320],[390,844],[844,390],[820,1180],[1180,820],[1440,900]]) {
            await page.setViewportSize({width,height});
            await page.waitForTimeout(150);
            assert(await page.evaluate(()=>{
                const dialog=document.querySelector('#car-mode'), list=document.querySelector('#car-chapter-list');
                const play=document.querySelector('#car-play').getBoundingClientRect();
                const up=document.querySelector('#car-up').getBoundingClientRect();
                list.scrollTop=100;
                return dialog.scrollWidth<=dialog.clientWidth+1 && dialog.scrollHeight<=dialog.clientHeight+1 &&
                    play.width>=64 && up.bottom<=innerHeight && up.width>=90 && list.clientHeight>=72 &&
                    list.scrollTop>0 && play.top===document.querySelector('#car-play').getBoundingClientRect().top;
            }), 'geometry '+width);
            await page.evaluate(()=>document.querySelector('#car-chapter-list').scrollTop=0);
            await capture('car-'+width);
        }
        await page.click('#car-close');
        await page.evaluate(async () => {
            window.sourceRecording = Vz2App.getCarContext().recordings[0];
            await Vz2Player.openLooper(sourceRecording,sourceRecording.files[0],8,true);
        });
        await page.waitForFunction(()=>Vz2Player.getState()?.phase==='ready');
        await page.evaluate(async ()=>{
            window.original = document.querySelector('#looper-audio');
            original.loop=true;
            await Vz2CarMode.openRecording(sourceRecording,{start_ms:2000,end_ms:5000});
        });
        await page.click('#car-down');
        await page.waitForSelector('#car-undo');
        assert.equal(entries.at(-1).time_ms,2000);
        assert.equal(await page.evaluate(()=>Vz2CarMode.getState().duration),3);
        await page.click('#car-play');
        await page.waitForFunction(()=>Vz2CarMode.getState()?.playing);
        await page.click('#car-close');
        assert(await page.evaluate(()=>original.loop && original.currentTime===8 && original.paused && !Vz2Playback.current()));
        await page.evaluate(()=>{original.loop=false;});
        await page.evaluate(()=>Vz2CarMode.openRecording(Vz2App.getCarContext().recordings[1]));
        await page.click('#car-up');
        await page.waitForSelector('#car-undo');
        assert.equal(clip.entries.at(-1).time_ms,0);
        await page.click('#car-close');
        assert.equal(await page.locator('.ratings-expandable').count(),1);
        assert.equal(await page.locator('#looper-timestamps li.ts-note').count(),0);
        await page.evaluate(()=>{
            document.querySelector('#looper-timestamps details').open=true;
            document.querySelector('.ratings-expandable button').click();
        });
        const tracks=page.locator('.ratings-expandable canvas');
        assert.equal(await tracks.count(),3);
        assert.equal(await tracks.evaluateAll(nodes=>new Set(nodes.map(n=>n.getBoundingClientRect().x)).size),1);
        assert.equal(await page.locator('.ratings-expandable .rating-line>span').first().textContent(),'Dušan');
        await page.evaluate(()=>document.querySelector('#looper-view-wave').click());
        for(const wave of [true,false]) for(const thumbs of [true,false]) {
            await page.evaluate(([wave,thumbs])=>{
                for(const [id,value] of [['wave',wave],['ratings',thumbs]]) {
                    const el=document.querySelector('#looper-show-'+id);
                    if(el.checked!==value) el.click();
                }
            },[wave,thumbs]);
            assert.equal(await page.locator('#looper-rating-track').isVisible(),thumbs);
            assert.equal(await page.locator('#looper-wave').evaluate(el=>el.clientHeight),90);
        }
        await page.evaluate(()=>document.querySelector('#looper-show-ratings').click());
        await page.evaluate(()=>document.querySelector('#looper-zoom-in').click());
        await page.waitForFunction(()=>Number(document.querySelector('#looper-wave').dataset.rangeEnd)<40000);
        const waveBox=await page.locator('#looper-wave').boundingBox();
        await page.mouse.move(waveBox.x+waveBox.width/2,waveBox.y+waveBox.height-4);
        await page.mouse.down();
        await page.mouse.move(waveBox.x+waveBox.width*.7,waveBox.y+waveBox.height-4,{steps:5});
        await page.mouse.up();
        await page.waitForFunction(()=>Number(document.querySelector('#looper-wave').dataset.rangeStart)<10000);
        await page.evaluate(()=>document.querySelector('#looper-zoom-reset').click());
        await page.waitForFunction(()=>Number(document.querySelector('#looper-wave').dataset.rangeEnd)===40000);
        await page.evaluate(()=>document.querySelector('#looper-show-wave').click());
        await page.waitForTimeout(150);
        await capture('looper');
        await page.evaluate(()=>Vz2Player.openTimestamps());
        await tracks.first().scrollIntoViewIfNeeded();
        await capture('ratings');
        const dimensions=await tracks.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect()));
        assert(dimensions[0].width>100);
        assert(dimensions.every(box=>box.x===dimensions[0].x && box.width===dimensions[0].width));
        const hit = async (index,ms,button='left')=>{
            const box=await tracks.nth(index).boundingBox();
            await page.mouse.click(box.x+ms/40000*box.width,box.y+box.height/2,{button});
        };
        await hit(0,5480);
        assert(await page.evaluate(()=>original.paused && original.currentTime===5.48));
        await hit(2,3700,'right');
        assert.equal(await page.locator('.rating-menu').count(),0);
        await tracks.nth(1).evaluate(canvas=>{
            const box=canvas.getBoundingClientRect();
            canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',clientX:box.left+.25*box.width,clientY:box.top+10}));
        });
        await page.waitForSelector('.rating-menu');
        await page.keyboard.press('Escape');
        await page.waitForSelector('.rating-menu',{state:'detached'});
        await hit(1,10000,'right');
        assert.equal(await page.locator('.rating-menu button').count(),9);
        await page.locator('.rating-menu button').first().click();
        await page.waitForFunction(()=>Vz2TimestampStore.peek(11).entries.filter(r=>r.time_ms===10000 && r.created_by===17).length===8);
        await page.keyboard.press('Escape');
        await page.evaluate(()=>document.querySelector('#looper-view-segments').click());
        assert(await page.locator('#looper-segments .ratings-integrated').isVisible());
        await page.evaluate(()=>document.querySelector('#looper-view-wave').click());
        const timing = await page.evaluate(async ()=>{
            const host=document.createElement('div');
            document.body.append(host);
            host.style.cssText='position:fixed;top:0;width:500px';
            const view=Vz2Ratings.mount(host,{mode:'expandable',expanded:true});
            view.update([],0,40000);
            if(!host.hidden) throw Error('Empty row');
            const data=Array.from({length:5000},(_,i)=>({id:i,created_by:17,author:'Test',body:i%2?'👍':'👎',time_ms:i*8}));
            view.update(data.slice(0,1),0,40000);
            const height=host.clientHeight;
            const start=performance.now();
            view.update(data,0,40000);
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const draw=performance.now()-start;
            const canvas=host.querySelector('canvas'), before=canvas.toDataURL(), t=performance.now();
            for(let ms=0;ms<1000;ms++) view.move(ms);
            const move=performance.now()-t;
            if(host.clientHeight!==height || canvas.toDataURL()!==before) throw Error('Track changed');
            const oldWidth=canvas.width;
            host.style.width='360px';
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            if(canvas.width>=oldWidth) throw Error('Resize failed');
            view.destroy();
            host.remove();
            return {draw,move};
        });
        console.log('PASS 5000 ratings, 1000 cursor moves (ms)',timing);

        await page.evaluate(()=>document.querySelector('#looper-show-ratings').click());
        await page.evaluate(()=>Vz2Player.seek(8));
        await page.evaluate(() => {
            window.handlers = {};
            Object.defineProperty(navigator, 'mediaSession', {configurable:true, value:{
                setActionHandler(name, handler) { handlers[name] = handler; },
                setPositionState(position) { this.position = position; }
            }});
        });
        await page.evaluate(() => Vz2Player.play());
        await page.evaluate(() => handlers.pause());
        await page.evaluate(() => handlers.seekbackward());
        assert(await page.evaluate(() => original.paused && original.currentTime < 10));
        await page.evaluate(() => handlers.seekforward());
        await page.evaluate(() => handlers.play());
        await page.waitForFunction(() => !original.paused);
        assert(await page.evaluate(() => navigator.mediaSession.position.duration === 40));
        await page.evaluate(() => {
            const stale = handlers.seekbackward;
            const other = Vz2Playback.register('test-owner', {pause() {}});
            other.request();
            const time = original.currentTime;
            stale();
            other.dispose();
            if (time !== original.currentTime || handlers.play || !original.paused) throw Error('Stale action');
            Vz2Player.seek(13);
            Vz2Player.closeLooper();
        });
        await page.goto('http://listening.test/index.php?view=looper&recording_id=11');
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready');
        assert.equal(await page.isChecked('#looper-show-ratings'),false);
        await page.waitForFunction(()=>document.querySelector('.ratings-expandable button')?.getAttribute('aria-expanded')==='true');
        assert(await page.evaluate(() => Vz2Player.getState().position === 13 && !Vz2Player.getState().playing));
        await page.evaluate(async () => {
            Vz2Player.closeLooper();
            const r = Vz2App.getCarContext().recordings.find(r => r.id === 11);
            VZ2.userId = 18;
            await Vz2Player.openLooper(r, r.files[0]);
        });
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready');
        assert.equal(await page.evaluate(() => Vz2Player.getState().position), 0);
        await page.evaluate(async () => {
            Vz2Player.closeLooper();
            VZ2.userId = 17;
            const r = Vz2App.getCarContext().recordings.find(r => r.id === 11);
            await Vz2Player.openLooper(r, {...r.files[0], sha256:'other-version'});
        });
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready');
        assert.equal(await page.evaluate(() => Vz2Player.getState().position), 0);
        await page.goto('http://listening.test/index.php?view=looper&recording_id=11&time_ms=0');
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready');
        assert.equal(await page.evaluate(() => Vz2Player.getState().position), 0);
        await page.evaluate(async () => {
            const actions = {};
            Object.defineProperty(navigator, 'mediaSession', {configurable:true, value:{
                setActionHandler(name, handler) {
                    if (name.startsWith('seek')) throw new Error('Unsupported action');
                    actions[name] = handler;
                }
            }});
            await Vz2Player.play();
            const stalePlay = actions.play;
            if (!stalePlay || !actions.pause) throw Error('Partial support lost');
            Vz2Player.revokeSource();
            stalePlay();
            if (actions.play || Vz2Playback.current() || Vz2Player.getState().playing) throw Error('Revoked media resumed');
        });
        await page.evaluate(() => {
            Vz2CarMode.close(true);
            Vz2Player.closeLooper();
            const data = Vz2App.getCarContext();
            for (let i = 3; i <= 8; i++) data.collections.push({kind:'rehearsal', lifecycle:'active', id:i, title:'Test ' + i, sort_order:i});
            const base = data.recordings[0];
            data.recordings.push({...base, id:14, files:[{...base.files[0], id:14, original_name:'second.wav', url:'/sample14.wav'}]});
            data.recordings.push({...base, id:15, files:[{...base.files[0], id:15, original_name:'missing.wav', url:'/missing.wav'}]});
            Object.defineProperty(navigator, 'mediaSession', {value:undefined});
            Object.defineProperty(window, 'localStorage', {get() { throw Error('disabled'); }});
        });
        await page.locator('#car-mode-menu-open').click();
        assert.equal(await page.locator('#car-options h3').count(), 5);
        await page.getByText('Starší zkoušky', {exact:true}).click();
        assert.equal(await page.locator('#car-options h3').count(), 7);
        assert.equal(await page.locator('#car-options button').count(), 3);
        await page.locator('#car-options button').first().click();
        await page.waitForFunction(() => Vz2CarMode.getState()?.phase === 'ready');
        assert(await page.locator('#car-chapter-list').isVisible());
        await page.locator('#car-play').click();
        await page.waitForFunction(() => Vz2CarMode.getState().playing);
        await page.locator('#car-recording').click();
        await page.getByText('Starší zkoušky', {exact:true}).click();
        await page.locator('#car-options button').last().click();
        await page.waitForFunction(()=>Vz2CarMode.getState()?.phase==='error');
        assert(await page.evaluate(() => !Vz2CarMode.getState().playing));
        await page.locator('#car-recording').click();
        await page.getByText('Starší zkoušky', {exact:true}).click();
        await page.getByText('second.wav', {exact:true}).click();
        await page.waitForFunction(() => Vz2CarMode.getState()?.id === '14' && Vz2CarMode.getState().phase === 'ready');
        assert(await page.evaluate(() => document.querySelector('#car-mode').open &&
            !Vz2CarMode.getState().playing && !Vz2Playback.current()));
        console.log('PASS system ownership, storage isolation, empty picker, failed replacement, missing APIs');
        console.log('PASS independent queue, ratings, Looper isolation, rotation, controls, desktop, links and coordination');
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('http://listening.test/index.php?collection_id=1');
        await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
        await page.evaluate(files => Promise.all(files.map(f => Vz2Downloads.enqueue(f))), recordings.flatMap(r => r.files));
        await page.reload();
        await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
        const savedRequests = audioRequests; blockAudio = true;
        await page.evaluate(() => Vz2App.openRecording(12, 4000));
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready');
        await page.evaluate(async () => {
            window.kept = document.getElementById('looper-audio');
            kept.loop = true; kept.volume = .35;
            await Vz2Player.play();
        });
        const menuMix = async () => {
            await page.locator('#show-mixer').click();
            await page.locator('#mixer-panel').waitFor();
            assert(await page.locator('#topbar').isVisible());
            assert(!await page.locator('#player-shell').isVisible());
            assert(!await page.locator('#collections').isVisible());
        };
        await menuMix();
        assert(await page.evaluate(() => !MultitrackApp.getState() && kept.paused && !document.fullscreenElement));
        const retained = await page.evaluate(() => kept.currentTime);
        await page.locator('#mixer-back').click();
        assert(await page.evaluate(t => kept === document.getElementById('looper-audio') && kept.paused && kept.currentTime === t && kept.loop && kept.volume === .35, retained));
        await page.evaluate(() => Vz2App.openRecording(12));
        assert.equal(await page.evaluate(() => kept.currentTime), retained);
        await page.evaluate(() => Vz2App.openRecording(12, 0));
        assert.equal(await page.evaluate(() => kept.currentTime), 0);
        console.log('PASS menu without audio, independent Looper identity, pause, implicit time and explicit zero');
        const linked = page.locator('#index-recordings-now audio');
        assert.equal(await linked.count(), 0, 'linked rows do not acquire large audio blobs before Play');
        await page.locator('#index-plays [data-item="play:4"] .vz2-local-play').click();
        await mediaReady('#index-recordings-now audio');
        assert.match(await linked.getAttribute('src'), /^blob:/);
        await page.waitForFunction(() => !document.querySelector('#index-recordings-now audio').paused);
        await linked.evaluate(a => { a.currentTime = 5.2; a.dispatchEvent(new Event('timeupdate')); });
        await page.waitForFunction(() => { const a = document.querySelector('#index-recordings-now audio'); return a.paused && Math.abs(a.currentTime - 5) < 0.1; });
        const linkedUrl = await linked.getAttribute('src');
        await workspace('rehearsals');
        assert.equal(await page.evaluate(url => fetch(url).then(() => true, () => false), linkedUrl), false);
        console.log('PASS linked audio: saved source without HTTP, exact interval end and URL cleanup on navigation');

        await openAttempt(1);
        assert.equal(await audio.count(),0);
        await original(); await playing();
        const urls = [await audio.getAttribute('src')];
        assert(await audio.evaluate(a => a.currentTime >= 2 && a.currentTime < 2.5));
        await attempt.locator('[aria-label="Akce nahrávky"]').click();
        await attempt.getByText('Přehrát výstřižek').click();
        await playing();
        assert.equal(await audio.count(),1);
        urls.push(await audio.getAttribute('src'));
        assert(urls.every(url => url.startsWith('blob:')));
        await closeDetail();
        assert.deepEqual(await page.evaluate(urls => Promise.all(urls.map(url => fetch(url).then(() => true, () => false))), urls), [false, false]);
        assert.equal(audioRequests, savedRequests);
        console.log('PASS matrix audio: local source and clip, initial seek, exclusive playback and URL cleanup');

        await page.evaluate(() => {
            window.originalGet = idbKeyval.get; window.originalSource = Vz2Downloads.source; window.pendingSources = []; window.finishAudioReads = [];
            idbKeyval.get = (key, db) => key.includes('audio:1:') ? new Promise(resolve => { finishAudioReads.push(async () => resolve(await originalGet(key, db))); }) : originalGet(key, db);
            Vz2Downloads.source = (...args) => { const p = originalSource(...args); pendingSources.push(p.catch(() => {})); return p; };
        });
        await openAttempt(1);
        await original();
        await page.waitForFunction(() => finishAudioReads.length > 0 && pendingSources.length > 0);
        await closeDetail();
        await page.evaluate(async () => { await Promise.all(finishAudioReads.map(finish => finish())); await Promise.all(pendingSources); idbKeyval.get = originalGet; Vz2Downloads.source = originalSource; });
        assert.equal(await audio.count(),0);
        assert.equal(audioRequests, savedRequests);
        console.log('PASS matrix lifecycle: late storage read cannot restore a closed player');

        await openAttempt(2);
        assert.equal(await detail.locator('audio').count(), 0, 'multitrack never becomes a first-track audio element');
        await set(2).click();
        await page.waitForFunction(() => MultitrackApp.getState()?.id === '21' && MultitrackApp.getState()?.phase === 'ready');
        let state = await page.evaluate(() => MultitrackApp.getState());
        assert.equal(state.tracks.length, 2); assert.equal(state.source, 'offline'); assert(Math.abs(state.position - 7) < 0.1);
        assert.equal(await detail.isVisible(), false);
        assert.equal(await page.locator('#history-list').isVisible(), false);
        assert.equal(await page.evaluate(async () => {
            const pending = MultitrackApp.play();
            MultitrackApp.pause();
            await pending;
            return !MultitrackApp.getState().playing && !Vz2Playback.current();
        }), true, 'Immediate pause cancels a real Web Audio start');
        await page.evaluate(async () => { document.querySelector('#mt-master-volume').value = 37; document.querySelector('#mt-master-volume').dispatchEvent(new Event('input')); await MultitrackApp.play(); });
        await page.locator('#mixer-back').click();
        assert.equal(await page.evaluate(() => MultitrackApp.getState().playing), false);
        await openAttempt(1); await attempt.locator('.vz2-local-play').click(); await playing();
        await page.waitForFunction(() => !MultitrackApp.getState().playing && !document.querySelector('#history-audio audio').paused);
        await page.evaluate(() => MultitrackApp.play());
        await page.waitForFunction(() => MultitrackApp.getState().playing && [...document.querySelectorAll('#history-audio audio')].every(a => a.paused));
        await closeDetail();
        assert(await page.evaluate(() => MultitrackApp.getState().playing), 'closing the cell leaves Mixer playing');
        console.log('PASS exclusive playback: matrix audio pauses Mixer; every Mixer start pauses inline audio');
        await openAttempt(2);
        await set(2).click();
        assert.equal(await detail.isVisible(), false);
        assert.equal(await page.locator('#mt-master-volume').inputValue(), '37');
        assert.equal(await page.evaluate(() => MultitrackApp.getState().playing), false);
        await page.locator('#mixer-back').click();
        await openAttempt(3); assert.equal(await detail.locator('audio').count(), 0, 'even a one-track multitrack uses its explicit type');
        failMix = true;
        await set(3).click();
        await page.locator('#mt-notice').waitFor({state:'visible'});
        assert.equal(await page.evaluate(() => MultitrackApp.getState().id), '21');
        assert.equal(await page.locator('#mt-master-volume').inputValue(), '37');
        failMix = false;
        await page.locator('#mixer-close').click();
        await page.locator('[data-mix-id="22"]').click();
        await page.waitForFunction(() => MultitrackApp.getState()?.id === '22' && MultitrackApp.getState()?.phase === 'ready');
        state = await page.evaluate(() => MultitrackApp.getState());
        assert.equal(state.tracks.length, 1); assert.equal(state.source, 'offline'); assert.equal(state.position, 0);
        assert.equal(audioRequests, savedRequests);
        console.log('PASS matrix multitrack: all source tracks, clip with one track, correct start and failed replacement and retry');

        await page.locator('#mixer-back').click(); blockAudio = false;
        await page.evaluate(async f => { const db = idbKeyval.createStore('zkusebna-vz2-cache', 'audio'); await idbKeyval.set(Vz2Downloads.key(f), new Blob(['incomplete']), db); }, file(1));
        await openAttempt(1); await original(); await playing();
        assert.match(await audio.getAttribute('src'), /sample1\.wav$/);
        await attempt.locator('[aria-label="Akce nahrávky"]').click();
        await attempt.getByText('Přehrát výstřižek').click(); await playing();
        assert.match(await audio.getAttribute('src'), /^blob:/);
        await closeDetail();
        await page.evaluate(() => { window.originalGet = idbKeyval.get; idbKeyval.get = async () => { throw new DOMException('Storage unavailable', 'SecurityError'); }; });
        await openAttempt(1); await attempt.locator('.vz2-local-play').click(); await playing();
        assert.match(await audio.getAttribute('src'), /sample2\.wav$/);
        await original(); await playing();
        assert.match(await audio.getAttribute('src'), /sample1\.wav$/);
        await closeDetail(); await page.evaluate(() => { idbKeyval.get = originalGet; });
        console.log('PASS matrix fallback: incomplete local copy and inaccessible storage use the network');

        await openAttempt(2);
        for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 844 });
            assert(await detail.evaluate(d => { const r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && d.scrollWidth <= d.clientWidth + 1; }));
            assert(await set(2).isVisible());
        }
        await page.reload();
        await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
        await menuMix();
        assert.equal(await page.locator('#mixer-list [data-mix-id]').first().getAttribute('data-mix-id'), '22');
        assert.equal(await page.evaluate(() => MultitrackApp.getState()), null);
        const loadSet = async id => {
            if (await page.locator('#mixer-close').isVisible()) await page.locator('#mixer-close').click();
            await page.locator('[data-mix-id="' + id + '"]').click();
            await page.waitForFunction(id => MultitrackApp.getState()?.id === id && MultitrackApp.getState().phase === 'ready', id);
        };
        await loadSet('21');
        assert.equal(await page.locator('#mt-master-volume').inputValue(), '37');
        assert(Math.abs((await page.evaluate(() => MultitrackApp.getState())).position - 7) < .1);
        assert(await page.locator('#mt-tracks').isVisible());
        await page.locator('#mt-tracks .mt-channel-button').first().click();
        const channel = await page.evaluate(() => MultitrackApp.getState().tracks[0]);
        assert(channel.solo || channel.muted);
        await page.evaluate(() => MultitrackApp.seek(15));
        await loadSet('22');
        assert.equal(await page.locator('#mt-master-volume').inputValue(), '100');
        await loadSet('21');
        assert.deepEqual(await page.evaluate(() => MultitrackApp.getState().tracks[0]), channel);
        assert.equal(await page.evaluate(() => MultitrackApp.getState().position), 15);
        assert(await page.locator('#mixer-panel').evaluate(p => p.clientWidth >= p.scrollWidth - 1 && p.clientHeight > 200));
        console.log('PASS persistent selection, channel settings and independent master/position');
        const reopen = async () => {
            await page.reload();
            await page.waitForFunction(() => !document.documentElement.classList.contains('vz2-booting'));
            await menuMix();
        };
        account = 18;
        await reopen();
        await loadSet('21');
        assert.equal(await page.locator('#mt-master-volume').inputValue(), '100');
        assert.equal(await page.evaluate(() => MultitrackApp.getState().position), 0);
        account = 17;
        await reopen();
        failMix = 'offline';
        await loadSet('21');
        assert.equal(await page.locator('#mt-master-volume').inputValue(), '37');
        failMix = false;
        recordings[2].files[0].sha256 = 'a'.repeat(64);
        await reopen();
        blockAudio = false;
        await page.evaluate(f => Vz2Downloads.enqueue(f), recordings[2].files[0]);
        await loadSet('21');
        assert.equal(await page.locator('#mt-master-volume').inputValue(), '100');
        assert.equal(await page.evaluate(() => MultitrackApp.getState().position), 0);
        await page.evaluate(() => {
            const write = Storage.prototype.setItem;
            Storage.prototype.setItem = function(key, value) {
                if (key.includes('mix:v1')) throw new DOMException('QuotaExceededError');
                write.call(this, key, value);
            };
            MultitrackApp.seek(8);
        });
        await page.locator('#mixer-storage').waitFor();
        await loadSet('22');
        await loadSet('21');
        assert.equal(await page.evaluate(() => MultitrackApp.getState().position), 8);
        console.log('PASS account and manifest isolation, offline metadata and storage failure');
        await page.setViewportSize({width:1440,height:900});
        await page.locator('#mixer-back').click();
        await page.evaluate(() => Vz2App.openRecording(12, 4000));
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'ready');
        await page.locator('#looper-action-row').getByRole('button', {name:'poznámka',exact:true}).click();
        const draft = page.locator('#looper-timestamps [name=label]');
        await draft.fill('Looper draft');
        await page.locator('#car-mode-menu-open').click();
        await page.locator('#car-options button').first().click();
        await page.waitForFunction(()=>Vz2CarMode.getState()?.phase==='ready');
        await page.locator('#car-close').click();
        assert.equal(await draft.inputValue(), 'Looper draft');
        await menuMix();
        await page.locator('#mixer-timestamps summary').click();
        await page.locator('#mixer-timestamps').getByRole('button',{name:'poznámka',exact:true}).click();
        const mixDraft = page.locator('#mixer-timestamps [name=label]');
        const warned = () => page.evaluate(() => !dispatchEvent(new Event('beforeunload',{cancelable:true})));
        await mixDraft.fill('Mixer draft');
        assert(await warned());
        await mixDraft.fill('');
        assert(await warned(), 'Hidden Looper draft still needs protection');
        await mixDraft.fill('Mixer draft');
        await page.locator('#mixer-close').click();
        assert(await page.locator('#mixer-library').isVisible());
        await page.locator('[data-mix-id="22"]').click();
        await page.locator('.draft-guard [value=stay]').click();
        await page.locator('#mixer-close').click();
        assert.equal(await mixDraft.inputValue(), 'Mixer draft');
        await page.locator('#mixer-back').click();
        assert.equal(await draft.inputValue(), 'Looper draft');
        await page.evaluate(() => {
            const file = { id:999, sha256:'broken', url:'/missing.wav', byte_size:32 };
            window.failedOpen = Vz2Player.openLooper({id:999,files:[file]},file);
        });
        await page.locator('.draft-guard [value=discard]').click();
        assert.equal(await page.evaluate(() => failedOpen), false);
        assert.equal(await draft.inputValue(), 'Looper draft');
        assert.equal(await page.evaluate(() => Vz2Player.getState().id), '12');
        await menuMix();
        assert.equal(await mixDraft.inputValue(), 'Mixer draft');
        console.log('PASS simultaneous drafts, cancelled mixer replacement, failed Looper candidate keeps discarded draft');
        await page.locator('#mixer-back').click();
        await page.evaluate(() => {
            const original = window.fetch;
            window.writes = 0;
            window.fetch = (url, options) => {
                if (!String(url).includes('vz2_timestamps.php') || options?.method !== 'POST') return original(url, options);
                writes++;
                return new Promise(resolve => {
                    window.failSave = () => resolve(new Response(JSON.stringify({ok:false, error:'Zápis selhal'}), {status:409}));
                });
            };
        });
        await page.locator('#looper-timestamps .annotation-save').click();
        await page.waitForFunction(() => window.writes === 1);
        assert(await warned(), 'Save is pending');
        await page.locator('#player-close').evaluate(button => button.click());
        await page.getByText('Čekám na dokončení ukládání…').waitFor();
        await page.evaluate(() => failSave());
        await page.getByText('Zápis selhal', {exact:true}).waitFor();
        assert.equal(await draft.inputValue(), 'Looper draft');
        assert.equal(await page.evaluate(() => writes), 1);
        assert.equal(await page.evaluate(() => Vz2Player.getState().id), '12');
        assert(await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', {cancelable:true}))));
        console.log('PASS pending POST, 409, no duplicate write and beforeunload');
        recordings[1].files[0].sha256 = 'f'.repeat(64);
        await page.evaluate(() => window.dispatchEvent(new Event('online')));
        await page.waitForFunction(() => Vz2Player.getState()?.phase === 'archived');
        assert.equal(await draft.inputValue(), 'Looper draft');
        assert.equal(await page.locator('#looper-audio').getAttribute('src'), null);
        assert.equal(await page.evaluate(() => MultitrackApp.getState().position), 8);
        console.log('PASS changed Looper version disconnects audio, keeps authorised draft and unrelated Mixer');
        assert.deepEqual(errors, []);
        console.log('PASS matrix mobile: multitrack action fits at 320/390 px; no JavaScript errors');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
