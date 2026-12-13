import argparse
import getpass
import json
import os
from pathlib import Path
import mysql.connector
from mysql.connector import Error

from etl_images import (
    DEFAULT_STORAGE_ROOT,
    DEFAULT_THUMBS_ROOT,
    calculate_directory_size_bytes,
    count_webp_files,
    format_bytes,
    normalize_variant_code,
)

DEFAULT_INPUT_JSON = "alysion_catalog_listo_para_mysql.json"
LEGACY_DEFAULT_SET = {
    "set_code": "BD-01",
    "name": "New Evolution",
    "release_date": "2026-11-25",
}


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


def load_catalog_payload(json_path):
    """
    Lee el JSON multi-set generado por Script_Cartas.py ({ "sets": [...], "cards": [...] }).
    Mantiene retrocompatibilidad si se pasa una lista plana antigua de cartas.
    """
    with open(json_path, "r", encoding="utf-8") as file:
        payload = json.load(file)

    if isinstance(payload, dict) and isinstance(payload.get("cards"), list):
        sets_list = payload.get("sets") or []
        cards_list = payload["cards"]
        return sets_list, cards_list

    if isinstance(payload, list):
        cards_list = []
        for card in payload:
            copy = dict(card)
            copy.setdefault("set_code", LEGACY_DEFAULT_SET["set_code"])
            cards_list.append(copy)
        return [LEGACY_DEFAULT_SET], cards_list

    raise ValueError(f"Formato JSON no reconocido en '{json_path}'.")


def parse_args():
    parser = argparse.ArgumentParser(
        description="Carga multi-set segura (UPSERT) de sets y cartas de Digimon Alysion en MySQL."
    )
    parser.add_argument(
        "--input",
        default=DEFAULT_INPUT_JSON,
        help=f"Ruta al JSON generado por Script_Cartas.py (por defecto: '{DEFAULT_INPUT_JSON}').",
    )
    return parser.parse_args()


def poblar_base_de_datos(input_json=DEFAULT_INPUT_JSON):
    conexion = None
    cursor = None
    try:
        sets_to_sync, cards = load_catalog_payload(input_json)
        if not cards:
            print(f"No hay cartas que cargar en '{input_json}'.")
            return

        # Garantiza que todo set_code referenciado en cards exista en sets_to_sync
        sets_by_code = {}
        for s in sets_to_sync:
            code = normalize_optional_str(s.get("set_code"))
            if code:
                sets_by_code[code.upper()] = {
                    "set_code": code.upper(),
                    "name": normalize_optional_str(s.get("name")) or code.upper(),
                    "release_date": normalize_optional_str(s.get("release_date")),
                }

        for c in cards:
            code = normalize_optional_str(c.get("set_code"))
            if code and code.upper() not in sets_by_code:
                sets_by_code[code.upper()] = {
                    "set_code": code.upper(),
                    "name": code.upper(),
                    "release_date": None,
                }

        db_host = os.getenv("ALYSION_DB_HOST", "localhost")
        db_name = os.getenv("ALYSION_DB_NAME", "alysion_tcg")
        db_user = os.getenv("ALYSION_DB_USER", "root")
        db_password = os.getenv("ALYSION_DB_PASSWORD", "Hh5478677")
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

            # 1. Upsert automático de expansiones en `sets` (nunca TRUNCATE ni DELETE)
            upsert_set_query = """
                INSERT INTO sets (set_code, name, release_date)
                VALUES (%s, %s, %s) AS new_set
                ON DUPLICATE KEY UPDATE
                    name = new_set.name,
                    release_date = COALESCE(new_set.release_date, sets.release_date)
            """

            set_ids_by_code = {}
            for code, meta in sets_by_code.items():
                cursor.execute(
                    upsert_set_query,
                    (meta["set_code"], meta["name"], meta["release_date"]),
                )
                cursor.execute(
                    "SELECT id FROM sets WHERE set_code = %s",
                    (meta["set_code"],),
                )
                set_ids_by_code[code] = cursor.fetchone()[0]

            print(f"Sets sincronizados en MySQL: {len(set_ids_by_code)} ({', '.join(set_ids_by_code.keys())})")

            # 2. Upsert seguro por clave única compuesta (card_number, variant_code):
            #    conserva intactos los cards.id existentes para no disparar ON DELETE CASCADE
            #    sobre deck_cards ni user_collections.
            upsert_card_query = """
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
                    set_id = new_card.set_id,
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
                set_code = (normalize_optional_str(c.get("set_code")) or LEGACY_DEFAULT_SET["set_code"]).upper()
                set_id = set_ids_by_code[set_code]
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
                    normalize_optional_str(c.get("rarity")) or "unknown",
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
                cursor.execute(upsert_card_query, params)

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

            print(f"\n¡Éxito! Procesadas {len(cards)} entradas desde '{input_json}':")
            print(
                f"  - Cartas base (NORMAL): {base_inserted} nuevas, "
                f"{base_updated} actualizadas, {base_unchanged} sin cambios"
            )
            print(
                f"  - Alternate Arts / Variantes: {alt_inserted} nuevas, "
                f"{alt_updated} actualizadas, {alt_unchanged} sin cambios"
            )

            # 3. Validación post-carga de solo lectura agrupada por expansión y las 6 variantes de Alysion
            #    (aislada tras el commit para que un fallo al imprimir nunca revierta la carga)
            try:
                cursor.execute(
                    """
                    SELECT
                        s.set_code,
                        s.name,
                        COUNT(c.id) AS total,
                        SUM(c.variant_code = 'NORMAL') AS cnt_normal,
                        SUM(c.variant_code = 'SHINY' OR (c.variant_code LIKE 'SHINY\\_%' AND c.variant_code NOT LIKE 'SHINY\\_PLUS%')) AS cnt_shiny,
                        SUM(c.variant_code = 'SHINY_PLUS' OR c.variant_code LIKE 'SHINY\\_PLUS\\_%') AS cnt_shiny_plus,
                        SUM(c.variant_code = 'ALT_ART' OR c.variant_code LIKE 'ALT\\_ART\\_%' OR c.variant_code LIKE 'ALT\\_%') AS cnt_alt_art,
                        SUM(c.variant_code = 'DELUXE_ALT_ART' OR c.variant_code LIKE 'DELUXE\\_ALT\\_ART\\_%') AS cnt_deluxe,
                        SUM(c.variant_code = 'PREMIUM_ALT_ART' OR c.variant_code LIKE 'PREMIUM\\_ALT\\_ART\\_%') AS cnt_premium,
                        SUM(c.image_url LIKE %s) AS total_local_webp
                    FROM sets s
                    LEFT JOIN cards c ON c.set_id = s.id
                    GROUP BY s.id, s.set_code, s.name
                    ORDER BY s.set_code
                    """,
                    ("/images/cards/%",),
                )
                per_set_rows = cursor.fetchall()

                total_db_cards = 0
                total_db_local = 0
                total_hd_files = 0
                total_thumb_files = 0
                total_hd_bytes = 0
                total_thumb_bytes = 0
                category_totals = {
                    "NORMAL": 0,
                    "SHINY": 0,
                    "SHINY_PLUS": 0,
                    "ALT_ART": 0,
                    "DELUXE_ALT_ART": 0,
                    "PREMIUM_ALT_ART": 0,
                }

                print("\nResumen por expansión y variantes de Digimon Alysion en MySQL:")
                for (
                    set_code,
                    set_name,
                    total,
                    normal_cnt,
                    shiny_cnt,
                    shiny_plus_cnt,
                    alt_art_cnt,
                    deluxe_cnt,
                    premium_cnt,
                    local_cnt,
                ) in per_set_rows:
                    total_val = int(total or 0)
                    n_val = int(normal_cnt or 0)
                    s_val = int(shiny_cnt or 0)
                    sp_val = int(shiny_plus_cnt or 0)
                    aa_val = int(alt_art_cnt or 0)
                    da_val = int(deluxe_cnt or 0)
                    pa_val = int(premium_cnt or 0)
                    local_val = int(local_cnt or 0)

                    total_db_cards += total_val
                    total_db_local += local_val
                    category_totals["NORMAL"] += n_val
                    category_totals["SHINY"] += s_val
                    category_totals["SHINY_PLUS"] += sp_val
                    category_totals["ALT_ART"] += aa_val
                    category_totals["DELUXE_ALT_ART"] += da_val
                    category_totals["PREMIUM_ALT_ART"] += pa_val

                    hd_dir = Path(DEFAULT_STORAGE_ROOT) / str(set_code)
                    thumb_dir = Path(DEFAULT_THUMBS_ROOT) / str(set_code)
                    hd_count = count_webp_files(hd_dir)
                    thumb_count = count_webp_files(thumb_dir)
                    hd_bytes = calculate_directory_size_bytes(hd_dir)
                    thumb_bytes = calculate_directory_size_bytes(thumb_dir)

                    total_hd_files += hd_count
                    total_thumb_files += thumb_count
                    total_hd_bytes += hd_bytes
                    total_thumb_bytes += thumb_bytes

                    print(
                        f"  - {str(set_code):<6} ({str(set_name or ''):<18}): total={total_val:3d} "
                        f"[N={n_val:3d}, SH={s_val:2d}, SH+={sp_val:2d}, AA={aa_val:2d}, DAA={da_val:2d}, PAA={pa_val:2d}] | "
                        f"HD={hd_count:3d}/{total_val:3d} ({format_bytes(hd_bytes)}), "
                        f"Thumbs={thumb_count:3d}/{total_val:3d} ({format_bytes(thumb_bytes)})"
                    )

                print(
                    "\nTotales por categoría -> "
                    f"NORMAL={category_totals['NORMAL']}, "
                    f"SHINY={category_totals['SHINY']}, "
                    f"SHINY_PLUS={category_totals['SHINY_PLUS']}, "
                    f"ALT_ART={category_totals['ALT_ART']}, "
                    f"DELUXE_ALT_ART={category_totals['DELUXE_ALT_ART']}, "
                    f"PREMIUM_ALT_ART={category_totals['PREMIUM_ALT_ART']}"
                )
                print(
                    f"Totales en BD/Disco -> {total_db_cards} cartas ({total_db_local} con ruta local) | "
                    f"HD: {total_hd_files} archivos ({format_bytes(total_hd_bytes)}) | "
                    f"Thumbs: {total_thumb_files} archivos ({format_bytes(total_thumb_bytes)})"
                )
            except Exception as summary_err:
                print(
                    f"\n[AVISO] Los datos se guardaron correctamente (commit completado), "
                    f"pero falló el resumen post-carga: {summary_err}"
                )

    except (Error, ValueError, OSError) as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        print(f"Error al procesar o actualizar MySQL: {e}")
    finally:
        if cursor is not None:
            cursor.close()
        if conexion is not None and conexion.is_connected():
            conexion.close()
            print("Conexión a MySQL cerrada.")


if __name__ == "__main__":
    cli_args = parse_args()
    poblar_base_de_datos(cli_args.input)
