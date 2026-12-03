-- Shared song rankings. A NULL owner identifies the shared list.
CREATE TABLE IF NOT EXISTS vz2_best_take_lists (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    song_collection_id INT UNSIGNED NOT NULL,
    owner_user_id INT UNSIGNED NULL,
    owner_key INT UNSIGNED AS (COALESCE(owner_user_id, 0)) STORED,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    updated_by INT UNSIGNED NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_vz2_best_take_owner (song_collection_id, owner_key),
    CONSTRAINT fk_vz2_best_take_song FOREIGN KEY (song_collection_id) REFERENCES vz2_collections (id) ON DELETE CASCADE,
    CONSTRAINT fk_vz2_best_take_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_vz2_best_take_editor FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vz2_best_take_items (
    list_id INT UNSIGNED NOT NULL,
    play_id INT UNSIGNED NOT NULL,
    position INT UNSIGNED NOT NULL,
    PRIMARY KEY (list_id, play_id),
    UNIQUE KEY uq_vz2_best_take_position (list_id, position),
    CONSTRAINT fk_vz2_best_take_list FOREIGN KEY (list_id) REFERENCES vz2_best_take_lists (id) ON DELETE CASCADE,
    CONSTRAINT fk_vz2_best_take_play FOREIGN KEY (play_id) REFERENCES vz2_rehearsal_plays (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
