-- Kontroly před a po migraci 016. Skript pouze čte.
-- V Admineru vyberte 18810_VZ2 na správném hostingu a použijte účet pro čtení.
-- Stejný skript spusťte před i po, při odstavených zápisech. Odevzdejte výstupy
-- odděleně. Pokud se checked_database liší od očekávané, výstup nepoužijte.
-- Export nezahrnuje názvy skladeb nebo zvukových souborů v otevřené podobě.
-- Kontrolní součty exportujte do chráněného úložiště pro porovnání dle dokumentace.

SELECT DATABASE() AS checked_database, VERSION() AS mariadb_version,
       @@session.foreign_key_checks AS foreign_key_checks,
       @@session.check_constraint_checks AS check_constraint_checks,
       @@global.foreign_key_checks AS global_foreign_key_checks,
       @@global.check_constraint_checks AS global_check_constraint_checks,
       @@session.sql_mode AS session_sql_mode,
       @@global.sql_mode AS global_sql_mode,
       @@transaction_isolation AS transaction_isolation;

-- Fingerprint schématu. Před 016 jsou obě pole povinná, původní index
-- uq_vz2_play_interval existuje. Po DDL jsou obě nullable, existuje
-- uq_vz2_play_start a ck_vz2_play_song_snapshot. Smíšený stav vyžaduje rozbor.
SELECT COLUMN_NAME, IS_NULLABLE, COLUMN_TYPE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vz2_rehearsal_plays'
    AND COLUMN_NAME IN ('song_collection_id','song_title_snapshot')
ORDER BY COLUMN_NAME;

SELECT INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='vz2_rehearsal_plays'
    AND INDEX_NAME IN ('PRIMARY','uq_vz2_play_start','uq_vz2_play_interval','uq_vz2_play_clip')
ORDER BY INDEX_NAME, SEQ_IN_INDEX;

SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE
FROM information_schema.TABLE_CONSTRAINTS
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
    'vz2_rehearsal_plays','vz2_timestamps','vz2_recordings','vz2_audio_files','vz2_collections',
    'vz2_playlists','vz2_playlist_items','vz2_best_take_lists','vz2_best_take_items','vz2_best_take_song_orders'
)
ORDER BY TABLE_NAME, CONSTRAINT_TYPE, CONSTRAINT_NAME;

SELECT TABLE_NAME, ENGINE
FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
    'vz2_rehearsal_plays', 'vz2_timestamps', 'vz2_recordings', 'vz2_audio_files', 'vz2_collections',
    'vz2_file_operations', 'vz2_file_operation_items', 'vz2_playlists', 'vz2_playlist_items',
    'vz2_best_take_lists', 'vz2_best_take_items', 'vz2_best_take_song_orders'
)
ORDER BY TABLE_NAME;

SHOW CREATE TABLE vz2_rehearsal_plays;
SHOW CREATE TABLE vz2_timestamps;
SHOW CREATE TABLE vz2_recordings;
SHOW CREATE TABLE vz2_audio_files;
SHOW CREATE TABLE vz2_collections;
SHOW CREATE TABLE vz2_file_operations;
SHOW CREATE TABLE vz2_file_operation_items;
SHOW CREATE TABLE vz2_playlists;
SHOW CREATE TABLE vz2_playlist_items;
SHOW CREATE TABLE vz2_best_take_lists;
SHOW CREATE TABLE vz2_best_take_items;
SHOW CREATE TABLE vz2_best_take_song_orders;

START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;

SELECT 'collections' AS entity, COUNT(*) AS exact_rows FROM vz2_collections
UNION ALL SELECT 'recordings', COUNT(*) FROM vz2_recordings
UNION ALL SELECT 'audio_files', COUNT(*) FROM vz2_audio_files
UNION ALL SELECT 'timestamps', COUNT(*) FROM vz2_timestamps
UNION ALL SELECT 'rehearsal_plays', COUNT(*) FROM vz2_rehearsal_plays
UNION ALL SELECT 'playlists', COUNT(*) FROM vz2_playlists
UNION ALL SELECT 'playlist_items', COUNT(*) FROM vz2_playlist_items
UNION ALL SELECT 'best_take_lists', COUNT(*) FROM vz2_best_take_lists
UNION ALL SELECT 'best_take_items', COUNT(*) FROM vz2_best_take_items
UNION ALL SELECT 'best_take_song_orders', COUNT(*) FROM vz2_best_take_song_orders;

-- Očekávané: žádné duplicitní a vadné vazby následujících tří dotazů.
SELECT start_timestamp_id, COUNT(*) AS linked_plays
FROM vz2_rehearsal_plays
WHERE start_timestamp_id IS NOT NULL
GROUP BY start_timestamp_id
HAVING COUNT(*) > 1;

SELECT e.id AS invalid_pair_timestamp_id, e.paired_timestamp_id
FROM vz2_timestamps e
LEFT JOIN vz2_timestamps st ON st.id=e.paired_timestamp_id
WHERE e.paired_timestamp_id IS NOT NULL
    AND (e.kind<>'song_end' OR st.id IS NULL OR st.kind<>'song_start'
        OR st.recording_id<>e.recording_id OR st.time_ms>=e.time_ms)
ORDER BY e.id;

SELECT st.id AS start_with_invalid_song_id, st.song_collection_id
FROM vz2_timestamps st
LEFT JOIN vz2_collections s ON s.id=st.song_collection_id AND s.kind='song'
WHERE st.kind='song_start' AND st.song_collection_id IS NOT NULL AND s.id IS NULL
ORDER BY st.id;

-- Očekávané: žádný řádek. Platí také pro povolené tvary po migraci.
SELECT p.id AS play_with_invalid_links, p.start_timestamp_id, p.end_timestamp_id
FROM vz2_rehearsal_plays p
LEFT JOIN vz2_collections h ON h.id=p.rehearsal_collection_id AND h.kind='rehearsal'
LEFT JOIN vz2_collections s ON s.id=p.song_collection_id AND s.kind='song'
LEFT JOIN vz2_recordings r ON r.id=p.source_recording_id
LEFT JOIN vz2_recordings clip ON clip.id=p.clip_recording_id
LEFT JOIN vz2_collections ch ON ch.id=clip.collection_id AND ch.kind='song'
LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id
LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id
LEFT JOIN vz2_timestamps pair_end ON pair_end.paired_timestamp_id=st.id
WHERE h.id IS NULL
    OR (p.song_collection_id IS NOT NULL AND s.id IS NULL)
    OR ((p.song_collection_id IS NULL) <> (p.song_title_snapshot IS NULL))
    OR (p.source_recording_id IS NULL AND p.clip_recording_id IS NULL)
    OR (p.source_recording_id IS NULL AND (p.start_timestamp_id IS NOT NULL OR p.end_timestamp_id IS NOT NULL))
    OR (p.source_recording_id IS NOT NULL AND (
        r.id IS NULL OR r.collection_id<>h.id OR st.id IS NULL OR st.recording_id<>r.id
        OR st.kind<>'song_start' OR NOT (st.song_collection_id <=> p.song_collection_id)
        OR NOT (pair_end.id <=> p.end_timestamp_id)
    ))
    OR (p.end_timestamp_id IS NOT NULL AND (
        et.id IS NULL OR et.kind<>'song_end' OR et.recording_id<>st.recording_id
        OR NOT (et.paired_timestamp_id <=> st.id) OR et.time_ms<=st.time_ms
    ))
    OR (p.clip_recording_id IS NOT NULL AND (
        clip.id IS NULL OR ch.id IS NULL OR (p.song_collection_id IS NOT NULL AND ch.id<>p.song_collection_id)
    ))
ORDER BY p.id;

-- Inventář všech explicitních začátků. Výsledek nemusí být prázdný ani po migraci.
SELECT c.kind AS collection_kind, c.lifecycle AS collection_state,
       r.kind AS recording_kind, r.lifecycle AS recording_state,
       st.song_collection_id IS NOT NULL AS assigned,
       et.id IS NOT NULL AS complete, COUNT(*) AS timestamp_starts
FROM vz2_timestamps st
JOIN vz2_recordings r ON r.id=st.recording_id
JOIN vz2_collections c ON c.id=r.collection_id
LEFT JOIN vz2_timestamps et ON et.paired_timestamp_id=st.id AND et.kind='song_end'
    AND et.recording_id=r.id AND et.time_ms>st.time_ms
WHERE st.kind='song_start'
GROUP BY c.kind, c.lifecycle, r.kind, r.lifecycle, assigned, complete
ORDER BY c.kind, c.lifecycle, r.kind, r.lifecycle, assigned, complete;

-- Chybějící identity. Po migraci musí být tento výsledek prázdný.
-- Před migrací posuďte uzavřené přiřazené začátky, které přibudou do statistik.
SELECT r.kind AS recording_kind, st.song_collection_id IS NOT NULL AS assigned,
       et.id IS NOT NULL AS complete, COUNT(*) AS missing_plays
FROM vz2_timestamps st
JOIN vz2_recordings r ON r.id=st.recording_id AND r.lifecycle='active'
JOIN vz2_collections h ON h.id=r.collection_id AND h.kind='rehearsal' AND h.lifecycle='active'
LEFT JOIN vz2_timestamps et ON et.paired_timestamp_id=st.id AND et.kind='song_end'
    AND et.recording_id=r.id AND et.time_ms>st.time_ms
LEFT JOIN vz2_rehearsal_plays p ON p.start_timestamp_id=st.id
WHERE st.kind='song_start' AND p.id IS NULL
GROUP BY r.kind, assigned, complete
ORDER BY r.kind, assigned, complete;

-- Rozložení historie a dostupnosti pouze podle metadat SQL.
-- Tato kontrola nemůže ověřit fyzickou existenci ani přístupnost souboru.
WITH recording_audio AS (
    SELECT r.id, r.kind, r.lifecycle='active'
        AND (c.lifecycle='active' OR (c.kind='song' AND c.lifecycle='archived'))
        AND COALESCE(MAX(f.state='available'), 0)=1 AS catalog_audio
    FROM vz2_recordings r
    JOIN vz2_collections c ON c.id=r.collection_id
    LEFT JOIN vz2_audio_files f ON f.recording_id=r.id
    GROUP BY r.id, r.kind, r.lifecycle, c.kind, c.lifecycle
)
SELECT p.song_collection_id IS NOT NULL AS assigned,
       CASE WHEN p.start_timestamp_id IS NULL THEN 'clip-only'
            WHEN p.end_timestamp_id IS NULL THEN 'open' ELSE 'complete' END AS shape,
       src.kind AS source_kind, clip.kind AS clip_kind,
       COALESCE(src.catalog_audio, 0) AS source_audio_in_catalog,
       COALESCE(clip.catalog_audio, 0) AS clip_audio_in_catalog, COUNT(*) AS plays
FROM vz2_rehearsal_plays p
LEFT JOIN recording_audio src ON src.id=p.source_recording_id
LEFT JOIN recording_audio clip ON clip.id=p.clip_recording_id
GROUP BY assigned, shape, source_kind, clip_kind, source_audio_in_catalog, clip_audio_in_catalog
ORDER BY assigned, shape, source_kind, clip_kind, source_audio_in_catalog, clip_audio_in_catalog;

-- Výchozí význam statistik Matice a kandidátů Nejlepších zahrání.
SELECT rehearsal_collection_id, song_collection_id, COUNT(*) AS legacy_visible_plays
FROM vz2_rehearsal_plays
WHERE song_collection_id IS NOT NULL
    AND (end_timestamp_id IS NOT NULL OR (start_timestamp_id IS NULL AND clip_recording_id IS NOT NULL))
GROUP BY rehearsal_collection_id, song_collection_id
ORDER BY rehearsal_collection_id, song_collection_id;

-- Přerušené souborové operace. Mazání s historickou vazbou vyžaduje ruční rozbor.
SELECT op.id, op.action, op.target_type, op.target_id, op.state, item.state AS item_state,
       COUNT(item.item_no) AS operation_items
FROM vz2_file_operations op
LEFT JOIN vz2_file_operation_items item ON item.operation_id=op.id
WHERE op.state<>'completed'
GROUP BY op.id, op.action, op.target_type, op.target_id, op.state, item.state
ORDER BY op.id, item.state;

SELECT DISTINCT op.id AS blocked_operation_id, p.id AS blocking_play_id
FROM vz2_file_operations op
CROSS JOIN vz2_rehearsal_plays p
LEFT JOIN vz2_recordings sr ON sr.id=p.source_recording_id
LEFT JOIN vz2_recordings cr ON cr.id=p.clip_recording_id
LEFT JOIN vz2_timestamps st ON st.id=p.start_timestamp_id
LEFT JOIN vz2_timestamps et ON et.id=p.end_timestamp_id
LEFT JOIN vz2_recordings str ON str.id=st.recording_id
LEFT JOIN vz2_recordings etr ON etr.id=et.recording_id
WHERE op.state<>'completed' AND (
    (op.action='delete_recording' AND op.target_id IN (sr.id, cr.id, str.id, etr.id))
    OR (op.action='delete_collection' AND op.target_id IN (
        p.rehearsal_collection_id, p.song_collection_id,
        sr.collection_id, cr.collection_id, str.collection_id, etr.collection_id
    ))
)
ORDER BY blocked_operation_id, blocking_play_id;

-- NULL v odkazu uloženého typu je povolený výsledek dřívějšího odstranění.
SELECT item_kind, recording_id IS NOT NULL AS has_recording, play_id IS NOT NULL AS has_play,
       COUNT(*) AS playlist_items
FROM vz2_playlist_items
GROUP BY item_kind, has_recording, has_play
ORDER BY item_kind, has_recording, has_play;

-- Skryté uložené pozice jsou po nasazení povolené. Zahrání se vrátí po obnovení
-- přiřazení a úplnosti. Porovnejte pozice před migrací a po ní.
SELECT i.list_id, i.play_id, i.position,
       CASE WHEN NOT (l.song_collection_id <=> p.song_collection_id) THEN 'different_song_or_unassigned'
            ELSE 'open_interval' END AS hidden_reason
FROM vz2_best_take_items i
JOIN vz2_best_take_lists l ON l.id=i.list_id
JOIN vz2_rehearsal_plays p ON p.id=i.play_id
WHERE NOT (l.song_collection_id <=> p.song_collection_id)
    OR (p.start_timestamp_id IS NOT NULL AND p.end_timestamp_id IS NULL)
ORDER BY i.list_id, i.play_id;

-- Z každého předmigračního ID musí po migraci zůstat stejný otisk.
SELECT id, SHA2(JSON_ARRAY(rehearsal_collection_id, song_collection_id,
    rehearsal_title_snapshot, song_title_snapshot, source_recording_id, start_timestamp_id,
    end_timestamp_id, clip_recording_id, revision, created_by, updated_by, created_at, updated_at), 256)
    AS play_fingerprint
FROM vz2_rehearsal_plays
ORDER BY id;

SELECT id, SHA2(JSON_ARRAY(playlist_id, recording_id, play_id, item_kind, position,
    title_snapshot, source_snapshot, file_name_snapshot), 256) AS playlist_item_fingerprint
FROM vz2_playlist_items
ORDER BY id;

SELECT list_id, play_id, position
FROM vz2_best_take_items
ORDER BY list_id, play_id;

SELECT id, SHA2(JSON_ARRAY(recording_id, kind, time_ms, body, paired_timestamp_id,
    song_collection_id, parent_timestamp_id, end_time_ms, passage_type, note_text,
    revision, created_by, updated_by, created_at, updated_at), 256)
    AS timestamp_fingerprint
FROM vz2_timestamps
ORDER BY id;

SELECT id, SHA2(JSON_ARRAY(title, description, revision, created_by, updated_by,
    created_at, updated_at), 256) AS playlist_fingerprint
FROM vz2_playlists
ORDER BY id;

SELECT id, SHA2(JSON_ARRAY(recording_id, relative_path, state, byte_size, sha256,
    duration_ms, deleted_at), 256) AS audio_metadata_fingerprint
FROM vz2_audio_files
ORDER BY id;

ROLLBACK;
