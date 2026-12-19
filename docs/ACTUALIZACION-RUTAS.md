# Actualización de rutas y de la app

## Rutas (datos GTFS) — automática, sin Play Store, sin costo

1. **Proceso programado** (`.github/workflows/update-gtfs.yml`): cada
   día a las 4:00 a. m. de Bogotá descarga el GTFS oficial de
   TransMilenio (`https://gtfs.transmilenio.gov.co/GTFS.zip`, ~111 MB),
   regenera los JSON compactos con `tools/build-gtfs-data.py` y solo
   hace commit si algo cambió. Vercel lo publica en el despliegue que
   ya sirve `/api/vehicles` (`public/data/` + `gtfs-manifest.json`).
2. **Manifiesto versionado** (`public/data/gtfs-manifest.json`):
   versión = fecha del GTFS, conteos y SHA-256 + bytes por archivo.
3. **La app** (`src/services/gtfsDataService.ts`): al abrir con
   internet revisa el manifiesto máximo 1 vez al día. Si hay versión
   nueva descarga el paquete (~1,3 MB comprimido), verifica el hash
   de cada archivo y lo guarda atómicamente en IndexedDB; aplica en
   el próximo arranque. Si algo falla, sigue con los datos incluidos
   en la app. Sin conexión nunca se rompe.
4. **Ajustes → Rutas** muestra «Rutas actualizadas al 19 de Diciembre
   de 2026» y un botón «Revisar» para forzar el chequeo.

No hace falta Contabo ni pagar nada para esto: GitHub Actions +
Vercel gratis alcanzan. Cuando exista el servidor propio, el mismo
manifiesto puede servirse desde ahí cambiando
`VITE_GTFS_DATA_BASE_URL`.

## La app (código e interfaz) — por Play Store

Código, interfaz y permisos se actualizan publicando una versión
nueva en Play Store (subir `versionCode` en cada publicación).
Actualizar código por fuera de Play es riesgoso con sus políticas;
los **datos** de rutas sí pueden ir remotos, y así se hace.

## Regenerar a mano

```bash
python3 tools/build-gtfs-data.py --download --date 2026-12-19
```

Genera paraderos, rutas/sentidos/paradas ordenadas, rutas por
paradero, mapa de códigos, primera/última salida, el planeador
offline compacto y el manifiesto con hashes. Nunca inventa rutas:
si el GTFS no trae un código (p. ej. P85/M85 sueltas al 19-dic-2026),
no aparece hasta que TransMilenio lo publique.
