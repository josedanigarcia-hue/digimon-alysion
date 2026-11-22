from io import BytesIO
import os
from pathlib import Path
import time
from PIL import Image, UnidentifiedImageError
import requests

DEFAULT_STORAGE_ROOT = Path(__file__).resolve().parent / "storage" / "cards"
DEFAULT_MAX_WIDTH = 480
DEFAULT_WEBP_QUALITY = 82
DEFAULT_WEBP_METHOD = 6
DEFAULT_REQUEST_DELAY_SECONDS = 0.2
DEFAULT_TIMEOUT_SECONDS = 20
DEFAULT_USER_AGENT = "AlysionTCG-ETL/1.0 (+https://github.com/alysion-tcg; local image optimizer)"


def normalize_variant_code(variant_code):
    """Normaliza variant_code en mayúsculas; devuelve 'NORMAL' si viene vacío."""
    if variant_code is None:
        return "NORMAL"
    cleaned = str(variant_code).strip().upper()
    return cleaned or "NORMAL"


def build_image_filename(card_number, variant_code="NORMAL"):
    """Genera un nombre determinista para el archivo .webp según card_number y variant_code."""
    safe_card_number = str(card_number).strip().upper().replace("/", "-").replace("\\", "-")
    normalized_variant = normalize_variant_code(variant_code)
    if normalized_variant == "NORMAL":
        return f"{safe_card_number}.webp"
    safe_variant = normalized_variant.replace("/", "-").replace("\\", "-").replace(" ", "_")
    return f"{safe_card_number}_{safe_variant}.webp"


def build_relative_image_url(set_code, filename):
    """Construye la ruta relativa independiente del entorno para guardar en JSON/MySQL."""
    safe_set = str(set_code).strip().upper()
    return f"/images/cards/{safe_set}/{filename}"


def has_alpha_channel(img):
    """Detecta de forma segura si la imagen posee transparencia real o paleta transparente."""
    if "A" in img.getbands():
        return True
    if img.mode == "P" and "transparency" in img.info:
        return True
    return False


def save_optimized_webp(raw_bytes, dest_path, max_width=DEFAULT_MAX_WIDTH, quality=DEFAULT_WEBP_QUALITY):
    """
    Convierte los bytes recibidos a WebP optimizado:
    - Redimensiona proporcionalmente hasta max_width sin agrandar imágenes más pequeñas.
    - Normaliza el modo de color (RGBA si tiene canal alfa, RGB en caso contrario).
    - Escribe en archivo temporal .tmp y hace os.replace atómico para evitar ficheros corruptos.
    """
    dest = Path(dest_path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dest.with_name(f"{dest.name}.tmp")

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.load()
            target_mode = "RGBA" if has_alpha_channel(img) else "RGB"
            if img.mode != target_mode:
                img = img.convert(target_mode)

            if max_width and img.width > max_width:
                new_height = max(1, round(img.height * (max_width / img.width)))
                img = img.resize((max_width, new_height), Image.Resampling.LANCZOS)

            img.save(
                tmp_path,
                format="WEBP",
                quality=quality,
                method=DEFAULT_WEBP_METHOD,
            )

        if not tmp_path.exists() or tmp_path.stat().st_size == 0:
            raise IOError(f"El archivo temporal generado está vacío: {tmp_path}")

        os.replace(tmp_path, dest)
    except Exception:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass
        raise


def calculate_directory_size_bytes(directory_path):
    """Calcula el peso total en bytes de los archivos .webp dentro de un directorio."""
    directory = Path(directory_path)
    if not directory.exists() or not directory.is_dir():
        return 0
    return sum(
        entry.stat().st_size
        for entry in directory.iterdir()
        if entry.is_file() and entry.suffix.lower() == ".webp"
    )


def format_bytes(num_bytes):
    """Formatea bytes de forma legible (KB o MB)."""
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def process_card_images(
    cards,
    set_code,
    storage_root=DEFAULT_STORAGE_ROOT,
    force=False,
    max_width=DEFAULT_MAX_WIDTH,
    quality=DEFAULT_WEBP_QUALITY,
    delay_seconds=DEFAULT_REQUEST_DELAY_SECONDS,
    timeout=DEFAULT_TIMEOUT_SECONDS,
):
    """
    Descarga y convierte a .webp local las imágenes de una lista de cartas normalizadas.
    Actualiza `card['image_url']` con la ruta relativa `/images/cards/<set_code>/<filename>.webp`
    cuando el archivo local está disponible; si una descarga falla, conserva la URL remota de respaldo.
    """
    safe_set = str(set_code).strip().upper()
    target_dir = Path(storage_root) / safe_set
    target_dir.mkdir(parents=True, exist_ok=True)

    stats = {
        "total": len(cards),
        "downloaded": 0,
        "skipped_existing": 0,
        "fallback_remote": 0,
        "missing_source_url": 0,
        "target_dir": str(target_dir),
        "total_bytes": 0,
    }

    session = requests.Session()
    session.headers.update({"User-Agent": DEFAULT_USER_AGENT})

    downloaded_any_since_last = False

    try:
        for card in cards:
            card_number = card.get("card_number")
            variant_code = normalize_variant_code(card.get("variant_code"))
            remote_url = card.get("image_url")

            if not card_number:
                stats["missing_source_url"] += 1
                continue

            filename = build_image_filename(card_number, variant_code)
            dest_path = target_dir / filename
            relative_url = build_relative_image_url(safe_set, filename)

            # Comportamiento incremental: reutiliza el .webp local existente salvo con --force
            if not force and dest_path.exists() and dest_path.stat().st_size > 0:
                card["image_url"] = relative_url
                stats["skipped_existing"] += 1
                continue

            if not remote_url or str(remote_url).startswith("/images/"):
                if dest_path.exists() and dest_path.stat().st_size > 0:
                    card["image_url"] = relative_url
                    stats["skipped_existing"] += 1
                else:
                    stats["missing_source_url"] += 1
                continue

            if downloaded_any_since_last and delay_seconds > 0:
                time.sleep(delay_seconds)

            try:
                response = session.get(remote_url, timeout=timeout)
                response.raise_for_status()
                save_optimized_webp(
                    response.content,
                    dest_path,
                    max_width=max_width,
                    quality=quality,
                )
                card["image_url"] = relative_url
                stats["downloaded"] += 1
                downloaded_any_since_last = True
            except (requests.RequestException, UnidentifiedImageError, OSError, IOError) as exc:
                print(
                    f"[AVISO] No se pudo descargar/convertir {card_number} ({variant_code}) "
                    f"desde {remote_url}: {exc}. Se conserva la URL remota de respaldo."
                )
                stats["fallback_remote"] += 1
                downloaded_any_since_last = True
    finally:
        session.close()

    stats["total_bytes"] = calculate_directory_size_bytes(target_dir)
    return stats
