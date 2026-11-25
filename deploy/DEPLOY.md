# Guía de Despliegue en Producción — Digimon Alysion TCG

Arquitectura de producción con **Docker Compose + Caddy 2 (HTTPS automático con Let's Encrypt)**:

- `web` (`caddy:2-alpine`): único contenedor con puertos públicos (`80`, `443/tcp`, `443/udp` HTTP/3). Sirve el frontend React compilado, las imágenes WebP desde `/srv/images/cards` y actúa como reverse proxy de `/api/*` hacia `api:8080`.
- `api` (`eclipse-temurin:17-jre-alpine`, usuario no-root): Spring Boot en perfil `prod` (`ddl-auto=validate`, `cookie-secure=true`). Sin puertos publicados al host.
- `db` (`mysql:8.4`): persistido en el volumen `mysql_data`. Sin puertos publicados al host.

---

## 1. Requisitos previos en el VPS (Ubuntu / Debian)

1. **DNS configurado**: apunta un registro `A` (y `AAAA` si tienes IPv6) de tu dominio (ej. `alysion.tudominio.com`) a la IP pública del VPS y espera a que propague.
2. **Firewall (UFW)** permitiendo solo SSH, HTTP y HTTPS:
   ```bash
   sudo ufw allow OpenSSH
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw allow 443/udp
   sudo ufw enable
   ```
3. **Docker Engine + Docker Compose v2** instalados en el VPS (`docker --version` y `docker compose version`).

---

## 2. Preparar el repositorio y el archivo `.env.prod`

```bash
sudo mkdir -p /opt/alysion
sudo chown "$USER:$USER" /opt/alysion
git clone <URL_DEL_REPO> /opt/alysion
cd /opt/alysion

cp .env.prod.example .env.prod
chmod 600 .env.prod
```

Genera secretos aleatorios fuertes en el propio VPS y edita `.env.prod`:

```bash
# Secreto JWT (>= 32 bytes Base64)
openssl rand -base64 32

# Contraseñas fuertes para MySQL
openssl rand -base64 24
openssl rand -base64 24

nano .env.prod
```

Verifica que coincidan:
- `SITE_ADDRESS=alysion.tudominio.com`
- `APP_CORS_ALLOWED_ORIGINS=https://alysion.tudominio.com`
- `SPRING_DATASOURCE_URL=jdbc:mysql://db:3306/alysion_tcg?sslMode=REQUIRED&serverTimezone=UTC`
- `VITE_KOFI_URL=https://ko-fi.com/tu_usuario` *(opcional; déjalo vacío si no deseas mostrar el botón)*

---

## 3. Subir imágenes WebP y volcado inicial de MySQL

Como `storage/` no se versiona en Git y `api` arranca con `spring.jpa.hibernate.ddl-auto=validate`, la base de datos debe tener el esquema y catálogo de cartas cargados **antes** de levantar `api`.

### 3.1. Exportar dump desde tu equipo local

```bash
mysqldump -u root -p --single-transaction --routines --triggers alysion_tcg | gzip -9 > alysion_init.sql.gz
```

### 3.2. Copiar imágenes y dump al VPS

```bash
# Desde tu equipo local:
rsync -avz --progress ./storage/cards/ usuario@IP_VPS:/opt/alysion/storage/cards/
scp alysion_init.sql.gz usuario@IP_VPS:/opt/alysion/
```

### 3.3. Arrancar solo MySQL e importar el dump inicial

```bash
cd /opt/alysion

# Levanta únicamente la base de datos y espera a que quede healthy
docker compose --env-file .env.prod up -d db
docker compose --env-file .env.prod ps

# Carga las variables de .env.prod en esta sesión e importa sin exponer la password en ps
set -a && source .env.prod && set +a
gunzip -c alysion_init.sql.gz | docker compose --env-file .env.prod exec -T \
  -e MYSQL_PWD="$MYSQL_PASSWORD" db mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"

# Borra el dump temporal tras confirmar la carga
rm -f alysion_init.sql.gz
```

---

## 4. Primer despliegue completo

```bash
cd /opt/alysion
docker compose --env-file .env.prod up -d --build
```

Comprueba el estado de los 3 contenedores y los logs de arranque:

```bash
docker compose --env-file .env.prod ps
docker compose --env-file .env.prod logs -f --tail=100
```

### Verificación rápida (smoke tests)

```bash
# Healthcheck a través de Caddy con HTTPS
curl -fsS https://alysion.tudominio.com/api/health

# Cabeceras de seguridad del frontend
curl -fsSI https://alysion.tudominio.com/

# Imagen WebP servida directamente por Caddy (Cache-Control inmutable)
curl -fsSI https://alysion.tudominio.com/images/cards/BD-01/BT1-001.webp

# Confirmar que ni 3306 ni 8080 escuchan públicamente en el host
ss -tulpn | grep -E ':(80|443|3306|8080)\b'
```

---

## 5. Configurar backups automáticos diarios (cron)

```bash
chmod +x /opt/alysion/deploy/backup-db.sh

# Prueba manual inmediata
/opt/alysion/deploy/backup-db.sh
ls -lh /opt/alysion/deploy/backups/
```

Añade la tarea diaria en `crontab -e` (03:30 UTC, retención de 7 días):

```cron
30 3 * * * /opt/alysion/deploy/backup-db.sh >> /var/log/alysion-backup.log 2>&1
```

### Cómo restaurar un backup

```bash
cd /opt/alysion
set -a && source .env.prod && set +a
gunzip -c deploy/backups/alysion_tcg_YYYYMMDD_HHMMSS.sql.gz | \
  docker compose --env-file .env.prod exec -T -e MYSQL_PWD="$MYSQL_PASSWORD" db \
  mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"
```

---

## 6. Procedimiento de actualización (sin perder datos ni certificados)

```bash
cd /opt/alysion

# 1. Backup preventivo antes de actualizar
./deploy/backup-db.sh

# 2. Traer últimos cambios de código
git pull --ff-only

# 3. Si hubo migraciones SQL o nuevas cartas/imágenes, sincronízalas antes de reiniciar api:
#    rsync -avz ./storage/cards/ usuario@IP_VPS:/opt/alysion/storage/cards/

# 4. Reconstruir y recrear solo lo necesario (conserva mysql_data y caddy_data)
docker compose --env-file .env.prod up -d --build

# 5. Verificar salud y limpiar imágenes huérfanas antiguas
docker compose --env-file .env.prod ps
docker image prune -f
```

> **IMPORTANTE:** Nunca ejecutes `docker compose down -v` en producción. La bandera `-v` elimina los volúmenes nombrados `mysql_data` (tu base de datos) y `caddy_data` (los certificados TLS de Let's Encrypt).
