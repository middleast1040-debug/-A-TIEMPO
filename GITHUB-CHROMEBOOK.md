# D' UNA — Subir el paquete a GitHub desde tu Chromebook

**Lo bueno:** sí se puede hacer todo desde el Chromebook, sin computador
de escritorio y sin Android Studio. La parte de subir el código a GitHub
se hace en la Terminal de Linux que trae el Chromebook.

**Lo que Muse NO puede hacer por ti:** el paso del `git push --force`.
El conector de GitHub que usa Muse no permite reescribir la historia de
un repo (borrar los commits viejos y dejar solo el commit limpio), y
tampoco puede entrar con tu sesión de GitHub para empujar. Por eso este
paso es tuyo, con tu cuenta y tu contraseña. El resto (el código, el
paquete limpio, las instrucciones) ya está hecho.

## Antes de empezar

1. Ten a mano el enlace del zip limpio (`duna-limpio.zip`)
   que te comparte Muse. Descárgalo en el Chromebook (carpeta
   Descargas).
2. Ten abierta tu sesión de GitHub en el navegador
   (`github.com/middleast1040-debug`), para verificar al final.
3. Activa Linux en el Chromebook (solo la primera vez):
   **Configuración → Desarrolladores → Entorno de desarrollo de Linux
   → Activar**. Sigue lo que pide (tarda unos minutos y descarga el
   sistema). Después aparece la app **Terminal** en el lanzador.

## Paso 1 — Descomprimir el zip

1. Abre **Archivos**, ve a **Descargas**.
2. Haz clic derecho sobre `duna-limpio.zip` →
   **Extraer todo**. Queda una carpeta `duna-publicar`.
3. Mueve esa carpeta a la carpeta de Linux: en **Archivos**, a la
   izquierda, entra a **Archivos de Linux** y arrastra ahí la carpeta
   `duna-publicar`. (La Terminal de Linux solo ve lo que está en
   **Archivos de Linux**, no en Descargas.)

## Paso 2 — Abrir la Terminal y entrar a la carpeta

1. Abre la app **Terminal** (lanzador → busca "Terminal").
2. Escribe estos comandos, uno por uno (Enter después de cada uno):

```bash
cd ~/duna-publicar
ls
```

Debes ver archivos como `package.json`, `src`, `api`, `DESPLEGAR.md`.
Si dice "no existe", la carpeta no quedó en **Archivos de Linux**:
vuelve al Paso 1, punto 3.

La primera vez, instala git si no está:

```bash
sudo apt update && sudo apt install -y git
```

## Paso 3 — Crear el commit limpio y subirlo

El zip no trae la carpeta `.git` (por seguridad), así que el repo se
crea aquí mismo. Copia y pega estos comandos, uno por uno:

```bash
git init -b main
git add -A
git commit -m "D' UNA: app completa con en vivo, mapa, reportes y apoyo Bre-B"
git remote add origin https://github.com/middleast1040-debug/-A-TIEMPO.git
git push --force origin main
```

- Cuando te pida usuario y contraseña de GitHub, escribe tu usuario y,
  como contraseña, un **token de acceso** (GitHub ya no acepta la
  contraseña normal para subir por Terminal). Se crea en:
  **github.com → tu foto → Settings → Developer settings → Personal
  access tokens → Tokens (classic) → Generate new token** (marca
  `repo`) y se copia. Guárdalo, solo se muestra una vez.
- El `--force` es necesario a propósito: reemplaza la historia vieja
  del repo (que no compilaba) por este único commit limpio.

Si algo sale mal, copia el mensaje de error que muestra la Terminal
y díselo a Muse: no sigas a ciegas.

## Paso 4 — Comprobar que quedó bien

1. En el navegador abre `https://github.com/middleast1040-debug/-A-TIEMPO`.
2. Debe verse **1 commit** en `main`, con el mensaje del paso 3, y
   los archivos `src`, `api`, `public`, `package.json`.
3. Vercel detecta el cambio solo y redespliega
   `https://a-tiempo-colombia.vercel.app/` (tarda unos minutos).
4. Para comprobar el en vivo, abre después del despliegue:

```
https://a-tiempo-colombia.vercel.app/api/vehicles?route=H27&limit=3
```

Debe devolver un JSON con `available: true` y 3 buses reales de la
H27. En la app, la H27 debe mostrar la píldora **EN VIVO**.

## Si te equivocas en algo

- Si el `push` dice que el repositorio remoto ya tiene otra cosa, es
  normal: el `--force` es justo para reemplazarlo. Vuelve a correr
  solo el último comando (`git push --force origin main`).
- Si `git remote add origin` dice que ya existe, corre
  `git remote set-url origin https://github.com/middleast1040-debug/-A-TIEMPO.git`
  y sigue con el push.
- Si la Terminal dice que la carpeta no existe, revisa el Paso 1:
  la carpeta tiene que estar en **Archivos de Linux**.

**Nota:** este paquete ya incluye la pantalla inicial de carga, el
tutorial corregido y la preparación para app nativa (Capacitor).
Usa siempre el enlace del zip más reciente que te pase Muse.
