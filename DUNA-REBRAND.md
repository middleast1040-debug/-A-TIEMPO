# D' UNA — Rebrand (aprobado 2026-11-21 12:15 -05)

Jose aprobó la muestra final ("Ahora sí, hermosa") y autorizó aplicar
D' UNA al código real. Este documento es la fuente de verdad del rebrand.
Reemplaza al rebrand KAIROS (ese documento nunca se escribió; `Logo.tsx`
lo citaba por error) y al logo N Opción 6 de NUZUN.

## Nombre

- **D' UNA** — estilización de "De una" (argot colombiano/latino).
- En todas partes: `package.json` (`duna`), manifiesto PWA, Capacitor
  `appId com.duna.app` / `appName "D' UNA"`, título, textos y logo.
- La app **no** es solo bus ni solo Bogotá: el nombre y el logo valen
  para muchas ciudades de Colombia.

## Paleta (única)

| Uso | Color |
| --- | --- |
| Color fuerte (único) | Vinotinto `#7B1E2E` |
| Fondo claro | Cálido `#FFFBF4` |
| Fondo oscuro (app) | `#171310` |
| Tablero | Gris oscuro suave `#2E3033`, dígitos blancos |
| Detalles | Amarillo vivo `#FFC400` (pin del apóstrofo, dos puntos del reloj, punto de pestaña activa, punticos de A y E, dígitos con ≤2 min) |
| Prohibido | Nada rosado en ningún modo. Iconos planos, sin sombra, transparentes: vinotinto de día, mostaza de noche. |

## Tipografía (una sola en día, noche, logo e icono)

- **Dune Rise** (recreación fiel y gratuita del lettering de Dune, de
  Fontswan, vía `https://fonts.cdnfonts.com/css/dune-rise`,
  `font-family: 'Dune Rise'`, solo peso 400; se engrosa con
  `text-stroke`/trazo SVG donde hace falta) para el logo y los dígitos
  del tablero.
- **Quicksand** para todo el texto de la app.
- Los contornos del logo son los REALES de la fuente, extraídos con
  fontTools del woff original (`src/data/duneRiseGlyphs.ts`): nunca
  redibujar la D ni la N.

## Logo

- `D' UNA` en Dune Rise vinotinto (blanco cálido de noche).
- Apóstrofo = pin amarillo de ubicación, bien alto junto a la D.
- UNA separada de D' para que no se lea DUNA (U-N-A juntitas entre sí).
- A a medida: arco de la N + puntico de la E.
- Punticos de la A y de la E en mostaza `#FFC400` en toda la app
  (logo, splash, tablero SAL/YA/EN).
- Letras del mismo tamaño y grosor visual (trazo SVG: D 56, U 50,
  N 64, A 56 — la N lleva más trazo porque su banda base es más
  angosta; el total queda igual en las cuatro).
- Icono Play Store / PWA: D exacta + pin amarillo sobre **negro**
  (`public/icon.svg`, `icon-192.png`, `icon-512.png`).
- Iconos de arriba a la derecha transparentes, sin fondo ni borde:
  checklist "Antes de salir", cambio día/noche, engranaje fino.

## Splash

- SIN imagen de la N. Letras de D' UNA trazándose una a una, despacio
  (~1.8 s + fade de 300 ms), línea de degradado vinotinto→mostaza
  cubriendo TODAS las letras, eslogan **"Muévete, sin complicaciones"**.

## Tablero split-flap

- `src/components/FlapBoard.tsx`: minutos Y segundos en Dune Rise que
  giran como solapas; EN cambia a YA al llegar a cero (destello
  mostaza ~4 s); dígitos en mostaza con ≤2 min; etiquetas MIN/SEG y
  "PRÓXIMA SALIDA" separada del logo con aire; línea fina de degradado
  vinotinto→mostaza. Segundos del mismo tamaño que los minutos.
- Usado en `DepartureResultCard` (grande) y `FavoritesList` (compacto).
- Pasaje Bogotá: **$3.550** (desde el 14 de enero de 2026).

## Mapa

- MapLibre principal (Liberty claro / Dark oscuro). Marcador: flecha 3D
  de dos caras, vinotinto de día y mostaza de noche, que gira con el
  rumbo del bus (`bearing` del feed GTFS-Realtime, vía `api/vehicles.ts`),
  borde blanco, sin sombra.

## Reglas de negocio (sin cambios)

- Sin anuncios, sin versión premium; apoyo voluntario sin monto fijo.
- Lo estimado se etiqueta estimado; lo en vivo solo con vehículo real.
- Bus por código/placa SIN nombre del consorcio.
- Tutorial: `AppTutorialModal` abre una vez en primer uso
  (`atiempo_tutorial_seen_v1`) y luego solo desde Ajustes.
- Fases 1–5 intactas (proxy GTFS-RT, Croma, BusTracker, reportes en
  2 toques, capa de buses en vivo cada 30 s, clima/sismo/aire).

## Nota legal (pendiente de Jose)

- Dune Rise es una recreación fan del lettering de Dune (propiedad de
  Legendary/Warner): riesgo de marca bajo pero real antes de Play Store.
  El nombre D' UNA aún necesita la verificación de marca ante la SIC
  (Colombia) antes de publicar.
