import json
import re
import time
import requests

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
    """Mapea una carta cruda de digimoncard.io al esquema normalizado de alysion_tcg."""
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


def fetch_bt01_cards():
    all_cards = []
    page = 1

    while True:
        api_url = (
            f"https://digimoncard.io/api/cards/database?page={page}"
            "&series=Digimon+Card+Game"
            "&setname=BT-01%3A+Booster+New+Evolution"
            "&sort=card_number&sortdirection=asc"
        )

        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        }

        print(f"Descargando página {page}...")

        try:
            response = requests.get(api_url, headers=headers, timeout=20)
            response.raise_for_status()

            json_data = response.json()
            cards_array = json_data.get("data", [])

            if not cards_array:
                break

            for card in cards_array:
                all_cards.append(map_card_record(card))

            page += 1
            time.sleep(1)  # Pausa respetuosa entre páginas

        except Exception as e:
            print(f"Error en la página {page}: {e}")
            break

    return all_cards


def main():
    print("Iniciando extracción de datos de BT-01 con metadatos completos...")
    datos = fetch_bt01_cards()

    if datos:
        filename = "alysion_bt01_listo_para_mysql.json"
        with open(filename, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=4)
        print(
            f"\n¡Misión cumplida! Se han extraído {len(datos)} cartas y guardado en '{filename}'."
        )
    else:
        print("\nNo se pudieron extraer datos.")


if __name__ == "__main__":
    main()
