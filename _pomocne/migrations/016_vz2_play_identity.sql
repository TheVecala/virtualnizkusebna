-- Trvalá identita zahrání. Ruční migrace 016 pro MariaDB po migraci 015.
-- Postup, brány a obnova jsou v seznam-zahrani-etapa-2.md.
-- Alfa i Beta musí být bez zápisů. Předem ověřte kontroly a obnovitelnou zálohu.

SET SESSION sql_mode = CONCAT_WS(',', NULLIF(@@SESSION.sql_mode, ''), 'STRICT_TRANS_TABLES', 'ERROR_FOR_DIVISION_BY_ZERO', 'NO_ENGINE_SUBSTITUTION');
SELECT DATABASE() AS migration_database, VERSION() AS mariadb_version;

-- Jeden ALTER. MariaDB provede implicitní COMMIT, proto je doplnění dat zvlášť.
-- Dosavadní FK, primární klíč a unikátní klíč výstřižku zůstávají.
ALTER TABLE vz2_rehearsal_plays
    MODIFY COLUMN song_collection_id INT UNSIGNED NULL,
    MODIFY COLUMN song_title_snapshot VARCHAR(200) NULL,
    DROP CONSTRAINT ck_vz2_play_source,
    DROP CONSTRAINT ck_vz2_play_interval_shape,
    ADD CONSTRAINT ck_vz2_play_source CHECK (
        start_timestamp_id IS NOT NULL OR clip_recording_id IS NOT NULL
    ),
    ADD CONSTRAINT ck_vz2_play_interval_shape CHECK (
        (source_recording_id IS NULL AND start_timestamp_id IS NULL AND end_timestamp_id IS NULL)
        OR (source_recording_id IS NOT NULL AND start_timestamp_id IS NOT NULL
            AND (end_timestamp_id IS NULL OR end_timestamp_id <> start_timestamp_id))
    ),
    ADD CONSTRAINT ck_vz2_play_song_snapshot CHECK (
        (song_collection_id IS NULL AND song_title_snapshot IS NULL)
        OR (song_collection_id IS NOT NULL AND song_title_snapshot IS NOT NULL)
    ),
    ADD UNIQUE KEY uq_vz2_play_start (start_timestamp_id),
    DROP INDEX uq_vz2_play_interval;

-- Po výpadku po ALTER lze samostatně zopakovat od START TRANSACTION.
-- Doplní pouze explicitní začátky ve zdrojích aktivních zkoušek bez řádku historie.
-- Unikátní klíč paired_timestamp_id zaručuje nejvýše jeden explicitní konec.
START TRANSACTION;

INSERT INTO vz2_rehearsal_plays (
    rehearsal_collection_id, song_collection_id, rehearsal_title_snapshot, song_title_snapshot,
    source_recording_id, start_timestamp_id, end_timestamp_id,
    created_by, updated_by, created_at, updated_at
)
SELECT h.id, s.id, h.title, s.title,
       r.id, st.id, et.id, st.created_by, st.updated_by, st.created_at, st.updated_at
FROM vz2_timestamps st
JOIN vz2_recordings r ON r.id=st.recording_id AND r.lifecycle='active'
JOIN vz2_collections h ON h.id=r.collection_id AND h.kind='rehearsal' AND h.lifecycle='active'
LEFT JOIN vz2_collections s ON s.id=st.song_collection_id AND s.kind='song'
LEFT JOIN vz2_timestamps et ON et.paired_timestamp_id=st.id AND et.kind='song_end'
    AND et.recording_id=r.id AND et.time_ms>st.time_ms
LEFT JOIN vz2_rehearsal_plays p ON p.start_timestamp_id=st.id
WHERE st.kind='song_start' AND p.id IS NULL
    AND (st.song_collection_id IS NULL OR s.id IS NOT NULL)
ORDER BY st.id;

SELECT ROW_COUNT() AS inserted_plays;
COMMIT;
