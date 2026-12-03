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
    const unrecorded = await good('admin', { action: 'collection_create', kind: 'song', title: 'Skladba bez zahrání' });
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
    assert.doesNotMatch(page.text, /href="useky\.php"/);

    const empty = await read('guest');
    assert.equal(empty.can_edit, false);
    assert.deepEqual(empty.play_ids, []);
    assert.equal(empty.songs.length, 3);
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
    const bob = (await read('bob')).viewer_id;
    const alice = (await read('alice')).viewer_id;
    const personal = { ...ranking, owner_id: bob, play_ids: [first, mixer] };
    assert.equal((await call('alice', endpoint, personal)).status, 403);
    assert.equal((await call('admin', endpoint, personal)).status, 403);
    assert.equal((await call('bob', endpoint, personal)).status, 200);
    assert.equal((await call('bob', endpoint, personal)).status, 409);
    const afterPersonal = await read('alice');
    assert.deepEqual(afterPersonal.play_ids, ranking.play_ids);
    assert.deepEqual(afterPersonal.lists.find(list => list.owner_id === alice).play_ids, []);
    assert.deepEqual(afterPersonal.lists.find(list => list.owner_id === bob).play_ids, [first, mixer]);
    const overview = (await call('guest', endpoint + '?view=overview')).json();
    assert.deepEqual(overview.songs.map(item => item.id), [song.id, other.id, unrecorded.id]);
    assert.deepEqual(overview.winners.map(item => [item.song_id, item.owner_id, item.play_id]),
        [[song.id, null, second], [song.id, bob, first]]);
    assert.equal(overview.plays.length, 2);
    check(true, 'overview lists all songs and the first valid takes, and personal rankings can only be edited by their owner');

    const { chromium } = require('playwright');
    const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const equals = clients.alice.cookie.indexOf('=');
        await context.addCookies([{ name: clients.alice.cookie.slice(0, equals), value: clients.alice.cookie.slice(equals + 1), url: base }]);
        const tab = await context.newPage();
        const errors = [];
        tab.on('pageerror', error => errors.push(error.message));
        await tab.goto(base + 'nejlepsi.php');
        const songs = tab.locator('#best-songs tr');
        await songs.nth(2).waitFor();
        assert.equal(await songs.count(), 3);
        assert.equal(await songs.first().locator('[data-play-id]').getAttribute('data-play-id'), String(second));
        await tab.getByRole('combobox', { name: 'Porovnat s výběrem' }).selectOption(String(bob));
        assert.deepEqual(await songs.first().locator('[data-play-id]').evaluateAll(items => items.map(item => +item.dataset.playId)), [second, first]);
        await tab.getByRole('link', { name: 'Skladba ve výběru' }).click();
        const shared = tab.getByRole('region', { name: 'Nejlepší celkově' });
        const mine = tab.getByRole('region', { name: 'Můj výběr' });
        const bobs = tab.getByRole('region', { name: 'Bob' });
        await bobs.waitFor();
        const [left, middle, right] = await Promise.all([shared.boundingBox(), mine.boundingBox(), bobs.boundingBox()]);
        assert(left.x < middle.x && middle.x < right.x && left.y === middle.y && middle.y === right.y);
        assert.equal(await bobs.getByRole('button', { name: /Upravit pořadí/ }).count(), 0);
        await tab.setViewportSize({ width: 390, height: 800 });
        assert((await mine.boundingBox()).y > (await shared.boundingBox()).y);
        const rows = shared.locator('.best-row');
        await rows.nth(2).waitFor();
        assert.equal(await rows.first().getAttribute('data-play-id'), String(second));
        const source = rows.filter({ hasText: 'První <zahrání>' });
        await source.getByRole('button', { name: 'Přehrát', exact: true }).click();
        await tab.waitForFunction(id => {
            const audio = document.querySelector(`#best-board-0 [data-play-id="${id}"] audio`);
            return !audio.paused && audio.currentTime >= 1 && audio.currentTime < 3.5;
        }, first);
        await tab.waitForFunction(id => {
            const audio = document.querySelector(`#best-board-0 [data-play-id="${id}"] audio`);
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
        await shared.getByRole('button', { name: /Upravit pořadí/ }).click();
        await source.getByRole('button', { name: /Posunout výš/ }).click();
        await mix.getByRole('button', { name: /Odebrat z výběru/ }).click();
        await tab.getByRole('button', { name: 'Uložit pořadí' }).click();
        await tab.getByText('Pořadí uloženo.').waitFor();
        await tab.reload();
        await rows.nth(1).waitFor();
        assert.deepEqual(await rows.evaluateAll(items => items.map(item => +item.dataset.playId)), [first, second]);
        assert.deepEqual((await read('bob')).play_ids, [first, second]);
        await mine.getByRole('button', { name: /Upravit pořadí/ }).click();
        await tab.getByRole('searchbox').fill('Neshoda');
        await tab.getByText('Hledání neodpovídá žádné zahrání.').waitFor();
        await tab.getByRole('searchbox').fill('Výstřižek');
        await tab.getByRole('button', { name: /Přidat do výběru/ }).click();
        await tab.getByRole('button', { name: 'Uložit pořadí' }).click();
        await tab.getByText('Pořadí uloženo.').waitFor();
        assert.equal(await mine.locator('[data-play-id]').getAttribute('data-play-id'), String(second));
        assert.deepEqual((await read('bob')).lists.find(list => list.owner_id === bob).play_ids, [first, mixer]);
        await tab.getByRole('link', { name: /Všechny skladby/ }).click();
        await songs.nth(2).waitFor();
        assert.equal(await songs.first().locator('[data-play-id]').getAttribute('data-play-id'), String(first));
        await tab.getByRole('combobox', { name: 'Porovnat s výběrem' }).selectOption(String(alice));
        assert.deepEqual(await songs.first().locator('[data-play-id]').evaluateAll(items => items.map(item => +item.dataset.playId)), [first, second]);
        assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await tab.getByRole('link', { name: 'Skladba bez zahrání' }).click();
        await shared.getByText('Výběr zatím neobsahuje žádné zahrání.').waitFor();
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
    check(true, 'desktop compares rankings side by side, and mobile supports playback, saving and returning to the winners');
};
