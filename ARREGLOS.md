# NUZUN / A Tiempo — Arreglos locales (sin push a GitHub)

- **Repo base:** https://github.com/middleast1040-debug/-A-TIEMPO.git, rama `main`, commit `af22845`
- **Copia de trabajo:** `~/workspace/nuzun-fix/` (clon nuevo; no se tocó `~/workspace/nuzun-review/`)
- **Fecha:** 2026-11-19
- **Estado:** ✅ `npx tsc --noEmit` limpio (0 errores; antes 16) · ✅ `npm run build` OK
- **NO se hizo push, NO se creó PR, NO se tocó GitHub.** Solo hay cambios locales sin commitear.

## Verificación final (2026-11-19)

- `npm install` (instalación **limpia**, sin `--legacy-peer-deps`): OK, 410 paquetes.
  Antes fallaba con `ERESOLVE` por el pin `esbuild@0.25.0` contra el peer
  `^0.27 || ^0.28` de Vite 8.3.
- `npx tsc --noEmit`: **0 errores** (antes: 16).
- `npm run build` (`tsc --noEmit && vite build`): **OK en ~2,4 s**,
  `dist/` generado con un solo `manifest.json` y un solo `sw.js`.
  Aviso restante de Vite (no es error): el chunk JS pesa 1.047 kB
  (>500 kB) y sugiere code-splitting con `import()` dinámico.
- Prueba del bug NaN (con `tsx`, archivo temporal ya borrado):
  `calculateDeparture(..., undefined)` → `322 s` ("5 min 22s", `isLiveGps: false`);
  `formatMinutesAndSeconds(NaN)` → `"—"`. **Sin "NaN min NaNs".**

## 1. Que `main` compile — Logo y build

- **`src/components/Logo.tsx` (nuevo):** logo canónico NUZUN — Option 6
  · N Mark Dual Tone (azul-blanco), referencia visual
  `~/workspace/nuzun-brand/logo-oficial-option6-azul-blanco.png`.
  N en SVG: asta izquierda y primera mitad de la diagonal en azul eléctrico
  `#2E8CFF`, segunda mitad y asta derecha en blanco, sobre cuadro azul noche
  `#070D18` (para que la mitad blanca tenga contraste en claro y oscuro).
  Sin amarillo, sin bus, sin pin. Exporta `Logo`, `NuzunLogo` y
  `ATiempoEmblem` (alias de compatibilidad) y acepta `className`,
  `sizeClass`, `size` (`sm|md|lg`) y `showText` (wordmark "NUZUN" plano).
  No se copió la imagen completa de la hoja al repo.
- **`src/components/NuzunLogo.tsx`:** ahora solo re-exporta desde `./Logo`
  (antes definía su propio `Logo` con una ruta de dos nodos y no exportaba
  `NuzunLogo`, lo que rompía `Header.tsx` con TS2305).
- **`src/components/Header.tsx`:** reescrito con las props que `App.tsx`
  realmente pasa (`themeMode`, `onToggleTheme`, `onOpenChecklist`,
  `checklistCount`, `onOpenSettings`) y compatibilidad con la API antigua
  (`darkMode`/`onToggleDarkMode`). Ahora muestra el wordmark **NUZUN**
  normal y plano, el botón de lista de salida con contador, el cambio de
  tema y los ajustes (antes el toggle del header nunca se renderizaba).
- **`package.json`:** `name: "nuzun"`, `version: "0.1.0"`, descripción real;
  `build` ahora es `tsc --noEmit && vite build` (antes solo `vite build`,
  los errores de tipos nunca frenaban el despliegue). Se quitó el pin
  `esbuild@0.25.0` (Vite aporta su propio esbuild y ya no hay conflicto
  de peers), y las dependencias sin uso `express`, `@google/genai`,
  `dotenv`, `@types/express`, `autoprefixer`. Se generó `package-lock.json`
  (antes no existía).
- **`metadata.json`:** nombre `NUZUN`, descripción real, sin la capacidad
  `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` (no se usa Gemini).
- **`.env.example`:** sin `GEMINI_API_KEY`; solo `APP_URL` de ejemplo.

## 2. Bug NaN — causa y arreglo

- **`src/App.tsx`:** `FavoritesList` ahora recibe `currentTimeMs` y
  `onAddCurrentAsFavorite` (antes faltaban ambas props obligatorias y
  llegaban como `undefined`, lo que producía "Sal en NaN min NaNs" en
  H27, Z8 y B18). El alta de favoritos usa ahora los campos canónicos.
- **`src/types/transit.ts`:** `FavoriteDestination` unificado — campos
  canónicos `customTitle`, `stopName`, `walkingMinutes`, `bufferMinutes`,
  más `originStop?`, `destinationStop?`, `label?` opcionales como alias
  de compatibilidad. `isLiveGps` documentado como siempre `false`
  mientras no haya GTFS-Realtime.
- **`src/utils/transitCalculator.ts`:** guardas `Number.isFinite` —
  si `currentTimeMs` no es finito se usa `Date.now()`; `formatMinutesAndSeconds`
  devuelve `"—"` si el valor no es finito. `isLiveGps` pasa de `true`
  hardcodeado a `false`, con comentarios de que es una **estimación simulada**
  a partir de la frecuencia teórica (no telemetría real).

## 3. Alineación App ↔ componentes (los 16 errores de tsc)

- `App.tsx:118` — el ítem nuevo de checklist ahora incluye `sublabel` e
  `iconName` obligatorios.
- `App.tsx:135` — Header con props reales (ver §1).
- `App.tsx:201` — `onAddIntermediateStop` ahora es `() => void` en App
  (añade una parada vacía que luego se elige en el selector).
- `App.tsx:234` — FavoritesList con `currentTimeMs` y
  `onAddCurrentAsFavorite` (ver §2).
- `App.tsx:239-284` — `onSelectFavorite` y el alta/quite de favoritos usan
  `fav.stopName`, `fav.destinationStop ?? fav.customTitle` y
  `fav.customTitle` (antes leían `originStop`/`destinationStop`/`label`,
  que no existían en el tipo).
- `App.tsx:341` — `SubscriptionFooterSection` recibe `isSubscribed={false}`.
- `App.tsx:387` — `FocusDepartureMode` acepta `isOpen`, `currentTimeMs`,
  `destinationStop` y hace opcionales `isAlarmActive`, `onToggleAlarm` y
  `onTestChime` (devuelve `null` si `isOpen` es false).
- `FocusDepartureMode.tsx` — además del import de `./Logo` (nuevo),
  `onToggleAlarm`/`onTestChime` se llaman con `?.`.
- `HomeScreenWidgetModal.tsx` — importa `ATiempoEmblem` desde `./Logo`
  (ahora existe y acepta `sizeClass`).
- `SubscriptionFooterSection.tsx` — `isSubscribed` y
  `onOpenSubscriptionModal` opcionales; sin handler muestra
  "Aportes aún no disponibles (sin cobro real)" en vez de un botón roto.
- `RouteSelector.tsx` — sin cambios (su tipo `() => void` ya era correcto;
  se corrigió el lado de App).

## 4. Limpieza

- **Borrados:** `.aistudio/` (imágenes temporales), `public/a-tiempo.html`
  y `public/a-tiempo-monolithic.html` (51 K y 84 K duplicando la app),
  `src/components/BogotaApp.jsx` (sin uso), `public/sw.js` (segundo service
  worker; queda solo el generado por `vite-plugin-pwa`), imágenes de prueba
  (`public/assets/aistudio/`, `*_test.png`, `a_tiempo_emblem*.png`,
  `src/assets/images/transit_bus_art_1793888513019.jpg`).
  Se conservan `public/assets/nuzun-logo.png` y `transit_bus_art.jpg`
  (este último lo usa `SuggestedRouteTimeline`).
- **`index.html`:** eliminado el CDN doble de Tailwind
  (`cdn.tailwindcss.com`; Tailwind v4 ya va por `@tailwindcss/vite`).
  Título/meta/OG ahora dicen NUZUN ("salida estimada", no "exacta").
  Favicon `/icon.svg` + PNG 192; `apple-touch-icon` `/icon-192.png`.
- **`src/index.css`:** definidas las clases `.nuzun-shell`, `.nuzun-card` y
  `.nuzun-muted` que `App.tsx` usaba sin existir (usan las variables
  `--bg-app`, `--bg-card`, `--text-*`, `--border-subtle`).
- **PWA:** un solo manifiesto — `public/manifest.json` reescrito como NUZUN
  con iconos PNG reales; en `vite.config.ts` se puso `manifest: false`
  (evita el `manifest.webmanifest` por defecto con tema `#42b883` y
  `lang: en`) e `injectRegister: null` (el único registro del SW lo hace
  `main.tsx` → `serviceWorkerRegistration`). Iconos **generados**:
  `public/icon-192.png` y `public/icon-512.png` (N dual azul-blanca sobre
  azul noche, dibujados con PIL a partir del diseño de `Logo.tsx`).
  `dist/` verificado: un `manifest.json`, un `sw.js`, iconos presentes.
- **`src/utils/cryptoStorage.ts`:** el encabezado ya no dice "AES/E2EE":
  es ofuscación XOR con salt en el mismo localStorage, no cifrado real.
  No se guardan ahí documentos ni datos reales (las tarjetas semilla son
  de ejemplo, ver §5).

## 5. Etiquetas engañosas y pagos

- **Tiempos/GPS:** `BusLocatorSection` — "Frecuencia y Vagón Oficial" →
  "Frecuencia y vagón estimados"; "Señal GPS certificada en tiempo real" →
  "GPS del dispositivo (estimación)"; "su vagón exacto" → "su vagón estimado",
  con nota "datos de ejemplo, sin GPS en vivo". `HomeScreenWidgetModal`:
  "EN VIVO" → "ESTIMADO". `InteractiveTransitMapModal` y
  `TransitLeafletMapContainer`: "GPS en vivo" → "GPS del dispositivo".
  `RadarTacticoModal`: "Radar Inteligente en Vivo" → "… (estimación)".
  `AppTutorialModal`: "vagón oficial" → "vagón estimado", "Cuenta regresiva
  en vivo" → "Cuenta regresiva estimada". `BogotaNewsSection`: el sismo
  ahora dice "Protocolo de emergencia (simulacro — sin monitoreo sísmico
  en vivo aún)" en vez de "Monitoreo SGC". `TransferWindowWidget`:
  "Ventana oficial" → "Ventana de transbordo". `App.tsx` muestra en la
  franja de contexto "Horarios de ejemplo · sin datos en vivo".
- **Pagos (`paymentGatewayService.ts`):** eliminados los valores no
  verificados que se publicaban como "canales oficiales" (teléfono, NIT y
  llave Bre-B): `OFFICIAL_PAYMENT_CHANNELS` queda con cadenas vacías y el
  comentario de que no hay canales reales configurados; se añadió
  `PAYMENTS_ENABLED = false`. `verifyPaymentTransaction` **ya no aprueba**:
  tras la espera simulada devuelve `success: false`, deja la transacción
  en `pending_verification` y no activa ninguna suscripción ni token.
  `SubscriptionModal` respeta ese resultado (muestra el error en un aviso
  ámbar en vez de la pantalla de "¡Aporte Confirmado!"), el teléfono por
  defecto ya no viene prellenado, y los textos dicen "Simular aporte",
  "Comprobante (ejemplo)", "Tarjeta de ejemplo validada (simulación)".
- **Datos de ejemplo:** `tullaveStorage.ts` y `colombiaTransit.ts` llevan
  encabezado "DATOS DE EJEMPLO". Los nombres de titulares semilla son
  ahora "USUARIO DE EJEMPLO", los documentos quedan vacíos y los seriales
  son secuencias de ejemplo (`1000000000000001`, …). El fallback de cédula
  en `TuLlaveManagerModal` ya no muestra un número: muestra "—".
- **Branding:** los textos visibles que decían "A Tiempo" ahora dicen
  "NUZUN" (`AppTutorialModal`, `BottomNavDock`, `SocialShareFooter`,
  `SubscriptionFooterSection`, `SubscriptionModal`, `SuggestedRouteTimeline`,
  `notifications.ts`, `shareTrip.ts`, `main.tsx`, `index.html`,
  `vite.config.ts`, `public/manifest.json`, `metadata.json`,
  `gpsTransitLocator.ts`). Las claves de `localStorage` no se cambiaron
  para no borrar los datos guardados de quien ya usa la app.

## 6. Multi-ciudad (mínimo)

- `App.tsx` — al cambiar `selectedCityId`, un `useEffect` carga las rutas
  de esa ciudad: Bogotá usa el catálogo ampliado de 12 rutas de ejemplo
  (`INITIAL_BOGOTA_ROUTES`); las demás usan sus rutas de ejemplo de
  `COLOMBIA_SYSTEMS` (Medellín 5, Cali 4, Barranquilla 3, Cartagena 2,
  Pereira 2, Bucaramanga 1). Se actualizan ruta, origen y destino
  seleccionados, y los favoritos se filtran a las rutas de la ciudad activa.
  Si una ciudad no tuviera rutas, la UI muestra un aviso ámbar en vez de
  mostrar silenciosamente las de Bogotá. La tarifa y el nombre de la ciudad
  ya cambiaban antes; ahora las rutas también.

## Qué quedó pendiente y por qué

1. **Datos reales (GTFS-Realtime):** los tiempos siguen siendo estimaciones
   simuladas. Conectar GTFS-Realtime de TransMilenio + ETA propia es el
   siguiente trabajo; requiere decidir backend/endpoint (el servicio
   `gtfsColombiaService.ts` sigue siendo simulado y con fallback silencioso
   a Bogotá en sus consultas internas).
2. **Pagos reales:** no hay pasarela conectada. Cuando Jose elija una
   (Wompi es la recomendada), hay que sustituir `paymentGatewayService.ts`
   por su flujo oficial y cablear `SubscriptionModal` (hoy App ni siquiera
   monta ese modal: el pie solo muestra el aviso de "no disponible").
3. **Play Store:** sigue sin Capacitor/TWA ni carpeta Android; los iconos
   PNG ya existen, el nombre/versión ya son NUZUN 0.1.0, pero falta la
   envoltura móvil, la política de privacidad y la revisión de permisos.
4. **Chunk JS de 1.047 kB:** Vite avisa que el bundle es grande; falta
   code-splitting (`import()` dinámico / lazy de modales). No es error,
   pero conviene antes de publicar.
5. **Rendimiento:** `App.tsx` sigue re-renderizando cada segundo con
   `setInterval(Date.now(), 1000)`; no se tocó por estar fuera del alcance
   de "que compile y no mienta" (documentado en la revisión).
6. **Verificación de Vercel:** no se pudo comprobar desde aquí qué artefacto
   despliega la página viva (este `main` antes no compilaba; el otro repo
   `a-tiempo-colombia` es el candidato). Antes de publicar, confirmar que
   Vercel apunta a este repo/rama.
7. **Tarifas y rutas de ejemplo:** los valores de `colombiaTransit.ts`
   (tarifas, ventanas de transbordo, precios de TransMiPass) son de ejemplo
   y deben verificarse con cada sistema antes de publicar.
8. **`npm audit`:** no se ejecutó (el registro devolvió 403 en este
   entorno en la revisión anterior); vulnerabilidades de dependencias sin
   verificar.

## Cómo revisar

```bash
cd ~/workspace/nuzun-fix
npm install          # instalación limpia, sin --legacy-peer-deps
npx tsc --noEmit     # 0 errores
npm run build        # OK; genera dist/
npm run dev          # o: npx vite preview --port 4173 (tras el build)
```

`git status` muestra 37 archivos modificados, 26 borrados (11 de ellos en
`.aistudio/`) y 5 nuevos (`src/components/Logo.tsx`, `public/icon-192.png`,
`public/icon-512.png`, `package-lock.json` y este `ARREGLOS.md`). `node_modules/` (278 M) y `dist/` (1,9 M) están
presentes localmente para verificar; `dist/` está en `.gitignore`.

## Corrección del formulario de aporte (2026-11-20, antes de publicar)

Contradicción detectada con lo decidido por Jose (sin montos fijos, aporte
voluntario mensual/semestral/anual a elección, sin Plus/Premium):

- `src/components/SubscriptionModal.tsx`: el monto ahora es un campo libre
  (cualquier valor > 0, sin mínimo de $5.000); $5.000/$10.000/$15.000 quedan
  solo como sugerencias que rellenan el campo. Nuevo selector de frecuencia
  mensual / semestral / anual. El comprobante y las notas muestran la
  frecuencia elegida en vez de "Activo 30 días".
- `src/services/paymentGatewayService.ts`: eliminados los restos dormidos de
  "Pro" (`STORAGE_KEY_PRO`, lectura de `isPro`, token `AT-PRO-` → `AT-APORTE-`);
  sin marcador de aporte no hay nada activo y ningún pago otorga funciones.
- Verificado: `npx tsc --noEmit` → 0 errores; `npm run build` → OK.
- La misma corrección se aplicó a `~/workspace/nuzun-publicar/` y se incluyó
  en su único commit limpio (`347083d`); zip corregido listo en
  `~/workspace/nuzun-limpio-corregido.zip` (el zip anterior,
  `nuzun-limpio.zip`, sigue intacto con la versión sin corregir).
