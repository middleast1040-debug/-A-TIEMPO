# NUZUN — Integración APIs gratuitas, Fase 1 (2026-11-20)

Copia local: `~/workspace/nuzun-fix/` (NO se tocó `~/workspace/nuzun-publicar/` ni GitHub, no hay push).
Verificado: `npx tsc --noEmit` → 0 errores · `npm run build` → OK · `vite preview` → HTTP 200.
Logo Opción 6: no se tocó. Pagos: `PAYMENTS_ENABLED=false` se mantiene, no se tocó nada de pagos.

## Regla de honestidad (la más importante de esta fase)

La app solo muestra **"EN VIVO"** cuando `liveTransitService` confirma posiciones
reales de un bus. En cualquier otro caso muestra **"Horario estimado · datos de
ejemplo, sin datos en vivo"**, como antes. Ningún servicio nuevo inventa datos.

## Qué se integró

### 1. Tránsito en vivo — `src/services/liveTransitService.ts` (nuevo)
- `fetchLiveVehicles()` / `getLiveArrivals()` / `getLiveStatus()`.
- Proveedores, en este orden: **Croma API** (REST JSON, clave gratis) y
  **GTFS-Realtime oficial de TransMilenio** (gratis, sin clave).
- La URL del feed GTFS-RT **no está hardcodeada**: se configura con
  `VITE_GTFS_RT_URL` con la URL *completa* del feed. La ruta exacta del
  endpoint NO está verificada (ver "Pendiente").
- El feed GTFS-RT da **posición, no ETA**: la ETA se calcula aquí con
  `estimateEtaFromPosition()` (haversine + velocidad media 20 km/h,
  mínimo 1 min, máximo 120 min). Es aproximada, no oficial.
- Sin variables configuradas → `source: 'estimado'` y la app sigue con el
  horario estimado de siempre.
- Limitación: el GTFS-RT es protobuf binario y no hay decodificador instalado;
  si el endpoint responde protobuf, el servicio devuelve `estimado` con
  `needsDecoder: true` (no inventa posiciones).

### 2. Clima y sismos — `src/services/weatherAlertsService.ts` (nuevo)
- **Open-Meteo** (sin clave, 10.000/día, solo uso no comercial): temperatura,
  condición en español, probabilidad de lluvia, viento. Cache en memoria 10 min.
- **USGS Earthquake API** (sin clave): sismos magnitud ≥ 4.0 a menos de 300 km
  de la ciudad. Cache 15 min.
- Si una API falla, devuelve `null` / `available: false` y la sección no se
  muestra. Fallo silencioso, nunca rompe la app.

### 3. Geocodificación — `src/services/geocodingService.ts` (nuevo)
- **Nominatim (OpenStreetMap)**, sin clave, solo Colombia (`countrycodes=co`):
  busca lugares/barrios en "¿A dónde vas?".
- Cumple la política de Nominatim: mínimo 1.100 ms entre peticiones,
  debounce de 400 ms, cache en memoria 10 min (máx. 50), AbortController.
- `CITY_VIEWBOXES`: prioriza resultados cerca de la ciudad elegida.
- Fallback instantáneo sin red: `searchLocalStations()` sobre las estaciones
  que la app ya conoce.

### 4. Push — `src/services/pushAlertsService.ts` (nuevo, preparado, NO configurado)
- FCM es gratis, pero no hay proyecto Firebase ni claves: `isPushConfigured()`
  es `false` y `requestPushSetup()` solo dice qué falta. La app no promete
  push que no existe. Las notificaciones web locales ya existentes
  (`src/utils/notifications.ts`) no se tocaron.

### 5. Mapa — `src/services/mapLibreMigration.ts` (nuevo, preparado, NO aplicado)
- El mapa actual sigue siendo **Leaflet + CARTO** (no se rompió nada).
- Deja documentado el plan a MapLibre GL + OpenFreeMap/CARTO ($0) y la
  función `getMapLibreStyleUrl()` (solo si se configura `VITE_MAPLIBRE_STYLE_URL`).
  No se instaló `maplibre-gl` en esta fase.

### 6. Integración en la interfaz (mínima, minimalista)
- `src/components/DepartureResultCard.tsx`: prop opcional `liveSource`.
  Pinta la píldora verde "● EN VIVO" solo si hay datos reales; si no, el texto
  de siempre ("Horario estimado · datos de ejemplo, sin datos en vivo").
- `src/components/FavoritesList.tsx`: prop opcional `liveSource`. Distintivo
  "En vivo" junto a "Favoritas" solo con datos reales.
- `src/components/LiveRoutePanel.tsx` (nuevo): panel discreto detrás de
  **"Más opciones"** con origen de los tiempos, "Clima en tu ruta"
  (Open-Meteo) y "Alertas sísmicas" (USGS). Si una API falla, esa línea no aparece.
- `src/components/QuickDestinationHub.tsx`: "¿A dónde vas?" ahora también
  sugiere lugares de Nominatim ("Lugares · OpenStreetMap", máx. 3, con debounce)
  debajo de las estaciones locales. Sin red, solo aparecen las locales.
- `src/App.tsx`: estado `liveSource` / `liveEtaMinutes` / `liveVehicleDistanceKm`;
  el efecto solo se dispara al cambiar ruta, origen o ciudad (no cada segundo,
  pese al temporizador de 1 s). Pasa `liveSource` a DepartureResultCard y
  FavoritesList, y monta `LiveRoutePanel` dentro de "Más opciones".
- `.env.example`: variables nuevas documentadas, todas opcionales y vacías
  (`VITE_GTFS_RT_URL`, `VITE_CROMA_API_URL`, `VITE_CROMA_API_KEY`,
  `VITE_NOMINATIM_EMAIL`, `VITE_MAPLIBRE_STYLE_URL`, `VITE_FIREBASE_*`).

### 7. Corrección de honestidad (pequeña, dentro de la fase)
- `src/services/gtfsColombiaService.ts` — `queryGtfsNextArrivals()` decía
  `is_realtime_gps: true` siendo una estimación por headway. Ahora es
  `false` y `gps_confidence_pct: 0`, con comentario. Ningún componente usaba
  esa función para pintar "EN VIVO", así que no cambia la UI.

## Cómo probar cada servicio

Sin variables configuradas (estado actual), todo debe verse como antes, más
las secciones nuevas que dependan de APIs sin clave:

```bash
cd ~/workspace/nuzun-fix
npx tsc --noEmit        # 0 errores
npm run build           # OK
npx vite preview        # http://localhost:4173/ → HTTP 200
```

- **En vivo sin configurar:** abrir la app, "Más opciones" → debe decir
  "Horario estimado · datos de ejemplo, sin datos en vivo". Nunca "EN VIVO".
- **Clima y sismos:** en "Más opciones" aparece "Clima en Bogotá: …°C · … ·
  lluvia …%" y "Sin sismos recientes cerca" (o la lista si los hay).
  Fuentes: Open-Meteo y USGS, sin clave.
- **Búsqueda de lugares:** en "¿A dónde vas?" escribir "Parque 93" (3+ letras):
  aparecen las estaciones locales y, si Nominatim responde, "Lugares ·
  OpenStreetMap" con hasta 3 resultados cerca de Bogotá.
- **Prueba rápida en Node (servicios, sin UI):** con `npx tsx` se comprobó
  `estimateEtaFromPosition` (1,7 km a 20 km/h → 5 min), `getLiveArrivals`
  sin configurar → `source: 'estimado'`, y USGS → 5 sismos recientes cerca
  de Bogotá con `available: true`.

### Limitaciones vistas al probar en esta máquina (no son errores del código)
- **Open-Meteo devolvió HTTP 429** ("Daily API request limit exceeded") en
  esta VM: la IP compartida agotó el límite diario de 10.000 llamadas.
  El servicio devuelve `null` y la sección de clima se oculta. En el
  teléfono/computador de Jose debería funcionar; si la app llega a mucho
  tráfico, el límite compartido de Open-Meteo puede quedarse corto y habría
  que cachear en el servidor o pasar a OpenWeatherMap (1.000/día).
- **Nominatim devolvió HTTP 403 en Node** ("Access denied") porque Node
  envía un User-Agent genérico; en el navegador el fetch lleva el User-Agent
  del navegador y el Referer de la app, por lo que debería funcionar.
  La búsqueda de lugares debe validarse en el navegador (vite preview),
  no con el test de Node.

## Qué quedó pendiente (Fase 2, no hacer sin confirmar)

1. **Ruta exacta del endpoint GTFS-RT de TransMilenio.** Confirmar en
   gtfs.transmilenio.gov.co o en el proyecto transmilenio-mcp qué ruta tiene
   cada feed (VehiclePositions / TripUpdates / ServiceAlerts) y poner la URL
   completa en `VITE_GTFS_RT_URL` en el despliegue. Sin eso, no hay "EN VIVO".
2. **Decodificador protobuf GTFS-RT.** Instalar `gtfs-realtime-bindings`
   (o equivalente) y decodificar el feed en `liveTransitService.ts`
   (`tryGtfsRtVehicles()` hoy devuelve `needsDecoder: true`).
3. **Clave gratis de Croma API.** Pedirla en su web y configurar
   `VITE_CROMA_API_URL` + `VITE_CROMA_API_KEY`. Es la vía más limpia
   (REST JSON) mientras no haya decodificador protobuf.
4. **FCM / Firebase.** Crear proyecto Firebase (Spark, gratis), configurar
   `VITE_FIREBASE_*`, registrar el token y enviar alertas desde el backend.
   Ver `pushAlertsService.ts`.
5. **Wompi (pagos).** No se tocó en Fase 1. Cuando se decida: Wompi 2,65% +
   $700 + IVA (QR/Nequi 1%), y Bre-B por llave/QR como vía barata. No cobrar
   pasaje por pasaje ($3.550): vender paquetes/recargas.
6. **MapLibre.** Instalar `maplibre-gl` y crear `TransitMapLibreContainer.tsx`
   en paralelo; sustituir Leaflet solo después de probarlo en claro y oscuro.
   Ver `mapLibreMigration.ts`.
7. **Otras ciudades.** No hay feed GTFS/GTFS-RT verificado para Medellín,
   Cali, Barranquilla, Cartagena o Bucaramanga: buscar cada ciudad en
   Mobility Database (https://mobilitydatabase.org/) antes de prometer
   "en vivo" fuera de Bogotá.
8. **Validación en navegador real.** Probar en el teléfono/navegador de Jose:
   clima (Open-Meteo), búsqueda de lugares (Nominatim) y el panel de
   "Más opciones". La prueba de Node no valida Nominatim (403) ni Open-Meteo
   (429 en esta IP compartida).
