CREATE TABLE IF NOT EXISTS vz2_best_take_song_orders (
    user_id INT UNSIGNED NOT NULL,
    song_ids JSON NOT NULL,
    revision INT UNSIGNED NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_vz2_best_song_order_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT ck_vz2_best_song_order_array CHECK (JSON_TYPE(song_ids) = 'ARRAY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
