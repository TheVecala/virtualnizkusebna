'use strict';

const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { chromium, firefox, webkit } = require('playwright');

module.exports = async ({ base, clients, request, good, upload, wav, db, check }) => {
    const api = 'php/ajax/vz2_';
    async function read(route, body, status = 200, who = 'alice') {
        const response = await request(clients[who], api + route, body);
        assert.equal(response.status, status, response.text);
        return response.json();
    }
    const song = (await good('admin', { action:'collection_create', kind:'song', title:'Audit – zahrání napříč stránkami' })).id;
    const rehearsal = (await good('admin', { action:'collection_create', kind:'rehearsal', title:'Audit – zkouška' })).id;
    async function recording(group, title, seconds) {
        const result = await upload('alice', group, title, 'single', [title + '.wav'], [wav(seconds)]);
        assert.equal(result.status, 201);
        return result.json().id;
    }
    const original = await recording(rehearsal, 'Audit – dlouhý originál', 20);
    const clip = await recording(song, 'Audit – krátký výstřižek', 6);

    const deepLink = 'useky.php?recording_id=' + original + '&segment_id=recording&time_ms=1107';
    const unauth = await request(clients.anon, deepLink + '&next=https%3A%2F%2Fexample.invalid');
    assert.equal(unauth.status, 302);
    const redirect = unauth.headers.get('location');
    assert.equal(redirect, 'index.php?v=2&continue=useky&recording_id=' + original + '&segment_id=recording&time_ms=1107');
    const login = await request(clients.anon, redirect, { submit_single:'1', username:'alice', heslo:'alice-test' }, { form:true });
    assert.equal(login.headers.get('location'), deepLink);
    check(true, 'anonymous exact Sections link returns through login with validated destination and preserved parameters');

    const engine = process.env.VZ2_AUDIT_ENGINE || 'chromium';
    const launch = engine === 'chromium' ? {
        executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(),
        args:['--autoplay-policy=no-user-gesture-required']
    } : {};
    const browser = await { chromium, firefox, webkit }[engine].launch(launch);
    try {
        const page = await browser.newPage({ viewport:{ width:1440, height:950 }, hasTouch:true });
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const [name, ...value] = clients.alice.cookie.split('=');
        await page.context().addCookies([{ url:base, name, value:value.join('=') }]);
        const $ = id => page.locator('#' + id);
        const row = id => page.locator('[data-item="' + id + '"]');
        const cell = page.locator('[data-song-id="' + song + '"][data-rehearsal-id="' + rehearsal + '"] button');
        const songName = 'Audit – zahrání napříč stránkami';
        const rawSource = () => read('timestamps.php?recording_id=' + original);
        const projection = context => read('plays.php?context=' + context);
        const history = () => read('history.php?view=matrix');
        const playRow = id => db('SELECT id,revision FROM vz2_rehearsal_plays WHERE id=?', [id])[0];
        async function open(path) { await page.goto(base + path); }
        async function openMatrix() { await open('matice.php'); await cell.click(); }
        async function openRecordings() {
            await open('nahravky.php');
            await page.getByRole('button', { name:songName, exact:true }).click();
        }
        async function waitPlaying(selector, start) {
            await page.waitForFunction(({ selector, start }) => {
                const audio = document.querySelector(selector);
                return audio && !audio.paused && audio.currentTime >= start && audio.currentTime < start + 1.3;
            }, { selector, start });
        }

        await open('useky.php');
        await $('segments-plays').getByRole('button', { name:'Podle zkoušek' }).click();
        await $('segments-plays').getByRole('button', { name:'Audit – zkouška', exact:true }).click();
        await row('recording:' + original).locator('button.vz2-plays-main').press('Enter');
        await $('segments-new-take').click();
        const dialog = page.locator('.vz2-interval-editor');
        await dialog.locator('[name=label]').fill('Audit pokus');
        await dialog.locator('.annotation-fine').evaluate(el => el.open = true);
        await dialog.locator('[name=start]').fill('00:01.107');
        await dialog.locator('[name=start]').press('Tab');
        await dialog.locator('.annotation-save').click();
        await dialog.locator('.annotation-save-status').getByText(/Uloženo/).waitFor();
        await dialog.locator('.annotation-close').click();
        const first = (await rawSource()).entries.find(t => t.body === 'Audit pokus');
        const play = first.history_play_id, identity = 'play:' + play;
        assert(first && play);
        let item = (await projection('segments')).items[identity];
        assert.deepEqual([item.song_id,item.range.start_ms,item.range.end_ms], [null,1107,null]);
        assert(!(await history()).plays.some(p => p.id === play));
        assert.equal((await projection('playlists')).items[identity].actions.add_to_playlist.allowed, false);

        async function save(fields) {
            const updated = await page.evaluate(async ({ original, first, fields }) => {
                const state = await Vz2TimestampStore.load(original);
                const marker = state.entries.find(t => t.id === first);
                return Vz2TimestampStore.saveInterval(original, { id:marker.id, revision:marker.revision,
                    timestamps_revision:state.timestamps_revision, kind:'song_start', time_ms:marker.time_ms, body:marker.body, ...fields });
            }, { original, first:first.id, fields });
            assert.equal(updated.entries.find(t => t.id === first.id).history_play_id, play);
        }
        await save({ end_time_ms:3511 });
        assert(!(await history()).plays.some(p => p.id === play));
        await save({ end_time_ms:3511, song_collection_id:song });
        for (const context of ['recordings','playlists','segments','matrix']) {
            item = (await projection(context)).items[identity];
            assert.deepEqual([item.id,item.song_id,item.rehearsal_id,item.range.start_ms,item.range.end_ms],
                [identity,song,rehearsal,1107,3511]);
        }
        assert.equal((await history()).plays.filter(p => p.id === play).length, 1);
        check(true, 'one browser-created identity across open, complete and assigned states in all four real contexts');

        await openRecordings();
        await row(identity).locator('button.vz2-plays-main').press('Enter');
        await waitPlaying('#recordings-audio audio', 1.107);
        await openMatrix();
        await row(identity).locator('button.vz2-plays-main').press('Enter');
        await waitPlaying('#history-audio audio', 1.107);
        await $('history-list').getByRole('button', { name:'Zavřít seznam', exact:true }).click();

        const draft = (await read('playlists.php', { action:'create', title:'Audit playlist', items:[] }, 200)).playlist;
        await openRecordings();
        await row(identity).getByRole('button', { name:'Akce nahrávky' }).click();
        await row(identity).getByRole('button', { name:'Přidat do playlistu' }).click();
        await $('recordings-playlist-choice').selectOption(String(draft.id));
        await page.getByRole('button', { name:'Přidat', exact:true }).click();
        await page.getByText('Přidáno do playlistu').waitFor();
        const playlistRoute = 'playlists.php?id=' + draft.id;
        const playlist = async () => (await read(playlistRoute)).playlist.items[0];
        const stable = (await playlist()).id;
        assert.deepEqual([(await playlist()).play_id,(await playlist()).start_ms,(await playlist()).end_ms],[play,1107,3511]);
        await open('playlisty.php?playlist_id=' + draft.id);
        await page.waitForFunction(() => document.querySelector('#pl-audio-host audio')?.readyState >= 2);
        await $('pl-play').click();
        await waitPlaying('#pl-audio-host audio', 1.107);
        await page.waitForFunction(() => {
            const a = document.querySelector('#pl-audio-host audio');
            return a && a.paused && a.currentTime >= 3.511;
        });
        assert(await $('pl-audio-host').locator('audio').evaluate(a => a.currentTime < 3.85));
        check(true, 'browser playback in Recordings, Matrix and saved Playlist with the same exact interval and stable playlist identity');

        await read('history.php', { action:'update', id:play, revision:playRow(play).revision,
            song_collection_id:song, rehearsal_collection_id:rehearsal, clip_recording_id:clip });
        for (const context of ['recordings','matrix','playlists','segments']) {
            item = (await projection(context)).items[identity];
            assert.equal(item.preferred_source, context === 'segments' ? 'original' : 'clip');
            assert.equal(item.sources[item.preferred_source].recording_id, context === 'segments' ? original : clip);
        }
        assert.deepEqual([(await playlist()).id,(await playlist()).recording_id, (await playlist()).start_ms], [stable,clip,0]);

        await open('useky.php');
        await $('segments-plays').getByRole('button', { name:'Podle skladeb' }).click();
        await $('segments-plays').getByRole('button', { name:songName, exact:true }).click();
        const openStarted = performance.now();
        await row(identity).locator('button.vz2-plays-main').press('Enter');
        await page.waitForFunction(() => {
            const audio = document.querySelector('#segments-audio');
            return audio.readyState >= 1 && audio.paused && Math.abs(audio.currentTime - 1.107) < .002;
        });
        const sourceMs = Math.round(performance.now() - openStarted);
        const editStarted = performance.now();
        await save({ end_time_ms:3988, time_ms:1234, song_collection_id:song });
        assert.equal((await projection('segments')).items[identity].range.start_ms,1234);
        console.log('MEASURE workflow ' + JSON.stringify({ sourceMs, editAndReadMs:Math.round(performance.now() - editStarted) }));
        assert.equal((await playlist()).id, stable);
        assert((await history()).plays.some(p => p.id === play && p.start_ms === 1234));

        const sourceFile = db('SELECT id,relative_path FROM vz2_audio_files WHERE recording_id=?', [clip])[0];
        db('UPDATE vz2_audio_files SET relative_path=? WHERE id=?', ['..', sourceFile.id]);
        try {
            const fallback = (await projection('playlists')).items[identity];
            assert.equal(fallback.preferred_source,'original');
            assert.deepEqual([(await playlist()).id,(await playlist()).recording_id,(await playlist()).start_ms], [stable,original,1234]);
            const matrixPlay = (await history()).plays.find(p => p.id === play);
            assert.equal(matrixPlay.clip.files[0].state,'unsafe_path');
            assert.equal(matrixPlay.clip.files[0].url,null);
        } finally {
            db('UPDATE vz2_audio_files SET relative_path=? WHERE id=?', [sourceFile.relative_path, sourceFile.id]);
        }
        check(true, 'clip/original preference, safe fallback for invalid catalog path, unchanged ID after editing exact bounds');

        async function removeAudio(id) {
            const record = db('SELECT revision,title FROM vz2_recordings WHERE id=?', [id])[0];
            await good('alice',{ action:'remove_audio', id, revision:record.revision, confirm:record.title, request_key:randomBytes(16).toString('hex') });
        }
        await removeAudio(original);
        assert.equal((await projection('segments')).items[identity].preferred_source,'clip');
        assert.equal((await playlist()).recording_id,clip);
        await removeAudio(clip);
        for (const context of ['recordings','matrix','segments','playlists']) {
            item = (await projection(context)).items[identity];
            assert(!item.available && !item.actions.play.allowed && !item.actions.add_to_playlist.allowed);
        }
        assert((await history()).plays.some(p => p.id === play));
        assert.deepEqual([(await playlist()).id,(await playlist()).play_id,(await playlist()).available], [stable,play,false]);
        await read('playlists.php', { action:'create', title:'Audit odmítnutá položka', items:[{play_id:play}] }, 422);
        await read('history.php', { action:'delete_play', id:play, revision:playRow(play).revision });
        assert(!(await history()).plays.some(p => p.id === play));
        assert.equal((await projection('recordings')).items[identity],undefined);
        assert.deepEqual([(await playlist()).id,(await playlist()).play_id,(await playlist()).item_kind], [stable,null,'play']);
        check(true, 'audio-only removal preserves history and saved playlist; deliberate delete removes the play and preserves the tombstone');

        for (const width of [1440,1200,820,500,390,350,300]) {
            await page.setViewportSize({ width, height:850 });
            for (const [url, ready] of [
                ['nahravky.php','#recordings-list .vz2-plays'], ['playlisty.php?playlist_id='+draft.id,'#pl-audio-host'],
                ['useky.php','#segments-panel'], ['matice.php','#history-matrix table']
            ]) {
                await open(url);
                await page.locator(ready).waitFor({ state:'attached' });
                const size = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
                assert(size[0] <= size[1] + 1, url + ' at ' + width + ': ' + size);
            }
        }
        assert.deepEqual(errors, []);
        check(true, engine + ': all four actual pages at seven widths from 300 to 1440 px');
    } finally { await browser.close(); }
};
