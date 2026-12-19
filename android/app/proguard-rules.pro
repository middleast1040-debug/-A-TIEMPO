# D' UNA — reglas R8 (minify + shrinkResources, 2026-12-19).
# Protegen lo que se carga por reflexión o por nombre desde JS,
# el manifiesto o el motor nativo. Sin esto, R8 podría renombrar
# o borrar clases y la app se abriría y se cerraría.

# Código propio: actividad, widget tablero y plugins P2P/widget.
-keep class com.duna.app.** { *; }

# Capacitor y sus plugins (geolocalización, notificaciones, NFC):
# se registran por nombre de clase en capacitor.plugins.json.
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class app.capgo.** { *; }
-keepattributes *Annotation*
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# Motor de la red de pasajeros (bare-kit): clases.jar + JNI.
-keep class to.holepunch.bare.** { *; }

# Firebase / Google Services (push): sus reglas propias ya vienen
# con la librería; esto cubre lo que se busca por reflexión.
-keep class com.google.firebase.** { *; }
-dontwarn com.google.firebase.**
