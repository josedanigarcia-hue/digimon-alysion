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
- **Fuente base (`digimoncard.io`):**
  - Endpoint paginado:
    `https://digimoncard.io/api/cards/database?page={page}&series=Digimon+Card+Game&setname={SET_ENCODED}&sort=card_number&sortdirection=asc`
  - Iterar incrementando `page` desde `1` hasta recibir `"data": []`.
  - Mantener `User-Agent` de navegador y `time.sleep(1)` entre peticiones para no saturar el servidor externo.
- **Fuentes futuras (cartas exclusivas de Alysion):**
  - Guardar siempre un respaldo intermedio en JSON limpio (`alysion_<set_code>.json`) antes de tocar MySQL para poder auditar el mapeo.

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

### Regla para Alternate Arts (cuando se habiliten)
- Antes de insertar variantes que compartan `card_number`, comprobar en `docs/GDD.md` y en MySQL si ya existen las columnas `is_alt_art` y `base_card_id` (o el sufijo de código acordado, ej. `BT1-001_P1`), para no colisionar con la restricción `UNIQUE` de `card_number`.

## 4. Carga en MySQL (Load)
1. **Integridad referencial primero:** Insertar el set en `sets` con `INSERT IGNORE INTO sets (set_code, name, release_date) VALUES (%s, %s, %s)` y recuperar su `id` con `SELECT id FROM sets WHERE set_code = %s`.
2. **Inserción segura y masiva:** Usar consultas parametrizadas (`%s`) con `INSERT IGNORE INTO cards (...)` y `cursor.executemany(...)` seguido de `conexion.commit()`.
3. **Cierre limpio:** Cerrar siempre `cursor` y `conexion` en un bloque `finally`.

## 5. Validación Post-Carga
1. Informar cuántas cartas se extrajeron al JSON y cuántas filas nuevas (`cursor.rowcount`) se insertaron en MySQL.
2. Verificar con una consulta de solo lectura el conteo por `set_id` y comprobar si algún campo obligatorio (`name`, `color`, `card_type`, `rarity`) llegó vacío.
3. **Nota sobre imágenes:** Mantener las URLs externas en desarrollo local. Solo descargar los `.webp` a almacenamiento propio cuando el usuario inicie la fase `chore/self-hosted-images` del GDD.