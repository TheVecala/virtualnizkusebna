'use strict';

const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function ({ clients, request, good, upload, wav, db, check, media }) {
    const historyUrl = 'php/ajax/vz2_history.php';
    const timestampUrl = 'php/ajax/vz2_timestamps.php';
    const tracksUrl = 'php/ajax/vz2.php';
    const playlistUrl = 'php/ajax/vz2_playlists.php';
    const bestUrl = 'php/ajax/vz2_best_takes.php';
    const fetch = async (url, body, status = 200, who = 'alice') => {
        const response = await request(clients[who], url, body);
        assert.equal(response.status, status, response.text);
        return response.json();
    };
    const collection = (kind, title) => good('admin', { action: 'collection_create', kind, title });
    const song = await collection('song', 'Trvalá skladba A');
    const otherSong = await collection('song', 'Trvalá skladba B');
    const rehearsal = await collection('rehearsal', 'Trvalá zkouška A');
    const otherRehearsal = await collection('rehearsal', 'Trvalá zkouška B');
    async function audio(target, name, kind = 'single') {
        const response = await upload('admin', target.id, name, kind, [name + '.wav'], [wav(10)]);
        assert.equal(response.status, 201, response.text);
        return response.json().id;
    }
    const source = await audio(rehearsal, 'origin');
    const mix = await audio(rehearsal, 'stopy', 'multitrack');
    const clip = await audio(song, 'klip');
    const replacement = await audio(song, 'náhradní');
    const direct = await audio(song, 'přímý');
    const byStart = start => db('SELECT * FROM vz2_rehearsal_plays WHERE start_timestamp_id=?', [start])[0];
    const byId = id => db('SELECT * FROM vz2_rehearsal_plays WHERE id=?', [id])[0];
    async function stamp(recording_id, fields, status = fields.id ? 200 : 201, who = 'alice') {
        const list = await fetch(timestampUrl + '?recording_id=' + recording_id);
        const row = list.entries.find(t => t.id === fields.id);
        return fetch(timestampUrl, { recording_id, timestamps_revision: list.timestamps_revision, revision: row?.revision, ...fields }, status, who);
    }
    async function take(recording, name, time_ms, song_collection_id = null, end_time_ms = null) {
        const list = await stamp(recording, { action: 'save_interval', kind: 'song_start', time_ms, end_time_ms, body: name, song_collection_id });
        return list.annotations.find(t => t.label === name).timestamp_id;
    }
    const start = await take(source, 'Pokus', 100);
    const id = byStart(start).id;
    assert.equal(byId(id).song_collection_id, null);
    assert.equal(byId(id).end_timestamp_id, null);
    const setRange = fields => stamp(source, { action: 'save_interval', kind: 'song_start', id: start, time_ms: 100, body: 'Pokus', ...fields });
    const matrix = () => fetch(historyUrl);
    const attach = (play, clip_recording_id, status = 200) => fetch(historyUrl, {
        action: 'update', id: play.id, revision: play.revision, song_collection_id: play.song_collection_id,
        rehearsal_collection_id: play.rehearsal_collection_id, clip_recording_id,
    }, status);
    const historyAction = (action, play, status = 200, who = 'alice') =>
        fetch(historyUrl, { action, id: play.id, revision: play.revision }, status, who);

    await setRange({ song_collection_id: song.id });
    await setRange({ time_ms: 125 });
    assert.equal(byId(id).song_collection_id, song.id);
    assert(!(await matrix()).plays.some(p => p.id === id));
    const unplayable = await fetch(playlistUrl + '?view=source&type=play&id=' + id);
    assert.equal(unplayable.recording.available, false);
    await fetch(playlistUrl, { action: 'create', title: 'Neuzavřený bez klipu', items: [{ play_id: id }] }, 422);
    await attach(byId(id), clip);
    assert.equal((await fetch(playlistUrl + '?view=source&type=play&id=' + id)).recording.playback_kind, 'clip');
    assert(!(await matrix()).plays.some(p => p.id === id));
    const playlist = (await fetch(playlistUrl, { action: 'create', title: 'Trvalý seznam',
        items: [{ play_id: id }, { recording_id: clip }] })).playlist;
    const savedItems = db('SELECT * FROM vz2_playlist_items WHERE playlist_id=? ORDER BY position', [playlist.id]);

    await attach(byId(id), replacement);
    await attach(byId(id), null);
    await setRange({ end_time_ms: 1200, time_ms: 150 });
    const end = byId(id).end_timestamp_id;
    assert(end);
    assert.equal(byStart(start).id, id);
    await setRange({ end_time_ms: 1300 });
    assert.equal(byId(id).end_timestamp_id, end);
    await stamp(source, { action: 'delete', id: end });
    assert.equal(byId(id).end_timestamp_id, null);
    await setRange({ end_time_ms: 1200 });
    await historyAction('delete', byId(id));
    assert.deepEqual([byId(id).id, byId(id).song_collection_id], [id, null]);
    await setRange({ song_collection_id: otherSong.id });
    assert.equal(byId(id).song_collection_id, otherSong.id);
    await setRange({ song_collection_id: song.id });
    assert.equal(byStart(start).id, id);
    check(true, 'lifecycle: opening, completing, editing times, deleting end, assigning and changing song all retain ID; open sources require a usable mono clip');

    const directFields = { action: 'create', song_collection_id: song.id, rehearsal_collection_id: rehearsal.id, clip_recording_id: direct };
    const clipOnlyId = (await fetch(historyUrl, directFields)).plays.find(p => p.clip_recording_id === direct).id;
    await attach(byId(clipOnlyId), null, 409);
    await attach(byId(id), direct, 409);
    await historyAction('delete', byId(clipOnlyId));
    await fetch(historyUrl, { ...directFields, rehearsal_collection_id: otherRehearsal.id }, 409);
    const reattached = (await fetch(historyUrl, directFields)).plays.find(p => p.clip_recording_id === direct);
    assert.equal(reattached.id, clipOnlyId);
    await attach(byId(id), clip);

    const otherStart = await take(source, 'Další pokus', 2000, song.id, 2500);
    const third = byStart(otherStart).id;
    const listUrl = bestUrl + '?song_id=' + song.id;
    const best = () => fetch(listUrl);
    const saveBest = (revision, play_ids, owner_id = null, status = 200) =>
        fetch(bestUrl, { action: 'save', song_id: song.id, revision, owner_id, play_ids }, status);
    let ranks = await best();
    await saveBest(ranks.revision, [clipOnlyId, id, third]);
    await saveBest(1, [id, third], ranks.viewer_id);
    const rankPositions = () => db('SELECT list_id,play_id,position FROM vz2_best_take_items WHERE play_id=? ORDER BY list_id', [id]);
    const positions = rankPositions();
    await setRange({ end_time_ms: null });
    ranks = await best();
    assert.deepEqual(ranks.play_ids, [clipOnlyId, third]);
    assert.deepEqual(ranks.lists.find(l => l.owner_id === ranks.viewer_id).play_ids, [third]);
    assert(!(await matrix()).plays.some(p => p.id === id));
    assert.equal((await fetch(tracksUrl + '?action=catalog')).recording_links.find(p => p.id === id), undefined);
    const overview = await fetch('php/ajax/vz2_overview.php');
    assert.equal(overview.rehearsals.find(r => r.id === rehearsal.id).played_songs.find(s => s.id === song.id).count, 2);
    await saveBest(ranks.revision, [id], null, 409);
    await saveBest(ranks.revision, [third, clipOnlyId]);
    await saveBest(ranks.lists.find(l => l.owner_id === ranks.viewer_id).revision, [third], ranks.viewer_id);
    assert.deepEqual(rankPositions(), positions);
    await setRange({ end_time_ms: 1200 });
    ranks = await best();
    assert.deepEqual(ranks.play_ids, [third, id, clipOnlyId]);
    assert.deepEqual(ranks.lists.find(l => l.owner_id === ranks.viewer_id).play_ids, [id, third]);
    await attach(byId(id), null);
    await setRange({ song_collection_id: otherSong.id });
    assert(!(await best()).play_ids.includes(id));
    assert.deepEqual((await fetch(bestUrl + '?song_id=' + otherSong.id)).play_ids, []);
    assert.deepEqual(rankPositions(), positions);
    await setRange({ song_collection_id: song.id });
    await attach(byId(id), clip);
    check(true, 'compatibility: matrix and overview exclude open plays, both rankings keep hidden positions through saves, and clip conflicts never merge IDs');

    const mixStart = await take(mix, 'Mix pokus', 230);
    const mixId = byStart(mixStart).id;
    const move = async (id, target, status = 200) => {
        const recording = db('SELECT revision FROM vz2_recordings WHERE id=?', [id])[0];
        return fetch(tracksUrl, { action: 'recording_move', id, revision: recording.revision, collection_id: target.id }, status, 'admin');
    };
    await move(mix, otherRehearsal);
    assert.equal(byId(mixId).rehearsal_collection_id, otherRehearsal.id);
    await move(mix, song, 409);
    await move(clip, otherSong, 409);
    assert.equal(byId(id).clip_recording_id, clip);
    await stamp(mix, { action: 'save_interval', kind: 'song_start', id: mixStart, body: 'Mix pokus', time_ms: 230, end_time_ms: 500, song_collection_id: song.id });
    assert((await matrix()).plays.some(p => p.id === mixId && p.source.kind === 'multitrack'));
    assert.equal((await fetch(playlistUrl + '?view=source&type=play&id=' + mixId)).recording.available, false);
    check(true, 'moves and multitrack: stable identity and old Matrix history survive moves, invalid cross-kind or cross-song moves fail and a one-track mix cannot supply playlists');

    const file = rec => db('SELECT * FROM vz2_audio_files WHERE recording_id=?', [rec])[0];
    const physical = rec => fs.existsSync(path.join(media, file(rec).relative_path));
    async function remove(action, type, id, status = 200, key = randomBytes(16).toString('hex')) {
        const table = type === 'collection' ? 'vz2_collections' : 'vz2_recordings';
        const row = db('SELECT revision,title FROM ' + table + ' WHERE id=?', [id])[0];
        return fetch(tracksUrl, { action, id, revision: row.revision, confirm: row.title, request_key: key }, status, 'admin');
    }
    const blockedKey = randomBytes(16).toString('hex');
    await remove('delete_collection', 'collection', rehearsal.id, 409, blockedKey);
    await remove('delete_recording', 'recording', source, 409);
    await remove('delete_recording', 'recording', mix, 409);
    await remove('delete_recording', 'recording', clip, 409);
    assert.equal(db('SELECT id FROM vz2_file_operations WHERE request_key=?', [blockedKey]).length, 0);
    assert([source, clip, mix].every(physical));
    await remove('remove_audio', 'recording', source);
    assert(!physical(source));
    assert.equal((await fetch(playlistUrl + '?view=source&type=play&id=' + id)).recording.playback_kind, 'clip');
    await remove('remove_audio', 'recording', clip);
    const unavailable = (await fetch(playlistUrl + '?id=' + playlist.id)).playlist;
    assert(unavailable.items.every(item => !item.available && item.file === null));
    assert.deepEqual(db('SELECT * FROM vz2_playlist_items WHERE playlist_id=? ORDER BY position', [playlist.id]), savedItems);
    assert.deepEqual(rankPositions(), positions);
    assert((await matrix()).plays.some(p => p.id === id));
    assert.equal((await request(clients.alice, 'php/ajax/vz2_files.php?type=audio&id=' + file(clip).id)).status, 410);
    check(true, 'remove_audio preserves matrix, playlist and ranking identities, serves a surviving clip and rejects server-deleted file URLs');

    const doomed = await take(source, 'Smazat celé', 4000, song.id, 5000);
    const doomedPlay = byStart(doomed);
    await attach(doomedPlay, replacement);
    const note = (await stamp(source, { action: 'create', kind: 'note', body: 'Ponechat poznámku', time_ms: 4200 })).entries.find(e => e.body === 'Ponechat poznámku');
    const passage = (await stamp(source, { action: 'save_interval', kind: 'passage', body: 'Podřízená',
        time_ms: 4350, end_time_ms: 4400, parent_timestamp_id: doomed })).annotations.find(e => e.label === 'Podřízená');
    await historyAction('delete_play', byId(doomedPlay.id), 409);
    assert(byId(doomedPlay.id));
    await stamp(source, { action: 'delete_interval', id: passage.timestamp_id });
    await historyAction('delete_play', byId(doomedPlay.id), 403, 'bob');
    await historyAction('delete_play', byId(doomedPlay.id));
    assert.equal(byId(doomedPlay.id), undefined);
    assert.deepEqual(db('SELECT id FROM vz2_timestamps WHERE id IN (?,?,?) ORDER BY id', [doomed, doomedPlay.end_timestamp_id, note.id]), [{ id: note.id }]);
    assert(physical(replacement));
    assert((await matrix()).unassigned_clips.some(c => c.id === replacement));
    await historyAction('delete_play', byId(id));
    assert.deepEqual(rankPositions(), []);
    assert.equal(db('SELECT play_id FROM vz2_playlist_items WHERE id=?', [savedItems[0].id])[0].play_id, null);
    assert.equal(db('SELECT recording_id FROM vz2_playlist_items WHERE id=?', [savedItems[1].id])[0].recording_id, clip);
    check(true, 'deleting a whole play removes both boundaries and rank links, retains notes, media and playlist snapshots; child passages and foreign owners block it');

    const reserved = await collection('rehearsal', 'Rozpracované mazání');
    const reservedSource = await audio(reserved, 'rezervovaná-nahrávka');
    const reservedFile = file(reservedSource);
    const reservedKey = randomBytes(16).toString('hex');
    db("UPDATE vz2_collections SET lifecycle='deleting' WHERE id=?", [reserved.id]);
    const operationId = db(`INSERT INTO vz2_file_operations(request_key,action,target_type,target_id,target_title,actor_id,environment,state,created_at,updated_at)
        VALUES (?,'delete_collection','collection',?,'Rozpracované mazání',1,'beta','failed',UTC_TIMESTAMP(),UTC_TIMESTAMP())`,
        [reservedKey, reserved.id]).id;
    db("INSERT INTO vz2_file_operation_items(operation_id,item_no,file_type,file_id,relative_path) VALUES (?,0,'audio',?,?)",
        [operationId, reservedFile.id, reservedFile.relative_path]);
    const reservedCandidates = { ...directFields, rehearsal_collection_id: reserved.id, clip_recording_id: replacement };
    await fetch(historyUrl, reservedCandidates, 409);
    await stamp(reservedSource, { action: 'create', kind: 'song_start', body: 'Pozdě', time_ms: 0 }, 409);
    assert(physical(reservedSource));
    db(`INSERT INTO vz2_rehearsal_plays(rehearsal_collection_id,song_collection_id,rehearsal_title_snapshot,song_title_snapshot,
        clip_recording_id,created_by,updated_by,created_at,updated_at) VALUES (?,?,'Historie','Skladba',?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())`,
        [reserved.id,song.id,replacement]);
    await fetch(tracksUrl, { action: 'retry', operation_id: operationId }, 409, 'admin');
    assert(physical(reservedSource));
    assert.equal(db('SELECT state FROM vz2_file_operation_items WHERE operation_id=?', [operationId])[0].state, 'pending');
    db('DELETE FROM vz2_rehearsal_plays WHERE rehearsal_collection_id=?', [reserved.id]);
    await fetch(tracksUrl, { action: 'retry', operation_id: operationId }, 200, 'admin');
    assert(!fs.existsSync(path.join(media, reservedFile.relative_path)));
    await fetch(tracksUrl, { action: 'retry', operation_id: operationId }, 200, 'admin');
    check(true, 'deletion reservation rejects new boundaries and clip-only history, and retry rechecks old links before removing a physical file');

    const contested = await collection('rehearsal', 'Souběžné přiřazení a mazání');
    const contestedSource = await audio(contested, 'zdroj-souběhu');
    const contestedPath = path.join(media, file(contestedSource).relative_path);
    const race = await Promise.all([
        request(clients.admin, tracksUrl, { action: 'delete_collection', id: contested.id, revision: 1,
            confirm: 'Souběžné přiřazení a mazání', request_key: randomBytes(16).toString('hex') }),
        request(clients.alice, historyUrl, { ...directFields, rehearsal_collection_id: contested.id, clip_recording_id: replacement }),
    ]);
    if (race[0].status === 200) {
        assert([404, 409].includes(race[1].status), race[1].text);
        assert(!fs.existsSync(contestedPath));
    } else {
        assert.equal(race[0].status, 409, race[0].text);
        assert.equal(race[1].status, 200, race[1].text);
        assert(fs.existsSync(contestedPath));
    }
    check(true, 'competing collection removal and history request cannot leave a linked play with newly deleted audio');

    const boundaryCollection = await collection('rehearsal', 'Skutečný vlastník značky');
    const boundarySource = await audio(boundaryCollection, 'skutečný-vlastník');
    const boundary = await take(boundarySource, 'Odkaz přes značku', 100);
    const boundaryPlay = byStart(boundary);
    // Reproduce an inconsistent old link whose nominal source is not the owner of the marker.
    db('UPDATE vz2_rehearsal_plays SET source_recording_id=?,rehearsal_collection_id=? WHERE id=?',
        [source,rehearsal.id,boundaryPlay.id]);
    await remove('delete_recording', 'recording', boundarySource, 409);
    await remove('delete_collection', 'collection', boundaryCollection.id, 409);
    assert(physical(boundarySource));
    check(true, 'an inconsistent old link still protects the actual owner of its boundary and all files in that collection');
};
