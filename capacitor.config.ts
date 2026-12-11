import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.duna.app',
  appName: "D' UNA",
  webDir: 'dist',
  // La app web ya es la misma que corre en el navegador: React + Vite.
  // Capacitor la empaqueta tal cual dentro de una app Android nativa.
  android: {
    // Permitir que el WebView cargue el mapa y las APIs por HTTPS sin
    // restricciones extra; no se usa contenido mixto http.
    allowMixedContent: false,
  },
  plugins: {
    // Notificaciones push (FCM) — se activa cuando haya proyecto Firebase.
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    // Notificaciones locales (alarmas "Sal en X min") — sin servidor.
    LocalNotifications: {
      smallIcon: 'ic_stat_icon',
      iconColor: '#0B4FFF',
    },
    // Bluetooth LE — mensajería sin datos (futuro, fase nativa).
    // El plugin solo se usa cuando la app corre en Android; en la web
    // no hace nada y no rompe el build.
  },
};

export default config;
