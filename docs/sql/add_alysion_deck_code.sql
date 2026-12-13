-- Migración idempotente compatible con MySQL 8 estándar (sin sintaxis exclusiva de MariaDB)
-- Añade la columna opcional alysion_deck_code (código oficial de 9 dígitos de Digimon Alysion) a la tabla decks.

SET @has_alysion_deck_code := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'decks'
      AND COLUMN_NAME = 'alysion_deck_code'
);

SET @sql := IF(
    @has_alysion_deck_code = 0,
    'ALTER TABLE decks ADD COLUMN alysion_deck_code VARCHAR(16) NULL',
    'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
