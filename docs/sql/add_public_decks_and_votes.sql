-- Migración compatible con MySQL 8 estándar (sin sintaxis exclusiva de MariaDB)
-- y compatible con Safe Updates de MySQL Workbench (Error 1175).

-- 1) Añadir is_public a decks si aún no existe
SET @has_is_public := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'decks'
      AND COLUMN_NAME = 'is_public'
);
SET @sql := IF(
    @has_is_public = 0,
    'ALTER TABLE decks ADD COLUMN is_public TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2) Añadir share_code nullable temporalmente si aún no existe
SET @has_share_code := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'decks'
      AND COLUMN_NAME = 'share_code'
);
SET @sql := IF(
    @has_share_code = 0,
    'ALTER TABLE decks ADD COLUMN share_code VARCHAR(32) NULL',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3) Rellenar share_code único en todos los mazos existentes (compatible con Safe Updates: id > 0)
UPDATE decks
SET share_code = SUBSTRING(SHA2(CONCAT(id, '-', UUID(), '-', RAND()), 256), 1, 16)
WHERE id > 0 AND (share_code IS NULL OR share_code = '');

-- 4) Aplicar NOT NULL sobre share_code
ALTER TABLE decks
    MODIFY COLUMN share_code VARCHAR(32) NOT NULL;

-- 5) Crear índice UNIQUE en share_code si aún no existe
SET @has_uq_share_code := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'decks'
      AND INDEX_NAME = 'uq_decks_share_code'
);
SET @sql := IF(
    @has_uq_share_code = 0,
    'ALTER TABLE decks ADD CONSTRAINT uq_decks_share_code UNIQUE (share_code)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6) Crear índice compuesto (is_public, updated_at) para acelerar listados públicos
SET @has_idx_public_updated := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'decks'
      AND INDEX_NAME = 'idx_decks_public_updated'
);
SET @sql := IF(
    @has_idx_public_updated = 0,
    'CREATE INDEX idx_decks_public_updated ON decks (is_public, updated_at)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 7) Crear tabla deck_votes con PK compuesta (user_id, deck_id) y borrado en cascada
CREATE TABLE IF NOT EXISTS deck_votes (
    user_id INT NOT NULL,
    deck_id INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, deck_id),
    INDEX idx_deck_votes_deck_id (deck_id),
    CONSTRAINT fk_deck_votes_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_deck_votes_deck
        FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE
);
