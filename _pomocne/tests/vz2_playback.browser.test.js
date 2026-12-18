'use strict';
// In-memory WAV, actual Chromium media elements. No network or application data.
const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
        args: ['--autoplay-policy=no-user-gesture-required'] });
    try {
        const context = await browser.newContext();
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html',
                body: '<audio id="a"></audio><audio id="b"></audio><div id="queue"></div>' });
            return route.abort();
        });
        await page.goto('http://playback.test/');
        await page.evaluate(() => { window.VZ2 = { cachePrefix:'vz3-test:' }; });
        for (const name of ['vz2-playback', 'vz2-playback', 'vz2-cache', 'vz2-downloads', 'vz2-notices', 'vz2-audio', 'vz2-play-preview', 'vz2-playlist-queue']) {
            await page.addScriptTag({ path: path.resolve(__dirname, '../../js/' + name + '.js') });
        }
        await page.evaluate(() => { window.Vz2TimestampStore = { select() {}, subscribe() {} }; });
        await page.addScriptTag({ path: path.resolve(__dirname, '../../js/vz2-timestamp-playback.js') });
        const wav = Buffer.alloc(44 + 16000 * 10);
        wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
        wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
        wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32);
        wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
        await page.evaluate(async data => {
            const blob = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type:'audio/wav' });
            const a = document.querySelector('#a'), b = document.querySelector('#b'), P = Vz2Playback;
            const url = URL.createObjectURL(blob);
            a.src = b.src = url;
            const check = (condition, name) => { if (!condition) throw Error(name); };
            const wait = async predicate => {
                const end = performance.now() + 5000;
                while (!predicate()) {
                    if (performance.now() > end) throw Error('timeout: ' + predicate);
                    await new Promise(resolve => setTimeout(resolve, 10));
                }
            };
            const gate = () => {
                let open;
                const promise = new Promise(resolve => { open = resolve; });
                return { promise, open };
            };
            let starts = 0, overlap = false;
            document.addEventListener('play', () => {
                starts++;
                if ([...document.querySelectorAll('audio')].filter(audio => !audio.paused).length > 1) overlap = true;
            }, true);

            let interrupts = 0;
            const registered = P.register('test', { start() {}, pause() { interrupts++; } });
            let duplicate = false;
            try { P.register('test', {}); } catch { duplicate = true; }
            check(duplicate, 'duplicate id rejected');
            await registered.play();
            await P.play(a);
            check(interrupts === 1, 'one pause on takeover');
            registered.dispose();
            registered.dispose();
            check(interrupts === 2, 'idempotent disposal');
            const first = P.current();
            const slow = gate(), pending = P.play(b, () => slow.promise);
            check(a.paused && first.signal.aborted, 'silence before awaiting prepare');
            P.pause(b);
            slow.open();
            check(await pending === 'cancelled' && b.paused && !P.current(), 'pause during prepare');
            const old = gate(), oldPlay = P.play(a, () => old.promise);
            await P.play(a);
            old.open();
            check(await oldPlay === 'cancelled' && !a.paused, 'stale start cannot stop newer use');
            const swapped = Vz2Offline.useBlob(a, blob);
            await P.play(b);
            await wait(() => !a.dataset.sourceSwitching);
            check(a.paused && !b.paused, 'late blob metadata cannot resume');
            const owner = P.current();
            await a.play().catch(() => {});
            await wait(() => a.paused);
            check(P.current() === owner && !b.paused, 'native play cannot steal ownership');
            const delayed = gate(), nativePlay = a.play.bind(a);
            a.play = async () => { await delayed.promise; return nativePlay(); };
            const latePlay = P.play(a);
            await P.play(b);
            delayed.open();
            check(await latePlay === 'cancelled' && a.paused && !b.paused, 'late native promise');
            delete a.play;
            const denied = new Audio();
            denied.play = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
            await P.play(denied).then(() => { throw Error('missing rejection'); }, e => check(e.name === 'NotAllowedError', 'error type'));
            check(!P.current() && b.paused, 'no rollback after rejection');

            const host = document.querySelector('#queue');
            const item = { available:true, file:{ url }, start_ms:1000, end_ms:5000 };
            let resolver, read, releases = 0, acquisitions = 0;
            const queue = new Vz2PlaylistQueue({ host,
                resolve: async item => { await resolver?.promise; return item; },
                source: async () => { acquisitions++; await read?.promise; return { url, release() { releases++; } }; }
            });
            queue.replace([item, item]);
            await P.play(a);
            await queue.select(0);
            await wait(() => queue.phase === 'ready');
            check(!a.paused && queue.audio.paused, 'load and seek do not claim playback');
            await queue.play();
            const queueTicket = P.current();
            check(a.paused && !queue.audio.paused, 'queue wins');
            queue.seek(4);
            await wait(() => queue.index === 1 && queue.state().playing);
            check(queueTicket === P.current() && acquisitions === 2, 'one continuation on same ticket');
            // Exercise the original reused element and an independent competitor.
            const fresh = document.createElement('audio');
            document.body.append(fresh);
            fresh.src = url;
            for (const rival of [b, fresh]) {
                const initial = acquisitions;
                await queue.select(0, true);
                await wait(() => queue.state().playing);
                const interruptedTicket = P.current();
                const events = [];
                const trace = new AbortController();
                // Capture before the target's listeners and distinguish an already
                // paused element from a pause initiated by our adapter.
                const pause = rival.pause;
                rival.pause = function () {
                    events.push(['pause()',this.currentTime,this.paused,P.current()?.sequence,new Error().stack]);
                    return pause.call(this);
                };
                for (const type of ['play','playing','pause','ended','error']) {
                    rival.addEventListener(type, event => events.push([type, rival.currentTime, P.current()?.sequence,
                        rival.paused,rival.ended,rival.readyState,event.timeStamp,performance.now()]), {signal:trace.signal});
                }
                resolver = gate();
                queue.seek(4);
                await wait(() => queue.index === 1 && queue.phase === 'loading');
                check(await P.play(rival) === 'started', 'takeover starts');
                const takeover = P.current(), startsBeforeResolve = starts;
                check(interruptedTicket.signal.aborted && takeover !== interruptedTicket && !queue.wantsPlay,
                    'takeover cancels auto-next before resolver returns');
                resolver.open();
                await wait(() => queue.phase === 'ready');
                check(queue.audio.paused && !queue.wantsPlay && !rival.paused && P.current() === takeover &&
                    starts === startsBeforeResolve, 'interrupted auto-next ' + JSON.stringify({
                    reused:rival === b, index:queue.index, phase:queue.phase, wantsPlay:queue.wantsPlay, queuePaused:queue.audio.paused,
                    otherPaused:rival.paused, otherEnded:rival.ended, otherTime:rival.currentTime, ticket:P.current()?.sequence,
                    interruptedTicket:interruptedTicket?.sequence, acquisitions, events
                }));
                trace.abort();
                delete rival.pause;
                read = gate();
                const loading = queue.select(0, true);
                await wait(() => acquisitions === initial + 3);
                queue.pause();
                read.open();
                await loading;
                await wait(() => queue.phase === 'ready');
                check(!queue.wantsPlay && queue.audio.paused && rival.paused && b.paused, 'pause during source read');
            }
            P.release(fresh);
            fresh.removeAttribute('src');
            fresh.load();
            fresh.remove();
            read = gate();
            const prior = acquisitions;
            const abandoned = queue.select(1, true);
            await wait(() => acquisitions === prior + 1);
            queue.destroy();
            read.open();
            await abandoned;
            check(!host.childElementCount && releases === acquisitions, 'destroy releases late source');
            for (let i = 0; i < 100; i++) {
                queue.replace([item]);
                await queue.select(0, true);
                queue.destroy();
            }
            check(releases === acquisitions && !host.childElementCount && !P.current(), '100 remounts');
            let loops = 0;
            const adapter = {
                canPlay: () => true, durationMs: () => 10000,
                currentTimeMs: () => Math.round(a.currentTime * 1000),
                playRange: (start, end, ticket) => {
                    loops++;
                    a.currentTime = start / 1000;
                    return ticket ? P.startMedia(a, ticket) : P.play(a);
                }
            };
            await Vz2TimestampPlayback.play(adapter, { id:'t1', start_ms:9800, end_ms:10000 }, { repeat:true });
            const loopOwner = P.current();
            await wait(() => loops > 1);
            check(P.current() === loopOwner, 'loop to EOF retains its ticket');
            await P.play(b);
            await wait(() => Vz2TimestampPlayback.state() === null);
            check(a.paused && !b.paused, 'interrupted loop cannot take over');
            const db = idbKeyval.createStore('zkusebna-vz2-cache', 'audio');
            const file = { id:7, url:'/file.wav', sha256:'a'.repeat(64), byte_size:blob.size };
            await idbKeyval.set(Vz2Downloads.key(file), blob, db);
            const firstUrl = await Vz2Downloads.source(file);
            const secondUrl = await Vz2Downloads.source(file);
            firstUrl.release();
            check(firstUrl.url !== secondUrl.url && (await fetch(secondUrl.url)).ok, 'independent local URLs');
            secondUrl.release();
            // The previous loop left element a less than 200 ms from EOF. Give the
            // competing player the whole file and control when IDB can return.
            a.currentTime = 0;
            await wait(() => !a.seeking);
            const get = idbKeyval.get, deliver = gate();
            let readComplete = false;
            idbKeyval.get = async (...args) => {
                const result = await get(...args);
                readComplete = true;
                await deliver.promise;
                return result;
            };
            const inline = Vz2Audio.mountFile(file, { inlineControls:true });
            document.body.append(inline.root);
            try {
                const pendingRead = inline.play(), reading = P.current();
                await wait(() => readComplete);
                check(reading.current() && inline.audio.paused, 'IDB result still pending');
                check(await P.play(a) === 'started', 'other space starts during IDB read');
                const winner = P.current(), before = starts;
                check(reading.signal.aborted && !a.paused, 'IDB intent cancelled synchronously');
                deliver.open();
                await pendingRead;
                check(P.current() === winner && !a.paused && inline.audio.paused && starts === before,
                    'IDB read cannot steal playback ' + JSON.stringify({
                        ticket:P.current()?.sequence, winner:winner.sequence, ended:a.ended, time:a.currentTime, inline:inline.audio.paused
                    }));
            } finally { deliver.open(); idbKeyval.get = get; }
            await inline.play();
            check(a.paused && !inline.audio.paused, 'explicit local Play wins');
            inline.destroy();
            const originalFetch = window.fetch;
            try {
                for (const status of [401, 403, 404]) {
                    const localItem = { ...item, id:'play:' + status, file };
                    queue.resolve = (row, signal) => Vz2PlayPreview.resolve(row, signal, 'recordings');
                    queue.replace([localItem]);
                    window.fetch = async () => new Response(null, { status });
                    await queue.select(0, true);
                    check(!P.current() && queue.phase === 'error', 'server denial ' + status);
                    window.fetch = async () => { throw TypeError('offline'); };
                    await queue.play();
                    check(queue.phase === 'error' && !P.current() && !queue.audio, 'no offline bypass ' + status);
                }
            } finally { window.fetch = originalFetch; queue.destroy(); }
            queue.resolve = async row => row;
            queue.replace([item]);
            await queue.select(0, true);
            await wait(() => queue.state().playing);
            const beforeHide = queue.audio;
            dispatchEvent(new PageTransitionEvent('pagehide', { persisted:true }));
            dispatchEvent(new PageTransitionEvent('pageshow', { persisted:true }));
            check(queue.audio === beforeHide && queue.audio.paused && !queue.wantsPlay, 'persisted page keeps paused queue');
            queue.destroy();
            const pendingPage = gate(), leaving = P.play(a, () => pendingPage.promise);
            dispatchEvent(new PageTransitionEvent('pagehide', { persisted:true }));
            dispatchEvent(new PageTransitionEvent('pageshow', { persisted:true }));
            pendingPage.open();
            await leaving;
            check(a.paused && !P.current() && !overlap && starts > 0, 'pagehide or overlap');
            P.release(a); P.release(b); P.release(denied);
            URL.revokeObjectURL(swapped); URL.revokeObjectURL(url);
        }, wav.toString('base64'));
        const tab = await context.newPage();
        await tab.route('**/*', route => route.fulfill({ contentType:'text/html', body:'<audio></audio>' }));
        await tab.goto('http://playback.test/');
        await tab.addScriptTag({ path: path.resolve(__dirname, '../../js/vz2-playback.js') });
        for (const target of [page, tab]) await target.evaluate(async data => {
            const audio = document.querySelector('audio');
            audio.src = 'data:audio/wav;base64,' + data;
            await Vz2Playback.play(audio);
        }, wav.toString('base64'));
        for (const target of [page, tab]) assert(await target.evaluate(() => !document.querySelector('audio').paused));
        assert.deepEqual(errors, []);
        console.log('PASS exclusive media, pending cancellation, Blob, stale play, queue continuation, 100 remounts, EOF loop, IDB, denied fallback, pagehide and independent tabs');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
