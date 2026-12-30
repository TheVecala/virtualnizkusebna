-- Jednou pro společnou databázi Alfy a Bety. Mapy ani jejich revize se nemění.
CREATE TABLE IF NOT EXISTS vz2_beat_templates (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    body MEDIUMTEXT NOT NULL,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    created_by INT UNSIGNED NOT NULL,
    updated_by INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    UNIQUE KEY uq_vz2_beat_template_name (name),
    CONSTRAINT fk_vz2_beat_template_author FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_vz2_beat_template_editor FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
