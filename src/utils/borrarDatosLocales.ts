/**
 * D' UNA — «Borrar todo en este teléfono» (Ajustes → Legal).
 *
 * Borra los datos locales de la app: favoritos, lugares, tarjetas
 * TuLlave guardadas en el teléfono (número, alias, saldo y
 * movimientos leídos por NFC), ajustes, alarmas, reportes locales,
 * alias del chat, identidad de la red de pasajeros y el token de
 * notificaciones guardado. También borra las bases y cachés locales
 * (las rutas descargadas se vuelven a descargar con internet).
 *
 * NO toca la tarjeta física TuLlave ni su saldo real: eso vive en la
 * tarjeta y en Recaudo Bogotá, no en D' UNA. Los reportes y mensajes
 * ya enviados vencen solos a los 45 minutos; un mensaje del buzón ya
 * enviado no se retira desde la app (se pide por correo).
 */
export async function borrarTodosLosDatosLocales(): Promise<void> {
  try {
    localStorage.clear();
  } catch {
    /* sin almacenamiento local */
  }
  try {
    sessionStorage.clear();
  } catch {
    /* sin almacenamiento de sesión */
  }
  // Bases locales (IndexedDB): hoy solo las rutas GTFS descargadas.
  try {
    const databases =
      typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function'
        ? await indexedDB.databases()
        : [{ name: 'duna-gtfs-data' }];
    await Promise.all(
      databases
        .map((db) => db.name)
        .filter((name): name is string => Boolean(name))
        .map(
          (name) =>
            new Promise<void>((resolve) => {
              const req = indexedDB.deleteDatabase(name);
              req.onsuccess = () => resolve();
              req.onerror = () => resolve();
              req.onblocked = () => resolve();
            }),
        ),
    );
  } catch {
    /* si no se puede, el resto ya quedó borrado */
  }
  // Cachés locales (app y rutas sin conexión; se rehacen con internet).
  try {
    if (typeof caches !== 'undefined') {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
    }
  } catch {
    /* si no se puede, el resto ya quedó borrado */
  }
}
