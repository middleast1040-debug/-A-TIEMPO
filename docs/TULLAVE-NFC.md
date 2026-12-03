# Saldo TuLlave por NFC — investigación y estado

Fecha: 2026-11-23. Proyecto D' UNA. Solo lectura; nada sale del teléfono.

## Resumen ejecutivo

- **El formato de la tarjeta SÍ está determinado desde fuentes públicas.**
  Paradero (Croma Labs, código abierto MIT) ya lee saldo y últimos viajes
  de la TuLlave por NFC, y su código muestra los comandos exactos y el
  parseo. Ese formato está implementado en
  `src/services/tullaveNfcService.ts` (`parseCardResponses`) y verificado
  con vectores sintéticos (8/8 comprobaciones, ver §6).
- **La lectura real en D' UNA todavía NO funciona.** Falta el puente
  nativo IsoDep: el plugin genérico de Capacitor que se instaló
  (`@capgo/capacitor-nfc`) no puede enviar los APDU ISO 7816 que la
  tarjeta exige. El servicio falla con el código honesto
  `bridge-pending` en vez de inventar un saldo, y el panel
  (`TuLlaveNfcPanel.tsx`) lo dice claro. Lo que SÍ funciona hoy con el
  plugin: detectar si el teléfono tiene NFC, si está encendido, y
  descubrir la tarjeta (su id y sus tecnologías).
- **La recarga sigue sin API**: es un enlace al portal oficial de
  TuLlave. Nada de esto cambia eso.

## 1. Qué tecnología usa la tarjeta

- **Tarjeta: MIFARE DESFire (NXP)**, familia ISO 14443-A. Se habla con
  ella como tarjeta ISO 7816-4 por **IsoDep** (Android) o sesión de
  etiqueta ISO 14443 (iOS). NO es una tarjeta NDEF ni MIFARE Classic:
  no hay que autenticar sectores con claves, se selecciona una
  aplicación por su AID y se leen archivos con comandos estándar.
- **Aplicación TuLlave, AID `D4 10 00 00 03 00 01`.** Seleccionarla debe
  responder con el status word `90 00`; si no, la tarjeta no es una
  TuLlave.
- **Solo lectura.** Los comandos usados son de lectura (SELECT, GET
  BALANCE propietario, READ BINARY, READ RECORD). No se escribe nada en
  la tarjeta y no se necesita ninguna clave.

## 2. Cómo lo hace Paradero (fuente principal)

Repositorio público, licencia MIT:
**https://github.com/croma-labs/paradero**
(organización `croma-labs`, repo `paradero`; revisión consultada:
commit `ae3d533`, 2026-11-23).

Archivos exactos:

| Archivo | Qué aporta |
|---|---|
| `modules/tullave/android/src/main/java/co/usecroma/tullave/TullaveModule.kt` | Android: `IsoDep.get(tag)`, timeout 5 s, `transceive` con los APDU, en orden: selectApp → balance → purse → selectCard → 10 registros |
| `modules/tullave/ios/TullaveModule.swift` | iOS: `NFCTagReaderSession` con polling `.iso14443`; acepta etiqueta `.iso7816` o `.miFare` con familia `.desfire`; mismos APDU con `sendCommand` / `sendMiFareISO7816Command` |
| `src/transit/tullave.ts` | El parseo puro (saldo, número, movimientos, fechas BCD) — adaptado en `tullaveNfcService.ts` con atribución |
| `src/lib/tullave.ts` | Orquestación: `canReadCards()`, `readCard()`, códigos de error (`unsupported`, `cancelled`, `timeout`, `lost`, `not_tullave`, `failed`) y la nota de privacidad: "Nothing is sent anywhere and nothing is kept after the screen closes" |
| `modules/tullave/src/TullaveModule.ts` | Interfaz TS del módulo nativo (`isAvailable`, `read(prompts)`, `cancel`, `CardResponses` en hex) |
| `LICENSE` | MIT, Copyright (c) 2026 Croma and the Paradero contributors |

### Comandos APDU (idénticos en Android e iOS)

| Paso | APDU (hex) | Qué devuelve |
|---|---|---|
| Seleccionar app | `00 A4 04 00 07 D4 10 00 00 03 00 01` | Debe terminar en `9000` |
| Saldo | `90 4C 00 00 04` | Saldo (ver §3) + `9000` |
| Monedero (purse) | `00 B0 86 00 42` | Archivo SFI 6, 66 bytes + `9000` |
| Seleccionar tarjeta | `00 A4 00 00 02 42 00` | Archivo `4200`; número en bytes 8-15 |
| Registro n (1-10) | `00 B2 n 24 2E` | Registro SFI 4 (46 bytes) + `9000`; si uno falla se ignora y se sigue con el siguiente |

## 3. Formato de los datos (parseo)

Documentado en `src/transit/tullave.ts` de Paradero ("Layout, from the
card itself") e implementado tal cual en `parseCardResponses`:

- **Saldo**: 4 bytes big-endian en el offset 0, MÁS un segundo valor de
  3 bytes big-endian en el offset 5 cuando está presente. Si la respuesta
  no termina en `90 00`, no es una TuLlave.
- **Monedero (purse, SFI 6)**: si su primer byte es `01`, los 4 bytes
  del offset 4 se RESTAN del saldo.
- **Número de tarjeta**: bytes 8-15 de la respuesta a seleccionar el
  archivo `4200`, escritos como dígitos hex (16 caracteres).
- **Registros (SFI 4, 1 a 10, los más recientes primero)**: cada registro
  tiene 33 bytes de datos + `90 00` (35 bytes en total).
  - byte 0: tipo — `1` viaje, `2` recarga, `4` recarga cancelada, otro valor = otro movimiento.
  - bytes 3-5: saldo después del movimiento, big-endian.
  - bytes 11-13: monto, big-endian.
  - bytes 26-32: fecha en BCD, en este orden: siglo (26), año (27), mes
    (28), día (29), hora (30), minuto (31), segundo (32). Es hora local
    de Bogotá tal como la escribió la tarjeta; se muestra como está, sin
    convertir de zona horaria.
  - Un registro todo en ceros (sin fecha, monto 0, saldo 0) se descarta.

## 4. Qué se puede leer sin claves — y qué no

- **Se puede leer sin claves**: saldo, número de tarjeta y últimos 10
  movimientos. Todo eso viaja en claro por IsoDep tras seleccionar la
  app por su AID público.
- **No se puede (ni se intenta)**: escribir en la tarjeta, activar
  recargas, ni leer datos personales. La tarjeta no guarda el nombre del
  titular en estos archivos.
- **Matiz sin verificar — color de tarjeta**: la app "Consulta Saldo
  Transmilenio" (Cristian Javier Prieto Buitrago, Play Store,
  `com.tuxerito.consultasaldotransmilenio`) dice que solo funciona con
  las tarjetas TuLlave verdes y que las rojas y las azules de cliente
  frecuente "usan un sistema de seguridad que solo es accesible por
  TransMilenio". En cambio, TransMilenio promociona la lectura NFC en
  TransMiApp mostrando una tarjeta roja. Paradero no distingue por
  color: simplemente selecciona la app y exige `9000`. **Conclusión
  honesta: no sabemos si las tarjetas personalizadas (rojas) y las
  billetera (azules) responden a estos comandos.** Hay que probarlo con
  tarjetas reales de cada color.
- **MoviliXa** también lee el saldo por NFC en Android, pero su código
  no es público (o no se encontró su repositorio), así que no se pudo
  contrastar el formato con una segunda implementación abierta.
  TransMiApp (oficial) también lo hace, igualmente sin código público.

## 5. El plugin Capacitor: qué se instaló y qué NO puede hacer

El candidato que nombraba la tarea, `@capacitor-community/nfc`, **no
existe en npm** (404 en el registro el 2026-11-23). Se evaluaron las
alternativas:

| Plugin | Estado | Sirve para TuLlave |
|---|---|---|
| `@capacitor-community/nfc` | No existe en npm (404) | No |
| `@capgo/capacitor-nfc` 8.3.11 | **Instalado.** Gratis, mantenido, Capacitor 8 (`peerDependencies: @capacitor/core >=8.0.0`). Port del plugin phonegap-nfc | **Solo a medias**: detecta NFC, estado y tarjetas; su `transceive` solo habla NfcA/NfcV, NO IsoDep |
| `@capawesome-team/capacitor-nfc` 8.x | Activo, Capacitor 8, comandos en bruto en Android/iOS | En teoría sí (raw commands), pero es de pago (Capawesome Insiders, suscripción) — no se instaló |

**El problema técnico, verificado en el código del plugin instalado**
(`node_modules/@capgo/capacitor-nfc/dist/esm/definitions.d.ts` y
`android/.../CapacitorNfcPlugin.java`): `transceive()` usa
`NfcA` o `NfcV` y su documentación lo dice explícito — "On Android,
uses `NfcV` or `NfcA`". La TuLlave (DESFire) exige APDUs ISO 7816 por
**IsoDep** (ISO 14443-4). Enviar estos APDU por NfcA en bruto no es el
transporte que Paradero usa y no está verificado: no se intentó, para
no vender una lectura que no se puede probar.

**Lo que el plugin instalado SÍ aporta** (y el servicio lo usa):
`isSupported()`, `getStatus()`, `showSettings()`, `startScanning()` con
`tagDiscovered` (id + `techTypes` + tipo). El permiso
`android.permission.NFC` ya viene declarado en el manifiesto del plugin
y `npx cap sync android` lo registró (5 plugins, incluido
`@capgo/capacitor-nfc@8.3.11`).

**Lo que falta para la lectura real**: un puente nativo pequeño, propio
de D' UNA, que replique lo que hace Paradero (código MIT, con
atribución a Croma Labs):

- **Android** (Kotlin, en el futuro plugin local): `NfcAdapter`
  + `enableReaderMode` con flags `NFC_A | NFC_B |
  SKIP_NDEF_CHECK`, `IsoDep.get(tag)`, timeout 5000, `connect()`,
  `transceive` con los APDU de §2 en orden, `close()` en `finally`.
- **iOS** (Swift): `NFCTagReaderSession(pollingOption: [.iso14443])`,
  aceptar `.iso7816` o `.miFare` DESFire, mismos APDU. Requiere la
  capacidad NFC y el entitlement
  `com.apple.developer.nfc.readersession.formats` con formato TAG.
  (iOS no es objetivo ahora: D' UNA apunta primero a Android/Play Store.)
- En el servicio ya existe el punto de enganche:
  `TuLlaveNfcBridge` (`isAvailable()`, `read(): Promise<CardResponses>`,
  `cancel()`) + `setNfcBridge()`. Cuando el puente exista, `readCard()`
  funciona sin cambiar nada más.

## 6. Verificación hecha (sin teléfono real)

- **Parseo**: `parseCardResponses` probado con vectores sintéticos
  construidos según el formato de §3 (script en `/tmp`,
  `tullave-nfc-parser-test.ts`, con `npx tsx`): 8/8 comprobaciones OK —
  saldo 17750, número de tarjeta, fecha BCD `2026-11-08T07:42:10`,
  tipo/monto de un viaje ($3.550), resta del purse (17750+500−1000 =
  17250), rechazo `not_tullave` sin `9000`, recarga tipo 2 y descarte de
  registro vacío. Son datos inventados para probar el código, no
  lecturas reales.
- **`npx cap sync android`**: OK — 5 plugins, incluido el NFC.
- **`npx tsc --noEmit`**: 0 errores en los archivos nuevos
  (`tullaveNfcService.ts`, `TuLlaveNfcPanel.tsx`). El repo tiene errores
  preexistentes en otros archivos que no se tocaron (ver entrega).
- **NO verificado** (exige teléfono real): que una TuLlave real responda
  `9000` al seleccionar la app, el saldo real, los registros reales, el
  comportamiento con tarjetas rojas/azules, ni el puente IsoDep.

## 7. Qué hace falta (teléfono real)

1. Un teléfono Android con NFC + una tarjeta TuLlave real (idealmente
   una verde básica y, si se puede, una roja personalizada y una azul
   para el matiz de §4).
2. Construir el puente nativo IsoDep (§5) y registrarlo con
   `setNfcBridge()`.
3. En el teléfono: abrir la pestaña Mi Tarjeta → "Leer mi tarjeta con
   NFC" → acercar la tarjeta → comprobar que el saldo mostrado coincide
   con el del validador/tótem y que los últimos viajes coinciden.
4. Solo después de esa comprobación, el panel podrá dejar de decir "en
   preparación" y Mi Tarjeta podrá mostrar el saldo leído como real.
   Hasta entonces, la simulación local sigue etiquetada como ejemplo.

## 8. Privacidad y recarga

- La lectura es local: el servicio no hace ninguna petición de red y no
  guarda nada fuera del teléfono. El número de tarjeta solo se muestra
  enmascarado (últimos 4) en el panel.
- La recarga NO tiene API y no forma parte de este trabajo: sigue siendo
  un enlace al portal oficial de TuLlave, como ya dice Mi Tarjeta.
