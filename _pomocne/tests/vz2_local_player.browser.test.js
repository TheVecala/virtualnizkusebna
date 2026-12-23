'use strict';
// All requests intercepted, including the second document. No PHP execution.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const read = file => fs.readFileSync(path.resolve(__dirname, '../..', file));
const config = { userId:17, csrf:'test', write:false, admin:false, cachePrefix:'t5:' };
const index = require('./vz2_index_fixture')(config, {share:'<script defer src="/js/vz2-share.js"></script>'});
const php = read('nahravky.php').toString();
const scripts = php.match(/foreach \(\[('vz2-playback'.*?)\] as/)[1].replaceAll("'", '').split(',');
const standalone = '<!doctype html><meta charset="utf-8"><script>window.VZ2=' + JSON.stringify(config) + '</script>'
    + ['themes','vz2-plays-list','vz2-recordings-page'].map(s => '<link rel="stylesheet" href="/css/' + s + '.css">').join('')
    + ['vz2-controls',...scripts].map(s => '<script defer src="/js/' + s + '.js"></script>').join('')
    + php.slice(php.indexOf('<body')).replace(/<\?[\s\S]*?\?>/g, '');
function wav(seconds) {
    const b = Buffer.alloc(44 + 16000 * seconds);
    b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
    b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40);
    return b;
}
const bytes = {1:wav(180), 2:wav(13), 3:wav(8)};
const files = {};
for (const [n,b] of Object.entries(bytes)) files[n] = { id:+n, url:'/audio/' + n, original_name:n + '.wav',
    display_name:n + '.wav', state:'available', format:'wav', sha256:createHash('sha256').update(b).digest('hex'),
    byte_size:b.length, duration_ms:(b.length - 44) / 16 };
function source(id, start_ms = 0, end_ms = null) {
    return { recording_id:10+id, file_id:id, start_ms, end_ms, available:true, state:'available', duration_ms:files[id].duration_ms };
}
const items = {};
for (const [n,type] of ['original','original','clip','recording'].entries()) {
    const id = type === 'recording' ? 'recording:13' : 'play:' + (n+1);
    const original = n === 3 ? null : source(1,120000,n === 1 ? null : 155000);
    const sources = { original, clip:n === 2 ? source(2) : null, recording:n === 3 ? source(3) : null };
    items[id] = { id, kind:type === 'recording' ? type : 'play', label:'Pokus ' + (n+1), play_id:original ? n+1 : null,
        song_id:1, song_title:'Píseň', rehearsal_title:'Zkouška', rehearsal_id:2, available:true, has_detail:true,
        range:{start_ms:original?.start_ms ?? null, end_ms:original?.end_ms ?? null}, sources,
        technical:{source:type, file_name:files[sources[type].file_id].display_name},
        actions:{ play:{allowed:true,source:type}, open_original:{allowed:!!original,source:'original'},
            detail:{allowed:true}, keep_offline:{allowed:true,source:type} } };
}
items['play:1'].label = 'První pokus s dlouhým názvem bez zkrácení v otevřeném detailu';
items['play:1'].technical.file_name = 'zkouska-2026-03-28-kytara-zesilovac-mikrofon-stopa-03.wav';
const groups = [{id:'s1',title:'Píseň',item_ids:Object.keys(items)}];
const list = {ok:true,version:1,context:'recordings',userId:17,items,files,groups:{song:groups,rehearsal:groups},songs:[{id:1,title:'Píseň'}]};
const catalog = {ok:true,userId:17,collections:[{id:1,kind:'song',title:'Píseň',lifecycle:'active',recordings_revision:1}],
    recordings:Object.values(files).map(f => ({id:f.id+10,collection_id:1,kind:'single',title:f.display_name,lifecycle:'active',
        audio_state:'available',revision:1,timestamps_revision:1,duration_ms:f.duration_ms,files:[f]})),
    recording_links:[],attachments:[],operations:[],orders:[{kind:'song',revision:1}]};
(async () => {
    const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium',
        args:['--autoplay-policy=no-user-gesture-required']});
    const context = await browser.newContext({viewport:{width:390,height:844}});
    context.setDefaultTimeout(7500);
    const errors = [];
    context.on('page', page => page.on('pageerror', e => errors.push(e.stack)));
    let denied, hold, broken, requests = 0;
    await context.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), p = url.pathname;
        if (url.hostname !== 'local.test' || req.method() !== 'GET') return route.abort();
        if (p === '/nahravky.php' || p === '/index.php') return route.fulfill({ contentType:'text/html', body:p === '/index.php' ? index : standalone });
        if (/^\/(js|css)\//.test(p)) return route.fulfill({contentType:p.endsWith('.js')?'text/javascript':'text/css',body:read(p.slice(1))});
        if (p === '/php/ajax/vz2_plays.php') {
            const id = url.searchParams.get('id');
            if (id && hold) await hold;
            if (denied === 'network') return route.abort();
            if (typeof denied === 'number') return route.fulfill({status:denied,json:{ok:false}});
            return route.fulfill({json:id ? {...list, item:items[id],detail:{recordings:{},notes:[]}} : list});
        }
        if (p === '/php/ajax/vz2.php') return route.fulfill({json:catalog});
        if (p === '/php/ajax/vz2_content.php') return route.fulfill({json:{ok:true,document:null,posts:[],thread:{id:1},can_edit:false}});
        if (p === '/php/ajax/vz2_timestamps.php') return route.fulfill({json:{ok:true,recording_id:+url.searchParams.get('recording_id'),timestamps_revision:1,entries:[],can_edit:false}});
        if (p.startsWith('/audio/')) {
            requests++;
            if (broken && req.frame().url().includes('index.php')) return route.abort();
            const b = bytes[p.at(-1)], range = /^bytes=(\d+)-(\d*)$/.exec(req.headers().range || '');
            const a = range ? Number(range[1]) : 0, z = range?.[2] ? Math.min(Number(range[2]),b.length-1) : b.length-1;
            return route.fulfill({status:range ? 206 : 200,contentType:'audio/wav',body:b.subarray(a,z+1),
                headers:{'accept-ranges':'bytes',...(range ? {'content-range':'bytes ' + a + '-' + z + '/' + b.length} : {})}});
        }
        return route.fulfill({status:404,body:''});
    });
    try {
        const p = await context.newPage();
        const row = n => p.locator('#recordings-list [data-item="' + (n===4 ? 'recording:13':'play:'+n) + '"]');
        const toggle = n => row(n).locator('.vz2-local-play').click();
        const audio = p.locator('#recordings-header audio');
        const playing = () => p.waitForFunction(() => document.querySelector('#recordings-header audio')?.paused === false);
        const seek = ms => p.locator('#recordings-list .vz2-local-controls input').evaluate((el,n) => {
            el.value = n; el.dispatchEvent(new Event('input'));
        },ms);
        // Compare the same list controls in both documents, including keyboard focus.
        async function listStyles(page, selector) {
            const search = page.locator(selector + ' .vz2-plays-search').first();
            if (!await search.isVisible()) await page.locator(selector + ' .search-disclosure > summary').first().click();
            await search.waitFor();
            await page.keyboard.press('Tab');
            await search.focus();
            return search.evaluate(input => {
                const html = document.documentElement, previous = html.dataset.theme;
                const styles = ['light', 'dark'].map(theme => {
                    html.dataset.theme = theme;
                    const css = getComputedStyle(input);
                    const expected = name => css.getPropertyValue(name).trim().toLowerCase();
                    const hex = rgb => '#' + rgb.match(/\d+/g).map(n => (+n).toString(16).padStart(2,'0')).join('');
                    if (hex(css.backgroundColor) !== expected('--color-control-bg') ||
                        !input.matches(':focus-visible') || hex(css.outlineColor) !== expected('--color-focus') ||
                        css.borderRadius !== expected('--vz-control-radius')) throw Error(theme + ' search style');
                    const active = input.closest('.vz2-plays').querySelector('.vz2-plays-views button[aria-pressed=true]');
                    if (active && hex(getComputedStyle(active).backgroundColor) !== expected('--color-control-selected-bg'))
                        throw Error(theme + ' grouping style');
                    return [css.backgroundColor, css.outlineColor, css.borderRadius];
                });
                if (previous === undefined) delete html.dataset.theme;
                else html.dataset.theme = previous;
                input.blur();
                return styles;
            });
        }
        await p.goto('http://local.test/nahravky.php');
        const standaloneStyles = await listStyles(p, '#recordings-list');
        assert.notDeepEqual(standaloneStyles[0], standaloneStyles[1]);
        await p.locator('.vz2-plays-group-toggle').click();
        await row(1).locator('.vz2-plays-main').press('Enter');
        await row(1).locator('.vz2-plays-detail').waitFor();
        const viewport = p.viewportSize();
        for (const [width, theme, scale] of [[320,'light',1], [760,'dark',1.25]]) {
            await p.setViewportSize({width, height:800});
            await p.evaluate(({theme, scale}) => {
                document.documentElement.dataset.theme = theme;
                document.documentElement.style.fontSize = scale * 100 + '%';
            }, {theme, scale});
            assert(await p.locator('.vz2-plays').first().evaluate(n =>
                getComputedStyle(n).backgroundColor === getComputedStyle(document.body).backgroundColor));
            const sizes = await row(1).evaluate(node => {
                const size = selector => parseFloat(getComputedStyle(node.querySelector(selector)).fontSize);
                return ['.vz2-plays-label', '.vz2-plays-technical', '.vz2-plays-badge', '.vz2-plays-detail'].map(size);
            });
            assert(await row(1).locator('.vz2-plays-label, .vz2-plays-technical').evaluateAll(nodes =>
                nodes.every(n => n.clientWidth > 0 && n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1)));
            const main = width === 320 ? 13.5 : 15;
            assert.deepEqual(sizes, [main, main * .85, main * .8, 12.75]);
            assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        }
        await p.evaluate(() => document.documentElement.style.removeProperty('font-size'));
        await p.setViewportSize(viewport);
        await row(1).locator('.vz2-plays-line').evaluate(el => el.click());
        assert(await row(1).locator('.vz2-plays-detail').isHidden());
        assert.equal(requests,0);
        denied = 'network';
        await toggle(1);
        const reason = row(1).locator('.vz2-local-controls small');
        await reason.filter({hasText:/zařízení/}).waitFor();
        assert.match(await reason.textContent(), /připojení.*zařízení/i);
        const rowBox = await row(1).boundingBox();
        const activeError = p.locator('.vz2-notice[data-level=error]:visible');
        assert.equal(await activeError.count(), 1);
        await p.locator('.vz2-plays-search').fill('žádná');
        await p.locator('#recordings-header .vz2-notice').waitFor();
        assert.equal(await activeError.count(), 1);
        await p.locator('.vz2-plays-search').fill('');
        await reason.locator('.message-close').press('Enter');
        assert.equal(await activeError.count(), 0);
        assert.deepEqual(await row(1).boundingBox(), rowBox);
        await p.locator('.vz2-plays-search').fill('žádná');
        await p.locator('.vz2-plays-search').fill('');
        assert.equal(await activeError.count(), 0);
        denied = null;
        await toggle(1); await playing();
        assert.equal(await p.locator('.vz2-local-controls').count(),1);
        assert.equal(await row(1).locator('input').getAttribute('max'),'35000');
        await p.locator('.vz2-plays-search').fill('žádná');
        await p.locator('.vz2-local-summary button').click();
        assert(await audio.evaluate(a => a.paused && a.currentTime >= 120));
        await p.locator('.vz2-plays-search').fill('');
        await seek(7250);
        assert.equal(await audio.evaluate(a => a.currentTime),127.25);
        assert.equal(await row(1).locator('.vz2-local-controls output').first().evaluate(n => getComputedStyle(n).fontSize), '12.75px');
        const clocks = () => row(1).locator('.vz2-local-controls output').allTextContents();
        assert.deepEqual(await clocks(),['0:07','0:35']);
        await row(1).getByLabel('Vpřed o 10 sekund').click();
        assert.deepEqual(await clocks(),['0:17','0:35']);
        assert.equal(await audio.evaluate(a => a.currentTime),137.25);
        await row(1).getByLabel('Zpět o 10 sekund').click();
        await row(1).getByLabel('Zpět o 10 sekund').click();
        assert.deepEqual(await clocks(),['0:00','0:35']);
        await seek(30000);
        await row(1).getByLabel('Vpřed o 10 sekund').click();
        assert.deepEqual(await clocks(),['0:35','0:35']);
        assert.equal(await audio.evaluate(a => a.currentTime),155);
        await seek(7250);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await audio.evaluate(a => { a.currentTime = 50; });
        await p.waitForFunction(() => document.querySelector('audio').currentTime === 120);
        await audio.evaluate(a => {
            const native = a.pause;
            a.pause = function() { if (!this.paused) window.stoppedAt = this.currentTime; native.call(this); };
        });
        await seek(34800); await toggle(1);
        await row(1).getByText('Nahrávka dohrála.').waitFor();
        assert.deepEqual(await audio.evaluate(a => [a.paused,a.currentTime]),[true,155]);
        console.log('B before correction (ms)', await p.evaluate(() => Math.round((stoppedAt - 155) * 1000)));
        await seek(34200);
        await toggle(1); await playing();
        const bg = await context.newPage();
        await bg.bringToFront();
        console.log('second tab, visibility', await p.evaluate(() => document.visibilityState));
        await audio.evaluate(a => {
            // Occupy the event loop across the deadline. The final position must be clamped.
            const wait = setInterval(() => {
                if (a.paused || a.currentTime > 154.88) {
                    clearInterval(wait);
                    const until = performance.now() + 180;
                    while (performance.now() < until) { /* scripted load */ }
                }
            },10);
        });
        await row(1).getByText('Nahrávka dohrála.').waitFor();
        console.log('loaded B before correction (ms)', await p.evaluate(() => Math.round((stoppedAt - 155) * 1000)));
        assert.deepEqual(await audio.evaluate(a => [a.paused,a.currentTime]),[true,155]);
        await bg.close();
        await toggle(2); await playing();
        assert.match(await row(2).innerText(),/není určen/);
        await seek(59900);
        await p.waitForFunction(() => document.querySelector('audio').ended);
        await toggle(4); await playing();
        assert.equal(await row(4).locator('input').getAttribute('max'),'8000');
        await toggle(3); await playing();
        assert.equal(await row(3).locator('input').getAttribute('max'),'13000');
        console.log('PASS T5a/b: keyboard, detail, filter, header, single controls, 127250, A/B, open EOF, recording and clip');
        const tab = p.waitForEvent('popup');
        await row(3).locator('.vz2-local-open').click();
        const editor = await tab;
        await editor.setViewportSize({width:1440,height:900});
        const state = () => editor.evaluate(() => Vz2Player.getState());
        await editor.waitForFunction(() => window.Vz2Player?.getState()?.phase === 'ready');
        await p.waitForFunction(() => document.querySelector('audio').paused);
        assert.deepEqual(await listStyles(editor, '#index-plays'), standaloneStyles);
        assert.equal((await state()).id,'12');
        assert.equal((await state()).playing,false);
        assert(Math.abs((await state()).position - await audio.evaluate(a => a.currentTime)) < .35);
        const original = async () => {
            await row(3).getByRole('button',{name:'Akce nahrávky'}).click();
            await row(3).getByText('Otevřít originál v editoru').click();
        };
        await original();
        await editor.waitForFunction(() => Vz2Player.getState()?.id === '11');
        assert.deepEqual((await state()).range,{start:120000,end:155000});
        assert.equal((await state()).position,120);
        await editor.locator('#looper-transfer-status').getByText(/Přesnou pozici nelze převést/).waitFor();
        assert.equal(await editor.locator('#looper-audio').evaluate(a => a.loop),false);
        assert.equal(await editor.locator('.looper-draft-edge').count(),2);
        await toggle(1); await playing(); await toggle(1); await seek(7250);
        await row(1).locator('.vz2-local-open').click();
        await editor.waitForFunction(() => Vz2Player.getState().position === 127.25);
        assert.equal((await state()).playing,false);
        await toggle(4); await playing();
        broken = true;
        await row(4).locator('.vz2-local-open').click();
        await p.locator('#recordings-status').getByText(/Nelze načíst/).waitFor();
        assert.equal((await state()).id,'11');
        assert(!await audio.evaluate(a => a.paused));
        broken = false;
        console.log('PASS T5c: real editor tab, running clip, original fallback, paused transfer, failed candidate keeps both');

        await editor.click('#song-files > summary');
        const card = editor.locator('#song-files [data-item="recording:13"]');
        await card.locator('.vz2-local-play').click();
        await editor.waitForFunction(() => document.querySelector('#index-recordings-now audio')?.currentTime > .1);
        await require('./vz2_open_management')(editor.locator('#recording-13'));
        await editor.click('#recording-actions-13 .recording-looper-entry');
        await editor.waitForFunction(() => Vz2Player.getState()?.id === '13' && document.querySelector('#index-recordings-now audio').paused);
        assert.equal((await state()).playing,false);
        assert((await state()).position > 0);
        // Restore a transfer without entering Listen or adding a URL route.
        await editor.evaluate(() => Vz2Player.seek(3.125));
        assert.notEqual(new URL(editor.url()).searchParams.get('recording_id'),'13');
        await editor.reload();
        await editor.waitForFunction(() => window.Vz2Player?.getState()?.phase === 'ready');
        assert.equal((await state()).id,'13');
        assert.equal((await state()).position,3.125);
        assert.equal((await state()).playing,false);
        await editor.evaluate(() => Vz2App.openRecording(11,127250));
        assert.equal((await state()).id,'11');
        console.log('PASS existing index row transfers without navigation or autoplay');

        // Read-only, no local sender for this take. Reopening must preserve the work.
        const openTake = editor.locator('#index-plays [data-item="play:1"] .vz2-local-open');
        await openTake.click();
        await editor.waitForFunction(() => Vz2Player.getState()?.range?.start === 120000 && Vz2Player.getState().position === 120);
        await editor.locator('#looper-clear').click();
        await editor.locator('#looper-wave').click({position:{x:50,y:45}});
        await editor.locator('#looper-a').click();
        const a = (await state()).range.start;
        assert(a > 0);
        await editor.evaluate(ms => Vz2Player.seek(ms / 1000 + .6),a);
        await editor.locator('#looper-b').click();
        await editor.locator('#looper-zoom-in').click();
        await editor.waitForFunction(() => Number(document.querySelector('#looper-wave').dataset.rangeEnd) < 180000);
        const zoom = await editor.locator('#looper-wave').getAttribute('data-range-end');
        await editor.locator('#looper-loop').click();
        assert.equal((await state()).playing,false);
        await editor.locator('#looper-play').click();
        await editor.waitForFunction(ms => Vz2Player.getState().position * 1000 > ms + 350,a);
        await editor.waitForFunction(ms => Vz2Player.getState().position * 1000 < ms + 300,a);
        await editor.locator('#looper-play').click();
        assert(await editor.evaluate(ms => ['loop','range'].every(type => Vz2Player.shareOptions().some(({target:t}) =>
            t.target === type && t.start_ms === ms && t.end_ms === ms + 600)),a));
        const retained = await state();
        await openTake.click();
        await editor.waitForTimeout(200);
        assert.deepEqual(await state(),retained);
        assert.equal(await editor.locator('#looper-wave').getAttribute('data-range-end'),zoom);
        assert.equal(await editor.locator('#looper-loop').getAttribute('aria-pressed'),'true');
        await editor.evaluate(async () => { const r=Vz2App.getCarContext().recordings.find(r=>String(r.id)===Vz2Player.getState().id); await Vz2CarMode.openRecording(r); Vz2CarMode.close(); });
        assert.equal(await editor.locator('#looper-loop').getAttribute('aria-pressed'),'true');
        assert.deepEqual((await state()).range,retained.range);
        await editor.evaluate(() => Vz2Player.seek(129.5));
        await editor.reload();
        await editor.waitForFunction(() => window.Vz2Player?.getState()?.phase === 'ready');
        assert.equal((await state()).position,129.5);
        assert.equal((await state()).playing,false);
        await editor.evaluate(() => Vz2App.openRecording(11,0));
        assert.equal((await state()).position,0);
        await editor.evaluate(() => Vz2App.openRecording(11,127250));
        console.log('PASS 12C read-only A/B, wrap, zoom, share, same take, listening, reload, explicit zero');

        // Add two independent hosts to the actual index fixture, without changing its catalogue.
        await editor.evaluate(data => {
            window.fixture = data;
            window.hosts = [0,1].map(() => {
                const header = document.createElement('header'), body = document.createElement('section');
                document.body.append(header,body);
                const player = Vz2LocalPlayer.create({header, onOpenLooper:job => Vz2App.receivePlay(job)});
                const list = Vz2PlaysList.create(body,{data,localPlayer:player,grouped:false});
                return {player,list,header,body};
            });
            window.payload = (id,name = 'play') => Vz2PlaysModel.action(data,data.items[id],name);
            window.source = (id,name) => Vz2PlaySource.snapshot(payload(id,name));
        },list);
        assert.deepEqual(await editor.evaluate(() => {
            const row = structuredClone(payload('play:1'));
            Object.assign(row.source, {start_ms:750000,end_ms:990000,duration_ms:1200000});
            const {player, body} = hosts[0];
            const readings = [750000, 760000, 990000].map(at => {
                player.openAt(row, at);
                const controls = body.querySelector('.vz2-local-controls');
                return [...Array.from(controls.querySelectorAll('output'), o => o.textContent),
                    Number(controls.querySelector('input').value), player.snapshot().position_ms];
            });
            player.close();
            return readings;
        }), [['0:00','4:00',0,750000], ['0:10','4:00',10000,760000], ['4:00','4:00',240000,990000]]);
        const calibration = await editor.evaluate(() => {
            const s = Vz2PlaySource, c = source('play:3'), o = source('play:3','open_original');
            const map = {original:s.version(o), clip:s.version(c), original_ms:120000, clip_ms:0};
            const invalid = [0,-5,NaN,120000].map(d => { try { s.bounds(o,d); return false; } catch { return true; } });
            return [s.convert(c,o,7250,map),s.convert(o,c,127250,map),s.convert(c,o,7250,{...map,clip:'other'}), invalid];
        });
        assert.deepEqual(calibration,[{exact:true,position_ms:127250,reason:'offset'},
            {exact:true,position_ms:7250,reason:'offset'},{exact:false,position_ms:120000,reason:'unknown'},[true,true,true,true]]);
        await editor.evaluate(async () => {
            const a = hosts[0].player, b = hosts[1].player;
            await a.play(payload('play:1'));
            a.seek(7250);
            hosts[0].body.querySelector('.vz2-local-controls input').focus();
            hosts[0].list.setData({...fixture,items:{...fixture.items,'play:1':{...fixture.items['play:1'],label:'Nový název'}}});
            await Promise.resolve();
            if (document.activeElement !== hosts[0].body.querySelector('.vz2-local-controls input')) throw Error('lost focus');
            hosts[0].list.setRestriction(() => false);
            a.setVisibility(false);
            if (!a.snapshot().playing || hosts[0].header.firstElementChild.hidden) throw Error('render lost player');
            hosts[0].list.setRestriction(null);
            a.setVisibility(true);
            if (!hosts[0].body.querySelector('.vz2-local-controls')) throw Error('controls missing');
            await b.play(payload('play:2'));
            if (a.snapshot().playing || a.snapshot().relative_ms < 7250 || !b.snapshot().playing) throw Error('wrong owner');
            b.seek(-50);
            if (b.snapshot().position_ms !== 120000) throw Error('seek below start');
            a.seek(50000);
            if (a.snapshot().position_ms !== 155000) throw Error('seek beyond end');
            b.pause();
            await a.play(payload('play:3'));
            if (a.snapshot().relative_ms > 1000) throw Error('new selection did not reset');
        });
        let unlock;
        hold = new Promise(resolve => { unlock = resolve; });
        const pending = editor.waitForRequest(r => r.url().includes('vz2_plays.php') && r.url().includes('id='));
        await editor.evaluate(() => { window.transfer = hosts[0].player.transfer(payload('play:3')); });
        await pending;
        assert(await editor.evaluate(() => hosts[0].player.snapshot().playing));
        await editor.evaluate(() => { window.next = hosts[1].player.play(payload('play:2')); });
        hold = null; unlock();
        assert.equal(await editor.evaluate(() => transfer),false);
        await editor.evaluate(() => next);
        assert.equal((await state()).id,'11');
        assert(await editor.evaluate(() => hosts[1].player.snapshot().playing));
        await editor.evaluate(async () => {
            const a = hosts[0].player, b = hosts[1].player;
            b.pause();
            a.seek(7250);
            const ok = await Vz2App.receivePlay({document,valid:()=>true,position:()=>a.snapshot().position_ms,
                from:source('play:3'),target:source('play:3','open_original'),
                mapping:{clip:Vz2PlaySource.version(source('play:3')),original:Vz2PlaySource.version(source('play:3','open_original')),
                    original_ms:120000,clip_ms:0}});
            if (!ok || Vz2Player.getState().position !== 127.25) throw Error('mapped position');
            const proto = HTMLMediaElement.prototype, desc = Object.getOwnPropertyDescriptor(proto,'currentTime');
            Object.defineProperty(proto,'currentTime',{...desc,set() { throw Error('test seek failure'); }});
            try {
                if (await a.transfer(payload('play:3'))) throw Error('accepted failed seek');
            } finally { Object.defineProperty(proto,'currentTime',desc); }
            if (Vz2Player.getState().id !== '11' || a.snapshot().position_ms !== 7250) throw Error('failed candidate replaced original');
        });
        hold = new Promise(resolve => { unlock = resolve; });
        const late = editor.waitForRequest(r => r.url().includes('vz2_plays.php') && r.url().includes('id='));
        await editor.evaluate(() => { window.late = hosts[0].player.transfer(payload('play:3')); });
        await late;
        await editor.evaluate(() => hosts[0].player.select(payload('play:1')));
        hold = null; unlock();
        assert.equal(await editor.evaluate(() => late),false);
        assert.equal((await state()).id,'11');
        console.log('PASS T5a/c: two lists, metadata refresh, hide, concurrent play, bounds, map/version, failed seek, stale transfers');
        await editor.evaluate(async () => {
            const a = hosts[0].player, b = hosts[1].player;
            await Vz2Downloads.enqueue(fixture.files[1]);
            await a.play(payload('play:1')); await b.play(payload('play:1'));
            const urls = hosts.map(h => h.header.querySelector('audio').src);
            if (!urls.every(url => url.startsWith('blob:')) || urls[0] === urls[1]) throw Error('expected two blob URLs');
            hosts[0].list.destroy();
            if (await fetch(urls[0]).then(() => true,() => false) || !b.snapshot().playing) throw Error('wrong URL lifetime');
            b.pause();
        });
        denied = 'network';
        await editor.evaluate(() => hosts[1].player.play());
        assert(await editor.evaluate(() => hosts[1].player.snapshot().playing));
        for (const code of [503,403,404]) {
            denied = code;
            await editor.evaluate(async () => { const b=hosts[1].player; b.pause(); await b.play(); });
            assert.equal(await editor.evaluate(() => hosts[1].player.snapshot().phase),'error');
            assert.match(await editor.evaluate(() => hosts[1].body.querySelector('.vz2-local-controls small').textContent),
                {503:/Chyba serveru/,403:/Přístup byl zamítnut/,404:/nebyla nalezena/}[code]);
            if (code !== 503) {
                denied = 'network';
                await editor.evaluate(() => hosts[1].player.play());
                assert.equal(await editor.evaluate(() => hosts[1].header.querySelector('audio')),null);
            }
            denied = null;
            await editor.evaluate(() => hosts[1].player.play());
            assert(await editor.evaluate(() => hosts[1].player.snapshot().playing));
        }
        const previous = files[1].sha256;
        files[1].sha256 = 'f'.repeat(64);
        await editor.evaluate(() => {
            const read = idbKeyval.get;
            const gate = new Promise(resolve => { window.completeRead = resolve; });
            idbKeyval.get = async (...args) => {
                if (String(args[0]).includes('audio:2:')) { window.readPending = true; await gate; }
                return read(...args);
            };
            dispatchEvent(new Event('online'));
        });
        await editor.waitForFunction(() => !hosts[1].header.querySelector('audio'));
        await editor.waitForFunction(() => window.readPending);
        files[1].sha256 = previous;
        denied = 401;
        await editor.evaluate(() => hosts[1].player.play());
        await editor.waitForFunction(() => Vz2Player.getState() === null && hosts[1].player.snapshot() === null);
        await editor.evaluate(() => completeRead());
        await editor.waitForTimeout(150);
        assert.deepEqual(await editor.evaluate(() => Vz2Downloads.inventory()),[]);
        console.log('PASS T0: independent local URLs, offline read, 503, refusal then network loss, hash change and 401');
        denied = null;
        await editor.close();
        await toggle(1); await playing();
        const retryTab = p.waitForEvent('popup');
        await row(1).locator('.vz2-local-open').click();
        const closed = await retryTab;
        await closed.close();
        await p.locator('#recordings-status').getByText(/není připravena/).waitFor();
        assert(!await audio.evaluate(a => a.paused));
        assert.deepEqual(errors,[]);
        console.log('PASS closing receiver before confirmation does not pause sender');
    } catch (e) { console.error(errors); throw e; }
    finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
