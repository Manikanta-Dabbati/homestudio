# HomeStudio Deployment Guide

This guide covers running HomeStudio with Docker Compose (recommended for production-like local or self-hosted deployments) and hardening it behind a TLS reverse proxy.

## Architecture

```text
Browser ──(HTTPS :443)──► Reverse Proxy (optional) ──► web (nginx:1.27-alpine, :80)
                                                          ├── /          -> React SPA static assets
                                                          ├── /api/*     -> backend (Spring Boot 3.5 / Java 21, :8081)
                                                          └── /v3/api-docs
                                                                             ├── MySQL 8.4 (:3306 internal)
                                                                             └── /data/assets (persistent volume)
```

- **Database:** MySQL 8.4 managed exclusively by Flyway migrations (`backend/src/main/resources/db/migration/V1__init.sql`). Hibernate schema auto-DDL is disabled (`ddl-auto: none`).
- **Asset Storage:** Stored behind the `AssetStorage` interface (`LocalFilesystemAssetStorage` writes UUID-keyed files into `HOMESTUDIO_ASSET_DIR`, defaulting to `/data/assets` inside the container). Never exposed via static file serving; every download passes through authenticated owner-checked `/api/assets/{id}/content`.
- **Ports:** By default `compose.yml` binds the Nginx frontend to host port `8080` (`COMPOSE_WEB_PORT`) and MySQL to optional host port `3307` (`COMPOSE_MYSQL_HOST_PORT`), deliberately avoiding host port `3306`.

## 1. Local / Self-Hosted Docker Compose Setup

1. Create `.env` from `.env.example` and replace placeholder passwords with strong random values:

```bash
cp .env.example .env
```

2. Review the variables in `.env`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `MYSQL_DATABASE` | `homestudio` | MySQL database name |
| `MYSQL_USER` | `homestudio` | Application DB user |
| `MYSQL_PASSWORD` | *(required)* | Application DB password (must match `DB_PASSWORD`) |
| `MYSQL_ROOT_PASSWORD` | *(required)* | MySQL root password |
| `COMPOSE_MYSQL_HOST_PORT` | `3307` | Optional host-mapped MySQL port (never binds `3306`) |
| `COMPOSE_WEB_PORT` | `8080` | Host port exposed by Nginx |

3. Build and start the stack:

```bash
docker compose up --build -d
```

4. Check container health:

```bash
docker compose ps
```

Once `mysql`, `backend`, and `web` report healthy/running, open `http://localhost:8080` (or your configured `COMPOSE_WEB_PORT`).

5. Stop containers (preserving database and uploaded assets):

```bash
docker compose down
```

To also remove named volumes (destructive — erases local database and uploaded assets):

```bash
docker compose down -v
```

## 2. External MySQL 8 Setup (Without Compose MySQL)

If running the Spring Boot JAR directly against an external MySQL 8 instance:

```bash
java -jar backend/target/backend-0.1.0-SNAPSHOT.jar \
  --spring.profiles.active=mysql \
  --DB_URL="jdbc:mysql://<host>:3306/homestudio?useSSL=true&serverTimezone=UTC" \
  --DB_USER="homestudio" \
  --DB_PASSWORD="<strong-password>" \
  --HOMESTUDIO_ASSET_DIR="/var/lib/homestudio/assets"
```

Flyway runs `V1__init.sql` automatically on first boot.

## 3. Reverse Proxy & TLS Hardening

When exposing HomeStudio on HTTPS behind Caddy, Nginx, or a cloud load balancer:

1. Terminate TLS at the reverse proxy and forward standard headers (`Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`).
2. Set `server.forward-headers-strategy=framework` and `server.servlet.session.cookie.secure=true` via environment variables (`SERVER_FORWARD_HEADERS_STRATEGY=framework`, `SERVER_SERVLET_SESSION_COOKIE_SECURE=true`) so session cookies (`HOMESTUDIO_SESSION`) are marked `Secure`, `HttpOnly`, and `SameSite=Lax`.
3. Keep `client_max_body_size 25m` (or at least `20m`) aligned with Spring Boot's multipart limits so custom GLB models up to 15 MB and high-resolution tracing images up to 10 MB upload cleanly.
4. Remove the `ports:` mapping on the `mysql` service in `compose.yml` when deploying on a public server so MySQL is reachable only on Docker's internal bridge network.
5. Disable Swagger UI in production if desired by setting `SPRINGDOC_SWAGGER_UI_ENABLED=false` and `SPRINGDOC_API_DOCS_ENABLED=false`.

## 4. Backup & Restore

### Database Backup (MySQL Volume)

```bash
docker compose exec -T mysql mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" > homestudio-backup.sql
```

### Database Restore

```bash
docker compose exec -T mysql mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" < homestudio-backup.sql
```

### Asset Volume Backup

```bash
docker run --rm -v homestudio_homestudio_assets_data:/data:ro -v "$(pwd)":/backup alpine \
  tar czf /backup/homestudio-assets.tar.gz -C /data .
```

Users can also export individual self-contained `.homestudio.json` project archives (including embedded custom GLBs and tracing images) directly from the **Export** modal or the **Dashboard**.

## 5. Production Security Checklist

- [ ] Strong unique `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD` set in `.env` (never committed to Git).
- [ ] `mysql` host port mapping removed on internet-facing hosts.
- [ ] HTTPS enforced with `SERVER_SERVLET_SESSION_COOKIE_SECURE=true`.
- [ ] Backend container runs as non-root `homestudio` user (configured in `backend/Dockerfile`).
- [ ] Automated daily backups configured for both `homestudio_mysql_data` and `homestudio_assets_data`.
- [ ] Verify `/api/auth/*` rate limiting and CSRF checks remain enabled (default in `SecurityConfig`).
