# Despliegue del servidor OpenTripPlanner (OTP) para D' UNA

Guía exacta para poner en marcha el planeador multimodal completo
(origen → destino con transbordos verificados). Sin este servidor, la
app solo muestra opciones **estimadas con datos locales** — eso es
intencionado y honesto: el cliente OTP (`src/services/multimodalService.ts`)
devuelve `otp_no_configurado` mientras `VITE_OTP_URL` no exista.

> Estado: **pendiente**. No hay VPS ni servidor OTP desplegado.
> Todo lo de esta guía es trabajo por hacer, no trabajo hecho.

## 1. Qué es y qué hace falta

| Pieza | Detalle |
|---|---|
| Servidor | OpenTripPlanner 2.x (OTP2), imagen Docker oficial `opentripplanner/opentripplanner` |
| Datos de transporte | GTFS oficial de Bogotá: `https://gtfs.transmilenio.gov.co/GTFS.zip` (la misma fuente de `public/data/bogota-stops.json`) |
| Datos de calles | Extracto OSM PBF de Colombia de Geofabrik: `https://download.geofabrik.de/south-america/colombia-latest.osm.pbf` |
| VPS | 2 vCPU / 4 GB RAM mínimo para servir; 8 GB RAM recomendados para construir el grafo sin sustos |
| Disco | 25 GB SSD (PBF ~0,6–1 GB, grafo construido ~1–2 GB, sistema y Docker) |
| Puertos | 8080 (OTP). En producción, solo 80/443 públicos, con proxy inverso |

OTP no cabe en el plan gratuito de Vercel (es un proceso Java con
varios GB de RAM y un grafo en disco): necesita un VPS pequeño
siempre encendido. La app (Vercel) solo lo consume por HTTP.

## 2. Preparar el VPS

Ejemplo con Ubuntu 24.04 (cualquier VPS con Docker sirve):

```bash
# 1. Docker
sudo apt update && sudo apt install -y docker.io docker-compose-plugin curl jq
sudo usermod -aG docker $USER   # volver a entrar a la sesión para que aplique

# 2. Carpeta de datos (aquí vive todo lo que OTP necesita)
mkdir -p /srv/otp
cd /srv/otp

# 3. GTFS oficial de Bogotá (se actualiza cada semana; ver §7)
curl -L -o GTFS.zip https://gtfs.transmilenio.gov.co/GTFS.zip
unzip -l GTFS.zip | head   # debe listar stops.txt, routes.txt, trips.txt, stop_times.txt…

# 4. Calles de Colombia (extracto Geofabrik; ~0,6–1 GB, tarda unos minutos)
curl -L -o colombia-latest.osm.pbf https://download.geofabrik.de/south-america/colombia-latest.osm.pbf
ls -lh   # GTFS.zip + colombia-latest.osm.pbf en /srv/otp
```

> Solo Bogotá al inicio: el PBF es de todo Colombia porque Geofabrik
> no publica extracto solo-Bogotá; el grafo resultante cubre el país,
> pero la app solo consulta Bogotá. Si el grafo pesa demasiado, el
> paso siguiente es recortar el PBF a Bogotá con `osmium` (ver §8).

## 3. Construir el grafo (una vez, y cada vez que cambien los datos)

OTP combina GTFS + OSM en un archivo `graph.obj`. La construcción
tarda **10–30 min** para Colombia y necesita memoria: dale al menos
4 GB de heap.

```bash
cd /srv/otp
docker run --rm \
  -v /srv/otp:/var/otp \
  -e JAVA_OPTS="-Xmx6G" \
  opentripplanner/opentripplanner:2.7.0 \
  --build --save
```

Qué hace cada parte:

- `-v /srv/otp:/var/otp`: OTP lee `GTFS.zip` y `colombia-latest.osm.pbf` de ahí y escribe `graph.obj` ahí.
- `-e JAVA_OPTS="-Xmx6G"`: heap de Java (usa 6 GB si el VPS tiene 8 GB; con 4 GB de RAM usa `-Xmx3G` y ten paciencia).
- `--build --save`: construye el grafo y lo guarda, sin servir todavía.
- Fija el tag (`:2.7.0`) en vez de `:latest` para que una actualización no cambie el servidor sin avisar. Antes de desplegar, confirma el último tag estable en <https://hub.docker.com/r/opentripplanner/opentripplanner> y en <https://docs.opentripplanner.org>.

Si la construcción falla por memoria, el error típico es
`java.lang.OutOfMemoryError: Java heap space`: sube la RAM del VPS
o recorta el PBF a Bogotá (§8) y reintenta.

## 4. Servir OTP (siempre encendido)

`docker-compose.yml` en `/srv/otp`:

```yaml
services:
  otp:
    image: opentripplanner/opentripplanner:2.7.0
    container_name: duna-otp
    restart: unless-stopped
    environment:
      JAVA_OPTS: "-Xmx3G"
    volumes:
      - /srv/otp:/var/otp
    ports:
      - "127.0.0.1:8080:8080"   # solo local; el público lo sirve el proxy (§5)
    command: --load --serve
```

```bash
cd /srv/otp
docker compose up -d
docker logs -f duna-otp   # espera a "Grizzly server running" / "OTP started"
```

- `--load --serve`: carga `graph.obj` y sirve la API. El arranque tarda 1–3 min.
- `restart: unless-stopped`: si el VPS se reinicia, OTP vuelve solo.
- `JAVA_OPTS: "-Xmx3G"` para servir (menos que para construir). Con 4 GB de RAM total, no subas de 3 GB: el sistema y Docker necesitan el resto.

## 5. Exponerlo con HTTPS (proxy inverso)

OTP no tiene autenticación: **nunca expongas el puerto 8080 a
internet directamente**. Pon delante Caddy (HTTPS automático) o Nginx.

Ejemplo con Caddy (en el mismo VPS):

```bash
sudo apt install -y caddy
```

`/etc/caddy/Caddyfile`:

```caddy
otp.duna.app {
    reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo systemctl reload caddy
```

- Cambia `otp.duna.app` por el dominio real y apunta su DNS (registro A) a la IP del VPS.
- Caddy emite el certificado Let's Encrypt solo. Con Nginx, usa Certbot.
- Opcional: limita el ritmo de peticiones en el proxy para que un abuso no tumbe el VPS.

## 6. Apuntar la app (D' UNA) al servidor

La app lee la URL en tiempo de compilación desde la variable
`VITE_OTP_URL`. Es la URL pública del proxy, **sin barra final y sin
`/otp/...`** (el cliente añade la ruta).

```bash
# .env.production (local, no se sube al repo) o variable en Vercel
VITE_OTP_URL=https://otp.duna.app
```

En Vercel: Dashboard del proyecto → Settings → Environment Variables
→ añadir `VITE_OTP_URL` → **redeploy** (las variables `VITE_*` se
incrustan al compilar; cambiar el valor sin redeplegar no hace nada).

Comprobación en la app: abre el Planeador multimodal y busca
cualquier opción. Si el servidor responde, las tarjetas dicen
**"En vivo · OTP"**; si no, dicen "Estimado · datos locales" y aparece
el aviso de que el planeador completo llega cuando el servidor esté
listo.

## 7. Verificación (con curl, antes de tocar la app)

```bash
# 1. El servidor está vivo (OTP2 expone salud en /otp/actuators/health)
curl -s http://127.0.0.1:8080/otp/actuators/health

# 2. El router existe y tiene datos cargados
curl -s http://127.0.0.1:8080/otp/routers/default | jq '{routerId, numberOfStops, numberOfRoutes}'

# 3. Plan de ejemplo: Estación Calle 100 → Portal Usme (Bogotá)
curl -s "http://127.0.0.1:8080/otp/routers/default/plan?fromPlace=4.6853,-74.0572&toPlace=4.5721,-74.1224&mode=WALK,TRANSIT&numItineraries=3" \
  | jq '{itinerarios: (.plan.itineraries | length), primero: .plan.itineraries[0] | {duracion_min: (.duration / 60 | floor), transbordos: .transfers, tramos: [.legs[] | {modo: .mode, ruta: (.routeShortName // "-"), de: .from.name, a: .to.name}]}}'

# 4. Lo mismo, pero contra la URL pública (HTTPS)
curl -s "https://otp.duna.app/otp/routers/default/plan?fromPlace=4.6853,-74.0572&toPlace=4.5721,-74.1224&mode=WALK,TRANSIT&numItineraries=3" \
  | jq '.plan.itineraries | length'
```

Éxito = el paso 3 devuelve 3 itinerarios con tramos `TRANSIT`
(ruta + parada de origen/destino) y al menos uno con transbordo
cuando el trayecto lo pide. Si devuelve `{"error": ...}` o
`itineraries: []`, revisa los logs (`docker logs duna-otp`) y que
`graph.obj` se haya construido con el GTFS vigente.

## 8. Actualizar los datos (cada semana)

El GTFS de TransMilenio cambia (rutas, frecuencias, paradas). Sin
actualizarlo, el planeador se queda viejo sin avisar.

```bash
cd /srv/otp
curl -L -o GTFS.zip https://gtfs.transmilenio.gov.co/GTFS.zip
docker compose stop otp
docker run --rm -v /srv/otp:/var/otp -e JAVA_OPTS="-Xmx6G" \
  opentripplanner/opentripplanner:2.7.0 --build --save
docker compose up -d
# Verificar con el curl del §7, paso 3, antes de darlo por bueno.
```

Automatizar: un cron semanal que haga lo anterior y, si el build
falla, **no reinicie el contenedor** (deja el grafo viejo sirviendo
antes que ningún grafo).

### Opcional: recortar el PBF a Bogotá (si el VPS va justo)

```bash
sudo apt install -y osmium-tool
osmium extract --bbox -74.25,4.45,-73.95,4.85 \
  -o bogota.osm.pbf colombia-latest.osm.pbf
# Usa bogota.osm.pbf en lugar de colombia-latest.osm.pbf al construir.
```

El recorte baja mucho la memoria y el tiempo de build, a cambio de
que el grafo solo cubra Bogotá (suficiente para el lanzamiento).

## 9. Costo mensual estimado (VPS pequeño, 2026 — verificar al contratar)

| Proveedor | Plan orientativo | Costo aprox. |
|---|---|---|
| Hetzner | CX22 (2 vCPU / 4 GB) | ~€4–5/mes |
| Hetzner | CX31 (2 vCPU / 8 GB, recomendado para construir) | ~€7–8/mes |
| DigitalOcean / Linode | 2 vCPU / 4 GB | ~$12–24/mes |
| Oracle Cloud | Ampere gratuito (hasta 2 OCPU / 12 GB — cupo Always Free vigente desde el 15 jun 2026; crear la instancia `duna-otp` con 2 OCPU / 12 GB, no con 4/24) | $0 |

A eso se suma el dominio (~$10–15/año) si aún no existe. El
certificado HTTPS (Let's Encrypt vía Caddy) es gratis. OTP en sí es
código abierto, sin licencia.

Recomendación: empezar con 2 vCPU / 4 GB (~€4–5/mes) y recortar el
PBF a Bogotá (§8); si el build no cabe, subir a 8 GB solo para el
día de construcción o quedarse en 8 GB.

## 10. Qué NO hace este despliegue (fase 2)

- **Tiempos en vivo (GTFS-Realtime):** este OTP planifica con
  horarios GTFS. Para llegadas en vivo hay que añadir al `otp-config.json`
  un actualizador de GTFS-Realtime con los feeds de TransMilenio
  (posiciones de vehículos y alertas) y reconstruir el grafo. No es
  requisito para el planeador: sin él, las opciones OTP son por
  horario, y la app lo etiqueta como tal.
- **Otras ciudades:** el GTFS aquí es solo Bogotá. Cada ciudad
  necesita su GTFS y su PBF (o un grafo por ciudad) antes de
  planificar fuera de Bogotá. La app seguirá mostrando "estimado"
  donde no haya grafo.
- **Analítica o cuentas:** OTP no guarda quién consulta qué; no hay
  nada que configurar en ese frente.

## 11. Resumen de verificación final

- [ ] `docker logs duna-otp` sin errores y grafo cargado.
- [ ] `curl` del §7, paso 3, devuelve 3 itinerarios Calle 100 → Portal Usme.
- [ ] `https://otp.duna.app/otp/routers/default/plan?...` responde igual desde internet.
- [ ] `VITE_OTP_URL=https://otp.duna.app` en Vercel + redeploy.
- [ ] En la app, el Planeador multimodal muestra tarjetas **"En vivo · OTP"**.
- [ ] Cron semanal de actualización del GTFS (§7/§8) activo.

## Referencias

- OTP2 — documentación oficial: <https://docs.opentripplanner.org>
- OTP2 — imagen Docker: <https://hub.docker.com/r/opentripplanner/opentripplanner>
- GTFS Bogotá: <https://gtfs.transmilenio.gov.co/GTFS.zip>
- OSM Colombia (Geofabrik): <https://download.geofabrik.de/south-america/colombia-latest.osm.pbf>
- Cliente OTP en la app: `src/services/multimodalService.ts` (`fetchOtpPlan`, `VITE_OTP_URL`)
- UI del planeador: `src/components/MultimodalPlanner.tsx`
