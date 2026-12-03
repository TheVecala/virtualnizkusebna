'use strict';
const assert = require('node:assert/strict');

module.exports = async function ({ base, clients, request, good, upload, wav, db, check }) {
    const endpoint = 'php/ajax/vz2_best_takes.php';
    const history = 'php/ajax/vz2_history.php';
    const call = (who, url = endpoint, fields, options) => request(clients[who], url, fields, options);
    const read = async (who = 'admin') => {
        const response = await call(who);
        assert.equal(response.status, 200, response.text);
        return response.json();
    };
    assert.equal((await call('anon')).status, 401);
    assert.equal((await call('anon', 'nejlepsi.php')).status, 302);
    assert.deepEqual((await read()).songs, []);
    const song = await good('admin', { action: 'collection_create', kind: 'song', title: 'Skladba ve výběru' });
    const rehearsal = await good('admin', { action: 'collection_create', kind: 'rehearsal', title: 'Úterní zkouška' });
    const other = await good('admin', { action: 'collection_create', kind: 'song', title: 'Druhá skladba' });
    async function addAudio(collection, filenames, label, kind = 'single') {
        const response = await upload('alice', collection.id, label, kind, filenames, filenames.map(() => wav(6)));
        assert.equal(response.status, 201, response.text);
        return response.json().id;
    }
    const sourceId = await addAudio(rehearsal, ['dlouha-zkouska.wav'], 'Celá zkouška');
    const clipId = await addAudio(song, ['vystrih.wav'], 'Výstřižek');
    const mixerId = await addAudio(rehearsal, ['kytara.wav', 'bici.wav'], 'Vícestopá verze', 'multitrack');
    const foreignId = await addAudio(other, ['jina.wav'], 'Jiné zahrání');
    const timestamps = 'php/ajax/vz2_timestamps.php';
    async function addInterval(recordingId, label, start = 1000, end = 3500) {
        const initial = await call('alice', timestamps + '?recording_id=' + recordingId);
        const interval = await call('alice', timestamps, { action: 'save_interval', recording_id: recordingId,
            timestamps_revision: initial.json().timestamps_revision, kind: 'song_start', time_ms: start, end_time_ms: end,
            body: label, song_collection_id: song.id });
        assert(interval.status < 300, interval.text);
        return Number(db('SELECT id FROM vz2_rehearsal_plays WHERE source_recording_id=?', [recordingId])[0].id);
    }
    const first = await addInterval(sourceId, 'První <zahrání>');
    const mixer = await addInterval(mixerId, 'Vícestopá verze', 1500, 3000);
    async function addClip(songId, clipId) {
        const response = await call('alice', history, { action: 'create', song_collection_id: songId,
            rehearsal_collection_id: rehearsal.id, clip_recording_id: clipId });
        assert.equal(response.status, 200, response.text);
        return response.json().plays.find(play => play.clip_recording_id === clipId).id;
    }
    const second = await addClip(song.id, clipId);
    const foreign = await addClip(other.id, foreignId);
    assert.match((await call('alice', 'useky.php')).text, /href="nejlepsi\.php"/);
    const page = await call('alice', 'nejlepsi.php');
    assert.equal(page.status, 200, page.text);
    assert.match(page.text, /Nejlepší celkově/);

    const empty = await read('guest');
    assert.equal(empty.can_edit, false);
    assert.deepEqual(empty.play_ids, []);
    assert.equal(empty.songs.length, 2);
    const intervalRow = empty.plays.find(play => play.id === first);
    assert.deepEqual([intervalRow.rehearsal_title, intervalRow.file_name, intervalRow.label],
        ['Úterní zkouška', 'dlouha-zkouska.wav', 'První <zahrání>']);
    assert.deepEqual([intervalRow.audio.start_ms, intervalRow.audio.end_ms], [1000, 3500]);
    assert.equal((await call('guest', intervalRow.audio.file.url, undefined, { headers: { Range: 'bytes=0-43' } })).status, 206);
    const clipAudio = empty.plays.find(play => play.id === second).audio;
    assert.deepEqual([clipAudio.file.original_name, clipAudio.start_ms, clipAudio.end_ms], ['vystrih.wav', 0, null]);
    assert.equal(empty.plays.find(play => play.id === mixer).audio.mix.id, mixerId);
    check(true, 'best takes use existing history metadata, interval bounds and clip or mixer playback');

    const ranking = { song_id: song.id, revision: empty.revision, play_ids: [second, first, mixer] };
    assert.equal((await call('guest', endpoint, ranking)).status, 403);
    assert.equal((await call('alice', endpoint, ranking, { noCsrf: true })).status, 403);
    assert.equal((await call('alice', endpoint, { ...ranking, play_ids: [first, first] })).status, 400);
    assert.equal((await call('alice', endpoint, { ...ranking, play_ids: [foreign] })).status, 409);
    const saved = await call('alice', endpoint, ranking);
    assert.equal(saved.status, 200, saved.text);
    assert.equal((await call('bob', endpoint, ranking)).status, 409);
    assert.deepEqual((await read('bob')).play_ids, ranking.play_ids);
    assert.deepEqual((await call('bob', endpoint + '?song_id=' + other.id)).json().play_ids, []);
    db('INSERT INTO vz2_best_take_lists(song_collection_id,owner_user_id,updated_by,updated_at) VALUES (?,3,3,UTC_TIMESTAMP())', [song.id]);
    assert.deepEqual((await read('bob')).play_ids, ranking.play_ids);
    check(true, 'best takes edits are shared, isolated by song and protected by permissions and revisions');

    const { chromium } = require('playwright');
    const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
        const equals = clients.alice.cookie.indexOf('=');
        await context.addCookies([{ name: clients.alice.cookie.slice(0, equals), value: clients.alice.cookie.slice(equals + 1), url: base }]);
        const tab = await context.newPage();
        const errors = [];
        tab.on('pageerror', error => errors.push(error.message));
        await tab.goto(base + 'nejlepsi.php');
        const rows = tab.locator('#best-ranking .best-row');
        await rows.nth(2).waitFor();
        assert.equal(await rows.first().getAttribute('data-play-id'), String(second));
        const source = rows.filter({ hasText: 'První <zahrání>' });
        await source.getByRole('button', { name: 'Přehrát', exact: true }).click();
        await tab.waitForFunction(id => {
            const audio = document.querySelector(`[data-play-id="${id}"] audio`);
            return !audio.paused && audio.currentTime >= 1 && audio.currentTime < 3.5;
        }, first);
        await tab.waitForFunction(id => {
            const audio = document.querySelector(`[data-play-id="${id}"] audio`);
            return audio.paused && Math.abs(audio.currentTime - 3.5) < 0.1;
        }, first);
        assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const mix = rows.filter({ hasText: 'Vícestopá verze' });
        await mix.getByRole('button', { name: 'Přehrát', exact: true }).click();
        await tab.waitForFunction(() => {
            const state = window.MultitrackApp.getState();
            return state?.playing && state.tracks.length === 2 && state.position >= 1.5 && state.position < 3;
        });
        await tab.waitForFunction(() => {
            const state = window.MultitrackApp.getState();
            return state?.phase === 'ready' && !state.playing && state.position === 3;
        });
        await tab.getByRole('button', { name: 'Upravit pořadí' }).click();
        await source.getByRole('button', { name: /Posunout výš/ }).click();
        await mix.getByRole('button', { name: /Odebrat z výběru/ }).click();
        await tab.getByRole('button', { name: 'Uložit pořadí' }).click();
        await tab.getByText('Pořadí uloženo.').waitFor();
        await tab.reload();
        await rows.nth(1).waitFor();
        assert.deepEqual(await rows.evaluateAll(items => items.map(item => +item.dataset.playId)), [first, second]);
        assert.deepEqual((await read('bob')).play_ids, [first, second]);
        await tab.locator('#best-song').selectOption(String(other.id));
        await tab.getByText('Výběr zatím neobsahuje žádné zahrání.').waitFor();
        await tab.getByRole('button', { name: 'Upravit pořadí' }).click();
        await tab.getByRole('searchbox').fill('Neshoda');
        await tab.getByText('Hledání neodpovídá žádné zahrání.').waitFor();
        await tab.getByRole('searchbox').fill('Jiné zahrání');
        await tab.getByRole('button', { name: /Přidat do výběru/ }).click();
        await tab.getByRole('button', { name: 'Uložit pořadí' }).click();
        await tab.getByText('Pořadí uloženo.').waitFor();
        assert.equal(await rows.first().getAttribute('data-play-id'), String(foreign));
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
    check(true, 'mobile browser can play bounded audio and mix, reorder, remove and add to shared rankings');
};
