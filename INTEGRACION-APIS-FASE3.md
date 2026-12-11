# NUZUN — Tipografía del wordmark + Integración APIs gratuitas, Fase 3 (2026-11-20)

Copia local: `~/workspace/nuzun-fix/` (NO se tocó `~/workspace/nuzun-publicar/` ni GitHub, no hay push).
Verificado: `npx tsc --noEmit` → 0 errores · `npm run build` → OK · `vite preview` → HTTP 200 (página y logo).
Pagos: `PAYMENTS_ENABLED=false` se mantiene, no se tocó nada de pagos. Sin anuncios ni Plus/premium.

## 1) TIPOGRAFÍA DEL WORDMARK — sí, con la misma del logo

Jose preguntó si el escrito NUZUN puede ir con la misma tipografía del
logo. Respuesta sí, y ya está hecho:

- El logo es Opción 6 (sheet que envió Jose,
  `~/workspace/nuzun-brand/logo-oficial-option6-azul-blanco.png`). La
  palabra NUZUN debajo de la N es una sans geométrica gruesa, mayúsculas,
  peso extra-bold, tracking ajustado.
- No hay archivo de fuente del logo (es imagen generada), así que se usa
  la más cercana que ya tiene la app: **'Plus Jakarta Sans'**, que ya
  carga `index.html` en pesos 400–800 (el 800 ya venía incluido).
- Nueva clase `.nuzun-wordmark` en `src/index.css`: font-family
  'Plus Jakarta Sans', font-weight 800, letter-spacing -0.02em,
  line-height 1, text-transform uppercase, color var(--text-primary).
  Se usa en `src/components/Header.tsx` (con `text-base`, mismo tamaño
  que antes) y en `src/components/Logo.tsx` (variante `showText`).
  Mismo tamaño y mismo color en claro y oscuro.
- La N real no se tocó: misma imagen `/assets/nuzun-n-nocturno.png`,
  sin cuadro, con la sombrita pequeña en claro.

## 2) Decodificador GTFS-Realtime de verdad (a)

- Instalado `gtfs-realtime-bindings` 2.2.0 (51 paquetes, protobufjs).
- `src/services/liveTransitService.ts`: nueva función exportada
  `decodeGtfsRtVehicles(buffer)` que decodifica un FeedMessage protobuf
  con `FeedMessage.decode()` y devuelve vehículos {vehicleId, routeId,
  lat, lon, speedKmh, timestampMs}. `tryGtfsRtVehicles()` ya no devuelve
  `needsDecoder: true`: si el feed responde protobuf, lo decodifica; si
  la decodificación falla, devuelve `estimado` con reason
  `gtfs_rt_decode_error`. El `needsDecoder` del estado queda solo por
  compatibilidad y ahora siempre es false.
- Dos trampas encontradas y corregidas al probar:
  1. El paquete es **CommonJS** (`module.exports = $root`): un
     `import { transit_realtime }` compila en tsc pero revienta en
     runtime ("does not provide an export named"). Hay que usar el
     import por defecto y acceder a `.transit_realtime`. Quedó
     documentado en el comentario del import.
  2. protobufjs decodifica los uint64 (timestamp) como objeto **Long**,
     no como number: sin convertirlo con `.toNumber()` la hora real del
     bus se perdía (caía a Date.now()). Ahora `epochSecondsToMs()`
     soporta number y Long.
  3. `position.speed` viene en **m/s** en el feed → se convierte a km/h
     (×3.6).
- Prueba con `tsx` (sin red): se codificó un FeedMessage real con 2
  vehículos y se decodificó con el servicio: 2 vehículos, routeId y
  vehicleId correctos, speed 5.5 m/s → 19.8 km/h, timestamp
  1795212000 s → 1795212000000 ms exactos. Sin variables configuradas,
  `getLiveArrivals` sigue devolviendo `source: 'estimado'`.
- Costo: el bundle JS pasó de ~611 kB a ~813 kB (gzip ~206 kB) por
  protobufjs. Es el precio del "EN VIVO" real; si pesa demasiado, la
  alternativa es seguir por Croma (REST JSON, sin protobuf).

## 3) Ruta exacta del endpoint GTFS-RT de TransMilenio (b) — intento documentado

Se buscó en fuentes públicas (búsqueda web + lectura en vivo de las
páginas oficiales el 2026-11-20):

- **Verificado en vivo:** https://gtfs.transmilenio.gov.co/ responde
  ("GTFS - Transmilenio", con contacto radicacion@transmilenio.gov.co).
- **Verificado en vivo:** `docs/arquitectura.md` del proyecto
  transmilenio-mcp (PRestrepo2312/transmilenio-mcp, GitHub) muestra bajo
  ese dominio los archivos `positions.pb`, `tripupdates.pb` y
  `alerts.pb`, y que el feed se regenera cada 60–75 s, sin `stop_id`
  fiable desde el 10-nov-2026 (solo posición, ruta y bus son
  confiables) y sin tiempos de llegada (hay que estimarlos).
- **NO verificado:** la URL completa de cada feed con un fetch en vivo
  (la raíz del dominio no lista los archivos en el texto que devuelve).
  Por eso, como pide la tarea, **NO se inventó la URL**:
  `VITE_GTFS_RT_URL` sigue vacío en `.env.example` y el comentario
  documenta lo verificado.
- **Hallazgo importante (mismo documento):** el feed **NO envía
  cabeceras CORS** ("Versión del mapa para GitHub Pages con un proxy
  CORS (el feed no envía cabeceras CORS)"). Un fetch directo desde el
  navegador fallará aunque la URL sea correcta. En la PWA la vía
  práctica es **Croma API o un proxy/servidor**, no el feed directo.
- **Croma verificado en vivo** (docs.usecroma.com, 2026-11-20):
  `POST /co/transmilenio/vehicles/v1` con body JSON
  `{route, page, per_page}` y respuesta `vehicles[]` con `latitude`,
  `longitude`, `speed_kmh`, `route_id`, `route_code`, `live` y `notice`.
  La base es https://api.croma.run (README de
  croma-labs/transmilenio-live). `tryCromaVehicles()` se corrigió de GET
  a **POST** con body JSON y header `Authorization: Bearer <key>`; el
  header exacto de auth queda por confirmar contra `lib/croma.ts` del
  repo (si falla, el servicio cae a `estimado`, nunca inventa).
  `.env.example` documenta que `VITE_CROMA_API_URL` admite la base o la
  URL completa del endpoint.

## 4) Reporte en 2 toques para superar a Moovit+ / MoviliXa (c)

- Nuevo `src/services/routeReportsService.ts`: tipos
  `'lleno' | 'tarde' | 'no_paso'` con etiquetas "Bus lleno" /
  "Llega tarde" / "No pasó". Guarda en localStorage
  (`nuzun_reportes_v1`, máx. 100, poda a 7 días) con timestamp y ruta.
  Funciones: `saveReport()`, `getTodayReports()`,
  `getTodayReportCounts()`, `getMyLastReportToday()`.
- Honestidad: todo vive SOLO en el teléfono de quien reporta, sin
  backend, sin cuentas. La UI dice "tus reportes hoy en H27: N", nunca
  un conteo de otros usuarios que no existe.
- `src/components/DepartureResultCard.tsx`: botón discreto "Reportar"
  (icono Flag) junto a "Ver detalle". Al tocarlo salen 3 chips; al
  elegir uno se guarda y se muestra "Gracias · tus reportes hoy en
  H27: N · último: …". Sin backend, sin saturar la pantalla principal.

## 5) Contenedor MapLibre en paralelo (d)

- Instalado `maplibre-gl` 6.19.0.
- Nuevo `src/components/TransitMapLibreContainer.tsx`: mismos props que
  el contenedor Leaflet (cityId, cityName, originStop, destinationStop,
  height). Import dinámico de `maplibre-gl` para no pesar el bundle
  mientras no se usa; estilo de `VITE_MAPLIBRE_STYLE_URL` o, por
  defecto, Liberty de OpenFreeMap
  (https://tiles.openfreemap.org/styles/liberty, $0 sin clave). Dibuja
  las paradas GTFS de la ciudad como puntos GeoJSON (origen verde,
  destino rojo, resto azul #2E8CFF).
- **NO cableado:** nada lo importa todavía; App.tsx sigue con Leaflet +
  CARTO. El build no lo incluye en el bundle (solo tsc lo revisa);
  para activarlo hay que importarlo y probarlo en claro y oscuro.
  El estilo oscuro propio queda pendiente de confirmar en OpenFreeMap /
  CARTO (hoy usa Liberty en ambos modos).
- `src/services/mapLibreMigration.ts`: plan actualizado a Fase 3.

## Archivos cambiados

Creados:
- `src/services/routeReportsService.ts`
- `src/components/TransitMapLibreContainer.tsx`
- `INTEGRACION-APIS-FASE3.md` (este archivo)

Modificados:
- `src/index.css` (clase `.nuzun-wordmark`)
- `src/components/Header.tsx` (wordmark con `.nuzun-wordmark`)
- `src/components/Logo.tsx` (wordmark con `.nuzun-wordmark`; comentario actualizado)
- `src/components/DepartureResultCard.tsx` (botón "Reportar" + conteo)
- `src/services/liveTransitService.ts` (decodificador protobuf, Croma POST, comentarios de verificación)
- `src/services/mapLibreMigration.ts` (plan actualizado a Fase 3)
- `.env.example` (comentarios GTFS-RT y Croma con lo verificado)
- `package.json` / `package-lock.json` (`gtfs-realtime-bindings` 2.2.0, `maplibre-gl` 6.19.0)

No tocados: `~/workspace/nuzun-publicar/`, GitHub, pagos
(`PAYMENTS_ENABLED=false`), anuncios, Plus/premium. Interfaz sigue
minimalista max-w-xl, un solo acento #2E8CFF.

## Cómo probar

```bash
cd ~/workspace/nuzun-fix
npx tsc --noEmit        # 0 errores
npm run build           # OK (bundle JS ~813 kB, aviso preexistente de chunk grande)
npx vite preview        # http://localhost:4173/ → HTTP 200 (página y logo)
```

- **Wordmark:** abrir la app en claro y en oscuro: "NUZUN" junto a la N
  se ve grueso (800), con tracking ajustado, mismo tamaño y color en los
  dos modos. La N no cambió.
- **Reporte:** en la tarjeta de salida, tocar "Reportar" → elegir
  "Bus lleno" (o las otras dos) → aparece "Gracias · tus reportes hoy
  en H27: 1". Recargar: el conteo de hoy sigue (localStorage).
- **Decodificador (sin red):** la prueba `tsx` descrita arriba
  (FeedMessage codificado → `decodeGtfsRtVehicles` → 2 vehículos, speed
  y timestamp exactos).
- **En vivo sin configurar (estado actual):** "Más opciones" sigue
  diciendo "Horario estimado · datos de ejemplo, sin datos en vivo".
  Nunca "EN VIVO" sin datos reales.

## Qué quedó pendiente

1. **Confirmación visual del wordmark y del logo por Jose** en su
   teléfono (claro y oscuro).
2. **URL completa del feed GTFS-RT** con un fetch en vivo (ver §3) +
   **proxy o servidor** por el CORS, o usar Croma con clave gratis.
3. **Header exacto de auth de Croma** (confirmar en
   `lib/croma.ts` de croma-labs/transmilenio-live): hoy se envía
   `Authorization: Bearer <key>`.
4. **Probar `TransitMapLibreContainer`** en claro y oscuro y confirmar
   el estilo oscuro antes de sustituir Leaflet.
5. **Pendiente heredado:** clave gratis de Croma, FCM/Firebase,
   Wompi/Bre-B (pagos, no tocados), OpenAQ (clave por email), URL GBFS
   de Tembici Bogotá, feeds GTFS de Medellín/Cali/Barranquilla sin
   verificar (Mobility Database).
6. **Validación en navegador real** por Jose: wordmark, reporte,
   panel de "Más opciones", logo en ambos modos.
