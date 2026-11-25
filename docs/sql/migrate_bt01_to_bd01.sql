-- Migración idempotente compatible con MySQL 8 estándar y Safe Updates de MySQL Workbench
-- Migra limpiamente el set de pruebas antiguo 'BT-01' hacia el set oficial de lanzamiento 'BD-01'
-- conservando intactos todos los cards.id, deck_cards y user_collections (cero TRUNCATE/DELETE de cartas).

SET @bt01_id := (SELECT id FROM sets WHERE set_code = 'BT-01' LIMIT 1);
SET @bd01_id := (SELECT id FROM sets WHERE set_code = 'BD-01' LIMIT 1);

-- Caso 1: existe BT-01 y aún no existe BD-01 -> renombrar in-place preservando sets.id y cards.id
SET @sql := IF(
    @bt01_id IS NOT NULL AND @bd01_id IS NULL,
    'UPDATE sets SET set_code = ''BD-01'', name = ''New Evolution'', release_date = ''2026-11-25'' WHERE id = @bt01_id',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Recalcular IDs por si existían ambos sets simultáneamente
SET @bt01_id := (SELECT id FROM sets WHERE set_code = 'BT-01' LIMIT 1);
SET @bd01_id := (SELECT id FROM sets WHERE set_code = 'BD-01' LIMIT 1);

-- Caso 2: existían ambos -> reasignar todas las cartas de BT-01 a BD-01 (compatible con Safe Updates: id > 0)
SET @sql := IF(
    @bt01_id IS NOT NULL AND @bd01_id IS NOT NULL,
    'UPDATE cards SET set_id = @bd01_id WHERE id > 0 AND set_id = @bt01_id',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Actualizar rutas locales /images/cards/BT-01/... -> /images/cards/BD-01/... si ya existían
UPDATE cards
SET image_url = REPLACE(image_url, '/images/cards/BT-01/', '/images/cards/BD-01/')
WHERE id > 0 AND image_url LIKE '/images/cards/BT-01/%';

-- Eliminar la fila huérfana BT-01 solo si existían ambos sets y ya no tiene cartas referenciándola
SET @bt01_remaining_cards := (
    SELECT COUNT(*) FROM cards WHERE set_id = @bt01_id
);
SET @sql := IF(
    @bt01_id IS NOT NULL AND @bd01_id IS NOT NULL AND @bt01_remaining_cards = 0,
    'DELETE FROM sets WHERE id = @bt01_id',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Verificación de solo lectura
SELECT s.id, s.set_code, s.name, s.release_date, COUNT(c.id) AS total_cards
FROM sets s
LEFT JOIN cards c ON c.set_id = s.id
GROUP BY s.id, s.set_code, s.name, s.release_date
ORDER BY s.set_code;
