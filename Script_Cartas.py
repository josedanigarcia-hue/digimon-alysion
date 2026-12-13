import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import time
import requests

from etl_images import (
    DEFAULT_OVERRIDES_ROOT,
    DEFAULT_STORAGE_ROOT,
    format_bytes,
    normalize_variant_code,
    process_card_images,
)

DEFAULT_SERIES = "Digimon Alysion"
DEFAULT_OUTPUT_FILENAME = "alysion_catalog_listo_para_mysql.json"
OVERRIDES_PATH = Path(__file__).resolve().parent / "data" / "card_variants_overrides.json"
SUPPORTED_OVERRIDE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}

# Categorías oficiales de variantes en Digimon Alysion (sin BOX_TOPPER)
VALID_ALYSION_VARIANT_BASE_CODES = (
    "NORMAL",
    "SHINY",
    "SHINY_PLUS",
    "ALT_ART",
    "DELUXE_ALT_ART",
    "PREMIUM_ALT_ART",
)

DEFAULT_VARIANT_LABELS = {
    "NORMAL": None,
    "SHINY": "Shiny",
    "SHINY_PLUS": "Shiny+",
    "ALT_ART": "Alt-Art",
    "DELUXE_ALT_ART": "Deluxe Alt-Art",
    "PREMIUM_ALT_ART": "Premium Alt-Art",
}

VALID_VARIANT_CODE_RE = re.compile(
    r"^(NORMAL|SHINY|SHINY_PLUS|ALT_ART|DELUXE_ALT_ART|PREMIUM_ALT_ART)(?:_([2-9]\d*))?$"
)

# Catálogo oficial de sets de lanzamiento de Digimon Alysion (13 sets -> 617 cartas base + 75 Alt Arts)
ALYSION_SETS = [
    {
        "set_code": "BD-01",
        "name": "New Evolution",
        "release_date": "2026-11-25",
        "prefixes": ("BT1", "BD01", "BD1"),
        "alt_art_set_name": "BT-01: Booster New Evolution",
    },
    {
        "set_code": "BD-02",
        "name": "Ultimate Power",
        "release_date": "2026-11-25",
        "prefixes": ("BT2", "BD02", "BD2"),
        "alt_art_set_name": "BT-02: Booster Ultimate Power",
    },
    {
        "set_code": "BD-03",
        "name": "Union Impact",
        "release_date": "2026-11-25",
        "prefixes": ("BT3", "BD03", "BD3"),
        "alt_art_set_name": "BT-03: Booster Union Impact",
    },
    {
        "set_code": "BD-04",
        "name": "Great Legend",
        "release_date": "2026-11-25",
        "prefixes": ("BT4", "BD04", "BD4"),
        "alt_art_set_name": "BT-04: Booster Great Legend",
    },
    {
        "set_code": "SD-01",
        "name": "Gemmon",
        "release_date": "2026-11-25",
        "prefixes": ("SD01", "SD1"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "SD-02",
        "name": "Renamon",
        "release_date": "2026-11-25",
        "prefixes": ("SD02", "SD2"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "ST-01",
        "name": "Gaia Red",
        "release_date": "2026-11-25",
        "prefixes": ("ST1", "ST01"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "ST-02",
        "name": "Cocytus Blue",
        "release_date": "2026-11-25",
        "prefixes": ("ST2", "ST02"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "ST-03",
        "name": "Heaven's Yellow",
        "release_date": "2026-11-25",
        "prefixes": ("ST3", "ST03"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "ST-04",
        "name": "Giga Green",
        "release_date": "2026-11-25",
        "prefixes": ("ST4", "ST04"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "ST-05",
        "name": "Mugen Black",
        "release_date": "2026-11-25",
        "prefixes": ("ST5", "ST05"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "ST-06",
        "name": "Venom Violet",
        "release_date": "2026-11-25",
        "prefixes": ("ST6", "ST06"),
        "alt_art_set_name": None,
    },
    {
        "set_code": "P",
        "name": "Promotional Cards",
        "release_date": "2026-11-25",
        "prefixes": ("P",),
        "alt_art_set_name": None,
    },
]

SET_BY_CODE = {entry["set_code"]: entry for entry in ALYSION_SETS}
PREFIX_TO_SET = {
    prefix.upper(): entry
    for entry in ALYSION_SETS
    for prefix in entry["prefixes"]
}

INHERITED_PREFIX_RE = re.compile(r"^\s*inherited\s+effect\s*:?\s*", re.IGNORECASE)
SECURITY_PREFIX_RE = re.compile(r"^\s*security\s+effect\s*:?\s*", re.IGNORECASE)
SPLIT_SECONDARY_BLOCK_RE = re.compile(
    r"(?:\r?\n)+\s*(inherited|security)\s+effect\s*:?\s*",
    re.IGNORECASE,
)
WIKI_ARTIFACT_RE = re.compile(r"^\|[a-zA-Z0-9_\s-]+=\s*$")


def clean_str(value, max_len=None):
    """Normaliza espacios no separables, cadenas vacías y aplica longitud máxima opcional."""
    if value is None:
        return None
    text = str(value).replace("\u00a0", " ").strip()
    if not text:
        return None
    if max_len is not None and len(text) > max_len:
        return text[:max_len]
    return text


def clean_effect_text(value):
    """Limpia texto de efectos eliminando residuos de plantillas wiki (ej. '|applinkdp =')."""
    text = clean_str(value)
    if not text:
        return None
    if WIKI_ARTIFACT_RE.match(text):
        return None
    # Elimina líneas sueltas que sean únicamente residuos de plantilla wiki
    cleaned_lines = [
        line for line in text.splitlines()
        if not WIKI_ARTIFACT_RE.match(line.strip())
    ]
    cleaned = "\n".join(cleaned_lines).strip()
    return cleaned or None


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
        for chunk in str(raw).replace("\u00a0", " ").split("/"):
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
    effect = clean_effect_text(raw_effect)
    inherited = strip_secondary_prefix(clean_effect_text(raw_inherited))

    if effect:
        if INHERITED_PREFIX_RE.match(effect) or SECURITY_PREFIX_RE.match(effect):
            extracted = strip_secondary_prefix(effect)
            if not inherited and extracted:
                inherited = extracted
            effect = None
        else:
            split_match = SPLIT_SECONDARY_BLOCK_RE.search(effect)
            if split_match:
                main_part = clean_effect_text(effect[: split_match.start()])
                secondary_part = strip_secondary_prefix(
                    clean_effect_text(effect[split_match.end() :])
                )
                effect = main_part
                if not inherited and secondary_part:
                    inherited = secondary_part

    return effect, inherited


def normalize_rarity(raw_rarity):
    """Normaliza la rareza en minúsculas (conserva 'unknown' si la API aún no la publica)."""
    cleaned = clean_str(raw_rarity, max_len=16)
    if not cleaned:
        return "unknown"
    return cleaned.lower()


def resolve_set_for_card_number(card_number):
    """Resuelve la definición de set oficial en ALYSION_SETS a partir del prefijo del card_number."""
    if not card_number or "-" not in card_number:
        return None
    prefix = card_number.split("-", 1)[0].strip().upper()
    return PREFIX_TO_SET.get(prefix)


def map_card_record(card, set_code):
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
            card.get("digi_type5"),
            card.get("traits"),
        ],
        max_len=120,
    )

    effect, inherited_effect = normalize_effects(
        card.get("main_effect_without_rules") or card.get("main_effect"),
        card.get("source_effect"),
    )

    return {
        "set_code": set_code,
        "card_number": clean_str(card.get("card_number"), max_len=32),
        "variant_code": "NORMAL",
        "variant_label": None,
        "is_alt_art": 0,
        "name": clean_str(card.get("name")),
        "color": clean_str(card.get("color"), max_len=32),
        "color2": clean_str(card.get("color2"), max_len=32),
        "card_type": clean_str(card.get("type") or card.get("card_type"), max_len=32),
        "rarity": normalize_rarity(card.get("rarity")),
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


def parse_alysion_variant_code(raw_code):
    """
    Valida y normaliza un variant_code oficial de Digimon Alysion.
    Acepta NORMAL, SHINY, SHINY_PLUS, ALT_ART, DELUXE_ALT_ART, PREMIUM_ALT_ART
    y sufijos numéricos opcionales (_2, _3...) para múltiples artes de una categoría.
    Devuelve (normalized_code, base_category, suffix_num_or_none) o None si es inválido.
    """
    normalized = normalize_variant_code(raw_code)
    if normalized == "BOX_TOPPER" or normalized.startswith("BOX_TOPPER_"):
        return None
    match = VALID_VARIANT_CODE_RE.match(normalized)
    if not match:
        return None
    base_category = match.group(1)
    suffix_num = int(match.group(2)) if match.group(2) else None
    if base_category == "NORMAL" and suffix_num is not None:
        return None
    return normalized, base_category, suffix_num


def default_label_for_variant_code(variant_code):
    """Genera una etiqueta legible coherente con las 6 categorías oficiales de Alysion."""
    parsed = parse_alysion_variant_code(variant_code)
    if not parsed:
        return "Alt-Art"
    _, base_category, suffix_num = parsed
    base_label = DEFAULT_VARIANT_LABELS.get(base_category)
    if base_label is None:
        return None
    return f"{base_label} {suffix_num}" if suffix_num else base_label


def allocate_unique_variant_code(base_code, used_codes, numbered_from_one=False):
    """
    Asigna un variant_code único para una carta evitando colisiones en (card_number, variant_code).
    - Si numbered_from_one=False (ej. base_code='ALT_ART'): prueba ALT_ART, ALT_ART_2, ALT_ART_3...
    - Si numbered_from_one=True: prueba <BASE>_1, <BASE>_2...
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
    if not target_set_name:
        return []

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

        raw_variant_type = clean_str(alt.get("variant_type"), max_len=64) or "Alt-Art"
        variant_type_lower = raw_variant_type.lower()

        # En Digimon Alysion NO existe BOX_TOPPER: omitimos cualquier entrada de ese tipo
        if "box topper" in variant_type_lower or "box_topper" in variant_type_lower:
            continue

        variant_code = allocate_unique_variant_code("ALT_ART", used_codes, numbered_from_one=False)
        variant_label = default_label_for_variant_code(variant_code)

        variant_record = dict(base_record)
        variant_record["variant_code"] = variant_code
        variant_record["variant_label"] = variant_label
        variant_record["is_alt_art"] = 1
        variant_record["image_url"] = alt_image_url
        variants.append(variant_record)

    return variants


def load_variant_overrides(set_code, overrides_path=OVERRIDES_PATH):
    """Carga overrides opcionales desde data/card_variants_overrides.json si el archivo existe."""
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
    """Aplica variantes manuales o sobrescrituras definidas en data/card_variants_overrides.json."""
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
            parsed_code = parse_alysion_variant_code(raw_variant_code)
            if not parsed_code:
                print(
                    f"[AVISO] Se omite override con variant_code no válido en Alysion: "
                    f"{card_num} -> '{raw_variant_code}'."
                )
                continue
            variant_code = parsed_code[0]
        else:
            used_set = used_codes_by_card.setdefault(norm_num, {"NORMAL"})
            variant_code = allocate_unique_variant_code("ALT_ART", used_set, numbered_from_one=False)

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
            "set_code": set_code,
            "card_number": card_num,
            "name": clean_str(override.get("name")),
            "color": clean_str(override.get("color"), max_len=32),
            "color2": clean_str(override.get("color2"), max_len=32),
            "card_type": clean_str(override.get("card_type"), max_len=32),
            "rarity": normalize_rarity(override.get("rarity")),
            "level": clean_int(override.get("level")),
            "play_cost": clean_int(override.get("play_cost")),
            "dp": clean_int(override.get("dp")),
            "evolution_cost": clean_int(override.get("evolution_cost")),
            "evolution_level": clean_int(override.get("evolution_level")),
            "evolution_color": clean_str(override.get("evolution_color"), max_len=64),
            "form": clean_str(override.get("form"), max_len=40),
            "attribute": clean_str(override.get("attribute"), max_len=40),
            "traits": clean_str(override.get("traits"), max_len=120),
            "effect": clean_effect_text(override.get("effect")),
            "inherited_effect": clean_effect_text(override.get("inherited_effect")),
            "image_url": clean_str(override.get("image_url")),
        }

        new_record["set_code"] = base["set_code"] if base is not None else set_code
        new_record["card_number"] = base["card_number"] if base is not None else card_num
        new_record["variant_code"] = variant_code
        is_alt = 0 if variant_code == "NORMAL" else 1
        if "is_alt_art" in override and override["is_alt_art"] is not None:
            is_alt = 1 if bool(override["is_alt_art"]) else 0
        new_record["is_alt_art"] = is_alt
        new_record["variant_label"] = clean_str(
            override.get("variant_label"), max_len=64
        ) or (default_label_for_variant_code(variant_code) if is_alt else None)

        if clean_str(override.get("image_url")):
            new_record["image_url"] = clean_str(override.get("image_url"))

        records.append(new_record)
        by_key[(norm_num, variant_code)] = new_record
        used_codes_by_card.setdefault(norm_num, set()).add(variant_code)
        applied_count += 1

    return records, applied_count


def apply_storage_overrides(records, set_code, overrides_root=DEFAULT_OVERRIDES_ROOT):
    """
    Escanea `storage/overrides/<SET_CODE>/` buscando archivos .png/.jpg/.jpeg/.webp:
    - `<CARD_NUMBER>.<ext>` (ej. BD1-06.png): sustituye con prioridad absoluta la imagen de la carta NORMAL.
    - `<CARD_NUMBER>__<VARIANT_CODE>.<ext>` (ej. BT1-025__DELUXE_ALT_ART.png, BT1-025__SHINY_PLUS.png,
      o BT1-025__ALT_ART_2.webp): crea o actualiza esa variante heredando los metadatos de NORMAL (is_alt_art=1).
    """
    set_dir = Path(overrides_root) / str(set_code).strip().upper()
    if not set_dir.exists() or not set_dir.is_dir():
        return records, {"replaced_normal": 0, "variants_upserted": 0, "ignored": 0}

    by_key = {}
    base_by_card_number = {}
    for rec in records:
        card_num = clean_str(rec.get("card_number"))
        if not card_num:
            continue
        norm_num = card_num.upper()
        norm_var = normalize_variant_code(rec.get("variant_code"))
        by_key[(norm_num, norm_var)] = rec
        if norm_var == "NORMAL" and norm_num not in base_by_card_number:
            base_by_card_number[norm_num] = rec

    stats = {"replaced_normal": 0, "variants_upserted": 0, "ignored": 0}

    for file_path in sorted(set_dir.iterdir()):
        if not file_path.is_file():
            continue
        if file_path.suffix.lower() not in SUPPORTED_OVERRIDE_EXTENSIONS:
            continue

        stem = file_path.stem.strip()
        if not stem:
            stats["ignored"] += 1
            continue

        if "__" in stem:
            raw_card_num, raw_variant_code = stem.split("__", 1)
            card_num = clean_str(raw_card_num, max_len=32)
            parsed_variant = parse_alysion_variant_code(raw_variant_code)
            if not card_num or not parsed_variant:
                print(
                    f"[AVISO] Override ignorado en '{file_path}': nombre o variante no válida "
                    f"(usa <CARD_NUMBER>.<ext> o <CARD_NUMBER>__<VARIANT_CODE>.<ext> con variantes oficiales de Alysion)."
                )
                stats["ignored"] += 1
                continue
            variant_code = parsed_variant[0]
        else:
            card_num = clean_str(stem, max_len=32)
            variant_code = "NORMAL"

        norm_num = card_num.upper()
        existing = by_key.get((norm_num, variant_code))

        if existing is not None:
            existing["_override_image_path"] = str(file_path)
            if variant_code == "NORMAL":
                stats["replaced_normal"] += 1
            else:
                existing["is_alt_art"] = 1
                if not existing.get("variant_label"):
                    existing["variant_label"] = default_label_for_variant_code(variant_code)
                stats["variants_upserted"] += 1
            continue

        base = base_by_card_number.get(norm_num)
        if base is None:
            print(
                f"[AVISO] Override '{file_path.name}' en {set_code}: no existe carta NORMAL "
                f"'{norm_num}' en este set para heredar metadatos. Se omite."
            )
            stats["ignored"] += 1
            continue

        new_variant = dict(base)
        new_variant["variant_code"] = variant_code
        new_variant["variant_label"] = default_label_for_variant_code(variant_code)
        new_variant["is_alt_art"] = 0 if variant_code == "NORMAL" else 1
        new_variant["_override_image_path"] = str(file_path)
        records.append(new_variant)
        by_key[(norm_num, variant_code)] = new_variant
        stats["variants_upserted"] += 1

    return records, stats


def fetch_raw_cards_from_api(series_name):
    """
    Descarga las cartas crudas paginadas desde digimoncard.io/api/cards/database.
    Para 'Digimon Alysion' usa el filtro oficial alysion=1 (617 cartas).
    """
    all_raw_cards = []
    page = 1
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    }

    is_alysion_series = series_name.strip().lower() in ("digimon alysion", "alysion")
    base_params = {
        "sort": "card_number",
        "sortdirection": "asc",
    }
    if is_alysion_series:
        base_params["alysion"] = "1"
    else:
        base_params["series"] = series_name

    session = requests.Session()
    session.headers.update(headers)

    try:
        while True:
            params = {**base_params, "page": page}
            print(f"Descargando página {page}...")

            try:
                response = session.get(
                    "https://digimoncard.io/api/cards/database",
                    params=params,
                    timeout=20,
                )
                response.raise_for_status()

                json_data = response.json()
                cards_array = json_data.get("data", [])

                if not cards_array:
                    break

                all_raw_cards.extend(cards_array)

                last_page = clean_int(json_data.get("last_page"))
                if last_page is not None and page >= last_page:
                    break

                page += 1
                time.sleep(0.35)  # Pausa respetuosa entre páginas
            except Exception as exc:
                print(f"Error en la página {page}: {exc}")
                break
    finally:
        session.close()

    return all_raw_cards


def parse_selected_sets(raw_set_args, all_sets_flag):
    """Resuelve los códigos de set solicitados por CLI (por defecto todos los de ALYSION_SETS)."""
    if all_sets_flag or not raw_set_args:
        return [entry["set_code"] for entry in ALYSION_SETS]

    selected = []
    seen = set()
    for arg in raw_set_args:
        for chunk in str(arg).split(","):
            code = chunk.strip().upper()
            if not code:
                continue
            if code not in SET_BY_CODE:
                valid_list = ", ".join(SET_BY_CODE.keys())
                raise SystemExit(
                    f"Error: set desconocido '{code}'. Sets disponibles: {valid_list}"
                )
            if code not in seen:
                seen.add(code)
                selected.append(code)
    return selected


def parse_args():
    parser = argparse.ArgumentParser(
        description=(
            "ETL multi-set de Digimon Alysion: extrae cartas y Alternate Arts desde digimoncard.io "
            "y optimiza sus imágenes a WebP local organizadas por expansión."
        )
    )
    parser.add_argument(
        "--series",
        default=DEFAULT_SERIES,
        help=f"Serie objetivo en digimoncard.io (por defecto: '{DEFAULT_SERIES}').",
    )
    parser.add_argument(
        "--set",
        dest="sets",
        action="append",
        help="Código de expansión a extraer (ej. --set BD-01 --set ST-01 o --set BD-01,BD-02).",
    )
    parser.add_argument(
        "--all-sets",
        action="store_true",
        help="Extrae las 13 expansiones oficiales de lanzamiento de Digimon Alysion (opción por defecto si no se indica --set).",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-descarga y regenera todos los archivos .webp (HD y thumbs) aunque ya existan en disco.",
    )
    parser.add_argument(
        "--rebuild-images",
        action="store_true",
        help="Regenera todas las imágenes HD (800px) y miniaturas (360px) desde las fuentes originales y storage/overrides/.",
    )
    parser.add_argument(
        "--skip-images",
        action="store_true",
        help="Omite la descarga local de imágenes (mantiene las URLs remotas de digimoncard.io).",
    )
    parser.add_argument(
        "--output",
        default=DEFAULT_OUTPUT_FILENAME,
        help=f"Archivo JSON de salida (por defecto: '{DEFAULT_OUTPUT_FILENAME}').",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    selected_set_codes = parse_selected_sets(args.sets, args.all_sets)
    selected_set_lookup = set(selected_set_codes)

    print(
        f"Iniciando ETL multi-set para '{args.series}' "
        f"(sets seleccionados: {', '.join(selected_set_codes)})..."
    )

    raw_cards = fetch_raw_cards_from_api(args.series)
    if not raw_cards:
        print("\nNo se pudieron extraer datos desde digimoncard.io.")
        return

    records_by_set = defaultdict(list)
    unmapped_card_numbers = []
    seen_base_card_numbers = set()

    for raw_card in raw_cards:
        card_number = clean_str(raw_card.get("card_number"), max_len=32)
        if not card_number:
            continue

        norm_card_number = card_number.upper()
        if norm_card_number in seen_base_card_numbers:
            continue
        seen_base_card_numbers.add(norm_card_number)

        set_meta = resolve_set_for_card_number(card_number)
        if set_meta is None:
            unmapped_card_numbers.append(card_number)
            continue

        set_code = set_meta["set_code"]
        if set_code not in selected_set_lookup:
            continue

        base_record = map_card_record(raw_card, set_code)
        used_codes = {"NORMAL"}
        records_by_set[set_code].append(base_record)

        alt_variants = build_api_alt_variants(
            raw_card,
            base_record,
            set_meta.get("alt_art_set_name"),
            used_codes,
        )
        records_by_set[set_code].extend(alt_variants)

    exported_sets = []
    all_cards = []
    total_downloaded = 0
    total_overrides = 0
    total_thumbs_gen = 0
    total_skipped = 0
    total_fallback = 0
    total_disk_bytes = 0

    for set_code in selected_set_codes:
        set_meta = SET_BY_CODE[set_code]
        set_cards = records_by_set.get(set_code, [])

        set_cards, overrides_applied = apply_variant_overrides(set_cards, set_code)
        if overrides_applied:
            print(f"  [{set_code}] Aplicados {overrides_applied} overrides JSON desde '{OVERRIDES_PATH}'.")

        set_cards, file_override_stats = apply_storage_overrides(set_cards, set_code)
        if file_override_stats["replaced_normal"] or file_override_stats["variants_upserted"]:
            print(
                f"  [{set_code}] Overrides locales en storage/overrides/{set_code}/: "
                f"base_reemplazadas={file_override_stats['replaced_normal']}, "
                f"variantes={file_override_stats['variants_upserted']}"
            )

        set_cards.sort(key=lambda c: (c["card_number"], c["is_alt_art"], c["variant_code"]))

        if not set_cards:
            print(f"  [{set_code}] Sin cartas encontradas para este set.")
            continue

        exported_sets.append(
            {
                "set_code": set_meta["set_code"],
                "name": set_meta["name"],
                "release_date": set_meta["release_date"],
            }
        )

        if not args.skip_images:
            img_stats = process_card_images(
                set_cards,
                set_code,
                force=args.force,
                rebuild_images=args.rebuild_images,
            )
            total_downloaded += img_stats["downloaded"]
            total_overrides += img_stats["overrides_processed"]
            total_thumbs_gen += img_stats["thumbs_generated"]
            total_skipped += img_stats["skipped_existing"]
            total_fallback += img_stats["fallback_remote"]
            total_disk_bytes += img_stats["total_bytes"]
            print(
                f"  [{set_code:<5}] {len(set_cards):3d} cartas "
                f"(base={sum(1 for c in set_cards if c['is_alt_art'] == 0)}, "
                f"var={sum(1 for c in set_cards if c['is_alt_art'] == 1)}) | "
                f"img: dl={img_stats['downloaded']}, ovr={img_stats['overrides_processed']}, "
                f"thumbs={img_stats['thumbs_generated']}, caché={img_stats['skipped_existing']}, "
                f"fallback={img_stats['fallback_remote']}, peso={format_bytes(img_stats['total_bytes'])}"
            )
        else:
            # Limpiar claves internas de override antes de serializar JSON
            for card in set_cards:
                card.pop("_override_image_path", None)
            print(
                f"  [{set_code:<5}] {len(set_cards):3d} cartas "
                f"(base={sum(1 for c in set_cards if c['is_alt_art'] == 0)}, "
                f"var={sum(1 for c in set_cards if c['is_alt_art'] == 1)}) | imágenes omitidas"
            )

        all_cards.extend(set_cards)

    payload = {
        "series": args.series,
        "sets": exported_sets,
        "cards": all_cards,
    }

    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=4)

    base_total = sum(1 for c in all_cards if c["is_alt_art"] == 0)
    alt_total = sum(1 for c in all_cards if c["is_alt_art"] == 1)

    print(
        f"\n¡Misión cumplida! Guardadas {len(all_cards)} entradas en '{args.output}' "
        f"({len(exported_sets)} sets · {base_total} cartas base + {alt_total} variantes)."
    )
    if not args.skip_images:
        print(
            f"Imágenes WebP (HD 800px + Thumbs 360px) en '{DEFAULT_STORAGE_ROOT}': "
            f"descargadas={total_downloaded}, overrides={total_overrides}, "
            f"thumbs_nuevos={total_thumbs_gen}, reutilizadas={total_skipped}, "
            f"respaldo_remoto={total_fallback}, peso_total={format_bytes(total_disk_bytes)}"
        )

    if unmapped_card_numbers:
        unique_unmapped = sorted(set(unmapped_card_numbers))
        print(
            f"\n[AVISO] Se detectaron {len(unique_unmapped)} cartas con prefijo no mapeado en ALYSION_SETS "
            "(posible nueva expansión añadida a digimoncard.io):"
        )
        print("  " + ", ".join(unique_unmapped))


if __name__ == "__main__":
    main()
