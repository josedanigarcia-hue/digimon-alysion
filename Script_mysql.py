import getpass
import json
import os
import mysql.connector
from mysql.connector import Error


def normalize_optional_str(value):
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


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

            cursor.execute("SELECT id FROM sets WHERE set_code = 'BT-01'")
            set_id = cursor.fetchone()[0]
            print(f"Set BT-01 detectado con el ID: {set_id}")

            # 2. Leer el archivo JSON generado por Script_Cartas.py
            with open("alysion_bt01_listo_para_mysql.json", "r", encoding="utf-8") as file:
                cards = json.load(file)

            # 3. Upsert seguro por card_number (UNIQUE): nunca TRUNCATE ni DELETE.
            #    Conserva intactos los cards.id para no disparar ON DELETE CASCADE
            #    sobre deck_cards ni user_collections.
            upsert_query = """
                INSERT INTO cards (
                    card_number,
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
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s, %s, %s, %s, %s
                ) AS new_card
                ON DUPLICATE KEY UPDATE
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

            inserted_count = 0
            updated_count = 0
            unchanged_count = 0

            for c in cards:
                params = (
                    normalize_optional_str(c.get("card_number")),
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
                if cursor.rowcount == 1:
                    inserted_count += 1
                elif cursor.rowcount == 2:
                    updated_count += 1
                else:
                    unchanged_count += 1

            conexion.commit()
            print(
                f"¡Éxito! Procesadas {len(cards)} cartas: "
                f"{inserted_count} nuevas, {updated_count} actualizadas, {unchanged_count} sin cambios."
            )

            # 4. Validación post-carga de solo lectura
            cursor.execute(
                """
                SELECT
                    COUNT(*) AS total,
                    SUM(evolution_cost IS NOT NULL) AS con_evo_cost,
                    SUM(evolution_level IS NOT NULL) AS con_evo_level,
                    SUM(evolution_color IS NOT NULL) AS con_evo_color,
                    SUM(form IS NOT NULL) AS con_form,
                    SUM(attribute IS NOT NULL) AS con_attribute,
                    SUM(traits IS NOT NULL) AS con_traits
                FROM cards
                WHERE set_id = %s
                """,
                (set_id,),
            )
            stats = cursor.fetchone()
            print(
                "Validación BT-01 -> "
                f"total={stats[0]}, evo_cost={stats[1]}, evo_level={stats[2]}, "
                f"evo_color={stats[3]}, form={stats[4]}, attribute={stats[5]}, traits={stats[6]}"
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
