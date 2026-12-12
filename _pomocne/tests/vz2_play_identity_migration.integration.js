'use strict';

const assert = require('node:assert/strict');

module.exports = ({ db, dbAction, check, restore }) => {
    for (const [id, kind, title] of [[901, 'song', 'Migration song'], [902, 'rehearsal', 'Migration rehearsal']]) {
        db('INSERT INTO vz2_collections(id,kind,title,storage_slug,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())',
            [id, kind, title, 'fixture-' + id]);
    }
    for (const [id, collection, kind] of [[901, 902, 'single'], [902, 902, 'multitrack'], [903, 901, 'single']]) {
        db("INSERT INTO vz2_recordings(id,collection_id,kind,title,storage_dir,lifecycle,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,'active',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())",
            [id, collection, kind, 'Source ' + id, 'fixture/r' + id]);
    }
    for (const [id, recording, kind, time, pair, song] of [
        [901, 901, 'song_start', 10, null, 901], [902, 901, 'song_end', 20, 901, null],
        [903, 901, 'song_start', 30, null, null], [904, 901, 'song_start', 40, null, 901],
        [905, 901, 'song_end', 50, 904, null], [906, 902, 'song_start', 60, null, null],
        [907, 903, 'song_start', 70, null, null], [908, 901, 'note', 80, null, null],
    ]) {
        db('INSERT INTO vz2_timestamps(id,recording_id,kind,time_ms,body,paired_timestamp_id,song_collection_id,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())',
            [id, recording, kind, time, kind, pair, song]);
    }
    const addPlay = (id, end, clip) => db(`INSERT INTO vz2_rehearsal_plays(id,rehearsal_collection_id,song_collection_id,rehearsal_title_snapshot,
        song_title_snapshot,source_recording_id,start_timestamp_id,end_timestamp_id,clip_recording_id,revision,created_by,updated_by,created_at,updated_at)
        VALUES (?,902,901,'Old rehearsal','Old title',901,901,?,?,7,1,1,'2026-01-01','2026-02-01')`, [id, end, clip]);
    addPlay(901, 902, 903);
    db("INSERT INTO vz2_playlists(id,title,description,created_by,updated_by,created_at,updated_at) VALUES (901,'Fixture','',1,1,UTC_TIMESTAMP(),UTC_TIMESTAMP())");
    db(`INSERT INTO vz2_playlist_items(id,playlist_id,recording_id,play_id,item_kind,title_snapshot,source_snapshot,position,file_name_snapshot)
        VALUES (901,901,NULL,901,'play','Snapshot','Rehearsal',1,'clip.wav'),
               (902,901,903,NULL,'recording','Legacy clip','Song',2,'clip.wav')`);
    db('INSERT INTO vz2_best_take_lists(id,song_collection_id,updated_by,updated_at) VALUES (901,901,1,UTC_TIMESTAMP())');
    db('INSERT INTO vz2_best_take_items(list_id,play_id,position) VALUES (901,901,3)');
    const play = db('SELECT * FROM vz2_rehearsal_plays WHERE id=901');
    const playlist = db('SELECT * FROM vz2_playlist_items ORDER BY id');
    const ranks = db('SELECT * FROM vz2_best_take_items ORDER BY list_id,position');
    const counted = `SELECT COUNT(*) AS n FROM vz2_rehearsal_plays
        WHERE song_collection_id IS NOT NULL AND (end_timestamp_id IS NOT NULL OR (start_timestamp_id IS NULL AND clip_recording_id IS NOT NULL))`;
    assert.equal(db(counted)[0].n, 1);
    restore?.(sql => {
        assert.match(sql(counted), /^n\s+2\s*$/);
        assert.match(sql('SELECT id,revision FROM vz2_rehearsal_plays WHERE id=901'), /901\s+7/);
        assert.match(sql('SELECT play_id,position FROM vz2_best_take_items WHERE list_id=901'), /901\s+3/);
        assert.match(sql('SELECT id,play_id,recording_id,position FROM vz2_playlist_items ORDER BY id'), /901\s+901\s+NULL\s+1\s+902\s+NULL\s+903\s+2/);
    });
    addPlay(902, 905, null);
    const rejected = dbAction('migrate_plays');
    // MariaDB may report the referencing FK when a table rebuild rejects a duplicate.
    assert([1062, 1834].includes(rejected.code), rejected.error);
    assert(db("SHOW INDEX FROM vz2_rehearsal_plays WHERE Key_name='uq_vz2_play_interval'").length);
    db('DELETE FROM vz2_rehearsal_plays WHERE id=902');

    assert.deepEqual(dbAction('migrate_plays'), { inserted: 3 });
    assert.deepEqual(db('SELECT * FROM vz2_rehearsal_plays WHERE id=901'), play);
    assert.deepEqual(db('SELECT * FROM vz2_playlist_items ORDER BY id'), playlist);
    assert.deepEqual(db('SELECT * FROM vz2_best_take_items ORDER BY list_id,position'), ranks);
    const additions = db('SELECT start_timestamp_id,end_timestamp_id,song_collection_id FROM vz2_rehearsal_plays WHERE id<>901 ORDER BY start_timestamp_id');
    assert.deepEqual(additions, [
        { start_timestamp_id: 903, end_timestamp_id: null, song_collection_id: null },
        { start_timestamp_id: 904, end_timestamp_id: 905, song_collection_id: 901 },
        { start_timestamp_id: 906, end_timestamp_id: null, song_collection_id: null },
    ]);
    assert.equal(db(counted)[0].n, 2);
    assert.deepEqual(dbAction('backfill_plays'), { inserted: 0 });
    assert.equal(db("SHOW INDEX FROM vz2_rehearsal_plays WHERE Key_name='uq_vz2_play_start'")[0].Non_unique, 0);
    check(true, 'migration 016: invalid legacy duplicate rejected, old rows and references untouched, three missing explicit starts filled exactly once');
};
