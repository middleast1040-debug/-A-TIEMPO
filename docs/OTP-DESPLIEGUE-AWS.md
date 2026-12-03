# Despliegue del servidor OpenTripPlanner (OTP) para D' UNA — en AWS (prueba gratis)

Guía paso a paso para poner el planeador multimodal real de D' UNA
en la prueba gratuita de AWS, como servidor **temporal** mientras se
sigue insistiendo con Oracle Cloud gratis.

> Estado: **pendiente**. No se ha creado ninguna cuenta ni gastado
> nada. Todo lo de esta guía es trabajo por hacer, no trabajo hecho.
>
> Documento base: `OTP-DESPLIEGUE.md` (el despliegue genérico).
> Esta guía adapta esos mismos pasos a AWS y no inventa otros:
> mismo Ubuntu 24.04, mismo Docker, mismo OTP 2.7.0, mismo grafo
> de Bogotá recortado (§8 del documento base).
>
> Precios verificados: **27 nov 2026** (listas de precios de AWS y
> comparadores; ver Fuentes al final). AWS cambia precios de vez
> en cuando: confirma el precio en la consola antes de lanzar.

## 0. El plan en una página

| Punto | Decisión |
|---|---|
| Para qué | Servidor temporal del planeador (OTP) mientras se insiste con Oracle gratis |
| Cuenta | AWS a nombre de **Lennis** (como Oracle), con su tarjeta |
| Instancia | `t3.medium` (2 vCPU / 4 GiB), Ubuntu 24.04, disco 30 GB gp3 |
| Región | **us-east-1 (Norte de Virginia)** — ver §1 |
| Costo | ~$36,42/mes, pagado con el crédito gratis |
| Crédito | $100 al registrarse + hasta $100 por 5 actividades = **$200 máx.** |
| Duración | 6 meses o hasta agotar el crédito (lo que pase primero) |
| Si Oracle se logra | Migrar el OTP a Oracle ($0) y abandonar AWS |
| Si Oracle no se logra | Pasar a Contabo (€4,40/mes, 4 vCPU / 8 GB) antes de que se acabe el crédito |

**Regla de oro: elegir el plan Free al crear la cuenta, NUNCA el
plan de pago por uso.** En el plan Free no hay cobros sorpresa
cuando se acaba el crédito: la cuenta se cierra sola. Si alguien
cambia la cuenta a pago por uso, la tarjeta sí empezaría a cobrar.
Nadie cambia de plan sin avisar a Jose.

**Nunca crear una segunda cuenta de AWS para conseguir más
créditos.** Va contra las condiciones de AWS y pueden cerrar las
cuentas.

## 1. Región y costo: por qué us-east-1 (Norte de Virginia)

El servidor que necesita OTP es `t3.medium` (2 vCPU / 4 GiB).
Precios bajo demanda (Linux, verificados 27 nov 2026):

| Concepto | us-east-1 (Virginia) | sa-east-1 (São Paulo) |
|---|---|---|
| t3.medium, 730 h/mes | $0,0416/h → **$30,37/mes** | $0,0672/h → **$49,06/mes** |
| Disco EBS gp3, 30 GB | $0,08/GB-mes → **$2,40/mes** | $0,152/GB-mes → **$4,56/mes** |
| IPv4 pública (1) | $0,005/h → **$3,65/mes** | $0,005/h → **$3,65/mes** |
| **Total al mes** | **~$36,42** | **~$57,27** |
| $200 de crédito alcanzan | **~5,5 meses** | ~3,5 meses |
| $100 de crédito alcanzan | ~2,7 meses | ~1,7 meses |

**Recomendación: us-east-1.** El mismo servidor cuesta un 62 % más
en São Paulo, y con el crédito gratis eso son **2 meses menos**
de servidor. São Paulo está geográficamente más cerca de Bogotá,
pero para este trabajo no importa: cada consulta del planeador es
una sola petición HTTP, y una diferencia de decenas de
milisegundos no se nota al planear un viaje. (No pude verificar
mediciones reales de latencia desde Bogotá a cada región; la
decisión se toma por precio, que sí está verificado.)

El plazo de 6 meses del plan gratis y el crédito se acaban casi a
la vez en Virginia: $200 / $36,42 ≈ 5,5 meses. Es decir, **el
crédito se agota unas dos semanas antes de los 6 meses**; no hay que
contar con un sexto mes completo.

Otras cosas que cobran (para no llevarse sorpresas):

- **Egreso de datos:** los primeros 100 GB/mes de salida a
  internet son gratis. Las respuestas del planeador son JSON
  pequeños; no hay riesgo de pasar de 100 GB.
- **NO crear:** balanceador de carga (~$22/mes), NAT Gateway
  (~$32/mes + tráfico) ni base de datos RDS permanente. Este
  despliegue no los necesita.
- **Volúmenes y snapshots olvidados siguen cobrando** ($0,08 y
  $0,05 por GB-mes). Al terminar una instancia, borrar también
  sus discos si no se van a usar.

## 2. Crear la cuenta AWS (la hace Lennis)

La cuenta va a nombre de Lennis, como la de Oracle. **Ella llena
los formularios**; nadie le pide sus datos por el chat.

1. Entrar a <https://aws.amazon.com/free> y pulsar
   **Create a free account**.
2. Correo de Lennis, nombre y contraseña segura. Guardar la
   contraseña en un lugar seguro (no en el chat).
3. **Elegir el plan Free** cuando AWS pregunte. Es el plan que
   dura hasta 6 meses o hasta agotar el crédito, sin cobros
   sorpresa. No elegir el plan de pago por uso.
4. **Tarjeta:** tener la tarjeta a mano. El registro nuevo de AWS
   (desde sep 2026) a veces no pide tarjeta al inicio, pero el
   registro clásico sí la pide para verificar la identidad. Si la
   pide, AWS hace un **cargo temporal de verificación
   (normalmente $1)** que se anula en unos días: no es un cobro.
5. **Verificación por teléfono:** AWS llama o envía un SMS con un
   código. Tener el teléfono a mano y contestar.
6. **Verificación de identidad:** AWS puede pedir verificar la
   identidad (a veces con documento). Seguir lo que pida la
   pantalla.
7. Al entrar por primera vez, activar la **autenticación en dos
   pasos (MFA)** en el usuario raíz (Security Credentials →
   Multi-factor authentication), con una app de autenticación.
   Es la llave de la cuenta: sin MFA, cualquiera con la
   contraseña entra.
8. **Apuntar la fecha de creación de la cuenta.** El plan gratis
   termina 6 meses después de ese día, o antes si se agota el
   crédito. Anotar también la fecha límite en un lugar visible.

> Si AWS ofrece el "registro por proyectos" nuevo, las pantallas
> pueden verse distintas, pero los puntos son los mismos: plan
> Free, tarjeta a mano por si la pide, teléfono para el código,
> MFA activado.

## 3. Conseguir los otros $100 (5 actividades, $20 cada una)

Solo $100 aparecen solos al registrarse. Los otros $100 se ganan
completando 5 actividades en el widget **Explore AWS** de la
página principal de la consola (cada una vale $20). La lista
exacta puede cambiar; **la consola es la fuente de verdad**.
En nov 2026 las actividades eran:

| # | Actividad | $ |
|---|---|---|
| 1 | Crear un presupuesto con AWS Budgets | $20 |
| 2 | Lanzar una instancia EC2 | $20 |
| 3 | Probar un modelo en Amazon Bedrock (playground) | $20 |
| 4 | Crear una app web con AWS Lambda | $20 |
| 5 | Crear una base de datos Aurora o RDS | $20 |

Consejos para no gastar el crédito en las actividades:

- **La actividad 2 (EC2) se completa sola** al crear la
  instancia del §5: no hay que lanzar nada extra.
- **La actividad 1 (Budgets) conviene hacerla primero** (ver §11.1):
  es el presupuesto que vigila el gasto.
- **La actividad 5 (RDS) crea una base de datos que cobra por
  hora.** En cuanto el crédito de $20 aparezca, **borrar la base
  de datos** (RDS → Databases → Delete). No dejarla encendida.
- **Bedrock (actividad 3):** usar solo el playground con el
  modelo más barato y una prueba corta; revisar el costo después.
- **Lambda (actividad 4):** crear la función de ejemplo y no
  dejarla con disparadores que se ejecuten solos.
- **Plazo:** las actividades hay que completarlas dentro de los
  6 meses desde la creación de la cuenta.
- Comprobar el saldo en **Billing and Cost Management →
  Credits**: ahí debe verse el total ($200 si se completaron las
  5 actividades sin haber gastado nada todavía).

## 4. Elegir la región antes de crear nada

1. En la consola, arriba a la derecha, abrir el selector de
   región y elegir **US East (N. Virginia) — us-east-1**.
2. **Todo** lo que se cree después (instancia, disco, security
   group) vive en esa región. Los recursos no se mueven entre
   regiones: si algo se crea en otra región por error, hay que
   borrarlo y volverlo a crear en us-east-1.
3. AWS no tiene el concepto de "AD" de Oracle. Tiene **zonas de
   disponibilidad (AZ)** dentro de la región (us-east-1a, 1b…).
   Para un solo servidor da igual cuál se elija; dejar la que
   ponga la consola por defecto.

## 5. Crear la instancia: t3.medium, Ubuntu 24.04

En la consola de EC2 (región us-east-1):

1. **Launch instance**. Nombre: `duna-otp`.
2. **Imagen (AMI):** buscar `Ubuntu Server 24.04 LTS (HVM),
   SSD Volume Type`, arquitectura **x86_64** (el t3 es Intel).
   No copiar un ID de AMI de internet: los IDs cambian por
   región; elegir la imagen por nombre en la consola.
3. **Tipo de instancia:** `t3.medium` (2 vCPU, 4 GiB). **Nunca
   subir de t3.medium**: un tipo mayor se come el crédito en
   semanas. Verificar el tipo en la pantalla de resumen antes
   de lanzar.
4. **Par de claves:** crear un par nuevo, nombre `duna-otp-aws`,
   tipo RSA, formato `.pem`. **Descargar el archivo una sola
   vez** (AWS no lo vuelve a mostrar) y guardarlo en un lugar
   seguro, fuera del repo. En el computador, darle permiso
   solo-lectura:
   ```bash
   chmod 400 duna-otp-aws.pem
   ```
   Nunca subir el `.pem` al repo, al chat ni a ningún servicio.
5. **Red:** usar la VPC por defecto. Activar **Auto-assign
   public IP**. Para que la IP no cambie si la instancia se
   detiene, asignar una **Elastic IP** y asociarla a la
   instancia: cuesta lo mismo que la IP automática ($0,005/h),
   pero es fija. (Una Elastic IP sin asociar también cobra;
   no dejar IPs sueltas.)
6. **Disco:** 30 GB, tipo **gp3**, volumen raíz. Marcar
   **Delete on termination: Sí** para que el disco no siga
   cobrando si la instancia se borra.
7. **Security group** (grupo de seguridad) nuevo, nombre
   `duna-otp-sg`, con estas reglas de entrada y **ninguna más**:

   | Tipo | Puerto | Origen | Para qué |
   |---|---|---|---|
   | SSH | 22 | Mi IP (`My IP` en la consola) | Entrar a administrar |
   | HTTP | 80 | 0.0.0.0/0 | Caddy (redirige a HTTPS) |
   | HTTPS | 443 | 0.0.0.0/0 | Caddy (OTP por HTTPS) |

   **El puerto 8080 (OTP) NO se abre a internet.** OTP no tiene
   contraseña: quien llegue al 8080 podría usar el servidor.
   El público lo sirve Caddy (§7).
8. Lanzar. Anotar la **IP pública** (o la Elastic IP) y el
   **ID de la instancia** (`i-…`).

Conectarse (desde el computador donde esté el `.pem`):

```bash
ssh -i duna-otp-aws.pem ubuntu@<IP-PUBLICA>
```

El usuario es `ubuntu` (en AWS no existe el usuario `opc` de
Oracle). La primera vez SSH preguntará si se confía en la
huella: decir que sí y seguir.

> **Sobre el t3 y los créditos de CPU:** el t3.medium es
> "burstable": garantiza un 20 % de CPU y gana 24 créditos de
> CPU por hora. El OTP sirviendo planes gasta poco CPU, así
> que va sobrado. La construcción del grafo (§6) es un pico
> de CPU de 10–30 min: el modo ilimitado viene activado por
> defecto en t3, así que no se frena; el excedente se cobra a
> $0,05 por vCPU-hora, es decir, centavos por una construcción.

## 6. Instalar Docker y OTP (igual que el documento base)

Los pasos son los del documento base (`OTP-DESPLIEGUE.md`
§§2–4), con dos adaptaciones obligatorias en AWS: el usuario es
`ubuntu`, y **el PBF se recorta a Bogotá antes de construir**,
porque con 4 GiB de RAM el grafo de todo Colombia no cabe con
margen. Seguir en este orden, conectado por SSH a la instancia:

```bash
# 1. Docker
sudo apt update && sudo apt install -y docker.io docker-compose-plugin curl jq unzip
sudo usermod -aG docker $USER   # salir de SSH y volver a entrar para que aplique

# 2. Carpeta de datos (aquí vive todo lo que OTP necesita)
mkdir -p /srv/otp
cd /srv/otp

# 3. GTFS oficial de Bogotá (se actualiza cada semana; ver §10)
curl -L -o GTFS.zip https://gtfs.transmilenio.gov.co/GTFS.zip
unzip -l GTFS.zip | head   # debe listar stops.txt, routes.txt, trips.txt, stop_times.txt…

# 4. Calles de Colombia (extracto Geofabrik; ~0,6–1 GB, tarda unos minutos)
curl -L -o colombia-latest.osm.pbf https://download.geofabrik.de/south-america/colombia-latest.osm.pbf
ls -lh   # GTFS.zip + colombia-latest.osm.pbf en /srv/otp

# 5. Recortar el PBF a Bogotá (OBLIGATORIO en 4 GB)
sudo apt install -y osmium-tool
osmium extract --bbox -74.25,4.45,-73.95,4.85 \
  -o bogota.osm.pbf colombia-latest.osm.pbf
# OTP lee TODOS los .pbf de la carpeta: sacar el de Colombia para que no lo cargue también
rm colombia-latest.osm.pbf   # se puede volver a descargar; la fuente es pública
ls -lh   # deben quedar GTFS.zip + bogota.osm.pbf
```

Opcional, como red de seguridad para la construcción (el paso
que más memoria pide): crear 4 GB de swap. No es obligatorio,
pero evita que un pico de memoria mate la construcción:

```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile \
  && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 6.1. Construir el grafo (una vez, y cada vez que cambien los datos)

```bash
cd /srv/otp
docker run --rm \
  -v /srv/otp:/var/otp \
  -e JAVA_OPTS="-Xmx3G" \
  opentripplanner/opentripplanner:2.7.0 \
  --build --save
```

- `-e JAVA_OPTS="-Xmx3G"`: heap de Java. Con 4 GiB de RAM total
  no se puede subir de 3 GB: el sistema y Docker necesitan el
  resto. (El documento base usa `-Xmx6G` porque suponía 8 GB;
  aquí son 3 GB.)
- `--build --save`: construye el grafo y lo guarda en
  `graph.obj`, sin servir todavía.
- La construcción con el PBF recortado tarda menos que los
  10–30 min del grafo de todo Colombia. Si falla con
  `java.lang.OutOfMemoryError: Java heap space`, revisar que el
  PBF sea el recortado (`bogota.osm.pbf`, no el de Colombia) y
  que la swap esté activa, y reintentar.
- Fijar el tag (`:2.7.0`) en vez de `:latest`. Antes de
  desplegar, confirmar el último tag estable en
  <https://hub.docker.com/r/opentripplanner/opentripplanner> y en
  <https://docs.opentripplanner.org>.

### 6.2. Servir OTP (siempre encendido)

`docker-compose.yml` en `/srv/otp` (igual que el documento base):

```yaml
services:
  otp:
    image: opentripplanner/opentripplanner:2.7.0
    container_name: duna-otp
    restart: unless-stopped
    environment:
      JAVA_OPTS: "-Xmx3G"
    volumes:
      - /srv/otp:/var/otp
    ports:
      - "127.0.0.1:8080:8080"   # solo local; el público lo sirve el proxy (§7)
    command: --load --serve
```

```bash
cd /srv/otp
docker compose up -d
docker logs -f duna-otp   # espera a "Grizzly server running" / "OTP started"
```

- `--load --serve`: carga `graph.obj` y sirve la API. El arranque
  tarda 1–3 min.
- `restart: unless-stopped`: si la instancia se reinicia, OTP
  vuelve solo.
- **No apagar la instancia para "ahorrar":** OTP tiene que estar
  encendido 24/7 para que la app lo use. Apagarla no ahorra
  casi nada (el disco y la IP siguen cobrando) y deja la app
  sin planeador.

## 7. Exponerlo con HTTPS (proxy inverso, igual que el documento base)

OTP no tiene autenticación: **nunca exponer el puerto 8080 a
internet directamente**. Poner delante Caddy (HTTPS automático)
o Nginx. Ejemplo con Caddy (en la misma instancia):

```bash
sudo apt install -y caddy
```

> Si `apt` no encuentra el paquete `caddy`, seguir la
> instalación oficial para Debian/Ubuntu en
> <https://caddyserver.com/docs/install#debian-ubuntu-raspbian>
> (hay que añadir el repositorio de Caddy primero).

`/etc/caddy/Caddyfile`:

```caddy
otp.duna.app {
    reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo systemctl reload caddy
```

> OJO (verificado 27 nov 2026 en Cloudflare): `duna.app` YA está
> registrado por otro, no se puede comprar. El `otp.duna.app`
> de esta guía es solo un ejemplo: si se quiere dominio propio
> hay que elegir otro nombre (por ejemplo `dunaapp.app`,
> verificando que esté libre) y usarlo en el Caddyfile. Precio
> de referencia en Cloudflare para un `.app` libre: $8,20 el
> primer año, $14,20/año la renovación. La opción gratis de
> DuckDNS (§7.1) no depende de esto y funciona igual.

- Cambiar `otp.duna.app` por el dominio real y apuntar su DNS
  (registro A) a la IP pública (o Elastic IP) de la instancia.
- Caddy emite el certificado Let's Encrypt solo. Con Nginx, usar
  Certbot.
- **Sin dominio no hay HTTPS, y sin HTTPS la app no puede usar
  el servidor** (la app vive en HTTPS y el navegador bloquea
  peticiones a `http://`). Hay dos caminos: el dominio propio
  de pago (arriba) o el subdominio gratis (§7.1). Mientras no
  haya ninguno, el servidor se puede probar por IP con los
  `curl` del §9, pero la app no lo usará hasta tener HTTPS.

### 7.1. Opción gratis: subdominio DuckDNS ($0)

Si no se quiere pagar el dominio todavía, un subdominio gratis
de DuckDNS sirve igual para el HTTPS:

1. Entrar a <https://www.duckdns.org> y crear la cuenta gratis
   (con Google o GitHub, por ejemplo).
2. Crear un subdominio, por ejemplo `duna-otp.duckdns.org`, y
   apuntarlo a la Elastic IP de la instancia (se escribe la IP
   en la web de DuckDNS; con Elastic IP no cambia, así que se
   hace una sola vez).
3. En `/etc/caddy/Caddyfile`, usar el subdominio en vez de
   `otp.duna.app`:

```caddy
duna-otp.duckdns.org {
    reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo systemctl reload caddy
```

4. En `VITE_OTP_URL` (§8) usar `https://duna-otp.duckdns.org`.

Caddy emite el certificado Let's Encrypt igual que con un
dominio propio, porque DuckDNS es un dominio público normal.
El token de DuckDNS no se comparte ni se guarda en el repo:
vive solo en la cuenta de DuckDNS.

Ventajas: $0. Desventajas: la dirección es menos profesional
y depende de un servicio gratuito de terceros (si DuckDNS
falla, el nombre deja de resolver). Cuando se pueda, conviene
pasarse a un dominio propio (`duna.app` está ocupado, habría
que elegir otro nombre), que además servirá para publicar la
página de privacidad que exige Play Store.

- Opcional: limitar el ritmo de peticiones en el proxy para que
  un abuso no tumbe la instancia.

## 8. Conectar la app (D' UNA) al servidor

La app lee la URL en tiempo de compilación desde la variable
`VITE_OTP_URL`. Es la URL pública del proxy, **sin barra final y
sin `/otp/...`** (el cliente añade la ruta).

```bash
# .env.production (local, no se sube al repo) o variable en Vercel
VITE_OTP_URL=https://otp.duna.app
```

En Vercel: Dashboard del proyecto → Settings → Environment
Variables → añadir `VITE_OTP_URL` → **redeploy** (las variables
`VITE_*` se incrustan al compilar; cambiar el valor sin
redeplegar no hace nada).

Comprobación en la app: abrir el Planeador multimodal y buscar
cualquier opción. Si el servidor responde, las tarjetas dicen
**"En vivo · OTP"**; si no, dicen "Estimado · datos locales" y
aparece el aviso de que el planeador completo llega cuando el
servidor esté listo.

## 9. Verificación (con curl, antes de tocar la app)

Los mismos pasos del documento base (§7), con las mismas
coordenadas de ejemplo:

```bash
# 1. El servidor está vivo (OTP2 expone salud en /otp/actuators/health)
curl -s http://127.0.0.1:8080/otp/actuators/health

# 2. El router existe y tiene datos cargados
curl -s http://127.0.0.1:8080/otp/routers/default | jq '{routerId, numberOfStops, numberOfRoutes}'

# 3. Plan de ejemplo: Estación Calle 100 → Portal Usme (Bogotá)
curl -s "http://127.0.0.1:8080/otp/routers/default/plan?fromPlace=4.6853,-74.0572&toPlace=4.5721,-74.1224&mode=WALK,TRANSIT&numItineraries=3" \
  | jq '{itinerarios: (.plan.itineraries | length), primero: .plan.itineraries[0] | {duracion_min: (.duration / 60 | floor), transbordos: .transfers, tramos: [.legs[] | {modo: .mode, ruta: (.routeShortName // "-"), de: .from.name, a: .to.name}]}}'

# 4. Lo mismo, pero contra la URL pública (HTTPS)
curl -s "https://otp.duna.app/otp/routers/default/plan?fromPlace=4.6853,-74.0572&toPlace=4.5721,-74.1224&mode=WALK,TRANSIT&numItineraries=3" \
  | jq '.plan.itineraries | length'
```

Éxito = el paso 3 devuelve 3 itinerarios con tramos `TRANSIT`
(ruta + parada de origen/destino) y al menos uno con transbordo
cuando el trayecto lo pide. Si devuelve `{"error": ...}` o
`itineraries: []`, revisar los logs (`docker logs duna-otp`) y que
`graph.obj` se haya construido con el GTFS vigente.

## 10. Actualizar los datos (cada semana)

El GTFS de TransMilenio cambia (rutas, frecuencias, paradas).
Sin actualizarlo, el planeador se queda viejo sin avisar.
Mismos pasos del documento base (§8), adaptados a 4 GB:

```bash
cd /srv/otp
curl -L -o GTFS.zip https://gtfs.transmilenio.gov.co/GTFS.zip
docker compose stop otp
docker run --rm -v /srv/otp:/var/otp -e JAVA_OPTS="-Xmx3G" \
  opentripplanner/opentripplanner:2.7.0 --build --save
docker compose up -d
# Verificar con el curl del §9, paso 3, antes de darlo por bueno.
```

El PBF de calles no hace falta descargarlo cada semana: basta
con el `bogota.osm.pbf` que ya está en `/srv/otp` (las calles
cambian poco; se puede renovar una vez al mes).

Automatizar: un cron semanal que haga lo anterior y, si el build
falla, **no reinicie el contenedor** (deja el grafo viejo
sirviendo antes que ningún grafo).

## 11. Alarmas de gasto y reglas de seguridad

### 11.1. Presupuesto y alarmas (hacer el primer día)

La actividad 1 del §3 ya es crear un presupuesto. Hacerlo así:

1. En la consola: **Billing and Cost Management → Budgets →
   Create budget → Cost budget**.
2. Nombre: `duna-otp-limite`. Monto: **$200** (todo el crédito).
3. Alertas por correo (al correo de la cuenta, el de Lennis):
   - 50 % del presupuesto ($100): aviso.
   - 80 % ($160): aviso.
   - 100 % ($200): aviso urgente.
4. Revisar el gasto una vez por semana en **Billing and Cost
   Management → Cost Explorer** (o en el widget de costo de la
   página principal de la consola). El gasto normal es
   ~$36/mes: si un mes marca mucho más, algo se encendió de
   más (una base de datos, otro servicio) y hay que apagarlo.

### 11.2. Reglas que no se rompen

- **Nunca subir de `t3.medium`.** Ni `t3.large`, ni `m5`, ni
  nada mayor: el crédito se acabaría en semanas.
- **Nunca cambiar el plan Free a pago por uso sin avisar a
  Jose.** En el plan Free la tarjeta no cobra aunque se acabe
  el crédito; en pago por uso sí.
- **Nunca crear una segunda cuenta para más créditos.**
- **Nunca crear balanceador, NAT Gateway ni RDS permanente.**
- **Nunca abrir el puerto 8080** en el security group.
- **Nunca subir el `.pem` a ningún lado** (ni repo, ni chat,
  ni correo). Si se pierde, se crea un par nuevo y se cambia
  la clave de la instancia (o se lanza otra instancia).
- **No dejar recursos de las actividades del §3 encendidos:**
  la base de datos RDS de prueba se borra en cuanto aparezca
  su crédito de $20.

### 11.3. Qué pasa cuando se acaba el crédito (y qué hacer antes)

- El plan Free termina a los 6 meses o al agotar el crédito,
  lo que pase primero. La cuenta se cierra sola y **los
  recursos quedan inaccesibles** (AWS los conserva 90 días y
  luego los borra). No hay cobro a la tarjeta por esto.
- **Un mes antes del final** (o cuando el presupuesto avise
  del 80 %), decidir el destino con Jose:
  - **Si Oracle ya funciona:** migrar el OTP a Oracle
    (gratis) y terminar la instancia AWS.
  - **Si Oracle no funciona:** contratar Contabo (€4,40/mes,
    4 vCPU / 8 GB) y migrar el OTP allí.
- **Cómo migrar:** lo más limpio es reconstruir el grafo en el
  servidor nuevo con los pasos del §6 (las fuentes — GTFS y
  PBF — son públicas y el build tarda minutos con el PBF
  recortado). Antes de terminar la instancia AWS, copiar fuera
  una copia de seguridad por si acaso:
  ```bash
  # Desde el computador local, con el .pem
  scp -i duna-otp-aws.pem -r ubuntu@<IP-PUBLICA>:/srv/otp ./otp-respaldo
  ```
  Eso descarga `graph.obj`, `GTFS.zip`, `bogota.osm.pbf` y
  `docker-compose.yml`. El `Caddyfile` vive en
  `/etc/caddy/Caddyfile`; si se quiere guardar, copiarlo aparte.
  Después, cambiar `VITE_OTP_URL` en Vercel a la URL nueva y
  redeplegar.
- **Terminar la instancia a tiempo:** cuando el OTP ya esté
  sirviendo en el servidor nuevo, terminar la instancia AWS
  (EC2 → Instances → Terminate) y comprobar que no queden
  volúmenes sueltos (EC2 → Volumes) ni Elastic IPs sin asociar
  (EC2 → Elastic IPs), porque seguirían cobrando.

## 12. Checklist: qué debe tener Jose a mano

- [ ] **Tarjeta** de Lennis (por si el registro la pide para
  verificar la identidad; cargo temporal de ~$1 que se anula).
- [ ] **Teléfono** de Lennis a mano para el código de
  verificación de AWS (llamada o SMS).
- [ ] **Correo** de Lennis con acceso (ahí llegan las alertas
  de gasto y los avisos de AWS).
- [ ] **App de autenticación** instalada (para el MFA de la
  cuenta raíz).
- [ ] **Fecha de creación de la cuenta** anotada (el plan
  gratis termina 6 meses después).
- [ ] **Archivo `.pem`** (`duna-otp-aws.pem`) guardado en un
  lugar seguro, con `chmod 400`.
- [ ] **IP pública / Elastic IP** de la instancia anotada.
- [ ] **Dominio**: `duna.app` está ocupado (verificado en
  Cloudflare 27 nov 2026); o se usa DuckDNS gratis (§7.1) o
  se compra otro nombre `.app` ($8,20 el primer año,
  $14,20/año la renovación en Cloudflare). Sin dominio no hay
  HTTPS y la app no puede usar el servidor.
- [ ] **Avisar a Muse** cuando la cuenta esté creada, para
  seguir con el §5 en adelante y apuntar `VITE_OTP_URL`.

## 13. Resumen de verificación final

- [ ] Cuenta creada en plan **Free**, MFA activado, región
  **us-east-1**.
- [ ] 5 actividades del §3 completadas, $200 de crédito visibles
  en Billing → Credits (o $100 si alguna actividad no aplica).
- [ ] Presupuesto de $200 con alertas al 50 %, 80 % y 100 %.
- [ ] Instancia `t3.medium`, Ubuntu 24.04, 30 GB gp3, security
  group con solo 22 (Mi IP), 80 y 443.
- [ ] `docker logs duna-otp` sin errores y grafo cargado.
- [ ] `curl` del §9, paso 3, devuelve 3 itinerarios
  Calle 100 → Portal Usme.
- [ ] `https://otp.duna.app/otp/routers/default/plan?...`
  responde igual desde internet.
- [ ] `VITE_OTP_URL=https://otp.duna.app` en Vercel + redeploy.
- [ ] En la app, el Planeador multimodal muestra tarjetas
  **"En vivo · OTP"**.
- [ ] Cron semanal de actualización del GTFS (§10) activo.

## 14. Qué NO hace este despliegue (igual que el documento base, §10)

- **Tiempos en vivo (GTFS-Realtime):** este OTP planifica con
  horarios GTFS. Para llegadas en vivo hay que añadir al
  `otp-config.json` un actualizador de GTFS-Realtime con los
  feeds de TransMilenio y reconstruir el grafo. No es requisito
  para el planeador.
- **Otras ciudades:** el GTFS aquí es solo Bogotá. Cada ciudad
  necesita su GTFS y su PBF antes de planificar fuera de
  Bogotá. La app seguirá mostrando "estimado" donde no haya
  grafo.
- **Analítica o cuentas:** OTP no guarda quién consulta qué.

## Fuentes (verificadas 27 nov 2026)

- Plan gratis de AWS ($100 al registrarse + hasta $100 por
  actividades, 6 meses o hasta agotar el crédito):
  <https://aws.amazon.com/free/> y
  <https://builder.aws.com/content/3JW3kTH5S2UOzu1rvebQ1SDin34/aws-free-tier-in-2026-build-learn-and-avoid-surprise-charges>
- Cómo conseguir los $200 (5 actividades de $20):
  <https://builder.aws.com/content/3IYKWUos90Tb9i70dYTx2WsOdsq/aws-gives-you-dollar200-heres-how-to-get-all-of-it>
- Precio t3.medium us-east-1 ($0,0416/h = $30,37/mes):
  <https://www.devzero.io/instances/aws/t3.medium> y
  <https://leanopstech.com/blog/ec2-instance-cost-per-month/>
- Precio t3.medium sa-east-1 ($0,0672/h = $49,06/mes):
  <https://www.doit.com/compute/compute/aws/sa-east-1/t3.medium>
- Precios por región (EBS gp3: $0,08/GB-mes en us-east-1,
  $0,152 en sa-east-1; IPv4 $0,005/h en todas las regiones):
  <https://dev.clowdey.ai/blog/aws-prices-by-region/>
- OTP2 — documentación oficial:
  <https://docs.opentripplanner.org>
- OTP2 — imagen Docker:
  <https://hub.docker.com/r/opentripplanner/opentripplanner>
- GTFS Bogotá: <https://gtfs.transmilenio.gov.co/GTFS.zip>
- OSM Colombia (Geofabrik):
  <https://download.geofabrik.de/south-america/colombia-latest.osm.pbf>
- Cliente OTP en la app: `src/services/multimodalService.ts`
  (`fetchOtpPlan`, `VITE_OTP_URL`)
- UI del planeador: `src/components/MultimodalPlanner.tsx`
