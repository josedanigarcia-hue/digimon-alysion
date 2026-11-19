---
name: verify-project
description: Verifica compilación, linting, coherencia de contratos JSON y casos borde en el monorepo Digimon Alysion (tcg-api y tcg-web) antes de finalizar una tarea o hacer commit.
---

# Protocolo de Verificación — Digimon Alysion

Ejecuta únicamente los bloques correspondientes a las carpetas que se hayan modificado en la tarea actual (o ambos si el cambio es Full-Stack).

## 1. Verificación del Backend (`tcg-api/`)
1. Comprueba que las entidades en `model/` usan `jakarta.persistence.*` (nunca `javax.persistence.*`) y mantienen el mapeo `@Column(name = "...")` entre `snake_case` de MySQL y `camelCase` de Java.
2. Verifica que `application.properties` NO tiene cambios pendientes en Git y que `ddl-auto` no se ha cambiado a `create` ni `create-drop`.
3. Ejecuta desde `tcg-api/`:
   ```powershell
   .\mvnw test-compile