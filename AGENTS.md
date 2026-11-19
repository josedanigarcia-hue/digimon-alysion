# AGENTS.md — Digimon Alysion TCG

## 1. Contexto y Objetivo
Proyecto Full-Stack de portafolio y aprendizaje (FP DAM) para construir una base de datos de cartas, gestor de colección y constructor de mazos (*Deck Builder*) para **Digimon Alysion TCG**, partiendo de la expansión **BT-01**.

**Regla pedagógica (importante):** Este proyecto sirve para aprender. Antes de implementar una tarea mediana o grande:
1. Propón un plan breve indicando qué archivos vas a crear o modificar y **por qué**.
2. Explica de forma concisa los conceptos clave introducidos (anotaciones JPA, hooks de React, decisiones de diseño).
3. Prioriza código limpio, legible e idiomático sobre abstracciones innecesarias.

---

## 2. Estructura del Monorepo
Raíz local: `D:\Proyectos\Alysion`

- `tcg-api/` — Backend REST API en **Java 17 + Spring Boot 4.1.2 + Maven**.
  - Paquete base: `com.alysion.tcg_api`
  - Clase principal: `TcgApiApplication` (`src/main/java/com/alysion/tcg_api/TcgApiApplication.java`)
  - Capas: `model/`, `repository/`, `service/`, `controller/`
  - Puerto local: `http://localhost:8080`
- `tcg-web/` — Frontend SPA en **React 19 + Vite 8 + Tailwind CSS v4 + ESLint 10**.
  - Puerto local: `http://localhost:5173`
- `docs/GDD.md` — Especificación funcional, modelo relacional completo y roadmap. **Consúltalo antes de diseñar nuevas tablas, endpoints o vistas.**
- Scripts Python (ETL) — Scripts de ingesta que consumen la API paginada de `digimoncard.io` y cargan datos en MySQL (`alysion_tcg`).

---

## 3. Stack y Versiones Exactas (No mezclar versiones antiguas)

### Backend (`tcg-api`)
- **Java:** 17
- **Framework:** Spring Boot `4.1.2` (Hibernate ORM `7.4.x`, Tomcat embebido)
- **Persistencia:** Spring Data JPA (`jakarta.persistence.*`, **NUNCA** `javax.persistence.*`)
- **Base de datos:** MySQL `8.0` — Esquema: `alysion_tcg`
- **Utilidades:** Lombok (`@Data`, etc.)

### Frontend (`tcg-web`)
- **React:** `19.x` (componentes funcionales y hooks)
- **Bundler:** Vite `8.x`
- **Estilos:** Tailwind CSS **v4** con `@tailwindcss/vite` y `@import "tailwindcss";` en `src/index.css`.
  - **NO** crear `tailwind.config.js` ni configuraciones heredadas de Tailwind v3 salvo necesidad explícita.
- **Linter:** ESLint `10.x`

---

## 4. Comandos Habituales

### Backend (desde `tcg-api/`)
- Compilar y verificar sin ejecutar servidor: `.\mvnw test-compile`
- Arrancar API en local: `.\mvnw spring-boot:run`
  - *(No lanzar `TcgApiApplicationTests` para levantar el servidor).*

### Frontend (desde `tcg-web/`)
- Arrancar servidor de desarrollo: `npm run dev`
- Comprobar linting: `npm run lint`
- Comprobar compilación de producción: `npm run build`

---

## 5. Convenciones de Código y Sincronización
- **Base de datos (MySQL):** `snake_case` (ej. `card_number`, `play_cost`, `inherited_effect`, `image_url`).
- **Java y JSON (API):** `camelCase` (ej. `cardNumber`, `playCost`, `inheritedEffect`, `imageUrl`).
  - Usar siempre `@Column(name = "...")` en entidades JPA cuando el nombre difiera del de MySQL.
- **Campos nulos en cartas:** `level`, `playCost`, `dp`, `effect` e `inheritedEffect` pueden ser `null` (ej. Digi-Eggs, Tamers u Options). Tanto el backend como React deben manejar valores `null` o cadenas vacías de forma segura sin romper el renderizado.
- **Arquitectura de capas:** Nunca llamar al `Repository` directamente desde el `Controller`; pasar siempre por `Service`. Usar DTOs en endpoints de escritura o que involucren datos de usuario (`users`, `decks`).
- **CORS:** Mantener habilitado el acceso desde `http://localhost:5173` en desarrollo.
- **Sincronización Full-Stack:** Si cambias un campo en `model/` o una ruta en `controller/`, actualiza en la misma tarea las llamadas `fetch` y componentes afectados en `tcg-web/`.

---

## 6. Reglas Estrictas — Qué NO Hacer
1. **Secretos:** NUNCA leas, modifiques, expongas ni hagas commit de `tcg-api/src/main/resources/application.properties` (contiene contraseñas reales y está en `.gitignore`). Usa `application.properties.example` como referencia de configuración.
2. **Protección de datos en MySQL:**
   - NUNCA cambies `spring.jpa.hibernate.ddl-auto` a `create` o `create-drop` (borraría las cartas cargadas). Mantener `update` o `validate`.
   - NUNCA ejecutes sentencias destructivas (`DROP`, `TRUNCATE`, `DELETE` masivos) ni alteres tablas existentes sin aprobación explícita.
3. **Dependencias:** NO instales nuevos paquetes en `package.json` ni en `pom.xml` sin proponerlo y justificarlo antes.
4. **Imágenes:** En fase de desarrollo local se usan las URLs de `images.digimoncard.io`. No descargues imágenes masivamente ni cambies las URLs de la BD hasta llegar a la fase de producción definida en `docs/GDD.md`.
5. **Alcance acotado:** No refactorices archivos que no estén relacionados con la tarea solicitada.

---

## 7. Checklist Antes de Dar por Terminada una Tarea
- [ ] Si se tocó `tcg-api/`: `.\mvnw test-compile` termina sin errores.
- [ ] Si se tocó `tcg-web/`: `npm run lint` y `npm run build` terminan sin errores.
- [ ] Los campos JSON del backend coinciden exactamente con los que consume el frontend.
- [ ] Se han probado los casos borde (cartas sin DP, sin coste o sin efecto heredado).