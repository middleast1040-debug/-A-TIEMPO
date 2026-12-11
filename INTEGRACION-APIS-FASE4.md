# NUZUN — En vivo de verdad, de extremo a extremo (Fase 4, 2026-11-20)

Copia local: `~/workspace/nuzun-fix/` (NO se tocó `~/workspace/nuzun-publicar/` ni GitHub, no hay push).
Verificado: `npx tsc --noEmit` → 0 errores · `npm run build` → OK · `vite preview` → HTTP 200.
Pagos: `PAYMENTS_ENABLED=false` se mantiene, no se tocó nada de pagos. Sin anuncios ni Plus/premium.
Logo Opción 6 y wordmark `.nuzun-wordmark` intactos.

## La decisión (por qué esta vía)

Jose confió la elección técnica. La vía elegida es el **proxy del lado del
servidor en Vercel** (`api/vehicles.ts`), no Croma como vía principal:
- El feed GTFS-RT oficial es gratis, sin clave, y resultó estar **vivo y
  completo** (ver §1): 7.115 buses reales. Croma necesita clave gratis y su
  header de auth seguía sin confirmar.
- El único bloqueo era el CORS del feed (sin cabeceras
  Access-Control-Allow-Origin). El proxy lo resuelve: el fetch lo hace el
  servidor, el navegador solo habla con el mismo origen (`/api/vehicles`).
- Croma queda como fallback del proxy (si hay `CROMA_API_KEY` en el servidor)
  y como segunda vía del cliente, no como dependencia principal.

## 1) Verificado en vivo ANTES de escribir código (2026-11-20, ~22:34 -05)

- `https://gtfs.transmilenio.gov.co/positions.pb` → **HTTP 200, 824.932
  bytes**, `content-type: text/plain`, **sin** `Access-Control-Allow-Origin`
  (confirma el bloqueo CORS) y con `Cross-Origin-Resource-Policy: same-origin`.
- Decodificado con el decodificador de Fase 3 (`decodeGtfsRtVehicles`):
  **7.115 vehículos, 659 rutas**, timestamps frescos (solo 43 con más de
  10 min). Muestra: bus 10022 ruta 12820 en 4.7138, -74.0528.
- `tripupdates.pb` → HTTP 200, 8,8 MB. `alerts.pb` → HTTP 200, 109 KB.
  (El proxy solo usa positions.pb; tripupdates no hace falta para la ETA
  por posición y pesa 10× más.)
- **Mapeo código→route_id:** el feed solo trae routeId numéricos (H27 →
  '14079'). Se descargó el GTFS estático oficial (`GTFS.zip`,
  feed_version 1, 2026-01-01–2026-12-31, 1.057 rutas) y se cruzó
  `routes.txt` con los códigos de la app. Resultado: 11 códigos mapeados
  (H27→14079, Z8→13735, B18→13790, C15→3 ids, D20, F28, K43, 330, 2-1,
  16-3, M86→5 ids). **Sin mapeo (no están en el GTFS oficial, no se
  inventan): C115, A8-1, B1, E21.**
- Vehículos en vivo por ruta en ese momento: H27: 25, Z8: 33, C15: 44,
  B18: 14, D20: 22, F28: 25, K43: 10, 330: 41, 2-1: 3, 16-3: 3, M86: 0
  (22:40, probablemente fuera de servicio nocturno).
- Estilos MapLibre verificados (style.json v8, HTTP 200): OpenFreeMap
  Liberty (claro), Dark (oscuro), Positron y Bright. También el estilo
  CARTO Dark Matter GL (HTTP 200).

## 2) Proxy /api/vehicles.ts (nuevo, función serverless de Vercel)

- `GET /api/vehicles?route=H27&lat=4.6853&lon=-74.0572&limit=10`
  (`route` = código o routeId, `lat`/`lon` opcionales para los más
  cercanos, `limit` 1–500 por defecto 100, `source` auto|gtfs-rt|croma).
- Hace fetch server-side al feed (default verificado
  `https://gtfs.transmilenio.gov.co/positions.pb`, sobreescribible con
  `GTFS_RT_URL` del servidor), decodifica protobuf con
  gtfs-realtime-bindings y devuelve JSON pequeño:
  `{available:true, source:'gtfs-rt', count, total, vehicles:[{routeId,
  routeCode?, vehicleId, lat, lon, speedKmh?, timestampMs}], fetchedAt,
  cached}`.
- Cache en memoria 15 s de la lista completa (el feed se regenera cada
  60–75 s); filtro por ruta/distancia por petición. Cabecera
  `Cache-Control: public, s-maxage=15, stale-while-revalidate=30`.
- Honestidad: vehículos con timestamp de hace más de 10 min se descartan
  (el feed trae alguno aparcado); errores → **502
  `{available:false, reason}`** (nunca se inventan vehículos). 400 para
  coordenadas inválidas, 405 para no-GET.
- Fallback a Croma (POST, clave `CROMA_API_KEY` **del servidor**, nunca
  al cliente) solo si el feed GTFS falla y hay clave. Sin clave, no se
  intenta Croma.
- La tabla código→routeId está duplicada aquí a propósito (misma que
  `src/data/gtfsRouteIdsBogota.ts`): el proxy no puede importar de `src/`
  sin arrastrar código de cliente. Comentario de sincronización incluido.
- Sin nuevas dependencias: usa `gtfs-realtime-bindings` (ya estaba) y
  tipos mínimos de Vercel definidos en el archivo (sin `@vercel/node`).

## 3) Cliente: el proxy va primero — src/services/liveTransitService.ts

- Nuevo `tryProxyVehicles(routeCode, stopLat, stopLon)`: llama a
  `/api/vehicles` (mismo origen). Si el despliegue no tiene el proxy
  (vista previa local → 404) o falla, cae en silencio a lo siguiente.
- Orden en `fetchLiveVehicles()`: **1) proxy → 2) Croma directo →
  3) GTFS-RT directo**. `LiveVehiclesResult` ahora lleva `provider:
  'proxy' | 'croma' | 'gtfs-rt'`.
- Corregido `getLiveStatus()`: antes recomputaba provider/configured solo
  desde variables de entorno y borraba el resultado del proxy; ahora, si
  ya hubo un intento, devuelve ese estado tal cual.
- La regla de honestidad no cambia: solo "EN VIVO" con vehículo real.
  Ruta sin mapeo (C115) → estimado con su horario programado.

## 4) Mapa MapLibre como principal — con fallback a Leaflet

- `src/components/TransitMapLibreContainer.tsx` reescrito: estilo
  Liberty en claro / Dark en oscuro (verificados, §1), cambio de tema en
  vivo (observa la clase `dark` de `<html>`), corredores troncales,
  paradas GTFS, controles de zoom y "mi ubicación", y capa de **buses en
  vivo** desde `/api/vehicles` (solo Bogotá, centro del mapa, cada 30 s,
  insignia "N buses en vivo"; si el proxy falla, la capa queda vacía sin
  romper el mapa).
- `src/data/corridors.ts` (nuevo): corredores y centros por ciudad
  extraídos sin cambios de `TransitLeafletMapContainer.tsx`, para que
  ambos mapas dibujen exactamente lo mismo. El contenedor Leaflet ahora
  los importa de ahí.
- `src/components/CitiesExplorerTab.tsx`: MapLibre es el mapa principal;
  si `onError` avisa de que no cargó, se muestra Leaflet + CARTO
  (fallback). `RadarTacticoModal` NO se tocó: usa un iframe de Waze, no
  el contenedor Leaflet.
- `src/services/mapLibreMigration.ts`: plan marcado completado, con la
  nota de RadarTacticoModal.
- Costo: `maplibre-gl` queda en su propio chunk (1.102 kB, gzip 302 kB)
  por el import dinámico; no pesa la carga inicial.

## 5) Pruebas en vivo (todas con datos reales, 2026-11-20 ~22:40 -05)

Proxy servido en local con `tsx` (el handler real de `api/vehicles.ts`):
- `?route=H27&lat=4.6853&lon=-74.0572&limit=5` → 200, `total: 7105`,
  5 buses H27 ordenados por distancia (primero bus 45652 a ~0,5 km de
  Calle 100), `cached:false` en la 1ª y `cached:true` en las siguientes.
- `?route=Z8&limit=3` → 3 buses Z8. `?limit=3` sin filtros → 3 de 7.105.
- `?lat=999` → 400 `{available:false, reason:'coordenadas_invalidas'}`.
  POST → 405. `?source=croma` sin clave → 502 `{reason:'croma_sin_clave'}`.

Cadena completa del cliente (tsx, `fetch` apuntado al servidor local):
- `getLiveArrivals('h27','H27','Portal Usme', 4.6853, -74.0572, 8)` →
  **`source:'en_vivo', etaMinutes:1, vehicleDistanceKm:0, vehicleId:'45652'`**,
  `getLiveStatus()` → `{configured:true, provider:'proxy',
  lastReason:'proxy_ok'}`.
- `getLiveArrivals('c115','C115',...)` → `source:'estimado',
  etaMinutes:10` (su horario programado; no se inventa en vivo).

Verificación de build:
- `npx tsc --noEmit` → **0 errores** (se corrigieron 3: `line-cap`/
  `line-join` son `layout`, no `paint`; `LiveStatus.provider` sin
  'proxy'; `MapLibrePlan.currentSdk` sin 'maplibre-gl').
- `npm run build` → **OK** (aviso preexistente de chunk grande;
  maplibre-gl en chunk propio).
- `vite preview` → **HTTP 200** (página y `/assets/nuzun-n-nocturno.png`).

## Archivos cambiados

Creados:
- `api/vehicles.ts` (proxy serverless Vercel)
- `src/data/gtfsRouteIdsBogota.ts` (mapeo código→routeId, GTFS oficial)
- `src/data/corridors.ts` (corredores compartidos Leaflet/MapLibre)
- `INTEGRACION-APIS-FASE4.md` (este archivo)

Modificados:
- `src/services/liveTransitService.ts` (proxy primero, provider, getLiveStatus, filtro 10 min)
- `src/components/TransitMapLibreContainer.tsx` (estilos día/noche, corredores, buses en vivo, onError)
- `src/components/TransitLeafletMapContainer.tsx` (importa corredores compartidos)
- `src/components/CitiesExplorerTab.tsx` (MapLibre principal + fallback Leaflet)
- `src/services/mapLibreMigration.ts` (plan completado)
- `.env.example` (GTFS_RT_URL / CROMA_API_KEY del servidor, feed verificado)

No tocados: `~/workspace/nuzun-publicar/`, GitHub, pagos
(`PAYMENTS_ENABLED=false`), anuncios, Plus/premium, logo, wordmark.
Interfaz sigue minimalista max-w-xl, un solo acento #2E8CFF.

## Cómo probar

```bash
cd ~/workspace/nuzun-fix
npx tsc --noEmit        # 0 errores
npm run build           # OK
npx vite preview        # http://localhost:4173/ → HTTP 200
```

- **En local (vite preview/dev):** `/api/vehicles` NO existe (Vite no
  sirve funciones serverless), así que la app cae a estimado salvo que
  haya `VITE_CROMA_API_KEY` o `VITE_GTFS_RT_URL`. Esto es esperado: el
  en vivo por proxy solo funciona desplegado en Vercel.
- **En Vercel (desplegado):** abrir la app, elegir H27 y una parada →
  "● EN VIVO" con ETA real; "Más opciones" → origen "proxy". Probar
  directo: `https://<dominio>/api/vehicles?route=H27&limit=3` → JSON
  con buses reales. En "Ciudades" → el mapa MapLibre muestra puntos
  azules (buses en vivo) en Bogotá.
- **Proxy en local (sin desplegar):** `npx tsx` con un servidor mínimo
  que importe `api/vehicles.ts` (como se hizo en esta fase) y
  `curl "http://127.0.0.1:4317/api/vehicles?route=H27&limit=3"`.

## Qué quedó pendiente

1. **Desplegar en Vercel y probar `/api/vehicles` allí**: el proxy solo
   se probó en local con `tsx`; en Vercel hay que confirmar que la
   función arranca (Node 22, `gtfs-realtime-bindings` incluido) y que
   responde en <10 s. Sin despliegue, el en vivo por proxy no existe.
2. **Validación visual por Jose** en su teléfono: mapa MapLibre en claro
   y oscuro (estilos, corredores, buses en vivo), y la píldora EN VIVO
   en H27/Z8/B18.
3. **M86 con 0 buses** a las 22:40: verificar en horario diurno si el
   mapeo (5 routeIds) es correcto o si esa ruta usa otros ids.
4. **Croma**: sigue sin clave; solo hace falta como respaldo si el feed
   GTFS cae. Header `Authorization: Bearer` sin confirmar en vivo.
5. **Heredado:** clave OpenAQ, URL GBFS Tembici, FCM/Firebase,
   Wompi/Bre-B (pagos, no tocados), feeds GTFS de Medellín/Cali/
   Barranquilla/etc. sin verificar (Mobility Database).
6. **tripupdates.pb** (8,8 MB): no se usa; si algún día se quiere la
   hora oficial de llegada por parada, habría que evaluar su
   `stop_id` (Fase 3: no fiable desde nov-2026).
