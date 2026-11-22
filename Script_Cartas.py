import argparse
import json
from pathlib import Path
import re
import time
import requests

from etl_images import (
    DEFAULT_STORAGE_ROOT,
    format_bytes,
    normalize_variant_code,
    process_card_images,
)

SET_CODE = "BT-01"
SET_API_NAME = "BT-01: Booster New Evolution"
OUTPUT_FILENAME = "alysion_bt01_listo_para_mysql.json"
OVERRIDES_PATH = Path(__file__).resolve().parent / "data" / "card_variants_overrides.json"

INHERITED_PREFIX_RE = re.compile(r"^\s*inherited\s+effect\s*:?\s*", re.IGNORECASE)
SECURITY_PREFIX_RE = re.compile(r"^\s*security\s+effect\s*:?\s*", re.IGNORECASE)
SPLIT_SECONDARY_BLOCK_RE = re.compile(
    r"(?:\r?\n)+\s*(inherited|security)\s+effect\s*:?\s*",
    re.IGNORECASE,
)


def clean_str(value, max_len=None):
    """Normaliza cadenas vacías o espacios a None y aplica longitud máxima opcional."""
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    if max_len is not None and len(text) > max_len:
        return text[:max_len]
    return text


def clean_int(value):
    """Convierte valores numéricos válidos a int; devuelve None si viene vacío o inválido."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    text = str(value).strip()
    if not text:
        return None
    try:
        return int(text)
    except ValueError:
        return None


def join_slash(values, max_len=None):
    """Une múltiples valores (strings, cadenas con '/' o listas) separados por '/' sin duplicados."""
    parts = []
    seen = set()

    def add_piece(raw):
        if raw is None:
            return
        if isinstance(raw, list):
            for elem in raw:
                add_piece(elem)
            return
        for chunk in str(raw).split("/"):
            cleaned = chunk.strip()
            if not cleaned:
                continue
            key = cleaned.lower()
            if key not in seen:
                seen.add(key)
                parts.append(cleaned)

    for item in values:
        add_piece(item)

    if not parts:
        return None
    joined = "/".join(parts)
    if max_len is not None and len(joined) > max_len:
        return joined[:max_len]
    return joined


def extract_form(card):
    """Obtiene la forma evolutiva (Rookie, Champion, Ultimate, Mega, In-Training, etc.)."""
    form_val = clean_str(card.get("form"), max_len=40)
    if form_val:
        return form_val
    stage_val = clean_str(card.get("stage"), max_len=40)
    if stage_val and not stage_val.lower().startswith("level "):
        return stage_val
    return None


def strip_secondary_prefix(text):
    """Elimina prefijos redundantes 'Inherited Effect' o 'Security Effect'."""
    if not text:
        return None
    cleaned = INHERITED_PREFIX_RE.sub("", text).strip()
    cleaned = SECURITY_PREFIX_RE.sub("", cleaned).strip()
    return cleaned or None


def normalize_effects(raw_effect, raw_inherited):
    """Separa y limpia effect e inherited_effect para cartas con 'Inherited Effect' o 'Security Effect'."""
    effect = clean_str(raw_effect)
    inherited = strip_secondary_prefix(clean_str(raw_inherited))

    if effect:
        if INHERITED_PREFIX_RE.match(effect) or SECURITY_PREFIX_RE.match(effect):
            extracted = strip_secondary_prefix(effect)
            if not inherited and extracted:
                inherited = extracted
            effect = None
        else:
            split_match = SPLIT_SECONDARY_BLOCK_RE.search(effect)
            if split_match:
                main_part = clean_str(effect[: split_match.start()])
                secondary_part = strip_secondary_prefix(effect[split_match.end() :])
                effect = main_part
                if not inherited and secondary_part:
                    inherited = secondary_part

    return effect, inherited


def map_card_record(card):
    """Mapea una carta base cruda de digimoncard.io al esquema normalizado de alysion_tcg."""
    evolution_level_raw = card.get("evolution_level")
    if evolution_level_raw is None:
        evolution_level_raw = card.get("evo_level")

    evolution_color = join_slash(
        [
            card.get("evolution_color"),
            card.get("evolution_color2"),
            card.get("evo_color"),
            card.get("evo_color2"),
        ],
        max_len=64,
    )

    traits = join_slash(
        [
            card.get("digi_type"),
            card.get("digi_type2"),
            card.get("digi_type3"),
            card.get("digi_type4"),
            card.get("traits"),
        ],
        max_len=120,
    )

    effect, inherited_effect = normalize_effects(
        card.get("main_effect_without_rules") or card.get("main_effect"),
        card.get("source_effect"),
    )

    return {
        "card_number": clean_str(card.get("card_number"), max_len=32),
        "variant_code": "NORMAL",
        "variant_label": None,
        "is_alt_art": 0,
        "name": clean_str(card.get("name")),
        "color": clean_str(card.get("color"), max_len=32),
        "color2": clean_str(card.get("color2"), max_len=32),
        "card_type": clean_str(card.get("type") or card.get("card_type"), max_len=32),
        "rarity": clean_str(card.get("rarity"), max_len=16),
        "level": clean_int(card.get("level")),
        "play_cost": clean_int(card.get("play_cost")),
        "dp": clean_int(card.get("dp")),
        "evolution_cost": clean_int(card.get("evolution_cost")),
        "evolution_level": clean_int(evolution_level_raw),
        "evolution_color": evolution_color,
        "form": extract_form(card),
        "attribute": clean_str(card.get("attribute"), max_len=40),
        "traits": traits,
        "effect": effect,
        "inherited_effect": inherited_effect,
        "image_url": clean_str(card.get("image_url")),
    }


def allocate_unique_variant_code(base_code, used_codes, numbered_from_one=False):
    """
    Asigna un variant_code único para una carta evitando colisiones en (card_number, variant_code).
    - Si numbered_from_one=True (ej. base_code='ALT'): prueba ALT_1, ALT_2, ALT_3...
    - Si numbered_from_one=False (ej. base_code='BOX_TOPPER'): prueba BOX_TOPPER, BOX_TOPPER_2, BOX_TOPPER_3...
    """
    clean_base = re.sub(r"[^A-Z0-9_]+", "_", base_code.strip().upper()).strip("_") or "ALT"

    if numbered_from_one:
        idx = 1
        while True:
            candidate = f"{clean_base}_{idx}"[:32]
            if candidate not in used_codes:
                used_codes.add(candidate)
                return candidate
            idx += 1

    first_candidate = clean_base[:32]
    if first_candidate not in used_codes:
        used_codes.add(first_candidate)
        return first_candidate

    idx = 2
    while True:
        suffix = f"_{idx}"
        candidate = f"{clean_base[: 32 - len(suffix)]}{suffix}"
        if candidate not in used_codes:
            used_codes.add(candidate)
            return candidate
        idx += 1


def build_api_alt_variants(raw_card, base_record, target_set_name, used_codes):
    """
    Extrae las variantes de `alt_arts` pertenecientes al set actual y genera entradas
    adicionales heredando los metadatos de la carta base.
    """
    raw_alts = raw_card.get("alt_arts") or []
    if not isinstance(raw_alts, list):
        return []

    target_set_lower = target_set_name.strip().lower()
    matched_alts = [
        alt
        for alt in raw_alts
        if isinstance(alt, dict)
        and clean_str(alt.get("set_name"))
        and clean_str(alt.get("set_name")).lower() == target_set_lower
        and clean_str(alt.get("image_url"))
    ]

    # Orden estable por variant_number e id interno de la API
    matched_alts.sort(
        key=lambda a: (
            clean_int(a.get("variant_number")) or 0,
            clean_int(a.get("id")) or 0,
        )
    )

    variants = []
    seen_image_urls = {base_record.get("image_url")}

    for alt in matched_alts:
        alt_image_url = clean_str(alt.get("image_url"))
        if not alt_image_url or alt_image_url in seen_image_urls:
            continue
        seen_image_urls.add(alt_image_url)

        raw_variant_type = clean_str(alt.get("variant_type"), max_len=64) or "Alternate Art"
        variant_type_lower = raw_variant_type.lower()

        if "box topper" in variant_type_lower:
            variant_code = allocate_unique_variant_code("BOX_TOPPER", used_codes, numbered_from_one=False)
            variant_label = "Box Topper"
        else:
            variant_code = allocate_unique_variant_code("ALT", used_codes, numbered_from_one=True)
            variant_label = raw_variant_type

        variant_record = dict(base_record)
        variant_record["variant_code"] = variant_code
        variant_record["variant_label"] = variant_label
        variant_record["is_alt_art"] = 1
        variant_record["image_url"] = alt_image_url
        variants.append(variant_record)

    return variants


def load_variant_overrides(set_code, overrides_path=OVERRIDES_PATH):
    """
    Carga overrides opcionales desde data/card_variants_overrides.json si el archivo existe.
    Soporta dos formatos:
      1) Diccionario por set: { "BT-01": [ { "card_number": "BT1-025", "variant_code": "ALT_2", ... } ] }
      2) Lista plana con campo opcional "set_code": [ { "set_code": "BT-01", "card_number": ... } ]
    """
    path = Path(overrides_path)
    if not path.exists():
        return []

    try:
        with open(path, "r", encoding="utf-8") as f:
            payload = json.load(f)
    except Exception as exc:
        print(f"[AVISO] No se pudo leer {path}: {exc}. Se omite el archivo de overrides.")
        return []

    target_set = set_code.strip().upper()
    if isinstance(payload, dict):
        entries = payload.get(target_set) or payload.get(set_code) or []
        return entries if isinstance(entries, list) else []

    if isinstance(payload, list):
        filtered = []
        for entry in payload:
            if not isinstance(entry, dict):
                continue
            entry_set = clean_str(entry.get("set_code"))
            if entry_set is None or entry_set.upper() == target_set:
                filtered.append(entry)
        return filtered

    return []


def apply_variant_overrides(records, set_code, overrides_path=OVERRIDES_PATH):
    """
    Aplica variantes manuales o sobrescrituras definidas en data/card_variants_overrides.json.
    Si el par (card_number, variant_code) ya existe, actualiza sus campos; si no existe,
    hereda los metadatos de la carta NORMAL correspondiente (o usa el objeto completo si es exclusiva).
    """
    overrides = load_variant_overrides(set_code, overrides_path=overrides_path)
    if not overrides:
        return records, 0

    by_key = {}
    base_by_card_number = {}
    used_codes_by_card = {}

    for rec in records:
        card_num = clean_str(rec.get("card_number"))
        if not card_num:
            continue
        norm_num = card_num.upper()
        norm_var = normalize_variant_code(rec.get("variant_code"))
        by_key[(norm_num, norm_var)] = rec
        used_codes_by_card.setdefault(norm_num, set()).add(norm_var)
        if norm_var == "NORMAL" and norm_num not in base_by_card_number:
            base_by_card_number[norm_num] = rec

    applied_count = 0
    for override in overrides:
        if not isinstance(override, dict):
            continue
        card_num = clean_str(override.get("card_number"), max_len=32)
        if not card_num:
            continue
        norm_num = card_num.upper()

        raw_variant_code = clean_str(override.get("variant_code"), max_len=32)
        if raw_variant_code:
            variant_code = normalize_variant_code(raw_variant_code)
        else:
            used_set = used_codes_by_card.setdefault(norm_num, {"NORMAL"})
            variant_code = allocate_unique_variant_code("ALT", used_set, numbered_from_one=True)

        existing = by_key.get((norm_num, variant_code))
        if existing is not None:
            for field in ("variant_label", "image_url", "rarity", "name"):
                if field in override and override[field] is not None:
                    existing[field] = clean_str(override[field])
            if "is_alt_art" in override and override["is_alt_art"] is not None:
                existing["is_alt_art"] = 1 if bool(override["is_alt_art"]) else 0
            applied_count += 1
            continue

        base = base_by_card_number.get(norm_num)
        new_record = dict(base) if base is not None else {
            "card_number": card_num,
            "name": clean_str(override.get("name")),
            "color": clean_str(override.get("color"), max_len=32),
            "color2": clean_str(override.get("color2"), max_len=32),
            "card_type": clean_str(override.get("card_type"), max_len=32),
            "rarity": clean_str(override.get("rarity"), max_len=16),
            "level": clean_int(override.get("level")),
            "play_cost": clean_int(override.get("play_cost")),
            "dp": clean_int(override.get("dp")),
            "evolution_cost": clean_int(override.get("evolution_cost")),
            "evolution_level": clean_int(override.get("evolution_level")),
            "evolution_color": clean_str(override.get("evolution_color"), max_len=64),
            "form": clean_str(override.get("form"), max_len=40),
            "attribute": clean_str(override.get("attribute"), max_len=40),
            "traits": clean_str(override.get("traits"), max_len=120),
            "effect": clean_str(override.get("effect")),
            "inherited_effect": clean_str(override.get("inherited_effect")),
            "image_url": clean_str(override.get("image_url")),
        }

        new_record["card_number"] = base["card_number"] if base is not None else card_num
        new_record["variant_code"] = variant_code
        is_alt = 0 if variant_code == "NORMAL" else 1
        if "is_alt_art" in override and override["is_alt_art"] is not None:
            is_alt = 1 if bool(override["is_alt_art"]) else 0
        new_record["is_alt_art"] = is_alt
        new_record["variant_label"] = clean_str(
            override.get("variant_label"), max_len=64
        ) or ("Alternate Art" if is_alt else None)

        if clean_str(override.get("image_url")):
            new_record["image_url"] = clean_str(override.get("image_url"))

        records.append(new_record)
        by_key[(norm_num, variant_code)] = new_record
        used_codes_by_card.setdefault(norm_num, set()).add(variant_code)
        applied_count += 1

    return records, applied_count


def fetch_bt01_cards():
    all_cards = []
    page = 1
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    }

    while True:
        api_url = (
            f"https://digimoncard.io/api/cards/database?page={page}"
            "&series=Digimon+Card+Game"
            "&setname=BT-01%3A+Booster+New+Evolution"
            "&sort=card_number&sortdirection=asc"
        )

        print(f"Descargando página {page}...")

        try:
            response = requests.get(api_url, headers=headers, timeout=20)
            response.raise_for_status()

            json_data = response.json()
            cards_array = json_data.get("data", [])

            if not cards_array:
                break

            for raw_card in cards_array:
                base_record = map_card_record(raw_card)
                if not base_record.get("card_number"):
                    continue

                used_codes = {"NORMAL"}
                all_cards.append(base_record)

                alt_variants = build_api_alt_variants(
                    raw_card,
                    base_record,
                    SET_API_NAME,
                    used_codes,
                )
                all_cards.extend(alt_variants)

            page += 1
            time.sleep(1)  # Pausa respetuosa entre páginas

        except Exception as e:
            print(f"Error en la página {page}: {e}")
            break

    return all_cards


def parse_args():
    parser = argparse.ArgumentParser(
        description="Extrae cartas y Alternate Arts de BT-01 desde digimoncard.io y optimiza sus imágenes a WebP local."
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-descarga y regenera todos los archivos .webp aunque ya existan en disco.",
    )
    parser.add_argument(
        "--skip-images",
        action="store_true",
        help="Omite la descarga local de imágenes (mantiene las URLs remotas de digimoncard.io).",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    print(f"Iniciando extracción de {SET_CODE} (cartas base + Alternate Arts)...")
    datos = fetch_bt01_cards()

    if not datos:
        print("\nNo se pudieron extraer datos.")
        return

    datos, overrides_applied = apply_variant_overrides(datos, SET_CODE)
    if overrides_applied:
        print(f"Aplicados {overrides_applied} overrides desde '{OVERRIDES_PATH}'.")

    # Orden determinista: card_number ASC, is_alt_art ASC, variant_code ASC
    datos.sort(key=lambda c: (c["card_number"], c["is_alt_art"], c["variant_code"]))

    base_count = sum(1 for c in datos if c["is_alt_art"] == 0)
    alt_count = sum(1 for c in datos if c["is_alt_art"] == 1)

    if not args.skip_images:
        print(
            f"\nProcesando imágenes WebP locales en '{DEFAULT_STORAGE_ROOT / SET_CODE}' "
            f"(force={'sí' if args.force else 'no'})..."
        )
        img_stats = process_card_images(datos, SET_CODE, force=args.force)
        print(
            "Resumen de imágenes -> "
            f"descargadas={img_stats['downloaded']}, "
            f"reutilizadas={img_stats['skipped_existing']}, "
            f"respaldo_remoto={img_stats['fallback_remote']}, "
            f"peso_carpeta={format_bytes(img_stats['total_bytes'])}"
        )
    else:
        print("\nDescarga de imágenes omitida (--skip-images). Se mantienen las URLs remotas.")

    with open(OUTPUT_FILENAME, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=4)

    print(
        f"\n¡Misión cumplida! Guardadas {len(datos)} entradas en '{OUTPUT_FILENAME}' "
        f"({base_count} cartas base + {alt_count} Alternate Arts / variantes)."
    )


if __name__ == "__main__":
    main()
