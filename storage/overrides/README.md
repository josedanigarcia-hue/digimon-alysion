# `storage/overrides/` — Sustitución de imágenes y alta de variantes

Esta carpeta permite sustituir imágenes de baja resolución (por ejemplo cartas `BD-XX`) o añadir nuevas variantes oficiales de **Digimon Alysion** sin modificar código Python ni Java.

Todas las imágenes colocadas aquí son **excluidas de Git** (`.gitignore`), mientras que este `README.md` sí permanece versionado como documentación.

---

## Estructura de carpetas

Organiza los archivos por código de expansión (`SET_CODE`), exactamente igual que en `storage/cards/`:

```text
storage/overrides/
├── README.md
├── BD-01/
│   ├── BD1-06.png
│   ├── BT1-025__SHINY.png
│   ├── BT1-025__SHINY_PLUS.png
│   ├── BT1-025__ALT_ART.webp
│   ├── BT1-025__DELUXE_ALT_ART.png
│   └── BT1-025__PREMIUM_ALT_ART.png
├── BD-02/
│   └── ...
└── SD-01/
    └── ...
```

Extensiones admitidas: `.png`, `.jpg`, `.jpeg`, `.webp`.

---

## Convención de nombres

### 1. Sustituir la carta base (`NORMAL`)
```text
<CARD_NUMBER>.<ext>
```
- Ejemplo: `storage/overrides/BD-01/BD1-06.png`
- Sustituye con **prioridad absoluta** la imagen de la carta `NORMAL` correspondiente sin descargarla de la API externa.
- Genera automáticamente:
  - HD (`<= 800px`, calidad `88`) en `storage/cards/<SET>/<CARD_NUMBER>.webp`
  - Miniatura (`<= 360px`, calidad `80`) en `storage/cards/thumbs/<SET>/<CARD_NUMBER>.webp`

### 2. Añadir o actualizar una variante oficial
```text
<CARD_NUMBER>__<VARIANT_CODE>.<ext>
```
*(Doble guion bajo `__` entre el número de carta y el código de variante).*

Códigos oficiales admitidos en Digimon Alysion:
- `SHINY` — Shiny
- `SHINY_PLUS` — Shiny+
- `ALT_ART` — Alt-Art
- `DELUXE_ALT_ART` — Deluxe Alt-Art
- `PREMIUM_ALT_ART` — Premium Alt-Art

Si una misma carta tuviera más de un arte dentro de la misma categoría, añade un sufijo numérico a partir de `_2`:
- `BT1-025__ALT_ART_2.png`
- `BT1-025__SHINY_2.png`

Cada archivo crea o actualiza automáticamente la entrada de variante en el catálogo JSON heredando todos los metadatos (nombre, color, tipo, coste, DP, efectos, traits) de la carta `NORMAL` del mismo set (`is_alt_art = 1`), y genera sus `.webp` HD y thumb.

---

## Cómo aplicar los cambios

1. Suelta o actualiza las imágenes en `storage/overrides/<SET>/`.
2. Ejecuta el ETL (detecta automáticamente cualquier archivo nuevo o más reciente por `mtime` sin necesidad de `--rebuild-images`):
   ```bash
   python Script_Cartas.py --set BD-01
   python Script_mysql.py
   ```
3. Para regenerar **todas** las imágenes del catálogo a `800px` HD + `360px` thumbs desde las fuentes originales:
   ```bash
   python Script_Cartas.py --all-sets --rebuild-images
   python Script_mysql.py
   ```
