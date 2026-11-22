import getpass
import json
import os
from pathlib import Path
import mysql.connector
from mysql.connector import Error

from etl_images import (
    DEFAULT_STORAGE_ROOT,
    calculate_directory_size_bytes,
    format_bytes,
    normalize_variant_code,
)

SET_CODE = "BT-01"
INPUT_JSON = "alysion_bt01_listo_para_mysql.json"


def normalize_optional_str(value):
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


def normalize_is_alt_art(value, variant_code):
    if value is None:
        return 0 if variant_code == "NORMAL" else 1
    if isinstance(value, bool):
        return 1 if value else 0
    try:
        return 1 if int(value) != 0 else 0
    except (TypeError, ValueError):
        return 0 if variant_code == "NORMAL" else 1


def poblar_base_de_datos():
    conexion = None
    cursor = None
    try:
        db_host = os.getenv("ALYSION_DB_HOST", "localhost")
        db_name = os.getenv("ALYSION_DB_NAME", "alysion_tcg")
        db_user = os.getenv("ALYSION_DB_USER", "root")
        db_password = os.getenv("ALYSION_DB_PASSWORD")
        if db_password is None:
            db_password = getpass.getpass(
                f"Contraseña de MySQL para {db_user}@{db_host}/{db_name}: "
            )

        conexion = mysql.connector.connect(
            host=db_host,
            database=db_name,
            user=db_user,
            password=db_password,
        )

        if conexion.is_connected():
            cursor = conexion.cursor()

            # 1. Garantizar la existencia de la expansión BT-01 sin duplicar
            cursor.execute(
                """
                INSERT IGNORE INTO sets (set_code, name, release_date)
                VALUES ('BT-01', 'New Evolution', '2020-05-15')
                """
            )

            cursor.execute("SELECT id FROM sets WHERE set_code = %s", (SET_CODE,))
            set_id = cursor.fetchone()[0]
            print(f"Set {SET_CODE} detectado con el ID: {set_id}")

            # 2. Leer el archivo JSON generado por Script_Cartas.py
            with open(INPUT_JSON, "r", encoding="utf-8") as file:
                cards = json.load(file)

            # 3. Upsert seguro por clave única compuesta (card_number, variant_code):
            #    nunca TRUNCATE ni DELETE. Conserva intactos los cards.id de las cartas
            #    NORMAL existentes para no disparar ON DELETE CASCADE en deck_cards
            #    ni user_collections, e inserta limpiamente cualquier ALT_* / BOX_TOPPER.
            upsert_query = """
                INSERT INTO cards (
                    card_number,
                    variant_code,
                    variant_label,
                    is_alt_art,
                    set_id,
                    name,
                    color,
                    color2,
                    card_type,
                    rarity,
                    level,
                    play_cost,
                    dp,
                    evolution_cost,
                    evolution_level,
                    evolution_color,
                    form,
                    attribute,
                    traits,
                    effect,
                    inherited_effect,
                    image_url
                )
                VALUES (
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                ) AS new_card
                ON DUPLICATE KEY UPDATE
                    variant_label = new_card.variant_label,
                    is_alt_art = new_card.is_alt_art,
                    name = new_card.name,
                    color = new_card.color,
                    color2 = new_card.color2,
                    card_type = new_card.card_type,
                    rarity = new_card.rarity,
                    level = new_card.level,
                    play_cost = new_card.play_cost,
                    dp = new_card.dp,
                    evolution_cost = new_card.evolution_cost,
                    evolution_level = new_card.evolution_level,
                    evolution_color = new_card.evolution_color,
                    form = new_card.form,
                    attribute = new_card.attribute,
                    traits = new_card.traits,
                    effect = new_card.effect,
                    inherited_effect = new_card.inherited_effect,
                    image_url = new_card.image_url
            """

            base_inserted = 0
            base_updated = 0
            base_unchanged = 0
            alt_inserted = 0
            alt_updated = 0
            alt_unchanged = 0

            for c in cards:
                variant_code = normalize_variant_code(c.get("variant_code"))
                is_alt_art = normalize_is_alt_art(c.get("is_alt_art"), variant_code)
                variant_label = normalize_optional_str(c.get("variant_label"))

                params = (
                    normalize_optional_str(c.get("card_number")),
                    variant_code,
                    variant_label,
                    is_alt_art,
                    set_id,
                    normalize_optional_str(c.get("name")),
                    normalize_optional_str(c.get("color")),
                    normalize_optional_str(c.get("color2")),
                    normalize_optional_str(c.get("card_type")),
                    normalize_optional_str(c.get("rarity")),
                    c.get("level"),
                    c.get("play_cost"),
                    c.get("dp"),
                    c.get("evolution_cost"),
                    c.get("evolution_level"),
                    normalize_optional_str(c.get("evolution_color")),
                    normalize_optional_str(c.get("form")),
                    normalize_optional_str(c.get("attribute")),
                    normalize_optional_str(c.get("traits")),
                    normalize_optional_str(c.get("effect")),
                    normalize_optional_str(c.get("inherited_effect")),
                    normalize_optional_str(c.get("image_url")),
                )
                cursor.execute(upsert_query, params)

                # En MySQL ON DUPLICATE KEY UPDATE: 1 = insertada, 2 = actualizada, 0 = sin cambios
                if is_alt_art == 1:
                    if cursor.rowcount == 1:
                        alt_inserted += 1
                    elif cursor.rowcount == 2:
                        alt_updated += 1
                    else:
                        alt_unchanged += 1
                else:
                    if cursor.rowcount == 1:
                        base_inserted += 1
                    elif cursor.rowcount == 2:
                        base_updated += 1
                    else:
                        base_unchanged += 1

            conexion.commit()

            # 4. Validación post-carga de solo lectura + peso local en disco
            cursor.execute(
                """
                SELECT
                    COUNT(*) AS total,
                    SUM(is_alt_art = 0) AS total_base,
                    SUM(is_alt_art = 1) AS total_alt,
                    SUM(image_url LIKE '/images/cards/%') AS total_local_webp,
                    SUM(evolution_cost IS NOT NULL) AS con_evo_cost,
                    SUM(form IS NOT NULL) AS con_form
                FROM cards
                WHERE set_id = %s
                """,
                (set_id,),
            )
            stats = cursor.fetchone()
            storage_set_dir = Path(DEFAULT_STORAGE_ROOT) / SET_CODE
            folder_bytes = calculate_directory_size_bytes(storage_set_dir)

            print(f"\n¡Éxito! Procesadas {len(cards)} entradas del JSON para {SET_CODE}:")
            print(
                f"  - Cartas base (NORMAL): {base_updated} actualizadas, "
                f"{base_inserted} nuevas, {base_unchanged} sin cambios "
                f"(total en BD: {stats[1]})"
            )
            print(
                f"  - Alternate Arts / Variantes: {alt_inserted} nuevas, "
                f"{alt_updated} actualizadas, {alt_unchanged} sin cambios "
                f"(total en BD: {stats[2]})"
            )
            print(
                f"  - Imágenes .webp servidas localmente: {stats[3]} / {stats[0]} "
                f"(peso en '{storage_set_dir}': {format_bytes(folder_bytes)})"
            )
            print(
                f"  - Metadatos verificados -> total={stats[0]}, "
                f"evo_cost={stats[4]}, form={stats[5]}"
            )

    except Error as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        print(f"Error al conectar o actualizar MySQL: {e}")
    finally:
        if cursor is not None:
            cursor.close()
        if conexion is not None and conexion.is_connected():
            conexion.close()
            print("Conexión a MySQL cerrada.")


if __name__ == "__main__":
    poblar_base_de_datos()
