'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { gzipSync } = require('node:zlib');
const { createHash, randomBytes } = require('node:crypto');

module.exports = async function ({ clients, request, good, upload, wav, db, check, media, web, php, temp, base, integrated, recordingsPage, playlistPicker, segmentsPicker, matrixPage }) {
    const url = 'php/ajax/vz2_plays.php';
    const stamps = 'php/ajax/vz2_timestamps.php';
    const history = 'php/ajax/vz2_history.php';
    async function read(route, body, status = 200, who = 'alice') {
        const response = await request(clients[who], route, body);
        assert.equal(response.status, status, response.text);
        return response.json();
    }
    const list = (context = 'recordings', who = 'alice') => read(url + '?context=' + context, undefined, 200, who);
    const detail = (id, context = 'recordings', status = 200) =>
        read(url + '?context=' + context + '&id=' + encodeURIComponent(id), undefined, status);
    const collection = async (kind, title) => (await good('admin', { action: 'collection_create', kind, title })).id;
    const alpha = await collection('song', 'Abecedně první');
    const song = await collection('song', 'Žádaná skladba');
    const archived = await collection('song', 'Archivovaná skladba');
    const hidden = await collection('song', 'Rozpracované odstranění');
    const old = await collection('rehearsal', 'Starší zkouška');
    const rehearsal = await collection('rehearsal', 'Novější zkouška');
    db('UPDATE vz2_collections SET sort_order=0 WHERE id IN (?,?)', [song, old]);
    db('UPDATE vz2_collections SET sort_order=1 WHERE id IN (?,?)', [alpha, rehearsal]);
    async function audio(target, name, kind = 'single') {
        const response = await upload('admin', target, name, kind, [name + '.wav'], [wav(10)]);
        assert.equal(response.status, 201, response.text);
        return response.json().id;
    }
    const later = await audio(rehearsal, 'Pozdější soubor');
    const original = await audio(rehearsal, 'První původní soubor');
    const oldRecording = await audio(old, 'Stará zkouška');
    const multi = await audio(rehearsal, 'Vícestopá jedna stopa', 'multitrack');
    const clip = await audio(song, 'Propojený výstřižek');
    const openClip = await audio(song, 'Otevřený výstřižek');
    const clipOnly = await audio(song, 'Zdroj bez původní nahrávky');
    const hybridClip = await audio(song, 'Jednostopý výstup');
    const deniedClip = await audio(hidden, 'Znepřístupněný výstřižek');
    const archivedClip = await audio(archived, 'Archivní výstřižek');
    const archivedStandalone = await audio(archived, 'Archivní samostatná');
    const standalone = await audio(song, 'Samostatná historická');
    const sameName = await audio(song, 'Samostatná historická');
    await audio(alpha, 'Nahrávka první skladby');
    assert.equal((await upload('admin', song, 'Dokument', 'attachment', ['only-doc.txt'], [Buffer.from('test')])).status, 201);
    db('UPDATE vz2_recordings SET sort_order=1 WHERE id=?', [later]);
    db('UPDATE vz2_recordings SET sort_order=0 WHERE id=?', [original]);
    await good('admin', { action: 'recording_update', id: original, revision: db('SELECT revision FROM vz2_recordings WHERE id=?', [original])[0].revision,
        title: 'První původní soubor', summary: 'Delší popis pro detail.' });

    async function stamp(recording_id, fields, status = 201) {
        const data = await read(stamps + '?recording_id=' + recording_id);
        return read(stamps, { recording_id, timestamps_revision: data.timestamps_revision, ...fields }, status);
    }
    const playById = id => db('SELECT * FROM vz2_rehearsal_plays WHERE id=?', [id])[0];
    async function take(recording, time_ms, end_time_ms, song_collection_id, body = '') {
        await stamp(recording, { action: 'save_interval', kind: 'song_start', time_ms, end_time_ms, song_collection_id, body });
        return db("SELECT p.* FROM vz2_rehearsal_plays p JOIN vz2_timestamps t ON t.id=p.start_timestamp_id WHERE t.recording_id=? AND t.time_ms=?",
            [recording, time_ms])[0];
    }
    const attach = (p, recordingId) => read(history, { action: 'update', id: p.id, revision: playById(p.id).revision,
        song_collection_id:p.song_collection_id, rehearsal_collection_id:p.rehearsal_collection_id, clip_recording_id:recordingId });
    const direct = (recordingId, songId) => db(`INSERT INTO vz2_rehearsal_plays
        (rehearsal_collection_id,song_collection_id,rehearsal_title_snapshot,song_title_snapshot,clip_recording_id,
            created_by,updated_by,created_at,updated_at)
        SELECT h.id,s.id,h.title,s.title,?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
        FROM vz2_collections h JOIN vz2_collections s ON s.id=? WHERE h.id=?`, [recordingId, songId, rehearsal]).id;
    const timed = await take(original, 1000, 2000, song, '  Ruční začátek  ');
    const unassigned = await take(original, 2100, 2600, null);
    const open = await take(original, 3000, null, song);
    const openUnassigned = await take(original, 3500, null, null);
    const openLinked = await take(original, 4000, null, song);
    const plain = await take(later, 500, 1400, song);
    const oldPlay = await take(oldRecording, 500, 1400, song);
    const mixOnly = await take(multi, 500, 1400, song);
    const hybrid = await take(multi, 1500, 2400, song);
    const unanchored = direct(clipOnly, song);
    const restricted = direct(deniedClip, hidden);
    const arch = direct(archivedClip, archived);
    await attach(timed, clip);
    await attach(openLinked, openClip);
    await attach(hybrid, hybridClip);
    db("UPDATE vz2_collections SET lifecycle='deleting' WHERE id=?", [hidden]);
    db("UPDATE vz2_collections SET lifecycle='archived' WHERE id=?", [archived]);
    for (const [time_ms, body] of [[999,'Před'],[1000,'Začátek'],[1999,'Uvnitř'],[2000,'Za koncem'],[3100,'Po neuzavřeném']]) {
        await stamp(original, { action: 'create', kind: 'note', time_ms, body });
    }
    const p = value => 'play:' + (value.id ?? value);
    const r = id => 'recording:' + id;
    const fileRow = id => db('SELECT * FROM vz2_audio_files WHERE recording_id=?', [id])[0];
    const physical = id => path.join(media, fileRow(id).relative_path);
    const snapshot = () => db('SELECT * FROM vz2_rehearsal_plays ORDER BY id');
    const before = snapshot();
    let data = await list();
    const item = (id, model = data) => model.items[id];
    const first = item(p(timed));
    const action = (id, name, model = data) => item(id, model).actions[name];
    const group = (mode, id, model = data) => model.groups[mode].find(g => g.collection_id === id).item_ids;
    const clipFileId = first.sources.clip.file_id;
    assert.equal(first.label, 'Ruční začátek');
    assert.equal(first.label_origin, 'manual');
    assert.equal(first.preferred_source, 'clip');
    assert.equal(first.range.start_ms, 1000);
    assert.equal(item(p(plain)).preferred_source, 'original');
    for (const linked of [clip, openClip, clipOnly]) assert.equal(item(r(linked)), undefined);
    assert.equal(item(p(unanchored)).preferred_source, 'clip');
    assert.equal(item(p(unanchored)).label, null);
    assert.equal(item(p(unanchored)).range.start_ms, null);
    assert.equal(data.files[clipFileId].id, clipFileId);
    check(true, 'explicit clip deduplication, clip-only and origin-only plays, manual and empty labels');
    assert(data.items[r(standalone)] && data.items[r(sameName)]);
    assert.equal(item(r(standalone)).rehearsal_id, null);
    assert.equal(data.files[item(r(standalone)).sources.recording.file_id].sha256,
        data.files[item(r(sameName)).sources.recording.file_id].sha256);
    assert(!JSON.stringify(data).includes('only-doc.txt'));
    check(true, 'unlinked same-name and same-hash files remain separate, attachment omitted');

    const sections = await list('segments');
    const playlists = await list('playlists');
    const matrix = await list('matrix');
    assert.equal(item(p(timed), sections).preferred_source, 'original');
    assert.equal(item(p(timed), sections).sources.original.start_ms, 1000);
    assert.equal(action(p(timed), 'add_to_playlist', sections).source, 'clip');
    assert.equal(action(p(timed), 'download', sections).scope, 'recording_file');
    assert.equal(action(p(timed), 'download').scope, 'clip_file');
    assert.equal(item(p(timed), matrix).preferred_source, 'clip');
    assert.equal(item(p(timed), playlists).id, first.id);
    assert.equal(item(p(open), playlists).available, true);
    assert.equal(item(p(open), playlists).preferred_source, null);
    assert.equal(action(p(open), 'play', playlists).allowed, true);
    assert.equal(action(p(open), 'add_to_playlist', playlists).possible, false);
    assert.equal(item(p(openUnassigned)).range.completeness, 'open');
    assert.equal(item(p(open)).technical.end_ms, null);
    assert.equal(action(p(openLinked), 'add_to_playlist', playlists).allowed, true);
    assert.equal(item(p(openLinked), playlists).preferred_source, 'clip');
    check(true, 'resolver contexts, opening position, download semantics and open segments with or without a clip');

    const guest = await list('playlists', 'guest');
    const admin = await list('playlists', 'admin');
    assert.deepEqual(action(p(timed), 'add_to_playlist', guest),
        { possible:true, permitted:false, allowed:false, source:'clip' });
    assert.equal(action(p(timed), 'play', guest).allowed, true);
    assert.equal(action(p(timed), 'add_to_playlist', admin).allowed, true);
    assert.equal(action(p(timed), 'add_to_playlist', playlists).allowed, true);
    assert.equal(item(p(restricted)).sources.clip.state, 'restricted');
    assert.equal(item(p(restricted)).sources.clip.file_id, null);
    assert.equal(action(p(restricted), 'play').allowed, false);
    assert.equal((await request(clients.alice, 'php/ajax/vz2_files.php?type=audio&id=' + fileRow(deniedClip).id)).status, 410);
    assert.equal(item(p(arch)).available, true);
    assert.equal(action(p(arch), 'add_to_playlist').allowed, true);
    assert.equal(item(r(archivedStandalone)).available, true);
    assert.equal(action(r(archivedStandalone), 'add_to_playlist').possible, false);
    const archivedUrl = data.files[item(p(arch)).sources.clip.file_id].url;
    assert.equal((await request(clients.guest, archivedUrl)).status, 200);
    check(true, 'roles, archived audio and shared file authorization');
    const configPath = path.join(web, 'config.php');
    const config = fs.readFileSync(configPath, 'utf8');
    fs.writeFileSync(configPath, config.replace("define('VZ2_WRITES_ENABLED',true)", "define('VZ2_WRITES_ENABLED',false)") +
        '\nif (PHP_SAPI !== "cli") auth_vz2_entry_guard();\n');
    try {
        const readOnly = await list('playlists', 'admin');
        assert.equal(action(p(timed), 'add_to_playlist', readOnly).permitted, false);
        assert.equal(action(p(timed), 'play', readOnly).allowed, true);
    } finally { fs.writeFileSync(configPath, config); }
    check(true, 'site read-only mode retains playback and disables playlist edits');

    assert.equal(item(r(multi)), undefined);
    assert.equal(item(p(mixOnly)), undefined);
    assert.equal(item(p(hybrid)).sources.original.state, 'multitrack');
    assert.equal(item(p(hybrid)).sources.original.file_id, null);
    assert.equal(item(p(hybrid)).preferred_source, 'clip');
    assert.equal(item(p(hybrid), sections).preferred_source, 'clip');
    assert((await read(history)).plays.some(play => play.id === hybrid.id));
    assert(!data.files[fileRow(multi).id]);
    check(true, 'explicit multitrack kind stays out of normal audio, mono output and legacy Matrix preserved');
    assert.deepEqual(group('rehearsal', rehearsal).slice(0, 3), [r(original), r(later), p(timed)]);
    assert(group('rehearsal', rehearsal).indexOf(p(openLinked)) < group('rehearsal', rehearsal).indexOf(p(plain)));
    assert(group('rehearsal', rehearsal).indexOf(p(plain)) < group('rehearsal', rehearsal).indexOf(p(unanchored)));
    assert.equal(group('song', song)[0], p(timed));
    assert(group('song', song).indexOf(p(oldPlay)) < group('song', song).indexOf(r(standalone)));
    assert.equal(data.groups.song[0].collection_id, song);
    assert.equal(data.groups.song.at(-1).title, 'Bez přiřazené skladby');
    assert.equal(data.groups.rehearsal[0].collection_id, rehearsal);
    assert.equal(data.groups.rehearsal.at(-1).title, 'Bez přiřazené zkoušky');
    assert.equal(item(r(original)).kind, 'rehearsal_recording');
    assert(!data.groups.song.some(g => g.item_ids.includes(r(original))));
    assert.equal(item(r(original)).technical.duration_ms, 10000);
    check(true, 'stable catalog order, per-recording times, full and unassigned groups, unanchored takes');
    assert.equal(item(p(open)).label, 'Pokus 2');
    assert.equal(item(p(plain)).label, 'Pokus 4');
    assert.equal(item(p(unassigned)).label, 'Úsek 2');
    assert.equal(item(p(openUnassigned)).label, 'Úsek 4');
    const virtualFilter = group('song', song).map(id => item(id)).filter(x => x.label?.includes('Pokus 4'));
    assert.equal(virtualFilter[0].id, p(plain));
    assert.equal(virtualFilter[0].label, (await detail(p(plain))).item.label);
    assert.equal((await detail(p(unassigned))).item.label, 'Úsek 2');
    check(true, 'derived numbering is stable across detail, contexts and filtering, including manual and open takes');

    const expanded = await detail(p(timed));
    assert.equal(expanded.detail.recordings.original.summary, 'Delší popis pro detail.');
    assert.deepEqual(expanded.detail.notes.map(n => n.body), ['Začátek', 'Uvnitř']);
    assert.deepEqual((await detail(p(open))).detail.notes, []);
    assert.equal((await detail(r(original))).detail.notes.length, 5);
    assert.deepEqual((await detail(p(unanchored))).detail.notes, []);
    assert.deepEqual(expanded.item, first);
    assert.equal(data.files[first.sources.original.file_id].original_name, 'První původní soubor.wav');
    assert.equal(data.files[first.sources.clip.file_id].original_name, 'Propojený výstřižek.wav');
    const raw = JSON.stringify(data);
    assert(!raw.includes('Delší popis') && !raw.includes('Uvnitř'));
    assert(!raw.includes(media) && !raw.includes('relative_path') && !raw.includes('deleted_by') && !raw.includes('local_available'));
    assert.deepEqual(snapshot(), before);
    check(true, 'lazy detail and half-open notes range, stable item contract, no changes or internal paths');

    await read(url, undefined, 401, 'anon');
    await read(url, {}, 405);
    for (const query of ['id=invalid','id=play:0','id=play:4294967296','id[]=play:1','context=unknown','context[]=segments']) {
        await read(url + '?' + query, undefined, 400);
    }
    await detail(p(4000000000), 'recordings', 404);
    await detail(r(clip), 'recordings', 404);
    await detail(r(multi), 'recordings', 404);
    await detail(p(mixOnly), 'recordings', 404);
    check(true, 'read-only HTTP entry point validates methods, sessions, contexts and identities');

    if (matrixPage) {
        await stamp(multi, { action:'create', kind:'note', time_ms:750, body:'Poznámka k jednotlivým stopám' });
        await good('admin', { action:'recording_update', id:multi,
            revision:db('SELECT revision FROM vz2_recordings WHERE id=?', [multi])[0].revision,
            title:'Vícestopá jedna stopa', summary:'Popis původní vícestopé sady.' });
        db("UPDATE vz2_collections SET lifecycle='active' WHERE id=?", [archived]);
        const archive = db('SELECT revision,title FROM vz2_recordings WHERE id=?', [archivedClip])[0];
        await good('admin', { action:'remove_audio', id:archivedClip, revision:archive.revision,
            confirm:archive.title, request_key:randomBytes(16).toString('hex') });
        const longName = 'Dlouhý název skladby pro ověření sticky záhlaví a vodorovného posunu Matice';
        const songs = [], rehearsals = [];
        for (let i=0; i<36; i++) songs.push(await collection('song', longName + ' ' + (i + 1)));
        for (let i=0; i<50; i++) rehearsals.push(await collection('rehearsal', 'Zkouška pro velkou Matici ' + (i + 1)));
        const loadHistory = view => read(history + (view ? '?view=matrix' : ''));
        const legacy = await loadHistory(false), compact = await loadHistory(true);
        assert.deepEqual(compact.plays.map(x => x.id), legacy.plays.map(x => x.id));
        assert.deepEqual(compact.songs, legacy.songs);
        assert.deepEqual(compact.rehearsals, legacy.rehearsals);
        assert(legacy.plays.find(play => play.id === timed.id).notes.length);
        assert(compact.plays.every(play => !play.notes.length && !play.source?.summary && !play.clip?.summary));
        assert(!compact.plays.some(play => [open.id, openUnassigned.id, openLinked.id, unassigned.id].includes(play.id)));
        check(true, 'compact history uses authoritative identical counts without embedded notes or summaries, omits open and unassigned takes');
        await require('./vz2_matrix_page.browser')({
            base, clients, request, check, compact, song, rehearsal, old, archived, songs, rehearsals,
            ids:{ linked:p(timed), open:p(open), openLinked:p(openLinked), plain:p(plain), standalone:r(standalone), clipOnly:p(unanchored),
                old:p(oldPlay), historic:p(arch), multi:p(mixOnly), hybrid:p(hybrid), clip:r(clip) },
            sourcePath:physical(later), clip, original, multi, timedStart:timed.start_timestamp_id
        });
        return;
    }
    if (segmentsPicker) {
        const long = await audio(rehearsal, 'Dlouhá zkouška');
        const duration = 3610;
        const length = duration * 16000 + 44;
        const header = wav(0);
        header.writeUInt32LE(length - 8, 4);
        header.writeUInt32LE(length - 44, 40);
        fs.writeFileSync(physical(long), header);
        fs.truncateSync(physical(long), length);
        const hash = createHash('sha256');
        for await (const chunk of fs.createReadStream(physical(long))) hash.update(chunk);
        db('UPDATE vz2_audio_files SET byte_size=?,sha256=?,duration_ms=? WHERE recording_id=?', [length, hash.digest('hex'), duration * 1000, long]);
        db('UPDATE vz2_recordings SET duration_ms=? WHERE id=?', [duration * 1000, long]);
        const zero = await take(long, 0, 1000, song, 'Od začátku');
        const late = await take(long, 3609755, 3609950, song, 'Těsně před koncem');
        await stamp(clip, { action:'create', kind:'note', time_ms:420, body:'Vlastní poznámka výstřižku' });
        db("UPDATE vz2_collections SET lifecycle='active' WHERE id=?", [archived]);
        const archive = db('SELECT revision,title FROM vz2_recordings WHERE id=?', [archivedClip])[0];
        await good('admin', { action:'remove_audio', id:archivedClip, revision:archive.revision,
            confirm:archive.title, request_key:randomBytes(16).toString('hex') });
        await require('./vz2_segments_picker.browser')({
            base, clients, request, check, sourcePath:physical(original), songs:{ song, alpha },
            linkClip: on => attach(timed, on ? clip : null),
            deletePlay: id => read(history, { action:'delete_play', id, revision:playById(id).revision }),
            recordings:{ original, later, clip, clipOnly, standalone, long, multi, oldRecording },
            ids:{ linked:p(timed), open:p(open), unassigned:p(unassigned), openUnassigned:p(openUnassigned),
                plain:p(plain), clipOnly:p(unanchored), historic:p(arch), rejected:p(restricted), standalone:r(standalone),
                original:r(original), late:p(late), zero:p(zero), old:p(oldPlay) }
        });
        return;
    }
    if (recordingsPage) {
        const seed = await read('php/ajax/vz2_playlists.php', { action:'create',
            title:'Test Nahrávky', items:[{ recording_id:standalone }] });
        await require('./vz2_recordings_page.browser')({ base, clients, request, check, db, playlist:seed.playlist,
            ids:{ timed:p(timed), open:p(open), plain:p(plain), historic:p(restricted) }, primaryFile:first.sources.clip.file_id, sourcePaths:[physical(original), physical(clip)] });
        return;
    }
    if (playlistPicker) {
        const ep = 'php/ajax/vz2_playlists.php';
        const playlist = (await read(ep, { action:'create', title:'Ověření výběru zdrojů',
            items:[{ recording_id:standalone }, { play_id:arch }] })).playlist;
        db("UPDATE vz2_collections SET lifecycle='active' WHERE id=?", [archived]);
        const archive = db('SELECT revision,title FROM vz2_recordings WHERE id=?', [archivedClip])[0];
        await good('admin', { action:'remove_audio', id:archivedClip, revision:archive.revision,
            confirm:archive.title, request_key:randomBytes(16).toString('hex') });
        await require('./vz2_playlist_picker.browser')({ base, clients, request, check, db, playlist,
            ids:{ standalone:r(sameName), original:r(original), linked:p(timed), open:p(open), openClip:p(openLinked),
                plain:p(plain), oldPlay:p(oldPlay), clipOnly:p(unanchored), historic:p(arch), rejected:p(restricted), clip:r(clip) },
            sourcePath:physical(original) });
        return;
    }
    const originalPath = physical(original);
    const clipPath = physical(clip);
    fs.renameSync(originalPath, originalPath + '.held');
    try {
        const onlyClip = await detail(p(timed), 'segments');
        assert.equal(onlyClip.item.preferred_source, 'clip');
        assert.equal(onlyClip.item.sources.original.state, 'missing');
        assert.equal(onlyClip.files[first.sources.original.file_id].url, null);
        assert.equal(onlyClip.item.label, first.label);
        fs.renameSync(clipPath, clipPath + '.held');
        try {
            const missing = await detail(p(timed));
            assert.equal(missing.item.id, first.id);
            assert.equal(missing.item.available, false);
            assert.deepEqual(missing.item.unavailable_reasons, ['missing']);
            assert.equal(missing.item.actions.play.allowed, false);
            assert.equal(missing.item.actions.add_to_playlist.allowed, false);
        } finally { fs.renameSync(clipPath + '.held', clipPath); }
    } finally { fs.renameSync(originalPath + '.held', originalPath); }
    fs.renameSync(clipPath, clipPath + '.held');
    try {
        const onlyOrigin = await detail(p(timed));
        assert.equal(onlyOrigin.item.preferred_source, 'original');
        assert.equal(onlyOrigin.item.sources.clip.state, 'missing');
    } finally { fs.renameSync(clipPath + '.held', clipPath); }
    check(true, 'same identity with both, either or neither source physically available');

    db('UPDATE vz2_audio_files SET duration_ms=900 WHERE recording_id=?', [later]);
    const capped = await detail(p(plain), 'playlists');
    assert.equal(capped.item.range.end_ms, 1400);
    assert.equal(capped.item.sources.original.end_ms, 900);
    assert.equal(capped.item.actions.add_to_playlist.allowed, true);
    db('UPDATE vz2_audio_files SET duration_ms=500 WHERE recording_id=?', [later]);
    const invalid = await detail(p(plain));
    assert.deepEqual(invalid.item.unavailable_reasons, ['out_of_range']);
    assert.equal(invalid.item.actions.play.allowed, false);
    assert.equal(invalid.item.actions.download.allowed, true);
    db('UPDATE vz2_audio_files SET duration_ms=10000 WHERE recording_id=?', [later]);
    check(true, 'shorter replacement is clamped, a start at EOF blocks playback without blocking whole-file download');

    db("UPDATE vz2_audio_files SET state='deleting' WHERE recording_id=?", [clip]);
    assert.equal((await detail(p(timed))).item.preferred_source, 'original');
    db("UPDATE vz2_audio_files SET state='available' WHERE recording_id=?", [clip]);
    const archivedFile = fileRow(archivedClip);
    db("UPDATE vz2_collections SET lifecycle='active' WHERE id=?", [archived]);
    const archRecording = db('SELECT revision,title FROM vz2_recordings WHERE id=?', [archivedClip])[0];
    await good('admin', { action:'remove_audio', id:archivedClip, revision:archRecording.revision, confirm:archRecording.title,
        request_key:'b'.repeat(32) });
    const deleted = await detail(p(arch));
    assert.equal(deleted.item.available, false);
    assert.deepEqual(deleted.item.unavailable_reasons, ['deleted']);
    assert.equal(deleted.files[archivedFile.id].url, null);
    assert.equal(deleted.item.rehearsal_id, rehearsal);
    check(true, 'deleting and deleted audio are ineligible, while history remains');
    await attach(timed, null);
    data = await list();
    assert.equal(item(p(timed)).preferred_source, 'original');
    assert.equal(item(r(clip)).kind, 'recording');
    await read(history, { action:'delete_play', id:unanchored, revision:playById(unanchored).revision });
    await detail(p(unanchored), 'recordings', 404);
    assert.equal((await detail(r(clipOnly))).item.kind, 'recording');
    await stamp(original, { action:'save_interval', kind:'song_start', id:open.start_timestamp_id,
        revision:1, time_ms:3000, end_time_ms:3400, song_collection_id:song, body:'' }, 200);
    assert.equal((await detail(p(open), 'playlists')).item.actions.add_to_playlist.allowed, true);
    check(true, 'detach, genuine delete and closing an open take are reflected without rekeying other items');

    const browserCheck = integrated ? require('./vz2_plays_api.browser') : null;
    const browserArgs = { base, web, clients, check };
    if (browserCheck) {
        const lifecycle = await take(original, 5500, null, null);
        const freshClipOnly = direct(clipOnly, song);
        await attach(timed, clip);
        await good('admin', { action: 'recording_update', id: clip,
            revision: db('SELECT revision FROM vz2_recordings WHERE id=?', [clip])[0].revision,
            title: 'Propojený výstřižek', summary: 'Poznámka k výstřižku. ' + 'Dlouhý popis. '.repeat(12) });
        db("UPDATE vz2_collections SET lifecycle='archived' WHERE id=?", [archived]);
        await good('admin', { action: 'recording_update', id: standalone,
            revision: db('SELECT revision FROM vz2_recordings WHERE id=?', [standalone])[0].revision,
            title: 'Velmi dlouhý název ' + 'nahrávky_'.repeat(12), summary: null });
        // A sparse but valid mono PCM WAV with over an hour of silent samples.
        const duration = 5076;
        const header = wav().subarray(0, 44);
        const bytes = 44 + 16000 * duration;
        header.writeUInt32LE(bytes - 8, 4);
        header.writeUInt32LE(bytes - 44, 40);
        fs.writeFileSync(physical(later), header);
        fs.truncateSync(physical(later), bytes);
        const hash = createHash('sha256');
        for await (const chunk of fs.createReadStream(physical(later))) hash.update(chunk);
        db('UPDATE vz2_recordings SET duration_ms=? WHERE id=?', [duration * 1000, later]);
        db('UPDATE vz2_audio_files SET duration_ms=?,byte_size=?,sha256=? WHERE recording_id=?',
            [duration * 1000, bytes, hash.digest('hex'), later]);
        const savedPlaylist = (await read('php/ajax/vz2_playlists.php', { action:'create',
            title:'Kontrola životního cyklu', items:[{ play_id:timed.id }] })).playlist;
        const savedItems = db('SELECT * FROM vz2_playlist_items WHERE playlist_id=?', [savedPlaylist.id]);
        const archives = () => db('SELECT * FROM vz2_rehearsal_plays WHERE id=?', [timed.id]);
        const updateLife = async ({ songId, body, start, end }) => {
            const t = db('SELECT revision FROM vz2_timestamps WHERE id=?', [lifecycle.start_timestamp_id])[0];
            await stamp(original, { action:'save_interval', kind:'song_start', id:lifecycle.start_timestamp_id,
                revision:t.revision, time_ms:start, end_time_ms:end, song_collection_id:songId, body }, 200);
        };
        const fileToHide = recording => physical(recording);
        const doRemove = async (target, action, id, status) => {
            const table = target === 'rehearsal' ? 'vz2_collections' : 'vz2_recordings';
            const row = db('SELECT revision,title FROM ' + table + ' WHERE id=?', [id])[0];
            const key = randomBytes(16).toString('hex');
            const response = await read('php/ajax/vz2.php',
                { action, id, revision:row.revision, confirm:row.title, request_key:key }, status, 'admin');
            if (status === 409) assert.match(response.error, /propojená s historií.*pouze audio/i);
            return key;
        };
        const assertBlockedDeletion = async () => {
            const before = archives();
            for (const [type, action, id] of [['rehearsal','delete_collection',rehearsal], ['recording','delete_recording',original]]) {
                const key = await doRemove(type, action, id, 409);
                assert.deepEqual(db('SELECT id FROM vz2_file_operations WHERE request_key=?', [key]), []);
            }
            assert([original,later,clip].every(id => fs.existsSync(physical(id))));
            assert.equal(db('SELECT lifecycle FROM vz2_collections WHERE id=?', [rehearsal])[0].lifecycle, 'active');
            assert.equal(db('SELECT lifecycle FROM vz2_recordings WHERE id=?', [original])[0].lifecycle, 'active');
            assert.deepEqual(archives(), before);
        };
        const clipWithoutTime = playById(freshClipOnly);
        const safetyFile = fileRow(sameName);
        db('UPDATE vz2_audio_files SET relative_path=? WHERE id=?', ['bad/../fixture.wav', safetyFile.id]);
        try {
            const projection = await detail(r(sameName));
            assert.equal(projection.item.sources.recording.state, 'unsafe_path');
            assert.equal(projection.files[safetyFile.id].url, null);
            assert(!JSON.stringify(projection).includes('fixture.wav'));
            const deny = await request(clients.admin, 'php/ajax/vz2_files.php?type=audio&id=' + safetyFile.id);
            assert.equal(deny.status, 422);
        } finally { db('UPDATE vz2_audio_files SET relative_path=? WHERE id=?', [safetyFile.relative_path, safetyFile.id]); }
        check(true, 'invalid stored path withheld by both the listing and the existing file endpoint');
        const replaceClipAudio = async () => {
            const recording = db('SELECT revision FROM vz2_recordings WHERE id=?', [clip])[0];
            const form = new FormData();
            for (const [key,value] of Object.entries({ action:'prepare_audio_replacement', id:clip,
                file_id:fileRow(clip).id, revision:recording.revision })) form.append(key, value);
            form.append('file', new Blob([wav(4)], { type:'audio/wav' }), 'nove-audio.wav');
            const preparation = await request(clients.admin, 'php/ajax/vz2.php', form);
            assert.equal(preparation.status, 200, preparation.text);
            await good('admin', { action:'replace_audio', token:preparation.json().token });
        };
        await browserCheck.scenarios(browserArgs, {
            ids: { timed:p(timed), open:p(openLinked), plain:p(plain), oldPlay:p(oldPlay), hybrid:p(hybrid), hidden:p(restricted),
                historic:p(arch), lifecycle:p(lifecycle), clipOnly:p(freshClipOnly), original:r(original), long:r(later), clip:r(clip),
                replacement:r(sameName), standalone:r(standalone), multi:r(multi), song, alpha, rehearsal, old },
            htmlLabel: '<b>Výraz & rytmus</b><script>void 0</script>',
            readList:list, readDetail:detail, updateLife, assertBlockedDeletion,
            detachOnly: () => read(history, { action:'update', id:freshClipOnly, revision:clipWithoutTime.revision,
                song_collection_id:song, rehearsal_collection_id:rehearsal, clip_recording_id:null }, 409),
            attach: recording => attach(playById(lifecycle.id), recording),
            replacement:sameName, alternative:standalone, replaceClipAudio,
            move: async () => good('admin', { action:'recording_move', id:original, collection_id:old,
                revision:db('SELECT revision FROM vz2_recordings WHERE id=?', [original])[0].revision }),
            removeTimedAudio: () => doRemove('recording','remove_audio',clip,200),
            deleteLifecycle: () => read(history, { action:'delete_play', id:lifecycle.id, revision:playById(lifecycle.id).revision }),
            physicalState: (which, hidden) => {
                const f = fileToHide(which === 'clip' ? clip : original);
                fs.renameSync(hidden ? f : f + '.held', hidden ? f + '.held' : f);
            },
            verifyPlaylist: () => assert.deepEqual(db('SELECT * FROM vz2_playlist_items WHERE playlist_id=?', [savedPlaylist.id]), savedItems),
            staleFile: async file => {
                const response = await request(clients.admin, 'php/ajax/vz2_files.php?type=audio&id=' + file.id + '&hash=' + '0'.repeat(64));
                assert.equal(response.status, 409);
            }
        });
    }

    const benchmark = path.join(temp, 'measure-plays.php');
    fs.writeFileSync(benchmark, `<?php
require $argv[1].'/config.php';
require $argv[1].'/php/inc/vz2_plays.php';
require $argv[1].'/php/inc/vz2_history.php';
$db=vz2_db();
$status=static fn()=>(int)$db->query("SHOW SESSION STATUS LIKE 'Com_select'")->fetch_row()[1];
$samples=[];
for($i=0;$i<7;$i++){
    $before=$status();
    $start=hrtime(true);
    $target=$argv[2]??null;
    // Match the HTTP envelope for the fixture administrator.
    $result=['ok'=>true,'userId'=>1]+($target==='matrix' ? vz2_history_data($db,false)
        : vz2_plays_read($db,'recordings',$target===null?null:['play',(int)$target],true));
    $json=json_encode($result,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    $samples[]=['sql'=>$status()-$before,'ms'=>(hrtime(true)-$start)/1000000,
        'bytes'=>strlen($json),'items'=>isset($result['items'])?count((array)$result['items']):count($result['plays']??[1]),
        'files'=>count((array)($result['files']??[]))];
}
echo json_encode($samples);
`);
    const measure = id => {
        const results = JSON.parse(execFileSync(php, [benchmark, web, ...(id ? [String(id)] : [])]));
        const median = values => values.sort((a,b) => a-b)[Math.floor(values.length / 2)];
        const result = results[0];
        assert(results.every(x => x.sql === result.sql && x.bytes === result.bytes));
        return { ...result, ms:Number(median(results.map(x => x.ms)).toFixed(2)) };
    };
    const small = measure();
    const smallDetail = measure(timed.id);
    const auditMatrix = integrated && process.env.VZ2_AUDIT_MATRIX === '1';
    const smallMatrix = auditMatrix ? measure('matrix') : null;
    if (browserCheck) await browserCheck.measure(browserArgs, 'small', p(timed));
    const fileBytes = wav(10);
    const bulkRecordings = db(`INSERT INTO vz2_recordings (collection_id,kind,title,storage_dir,duration_ms,sort_order,lifecycle,created_by,updated_by,created_at,updated_at)
        SELECT ?,'single',CONCAT('Zátěžová nahrávka ',seq),CONCAT('benchmark/r',seq),10000,seq+20,'active',
            1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() FROM seq_1_to_120`, [rehearsal]);
    db(`INSERT INTO vz2_audio_files (recording_id,title,original_name,relative_path,format,mime_type,byte_size,sha256,duration_ms,state,created_by,updated_by,created_at,updated_at)
        SELECT id,title,'zkouska.wav',CONCAT(storage_dir,'/a.wav'),'wav','audio/wav',?, ?,10000,'available',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
        FROM vz2_recordings WHERE id>=?`, [fileBytes.length, fileRow(original).sha256, bulkRecordings.id]);
    for (let n = 1; n <= 120; n++) {
        const dir = path.join(media, 'benchmark', 'r' + n);
        fs.mkdirSync(dir, { recursive:true });
        fs.writeFileSync(path.join(dir, 'a.wav'), fileBytes);
    }
    const takeCount = integrated ? 21 : 20;
    db(`INSERT INTO vz2_timestamps (recording_id,kind,time_ms,body,song_collection_id,created_by,updated_by,created_at,updated_at)
        SELECT r.id,'song_start',s.seq*100,'↑',?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
        FROM vz2_recordings r CROSS JOIN seq_1_to_${takeCount} s WHERE r.id>=?`, [song, bulkRecordings.id]);
    db(`INSERT INTO vz2_rehearsal_plays (rehearsal_collection_id,song_collection_id,rehearsal_title_snapshot,song_title_snapshot,
        source_recording_id,start_timestamp_id,created_by,updated_by,created_at,updated_at)
        SELECT ?,?,'Novější zkouška','Žádaná skladba',t.recording_id,t.id,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
        FROM vz2_timestamps t WHERE t.recording_id>=?`, [rehearsal,song,bulkRecordings.id]);
    const large = measure();
    const largeDetail = measure(timed.id);
    assert.equal(small.sql, 5);
    assert.equal(large.sql, small.sql);
    assert.equal(large.items - small.items, 120 * (takeCount + 1));
    assert.equal(large.files - small.files, 120);
    assert.equal(largeDetail.sql, smallDetail.sql);
    assert.equal(largeDetail.bytes, smallDetail.bytes);
    if (browserCheck) {
        await browserCheck.measure(browserArgs, 'large', p(timed));
        await browserCheck.measure(browserArgs, 'large-slow', p(timed));
    }
    const httpLarge = await request(clients.admin, url);
    assert.equal(httpLarge.status, 200, httpLarge.text.slice(0, 500));
    assert.equal(httpLarge.buffer.length, large.bytes);
    large.gzip_bytes = gzipSync(httpLarge.buffer).length;
    console.log('MEASURE plays ' + JSON.stringify({ small, large, smallDetail, largeDetail }));
    if (auditMatrix) {
        db(`INSERT INTO vz2_timestamps (recording_id,kind,time_ms,body,paired_timestamp_id,created_by,updated_by,created_at,updated_at)
            SELECT recording_id,'song_end',time_ms+50,'↓',id,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
            FROM vz2_timestamps WHERE kind='song_start' AND recording_id>=?`, [bulkRecordings.id]);
        db(`UPDATE vz2_rehearsal_plays p JOIN vz2_timestamps e ON e.paired_timestamp_id=p.start_timestamp_id
            SET p.end_timestamp_id=e.id WHERE p.source_recording_id>=?`, [bulkRecordings.id]);
        const newSongs = db(`INSERT INTO vz2_collections (kind,title,storage_slug,lifecycle,sort_order,created_by,updated_by,created_at,updated_at)
            SELECT 'song',CONCAT('Audit – zátěžová skladba ',seq),CONCAT('audit-song-',seq),'active',seq+10,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
            FROM seq_1_to_36`).id;
        const newRehearsals = db(`INSERT INTO vz2_collections (kind,title,storage_slug,lifecycle,sort_order,created_by,updated_by,created_at,updated_at)
            SELECT 'rehearsal',CONCAT('Audit – zátěžová zkouška ',seq),CONCAT('audit-rehearsal-',seq),'active',seq+10,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
            FROM seq_1_to_50`).id;
        db(`UPDATE vz2_recordings SET collection_id=?+MOD(id-?,50) WHERE id>=?`, [newRehearsals, bulkRecordings.id, bulkRecordings.id]);
        db(`UPDATE vz2_rehearsal_plays p JOIN vz2_timestamps t ON t.id=p.start_timestamp_id
            JOIN vz2_recordings r ON r.id=p.source_recording_id
            JOIN vz2_collections s ON s.id=?+MOD(t.id,36) JOIN vz2_collections h ON h.id=r.collection_id
            SET p.song_collection_id=s.id, t.song_collection_id=s.id, p.song_title_snapshot=s.title,
                p.rehearsal_collection_id=h.id, p.rehearsal_title_snapshot=h.title WHERE r.id>=?`, [newSongs,bulkRecordings.id]);
        const largeMatrix = measure('matrix');
        assert.equal(largeMatrix.sql, smallMatrix.sql);
        const matrixJson = (await request(clients.admin, history + '?view=matrix')).buffer;
        await browserCheck.measureMatrix(browserArgs, { bytes:matrixJson.length, gzip:gzipSync(matrixJson).length,
            plays:JSON.parse(matrixJson).plays.length, smallSql:smallMatrix.sql, largeSql:largeMatrix.sql,
            smallServerMs:smallMatrix.ms, largeServerMs:largeMatrix.ms });
        check(true, 'large matrix with 2,520 counted fixture takes under realistic shared HTTP projection');
    }
    check(true, 'five list selects at both scales, scoped detail and HTTP payload measurement');
};
