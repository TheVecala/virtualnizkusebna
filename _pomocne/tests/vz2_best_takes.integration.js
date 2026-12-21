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
    assert.equal((await call('anon', 'srovnavac.php')).status, 302);
    assert.match((await call('anon', 'help.php')).text, /href="navod-playlist\.php">Jak porovnávat nahrávky<\/a>/);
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
        return Number(db('SELECT p.id FROM vz2_rehearsal_plays p JOIN vz2_timestamps t ON t.id=p.start_timestamp_id WHERE p.source_recording_id=? AND t.time_ms=?',
            [recordingId, start])[0].id);
    }
    const first = await addInterval(sourceId, 'První <zahrání>');
    const earlier = await addInterval(sourceId, 'První <zahrání>', 250, 750);
    const mixer = await addInterval(mixerId, 'Vícestopá verze', 1500, 3000);
    const chapters = (await call('alice', timestamps + '?recording_id=' + sourceId)).json().annotations;
    assert.deepEqual(chapters.filter(row => row.kind === 'take').map(row => [row.source.history_play_id, row.source.attempt_number]),
        [[earlier, 1], [first, 2]]);
    async function addClip(songId, clipId) {
        const response = await call('alice', history, { action: 'create', song_collection_id: songId,
            rehearsal_collection_id: rehearsal.id, clip_recording_id: clipId });
        assert.equal(response.status, 200, response.text);
        return response.json().plays.find(play => play.clip_recording_id === clipId).id;
    }
    const second = await addClip(song.id, clipId);
    const foreign = await addClip(other.id, foreignId);
    assert.match((await call('alice', 'useky.php')).text, /href="srovnavac\.php"[^>]*>.*Porovnávač nahrávek/);
    const page = await call('alice', 'srovnavac.php');
    assert.equal(page.status, 200, page.text);
    assert.match(page.text, /<title>Porovnávač nahrávek · Zkušebna DK!<\/title>/);
    assert.match(page.text, /href="navod-playlist\.php">Návod<\/a>/);
    assert.match(page.text, /class="topbar-account" title="Přihlášený účet: Alice">Alice</);
    assert.match(page.text, /href="useky\.php"/);

    const empty = await read('guest');
    assert.equal(empty.can_edit, false);
    assert.deepEqual(empty.play_ids, []);
    assert.equal(empty.songs.length, 3);
    const intervalRow = empty.plays.find(play => play.id === first);
    assert.deepEqual(empty.plays.filter(play => play.attempt_number !== null).map(play => [play.id, play.attempt_number]),
        [[earlier, 1], [first, 2], [mixer, 3]]);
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
    assert.equal(sharedOverview.plays.find(play => play.id === first).attempt_number, 2);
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

    const normalLogin = {};
    const recordingQuery = `collection_id=${rehearsal.id}&recording_id=${sourceId}&time_ms=1000&view=audio&listen=1`;
    const normalPage = await request(normalLogin, 'index.php?' + recordingQuery);
    assert.equal(normalPage.status, 200, normalPage.text);
    const normalResult = await request(normalLogin, 'index.php', { submit_single: '1', username: 'alice', heslo: 'alice-test' }, { form: true });
    assert.equal(normalResult.status, 302, normalResult.text);
    assert.equal(normalResult.headers.get('location'), '/index.php?v=2&' + recordingQuery);
    check(true, 'the regular login still preserves the recording link and listening mode');

    const { chromium } = require('playwright');
    const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const tab = await context.newPage();
        const errors = [];
        tab.on('pageerror', error => errors.push(error.message));
        await tab.setViewportSize({ width: 320, height: 800 });
        const guideUrl = base + 'navod-playlist.php';
        const guideResponse = await tab.goto(guideUrl);
        assert.equal(guideResponse.status(), 200);
        assert.equal(tab.url(), guideUrl);
        assert.deepEqual(await context.cookies(), []);
        await tab.getByRole('heading', { name: 'Jak porovnávat nahrávky', level: 1 }).waitFor();
        const gettingStarted = tab.locator('#zacatek');
        for (const name of ['Ondřej', 'Martin', 'Radek', 'Dušan']) assert((await gettingStarted.textContent()).includes(name));
        const contents = tab.getByRole('navigation', { name: 'Obsah návodu' });
        await contents.getByRole('link', { name: 'Prohlížet výběry nahrávek' }).click();
        await tab.waitForURL(guideUrl + '#prehled');
        const guideImages = tab.locator('figure img');
        assert.equal(await guideImages.count(), 1);
        for (const illustration of await guideImages.all()) {
            await illustration.scrollIntoViewIfNeeded();
            assert(await illustration.evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }));
        }
        assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        check(true, 'the playlist guide, section links and illustrations are available without signing in');
        await tab.setViewportSize({ width: 1280, height: 900 });
        async function signIn(password = 'alice-test') {
            await tab.getByLabel('Uživatelské jméno').fill('alice');
            await tab.getByLabel('Heslo', { exact: true }).fill(password);
            await tab.getByRole('button', { name: 'Přihlásit jednorázově' }).click();
        }
        await tab.goto(base + 'srovnavac.php');
        await signIn();
        await tab.waitForURL(base + 'srovnavac.php');
        await context.clearCookies();
        const songLink = base + 'srovnavac.php?song_id=' + song.id;
        await tab.goto(songLink);
        const indexTab = await context.newPage();
        await indexTab.goto(base + 'index.php');
        await indexTab.close();
        await signIn('wrong-password');
        await tab.getByRole('alert').getByText('Nesprávné uživatelské jméno nebo heslo.').waitFor();
        await signIn();
        await tab.waitForURL(songLink);
        await tab.getByRole('heading', { name: 'Skladba ve výběru', exact: true }).waitFor();
        check(true, 'signed-out overview and song links return after login, including after a retry in the original tab');
        await tab.goto(base + 'srovnavac.php');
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
        const winnerColumns = tab.locator('#best-winner-head th');
        assert.deepEqual(await winnerColumns.allTextContents(), ['Skladba', 'Alice', 'Bob']);
        assert.equal(await tab.getByRole('heading', {name:'Porovnávač nahrávek',level:1}).count(),1);
        assert.equal(await tab.locator('.best-overview-toolbar').isVisible(),false);
        assert.equal(await tab.locator('.device-audio-dot').count(),0);
        await songs.first().getByRole('link').click();
        const mine = tab.getByRole('region',{name:'Výběr nejlepší nahrávky podle: Alice'});
        await mine.waitFor();
        assert.equal(await tab.getByRole('region',{name:'Dohodnuté pořadí',exact:true}).count(),0);
        assert.equal(await tab.locator('.best-board').count(),2);
        await mine.getByRole('button',{name:/Upravit pořadí/}).click();
        await tab.locator('#best-edit-dialog').waitFor();
        const candidate = tab.locator('#best-candidates [data-action="add"]').first();
        await candidate.click();
        await tab.locator('#best-save').click();
        await tab.locator('#best-edit-dialog').waitFor({state:'hidden'});
        await tab.getByRole('link',{name:'Zpět na přehled'}).click();
        await songs.nth(2).waitFor();
        await tab.setViewportSize({width:390,height:800});
        const choices = tab.locator('#best-mobile-user');
        assert.deepEqual(await choices.locator('option').allTextContents(),['Alice','Bob']);
        assert.equal(await choices.inputValue(),String(alice));
        await choices.selectOption(String(bob));
        assert.deepEqual(await songs.locator('.best-song-link').allTextContents(),['Skladba ve výběru','Druhá skladba','Skladba bez zahrání']);
        const play = songs.first().getByRole('button',{name:'Přehrát',exact:true});
        await play.click();
        await songs.first().locator('audio').waitFor({state:'attached'});
        await songs.first().getByRole('button',{name:'Zastavit',exact:true}).click();
        assert(await tab.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
        await tab.setViewportSize({width:1280,height:900});
        await tab.waitForFunction(()=>document.querySelectorAll('#best-winner-head th').length===3);
        assert.deepEqual(await winnerColumns.allTextContents(),['Skladba','Alice','Bob']);
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
    const newSong = await good('admin', { action: 'collection_create', kind: 'song', title: 'Nová skladba' });
    db("UPDATE vz2_collections SET lifecycle='archived' WHERE id=?", [unrecorded.id]);
    assert.deepEqual(await overviewIds('bob'), [other.id, song.id, newSong.id]);
    check(true, 'desktop and mobile compare selections in catalog order, without song-order controls');
};
