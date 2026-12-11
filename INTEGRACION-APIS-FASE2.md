# NUZUN — Logo Opción 6 corregido + Integración APIs gratuitas, Fase 2 (2026-11-20)

Copia local: `~/workspace/nuzun-fix/` (NO se tocó `~/workspace/nuzun-publicar/` ni GitHub, no hay push).
Verificado: `npx tsc --noEmit` → 0 errores · `npm run build` → OK · `vite preview` → HTTP 200.
Pagos: `PAYMENTS_ENABLED=false` se mantiene, no se tocó nada de pagos. Sin anuncios ni Plus/premium.

## 1) LOGO — CORRECCIÓN URGENTE (Opción 6 final, re-elegida por Jose 2026-11-20 16:59 -05)

**El problema:** `src/components/Logo.tsx` decía que el logo elegido era el
bus blanco en cuadro azul (`logo-bus-cuadro-azul.png`) y su variante no-flat
era una N SVG de 4 trazos dentro de un cuadro oscuro `#070D18` con ring.
Eso contradecía la decisión de Jose: re-eligió la **Opción 6, la N real de
cinta azul→blanco, misma en diurno y nocturno, un poco más pequeña, sin cuadro**.

**El arreglo (skill `canonical_brand_asset`: usar el archivo verbatim):**
- `src/components/Logo.tsx` reescrito: TODAS las variantes renderizan la
  misma imagen real, `/assets/nuzun-n-nocturno.png` (N nocturna real
  recortada del sheet Opción 6 que envió Jose; fondo transparente).
  Canónico original: `~/workspace/nuzun-brand/logo-oficial-option6-azul-blanco.png`.
- SIN cuadro, SIN tile, SIN fondo oscuro, SIN ring, SIN `rounded-[22%]`,
  SIN SVG de 4 trazos (eliminado). Mismo tamaño y misma posición en
  claro y oscuro (el Header ya la centra, `h-6 w-6`).
- En modo claro, SOLO una sombra pequeña y suave con CSS:
  `filter: drop-shadow(0 1px 2px rgba(15,23,42,0.20))` para que la mitad
  blanca se lea sobre fondo claro. En modo nocturno, sin sombra extra y
  sin brillo glossy. El Header pasa `glow={isDark}` y el componente lo
  usa SOLO como indicador de modo (no añade brillo).
- El wordmark "NUZUN" sigue siendo texto plano (no se tocó).
- Se eliminó `public/assets/nuzun-bus-azul.png` (copia desplegada del logo
  descartado; nada lo referenciaba ya). El archivo de marca
  `~/workspace/nuzun-brand/logo-bus-cuadro-azul.png` se deja como archivo
  histórico, no se usa.

**Verificación visual (limitación honesta):** este subagente no tiene
navegador, así que no pudo tomar una captura de pantalla. Lo verificado:
- Se leyeron los dos PNG reales: la N nocturna es la cinta azul→blanco
  con fondo transparente; la variante clara es la misma N con borde fino azul.
- El bundle compilado contiene literalmente
  `<img src="…nuzun-n-nocturno.png" … style={oscuro ? undefined :
  {filter: 'drop-shadow(0 1px 2px rgba(15,23,42,0.20))'}}>` y
  **0 menciones** de `nuzun-bus-azul` en el bundle.
- `vite preview` → página HTTP 200 y `/assets/nuzun-n-nocturno.png` → HTTP 200.
- Pendiente: que Jose confirme en su teléfono/navegador que el header no
  muestra cuadro en claro ni en oscuro.

## 2) Fase 2 — Mejores APIs gratuitas que faltaban (solo lo seguro)

Se leyó `INTEGRACION-APIS-FASE1.md` primero; nada de Fase 1 se rompió.
Regla de siempre: si una API no está configurada o falla, su sección no
aparece; nunca se inventan datos.

### (a) Calidad del aire — `src/services/airQualityService.ts` (nuevo)
- **OpenAQ v3** (https://docs.openaq.org): estaciones gubernamentales,
  Colombia incluida. Clave **gratis** con solo un email (header `X-API-Key`).
- Sin clave (`VITE_OPENAQ_API_KEY` vacía) → `available:false`, no se llama
  a la API y no se muestra nada. Con clave: PM2.5/PM10 a 25 km, categoría
  en español (Buena / Moderada / Dañina para grupos sensibles / Dañina /
  Muy dañina). Cache 15 min, timeout 6 s, fallo silencioso.
- Conectado en `LiveRoutePanel` (detrás de "Más opciones"): línea
  "Aire: PM2.5 X µg/m³ · Moderada (OpenAQ)", solo si hay datos.

### (b) Bici pública Bogotá — `src/services/bikeShareService.ts` (nuevo, preparado, NO activo)
- Verificado: **Tembici** opera la bici pública de Bogotá desde 2022
  (~300 estaciones) y publica GBFS en `*.publicbikesystem.net`, sin clave.
- **NO verificado: la URL exacta del feed de Bogotá** (subdominio/host del
  `gbfs.json`). No hay URL hardcodeada: se configura con
  `VITE_GBFS_BOGOTA_URL` (URL completa). Sin ella → `available:false` y
  la app no muestra nada de bicis: no se promete lo que no se verificó.
- Con URL: lee `gbfs.json` → `station_information` + `station_status`,
  cruza y devuelve las 5 estaciones más cercanas (≤3 km) con bicis
  disponibles. Cache 5 min, timeout 6 s, fallo silencioso.
- Conectado en `LiveRoutePanel`: línea "Bici pública: … · N bicis · a X km",
  solo si hay datos.

### (c) Cache offline real — ya existía, ahora visible
- `main.tsx` ya sembraba el cache al arrancar (`seedOfflineTransitCache()`):
  rutas y horarios guardados en localStorage para usar sin datos.
- Nuevo: `LiveRoutePanel` muestra su estado real con
  `getOfflineCacheStatus()`: "Horarios guardados · listos sin conexión
  (N rutas)". Si no hay cache, la línea no aparece. Sin duplicar código.

### (d) MapLibre — preparado, NO aplicado (como en Fase 1)
- El mapa sigue siendo **Leaflet + CARTO** (no se rompió nada).
- `src/services/mapLibreMigration.ts` ya dejaba el plan documentado
  (MapLibre GL + OpenFreeMap/CARTO, $0). Instalar `maplibre-gl` y
  sustituir Leaflet es trabajo aparte, solo después de probarlo en
  claro y oscuro. No se instaló nada en esta fase.

## 3) Interfaz — más moderna y hermosa SIN saturar y SIN pesar

Cambios mínimos, solo CSS en `src/index.css` (sin imágenes nuevas, sin
animaciones pesadas, sin brillo/glossy):
- `.nuzun-card`: bordes más suaves (`border-radius: 1rem`) y sombra apenas
  visible (`0 1px 2px rgba(15,23,42,0.04)`).
- Foco visible accesible para teclado (`outline: 2px solid #2E8CFF`).
- Sin cambios de estructura: se mantiene `max-w-xl`, header solo logo +
  NUZUN, "¿A dónde vas?", "Sal en X min" grande, un solo acento azul
  `#2E8CFF`, Plus Jakarta Sans (ya cargada en `index.html`).

## Archivos cambiados

Creados:
- `src/services/airQualityService.ts`
- `src/services/bikeShareService.ts`
- `INTEGRACION-APIS-FASE2.md` (este archivo)

Modificados:
- `src/components/Logo.tsx` (reescrito: Opción 6 real, sin cuadro)
- `src/components/LiveRoutePanel.tsx` (aire + bicis + estado offline)
- `src/index.css` (bordes suaves, sombra mínima, foco visible)
- `.env.example` (`VITE_OPENAQ_API_KEY`, `VITE_GBFS_BOGOTA_URL`)

Eliminado:
- `public/assets/nuzun-bus-azul.png` (logo descartado; nada lo usaba)

No tocados: `~/workspace/nuzun-publicar/`, GitHub, pagos, `NuzunLogo.tsx`
(re-exporta `Logo.tsx`, así que el Header queda arreglado automáticamente).

## Cómo probar

```bash
cd ~/workspace/nuzun-fix
npx tsc --noEmit        # 0 errores
npm run build           # OK
npx vite preview        # http://localhost:4173/ → HTTP 200
```

- **Logo:** abrir la app en claro y en oscuro: el header muestra la misma
  N azul→blanco, mismo tamaño, centrada, sin cuadro en ninguno de los dos
  modos; en claro la mitad blanca se lee por la sombra mínima.
- **Aire y bicis sin configurar (estado actual):** en "Más opciones" no
  aparecen esas líneas (correcto: no hay clave/URL). Solo aparecen clima,
  sismos y "Horarios guardados · listos sin conexión".
- **Aire con clave:** pedir la clave gratis en OpenAQ, ponerla en
  `VITE_OPENAQ_API_KEY` en un `.env` local, recargar: aparece
  "Aire: PM2.5 … · …".
- **Bicis con URL:** confirmar la URL del `gbfs.json` de Tembici Bogotá y
  ponerla en `VITE_GBFS_BOGOTA_URL`: aparece "Bici pública: …".
- Prueba en Node (sin UI): `getAirQuality` sin clave → `available:false`;
  `getNearbyBikeStations` sin URL → `available:false` (verificado con `tsx`).

## Qué quedó pendiente

1. **Confirmación visual del logo por Jose** en su teléfono/navegador
   (claro y oscuro, sin cuadro). Este subagente verificó código + bundle +
   asset servido, sin captura.
2. **URL exacta del feed GBFS de Tembici Bogotá** para activar las bicis.
3. **Clave gratis de OpenAQ** (email) para activar la calidad del aire.
4. **Fase 1 pendiente (sin cambios):** ruta exacta del endpoint GTFS-RT de
   TransMilenio (`VITE_GTFS_RT_URL`), decodificador protobuf
   (`gtfs-realtime-bindings`), clave gratis de Croma API, FCM/Firebase,
   Wompi/Bre-B (pagos, no tocados), migración MapLibre, feeds GTFS de
   Medellín/Cali/Barranquilla/etc. sin verificar (buscar en Mobility
   Database antes de prometer "en vivo" fuera de Bogotá).
5. **Validación en navegador real** por Jose: clima, lugares, panel de
   "Más opciones", logo en ambos modos.
