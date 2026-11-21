-- Migración idempotente compatible con MySQL 8 estándar (sin sintaxis exclusiva de MariaDB)
-- Añade metadatos de evolución, color secundario y características de Digimon TCG a la tabla cards
-- sin alterar ni eliminar registros existentes (conservando intactos cards.id, deck_cards y user_collections).

-- 1) color2
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'color2'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN color2 VARCHAR(32) NULL AFTER color',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2) evolution_cost
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'evolution_cost'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN evolution_cost INT NULL AFTER dp',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3) evolution_level
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'evolution_level'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN evolution_level INT NULL AFTER evolution_cost',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4) evolution_color
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'evolution_color'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN evolution_color VARCHAR(64) NULL AFTER evolution_level',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5) form
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'form'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN form VARCHAR(40) NULL AFTER evolution_color',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6) attribute
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'attribute'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN attribute VARCHAR(40) NULL AFTER form',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 7) traits
SET @col_exists := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cards'
      AND COLUMN_NAME = 'traits'
);
SET @sql := IF(
    @col_exists = 0,
    'ALTER TABLE cards ADD COLUMN traits VARCHAR(120) NULL AFTER attribute',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
