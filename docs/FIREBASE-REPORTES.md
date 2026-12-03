# D' UNA — Firebase para reportes compartidos con la comunidad

> Estado: **NO EXISTE NINGÚN PROYECTO FIREBASE**. Este documento es el plan
> exacto de lo que Jose debe crear y de cómo se conecta el código que ya
> está listo. Nada de lo escrito aquí está configurado: no hay claves, no
> hay `google-services.json`, no hay proyecto. Cuando se complete, los
> reportes que hoy viven solo en cada teléfono empezarán a compartirse
> entre viajeros de la misma ruta.
>
> Código ya listo (no tocar): `src/services/communityReportsService.ts`
> (cola store-and-forward + interfaz `ReportSyncAdapter`) y
> `src/components/CommunityReportsPanel.tsx` (UI honesta). El adaptador
> Firestore es un archivo **nuevo** (`src/services/firestoreReportsAdapter.ts`)
> que implementa `ReportSyncAdapter`; ningún archivo existente cambia.

---

## 1. Qué se necesita (resumen)

| Pieza | Plan | Costo | Para qué |
|---|---|---|---|
| Proyecto Firebase | **Spark (gratis, sin tarjeta)** | $0 | Todo lo de abajo |
| Cloud Firestore | Incluido en Spark | $0 dentro de la cuota gratuita | Guardar reportes |
| Firebase Cloud Messaging (FCM) | Incluido en Spark | $0, ilimitado | Avisar de reportes de una ruta |
| google-services.json | Se descarga de la consola | — | Que Android sepa a qué proyecto pertenece |

Cuota gratuita de Firestore (Spark, 2026): 50.000 lecturas, 20.000
escrituras y 20.000 eliminaciones al día, 1 GB almacenado. Un reporte es
una escritura pequeña; con ese cupo caben miles de reportes diarios.
Si algún día se supera, Firebase avisa antes de cobrar nada en Spark:
en Spark no se cobra, se deja de servir hasta el día siguiente.

**No se necesita**: cuentas de usuario, autenticación, ni servidores.
Los reportes son anónimos (ver §3).

---

## 2. Pasos de Jose, en orden

### Paso 1 — Crear el proyecto Firebase (10 min, desde el computador o el celular)

1. Ir a [console.firebase.google.com](https://console.firebase.google.com).
2. **Agregar proyecto** → nombre: `d-una` (o el que prefiera; el nombre
   no tiene que coincidir con nada del código).
3. Desactivar Google Analytics (no se usa; la app no tiene analítica
   de terceros).
4. Crear el proyecto. Anotar el **ID del proyecto** (p. ej.
   `d-una-xxxxx`): se necesitará en el paso 4.

### Paso 2 — Activar Firestore

1. En la consola: **Compilación → Firestore Database → Crear base de datos**.
2. Modo: **producción** (las reglas del §4 se ponen en el paso 3).
3. Ubicación: `nam5 (us-central)` o `southamerica-east1 (São Paulo)` —
   la más cercana a Colombia es São Paulo; cualquiera vale, pero una
   vez elegida **no se puede cambiar**.
4. Crear.

### Paso 3 — Crear la colección y poner las reglas

1. En Firestore, crear la colección `reports` (el primer documento se
   puede crear a mano para probar, o dejar que lo cree el primer
   reporte real; el código no exige que exista antes).
2. En **Firestore → Reglas**, pegar las reglas del §4 y **Publicar**.
3. En **Firestore → Índices**, crear el índice compuesto del §5
   (o dejar que Firebase lo cree solo la primera vez que la consulta
   falle: la consola muestra el enlace directo).

### Paso 4 — Registrar la app Android y descargar `google-services.json`

1. En la consola: **Configuración del proyecto → Tus apps → Agregar app
   → Android**.
2. Nombre del paquete Android (exacto, es el de la app): **`com.duna.app`**
   (ver `capacitor.config.ts` / `android/app/build.gradle`).
3. Apodo: `D' UNA Android`. Certificado SHA-1: opcional por ahora
   (solo hace falta para algunos servicios de Google; FCM funciona sin él).
4. Descargar **`google-services.json`** y guardarlo en:
   - `android/app/google-services.json` (ruta que exige el plugin de
     Google Services en el build de Capacitor/Android).
   - **NUNCA** se sube a GitHub ni se comparte por chat: contiene claves
     del proyecto. Si se sube por error, se revoca en la consola y se
     descarga uno nuevo.
5. Reconstruir la app (`npx cap sync android` + build en GitHub Actions):
   sin este archivo el adaptador seguirá diciendo "no configurado".

### Paso 5 — Activar Cloud Messaging (FCM)

1. En la consola: **Compilación → Cloud Messaging**. No hay nada que
   "crear": FCM viene activo con el proyecto.
2. Anotar la **clave de servidor / Server key** solo si se va a enviar
   desde un servidor propio; para el plan actual (tópicos por ruta, §6)
   no hace falta tocarla: la suscripción a tópicos se hace desde la app
   y el envío lo haría una Cloud Function (opcional, §7) o la consola.
3. Verificar que la app pide el permiso de notificaciones en Android 13+
   (el código de notificaciones locales ya lo gestiona; FCM usa el mismo
   permiso).

### Paso 6 — Crear el adaptador Firestore (código, sin Jose)

Un agente crea `src/services/firestoreReportsAdapter.ts` que implemente
`ReportSyncAdapter` del `communityReportsService.ts`:

- `isConfigured()`: `true` solo si existe `google-services.json` en el
  build y las variables de entorno `VITE_FIREBASE_*` están puestas
  (mismo patrón que `pushAlertsService.isPushConfigured()`).
- `sendReport(report)`: `addDoc(collection(db, 'reports'), {...})` con
  los campos del §3. Solo `{ ok: true }` si Firestore confirma.
- `fetchCommunityReports(routeCode)`: consulta del §5, agregada por
  tipo (ver §7).
- El adaptador se pasa al panel: `<CommunityReportsPanel syncAdapter={firestoreReportsAdapter} />`.
  Nada más cambia: la cola, la UI y los reportes locales siguen iguales.

### Paso 7 — Probar antes de avisar a nadie

1. Reportar "Bus lleno" en la H27 desde la app instalada.
2. Comprobar en la consola de Firestore que aparece el documento.
3. Borrar ese documento de prueba.
4. Repetir con un segundo teléfono: el segundo debe ver el reporte del
   primero en la sección "Lo que reportan otros viajeros" del panel.

---

## 3. Firestore — esquema de datos

### Colección `reports` (un documento por reporte enviado)

| Campo | Tipo | Ejemplo | Notas |
|---|---|---|---|
| `routeCode` | string | `"H27"` | Código de ruta, tal como lo muestra el bus |
| `routeId` | string (opcional) | `"tm-h27"` | Id interno de la ruta en la app |
| `type` | string | `"lleno"` \| `"tarde"` \| `"no_paso"` | Mismos 3 tipos del reporte en 2 toques |
| `timestampMs` | number | `1795788000000` | `Date.now()` del momento del reporte |
| `deviceId` | string | `"duna-a1b2c3…"` | Anónimo, aleatorio, ver abajo. **No** es una cuenta |
| `cityId` | string (opcional) | `"bogota"` | Para filtrar por ciudad cuando haya varias |

**Qué NO se guarda jamás**: nombre, teléfono, correo, ubicación GPS,
placa del bus, ni ningún dato personal. El `deviceId` es un azar de 16
bytes generado en el teléfono (`getAnonymousDeviceId()` en
`communityReportsService.ts`, clave localStorage `duna_device_id_v1`);
solo sirve para que las reglas de seguridad puedan limitar cuántos
reportes escribe un mismo teléfono por hora. No identifica a la persona
y se puede borrar borrando los datos de la app.

**Retención**: los reportes viejos no sirven. Se borran los de más de
**7 días** (igual que en local). Opciones, en orden de preferencia:

1. **TTL de Firestore** (recomendado): en la consola, Firestore →
   TTL → campo `timestampMs`… Firestore TTL trabaja con campos
   `Timestamp`; si se usa TTL, el adaptador debe guardar además
   `expiresAt` de tipo Timestamp (7 días después). Sin Cloud Functions.
2. **Limpieza desde el adaptador**: al leer, ignorar los de más de 7
   días (el panel ya lo hace con `getCommunityReports`).
3. **Cloud Function programada** (solo si hace falta): borrado diario.

### Colección `reportCounts` (opcional, agregados — ver §7)

| Campo | Tipo | Notas |
|---|---|---|
| `routeCode` + `day` (id del documento: `H27_2026-11-23`) | string | Un documento por ruta y día |
| `lleno` / `tarde` / `no_paso` / `total` | number | Conteos del día |
| `updatedMs` | number | Última actualización |

Solo si se usa Cloud Function para agregar. Sin ella, el conteo se hace
en el cliente sumando los documentos del día (bien hasta cientos de
reportes por ruta y día; más allá, conviene el agregado).

---

## 4. Reglas de seguridad de Firestore (borrador)

> Pegar en **Firestore → Reglas** y publicar. Son un borrador que un
> agente debe revisar antes de publicar: limitan la escritura a
> reportes válidos y la lectura a reportes recientes, sin cuentas.

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Reportes: cualquiera puede LEER los recientes y CREAR reportes
    // válidos. Nadie puede modificar ni borrar reportes ajenos.
    match /reports/{reportId} {
      // Lectura: solo reportes de hoy (los viejos no se muestran).
      // `timestampMs` guarda ms desde epoch.
      allow read: if resource.data.timestampMs > request.time.toMillis() - 7 * 24 * 60 * 60 * 1000;

      // Creación: solo con los campos permitidos y valores válidos.
      allow create: if
        request.resource.data.keys().hasOnly(
          ['routeCode', 'routeId', 'type', 'timestampMs', 'deviceId', 'cityId']
        )
        && request.resource.data.routeCode is string
        && request.resource.data.routeCode.size() > 0
        && request.resource.data.routeCode.size() <= 12
        && request.resource.data.type in ['lleno', 'tarde', 'no_paso']
        && request.resource.data.timestampMs is number
        // No se aceptan reportes del futuro ni de hace más de 1 hora
        // (evita reenvíos viejos y relojes manipulados).
        && request.resource.data.timestampMs <= request.time.toMillis()
        && request.resource.data.timestampMs > request.time.toMillis() - 60 * 60 * 1000
        && request.resource.data.deviceId is string
        && request.resource.data.deviceId.size() > 0;

      // Nadie edita ni borra reportes (ni siquiera su autor).
      allow update, delete: if false;
    }

    // Agregados: solo lectura pública; solo el servidor los escribe.
    match /reportCounts/{docId} {
      allow read: if true;
      allow write: if false; // los escribe la Cloud Function (§7)
    }
  }
}
```

**Límites que estas reglas NO cubren** (quedan para después, no
bloquean el lanzamiento): número máximo de reportes por dispositivo y
hora (Firestore no cuenta escrituras por dispositivo en reglas; eso lo
hace la Cloud Function del §7 o App Check). Si aparece abuso, el
siguiente paso es activar **App Check** (gratis, protege contra
escrituras desde fuera de la app).

---

## 5. Índices de Firestore

Consulta que usa el adaptador para el panel de una ruta:

```js
// Reportes de hoy de una ruta, los más recientes primero.
query(
  collection(db, 'reports'),
  where('routeCode', '==', 'H27'),
  where('timestampMs', '>=', inicioDeHoyMs),
  orderBy('timestampMs', 'desc'),
  limit(100),
)
```

Índice compuesto necesario (Firestore lo pide al primer uso; la consola
muestra el enlace para crearlo con un clic):

- Colección: `reports`
- Campos: `routeCode` (ascendente) + `timestampMs` (descendente)
- Alcance: colección

---

## 6. FCM — tópicos por ruta

Para que un viajero reciba avisos solo de su ruta, la app se suscribe
al tópico de esa ruta cuando la consulta o la marca como favorita:

| Tópico | Quién se suscribe | Para qué |
|---|---|---|
| `reportes-H27` | Quien sigue o consulta la H27 | "3 viajeros reportan bus lleno en la H27" |
| `reportes-{routeCode}` | Igual, por cada ruta | Mismo aviso, por ruta |
| `alertas-bogota` | Todos en Bogotá (opcional) | Avisos generales de la ciudad |

Reglas:

- El nombre del tópico usa el `routeCode` tal cual (`H27`, `B907`,
  `Z10-7367` no: los tópicos son por **ruta**, no por bus).
- La suscripción se hace desde la app (`subscribeToTopic` del SDK de
  Firebase); la cancelación, al dejar de seguir la ruta.
- **El envío NO lo hace la app** (un teléfono no puede enviar a un
  tópico): lo hace una Cloud Function al crearse un reporte (ver §7)
  o manualmente desde la consola de Firebase.
- Frecuencia: para no saturar, el envío se limita a **1 aviso por ruta
  cada 15 minutos** y solo cuando hay al menos 2 reportes del mismo
  tipo en esa ventana (un solo reporte no dispara aviso).

---

## 7. Cloud Function (opcional, segunda fase — no hace falta para lanzar)

Si se quiere, una función en el plan Spark (gratis dentro de la cuota)
puede hacer dos cosas al crearse un documento en `reports`:

1. **Agregar** el conteo del día en `reportCounts/{routeCode}_{día}`
   (así el panel lee un solo documento en vez de 100).
2. **Avisar por FCM** al tópico `reportes-{routeCode}` con la regla de
   frecuencia del §6.

Sin esta función la comunidad ya funciona: el panel lee los reportes
directamente de Firestore y la cola del teléfono los envía. La función
es una mejora, no un requisito.

---

## 8. Qué NO se hace (límites honestos)

- No hay cuentas ni inicio de sesión: nadie puede borrar "sus"
  reportes desde otro teléfono, y eso está bien así.
- No se guardan ubicaciones ni recorridos de nadie.
- No hay moderación automática: un reporte falso se diluye entre los
  demás; si un día hace falta, el siguiente paso es App Check + el
  límite por dispositivo del §4.
- No se promete entrega instantánea: el reporte se guarda en el
  teléfono y se envía cuando hay internet y backend (store-and-forward);
  si no hay conexión, espera.
- **No hay credenciales en este documento**: las claves reales
  (`google-services.json`, `VITE_FIREBASE_*`) las genera la consola de
  Firebase y Jose las guarda donde corresponde. Si alguien ofrece
  "claves de ejemplo" para pegar, no son válidas.

---

## 9. Lista de verificación (para el día de la conexión)

- [ ] Proyecto Firebase Spark creado (paso 1)
- [ ] Firestore creado en producción con las reglas del §4
- [ ] Índice compuesto de `reports` creado (§5)
- [ ] App Android registrada con paquete `com.duna.app`
- [ ] `google-services.json` en `android/app/` (NO en GitHub)
- [ ] Adaptador `firestoreReportsAdapter.ts` creado e implementado
- [ ] Panel montado con `syncAdapter` en App.tsx
- [ ] Prueba de dos teléfonos (§2, paso 7) correcta
- [ ] Documento de prueba borrado de Firestore
