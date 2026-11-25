---
name: etl-digimon-set
description: Protocolo seguro para extraer nuevas expansiones, cartas exclusivas o alternate arts mediante Python (ETL) y cargarlas en MySQL (alysion_tcg) preservando la integridad referencial y evitando duplicados.
---

# Pipeline ETL — Ingesta de Nuevos Sets en `alysion_tcg`

Sigue este procedimiento cada vez que se incorpore una nueva expansión, cartas exclusivas de Digimon Alysion o variantes de arte alternativo.

## 1. Preparación y Seguridad
1. Verifica que no se exponen contraseñas de MySQL en scripts que vayan a subirse a Git (usa variables de entorno o un archivo `.env` incluido en `.gitignore`).
2. Nunca ejecutes `TRUNCATE`, `DROP` ni `DELETE` sobre `cards` o `sets` sin confirmación explícita del usuario.

## 2. Extracción (Extract)
- **Fuente oficial de Digimon Alysion (`digimoncard.io`):**
  - Endpoint paginado:
    `https://digimoncard.io/api/cards/database?alysion=1&page={page}&sort=card_number&sortdirection=asc`
  - `Script_Cartas.py` soporta CLI multi-set (`--all-sets`, `--set BD-01`, `--force`, `--skip-images`, `--output`) mapeando automáticamente los prefijos (`BT1/BD01/BD1 → BD-01`, `BD-02..04`, `SD-01..02`, `ST-01..06`, `P`) y avisando si aparecen prefijos nuevos sin mapear.
  - Mantener `User-Agent` de navegador y pausa respetuosa entre páginas para no saturar el servidor externo.
- **Respaldo intermedio:**
  - Guardar siempre un JSON multi-set limpio (`alysion_catalog_listo_para_mysql.json` con `sets` y `cards`) antes de tocar MySQL para auditar el mapeo.

## 3. Transformación y Mapeo (Transform)
Asegura la correspondencia exacta con las columnas de `cards`:
- `card_number` <- `card.get("card_number")` (clave única `UNIQUE`)
- `name` <- `card.get("name")`
- `color` <- `card.get("color")`
- `card_type` <- `card.get("type")`
- `rarity` <- `card.get("rarity")`
- `level` <- `card.get("level")` *(puede ser `None`)*
- `play_cost` <- `card.get("play_cost")` *(puede ser `None`)*
- `dp` <- `card.get("dp")` *(puede ser `None`)*
- `effect` <- `card.get("main_effect_without_rules") or card.get("main_effect")`
- `inherited_effect` <- `card.get("source_effect")`
- `image_url` <- `card.get("image_url")`

### Regla para Alternate Arts y Variantes
- La tabla `cards` usa clave única compuesta `uq_cards_number_variant (card_number, variant_code)` con columnas `variant_code` (`NORMAL`, `ALT_1`, `BOX_TOPPER`, etc.), `variant_label` e `is_alt_art`.
- Extraer automáticamente las variantes del set actual desde el array `alt_arts` de `digimoncard.io/api/cards/database`, con soporte opcional de `data/card_variants_overrides.json`.
- Usar `INSERT INTO cards (...) VALUES (...) AS new_card ON DUPLICATE KEY UPDATE ...` para actualizar cartas `NORMAL` existentes sin alterar sus `cards.id` ni disparar `ON DELETE CASCADE`.

## 4. Carga en MySQL (Load)
1. **Integridad referencial primero:** Insertar el set en `sets` con `INSERT IGNORE INTO sets (set_code, name, release_date) VALUES (%s, %s, %s)` y recuperar su `id` con `SELECT id FROM sets WHERE set_code = %s`.
2. **Upsert seguro:** Usar consultas parametrizadas (`%s`) con `ON DUPLICATE KEY UPDATE` sobre `(card_number, variant_code)` seguido de `conexion.commit()`.
3. **Cierre limpio:** Cerrar siempre `cursor` y `conexion` en un bloque `finally`.

## 5. Validación Post-Carga e Imágenes WebP
1. Informar cuántas cartas base y Alternate Arts se extrajeron al JSON y cuántas se insertaron/actualizaron en MySQL.
2. Verificar con una consulta de solo lectura el conteo por `set_id` (base, variantes e imágenes locales `/images/cards/%`).
3. **Imágenes locales (`.webp`):** `etl_images.py` descarga y optimiza a WebP (`<= 480px`, `quality=82`, escritura atómica) en `storage/cards/<set_code>/` (ignorado en Git) y almacena en MySQL la ruta relativa `/images/cards/<set_code>/<filename>.webp`.