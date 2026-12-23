-- Jednou pro společnou DB po 007. Starší Alfa tabulku nepotřebuje.
CREATE TABLE auth_devices (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    environment ENUM('alpha','beta') NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    csrf CHAR(64) NOT NULL,
    fingerprint CHAR(64) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    previous_hash CHAR(64) NULL UNIQUE,
    previous_until BIGINT UNSIGNED NOT NULL DEFAULT 0,
    expires_at BIGINT UNSIGNED NOT NULL,
    INDEX (expires_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin;
