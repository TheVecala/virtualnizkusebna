'use strict';
const assert = require('node:assert/strict');

module.exports = async ({ base, clients, request, good, db, check, browser }) => {
    const rehearsal = await good('admin', { action: 'collection_create', kind: 'rehearsal', title: 'Zkouška říjen' });
    const song = await good('admin', { action: 'collection_create', kind: 'song', title: 'Nová píseň' });
    const saveDocument = async (collection, kind, title, body) => {
        const response = await request(clients.admin, 'php/ajax/vz2_content.php', {
            action: 'document_save', collection_id: collection.id, kind, document_id: null,
            current_revision: 0, title, body
        });
        assert.equal(response.status, 200, response.text);
    };
    await saveDocument(rehearsal, 'lyrics_chords', 'Poznámky', 'Domluvit tempo a druhou sloku.');
    await saveDocument(rehearsal, 'rehearsal_starts', 'Začátky skladeb', 'Ručně dopsaný přehled začátků.');
    await saveDocument(song, 'lyrics_chords', 'Text', 'Am  G\nText písně');
    const bar = (id, base, fill = 0, crash = false, special = null, detail = '') => ({
        id: id.toString(16).padStart(32, '0'), base, fill, crash, special, detail
    });
    await saveDocument(song, 'song_map', 'Mapa skladby', JSON.stringify({ schema_version: 1, sections: [
        { id: 'a'.repeat(32), name: 'Refrén', bars: [
            bar(1, 'hihat', 0, false, null, 'Hraj tiše.'), bar(2, 'ride', 2, false, null, '\u00a0'),
            bar(3, 'hihat', 0, true), bar(4, null, 4), bar(5, null, 0, false, 'unknown'),
            bar(6, null, 0, false, 'pause'), bar(7, null, 0, false, 'stop'),
            bar(8, 'ride', 0, true), bar(9, 'hihat', 3)
        ] },
        { id: 'b'.repeat(32), name: 'Bridge', bars: [bar(10, 'ride', 0, false, null, 'Hraj tiše.')] }
    ] }));

    const rehearsalRecording = 'test/overview-rehearsal-' + rehearsal.id;
    const secondRehearsalRecording = rehearsalRecording + '-second';
    const songRecording = 'test/overview-song-' + song.id;
    db("INSERT INTO vz2_recordings(collection_id,kind,title,storage_dir,summary,summary_created_by,summary_created_at,summary_updated_by,summary_updated_at,lifecycle,created_by,updated_by,created_at,updated_at) VALUES (?,'single','Skrytá nahrávka',?,'Zrychlit refrén.',1,UTC_TIMESTAMP(),1,UTC_TIMESTAMP(),'active',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsal.id, rehearsalRecording]);
    db("INSERT INTO vz2_recordings(collection_id,kind,title,storage_dir,lifecycle,created_by,updated_by,created_at,updated_at) VALUES (?,'single','Druhý pokus',?,'active',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsal.id, secondRehearsalRecording]);
    db("INSERT INTO vz2_recordings(collection_id,kind,title,storage_dir,lifecycle,created_by,updated_by,created_at,updated_at) VALUES (?,'single','Skrytý výstřižek',?,'active',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [song.id, songRecording]);
    const rehearsalRecordingId = Number(db('SELECT id FROM vz2_recordings WHERE storage_dir=?', [rehearsalRecording])[0].id);
    const secondRehearsalRecordingId = Number(db('SELECT id FROM vz2_recordings WHERE storage_dir=?', [secondRehearsalRecording])[0].id);
    const songRecordingId = Number(db('SELECT id FROM vz2_recordings WHERE storage_dir=?', [songRecording])[0].id);
    db("INSERT INTO vz2_audio_files(recording_id,title,original_name,relative_path,format,mime_type,byte_size,sha256,state,created_by,updated_by,created_at,updated_at) VALUES (?,'Zkouška ranní','zkouska.wav',?,'wav','audio/wav',0,?,'available',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())",
        [rehearsalRecordingId, rehearsalRecording + '/zkouska.wav', 'a'.repeat(64)]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,created_by,updated_by,created_at,updated_at) VALUES (?,'note',83000,'Bicí později.',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsalRecordingId]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,created_by,updated_by,created_at,updated_at) VALUES (?,'song_start',120000,'Nová píseň',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsalRecordingId]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,created_by,updated_by,created_at,updated_at) VALUES (?,'note',83000,'Jiný pokus.',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [secondRehearsalRecordingId]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,created_by,updated_by,created_at,updated_at) VALUES (?,'note',41000,'Zkusit nižší tón.',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [songRecordingId]);
    db('INSERT INTO vz2_rehearsal_plays(rehearsal_collection_id,song_collection_id,rehearsal_title_snapshot,song_title_snapshot,clip_recording_id,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())', [rehearsal.id,song.id,'Zkouška říjen','Nová píseň',songRecordingId]);
    db("UPDATE vz2_collections SET lifecycle='archived' WHERE id=?", [song.id]);
    const discussion = await request(clients.alice, 'php/ajax/vz2_content.php', { action: 'post_create', thread_id: Number(db('SELECT id FROM vz2_discussion_threads WHERE collection_id=?',[rehearsal.id])[0].id), body: 'Příště zkusit pomaleji.' });
    assert.equal(discussion.status, 200, discussion.text);

    const anonymous = await request(clients.anon, 'php/ajax/vz2_overview.php');
    check(anonymous.status === 401, 'overview data requires login');
    const invalid = await request({cookie:clients.admin.cookie.split('=')[0] + '=invalidsession'}, 'php/ajax/vz2_overview.php');
    check(invalid.status === 401 && !invalid.json().rehearsals, 'invalid session cannot read the overview');
    for (const role of ['admin','alice','guest']) {
        const result = await request(clients[role], 'php/ajax/vz2_overview.php');
        check(result.status === 200 && result.json().rehearsals.some(row => row.id === rehearsal.id), 'overview with session of ' + role);
    }
    const page = await request(clients.guest, 'prehled.php');
    check(page.status === 200 && page.text.includes('id="overview-generate"') && page.text.includes('id="overview-output" hidden')
        && page.text.includes('data-filter="rehearsal_notes"') && page.text.includes('data-filter="song_map_details"')
        && page.text.includes('id="overview-collection-filters"')
        && page.text.includes('js/vz2-overview-filter.js') && page.text.includes('js/vz2-overview.js')
        && !page.text.includes('Zrychlit refrén.'), 'standalone page waits for a click before displaying data');
    const embedded = await request(clients.guest, 'index.php?v=2&workspace=overview');
    check(embedded.status === 200 && embedded.text.includes('id="overview-tabs"') && !embedded.text.includes('id="overview-generate"'),
        'embedded overview renders both tabs without a generate button');
    const response = await request(clients.guest, 'php/ajax/vz2_overview.php');
    assert.equal(response.status, 200, response.text);
    const data = response.json();
    const foundRehearsal = data.rehearsals.find(item => item.id === rehearsal.id);
    const foundSong = data.songs.find(item => item.id === song.id);
    check(Boolean(foundRehearsal && foundSong), 'overview includes rehearsals and songs');
    check(foundRehearsal.entries.some(item => item.body === 'Domluvit tempo a druhou sloku.' && item.kind === 'lyrics_chords')
        && foundRehearsal.entries.some(item => item.body === 'Ručně dopsaný přehled začátků.')
        && foundRehearsal.entries.some(item => item.body === 'Zrychlit refrén.')
        && foundRehearsal.entries.some(item => item.body === 'Bicí později.' && item.time_ms === 83000
            && item.recording_id === rehearsalRecordingId && item.recording_name === 'Zkouška ranní.wav')
        && foundRehearsal.entries.some(item => item.body === 'Jiný pokus.' && item.time_ms === 83000
            && item.recording_id === secondRehearsalRecordingId && item.recording_name === 'Druhý pokus')
        && foundRehearsal.entries.some(item => item.body === 'Příště zkusit pomaleji.'),
        'overview joins current documents, summaries, markers and discussion');
    const songMap = foundSong.entries.find(item => item.type === 'map');
    check(foundSong.lifecycle === 'archived' && foundSong.entries.some(item => item.body.includes('Text písně'))
        && songMap.label === 'Tabelatura' && songMap.body === '10 taktů' && songMap.sections.length === 2
        && songMap.sections[0].name === 'Refrén' && songMap.sections[0].first_bar === 1
        && songMap.sections[0].bars.length === 9 && songMap.sections[0].bars[0].has_detail
        && songMap.sections[0].bars[1].base === 'ride' && songMap.sections[0].bars[1].unresolved_fill === 2
        && songMap.sections[1].name === 'Bridge' && songMap.sections[1].first_bar === 10
        && songMap.sections[1].bars.length === 1
        && foundSong.entries.some(item => item.body === 'Hraj tiše.')
        && foundSong.entries.findIndex(item => item.type === 'map_detail') > foundSong.entries.indexOf(songMap)
        && foundSong.entries.some(item => item.body === 'Zkusit nižší tón.' && item.recording_name === 'Skrytý výstřižek')
        && foundRehearsal.played_songs.some(item => item.id === song.id && item.count === 1),
        'overview includes archived song text, map notes, recording fallback and rehearsal song links');
    check(!response.text.includes('Skrytá nahrávka') && !response.text.includes(rehearsalRecording + '/zkouska.wav')
        && !response.text.includes('audio_files') && !response.text.includes('"url"'),
        'overview identifies marker sources without exposing audio files or media links');
    const deniedPost = await request(clients.guest, 'php/ajax/vz2_overview.php', { action: 'generate' });
    check(deniedPost.status === 405, 'overview endpoint is read only');
    if (browser) await require('./vz2_overview.browser')({ base, clients, db, check, rehearsal, rehearsalRecordingId });
    const takeId = Number(db("SELECT id FROM vz2_timestamps WHERE recording_id=? AND kind='song_start'", [rehearsalRecordingId])[0].id);
    db('UPDATE vz2_timestamps SET song_collection_id=? WHERE id=?', [song.id, takeId]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,paired_timestamp_id,created_by,updated_by,created_at,updated_at) VALUES (?,'song_end',180000,'Poznámka na konci',?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsalRecordingId, takeId]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,end_time_ms,body,note_text,passage_type,parent_timestamp_id,created_by,updated_by,created_at,updated_at) VALUES (?,'passage',130123,145456,'Refrén přehledu','Tichý nástup','chorus',?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsalRecordingId,takeId]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,created_by,updated_by,created_at,updated_at) VALUES (?,'passage',190000,'Otevřená pasáž přehledu',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsalRecordingId]);
    db("INSERT INTO vz2_timestamps(recording_id,kind,time_ms,body,created_by,updated_by,created_at,updated_at) VALUES (?,'song_end',200000,'↓',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())", [rehearsalRecordingId]);
    const normalized = (await request(clients.guest, 'php/ajax/vz2_overview.php')).json();
    const annotations = normalized.rehearsals.find(c => c.id === rehearsal.id).entries.filter(e => e.type === 'marker');
    const take = annotations.find(e => e.id === 't' + takeId), passage = annotations.find(e => e.label === 'Refrén přehledu');
    assert.deepEqual([take.kind,take.start_ms,take.end_ms,take.end_body], ['take',120000,180000,'Poznámka na konci']);
    assert.deepEqual([passage.start_ms,passage.end_ms,passage.parent_id,passage.song_id,passage.passage_type,passage.note_text], [130123,145456,take.id,song.id,'chorus','Tichý nástup']);
    assert.equal(annotations.find(e => e.label === 'Otevřená pasáž přehledu').end_ms, null);
    assert(annotations.some(e => e.kind === 'boundary' && e.start_ms === 200000));
    assert.equal(annotations.filter(e => e.kind === 'song_end').length, 0);
    check(true, 'overview uses shared intervals: paired take once, explicit passage end, parent/song, notes and incomplete boundaries');
    if (browser) await require('./vz2_overview_intervals.browser')({ base, clients, check });

};
