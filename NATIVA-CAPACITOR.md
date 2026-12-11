# NUZUN como app nativa (Android) — con Capacitor

> Última actualización: 2026-11-20. Trabajo local en `~/workspace/nuzun-fix/`
> (no se tocó `nuzun-publicar/` ni GitHub, no hay push).

## 1. ¿Qué es Capacitor y por qué es la mejor vía para NUZUN?

Capacitor es una herramienta que **mete la app web que ya tenemos
(React + Vite) dentro de una app Android de verdad**, sin reescribir nada.

- La misma app, el mismo código: lo que ves en el navegador es lo que
  sale en Play Store. No hay que hacer la app dos veces.
- Nos da lo que la web sola NO puede: **Bluetooth real** (para la
  mensajería sin datos del futuro), GPS nativo, notificaciones push
  y alarmas locales ("Sal en 5 min") aunque la app esté cerrada.
- Alternativas descartadas:
  - **React Native**: obligaría a reescribir toda la app desde cero.
    Meses de trabajo para llegar a lo mismo.
  - **TWA (la web empaquetada tal cual)**: es solo un acceso directo
    a la página web. No da Bluetooth, así que no sirve para el sueño
    de los mensajes sin datos.

## 2. ¿Qué queda listo en código?

| Qué | Estado |
|---|---|
| Capacitor 8.6.2 (`@capacitor/core`, `cli`, `android`) | Instalado |
| `capacitor.config.ts` — appId `com.nuzun.app`, nombre `NUZUN`, webDir `dist` | Listo |
| Carpeta `android/` (proyecto Android nativo) | Creada con `npx cap add android` |
| Icono y splash con la N real Opción 6 (`resources/icon.png`, `resources/splash.png`) | Generados (87 archivos) |
| GPS nativo — `@capacitor/geolocation` 8.2.5 | Instalado |
| Notificaciones push — `@capacitor/push-notifications` 8.1.3 | Instalado (falta proyecto Firebase) |
| Alarmas locales — `@capacitor/local-notifications` 8.3.1 | Instalado |
| Bluetooth LE — `@capacitor-community/bluetooth-le` 8.4.0 | Instalado (para la mensajería sin datos futura) |
| Scripts: `npm run build:mobile`, `npm run cap:sync`, `npm run cap:open` | Listos |
| Verificación | `npx tsc --noEmit` → 0 errores · `npm run build` → OK |

**El build web no se rompió**: la app sigue funcionando igual en el
navegador. Los plugins solo actúan cuando la app corre en Android.

## 3. Lo más importante: Jose NO necesita computador

Jose no tiene computador para Android Studio. **No pasa nada.**
El AAB (el archivo que se sube a Play Store) **se compila en la nube**.

### El workflow `.github/workflows/android.yml`

Cuando el código llega a GitHub (`main`), GitHub Actions hace todo solo:

1. Instala Node 20 y las dependencias (`npm ci`).
2. Compila la app web (`npm run build`).
3. Sincroniza Capacitor (`npx cap sync android`).
4. Instala Java 17 y el Android SDK.
5. Compila el AAB con Gradle (`bundleDebug`) y lo sube como artefacto
   descargable (queda guardado 30 días).
6. Si el repo ya tiene los secretos de firma, también compila el AAB
   firmado para Play Store (`bundleRelease`).

También se puede lanzar a mano, desde el teléfono: GitHub →
el repo → pestaña **Actions** → **Build Android AAB** → **Run workflow**.

## 4. ¿Qué le toca hacer a Jose? (todo desde el teléfono)

### Paso 1 — Subir el código a GitHub
El mismo paso de publicar la web (Opción A). Sin esto no hay nube
que compile. Se hace con el zip que ya está preparado.

### Paso 2 — Descargar el AAB
GitHub → repo → **Actions** → última ejecución verde →
**Artifacts** → `nuzun-debug-aab`. Se descarga en el teléfono.
La primera vez sirve para probar; para publicar hace falta el
firmado (paso 3).

### Paso 3 — Crear la clave de firma (keystore), una sola vez
Sin computador se hace desde el navegador del teléfono con
**GitHub Codespaces** (gratis, viene con las herramientas):

1. En el repo: **Code → Codespaces → Create codespace**.
2. En la terminal del Codespace:
   `keytool -genkeypair -v -keystore nuzun.keystore -alias nuzun -keyalg RSA -keysize 2048 -validity 10000`
3. `base64 -w0 nuzun.keystore` → copiar el texto largo que sale.
4. En el repo: **Settings → Secrets → Actions → New secret**:
   `ANDROID_KEYSTORE_BASE64` (el texto), `ANDROID_KEY_ALIAS` (`nuzun`),
   `ANDROID_KEYSTORE_PASSWORD` y `ANDROID_KEY_PASSWORD` (las que
   pusiste al crear la clave).
5. **¡Guarda el archivo `nuzun.keystore` y las contraseñas en un lugar
   seguro!** Si se pierde, Play Store no acepta más actualizaciones
   de NUZUN con otra clave.

Con los secretos puestos, el workflow compila también el AAB firmado
(`nuzun-release-aab`).

### Paso 4 — Cuenta de Google Play Console ($25, una sola vez)
Se hace desde el navegador del teléfono: `play.google.com/console`.

- Crear la cuenta con el correo de Jose, pagar **$25 una sola vez**
  con tarjeta, verificar identidad (documento).
- Cuenta **personal**: antes de publicar hay una **prueba cerrada
  obligatoria con mínimo 12 testers durante 14 días**. Jose invita
  a 12 personas (familiares, amigos) con su correo; ellos instalan
  la app desde un enlace privado. Pasados los 14 días, se puede
  pedir la revisión para producción.
- Subir el AAB firmado: **Release → Production → Create new release
  → subir `app-release.aab`**. También se sube desde el navegador
  del teléfono.

### Paso 5 — Probar en su teléfono
Instalar el AAB de depuración o la versión de la prueba cerrada y
revisar: logo, mapa en claro y oscuro, "Sal en X min" en vivo,
permiso de ubicación y notificaciones.

## 5. Permisos que pedirá la app (y para qué)

| Permiso | Para qué |
|---|---|
| Internet | Datos en vivo (buses, clima, mapas) |
| Ubicación (precisa, solo al usar la app) | "¿Dónde estoy?" y calcular el bus más cercano |
| Bluetooth (escanear y conectar, Android 12+) | Mensajería sin datos en el futuro |
| Notificaciones | Alarmas "Sal en X min" y alertas de sismo/clima |

La app **nunca** pide contactos, cámara, micrófono ni archivos.
Los permisos de ubicación y Bluetooth se piden solo cuando se usan,
no al instalar.

## 6. Cuentas que hacen falta (con correo y datos de Jose, no se pueden crear por código)

| Cuenta | Para qué | Costo |
|---|---|---|
| Google Play Console | Publicar en Play Store | $25 una vez |
| Firebase (proyecto Spark) | Notificaciones push (FCM) | Gratis |
| Wompi o Bre-B | Apoyo voluntario con tarjeta/Nequi | Solo comisión por aporte |
| Croma (opcional) | Respaldo de buses en vivo | Clave gratis |
| OpenAQ (opcional) | Calidad del aire | Clave gratis por correo |

## 7. Pendiente (en orden)

1. Publicar el código en GitHub (Opción A) → el workflow compila el
   primer AAB en la nube.
2. Crear el keystore y los secretos → AAB firmado.
3. Crear la cuenta de Play Console ($25) y la prueba cerrada de 12
   testers × 14 días.
4. Crear el proyecto Firebase para activar el push de verdad.
5. Probar el AAB en el teléfono de Jose y publicar en producción.
6. Después, con la app nativa instalada: la mensajería por Bluetooth
   LE (primero mensajes en cola sin señal, luego BLE directo entre
   teléfonos con la app).
