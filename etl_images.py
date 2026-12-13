import argparse
from io import BytesIO
import os
from pathlib import Path
import time
from PIL import Image, UnidentifiedImageError
import requests

DEFAULT_STORAGE_ROOT = Path(__file__).resolve().parent / "storage" / "cards"
DEFAULT_THUMBS_ROOT = DEFAULT_STORAGE_ROOT / "thumbs"
DEFAULT_OVERRIDES_ROOT = Path(__file__).resolve().parent / "storage" / "overrides"

# Doble resolución: HD (800px) para detalle/exportación PNG y Thumb (360px) para rejillas
HD_MAX_WIDTH = 800
HD_WEBP_QUALITY = 88
THUMB_MAX_WIDTH = 360
THUMB_WEBP_QUALITY = 80
DEFAULT_WEBP_METHOD = 6

# Alias retrocompatibles
DEFAULT_MAX_WIDTH = HD_MAX_WIDTH
DEFAULT_WEBP_QUALITY = HD_WEBP_QUALITY

DEFAULT_REQUEST_DELAY_SECONDS = 0.2
DEFAULT_TIMEOUT_SECONDS = 20
DEFAULT_USER_AGENT = "AlysionTCG-ETL/2.0 (+https://github.com/alysion-tcg; local image optimizer)"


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


def build_thumb_path(set_code, filename, storage_root=DEFAULT_STORAGE_ROOT):
    """Construye la ruta en disco de la miniatura en storage/cards/thumbs/<SET>/<FILE>.webp."""
    safe_set = str(set_code).strip().upper()
    return Path(storage_root) / "thumbs" / safe_set / filename


def has_alpha_channel(img):
    """Detecta de forma segura si la imagen posee transparencia real o paleta transparente."""
    if "A" in img.getbands():
        return True
    if img.mode == "P" and "transparency" in img.info:
        return True
    return False


def _write_webp_atomic(pil_img, dest_path, max_width, quality):
    """
    Redimensiona proporcionalmente hasta max_width (NUNCA reescalando hacia arriba)
    y escribe de forma atómica con archivo temporal .tmp + os.replace.
    """
    dest = Path(dest_path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dest.with_name(f"{dest.name}.tmp")

    try:
        output_img = pil_img
        if max_width and pil_img.width > max_width:
            new_height = max(1, round(pil_img.height * (max_width / pil_img.width)))
            output_img = pil_img.resize((max_width, new_height), Image.Resampling.LANCZOS)

        output_img.save(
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


def save_optimized_webp(raw_bytes, dest_path, max_width=HD_MAX_WIDTH, quality=HD_WEBP_QUALITY):
    """Convierte bytes crudos a un único WebP optimizado sin agrandar imágenes pequeñas."""
    with Image.open(BytesIO(raw_bytes)) as img:
        img.load()
        target_mode = "RGBA" if has_alpha_channel(img) else "RGB"
        if img.mode != target_mode:
            img = img.convert(target_mode)
        _write_webp_atomic(img, dest_path, max_width=max_width, quality=quality)


def save_hd_and_thumb_webp(
    raw_bytes,
    hd_path,
    thumb_path,
    hd_max_width=HD_MAX_WIDTH,
    hd_quality=HD_WEBP_QUALITY,
    thumb_max_width=THUMB_MAX_WIDTH,
    thumb_quality=THUMB_WEBP_QUALITY,
):
    """
    Decodifica la imagen fuente una sola vez y genera de forma atómica:
    - Imagen HD en hd_path (máx. 800px, calidad 88, nunca reescalando hacia arriba).
    - Miniatura ligera en thumb_path (máx. 360px, calidad 80, nunca reescalando hacia arriba).
    """
    with Image.open(BytesIO(raw_bytes)) as img:
        img.load()
        target_mode = "RGBA" if has_alpha_channel(img) else "RGB"
        if img.mode != target_mode:
            img = img.convert(target_mode)

        _write_webp_atomic(img, hd_path, max_width=hd_max_width, quality=hd_quality)
        _write_webp_atomic(img, thumb_path, max_width=thumb_max_width, quality=thumb_quality)


def is_valid_file(path):
    p = Path(path)
    return p.exists() and p.is_file() and p.stat().st_size > 0


def needs_override_refresh(override_path, hd_path, thumb_path, force=False):
    """
    Comprueba si una imagen de storage/overrides/ debe regenerar sus .webp:
    siempre que force=True, falte HD o thumb, o el mtime del override sea posterior
    al de cualquiera de los dos .webp generados.
    """
    if force:
        return True
    if not is_valid_file(hd_path) or not is_valid_file(thumb_path):
        return True

    override_mtime = Path(override_path).stat().st_mtime
    hd_mtime = Path(hd_path).stat().st_mtime
    thumb_mtime = Path(thumb_path).stat().st_mtime
    return override_mtime > hd_mtime or override_mtime > thumb_mtime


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


def count_webp_files(directory_path):
    """Cuenta archivos .webp válidos dentro de un directorio."""
    directory = Path(directory_path)
    if not directory.exists() or not directory.is_dir():
        return 0
    return sum(
        1
        for entry in directory.iterdir()
        if entry.is_file() and entry.suffix.lower() == ".webp" and entry.stat().st_size > 0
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
    rebuild_images=False,
    hd_max_width=HD_MAX_WIDTH,
    hd_quality=HD_WEBP_QUALITY,
    thumb_max_width=THUMB_MAX_WIDTH,
    thumb_quality=THUMB_WEBP_QUALITY,
    delay_seconds=DEFAULT_REQUEST_DELAY_SECONDS,
    timeout=DEFAULT_TIMEOUT_SECONDS,
):
    """
    Genera y mantiene sincronizadas las imágenes HD (800px) y miniaturas (360px) de un set:
    1) Prioridad absoluta para archivos locales en `card['_override_image_path']` (storage/overrides/).
       Reemplaza automáticamente si el override es más reciente que el HD o el thumb.
    2) Si `--rebuild-images` o `--force`, descarga desde la URL original para regenerar HD + thumb.
    3) En modo incremental, si ya existe HD pero falta el thumb, genera la miniatura desde el HD local.
    """
    safe_set = str(set_code).strip().upper()
    hd_dir = Path(storage_root) / safe_set
    thumb_dir = Path(storage_root) / "thumbs" / safe_set
    hd_dir.mkdir(parents=True, exist_ok=True)
    thumb_dir.mkdir(parents=True, exist_ok=True)

    force_regen = bool(force or rebuild_images)

    stats = {
        "total": len(cards),
        "downloaded": 0,
        "overrides_processed": 0,
        "thumbs_generated": 0,
        "skipped_existing": 0,
        "fallback_remote": 0,
        "missing_source_url": 0,
        "target_dir": str(hd_dir),
        "thumb_dir": str(thumb_dir),
        "hd_bytes": 0,
        "thumb_bytes": 0,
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
            override_path_raw = card.pop("_override_image_path", None)

            if not card_number:
                stats["missing_source_url"] += 1
                continue

            filename = build_image_filename(card_number, variant_code)
            hd_path = hd_dir / filename
            thumb_path = thumb_dir / filename
            relative_url = build_relative_image_url(safe_set, filename)

            # 1) Prioridad absoluta: archivo local en storage/overrides/<SET>/
            if override_path_raw:
                override_path = Path(override_path_raw)
                if override_path.exists() and override_path.is_file():
                    if needs_override_refresh(override_path, hd_path, thumb_path, force=force_regen):
                        try:
                            raw_bytes = override_path.read_bytes()
                            save_hd_and_thumb_webp(
                                raw_bytes,
                                hd_path,
                                thumb_path,
                                hd_max_width=hd_max_width,
                                hd_quality=hd_quality,
                                thumb_max_width=thumb_max_width,
                                thumb_quality=thumb_quality,
                            )
                            card["image_url"] = relative_url
                            stats["overrides_processed"] += 1
                            continue
                        except (UnidentifiedImageError, OSError, IOError) as exc:
                            print(
                                f"[AVISO] No se pudo procesar override local '{override_path}' "
                                f"para {card_number} ({variant_code}): {exc}."
                            )
                    else:
                        card["image_url"] = relative_url
                        stats["skipped_existing"] += 1
                        continue

            has_hd = is_valid_file(hd_path)
            has_thumb = is_valid_file(thumb_path)

            # 2) Modo incremental: si existen ambos .webp y no se solicitó regeneración, reutilizar
            if not force_regen and has_hd and has_thumb:
                card["image_url"] = relative_url
                stats["skipped_existing"] += 1
                continue

            # 3) Si existe HD pero falta el thumb (sin --rebuild-images), generar el thumb localmente
            if not force_regen and has_hd and not has_thumb:
                try:
                    save_optimized_webp(
                        hd_path.read_bytes(),
                        thumb_path,
                        max_width=thumb_max_width,
                        quality=thumb_quality,
                    )
                    card["image_url"] = relative_url
                    stats["thumbs_generated"] += 1
                    continue
                except (UnidentifiedImageError, OSError, IOError) as exc:
                    print(
                        f"[AVISO] Falló generación de miniatura desde HD local '{hd_path}': {exc}. "
                        "Se intentará descargar desde fuente remota."
                    )

            # 4) Sin URL remota descargable (ej. JSON ya normalizado con /images/...)
            if not remote_url or str(remote_url).startswith("/images/"):
                if has_hd:
                    if not has_thumb:
                        try:
                            save_optimized_webp(
                                hd_path.read_bytes(),
                                thumb_path,
                                max_width=thumb_max_width,
                                quality=thumb_quality,
                            )
                            stats["thumbs_generated"] += 1
                        except (UnidentifiedImageError, OSError, IOError):
                            pass
                    else:
                        stats["skipped_existing"] += 1
                    card["image_url"] = relative_url
                else:
                    stats["missing_source_url"] += 1
                continue

            # 5) Descarga remota desde fuente original -> HD (800px) + Thumb (360px)
            if downloaded_any_since_last and delay_seconds > 0:
                time.sleep(delay_seconds)

            try:
                response = session.get(remote_url, timeout=timeout)
                response.raise_for_status()
                save_hd_and_thumb_webp(
                    response.content,
                    hd_path,
                    thumb_path,
                    hd_max_width=hd_max_width,
                    hd_quality=hd_quality,
                    thumb_max_width=thumb_max_width,
                    thumb_quality=thumb_quality,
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

    stats["hd_bytes"] = calculate_directory_size_bytes(hd_dir)
    stats["thumb_bytes"] = calculate_directory_size_bytes(thumb_dir)
    stats["total_bytes"] = stats["hd_bytes"] + stats["thumb_bytes"]
    return stats


def generate_missing_thumbs_from_hd(
    storage_root=DEFAULT_STORAGE_ROOT,
    force=False,
    thumb_max_width=THUMB_MAX_WIDTH,
    thumb_quality=THUMB_WEBP_QUALITY,
):
    """Utilidad standalone para generar miniaturas 360px a partir de todos los .webp HD en disco."""
    root = Path(storage_root)
    thumbs_root = root / "thumbs"
    generated = 0
    skipped = 0
    failed = 0

    if not root.exists():
        return {"generated": 0, "skipped": 0, "failed": 0}

    for set_dir in sorted(root.iterdir()):
        if not set_dir.is_dir() or set_dir.name.lower() == "thumbs":
            continue
        target_thumb_dir = thumbs_root / set_dir.name
        target_thumb_dir.mkdir(parents=True, exist_ok=True)

        for hd_file in sorted(set_dir.iterdir()):
            if not hd_file.is_file() or hd_file.suffix.lower() != ".webp":
                continue
            thumb_file = target_thumb_dir / hd_file.name
            if not force and is_valid_file(thumb_file) and thumb_file.stat().st_mtime >= hd_file.stat().st_mtime:
                skipped += 1
                continue
            try:
                save_optimized_webp(
                    hd_file.read_bytes(),
                    thumb_file,
                    max_width=thumb_max_width,
                    quality=thumb_quality,
                )
                generated += 1
            except (UnidentifiedImageError, OSError, IOError) as exc:
                print(f"[AVISO] No se pudo generar thumb para '{hd_file}': {exc}")
                failed += 1

    return {"generated": generated, "skipped": skipped, "failed": failed}


def _parse_cli_args():
    parser = argparse.ArgumentParser(
        description="Utilidad de imágenes de Digimon Alysion (miniaturas WebP 360px desde storage/cards/)."
    )
    parser.add_argument(
        "--rebuild-images",
        action="store_true",
        help="Regenera todas las miniaturas (360px) a partir de los .webp existentes en storage/cards/. "
             "Para regenerar HD (800px) desde las fuentes remotas originales, ejecuta: python Script_Cartas.py --rebuild-images",
    )
    return parser.parse_args()


if __name__ == "__main__":
    cli_args = _parse_cli_args()
    result = generate_missing_thumbs_from_hd(force=cli_args.rebuild_images)
    print(
        f"Miniaturas procesadas en '{DEFAULT_THUMBS_ROOT}': "
        f"generadas={result['generated']}, omitidas={result['skipped']}, errores={result['failed']}"
    )
