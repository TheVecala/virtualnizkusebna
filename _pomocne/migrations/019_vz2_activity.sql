-- Once per shared database, before either new writer starts.
ALTER TABLE vz2_activity_log
 ADD COLUMN IF NOT EXISTS metadata_json TEXT NULL,
 ADD COLUMN IF NOT EXISTS batch_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD COLUMN IF NOT EXISTS processed_files INT UNSIGNED NULL;
ALTER TABLE vz2_file_operations
 ADD COLUMN IF NOT EXISTS batch_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL;
