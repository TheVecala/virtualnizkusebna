-- A play keeps its identity when its source interval is replaced by a clip.
ALTER TABLE vz2_playlist_items
    ADD COLUMN item_kind ENUM('recording','play') NOT NULL DEFAULT 'recording',
    ADD COLUMN play_id INT UNSIGNED NULL,
    ADD COLUMN file_name_snapshot VARCHAR(500) NOT NULL DEFAULT '',
    ADD CONSTRAINT fk_vz2_playlist_item_play FOREIGN KEY (play_id)
        REFERENCES vz2_rehearsal_plays(id) ON DELETE SET NULL;
