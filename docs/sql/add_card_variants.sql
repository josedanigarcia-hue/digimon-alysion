-- Migración idempotente compatible con MySQL 8 estándar y Safe Updates de MySQL Workbench
-- Añade soporte de Alternate Arts / variantes en la tabla cards conservando intactos todos los cards.id.

-- 1) Añadir variant_code si no existe
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'variant_code'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN variant_code VARCHAR(32) NOT NULL DEFAULT ''NORMAL'' AFTER card_number',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2) Añadir variant_label si no existe
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'variant_label'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN variant_label VARCHAR(64) NULL AFTER variant_code',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3) Añadir is_alt_art si no existe
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'is_alt_art'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN is_alt_art TINYINT(1) NOT NULL DEFAULT 0 AFTER variant_label',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4) Normalizar valores vacíos si existieran (compatible con Safe Updates: id > 0)
UPDATE cards
SET variant_code = 'NORMAL', is_alt_art = 0
WHERE id > 0 AND (variant_code IS NULL OR variant_code = '');

-- 5) Localizar y eliminar dinámicamente cualquier índice UNIQUE antiguo solo sobre card_number
--    (nunca toca uq_cards_number_variant porque exige COUNT(*) = 1)
SET @old_unique_idx := (
    SELECT INDEX_NAME
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND NON_UNIQUE = 0
      AND INDEX_NAME <> 'PRIMARY'
    GROUP BY INDEX_NAME
    HAVING COUNT(*) = 1 AND MAX(COLUMN_NAME) = 'card_number'
    LIMIT 1
);
SET @sql := IF(
    @old_unique_idx IS NOT NULL,
    CONCAT('ALTER TABLE cards DROP INDEX `', @old_unique_idx, '`'),
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6) Crear UNIQUE compuesto (card_number, variant_code) si aún no existe
SET @idx_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND INDEX_NAME = 'uq_cards_number_variant'
);
SET @sql := IF(
    @idx_exists = 0,
    'ALTER TABLE cards ADD CONSTRAINT uq_cards_number_variant UNIQUE (card_number, variant_code)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 7) Crear índice simple idx_cards_card_number (card_number) para búsquedas rápidas por código
SET @idx_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND INDEX_NAME = 'idx_cards_card_number'
);
SET @sql := IF(
    @idx_exists = 0,
    'CREATE INDEX idx_cards_card_number ON cards (card_number)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
