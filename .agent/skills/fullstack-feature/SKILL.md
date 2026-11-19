---

## 2. `.agent/skills/fullstack-feature/SKILL.md`

Asegura que cada vez que añadas una funcionalidad nueva (filtros avanzados, mazos, colección o usuarios), el agente construya todas las capas en orden y te explique el diseño antes de picar código.

```markdown
---
name: fullstack-feature
description: Guía paso a paso para diseñar e implementar nuevas funcionalidades Full-Stack en Digimon Alysion manteniendo sincronizados MySQL, Spring Boot (tcg-api) y React (tcg-web).
---

# Flujo de Nueva Funcionalidad Full-Stack

Sigue estas fases en orden estricto. No escribas código hasta completar la Fase 1 y recibir confirmación.

## Fase 1 — Análisis y Planificación (Obligatoria)
1. Lee `docs/GDD.md` para confirmar los requisitos funcionales y el esquema de tablas previsto para esta feature.
2. Revisa los archivos actuales afectados en `tcg-api/` y `tcg-web/`.
3. Presenta un plan conciso al usuario que incluya:
   - Cambios necesarios en base de datos (si aplica).
   - Archivos nuevos o modificados en `tcg-api/` (`model`, `dto`, `repository`, `service`, `controller`).
   - Componentes o servicios nuevos/modificados en `tcg-web/`.
   - Contrato exacto de la API (método HTTP, ruta, parámetros y ejemplo de respuesta JSON).
   - Breve explicación pedagógica de las decisiones técnicas elegidas.
4. Espera aprobación antes de modificar archivos.

## Fase 2 — Capa de Datos (Solo si hay tablas o columnas nuevas)
- Nunca ejecutes `DROP`, `TRUNCATE` ni modificaciones destructivas sobre `alysion_tcg`.
- Proporciona el script SQL limpio (`CREATE TABLE` / `ALTER TABLE`) documentado en `docs/sql/` si se requiere cambio de esquema, verificando integridad referencial (`FOREIGN KEY`) y claves primarias compuestas donde corresponda (`collections`, `deck_cards`).

## Fase 3 — Backend (`tcg-api/`)
Implementa estrictamente de abajo hacia arriba:
1. **`model/`**: Entidad JPA con `@Entity`, `@Table`, Lombok y `@Column` explícito para columnas `snake_case`.
2. **`dto/`** *(cuando aplique)*: Usa DTOs o `record` de Java 17 para peticiones `POST`/`PUT` y respuestas que no deban exponer entidades completas (especialmente `users` y `decks`).
3. **`repository/`**: Interfaz que extiende `JpaRepository` con métodos derivados o `@Query` claros.
4. **`service/`**: Toda la lógica de negocio y validaciones (ej. límite de 50 cartas de mazo principal, 0-5 Digi-Eggs, máximo 4 copias por `cardNumber`).
5. **`controller/`**: Endpoints REST delgados que deleguen siempre en `Service`, devolviendo códigos HTTP adecuados (`200`, `201`, `400`, `404`) y manteniendo `@CrossOrigin` para desarrollo local.

## Fase 4 — Frontend (`tcg-web/`)
1. Separa la lógica de llamadas HTTP si el archivo crece (ej. `src/services/api.js`) y divide la interfaz en componentes reutilizables dentro de `src/components/` en lugar de sobrecargar `App.jsx`.
2. Gestiona explícitamente los estados de carga (`loading`), error y resultados vacíos.
3. Aplica estilos con utilidades de Tailwind CSS v4 manteniendo la estética oscura actual (`slate-900` / `slate-800`, diseño responsive).
4. Si la feature incluye reglas de negocio (como el Deck Builder), valida en tiempo real en la interfaz para dar feedback inmediato, sin confiar solo en el cliente para la persistencia.

## Fase 5 — Cierre y Verificación
1. Ejecuta la skill `verify-project` para validar compilación, linting y coherencia JSON.
2. Actualiza el checklist de estado en `docs/GDD.md` marcando la funcionalidad completada si procede.