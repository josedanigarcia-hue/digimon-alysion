# syntax=docker/dockerfile:1

# --- Stage 1: Compilación Maven con caché de dependencias ---
FROM eclipse-temurin:17-jdk-alpine AS build
WORKDIR /workspace

COPY mvnw pom.xml ./
COPY .mvn .mvn

# Normaliza CRLF (Windows -> Linux) y permisos de ejecución antes de descargar dependencias
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw dependency:go-offline -B

COPY src src
RUN ./mvnw package -DskipTests -B && cp target/*.jar /workspace/app.jar

# --- Stage 2: Runtime mínimo JRE 17 con usuario no-root ---
FROM eclipse-temurin:17-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S spring && adduser -S spring -G spring \
    && mkdir -p /app/storage/cards \
    && chown -R spring:spring /app

COPY --from=build --chown=spring:spring /workspace/app.jar /app/app.jar

USER spring:spring

ENV JAVA_OPTS="-Xms256m -Xmx512m"
EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
