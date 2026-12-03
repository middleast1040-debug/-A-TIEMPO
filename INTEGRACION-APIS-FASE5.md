# NUZUN — Seguimiento de bus por código + paraderos oficiales (Fase 5, 2026-11-20)

Copia local: `~/workspace/nuzun-fix/` (NO se tocó `~/workspace/nuzun-publicar/` ni GitHub, no hay push).
Verificado: `npx tsc --noEmit` → 0 errores · `npm run build` → OK · `vite preview` → HTTP 200 (home, logo y `/data/bogota-stops.json`).

## Lo que pidió Jose (aprobado 2026-11-20 18:19 -05, aclarado 18:21 -05)

1. Ver en vivo el traslado de un bus por su código (ej. Z10-7367).
2. En la app, además del nombre del paradero: su código y su dirección.
3. **Solo el código del bus, NUNCA el nombre del consorcio/operador** (el código pertenece a ese consorcio, pero el nombre no se pone).
4. **El nombre COMO LO MUESTRA EL BUS**: el nombre oficial del GTFS (trip_headsign para el destino, stop_name oficial para el paradero), no los nombres cortos inventados de la app (CL100, HER…).

## Hallazgo honesto sobre "como lo muestra el bus" (verificado, no supuesto)

- `trips.txt` del GTFS oficial tiene **180.965 trips y trip_headsign VACÍO en los 180.965 (0 con texto)**. El GTFS oficial NO trae el texto del letrero del bus.
- El GTFS-Realtime tampoco trae headsign (el TripDescriptor no tiene ese campo).
- Por eso el destino que muestra la app es el **route_long_name OFICIAL** de routes.txt (B907 → "Terminal Norte"), etiquetado como "(oficial GTFS)", y la ficha aclara que el letrero exacto no viene en el feed oficial. El texto exacto del aviso dentro del bus no está en ningún feed verificado y NO se muestra como si fuera oficial.
- El operador concesionario tampoco viene en el feed (la agencia GTFS es genérica, p. ej. "Zonal-Urbano"): no se muestra en ningún sitio, solo el código del bus.

## Qué se hizo

### 1. Proxy: búsqueda por código de bus — `api/vehicles.ts`
- Nuevo parámetro `?vehicle=Z10-7367` (también acepta placa, p. ej. `?vehicle=KYR819`; no distingue mayúsculas/minúsculas). Coincidencia: label exacto → label parcial → placa exacta → placa parcial → id interno. Límite por defecto 5 en esta búsqueda.
- La respuesta ahora incluye por vehículo: `label`, `licensePlate`, `routeCode`, `routeLongName` (destino oficial), además de lo anterior.
- **Mapa COMPLETO de rutas** (`api/gtfsRouteMap.ts`, generado desde routes.txt, 1.057 rutas): antes el proxy solo conocía 11 códigos; ahora cualquier ruta oficial resuelve su código y su destino (B907 no estaba en la tabla de 11 y ahora sí). La copia del cliente está en `src/data/gtfsRoutesAll.ts` y también la usa el decodificador directo del cliente.
- Validación: `?vehicle=` con más de 20 caracteres o caracteres no permitidos → 400 `codigo_bus_invalido`.

### 2. Paraderos oficiales reales — `public/data/bogota-stops.json` + `src/services/officialStopsService.ts`
- Generado desde stops.txt del GTFS oficial: **8.171 paraderos** con código + nombre + coordenadas (500 KB). 164 filas del stops.txt se descartaron por no tener código, nombre o coordenadas (estaciones padre sin código).
- Formato compacto `[stop_code, stop_id, stop_name, lat, lon]`. Ejemplos verificados: "Escuela de Caballería" · 165A01_TM · 4.684098, -74.036300; "K7  - CL106" · BD-048A.
- El JSON vive en `public/data/` y se carga **bajo demanda** (fetch) solo cuando se usa el buscador: no pesa el bundle ni la carga inicial. `findNearestOfficialStop(lat, lon)` devuelve el paradero más cercano con su distancia en metros.
- Las 10 estaciones hardcodeadas de `gtfsColombiaService.ts` (CL100, HER…) NO se borraron: siguen donde estaban. Los paraderos oficiales son una fuente aparte, usada solo por el buscador de bus.

### 3. Dirección aproximada del paradero — `src/services/geocodingService.ts`
- Nueva `reverseGeocode(lat, lon)` con Nominatim (gratis, sin clave, 1 req/s, cache 10 min). Devuelve calle + número + barrio/ciudad, o `null` si falla.
- La UI la etiqueta siempre "Dirección aproximada · OpenStreetMap (el GTFS no trae la dirección del paradero)". Si Nominatim falla, se muestra solo nombre + código, **nunca se inventa una dirección**.

### 4. UI nueva — `src/components/BusTracker.tsx`
- Buscador "Seguir un bus por su código" con ejemplo Z10-7367, montado discreto detrás de **"Más opciones"** en la home (solo Bogotá: el feed en vivo es de TransMilenio).
- Ficha en vivo: píldora **EN VIVO**, código grande (label), placa, ruta + destino oficial, velocidad, "actualizado hace X s" (reloj cada 5 s), coordenadas con enlace "Ver en mapa" (OpenStreetMap), y paradero oficial más cercano (nombre + código + distancia + dirección aproximada).
- Actualización automática cada 30 s mientras se sigue un bus.
- Honestidad: si el bus no está en vivo → "No se encontró el bus X en vivo ahora mismo"; si el proxy no responde (vista previa local, sin desplegar) → mensaje claro de que el seguimiento necesita la app desplegada. Nunca se inventa un bus.

### 5. Cliente — `src/services/liveTransitService.ts`
- `LiveVehicle` ahora lleva `label`, `licensePlate` y `routeLongName`.
- Nueva `fetchLiveVehicleByCode(code)` contra `/api/vehicles?vehicle=…`.
- El decodificador directo también etiqueta ruta y destino con el mapa completo.

## Prueba en vivo (2026-11-20 ~18:22 -05, handler real del proxy con tsx)

| Prueba | Resultado |
|---|---|
| `?vehicle=Z10-7367` | HTTP 200, count 1, total 7.159 vehículos. Bus: routeId 12951, **routeCode B907, destino "Terminal Norte", vehicleId 107367, label Z10-7367, placa KYR819**, lat 4.689961, lon -74.034332, speed 0, timestamp fresco |
| `?vehicle=z10-7367` (minúsculas) | count 1, mismo bus |
| `?vehicle=KYR819` (placa) | count 1, mismo bus |
| `?vehicle=ZZZ9999` | HTTP 200, count 0 (vacío honesto) |
| `?route=B907&limit=3` | 3 buses B907 (Z10-7339, Z10-7341, Z10-7384) |

**El bus se estaba moviendo:** a las 18:17 -05 estaba en 4.684165, -74.036064 (Escuela de Caballería); en la prueba de las 18:22 -05 estaba en 4.689961, -74.034332 (hacia Calle 100). Es traslado en vivo de verdad, no una foto fija.

## Cómo probarlo

```bash
cd ~/workspace/nuzun-fix
npx tsc --noEmit        # 0 errores
npm run build           # OK (aviso preexistente de chunk grande)
npx vite preview        # http://localhost:4173/ → HTTP 200
```

En la app (desplegada, porque en local `vite preview` no sirve `/api/vehicles`): home → "Más opciones" → "Seguir un bus por su código" → escribir `Z10-7367` → Buscar. Debe aparecer la ficha EN VIVO con placa KYR819, ruta B907 · Terminal Norte y el paradero "Escuela de Caballería" (o el más cercano en ese momento) con su código y dirección aproximada.

## Qué quedó pendiente

1. **Desplegar en Vercel** para que el buscador funcione en la app real (el proxy solo corre desplegado; en local devuelve el HTML de la SPA). Pendiente del paquete limpio + push de Jose desde su Chromebook.
2. **Operador concesionario**: no hay fuente verificada que mapee ruta/prefijo → concesionario. Si TransMilenio publica esa tabla, se puede añadir; hasta entonces, solo el código del bus, como pidió Jose.
3. **Texto exacto del aviso dentro del bus**: no está en el GTFS (trip_headsign vacío en los 180.965 trips) ni en el GTFS-RT. Solo se podrá mostrar si TransMilenio lo publica o si se verifica el texto real del aviso.
4. **Dirección por Nominatim**: solo se puede probar en el navegador (en Node devuelve 403 por User-Agent); validar en el teléfono de Jose que la dirección aproximada aparece.
5. **Otras ciudades**: el feed GTFS-RT verificado es solo Bogotá/TransMilenio. El buscador solo se muestra en Bogotá; Medellín/Cali/etc. siguen sin feed en vivo verificado.
