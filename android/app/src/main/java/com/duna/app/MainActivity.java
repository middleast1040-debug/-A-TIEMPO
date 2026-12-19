package com.duna.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Puente del widget tablero (2026-12-08): la app le pasa la
        // próxima salida real para la pantalla de inicio.
        try {
            registerPlugin(DunaWidgetPlugin.class);
        } catch (Throwable ignored) {
            // El widget nunca debe impedir abrir la app.
        }
        // Puente P2P entre pasajeros (idea Keet, 2026-12-08): Bare/
        // Hyperswarm embebido, corre solo en Android 10+.
        // Ver docs/KEET-P2P.md.
        try {
            registerPlugin(DunaP2PPlugin.class);
        } catch (Throwable ignored) {
            // La red de pasajeros nunca debe impedir abrir la app.
        }
        // Puente NFC TuLlave (2026-12-19): IsoDep solo lectura.
        try {
            registerPlugin(DunaNfcPlugin.class);
        } catch (Throwable ignored) {
            // NFC nunca debe impedir abrir la app.
        }
        super.onCreate(savedInstanceState);
    }
}
