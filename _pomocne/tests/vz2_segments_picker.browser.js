'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

module.exports = async ({ base, clients, request, check, sourcePath, recordings, ids, songs, linkClip, deletePlay }) => {
    const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(),
        args:['--autoplay-policy=no-user-gesture-required'] });
    try {
        const page = await browser.newPage({ viewport:{ width:1440, height:1000 } });
        page.setDefaultTimeout(7500);
        const requests = [], errors = [];
        page.on('request', r => requests.push({ url:new URL(r.url()), type:r.resourceType(), method:r.method() }));
        page.on('pageerror', e => errors.push(e.message));
        const get = name => page.locator('#' + name);
        const list = get('segments-plays');
        const search = list.getByRole('searchbox');
        const row = id => list.locator('[data-item="' + id + '"]');
        const group = name => list.getByRole('button', { name, exact:true });
        const main = id => row(id).locator('button.vz2-plays-main');
        const choose = id => main(id).press('Enter');
        const isProjection = url => url.pathname.endsWith('/vz2_plays.php') && !url.searchParams.has('id');
        const projection = () => requests.filter(({url}) => isProjection(url));
        const timestampGets = () => requests.filter(({url,method}) => url.pathname.endsWith('/vz2_timestamps.php') && method === 'GET');
        const media = () => requests.filter(({url,type}) => type === 'media' || url.pathname.endsWith('/vz2_peaks.php'));
        const panel = recording => page.locator('#segments-panel .segment-recording[data-recording-id="' + recording + '"]');
        const shots = process.env.VZ2_SEGMENTS_PICKER_SCREENSHOTS;
        if (shots) fs.mkdirSync(shots, { recursive:true });
        const shot = async name => {
            if (shots) await page.screenshot({ path:path.join(shots, name + '.png'), fullPage:true });
        };
        async function open(who, url = 'useky.php') {
            const [name, ...value] = clients[who].cookie.split('=');
            await page.context().addCookies([{ url:base, name, value:value.join('=') }]);
            await page.goto(base + url);
        }
        async function selected(recording, milliseconds, ready = true) {
            await panel(recording).waitFor();
            await page.waitForFunction(({ recording, milliseconds, ready }) => {
                const audio = document.querySelector('#segments-audio');
                const plot = document.querySelector('#segments-panel .segment-plot[data-recording-id="' + recording + '"]');
                return audio.paused && Math.abs(Number(plot?.getAttribute('aria-valuenow')) - milliseconds) < 1
                    && (!ready || audio.readyState >= 1 && Math.abs(audio.currentTime * 1000 - milliseconds) < 2);
            }, { recording, milliseconds, ready });
        }
        const firstProjection = page.waitForResponse(response => isProjection(new URL(response.url())));
        await open('alice');
        const projectionBytes = (await (await firstProjection).body()).length;
        await group('Novější zkouška').waitFor();
        await list.getByRole('button',{name:'Podle skladeb'}).click();
        await group('Žádaná skladba').waitFor();
        assert.equal(await list.locator('.vz2-plays-row').count(), 0);
        assert.equal(await list.getByLabel('Pouze dostupné nahrávky').isChecked(), false);
        assert.equal(await get('segments-audio').getAttribute('src'), null);
        assert.equal(projection().length, 1);
        assert.equal(timestampGets().length, 0);
        assert.equal(media().length, 0);
        assert.equal(requests.filter(({url}) => url.searchParams.get('action') === 'catalog').length, 0);
        await shot('01-desktop-prazdne');

        await group('Žádaná skladba').click();
        await shot('02-podle-skladeb');
        await choose(ids.linked);
        await selected(recordings.original, 1000);
        assert.equal(await get('segments-loop').isChecked(), false);
        assert.match(await get('segments-selected-title').innerText(), /Ruční začátek/);
        await shot('03-desktop-zahrani');
        const loaded = { media:media().length, stamps:timestampGets().length };
        await choose(ids.open);
        await selected(recordings.original, 3000);
        assert.match(await get('segments-selected-body').innerText(), /nemá spárovaný konec/);
        assert.equal(media().length, loaded.media);
        assert.equal(timestampGets().length, loaded.stamps);
        assert.equal(projection().length, 1);
        await shot('04-otevrene-zahrani');
        await choose(ids.linked);
        await selected(recordings.original, 1000);
        await get('segments-play').click();
        await page.waitForFunction(() => {
            const a = document.querySelector('#segments-audio');
            return !a.paused && a.currentTime > 2.15;
        }).catch(async error => {
            const audio = await get('segments-audio').evaluate(a => ({
                currentTime:a.currentTime, paused:a.paused, ready:a.readyState, error:a.error?.message
            }));
            console.error('Sections transport', audio, await get('segments-audio-status').textContent(), errors);
            throw error;
        });
        await get('segments-play').click();
        assert(await get('segments-audio').evaluate(a => a.paused));
        assert.equal(await group('Žádaná skladba').getAttribute('aria-expanded'), 'true');
        check(true, 'standalone starts empty, opens original paused and plays beyond the take; same source reuses media and timestamps');

        await list.getByRole('button', { name:'Podle zkoušek' }).click();
        await group('Novější zkouška').click();
        await choose(ids.unassigned);
        await selected(recordings.original, 2100);
        await choose(ids.openUnassigned);
        await selected(recordings.original, 3500);
        await shot('05-podle-zkousek');
        await choose(ids.original);
        await selected(recordings.original, 0);
        await choose(ids.plain);
        await selected(recordings.later, 500);
        await choose(ids.late);
        await selected(recordings.long, 3609755);
        assert.match(await get('segments-position').innerText(), /60:09/);
        await choose(ids.zero);
        await selected(recordings.long, 0);
        check(true, 'rehearsal, unassigned and open takes, exact fraction near end of one-hour recording, and zero');

        await group('Bez přiřazené zkoušky').click();
        await choose(ids.standalone);
        await selected(recordings.standalone, 0);
        await choose(ids.clipOnly);
        await selected(recordings.clipOnly, 0);
        assert.match(await get('segments-selected-info').innerText(), /Výstřižek/);
        await list.locator('.search-disclosure > summary').click();
        await search.fill('Rozpracované odstranění');
        assert.equal(await main(ids.rejected).count(), 0);
        await search.fill('Archivní výstřižek');
        assert.equal(await main(ids.historic).count(), 0);
        assert(await row(ids.historic).evaluate(el => el.classList.contains('is-unavailable')));
        await row(ids.historic).getByRole('button', { name:'Podrobnosti nahrávky' }).click();
        await row(ids.historic).locator('.vz2-plays-detail').waitFor();
        await selected(recordings.clipOnly, 0);
        await search.fill('');

        const data = (await request(clients.alice, 'php/ajax/vz2_plays.php?context=segments')).json();
        const file = data.files[data.items[ids.linked].sources.original.file_id];
        await page.evaluate(async file => {
            const response = await fetch(file.url);
            await Vz2Downloads.enqueue(file, { blob:await response.blob() });
        }, file);
        await row(ids.linked).getByRole('img', { name:'V zařízení' }).waitFor();
        await choose(ids.linked);
        await selected(recordings.original, 1000);
        assert.match(await get('segments-audio').getAttribute('src'), /^blob:/);
        await page.route('**/php/ajax/vz2_plays.php?*', route => route.abort(), { times:1 });
        await get('segments-play').click();
        await page.waitForFunction(() => !document.querySelector('#segments-audio').paused);
        await get('segments-play').click();

        fs.renameSync(sourcePath, sourcePath + '.held');
        try {
            await get('segments-play').click();
            await get('segments-audio-status').getByText(/změnil|už není dostupný/).waitFor();
            assert.equal(await get('segments-audio').getAttribute('src'),null);
            assert(await get('segments-audio').evaluate(a => a.paused));
            await page.route('**/php/ajax/vz2_plays.php?*', route => route.abort(), { times:1 });
            await get('segments-play').click();
            await get('segments-audio-status').getByText(/Failed to fetch/).waitFor();
            assert(await get('segments-audio').evaluate(a => a.paused));
            await choose(ids.clipOnly);
            await selected(recordings.clipOnly, 0);
            await choose(ids.linked);
            await selected(recordings.clip, 0);
            assert.match(await get('segments-selected-info').innerText(), /Výstřižek/);
            assert.match(await panel(recordings.clip).innerText(), /Vlastní poznámka výstřižku/);
            assert.doesNotMatch(await panel(recordings.clip).innerText(), /Ruční začátek/);
            await row(ids.linked).getByRole('img', { name:'Ze sítě' }).waitFor();
            await row(ids.linked).getByText('Propojený výstřižek.wav', { exact:true }).waitFor();
            await shot('06-nahradni-vystrizek');
        } finally { fs.renameSync(sourcePath + '.held', sourcePath); }
        await get('segments-reload').click();
        await row(ids.linked).getByRole('img', { name:'V zařízení' }).waitFor();
        check(true, 'standalone audio and linked clips, matching IndexedDB plays during a network failure but does not bypass server refusal');

        await group('Starší zkouška').click();
        let resume;
        const held = new Promise(resolve => { resume = resolve; });
        const oldTimestamps = url => url.searchParams.get('recording_id') === String(recordings.oldRecording)
            && url.pathname.endsWith('/vz2_timestamps.php');
        await page.route(oldTimestamps, async route => { await held; await route.continue().catch(() => {}); }, { times:1 });
        const requested = page.waitForRequest(r => oldTimestamps(new URL(r.url())));
        await choose(ids.old);
        await requested;
        await choose(ids.plain);
        await selected(recordings.later, 500);
        const arrived = page.waitForResponse(r => oldTimestamps(new URL(r.url())));
        resume();
        await arrived;
        await selected(recordings.later, 500);
        assert.equal(await panel(recordings.oldRecording).count(), 0);
        check(true, 'late timestamp response cannot override the latest selection');

        if (!await search.isVisible()) await list.locator('.search-disclosure > summary').click();
        await search.fill('Ruční začátek');
        await choose(ids.linked);
        await selected(recordings.original, 1000);
        await search.fill('');
        const modal = page.locator('.vz2-interval-editor');
        await get('segments-edit').click();
        const body = modal.locator('[name=label]');
        await body.fill('Rozpracovaný jiný popisek');
        const guard = page.locator('.draft-guard');
        await main(ids.plain).evaluate(el => el.click());
        await guard.getByText('Zůstat').click();
        assert.equal(await body.inputValue(), 'Rozpracovaný jiný popisek');
        await selected(recordings.original, 1000);
        const oldCount = projection().length;
        await body.fill('Uložený nový popisek');
        await modal.locator('.annotation-fine').evaluate(el => el.open = true);
        for (const [field, value] of [['start','00:01.105'], ['end','00:02.190']]) {
            await modal.locator('[name=' + field + ']').fill(value);
            await modal.locator('[name=' + field + ']').press('Tab');
        }
        await modal.locator('.annotation-save').click();
        await modal.locator('.annotation-save-status').getByText(/Uloženo/).waitFor();
        await modal.locator('.annotation-close').click();
        await row(ids.linked).getByText('Uložený nový popisek', { exact:true }).waitFor();
        assert.equal(projection().length, oldCount + 1);
        assert.equal(await group('Novější zkouška').getAttribute('aria-expanded'), 'true');
        check(true, 'cancelling source change preserves a draft; successful write refreshes the projection with the same play ID');

        async function changeInterval(fields) {
            const response = page.waitForResponse(r => isProjection(new URL(r.url())));
            const id = await page.evaluate(async ({ recording, fields }) => {
                const state = Vz2TimestampStore.peek(recording);
                const match = fields.play_id && state.entries.find(t => t.history_play_id === fields.play_id);
                const updated = await Vz2TimestampStore.saveInterval(recording, {
                    timestamps_revision:state.timestamps_revision, kind:'song_start',
                    time_ms:match?.time_ms ?? 8010, body:match?.body ?? 'Nové zahrání z Úseků',
                    ...(match ? { id:match.id, revision:match.revision } : {}), ...fields
                });
                return updated.entries.find(t => t.kind === 'song_start' && t.time_ms === 8010).history_play_id;
            }, { recording:recordings.original, fields });
            assert(id);
            return { id, item:(await (await response).json()).items['play:' + id] };
        }
        let written = await changeInterval({ end_time_ms:null, song_collection_id:null });
        const newId = written.id;
        assert.equal(written.item.range.end_ms, null);
        const groupToggle = group('Novější zkouška');
        for (const song of [songs.song, songs.alpha, null]) {
            written = await changeInterval({ play_id:newId, end_time_ms:9100, song_collection_id:song });
            assert.equal(written.id, newId);
            assert.equal(written.item.song_id, song);
            assert.equal(written.item.range.end_ms, 9100);
        }
        assert.equal(await groupToggle.getAttribute('aria-expanded'), 'true');
        await row('play:' + newId).getByText('Nové zahrání z Úseků').waitFor();

        await linkClip(false);
        const detached = page.waitForResponse(r => isProjection(new URL(r.url())));
        await get('segments-reload').click();
        const detachedData = await (await detached).json();
        assert.equal(detachedData.items[ids.linked].sources.clip, null);
        await linkClip(true);
        const attached = page.waitForResponse(r => isProjection(new URL(r.url())));
        await get('segments-reload').click();
        assert.equal((await (await attached).json()).items[ids.linked].sources.clip.recording_id, recordings.clip);

        await choose('play:' + newId);
        await selected(recordings.original, 8010);
        page.once('dialog', dialog => dialog.accept());
        await get('segments-delete').click();
        await row('play:' + newId).waitFor({ state:'detached' });

        const linkedId = Number(ids.linked.split(':')[1]);
        const removedRange = page.waitForResponse(r => isProjection(new URL(r.url())));
        await page.evaluate(async ({ recording, linkedId }) => {
            const state = await Vz2TimestampStore.load(recording);
            const marker = state.entries.find(t => t.history_play_id === linkedId);
            const item = Vz2TimestampStore.items(recording).find(i => i.timestamp_id === marker.id);
            await Vz2TimestampStore.remove(recording, item, state.timestamps_revision, true);
        }, { recording:recordings.original, linkedId });
        const kept = (await (await removedRange).json()).items[ids.linked];
        assert.equal(kept.sources.clip.recording_id, recordings.clip);
        assert.equal(kept.sources.original, null);
        await deletePlay(linkedId);
        const removedPlay = page.waitForResponse(r => isProjection(new URL(r.url())));
        await get('segments-reload').click();
        assert.equal((await (await removedPlay).json()).items[ids.linked], undefined);
        check(true, 'creation, finishing, assignment changes, unlinking/attaching clip, deleting a take and deleting history preserve the existing identity rules');

        await page.route(url => isProjection(url), route => route.fulfill({ status:503 }), { times:1 });
        await get('segments-reload').click();
        await list.getByText('Aktualizace se nezdařila.', { exact:false }).waitFor();
        await row(ids.open).waitFor();
        const retry = page.waitForResponse(r => isProjection(new URL(r.url())) && r.ok());
        await list.getByRole('button', { name:/znovu/i }).click();
        await retry;
        assert.equal(await groupToggle.getAttribute('aria-expanded'), 'true');
        await list.getByLabel('Pouze dostupné nahrávky').check();
        await list.getByText('Filtr skladeb', { exact:true }).click();
        await list.locator('.vz2-plays-choices').getByLabel('Žádaná skladba', { exact:true }).check();
        await list.locator('.vz2-plays-choices').getByLabel('Abecedně první', { exact:true }).check();
        await list.getByText('Filtr skladeb', { exact:true }).click();
        assert.equal(await row(ids.original).count(), 0);
        if (!await search.isVisible()) await list.locator('.search-disclosure > summary').click();
        await search.fill('Pokus');
        await main(ids.open).scrollIntoViewIfNeeded();
        const top = await list.evaluate(el => el.scrollTop);
        await choose(ids.open);
        await selected(recordings.original, 3000);
        assert.equal(await list.evaluate(el => el.scrollTop), top);
        assert.equal(await search.inputValue(), 'Pokus');
        await search.fill('');
        check(true, 'network retry keeps the last projection, multi-song filters hide full rehearsals, and selection preserves search and scroll');

        await page.reload();
        await group('Novější zkouška').waitFor();
        assert.equal(await list.locator('.vz2-plays-row').count(), 0);
        assert.equal(await get('segments-audio').getAttribute('src'), null);
        assert(await list.getByLabel('Pouze dostupné nahrávky').isChecked());
        assert.equal(await list.locator('.vz2-plays-chip').count(), 2);
        await page.setViewportSize({ width:390, height:844 });
        await get('segments-settings-open').click();
        await group('Novější zkouška').click();
        await shot('07-mobil');
        await choose(ids.open);
        await selected(recordings.original, 3000);
        assert.equal(await get('segments-settings-drawer').evaluate(el => el.open), false);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

        await page.setViewportSize({ width:820, height:900 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await get('segments-multitracks').locator('summary').click();
        await get('segments-multitracks').getByRole('button', { name:/Vícestopá jedna stopa/ }).click();
        await selected(recordings.multi, 0, false);
        assert.match(await get('segments-open').getAttribute('href'), /view=mixer/);
        await page.setViewportSize({ width:1000, height:900 });
        await open('guest');
        await group('Novější zkouška').click();
        await choose(ids.open);
        await selected(recordings.original, 3000);
        assert(await get('segments-new-take').isDisabled());
        await open('admin');
        await group('Novější zkouška').click();
        await choose(ids.open);
        await selected(recordings.original, 3000);
        assert(await get('segments-new-take').isVisible());
        await open('alice', 'index.php?v=2&workspace=segments&recording_id=' + recordings.original + '&segment_id=recording');
        await panel(recordings.original).waitFor();
        assert.equal(await list.count(), 1);
        assert.equal(await get('segments-recordings').count(), 1);
        await page.setViewportSize({width:1440,height:950});
        await group('Novější zkouška').click();
        await choose(ids.open);
        await selected(recordings.original,3000);
        await get('segments-audio').evaluate(a=>{a.currentTime=3.625;});
        await get('segments-finish').click();
        const draft=page.locator('.vz2-interval-editor[open]');
        await draft.waitFor();
        assert.equal(await draft.locator('[data-edit-time=end]').textContent(),await page.evaluate(()=>Vz2TimestampModel.format(3625)));
        await draft.locator('.annotation-close').click();
        await page.locator('.draft-guard').getByText('Zahodit změny').click();
        await draft.waitFor({state:'detached'});
        await get('segments-open').click();
        await page.waitForFunction(()=>window.Vz2Player.getState()?.phase==='ready').catch(async e=>{
            console.log('Transfer diagnostics',await get('segments-status').innerText(),await page.evaluate(()=>Vz2Player.getState()),errors);
            throw e;
        });
        const received=await page.evaluate(()=>Vz2Player.getState());
        assert.equal(received.id,String(recordings.original));
        assert.equal(received.playing,false);
        assert(Math.abs(received.position-3.625)<.05);
        assert.equal(received.range.start,3000);
        const beforeFailure=await get('segments-audio').elementHandle();
        const blocked=url=>url.pathname.endsWith('/vz2_files.php') && url.searchParams.get('type')==='audio';
        const offline=route=>route.abort();
        await page.route(blocked,offline);
        await choose(ids.plain);
        await get('segments-status').filter({hasText:'Audio se nepodařilo načíst'}).waitFor();
        await page.unroute(blocked,offline);
        assert(await beforeFailure.evaluate(a=>a===document.getElementById('segments-audio')));
        await selected(recordings.original,3625);
        check(true,'T9 rejected candidate retains element and time, finish uses live cursor');
        await choose(ids.plain);
        await selected(recordings.later,500);
        await panel(recordings.original).locator('header button').click();
        await selected(recordings.original,3625);
        await choose(ids.plain);
        await selected(recordings.later,500);
        await page.evaluate(()=>Vz2Player.seek(2.25));
        await get('looper-compare-segments').click();
        await selected(recordings.original,2250);
        assert.equal(await panel(recordings.original).count(),1);
        assert.equal(await panel(recordings.later).count(),1);
        assert.equal(await page.evaluate(()=>Vz2Player.getState().playing),false);
        check(true,'T9 index: two-way physical transfer, time, open boundary and independent rows');

        for (const url of ['useky.php','index.php?v=2&workspace=segments']) {
            await open('alice',url);
            const presets=get('segments-empty');
            await presets.waitFor();
            assert.equal(await page.locator('.segment-recording').count(),0);
            await presets.locator('[data-recent="10"]').click();
            await panel(recordings.original).waitFor();
            assert.equal(await panel(recordings.clip).count(),0);
            assert.equal(await panel(recordings.original).count(),1);
            assert.equal(await get('segments-audio').getAttribute('src'),null);
            for (const width of [320,390,768,820,1050,1199,1200,1440]) {
                await page.setViewportSize({width,height:850});
                await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
                assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),url+' '+width);
            }
            if (url==='useky.php') {
                await group('Novější zkouška').click();
                await choose(ids.open);
                await selected(recordings.original,3000);
                await get('segments-play').click();
                await page.waitForFunction(()=>!document.querySelector('#segments-audio').paused);
                const popup=page.waitForEvent('popup');
                await get('segments-open').click();
                const editor=await popup;
                await editor.waitForFunction(()=>window.Vz2Player?.getState()?.phase==='ready');
                await page.waitForFunction(()=>document.querySelector('#segments-audio').paused);
                assert(await get('segments-audio').evaluate(a=>!a.ended));
                const remote=await editor.evaluate(()=>Vz2Player.getState());
                assert(!remote.playing && remote.range.start===3000);
                assert(Math.abs(remote.position-await get('segments-audio').evaluate(a=>a.currentTime))<.5);
                await editor.close();
                check(true,'T9 standalone playing transfer acknowledged by editor tab');
                const restored = () => page.evaluate(() => {
                    dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}));
                    dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}));
                });
                const before = await get('segments-audio').getAttribute('src');
                assert(before);
                const catalog = url => url.pathname.endsWith('/vz2.php') && url.searchParams.get('action') === 'catalog';
                const verified = page.waitForResponse(r => catalog(new URL(r.url())), {timeout:5000});
                await restored();
                assert((await verified).ok());
                assert.equal(await get('segments-audio').getAttribute('src'), before);
                await page.route(catalog, route => route.fulfill({status:403}), {times:1});
                await restored();
                await page.waitForFunction(() => !document.querySelector('#segments-audio').hasAttribute('src'));
                assert(await get('segments-audio').evaluate(a => a.paused));
                check(true,'T9 standalone persisted return revalidates the loaded version without autoplay and disconnects on 403');
            }
            await get('segments-clear').click();
            await presets.waitFor();
        }
        check(true,'T9 both PHP hosts: empty, presets, clip exclusion, clear and eight viewport widths');
        assert.deepEqual(errors, []);
        check(true, 'reload preserves view and collapses groups, mobile drawer, guest/admin rights, and original index workspace');
        console.log('Segments initial requests: 1 projection (' + projectionBytes + ' JSON bytes), 0 catalog, 0 timestamps, 0 media. Warm same-source switch: 0 extra timestamp/media requests.');
    } finally { await browser.close(); }
};
