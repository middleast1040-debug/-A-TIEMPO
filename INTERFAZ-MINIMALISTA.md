# NUZUN — Interfaz minimalista (copia local, sin push)

- **Copia:** `~/workspace/nuzun-fix/` (sobre la limpieza anterior)
- **Fecha:** 2026-11-20
- **Estado:** ✅ `npx tsc --noEmit` 0 errores · ✅ `npm run build` OK (~2,2 s) · ✅ preview HTTP 200
- **NO se hizo push ni PR.**

## Principio
Una sola idea por pantalla, un solo acento (azul eléctrico `#2E8CFF`),
mucho aire. Lo importante se ve en 1 segundo: "Sal en X min".
Sin anuncios, sin tarjetas repetidas, sin gradientes.

## Pantalla principal — jerarquía nueva
1. Header: solo logo N + "NUZUN" plano, cambio de tema y ajustes.
   Sin subtítulo "Movilidad Exacta" y sin botón de checklist en el header.
   Ancho igualado a la columna (max-w-xl).
2. Una línea de contexto, sin tarjeta: "Bogotá D.C. · Pasaje $3.550".
   Sin botón "Radar Vial" en la franja.
3. "¿A dónde vas?" — pregunta grande, buscador en píldora redondeada,
   4 atajos discretos (Casa / Trabajo / Estudio / Terminal).
   `QuickDestinationHub.tsx`: sin tarjeta, sin gradientes.
4. Cuenta atrás grande y limpia: "Sal en 4 min 23 s", ruta, destino,
   "El bus pasa a las HH:MM" y "Horario estimado · datos de ejemplo,
   sin datos en vivo". Una sola acción visible: alarma.
   `DepartureResultCard.tsx` reescrito: fuera tráfico, congestión,
   gráfico, WhatsApp, voz, aviso al llegar y pie de alarma.
   El detalle (salir/caminata/siguiente bus) vive tras "Ver detalle".
5. Favoritas: lista plana con separadores, sin tarjetas ni insignias.
   `FavoritesList.tsx` simplificado. **Sigue recibiendo `currentTimeMs`
   (`App.tsx:274`) y `onAddCurrentAsFavorite`: el arreglo del NaN intacto.**
6. "Cambiar origen o ruta" — el `RouteSelector` completo sigue existiendo,
   pero colapsado tras un enlace de texto. Igual "Más opciones":
   lista de salida y mapa.

## Quitado / escondido de la pantalla principal
- `BusLocatorSection` (lista de 12 buses): fuera de la principal; el mapa
  sigue en el modal Radar, tras "Más opciones → Ver mapa".
- `TuLlaveQuickWidget` (tarjeta con TransMiPass/TransMiBici, alertas, CTAs):
  fuera de la principal.
- `SubscriptionFooterSection` y `SocialShareFooter`: fuera de la principal.
  Los archivos siguen en el repo, sin uso en `App.tsx`.
- Header: subtítulo y botón de checklist fuera (la lista se abre desde
  "Más opciones", con su contador).

## Mi Tarjeta — nueva vista simple
- Nuevo `src/components/MiTarjetaSimple.tsx`. El tab "Mi Tarjeta" ya no
  abre directamente el modal grande: muestra solo saldo grande
  ($17.750 de ejemplo), viajes restantes, pasaje, botón **Recargar** y
  enlace discreto "Gestionar tarjeta" (abre el manager completo).
- Recargar NO simula un pago: muestra un texto que explica que es un
  ejemplo y que la recarga real es por el portal oficial de TuLlave.

## Lo que se mantiene
- Modo nocturno por defecto, azul eléctrico/blanco, logo Option 6
  (`Logo.tsx` sin tocar), wordmark NUZUN plano.
- Bottom tabs: Rutas / Ciudades / Transbordo / Mi Tarjeta / Alertas.
- Multi-ciudad: al cambiar de ciudad cambian rutas, tarifa y parada.
- Sin textos engañosos: solo aparece "sin datos en vivo" como aviso
  honesto en la cuenta atrás; nada de "GPS en vivo" ni "Vagón Oficial".
- Sin dependencias nuevas.

## Archivos tocados
- `src/App.tsx` (reescrito: una columna max-w-xl, sin secciones inferiores)
- `src/components/DepartureResultCard.tsx` (reescrito minimalista)
- `src/components/MiTarjetaSimple.tsx` (nuevo)
- `src/components/Header.tsx` (sin subtítulo ni checklist)
- `src/components/QuickDestinationHub.tsx` (sin tarjeta ni gradientes)
- `src/components/FavoritesList.tsx` (lista plana)

## Verificación
```bash
cd ~/workspace/nuzun-fix
npx tsc --noEmit   # 0 errores
npm run build      # OK en ~2,2 s (aviso preexistente: chunk 597 kB, falta code-splitting)
npx vite preview --port 4173   # HTTP 200, título "NUZUN — Tu Salida Estimada…"
# o: npm run dev
```
`git status`: los cambios de la limpieza anterior siguen sin commitear,
más estos 6 archivos (1 nuevo: `MiTarjetaSimple.tsx`).

## Pendiente (no era parte de este rediseño)
- Code-splitting del bundle (aviso de Vite, preexistente).
- `App.tsx` sigue re-renderizando cada segundo (preexistente).
- GTFS-Realtime real, pagos reales (Wompi) y envoltura Play Store.
