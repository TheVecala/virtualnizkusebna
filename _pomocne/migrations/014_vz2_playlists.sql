-- Shared, named playlists. Source deletion retains an identifiable unavailable item.
CREATE TABLE IF NOT EXISTS vz2_playlists (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    created_by INT UNSIGNED NOT NULL,
    updated_by INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    CONSTRAINT fk_vz2_playlist_author FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_vz2_playlist_editor FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS vz2_playlist_items (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    playlist_id INT UNSIGNED NOT NULL,
    recording_id INT UNSIGNED NULL,
    title_snapshot VARCHAR(500) NOT NULL,
    source_snapshot VARCHAR(200) NOT NULL,
    position INT UNSIGNED NOT NULL,
    KEY idx_vz2_playlist_position (playlist_id, position),
    CONSTRAINT fk_vz2_playlist_item_list FOREIGN KEY (playlist_id) REFERENCES vz2_playlists(id) ON DELETE CASCADE,
    CONSTRAINT fk_vz2_playlist_item_recording FOREIGN KEY (recording_id) REFERENCES vz2_recordings(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
