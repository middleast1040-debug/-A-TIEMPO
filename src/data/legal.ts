/**
 * Documentos legales de D' UNA — textos VERBATIM del borrador
 * (~/workspace/duna-capturas/legal-duna-borrador.md, versión 1.0,
 * 22 de Noviembre de 2026).
 *
 * No inventar NIT, dirección ni correo: el contacto queda como
 * "d.una.muevete@gmail.com", correo oficial definido 2026-11-23.
 * Para editar un texto, se edita aquí; el lector (LegalReaderModal)
 * es genérico y no contiene texto legal.
 *
 * Cambios 2026-12-01 (Jose): §3 de Términos ("Uso gratuito y sin
 * cuenta") eliminado — repetía el §1 y la app no tiene versión de
 * pago; §§4–13 renumerados a §§3–12. §2 aclarado (D' UNA no recarga
 * dentro de la app, solo muestra dónde recargar). Documento
 * "Atribuciones y Fuentes de Datos" retirado: la app ya no muestra
 * atribuciones ni fuentes de datos.
 */

export type LegalDocId = 'terminos' | 'privacidad';

export interface LegalSection {
  title: string;
  /** Párrafos en orden. Si hay viñetas, van después del primer párrafo. */
  paragraphs: string[];
  bullets?: string[];
  /** Párrafos que van después de las viñetas, si las hay. */
  trailingParagraphs?: string[];
}

export interface LegalDocument {
  id: LegalDocId;
  title: string;
  date: string;
  sections: LegalSection[];
}

export const LEGAL_DOCS: LegalDocument[] = [
  {
    id: 'terminos',
    title: 'Términos y Condiciones de Uso',
    date: '22 de Noviembre de 2026',
    sections: [
      {
        title: 'Qué es D\u2019 UNA',
        paragraphs: [
          'D\u2019 UNA es una aplicación gratuita de movilidad para varias ciudades de Colombia. Te dice a qué hora sale tu bus, te muestra el mapa con las rutas y paraderos, te deja guardar rutas favoritas, seguir un bus por su código, reportar novedades en dos toques y poner alarmas para no perder tu salida. Empieza en Bogotá y crecerá ciudad a ciudad. Nuestro lema es "Muévete, sin complicaciones".',
        ],
      },
      {
        title: '1. Aceptación de estos términos',
        paragraphs: [
          'Al descargar o usar D\u2019 UNA aceptas estos Términos y Condiciones y la Política de Privacidad. Si no estás de acuerdo, no uses la aplicación. El uso de la app es libre y gratuito, y no exige crear una cuenta.',
        ],
      },
      {
        title: '2. Qué es D\u2019 UNA y qué no es',
        paragraphs: [
          'D\u2019 UNA no presta el servicio de transporte. No es TransMilenio S.A. ni ninguna empresa operadora, y no está afiliada a ellas ni avalada por ellas. D\u2019 UNA tampoco vende pasajes ni recarga tu tarjeta dentro de la app: solo te muestra dónde recargar (puntos y recarga web oficial). Si tu teléfono tiene NFC, puede leer localmente el saldo y los últimos movimientos de tu TuLlave acercándola al teléfono; esa lectura no sale de tu teléfono. La información de rutas, paraderos y horarios proviene de los datos oficiales publicados por los sistemas de transporte.',
        ],
      },
      {
        title: '3. Los tiempos son orientativos',
        paragraphs: [
          'Los tiempos de salida que muestra D\u2019 UNA son estimaciones. Cuando hay un bus real en circulación, la app usa su posición en vivo; cuando no lo hay, muestra el horario programado. Los datos vienen de fuentes oficiales y de terceros, y pueden tener errores, retrasos o interrupciones. D\u2019 UNA no garantiza que un bus llegue a la hora mostrada. Llega al paradero con tiempo suficiente: la app es una ayuda para planear, no una promesa de llegada.',
        ],
      },
      {
        title: '4. Ubicación y permisos',
        paragraphs: [
          'D\u2019 UNA puede pedirte permiso para usar tu ubicación (GPS) y mostrarte dónde estás en el mapa y qué sale cerca de ti. La ubicación se usa solo mientras usas la app y solo si tú das el permiso; puedes negarlo y la app seguirá funcionando buscando por ruta o por paradero. D\u2019 UNA nunca usa tu ubicación en segundo plano. Los detalles están en la Política de Privacidad.',
        ],
      },
      {
        title: '5. Reportes de la comunidad',
        paragraphs: [
          'Puedes reportar en dos toques si un bus va lleno, si no pasó o si hay una novedad en la ruta. Tus reportes deben ser veraces y respetuosos: no escribas insultos, datos personales de otras personas ni información falsa. Por ahora, tus reportes se guardan solo en tu teléfono. Si en el futuro los reportes se comparten con otros usuarios, D\u2019 UNA podrá retirar los que incumplan estas reglas.',
        ],
      },
      {
        title: '6. Apoyo voluntario',
        paragraphs: [
          'D\u2019 UNA se mantiene con apoyos voluntarios de quienes quieran ayudar. El apoyo no es una compra: no desbloquea funciones, no da ventajas y no tiene monto fijo. Tú eliges cuánto aportar y cada cuánto (mensual, semestral o anual), o puedes no aportar nada. El pago lo procesa Wompi (tarjeta o Bre-B): D\u2019 UNA no ve, no recibe ni guarda números de tarjeta, claves ni datos bancarios. Si pagas con el QR o la llave Bre-B directamente desde tu banco, el pago es manual y D\u2019 UNA no recibe confirmación automática. Los apoyos son voluntarios y no se devuelven, salvo que haya un error en el cobro, que se gestiona con Wompi.',
        ],
      },
      {
        title: '7. Conducta del usuario',
        paragraphs: [
          'Usa D\u2019 UNA solo para fines lícitos. No intentes interferir con la app o con sus servidores, no copies ni redistribuyas su contenido para otros fines, y no uses la app para molestar o engañar a otros usuarios. D\u2019 UNA podrá retirar reportes y limitar las funciones que dependan de sus servidores a quien incumpla estos términos.',
        ],
      },
      {
        title: '8. Propiedad intelectual',
        paragraphs: [
          'El nombre D\u2019 UNA, su logo, su diseño y el contenido propio de la app pertenecen a D\u2019 UNA. Puedes usar la app para moverte, pero no puedes copiar su diseño, su logo ni su contenido para crear otra app o para fines comerciales sin permiso.',
        ],
      },
      {
        title: '9. Enlaces y servicios de terceros',
        paragraphs: [
          'D\u2019 UNA usa servicios de terceros para funcionar: Wompi para los pagos, mapas y datos abiertos de transporte, clima y búsqueda de lugares. Cada uno tiene sus propias condiciones y políticas, que aplican cuando los usas a través de D\u2019 UNA. D\u2019 UNA no controla esos servicios ni responde por sus fallos.',
        ],
      },
      {
        title: '10. Disponibilidad y cambios',
        paragraphs: [
          'D\u2019 UNA puede cambiar, mejorar o suspender funciones en cualquier momento, sin aviso previo. También puede actualizar estos términos: la versión vigente será siempre la que se publique dentro de la app, con su fecha. Si sigues usando la app después de un cambio, aceptas la versión nueva.',
        ],
      },
      {
        title: '11. Limitación de responsabilidad',
        paragraphs: [
          'D\u2019 UNA se ofrece "tal como está". No nos hacemos responsables si pierdes un bus, si un dato está desactualizado, si el mapa o los datos en vivo fallan, ni por daños derivados del uso de la app, dentro de lo que permite la ley colombiana. D\u2019 UNA no presta el transporte: cualquier reclamo sobre el servicio de transporte debe dirigirse a la empresa operadora o al sistema de transporte de tu ciudad.',
        ],
      },
      {
        title: '12. Ley aplicable y contacto',
        paragraphs: [
          'Estos términos se rigen por las leyes de Colombia. Para preguntas, reclamos o solicitudes sobre estos términos, escribe a d.una.muevete@gmail.com.',
        ],
      },
    ],
  },
  {
    id: 'privacidad',
    title: 'Política de Privacidad y Tratamiento de Datos Personales',
    date: '22 de Noviembre de 2026',
    sections: [
      {
        title: 'Responsable del tratamiento',
        paragraphs: [
          'Responsable: D\u2019 UNA. Correo de contacto: d.una.muevete@gmail.com. D\u2019 UNA trata tus datos personales conforme a la Ley 1581 de 2012, el Decreto 1377 de 2013 y las normas que los desarrollan. Esta política aplica a la aplicación móvil D\u2019 UNA (Android y, cuando exista, iOS) y a su página web.',
        ],
      },
      {
        title: '1. Qué datos recogemos (y qué no)',
        paragraphs: [
          'D\u2019 UNA está diseñada para pedirte lo mínimo. No pedimos tu nombre, correo, teléfono, cédula ni contraseña, y no tienes que crear una cuenta para usarla. Lo que sí puede tratarse al usar la app:',
        ],
        bullets: [
          'Tu ubicación (GPS): solo si das el permiso en tu teléfono, solo mientras usas la app, y solo para mostrarte dónde estás y qué sale cerca de ti. Puedes negarla y la app seguirá funcionando. Nunca la usamos en segundo plano.',
          'Lo que guardas en tu teléfono: tus rutas favoritas, tus reportes, tus alarmas, tu ciudad, tu tema (claro u oscuro) y tus ajustes. Todo esto vive únicamente en tu teléfono, no en servidores de D\u2019 UNA. Si borras los datos de la app o la desinstalas, se elimina.',
          'Tu identificador de notificaciones: si activas las notificaciones, tu teléfono recibe un identificador de Firebase (FCM) para poder enviarte los avisos. Solo se usa para eso.',
          'Datos técnicos de las consultas en vivo: cuando pides tiempos en vivo, tu teléfono consulta un servidor de D\u2019 UNA que puede registrar datos técnicos breves (por ejemplo, la fecha y la ruta consultada) para que el servicio funcione y protegerse de abusos. No se asocian a tu identidad ni se venden.',
        ],
        trailingParagraphs: [
          'D\u2019 UNA no usa analítica de terceros, no muestra anuncios y no vende ni comparte tus datos personales con nadie para publicidad.',
        ],
      },
      {
        title: '2. Para qué usamos los datos',
        paragraphs: [
          'Solo para prestarte el servicio: mostrarte el mapa y tu posición, calcular tus salidas, guardar tus favoritos y alarmas, enviarte las notificaciones que activaste, atender tus reportes y mejorar la app. No usamos tus datos para ningún otro fin.',
        ],
      },
      {
        title: '3. Tu ubicación, en detalle',
        paragraphs: [
          'Antes de usar tu ubicación, la app te pide permiso con el aviso de tu teléfono. Puedes cambiar el permiso cuando quieras en los ajustes de tu teléfono. Si no das el permiso, puedes seguir usando D\u2019 UNA buscando por código de ruta, por paradero o por ciudad. D\u2019 UNA no guarda un historial de dónde has estado.',
        ],
      },
      {
        title: '4. Qué se guarda en tu teléfono',
        paragraphs: [
          'Tus favoritos, reportes, alarmas, ajustes y el tema se guardan en el almacenamiento local de tu teléfono. Nadie más los ve. Puedes borrarlos desde la app (quitando favoritos y reportes) o borrando los datos de la app o desinstalándola.',
        ],
      },
      {
        title: '5. Con quién compartimos datos',
        paragraphs: [
          'No vendemos tus datos ni los compartimos con terceros para publicidad. Solo intervienen los servicios necesarios para que la app funcione:',
        ],
        bullets: [
          'Wompi: procesa los apoyos voluntarios. D\u2019 UNA no recibe ni guarda tus datos de tarjeta o de banco.',
          'Firebase (Google): envía las notificaciones push, si las activas.',
          'Vercel: aloja el servidor que consulta los tiempos en vivo por ti.',
          'Nominatim / OpenStreetMap: cuando buscas una dirección, esa búsqueda se envía a este servicio para encontrar el lugar.',
          'Open-Meteo: consulta el clima de tu ciudad.',
        ],
        trailingParagraphs: [
          'Cada uno de estos servicios tiene su propia política de privacidad.',
        ],
      },
      {
        title: '6. Pagos y Wompi',
        paragraphs: [
          'Cuando apoyas a D\u2019 UNA, el pago lo cobra y lo procesa Wompi S.A.S., no D\u2019 UNA. D\u2019 UNA no ve, no recibe ni guarda números de tarjeta, fechas de vencimiento, códigos de seguridad ni datos bancarios. El comprobante de tu apoyo lo emite Wompi. Wompi tiene su propia Política para el Tratamiento de Datos Personales, disponible en wompi.co. Si pagas con Bre-B directamente desde tu banco, ese pago se hace entre tú y tu banco; D\u2019 UNA no lo ve ni recibe sus datos.',
        ],
      },
      {
        title: '7. Conservación',
        paragraphs: [
          'Lo que está en tu teléfono se conserva hasta que tú lo borres o desinstales la app. El identificador de notificaciones se conserva mientras tengas las notificaciones activas. Los registros técnicos del servidor se guardan poco tiempo y solo con fines de funcionamiento y seguridad.',
        ],
      },
      {
        title: '8. Tus derechos (Habeas Data)',
        paragraphs: [
          'Como titular de tus datos puedes: conocer, actualizar y rectificar tus datos; pedir la supresión de tus datos; solicitar prueba de la autorización que diste; y revocar tu autorización en cualquier momento. Como casi todo lo que usa D\u2019 UNA vive en tu teléfono, ejerces estos derechos directamente: borra favoritos, reportes, alarmas en la app, quita el permiso de ubicación en los ajustes de tu teléfono, desactiva las notificaciones, o borra los datos de la app o desinstálala. Para cualquier otro dato, o si quieres que atendamos tu solicitud, escríbenos a d.una.muevete@gmail.com. Atenderemos tu solicitud en los plazos que fija la ley. Si consideras que no la atendimos bien, puedes acudir a la Superintendencia de Industria y Comercio (SIC).',
        ],
      },
      {
        title: '9. Menores de edad',
        paragraphs: [
          'D\u2019 UNA puede ser usada por menores de 18 años con autorización de sus padres o representantes legales. No pedimos datos personales a los menores. Los padres o representantes pueden pedir la eliminación de los datos de un menor escribiendo al correo de contacto de D\u2019 UNA.',
        ],
      },
      {
        title: '10. Seguridad',
        paragraphs: [
          'Usamos conexiones cifradas (HTTPS) y solo pedimos los permisos necesarios. Los datos que viven en tu teléfono están protegidos por la seguridad de tu propio dispositivo. Ningún sistema es infalible, pero trabajamos para proteger tu información.',
        ],
      },
      {
        title: '11. Cambios en esta política',
        paragraphs: [
          'Publicaremos cualquier cambio en esta política dentro de la app y actualizaremos su fecha. Si el cambio es importante, te lo haremos saber en la app.',
        ],
      },
      {
        title: '12. Contacto',
        paragraphs: [
          'Correo de contacto de D\u2019 UNA: d.una.muevete@gmail.com. Para ejercer tus derechos o resolver dudas sobre tus datos, escríbenos a ese correo.',
        ],
      },
    ],
  },
];

export function getLegalDoc(id: LegalDocId | null | undefined): LegalDocument | null {
  if (!id) return null;
  return LEGAL_DOCS.find((d) => d.id === id) ?? null;
}
