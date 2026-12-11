package com.duna.app;

import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

/**
 * D' UNA — Puente P2P entre pasajeros (idea Keet/Holepunch).
 *
 * Motor real desde 2026-12-08: Bare embebido (bare-kit 2.5.5) con un
 * worklet Hyperswarm (p2p-worklet/worklet.js -> asset p2p.bundle).
 * Ver docs/KEET-P2P.md.
 *
 * Degradación honesta:
 *   - Android < 10 (API 29): bare-kit no corre; se responde
 *     "android_menor_10" sin cargar ninguna librería nativa y el resto
 *     de la app funciona igual (minSdk de la app sigue en 24).
 *   - Si el motor no carga (librería ausente, etc.): "no_disponible".
 * Nunca se finge una conexión: peers es el conteo real del swarm.
 *
 * Contrato JS: src/services/p2pReports.ts (DunaP2P).
 * Eventos hacia JS: "report" {payload}, "peers" {peers}.
 */
@CapacitorPlugin(name = "DunaP2P")
public class DunaP2PPlugin extends Plugin {

    /** bare-kit pide Android 10 (API 29) o posterior. */
    private static final int MIN_API_FOR_P2P = 29;

    private DunaP2PEngine engine;
    private String engineError;

    private boolean isAndroidTooOld() {
        return Build.VERSION.SDK_INT < MIN_API_FOR_P2P;
    }

    /**
     * Crea el motor solo en Android 10+. La clase del motor es la única
     * que referencia bare-kit, así que en API < 29 ni se carga.
     */
    private DunaP2PEngine engine() {
        if (isAndroidTooOld()) return null;
        if (engine == null && engineError == null) {
            try {
                // Sonda honesta: si libbare-kit.so no está en el APK,
                // esto lanza y respondemos "no_disponible", sin fingir.
                System.loadLibrary("bare-kit");
                engine = new DunaP2PEngine(getContext(), new DunaP2PEngine.Listener() {
                    @Override
                    public void onReport(String payloadJson) {
                        JSObject event = new JSObject();
                        event.put("payload", payloadJson);
                        notifyListeners("report", event);
                    }

                    @Override
                    public void onPeers(int peers) {
                        JSObject event = new JSObject();
                        event.put("peers", peers);
                        notifyListeners("peers", event);
                    }

                    @Override
                    public void onError(String message) {
                        engineError = message;
                    }
                });
            } catch (Throwable e) {
                engineError = String.valueOf(e.getMessage());
                engine = null;
            }
        }
        return engine;
    }

    private JSObject unavailable() {
        JSObject result = new JSObject();
        result.put("ok", false);
        result.put("reason", isAndroidTooOld() ? "android_menor_10" : "no_disponible");
        return result;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        // BLINDAJE: consultar estado NUNCA carga el motor ni la librería
        // nativa. Solo se toca al conectar de verdad (start/publish).
        JSObject result = new JSObject();
        boolean available = !isAndroidTooOld() && engineError == null;
        result.put("available", available);
        if (!available) {
            result.put("reason", isAndroidTooOld() ? "android_menor_10" : "no_disponible");
        }
        result.put("peers", engine != null ? engine.getPeers() : 0);
        call.resolve(result);
    }

    /**
     * Entra a la red (swarm) del tema recibido: topicHex es el SHA-256
     * de "duna:<RUTA>:<fecha>" calculado en JS (32 bytes). reports es la
     * cola store-and-forward vigente, para compartirla al conectar.
     */
    @PluginMethod
    public void start(PluginCall call) {
        String topicHex = call.getString("topicHex");
        if (topicHex == null || topicHex.length() != 64) {
            call.resolve(unavailable());
            return;
        }
        DunaP2PEngine e = engine();
        if (e == null) {
            call.resolve(unavailable());
            return;
        }
        JSONArray reports = call.getArray("reports");
        try {
            e.start(topicHex, reports);
        } catch (Throwable t) {
            engineError = String.valueOf(t.getMessage());
            call.resolve(unavailable());
            return;
        }
        JSObject result = new JSObject();
        result.put("ok", true);
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            if (engine != null) engine.stop();
        } catch (Throwable ignored) {
        }
        call.resolve();
    }

    /** Publica un reporte firmado (JSON) a los pares conectados. */
    @PluginMethod
    public void publish(PluginCall call) {
        String payload = call.getString("payload");
        DunaP2PEngine e = engine();
        if (e == null || payload == null) {
            call.resolve(unavailable());
            return;
        }
        try {
            e.publish(payload);
        } catch (Throwable t) {
            call.resolve(unavailable());
            return;
        }
        JSObject result = new JSObject();
        result.put("ok", true);
        call.resolve(result);
    }

    @Override
    protected void handleOnPause() {
        try { if (engine != null) engine.suspend(); } catch (Throwable ignored) {}
    }

    @Override
    protected void handleOnResume() {
        try { if (engine != null) engine.resume(); } catch (Throwable ignored) {}
    }

    @Override
    protected void handleOnDestroy() {
        try { if (engine != null) engine.stop(); } catch (Throwable ignored) {}
    }
}
