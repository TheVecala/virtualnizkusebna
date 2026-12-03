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
    assert.match(page.text, /class="topbar-account" title="Přihlášený účet: Alice">Alice</);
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
    assert.equal((await call('admin', endpoint, ranking)).status, 403);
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
    const adminId = Number(db("SELECT id FROM users WHERE role='admin'")[0].id);
    db('INSERT INTO vz2_best_take_lists(song_collection_id,owner_user_id,updated_by,updated_at) VALUES (?,?,?,UTC_TIMESTAMP())',
        [song.id, adminId, adminId]);
    db('INSERT INTO vz2_best_take_items(list_id,play_id,position) SELECT id,?,1 FROM vz2_best_take_lists WHERE song_collection_id=? AND owner_user_id=?',
        [mixer, song.id, adminId]);
    const adminView = await read('admin');
    assert.equal(adminView.can_edit, false);
    assert.deepEqual(adminView.lists.map(list => list.owner_name), [null, 'Alice', 'Bob']);
    const afterPersonal = await read('alice');
    assert.deepEqual(afterPersonal.play_ids, ranking.play_ids);
    assert.deepEqual(afterPersonal.lists.find(list => list.owner_id === alice).play_ids, []);
    assert.deepEqual(afterPersonal.lists.find(list => list.owner_id === bob).play_ids, [first, mixer]);
    const overview = async who => {
        const response = await call(who, endpoint + '?view=overview');
        assert.equal(response.status, 200, response.text);
        return response.json();
    };
    const overviewIds = async who => (await overview(who)).songs.map(item => item.id);
    const sharedOverview = await overview('guest');
    assert.deepEqual(sharedOverview.songs.map(item => item.id), [song.id, other.id, unrecorded.id]);
    assert.equal(sharedOverview.can_order, false);
    assert.deepEqual(sharedOverview.owners.map(owner => owner.name), ['Alice', 'Bob']);
    assert.deepEqual(sharedOverview.winners.map(item => [item.song_id, item.owner_id, item.play_id]),
        [[song.id, null, second], [song.id, bob, first]]);
    assert.equal(sharedOverview.plays.length, 2);
    check(true, 'only members can edit rankings and only member selections are displayed');

    const bobOrder = { action: 'song_order', revision: 1, song_ids: [other.id, unrecorded.id, song.id] };
    assert.equal((await call('guest', endpoint, bobOrder)).status, 403);
    assert.equal((await call('admin', endpoint, bobOrder)).status, 403);
    assert.equal((await call('bob', endpoint, bobOrder, { noCsrf: true })).status, 403);
    assert.equal((await call('bob', endpoint, { ...bobOrder, song_ids: [other.id, other.id, song.id] })).status, 400);
    assert.equal((await call('bob', endpoint, { ...bobOrder, song_ids: [other.id, rehearsal.id, song.id] })).status, 409);
    const orderSaved = await call('bob', endpoint, bobOrder);
    assert.equal(orderSaved.status, 200, orderSaved.text);
    assert.equal((await call('bob', endpoint, bobOrder)).status, 409);
    assert.deepEqual(await overviewIds('bob'), bobOrder.song_ids);
    assert.deepEqual(await overviewIds('alice'), [song.id, other.id, unrecorded.id]);
    assert.deepEqual(await overviewIds('guest'), [song.id, other.id, unrecorded.id]);
    assert.deepEqual((await overview('alice')).owners.find(owner => owner.id === bob).song_ids, bobOrder.song_ids);
    check(true, 'song order is scoped to the signed-in user and stale writes do not replace newer preferences');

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
        assert.equal(await tab.getByRole('searchbox').count(), 0);
        assert(await tab.locator('h1 img[src="meat/ikona_diskuse.png"]').evaluate(img => img.naturalWidth > 0));
        assert.equal(await songs.count(), 3);
        assert.deepEqual(await songs.locator('.best-song-number').allTextContents(), ['1.', '2.', '3.']);
        const titleStyle = await songs.first().locator('.best-song-link').evaluate(link => ({
            decoration: getComputedStyle(link).textDecorationLine,
            cue: getComputedStyle(link, '::after').borderRightWidth,
        }));
        assert.equal(titleStyle.decoration, 'none');
        assert.equal(titleStyle.cue, '1px');
        assert.deepEqual(await tab.locator('#best-winner-head th').allTextContents(), ['Skladba', 'Nejlepší celkově', 'Alice', 'Bob']);
        assert.deepEqual(await songs.first().locator('[data-play-id]').evaluateAll(items => items.map(item => +item.dataset.playId)), [second, first]);
        assert.equal(await songs.first().getByText('Bez výběru', { exact: true }).count(), 1);
        assert.equal(await tab.locator('.vz2-inline-player').count(), 0);
        const desktopHeading = songs.first().locator('th');
        await desktopHeading.getByRole('button', { name: 'Přehrát', exact: true }).click();
        await desktopHeading.locator('audio').waitFor({ state: 'attached' });
        await desktopHeading.getByRole('button', { name: 'Zastavit', exact: true }).click();
        await tab.getByRole('combobox', { name: 'Pořadí skladeb' }).selectOption(String(bob));
        assert.deepEqual(await songs.locator('.best-song-link').allTextContents(), ['Druhá skladba', 'Skladba bez zahrání', 'Skladba ve výběru']);
        assert.deepEqual(await songs.locator('.best-song-number').allTextContents(), ['1.', '2.', '3.']);
        await tab.getByRole('combobox', { name: 'Pořadí skladeb' }).selectOption('mine');
        const winnerWidth = (await tab.locator('#best-winner-head th').nth(1).boundingBox()).width;
        await tab.setViewportSize({ width: 1920, height: 900 });
        assert.equal((await tab.locator('#best-winner-head th').nth(1).boundingBox()).width, winnerWidth);
        assert(winnerWidth <= 170);
        await tab.getByRole('link', { name: 'Skladba ve výběru' }).click();
        const shared = tab.getByRole('region', { name: 'Nejlepší celkově' });
        const mine = tab.getByRole('region', { name: 'Můj výběr' });
        const bobs = tab.getByRole('region', { name: 'Bob' });
        await bobs.waitFor();
        const positions = await Promise.all([shared, mine, bobs].map(board => board.boundingBox()));
        for (const [index, position] of positions.entries()) {
            assert(position.width <= 256 && position.y === positions[0].y);
            if (index > 0) assert(position.x > positions[index - 1].x);
        }
        assert.equal(await tab.getByRole('region', { name: 'Admin' }).count(), 0);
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
        await source.getByRole('button', { name: 'Zastavit', exact: true }).click();
        assert.equal(await tab.locator('.vz2-inline-player').count(), 0);
        await source.getByRole('button', { name: 'Přehrát', exact: true }).click();
        const previousAudio = await source.locator('audio').elementHandle();
        assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const mix = rows.filter({ hasText: 'Vícestopá verze' });
        await mix.getByRole('button', { name: 'Přehrát', exact: true }).click();
        assert(await previousAudio.evaluate(audio => !audio.isConnected && audio.paused));
        assert.equal(await tab.locator('.vz2-inline-player').count(), 1);
        await tab.waitForFunction(() => {
            const state = window.MultitrackApp.getState();
            return state?.playing && state.tracks.length === 2 && state.position >= 1.5 && state.position < 3;
        });
        await tab.waitForFunction(() => {
            const state = window.MultitrackApp.getState();
            return state?.phase === 'ready' && !state.playing && state.position === 3;
        });
        await mix.getByRole('button', { name: 'Zastavit', exact: true }).click();
        assert.equal(await tab.locator('.vz2-inline-player').count(), 0);
        assert.equal(await tab.evaluate(() => window.MultitrackApp.getState()), null);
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
        const mobileOptions = tab.getByRole('combobox', { name: 'Zobrazit výběr' });
        assert.deepEqual(await mobileOptions.locator('option').allTextContents(), ['Nejlepší celkově', 'Můj výběr', 'Bob', 'Všichni']);
        assert.equal(await mobileOptions.inputValue(), 'shared');
        assert.equal(await songs.first().locator('td').count(), 1);
        assert.equal(await songs.first().locator('[data-play-id]').getAttribute('data-play-id'), String(first));
        const mobileHeading = songs.first().locator('th');
        const playButton = mobileHeading.getByRole('button', { name: 'Přehrát', exact: true });
        const [playBox, songBox, labelBox] = await Promise.all([
            playButton.boundingBox(), mobileHeading.getByRole('link').boundingBox(), mobileHeading.locator('.best-label').boundingBox(),
        ]);
        assert(playBox.x < songBox.x && songBox.x < labelBox.x && Math.abs(songBox.y - labelBox.y) < 5);
        await playButton.click();
        await songs.first().locator('.best-primary-winner audio').waitFor({ state: 'attached' });
        await mobileHeading.getByRole('button', { name: 'Zastavit', exact: true }).click();
        assert.equal(await tab.locator('.vz2-inline-player').count(), 0);
        await mobileOptions.selectOption(String(bob));
        assert.deepEqual(await songs.locator('.best-song-link').allTextContents(), ['Druhá skladba', 'Skladba bez zahrání', 'Skladba ve výběru']);
        assert.equal(await songs.last().locator('[data-play-id]').getAttribute('data-play-id'), String(first));
        await mobileOptions.selectOption('all');
        assert.deepEqual(await songs.first().locator('[data-play-id]').evaluateAll(items => items.map(item => +item.dataset.playId)), [first, second, first]);
        assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await tab.getByRole('button', { name: 'Upravit pořadí skladeb' }).click();
        await tab.getByRole('button', { name: 'Posunout výš: Druhá skladba' }).click();
        await tab.getByRole('button', { name: 'Uložit pořadí skladeb' }).click();
        await tab.getByText('Pořadí skladeb uloženo.').waitFor();
        await tab.reload();
        await songs.nth(2).waitFor();
        assert.equal(await songs.first().getByRole('link').textContent(), 'Druhá skladba');
        assert.deepEqual(await overviewIds('alice'), [other.id, song.id, unrecorded.id]);
        assert.deepEqual(await overviewIds('bob'), bobOrder.song_ids);
        await tab.getByRole('link', { name: 'Skladba bez zahrání' }).click();
        await shared.getByText('Výběr zatím neobsahuje žádné zahrání.').waitFor();
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
    const newSong = await good('admin', { action: 'collection_create', kind: 'song', title: 'Nová skladba' });
    db("UPDATE vz2_collections SET lifecycle='archived' WHERE id=?", [unrecorded.id]);
    assert.deepEqual(await overviewIds('bob'), [other.id, song.id, newSong.id]);
    check(true, 'desktop and mobile can switch song order, and only the active preview is expanded');
};
