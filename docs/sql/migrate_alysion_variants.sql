-- Migración idempotente compatible con MySQL 8 estándar y Safe Updates de MySQL Workbench (Error 1175).
-- 1) Migra cualquier referencia existente de BOX_TOPPER% en user_collections y deck_cards a la carta NORMAL
--    del mismo card_number (sumando cantidades y respetando el tope de 999 en colección y 4 copias en mazos).
-- 2) Elimina de forma segura las filas BOX_TOPPER% en cards.
-- 3) Renombra filas legacy ALT_1 -> ALT_ART y ALT_2/ALT_3/... -> ALT_ART_2/ALT_ART_3/...
--    siempre que no exista ya el destino, evitando duplicados al re-ejecutar el ETL.

START TRANSACTION;

-- 1. Fusionar user_collections de cartas BOX_TOPPER% hacia la carta NORMAL del mismo card_number
INSERT INTO user_collections (user_id, card_id, quantity)
SELECT
    src.user_id,
    src.normal_card_id,
    src.merged_qty
FROM (
    SELECT
        uc.user_id,
        norm.id AS normal_card_id,
        LEAST(999, SUM(uc.quantity)) AS merged_qty
    FROM user_collections uc
    JOIN cards bt
        ON bt.id = uc.card_id
    JOIN cards norm
        ON norm.card_number = bt.card_number
       AND norm.variant_code = 'NORMAL'
    WHERE bt.variant_code = 'BOX_TOPPER'
       OR bt.variant_code LIKE 'BOX\_TOPPER\_%'
    GROUP BY uc.user_id, norm.id
) AS src
ON DUPLICATE KEY UPDATE
    quantity = LEAST(999, user_collections.quantity + src.merged_qty);

DELETE uc
FROM user_collections uc
JOIN cards bt
    ON bt.id = uc.card_id
WHERE uc.card_id > 0
  AND (bt.variant_code = 'BOX_TOPPER' OR bt.variant_code LIKE 'BOX\_TOPPER\_%');

-- 2. Fusionar deck_cards de cartas BOX_TOPPER% hacia NORMAL respetando el tope oficial de 4 copias por card_number
INSERT INTO deck_cards (deck_id, card_id, quantity)
SELECT
    src.deck_id,
    src.normal_card_id,
    src.add_qty
FROM (
    SELECT
        bt_agg.deck_id,
        bt_agg.normal_card_id,
        LEAST(
            4,
            bt_agg.bt_qty,
            GREATEST(0, 4 - COALESCE(other_agg.other_qty, 0))
        ) AS add_qty
    FROM (
        SELECT
            dc.deck_id,
            bt.card_number,
            norm.id AS normal_card_id,
            SUM(dc.quantity) AS bt_qty
        FROM deck_cards dc
        JOIN cards bt
            ON bt.id = dc.card_id
        JOIN cards norm
            ON norm.card_number = bt.card_number
           AND norm.variant_code = 'NORMAL'
        WHERE bt.variant_code = 'BOX_TOPPER'
           OR bt.variant_code LIKE 'BOX\_TOPPER\_%'
        GROUP BY dc.deck_id, bt.card_number, norm.id
    ) AS bt_agg
    LEFT JOIN (
        SELECT
            dc2.deck_id,
            c2.card_number,
            SUM(dc2.quantity) AS other_qty
        FROM deck_cards dc2
        JOIN cards c2
            ON c2.id = dc2.card_id
        WHERE NOT (c2.variant_code = 'BOX_TOPPER' OR c2.variant_code LIKE 'BOX\_TOPPER\_%')
        GROUP BY dc2.deck_id, c2.card_number
    ) AS other_agg
        ON other_agg.deck_id = bt_agg.deck_id
       AND other_agg.card_number = bt_agg.card_number
) AS src
WHERE src.add_qty > 0
ON DUPLICATE KEY UPDATE
    quantity = LEAST(4, deck_cards.quantity + src.add_qty);

DELETE dc
FROM deck_cards dc
JOIN cards bt
    ON bt.id = dc.card_id
WHERE dc.card_id > 0
  AND (bt.variant_code = 'BOX_TOPPER' OR bt.variant_code LIKE 'BOX\_TOPPER\_%');

-- 3. Eliminar filas BOX_TOPPER% de cards una vez migradas todas sus referencias
DELETE FROM cards
WHERE id > 0
  AND (variant_code = 'BOX_TOPPER' OR variant_code LIKE 'BOX\_TOPPER\_%');

-- 4. Renombrar filas legacy ALT_1 -> ALT_ART (sin colisionar si ALT_ART ya existe)
UPDATE cards c
LEFT JOIN (
    SELECT card_number
    FROM cards
    WHERE variant_code = 'ALT_ART'
) AS existing_dest
    ON existing_dest.card_number = c.card_number
SET
    c.variant_label = 'Alt-Art',
    c.variant_code = 'ALT_ART',
    c.is_alt_art = 1
WHERE c.id > 0
  AND c.variant_code = 'ALT_1'
  AND existing_dest.card_number IS NULL;

-- 5. Renombrar filas legacy ALT_2, ALT_3, ... -> ALT_ART_2, ALT_ART_3, ...
--    Nota: variant_label se asigna antes que variant_code porque MySQL evalúa SET de izquierda a derecha.
UPDATE cards c
LEFT JOIN (
    SELECT card_number, variant_code
    FROM cards
    WHERE variant_code LIKE 'ALT\_ART\_%'
) AS existing_dest
    ON existing_dest.card_number = c.card_number
   AND existing_dest.variant_code = CONCAT('ALT_ART_', SUBSTRING(c.variant_code, 5))
SET
    c.variant_label = CONCAT('Alt-Art ', SUBSTRING(c.variant_code, 5)),
    c.variant_code = CONCAT('ALT_ART_', SUBSTRING(c.variant_code, 5)),
    c.is_alt_art = 1
WHERE c.id > 0
  AND c.variant_code REGEXP '^ALT_[2-9][0-9]*$'
  AND existing_dest.card_number IS NULL;

COMMIT;
