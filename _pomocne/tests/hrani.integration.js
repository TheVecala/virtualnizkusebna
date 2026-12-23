'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');

module.exports = async ({ clients, request, good, upload, wav, db, check }) => {
    const song = await good('alice', { action: 'collection_create', kind: 'song', title: 'Hraní <zkouška> & akordy' });
    const empty = await good('alice', { action: 'collection_create', kind: 'song', title: 'Prázdná skladba' });
    const rehearsalTitle = 'Zkouška s přiřazeným úsekem';
    const rehearsal = await good('alice', { action: 'collection_create', kind: 'rehearsal', title: rehearsalTitle });
    const deleting = await good('alice', { action: 'collection_create', kind: 'song', title: 'Probíhá mazání' });
    db("UPDATE vz2_collections SET lifecycle='deleting' WHERE id=?", [deleting.id]);
    const order = (await good('alice')).orders.find(row => row.kind === 'song');
    await good('alice', { action: 'reorder', scope: 'collections', kind: 'song', revision: Number(order.revision), ids: [empty.id, song.id] });
    const first = await request(clients.alice, 'php/ajax/vz2_content.php', { action: 'document_save', collection_id: song.id,
        kind: 'lyrics_chords', document_id: null, current_revision: 0, title: 'Akordy', body: 'Starší text' });
    assert.equal(first.status, 200, first.text);
    const saved = first.json();
    const revised = await request(clients.alice, 'php/ajax/vz2_content.php', { action: 'document_save', collection_id: song.id,
        kind: 'lyrics_chords', document_id: saved.document.id, current_revision: 1, title: 'Akordy', body: 'Am   F\nAktuální text <bez HTML>' });
    assert.equal(revised.status, 200, revised.text);
    const discussion = await request(clients.alice, 'php/ajax/vz2_content.php?action=discussion&collection_id=' + song.id);
    assert.equal(discussion.status, 200, discussion.text);
    const post = await request(clients.alice, 'php/ajax/vz2_content.php', {
        action: 'post_create', thread_id: discussion.json().thread.id, body: 'Poznámka pro hraní'
    });
    assert.equal(post.status, 200, post.text);
    assert.equal((await upload('alice', song.id, 'Sólo')).status, 201);
    const mix = await upload('alice', song.id, 'Mix', 'multitrack', ['kytara.wav', 'basa.wav'], [wav(), wav()]);
    assert.equal(mix.status, 201);
    const mixId = mix.json().id;
    assert.equal((await upload('alice', song.id, 'Příloha', 'attachment', ['poznamky.txt'], [Buffer.from('Podklad')])).status, 201);
    const source = await upload('alice', rehearsal.id, 'Celá zkouška', 'single', ['zkouska.wav'], [wav(4)]);
    assert.equal(source.status, 201, source.text);
    const recordingId = source.json().id;
    const stamps = (await request(clients.alice, 'php/ajax/vz2_timestamps.php?recording_id=' + recordingId)).json();
    const interval = await request(clients.alice, 'php/ajax/vz2_timestamps.php', {
        action: 'save_interval', recording_id: recordingId, timestamps_revision: stamps.timestamps_revision,
        kind: 'song_start', song_collection_id: song.id, body: 'Druhý pokus', time_ms: 500, end_time_ms: 1500
    });
    assert(interval.status < 300, interval.text);
    const map = { schema_version: 1, sections: [{ id: 'a'.repeat(32), name: 'Intro', bars: [
        { id: 'b'.repeat(32), base: 'ride', fill: 0, crash: false, special: null, detail: '1 & 2 &\n  x   x' }
    ] }] };
    const savedMap = await request(clients.alice, 'php/ajax/vz2_content.php', { action: 'document_save', collection_id: song.id,
        kind: 'song_map', document_id: null, current_revision: 0, title: 'Mapa skladby', body: JSON.stringify(map) });
    assert.equal(savedMap.status, 200, savedMap.text);
    const before = db('SELECT COUNT(*) n FROM vz2_activity_log')[0].n;
    const catalog = response => JSON.parse(response.text.match(/id="song-data">([\s\S]*?)<\/script>/)[1]);
    for (const role of ['admin', 'alice', 'guest']) {
        const page = await request(clients[role], 'hrani.php');
        assert.equal(page.status, 200, page.text);
        assert.match(page.text, /src="js\/hrani\.js\?v=\d+"/);
        const rows = catalog(page);
        assert.deepEqual(rows.map(row => row.id), [String(empty.id), String(song.id)]);
        assert.deepEqual([rows[1].hasText, rows[1].hasTab, rows[1].recordings, rows[1].documents], [true, false, 2, 1]);
        const response = await request(clients[role], `hrani.php?data=1&song=${song.id}`);
        assert.equal(response.status, 200, response.text);
        const detail = response.json();
        assert.equal(detail.text, 'Am   F\nAktuální text <bez HTML>');
        assert.equal(detail.tab, '');
        assert.deepEqual(detail.notes.items[0], { text: 'Poznámka pro hraní' });
        const single = detail.files.find(file => file.name === 'Sólo');
        assert.match(single.url, /^php\/ajax\/vz2_files\.php\?type=audio&/);
        assert.equal((await request(clients[role], single.url)).status, 200);
        const mixer = detail.files.find(file => file.name === 'Mix');
        const target = new URL(mixer.openUrl, 'https://fixture.test/');
        assert.equal(target.pathname, '/index.php');
        assert.equal(target.searchParams.get('share_v'), '1');
        assert.equal(target.searchParams.get('target'), 'mixer');
        assert.equal(target.searchParams.get('view'), 'mixer');
        assert.equal(target.searchParams.get('recording_id'), String(mixId));
        const manifest = mixer.sources.map(file => [file.id,file.sha256,file.byte_size].join(':')).join('\n');
        assert.equal(target.searchParams.get('manifest_sha256'), createHash('sha256').update(manifest).digest('hex'));
        assert.match(detail.files.find(file => !file.audio).url, /^php\/ajax\/vz2_files\.php\?type=attachment&/);
        assert.equal((await request(clients[role], `hrani.php?data=1&song=${rehearsal.id}`)).status, 404);
        assert.equal((await request(clients[role], `hrani.php?data=1&song=${deleting.id}`)).status, 404);
    }
    check(true, 'playing view: beta catalog order, active songs only, current documents, notes, protected media and mixer links for all roles');
    assert.equal((await request(clients.anon, 'hrani.php')).status, 302);
    assert.equal((await request(clients.anon, `hrani.php?data=1&song=${song.id}`)).status, 401);
    assert.equal((await request(clients.guest, 'hrani.php?data=1&song=../etc')).status, 400);
    assert.equal((await request(clients.guest, 'hrani.php?data=1&song=4294967295')).status, 404);
    assert.equal((await request(clients.alice, 'hrani.php?data=1', { action: 'delete_collection', id: song.id })).status, 405);
    const live = await request(clients.guest, 'live.php');
    assert.equal(live.status, 200, live.text);
    assert.deepEqual(catalog(await request(clients.guest, 'simple.php')), catalog(live));
    assert.deepEqual(catalog(live).map(row => String(row.id)), [String(empty.id), String(song.id)]);
    assert.match(live.text, /<title>zkušebna live!<\/title>/);
    assert.doesNotMatch(live.text, /id="(?:rehearsal-data|rehearsal-view|show-rehearsals)"/);
    assert.equal((await request(clients.guest, `live.php?data=1&rehearsal=${rehearsal.id}`)).status, 400);
    const info = await request(clients.guest, `live.php?data=1&song=${song.id}&content=info`);
    assert.equal(info.status, 200, info.text);
    const snapshot = info.json();
    assert.equal(snapshot.id, song.id);
    assert.equal(Object.hasOwn(snapshot, 'created_at'), false);
    for (const entry of snapshot.entries) {
        for (const key of ['author', 'at', 'end_author', 'end_at']) assert.equal(Object.hasOwn(entry, key), false);
    }
    assert.equal(snapshot.entries.find(entry => entry.type === 'map').sections[0].bars[0].base, 'ride');
    const bar = snapshot.entries.find(entry => entry.type === 'map_detail');
    assert.deepEqual([bar.bar_number, bar.body], [1, map.sections[0].bars[0].detail]);
    assert(snapshot.entries.some(entry => entry.type === 'discussion' && entry.body === 'Poznámka pro hraní'));
    assert.deepEqual(snapshot.files.filter(file => file.audio).map(file => file.name), ['Sólo', 'Mix', 'Celá zkouška']);
    assert(snapshot.files.some(file => !file.audio && file.url));
    const assigned = snapshot.files.find(file => file.rehearsalTitle);
    assert.deepEqual(assigned.fileNames, ['zkouska.wav']);
    assert.deepEqual(snapshot.files.find(file => file.name === 'Mix').fileNames, ['kytara.wav', 'basa.wav']);
    assert.deepEqual([assigned.rehearsalTitle, assigned.label, assigned.startMs, assigned.endMs],
        [rehearsalTitle, 'Druhý pokus', 500, 1500]);
    assert.equal((await request(clients.guest, assigned.url)).status, 200);
    const blankInfo = (await request(clients.guest, `live.php?data=1&song=${empty.id}&content=info`)).json();
    assert.deepEqual(blankInfo.files, []);
    assert.equal((await request(clients.guest, `live.php?data=1&song=${rehearsal.id}&content=info`)).status, 404);
    const blank = (await request(clients.guest, `hrani.php?data=1&song=${empty.id}`)).json();
    assert.deepEqual([blank.text, blank.tab, blank.files, blank.notes.items], ['', '', [], []]);
    assert.equal(db('SELECT COUNT(*) n FROM vz2_activity_log')[0].n, before);
    assert.equal(Number(db("SELECT current_revision FROM vz2_documents WHERE collection_id=? AND kind='lyrics_chords'", [song.id])[0].current_revision), 2);
    check(true, 'playing view: anonymous/invalid requests, empty song, rejected writes and unchanged data');
};
