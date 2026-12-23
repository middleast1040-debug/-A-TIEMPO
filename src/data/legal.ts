/**
 * Documentos legales de D' UNA.
 *
 * Actualizados el 23 de Diciembre de 2026 para decir lo que la app
 * hace hoy: reportes, chat de ruta y buzón por internet (Supabase),
 * red de pasajeros teléfono a teléfono, lectura NFC de TuLlave sin
 * recarga dentro de la app (Maas/TransMi App con Bre-B), apoyo
 * voluntario por Bre-B y los servicios que reciben consultas
 * (GTFS-RT, Nominatim, Open-Meteo, mapas, Firebase).
 *
 * Reglas de Jose que se mantienen: nombre exacto D' UNA (D, apóstrofo,
 * espacio, UNA), meses con inicial mayúscula, sin anuncios ni
 * Plus/premium, apoyo voluntario, y NUNCA mencionar en la app la
 * tecnología de la red de pasajeros: solo «red de pasajeros».
 * No inventar NIT ni dirección: el contacto es d.una.muevete@gmail.com.
 * La página pública de privacidad (public/privacidad.html) lleva el
 * mismo texto de Privacidad: si se edita aquí, se actualiza allá.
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
    date: '23 de Diciembre de 2026',
    sections: [
      {
        title: 'Qué es D\u2019 UNA',
        paragraphs: [
          'D\u2019 UNA es una aplicación gratuita de movilidad para varias ciudades de Colombia. Te dice a qué hora sale tu bus, te muestra el mapa con las rutas y paraderos, te deja guardar rutas favoritas, seguir un bus por su código, reportar novedades en dos toques, hablar con pasajeros de tu ruta y poner alarmas para no perder tu salida. Empieza en Bogotá y crecerá ciudad a ciudad. Es completamente gratuita, sin anuncios y sin versiones de pago: no hay Plus ni premium. Nuestro lema es "Muévete, sin complicaciones".',
        ],
      },
      {
        title: '1. Aceptación de estos términos',
        paragraphs: [
          'Al descargar o usar D\u2019 UNA aceptas estos Términos y Condiciones y la Política de Privacidad. Si no estás de acuerdo, no uses la aplicación. El uso de la app es libre y gratuito, y no exige crear una cuenta. Si eres menor de 18 años, úsala con autorización de tus padres o representantes legales.',
        ],
      },
      {
        title: '2. Qué es D\u2019 UNA y qué no es',
        paragraphs: [
          'D\u2019 UNA no presta el servicio de transporte. No es TransMilenio S.A., ni Recaudo Bogotá, ni Maas, ni ninguna empresa operadora, y no está afiliada a ellas ni avalada por ellas. D\u2019 UNA tampoco vende pasajes ni recarga tu tarjeta: la recarga de TuLlave se hace en los puntos oficiales y en las aplicaciones oficiales como Maas o TransMi App (en Maas también con Bre-B); D\u2019 UNA solo te muestra dónde recargar y te lleva a esas aplicaciones con un enlace. Si tu teléfono tiene NFC, D\u2019 UNA puede leer el saldo, el número y los últimos movimientos de tu TuLlave acercándola al teléfono; es solo lectura, no recarga ni activa la tarjeta, y esa lectura no sale de tu teléfono. La información de rutas, paraderos y horarios proviene de los datos oficiales publicados por los sistemas de transporte.',
        ],
      },
      {
        title: '3. Los tiempos son orientativos',
        paragraphs: [
          'Los tiempos de salida que muestra D\u2019 UNA son estimaciones. Cuando hay un bus real en circulación y el sistema publica su posición, la app usa ese dato en vivo y lo marca como tal; cuando no lo hay, muestra el horario programado y lo dice. Los datos vienen de fuentes oficiales y de terceros, y pueden tener errores, retrasos o interrupciones. D\u2019 UNA no garantiza que un bus llegue a la hora mostrada. Llega al paradero con tiempo suficiente: la app es una ayuda para planear, no una promesa de llegada.',
        ],
      },
      {
        title: '4. Ubicación y permisos',
        paragraphs: [
          'D\u2019 UNA puede pedirte permiso para usar tu ubicación (GPS) y mostrarte dónde estás en el mapa y qué sale cerca de ti. La ubicación se usa solo mientras usas la app y solo si tú das el permiso; puedes negarlo y la app seguirá funcionando buscando por ruta o por paradero. D\u2019 UNA nunca usa tu ubicación en segundo plano ni guarda un historial de dónde has estado. Los detalles de qué sale de tu teléfono y a dónde están en la Política de Privacidad.',
        ],
      },
      {
        title: '5. Reportes, chat de ruta y red de pasajeros',
        paragraphs: [
          'Puedes reportar en dos toques si un bus va lleno, si no pasó o si hay una novedad en la ruta, confirmar el reporte de otro pasajero con "Yo también lo vi" y escribir mensajes cortos en el chat de tu ruta. Los reportes y mensajes se comparten con los pasajeros de tu ruta por internet y por la red de pasajeros, sin cuenta y sin tu nombre, y vencen a los 45 minutos.',
          'Al reportar y al escribir aceptas estas reglas: sé veraz y respetuoso; no escribas insultos, enlaces, teléfonos, correos ni datos personales tuyos ni de otras personas (tampoco en tu alias, si usas uno); no publiques información falsa ni spam. La app filtra automáticamente groserías, enlaces y datos personales antes de enviar, pero ningún filtro es perfecto. Puedes reportar y bloquear mensajes de otros pasajeros, y D\u2019 UNA podrá retirar reportes y mensajes que incumplan estas reglas y limitar estas funciones a quien las incumpla. Los reportes y mensajes son avisos de pasajeros, no información oficial.',
        ],
      },
      {
        title: '6. Buzón de sugerencias',
        paragraphs: [
          'En Ajustes hay un buzón para enviarnos sugerencias y fallos, sin cuenta. Tu mensaje lo lee el equipo de D\u2019 UNA para mejorar la app. No escribas datos personales en el buzón: no los necesitamos. Si quieres una respuesta, escríbenos mejor al correo de contacto.',
        ],
      },
      {
        title: '7. Apoyo voluntario',
        paragraphs: [
          'D\u2019 UNA se mantiene con apoyos voluntarios de quienes quieran ayudar. El apoyo no es una compra: no desbloquea funciones, no da ventajas y no tiene monto fijo. Tú eliges cuánto aportar y cada cuánto (mensual, semestral o anual), o puedes no aportar nada; todas las funciones son gratis para todos, apoyes o no.',
          'Hoy el apoyo se envía por Bre-B directamente desde tu banco a la llave que muestra la app. Es un aporte que tú envías cada vez: no hay cobro automático ni suscripción que cancelar. D\u2019 UNA no ve, no recibe ni guarda números de tarjeta, claves ni datos bancarios, y no recibe confirmación automática del envío; tu banco te mostrará el nombre del titular de la llave antes de que confirmes. Los apoyos son voluntarios y no se devuelven, salvo error: si te equivocas de monto o de llave, escríbenos pronto a d.una.muevete@gmail.com y revisaremos tu caso; la devolución dependerá de que el dinero haya llegado y de las reglas de tu banco y de Bre-B.',
        ],
      },
      {
        title: '8. Conducta del usuario',
        paragraphs: [
          'Usa D\u2019 UNA solo para fines lícitos. No intentes interferir con la app o con sus servidores, no copies ni redistribuyas su contenido para otros fines, y no uses la app para molestar o engañar a otros usuarios.',
        ],
      },
      {
        title: '9. Propiedad intelectual',
        paragraphs: [
          'El nombre D\u2019 UNA, su logo, su diseño y el contenido propio de la app pertenecen a D\u2019 UNA. Puedes usar la app para moverte, pero no puedes copiar su diseño, su logo ni su contenido para crear otra app o para fines comerciales sin permiso.',
        ],
      },
      {
        title: '10. Enlaces y servicios de terceros',
        paragraphs: [
          'D\u2019 UNA usa servicios de terceros para funcionar: datos oficiales de transporte en vivo (GTFS-RT), mapas, búsqueda de direcciones, clima, notificaciones y los servidores donde viajan los reportes, el chat y el buzón. También te enlaza a aplicaciones oficiales como Maas o TransMi App para recargar tu TuLlave. Cada servicio tiene sus propias condiciones y políticas, que aplican cuando los usas a través de D\u2019 UNA o al salir a ellos. D\u2019 UNA no controla esos servicios ni responde por sus fallos.',
        ],
      },
      {
        title: '11. Disponibilidad y cambios',
        paragraphs: [
          'D\u2019 UNA puede cambiar, mejorar o suspender funciones en cualquier momento, sin aviso previo. También puede actualizar estos términos: la versión vigente será siempre la que se publique dentro de la app, con su fecha. Si sigues usando la app después de un cambio, aceptas la versión nueva.',
        ],
      },
      {
        title: '12. Limitación de responsabilidad',
        paragraphs: [
          'D\u2019 UNA se ofrece "tal como está". No nos hacemos responsables si pierdes un bus, si un dato está desactualizado, si el mapa o los datos en vivo fallan, ni por daños derivados del uso de la app, dentro de lo que permite la ley colombiana. D\u2019 UNA no presta el transporte ni recarga tarjetas: cualquier reclamo sobre el servicio de transporte debe dirigirse a la empresa operadora o al sistema de transporte de tu ciudad, y cualquier reclamo sobre saldo o recarga de TuLlave, a Recaudo Bogotá o a la aplicación donde recargaste.',
        ],
      },
      {
        title: '13. Ley aplicable y contacto',
        paragraphs: [
          'Estos términos se rigen por las leyes de Colombia. Para preguntas, reclamos o solicitudes sobre estos términos, escribe a d.una.muevete@gmail.com.',
        ],
      },
    ],
  },
  {
    id: 'privacidad',
    title: 'Política de Privacidad y Tratamiento de Datos Personales',
    date: '23 de Diciembre de 2026',
    sections: [
      {
        title: 'Responsable del tratamiento',
        paragraphs: [
          'Responsable: D\u2019 UNA. Correo de contacto: d.una.muevete@gmail.com. D\u2019 UNA trata tus datos conforme a la Ley 1581 de 2012, el Decreto 1377 de 2013 y las normas que los desarrollan. Esta política aplica a la aplicación móvil D\u2019 UNA y a su página web. En español claro: D\u2019 UNA está hecha para pedirte lo mínimo, no tiene cuentas, no muestra anuncios y no vende datos.',
        ],
      },
      {
        title: '1. Qué no pedimos',
        paragraphs: [
          'No pedimos tu nombre, correo, teléfono, cédula ni contraseña, y no tienes que crear una cuenta para usar D\u2019 UNA. No usamos analítica de terceros ni cookies de rastreo, no mostramos anuncios y no vendemos ni compartimos tus datos con nadie para publicidad. Solo se guarda almacenamiento local funcional en tu teléfono para que la app recuerde tus ajustes y favoritos.',
        ],
      },
      {
        title: '2. Lo que se queda en tu teléfono',
        paragraphs: [
          'Esto vive únicamente en tu teléfono y no sale de él:',
        ],
        bullets: [
          'Tus favoritos, lugares guardados y búsquedas recientes, alarmas, ciudad, tema, horizonte, accesibilidad y demás ajustes.',
          'Tus tarjetas TuLlave guardadas en la app: número, alias y color o tipo que elijas, y el saldo y los últimos movimientos leídos por NFC. La lectura NFC es solo lectura y no sale de tu teléfono.',
          'Tu alias del chat, un identificador local del dispositivo y la clave con la que la red de pasajeros firma tus reportes y mensajes. No llevan tu nombre.',
          'Tus reportes locales y, si activas las notificaciones, el identificador de notificaciones que genera Firebase, guardado en tu teléfono.',
          'El respaldo de favoritos y ajustes, solo si tú lo creas y lo guardas donde quieras.',
        ],
        trailingParagraphs: [
          'Puedes borrar todo esto cuando quieras en Ajustes, en "Borrar todo en este teléfono". Si tu teléfono hace copias de seguridad de las aplicaciones, esos datos locales podrían copiarse según los ajustes de tu propio dispositivo.',
        ],
      },
      {
        title: '3. Reportes, chat y buzón por internet (Supabase)',
        paragraphs: [
          'Para que los pasajeros de una ruta se avisen entre sí, los reportes, las confirmaciones "Yo también lo vi", el chat de ruta y el buzón de sugerencias viajan por internet usando Supabase, un servicio de servidores ubicado en São Paulo, Brasil. Sin cuenta y sin datos personales:',
        ],
        bullets: [
          'Reportes: solo la ciudad, la ruta y el tipo de aviso (por ejemplo, bus lleno o demora).',
          'Confirmaciones: solo a qué reporte corresponden.',
          'Chat de ruta: la ciudad, la ruta, tu mensaje corto y, si tú lo escribes, un alias. No pongas tu nombre ni datos personales en el mensaje ni en el alias: la app bloquea groserías, enlaces, teléfonos y correos antes de enviar, pero ningún filtro es perfecto.',
          'Buzón de sugerencias: el tipo de mensaje (sugerencia o fallo), tu texto y la ciudad. Lo lee el equipo de D\u2019 UNA; no escribas datos personales.',
        ],
        trailingParagraphs: [
          'Los reportes, confirmaciones y mensajes del chat están hechos para vencer a los 45 minutos y dejar de mostrarse. Los mensajes del buzón se conservan el tiempo necesario para leerlos y mejorar la app; como el buzón es anónimo, si quieres que borremos uno, escríbenos al correo de contacto contándonos qué decía. Como en cualquier servicio por internet, el servidor puede ver datos técnicos de la conexión, como tu dirección IP, para que el servicio funcione y protegerse de abusos.',
        ],
      },
      {
        title: '4. Red de pasajeros',
        paragraphs: [
          'Además de internet, tus reportes y mensajes del chat pueden viajar por la red de pasajeros: directamente entre los teléfonos de quienes usan tu misma ruta. No necesitas cuenta ni nombre: en el chat apareces con un alias temporal de pasajero, o con el alias que tú elijas. La red no comparte tu ubicación exacta; un reporte puede llevar solo una zona aproximada y redondeada. Todo lo que viaja por la red de pasajeros caduca a los 45 minutos, y puedes reportar y bloquear mensajes de otros pasajeros.',
        ],
      },
      {
        title: '5. Tu ubicación',
        paragraphs: [
          'D\u2019 UNA usa tu ubicación (GPS) solo si das el permiso en tu teléfono, solo mientras usas la app, y solo para mostrarte dónde estás, qué sale cerca de ti y avisos de tu zona. Puedes negar o quitar el permiso cuando quieras y la app seguirá funcionando buscando por ruta o por paradero. Nunca la usamos en segundo plano y no guardamos un historial de dónde has estado. Cuando una función consulta un servicio externo (clima, búsqueda de una dirección, sismos cercanos), ese servicio recibe las coordenadas del punto consultado, como se explica en la siguiente sección.',
        ],
      },
      {
        title: '6. Qué sale de tu teléfono y a dónde',
        paragraphs: [
          'Solo intervienen los servicios necesarios para que la app funcione. Esto es lo que recibe cada uno:',
        ],
        bullets: [
          'Supabase (São Paulo, Brasil): los reportes, confirmaciones, mensajes del chat y mensajes del buzón descritos arriba, sin cuenta ni datos personales.',
          'Servidor de D\u2019 UNA en Vercel: tus consultas de buses en vivo (la ruta o el código de bus que consultas) y la descarga de los datos de rutas actualizados. El alojamiento puede guardar registros técnicos breves, como la dirección IP, por funcionamiento y seguridad.',
          'TransMilenio (datos oficiales GTFS-RT): la app consulta directamente las posiciones, viajes y alertas oficiales. No van tus datos personales; como en toda conexión, el servidor ve tu dirección IP.',
          'Nominatim / OpenStreetMap: cuando buscas una dirección, el texto de tu búsqueda; cuando consultas un punto del mapa, las coordenadas de ese punto, para decirte qué lugar es.',
          'Open-Meteo: las coordenadas del punto consultado, para el clima y la calidad del aire. USGS: la zona consultada, para avisos de sismos. OpenAQ, cuando esté activo: las coordenadas, para mediciones de calidad del aire.',
          'CARTO y OpenFreeMap: las piezas del mapa de la zona que estás viendo, para dibujar el mapa.',
          'Firebase (Google): si activas las notificaciones, genera un identificador para poder enviarte los avisos que actives. Solo se usa para eso.',
          'Maas / TransMi App: solo si tocas el enlace para recargar tu TuLlave. La recarga, incluido el pago con Bre-B dentro de Maas, es entre tú, esa aplicación y tu banco; D\u2019 UNA no recibe datos de tu tarjeta ni de tu recarga.',
          'Compartir viaje y SOS: solo cuando tú tocas compartir. El mensaje sale por la aplicación que elijas (por ejemplo WhatsApp) con tu ruta y destino; el SOS incluye un enlace con tu ubicación GPS exacta para quien tú lo envíes.',
          'Tu banco (Bre-B): si apoyas a D\u2019 UNA, el aporte va directo de tu banco a la llave que muestra la app. D\u2019 UNA no ve ni guarda datos de tu cuenta o tarjeta.',
        ],
        trailingParagraphs: [
          'Algunos de estos servidores están fuera de Colombia. Cada servicio tiene su propia política de privacidad, que aplica a lo que recibe.',
        ],
      },
      {
        title: '7. Apoyo voluntario y pagos',
        paragraphs: [
          'D\u2019 UNA es gratuita, sin anuncios y sin versiones de pago. El apoyo es voluntario, por el monto que tú elijas, y hoy se envía por Bre-B directamente desde tu banco. D\u2019 UNA no ve, no recibe ni guarda números de tarjeta, claves ni datos bancarios, y no hay cobro automático que cancelar: cada aporte lo envías tú. Otros medios que la app marque como "próximamente" todavía no procesan ningún pago.',
        ],
      },
      {
        title: '8. Conservación',
        paragraphs: [
          'Lo que está en tu teléfono se conserva hasta que tú lo borres con "Borrar todo en este teléfono", borres los datos de la app o la desinstales. Los reportes, confirmaciones y mensajes del chat vencen a los 45 minutos. Los mensajes del buzón se conservan el tiempo necesario para leerlos y mejorar la app. El identificador de notificaciones se conserva mientras tengas las notificaciones activas. Los registros técnicos de los servidores se guardan poco tiempo y solo con fines de funcionamiento y seguridad.',
        ],
      },
      {
        title: '9. Tus derechos (Habeas Data)',
        paragraphs: [
          'Como titular de tus datos puedes conocerlos, actualizarlos y rectificarlos, pedir su supresión, solicitar prueba de la autorización que diste y revocarla en cualquier momento. Como casi todo vive en tu teléfono y no hay cuenta, ejerces estos derechos directamente: borra todo en Ajustes con "Borrar todo en este teléfono", quita el permiso de ubicación en los ajustes de tu teléfono o desactiva las notificaciones. Ese borrado no toca tu tarjeta física TuLlave ni su saldo. Para cualquier otro dato, o si quieres que atendamos tu solicitud, escríbenos a d.una.muevete@gmail.com y la atenderemos en los plazos que fija la ley. Si consideras que no la atendimos bien, puedes acudir a la Superintendencia de Industria y Comercio (SIC).',
        ],
      },
      {
        title: '10. Menores de edad',
        paragraphs: [
          'D\u2019 UNA no está dirigida a niños. Los menores de 18 años pueden usarla con autorización de sus padres o representantes legales. No pedimos datos personales a los menores y nadie debe escribir datos personales de un menor en el chat, los reportes o el buzón. Los padres o representantes pueden pedir la eliminación de datos de un menor escribiendo al correo de contacto.',
        ],
      },
      {
        title: '11. Seguridad',
        paragraphs: [
          'Usamos conexiones cifradas (HTTPS), pedimos solo los permisos necesarios y la lectura de TuLlave por NFC es solo lectura. Los datos que viven en tu teléfono están protegidos por la seguridad de tu propio dispositivo. Ningún sistema es infalible, pero trabajamos para proteger tu información y pedirte lo mínimo.',
        ],
      },
      {
        title: '12. Cambios en esta política',
        paragraphs: [
          'Publicaremos cualquier cambio en esta política dentro de la app y en su página pública de privacidad, y actualizaremos su fecha. Si el cambio es importante, te lo haremos saber en la app.',
        ],
      },
      {
        title: '13. Contacto',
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
