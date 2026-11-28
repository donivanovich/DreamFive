# Registro de auditoría y reparación CI/CD y despliegue con Tailscale

Registro incremental de incidencias detectadas, causas raíz, cambios aplicados y comprobaciones verificadas en el pipeline CI/CD de **DreamFive** hacia la Raspberry Pi 5 (`linux/arm64`).

## Resumen del estado actual

| Componente                                           | Estado                                   | Evidencia                                           |
| ---------------------------------------------------- | ---------------------------------------- | --------------------------------------------------- |
| CI (`Calidad estática, build y pruebas unitarias`)   | Verificado (verde)                       | Run `46174907019` (`19fd11d`)                       |
| CI (`Pruebas de integración PostgreSQL + Redis`)     | Verificado (verde)                       | Run `46174907019` (`19fd11d`)                       |
| CI (`Validación Docker y auditoría de dependencias`) | Verificado (verde)                       | Run `46174907019` (`19fd11d`)                       |
| CI (`Pruebas E2E Playwright`)                        | Verificado (verde)                       | Run `46174907019` (`19fd11d`)                       |
| CD (`Publicar imágenes linux/arm64 en GHCR`)         | Verificado (verde, 5 imágenes)           | Run `46175250542` (`19fd11d`)                       |
| CD (`Desplegar en Raspberry Pi 5 (SSH)`)             | Bloqueado externamente en Tailscale ping | Job `141072915560`: `Ping host *** did not respond` |
| Gateway público (`dreamfive.donivanovich.dev`)       | Caído durante la prueba                  | HTTP `530` / Cloudflare `error code: 1033`          |

## Registro cronológico de cambios

### 1. Fallo de CI en `Calidad estática, build y pruebas unitarias`

- **Problema detectado:** El workflow `CI` falló en el run `46168815104` (commit `1ad082c`, `"fix: Update cd.yml"`), dentro del job `Calidad estática, build y pruebas unitarias` (job `141052324721`), concretamente en el paso 6 `Comprobar formato (Prettier)`. Como consecuencia, `Pruebas E2E (Playwright)` y el workflow `CD` (`46168982482`) quedaron omitidos (`skipped`).
- **Causa raíz:** Al editar `.github/workflows/cd.yml` en el commit `1ad082c` para añadir el paso de Tailscale, quedaron 10 espacios en blanco en las líneas vacías 224 y 232, incumpliendo `pnpm run format:check` (`prettier --check .`).
- **Archivo modificado:** `.github/workflows/cd.yml`
- **Solución aplicada:** Eliminación exclusiva de los espacios en blanco sobrantes en las líneas 224 y 232 manteniendo intacta la configuración del workflow.
- **Comprobaciones realizadas:**
  - `pnpm run format:check` → `All matched files use Prettier code style!`
  - `pnpm run db:validate`, `pnpm run build:packages`, `pnpm exec eslint . --max-warnings=0`, `pnpm -r --sort run typecheck`, `pnpm run build` → exit code `0`.
  - Pruebas unitarias locales (`@dreamfive/shared`, `@dreamfive/simulation-engine`, `@dreamfive/web`, `infrastructure/scripts/*.test.mjs`) → todas en verde.
- **Resultado:** Resuelto y verificado posteriormente en GitHub Actions (CI `46172759585` en verde completo).
- **Commit asociado:** `f5c2f03` (`fix(ci): format cd workflow to pass Prettier check`)

### 2. Endurecimiento de validación de secretos Tailscale y preflight TCP/22 + SSH

- **Problema detectado:** En `deploy-raspberry-pi` (`.github/workflows/cd.yml`):
  - Los secretos de Tailscale (`TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`) no se validaban antes de invocar `tailscale/github-action@v4`.
  - La IP del host de destino estaba fija (`ping: 100.108.96.126`) en lugar de referenciar `${{ secrets.DEPLOY_HOST }}`.
  - No existía una comprobación diferenciada entre conectividad Tailscale, apertura TCP del puerto SSH (`22`) y autenticación SSH con verificación estricta de clave de host.
  - Los comandos `ssh` y `scp` carecían de `-o BatchMode=yes` y `-o ConnectTimeout=15`.
- **Causa raíz:** Falta de validación previa (fail-fast) y de diagnósticos separados por capa (Tailscale vs TCP/22 vs SSH).
- **Archivo modificado:** `.github/workflows/cd.yml`
- **Solución aplicada:**
  - Reordenado el paso de validación de secretos antes de `tailscale/github-action@v4`, incluyendo `TS_OAUTH_CLIENT_ID` y `TS_OAUTH_SECRET`.
  - Configurado `ping: ${{ secrets.DEPLOY_HOST }}` para mantener una única fuente de verdad con el secreto `DEPLOY_HOST`.
  - Añadido el paso `Verificar conectividad TCP y autenticación SSH con Raspberry Pi 5` (prueba TCP mediante `/dev/tcp` con timeout + verificación SSH no interactiva con `StrictHostKeyChecking=yes`, comprobación de `docker` y `docker compose`).
  - Añadidos `-o BatchMode=yes -o ConnectTimeout=15` en todas las llamadas `ssh` y `scp`, conservando `StrictHostKeyChecking=yes` y el script remoto de despliegue/rollback sin cambios.
- **Comprobaciones realizadas:**
  - `pnpm run format:check` y `git diff --check` → exit code `0`.
  - CI `46172759585` (todos los jobs, incluido Playwright E2E) → `success`.
  - CD `46173107771` (`Publicar imágenes linux/arm64 en GHCR`) → `success` (5 imágenes publicadas).
- **Resultado:** CI y publicación GHCR verificados en verde; detectado el bloqueo siguiente en `deploy-raspberry-pi`.
- **Commit asociado:** `6ca1090` (`ci(cd): validate Tailscale secrets and add SSH TCP/22 preflight`)

### 3. Job `deploy-raspberry-pi` omitido (`skipped`) por alcance de `DEPLOY_ENABLED`

- **Problema detectado:** En el run CD `46173107771` (`6ca1090`), tras publicarse con éxito las 5 imágenes ARM64 en GHCR, el job `Desplegar en Raspberry Pi 5 (SSH)` (job `141066192264`) finalizó como `skipped` sin ejecutar ningún paso, pese a existir `DEPLOY_ENABLED=true`.
- **Causa raíz:** En GitHub Actions, la condición `if:` a nivel de job (`jobs.deploy-raspberry-pi.if`) se evalúa **antes** de asociar el `environment: production`. Por tanto, `vars.DEPLOY_ENABLED` en el `if:` del job solo consulta variables de repositorio/organización y devuelve cadena vacía cuando la variable está definida como Environment variable de `production`.
- **Archivo modificado:** `.github/workflows/cd.yml`
- **Solución aplicada:**
  - Se mantuvo en el `if:` del job únicamente el control de entrada manual (`github.event_name != 'workflow_dispatch' || inputs.deploy == true`).
  - Se añadió el paso inicial `deploy_gate` (`Comprobar si el despliegue automático está habilitado`) dentro del job —donde `environment: production` ya está cargado— leyendo `${{ vars.DEPLOY_ENABLED }}` y condicionando los pasos de despliegue a `steps.deploy_gate.outputs.enabled == 'true'`.
- **Comprobaciones realizadas:**
  - `pnpm run format:check` y `git diff --check` → exit code `0`.
  - CI `46174907019` → `success` completo.
  - CD `46175250542` → `publish-images` (`success`) y arranque efectivo de `deploy-raspberry-pi` (job `141072915560`): pasos `deploy_gate`, `checkout` y `Validar secretos obligatorios de Tailscale y despliegue SSH` completados en `success`.
- **Resultado:** Resuelto el skip silencioso del job de despliegue; desbloqueada la ejecución real contra Tailscale.
- **Commit asociado:** `19fd11d` (`fix(cd): evaluate DEPLOY_ENABLED inside production environment scope`)

### 4. Bloqueo externo detectado en conectividad Tailscale hacia la Raspberry Pi 5

- **Problema detectado:** En CD `46175250542` / job `141072915560`, el paso `Conectar GitHub Actions a Tailscale` autenticó el nodo efímero (`tag:ci`) vía OAuth, esperó 3 minutos en el `ping` y falló con la anotación:
  `Ping host *** did not respond`.
- **Evidencia complementaria:** De forma simultánea, `curl -sI https://dreamfive.donivanovich.dev/gateway-health` devolvió HTTP `530` con cuerpo `error code: 1033` (Cloudflare Tunnel sin conexión con el origen en la Raspberry Pi 5).
- **Causas posibles pendientes de verificación manual:**
  1. La Raspberry Pi 5 está apagada, sin acceso a internet o con `tailscaled`/`cloudflared` detenidos (coherente con Cloudflare `1033`).
  2. El secreto `DEPLOY_HOST` en el Environment `production` conserva la IP antigua desconectada (`100.109.42.65`) en lugar de `100.108.96.126`.
  3. La política ACL/Grants de Tailscale restringe el tráfico de nodos etiquetados (`tag:ci` no pertenece a `autogroup:member`) hacia `100.108.96.126`.

## Lista de verificación de permisos mínimos Tailscale (OAuth y ACL)

- **OAuth client en Tailscale:** conservar **únicamente** el permiso `Auth Keys (Write)` restringido a `tag:ci`. Eliminar cualquier otro scope innecesario (`Devices`, `Routes`, `DNS`, `Policy file`, etc.).
- **Política `tagOwners`:**
  ```json
  "tagOwners": {
    "tag:ci": ["autogroup:admin"]
  }
  ```
- **Regla ACL mínima recomendada para despliegue SSH desde CI:**
  ```json
  {
    "action": "accept",
    "src": ["tag:ci"],
    "dst": ["100.108.96.126:22"]
  }
  ```
  (Si la política global ya permite `src: ["*"]` hacia `dst: ["*:*"]`, el acceso ya está cubierto; si usa `autogroup:member`, es obligatorio añadir la regla anterior para `tag:ci`).
