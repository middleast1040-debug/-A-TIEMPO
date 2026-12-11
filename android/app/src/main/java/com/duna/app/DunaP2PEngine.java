package com.duna.app;

import android.content.Context;
import android.os.Handler;
import android.os.HandlerThread;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

import to.holepunch.bare.kit.IPC;
import to.holepunch.bare.kit.Worklet;

/**
 * D' UNA — Motor P2P real: Bare embebido (bare-kit 2.5.5) corriendo el
 * worklet Hyperswarm de p2p-worklet/worklet.js (asset p2p.bundle).
 *
 * Esta clase SOLO se instancia en Android 10+ (API 29), que es el piso
 * de bare-kit. En teléfonos más viejos DunaP2PPlugin nunca la toca, así
 * que libbare-kit.so ni se carga y la app sigue igual. Ver
 * docs/KEET-P2P.md.
 *
 * Canal con el worklet: JSON por línea sobre BareKit.IPC.
 *   -> {cmd:'start', topicHex, reports:[...]} {cmd:'publish', payload}
 *      {cmd:'stop'}
 *   <- {event:'ready'} {event:'peers', peers:N}
 *      {event:'report', payload} {event:'error', message}
 */
public class DunaP2PEngine {

    public interface Listener {
        void onReport(String payloadJson);
        void onPeers(int peers);
        void onError(String message);
    }

    private final Context context;
    private final Listener listener;
    private HandlerThread thread;
    private Handler handler;
    private Worklet worklet;
    private IPC ipc;
    private StringBuilder incoming = new StringBuilder();
    private volatile int peers = 0;
    private volatile boolean running = false;

    public DunaP2PEngine(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    public int getPeers() {
        return peers;
    }

    public boolean isRunning() {
        return running;
    }

    /** Arranca (o reinicia) el worklet en el tema de la ruta. */
    public void start(String topicHex, JSONArray reports) {
        ensureThread();
        handler.post(() -> {
            try {
                if (worklet == null) {
                    worklet = new Worklet(null);
                    try (InputStream bundle = context.getAssets().open("p2p.bundle")) {
                        worklet.start("/p2p.bundle", bundle, null);
                    }
                    ipc = new IPC(worklet);
                    ipc.readable(this::drain);
                }
                JSONObject cmd = new JSONObject();
                cmd.put("cmd", "start");
                cmd.put("topicHex", topicHex);
                cmd.put("reports", reports != null ? reports : new JSONArray());
                write(cmd.toString());
                running = true;
            } catch (Throwable e) {
                running = false;
                listener.onError(String.valueOf(e.getMessage()));
            }
        });
    }

    public void publish(String payloadJson) {
        if (handler == null) return;
        handler.post(() -> {
            try {
                JSONObject cmd = new JSONObject();
                cmd.put("cmd", "publish");
                cmd.put("payload", payloadJson);
                write(cmd.toString());
            } catch (Throwable e) {
                listener.onError(String.valueOf(e.getMessage()));
            }
        });
    }

    /** Sale del swarm y apaga el worklet. */
    public void stop() {
        if (handler == null) return;
        handler.post(() -> {
            try {
                if (ipc != null) {
                    JSONObject cmd = new JSONObject();
                    cmd.put("cmd", "stop");
                    write(cmd.toString());
                }
            } catch (Throwable ignored) {
                // Apagar nunca debe romper la app.
            }
            teardown();
        });
    }

    public void suspend() {
        if (handler == null) return;
        handler.post(() -> {
            try {
                if (worklet != null) worklet.suspend();
            } catch (Throwable ignored) {
            }
        });
    }

    public void resume() {
        if (handler == null) return;
        handler.post(() -> {
            try {
                if (worklet != null) worklet.resume();
            } catch (Throwable ignored) {
            }
        });
    }

    private void ensureThread() {
        if (thread != null) return;
        thread = new HandlerThread("DunaP2P");
        thread.start();
        handler = new Handler(thread.getLooper());
    }

    private void teardown() {
        try {
            if (ipc != null) ipc.close();
        } catch (Throwable ignored) {
        }
        try {
            if (worklet != null) worklet.terminate();
        } catch (Throwable ignored) {
        }
        ipc = null;
        worklet = null;
        running = false;
        peers = 0;
        listener.onPeers(0);
    }

    private void write(String line) {
        if (ipc == null) return;
        ipc.write(ByteBuffer.wrap((line + "\n").getBytes(StandardCharsets.UTF_8)),
                exception -> {
                    if (exception != null) {
                        listener.onError(String.valueOf(exception.getMessage()));
                    }
                });
    }

    /** Drena lo que el worklet haya enviado; JSON por línea. */
    private void drain() {
        try {
            ByteBuffer data;
            while (ipc != null && (data = ipc.read()) != null) {
                if (data.limit() == 0) return; // fin del canal
                incoming.append(StandardCharsets.UTF_8.decode(data));
                int idx;
                while ((idx = incoming.indexOf("\n")) >= 0) {
                    String line = incoming.substring(0, idx);
                    incoming.delete(0, idx + 1);
                    if (!line.isEmpty()) handleEvent(line);
                }
            }
        } catch (Throwable e) {
            listener.onError(String.valueOf(e.getMessage()));
        }
    }

    private void handleEvent(String line) {
        try {
            JSONObject event = new JSONObject(line);
            String kind = event.optString("event");
            if ("report".equals(kind)) {
                String payload = event.optString("payload");
                if (!payload.isEmpty()) listener.onReport(payload);
            } else if ("peers".equals(kind)) {
                peers = event.optInt("peers", 0);
                listener.onPeers(peers);
            } else if ("error".equals(kind)) {
                listener.onError(event.optString("message", "error"));
            }
            // 'ready' no necesita acción: peers llegará enseguida.
        } catch (Throwable ignored) {
            // Línea inválida del worklet: se descarta.
        }
    }
}
