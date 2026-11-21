# Digimon Alysion TCG — Documento de Diseño (GDD)

## 1. Visión General
- **Producto:** Plataforma Web (con API agnóstica preparada para futura app móvil) para explorar la base de datos de cartas, gestionar colecciones personales y construir mazos de **Digimon Alysion TCG**.
- **Contexto del juego:** El lanzamiento oficial está previsto para el **23 de diciembre** y reinicia el juego partiendo de la expansión **BT-01**, lo que permite construir toda la base técnica usando los datos clásicos de BT-01 y añadir después las cartas y mecánicas exclusivas de Alysion.
- **Objetivo técnico:** Proyecto Full-Stack end-to-end para portafolio de DAM (Python ETL + MySQL + Spring Boot + React).

---

## 2. Estado Actual del Proyecto (MVP)

### Completado
- [x] Diseño del esquema relacional en MySQL (`alysion_tcg`).
- [x] Pipeline ETL en Python consumiendo la API JSON paginada de `digimoncard.io` e insertando el set `BT-01` (*New Evolution*) en MySQL.
- [x] Backend base en Spring Boot (`tcg-api`) conectado a MySQL (`Card`, `CardRepository`, `CardService`, `CardController`).
- [x] Endpoints iniciales activos:
  - `GET /api/cards`
  - `GET /api/cards/search?name={nombre}`
  - `GET /api/cards/color/{color}`
- [x] Frontend base en React + Vite + Tailwind CSS v4 (`tcg-web`) mostrando la galería de BT-01 en modo oscuro con buscador en tiempo real por nombre o código.

### Pendiente (Requisitos del MVP)
- [x] **Modal de detalle de carta:** Vista ampliada al hacer clic (imagen grande, efecto principal, efecto heredado, coste, DP, nivel, rareza y tipo).
- [x] **Buscador y filtros combinados:** Filtrar simultáneamente por texto, color, tipo (`Digimon`, `Digi-Egg`, `Tamer`, `Option`), nivel (incluyendo cartas sin nivel), rareza y set.
- [x] **Constructor de Mazos (Deck Builder):** Pantalla dividida con catálogo + lista de mazo, validaciones en tiempo real (cliente y servidor) y persistencia en MySQL mediante `/api/decks`.
- [x] **Cuentas de Usuario:** Registro, login con JWT en cookie `HttpOnly` (BCrypt + Spring Security) y conexión completa en `tcg-web` con mazos privados por usuario.
- [x] **Gestor de Colección:** Marcar cantidades en propiedad (Binder) con sincronización en MySQL, progreso por set, playsets y cruce de cartas faltantes en el Deck Builder.
- [ ] **Soporte de Alternate Arts:** Extensión del esquema para agrupar artes alternativos cuando se revelen.
- [ ] **Alojamiento propio de imágenes (Pre-producción):** Descarga local/CDN de imágenes `.webp` para eliminar el *hotlinking* a `digimoncard.io`.

---

## 3. Modelo de Datos (MySQL — `alysion_tcg`)

### Tablas Maestras
- **`sets`**
  - `id` (PK, `AUTO_INCREMENT`)
  - `set_code` (`UNIQUE`, ej. `BT-01`)
  - `name` (ej. `New Evolution`)
  - `release_date` (`DATE`)
- **`cards`**
  - `id` (PK, `AUTO_INCREMENT`)
  - `card_number` (`UNIQUE`, `NOT NULL`, ej. `BT1-001`)
  - `set_id` (FK -> `sets.id`, `NOT NULL`)
  - `name` (`NOT NULL`)
  - `color` (`NOT NULL`)
  - `card_type` (`NOT NULL`, ej. `Digimon`, `Digi-Egg`, `Tamer`, `Option`)
  - `rarity` (`NOT NULL`)
  - `level` (`INT`, nullable)
  - `play_cost` (`INT`, nullable)
  - `dp` (`INT`, nullable)
  - `effect` (`TEXT`, nullable)
  - `inherited_effect` (`TEXT`, nullable)
  - `image_url` (`VARCHAR`)
  - *Evolución futura:* añadir `is_alt_art` (`BOOLEAN DEFAULT FALSE`) y/o `base_card_id` (FK -> `cards.id`, nullable) para cartas de arte alternativo.

### Tablas de Usuario y Colección
- **`users`**
  - `id` (PK, `AUTO_INCREMENT`)
  - `username` (`UNIQUE`, `NOT NULL`)
  - `email` (`UNIQUE`, `NOT NULL`)
  - `password_hash` (`NOT NULL`)
  - `created_at` (`TIMESTAMP`)
- **`collections`**
  - `user_id` (FK -> `users.id`) + `card_id` (FK -> `cards.id`) -> **PK Compuesta**
  - `normal_qty` (`INT DEFAULT 0`)
  - `foil_qty` (`INT DEFAULT 0`)

### Tablas de Mazos
- **`decks`**
  - `id` (PK, `AUTO_INCREMENT`)
  - `user_id` (FK -> `users.id`)
  - `name` (`NOT NULL`)
  - `is_public` (`BOOLEAN DEFAULT FALSE`)
  - `created_at` (`TIMESTAMP`)
  - `updated_at` (`TIMESTAMP`)
- **`deck_cards`**
  - `deck_id` (FK -> `decks.id`) + `card_id` (FK -> `cards.id`) -> **PK Compuesta**
  - `quantity` (`INT NOT NULL`)

---

## 4. Pipeline de Datos (Python ETL)
- **Fuente inicial:** API JSON paginada de `digimoncard.io` (`/api/cards/database?page={n}&series=Digimon+Card+Game&setname=...`).
- **Carga en BD:** Script con `mysql-connector-python` usando `INSERT IGNORE` y `executemany` tras garantizar la existencia del registro en `sets`.
- **Evolución prevista:**
  1. Adaptar extracción a fuentes oficiales de Digimon Alysion cuando salgan cartas exclusivas.
  2. Antes de desplegar en producción, descargar las imágenes `.webp` a almacenamiento propio/CDN y actualizar `image_url` a rutas relativas o propias.

---

## 5. Arquitectura del Backend (`tcg-api`)
API REST en capas (`Controller -> Service -> Repository -> Model`) desacoplada del frontend:
- **Endpoints actuales:** Consulta general, búsqueda por nombre y filtro por color en `/api/cards`.
- **Endpoints previstos:**
  - `GET /api/cards` con filtros combinados por query params (`color`, `type`, `level`, `rarity`, `setId`, `q`).
  - `GET /api/sets` para listar expansiones.
  - `/api/decks` (CRUD de mazos con validación de reglas en `DeckService`).
  - `/api/collections` (consulta y actualización de copias por usuario).
  - `/api/auth` (registro y login seguro con contraseñas hasheadas con BCrypt y JWT).

---

## 6. Arquitectura del Frontend (`tcg-web`)
Aplicación SPA modular con React, Tailwind CSS v4 y futuro enrutado (`react-router-dom`):
- **`<Home />`:** Portada con acceso rápido al buscador y últimas expansiones.
- **`<CardDatabase />`:** Galería interactiva con barra de filtros combinados y modal de detalle de carta.
- **`<DeckBuilder />`:** Vista dividida en dos paneles (catálogo filtrable a la izquierda, mazo actual y estadísticas a la derecha).
  - **Reglas a validar en tiempo real (y revalidar en backend al guardar):**
    - Mazo principal de **50 cartas** (excluyendo Digi-Eggs).
    - Mazo de Digi-Eggs de **0 a 5 cartas** (`cardType === "Digi-Egg"`).
    - Máximo **4 copias** por mismo `cardNumber`.
- **`<Collection />`:** Vista de progreso por expansión con contadores de copias normales y foil.

---

## 7. Hoja de Ruta Sugerida (1 Rama Git por Fase)
1. `feat/card-modal`: Modal de detalle al hacer clic en una carta (sin tocar backend).
2. `feat/advanced-filters`: Filtros combinados por color, tipo, nivel y rareza.
3. `feat/deck-builder-ui`: Constructor de mazos local (con guardado temporal en `localStorage` y validación de reglas).
4. `feat/auth-users`: Registro/login en Spring Boot + MySQL.
5. `feat/decks-persistence`: Guardar, editar y compartir mazos en MySQL desde el backend.
6. `feat/collection-tracker`: Gestor de colección personal.
7. `chore/self-hosted-images`: Descarga y alojamiento propio de imágenes antes de publicar.