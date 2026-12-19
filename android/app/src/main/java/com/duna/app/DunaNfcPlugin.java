package com.duna.app;

import android.app.Activity;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.TagLostException;
import android.nfc.tech.IsoDep;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * D' UNA — Lectura TuLlave por NFC (solo lectura).
 *
 * La TuLlave es MIFARE DESFire y responde APDU ISO 7816 por IsoDep.
 * Secuencia y formato documentados en docs/TULLAVE-NFC.md, adaptados
 * de Paradero (Croma Labs, MIT): seleccionar app, saldo, monedero,
 * archivo de tarjeta y hasta 10 registros. No se escribe nada en la
 * tarjeta y ningún dato sale del teléfono; el parseo vive en JS
 * (src/services/tullaveNfcService.ts).
 */
@CapacitorPlugin(name = "DunaNfc")
public class DunaNfcPlugin extends Plugin implements NfcAdapter.ReaderCallback {

    private static final long READ_TIMEOUT_MS = 30_000L;
    private static final int ISO_DEP_TIMEOUT_MS = 5_000;

    private static final byte[] SELECT_APP = {
        0x00, (byte) 0xA4, 0x04, 0x00, 0x07,
        (byte) 0xD4, 0x10, 0x00, 0x00, 0x03, 0x00, 0x01
    };
    private static final byte[] BALANCE = { (byte) 0x90, 0x4C, 0x00, 0x00, 0x04 };
    private static final byte[] PURSE = { 0x00, (byte) 0xB0, (byte) 0x86, 0x00, 0x42 };
    private static final byte[] SELECT_CARD = { 0x00, (byte) 0xA4, 0x00, 0x00, 0x02, 0x42, 0x00 };

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private PluginCall pendingCall;
    private Runnable timeoutRunnable;
    private boolean readingTag;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        NfcAdapter adapter = NfcAdapter.getDefaultAdapter(getContext());
        JSObject result = new JSObject();
        result.put("supported", adapter != null);
        result.put("enabled", adapter != null && adapter.isEnabled());
        call.resolve(result);
    }

    @PluginMethod
    public void read(PluginCall call) {
        Activity activity = getActivity();
        NfcAdapter adapter = NfcAdapter.getDefaultAdapter(getContext());
        if (adapter == null) {
            reject(call, "unsupported", "Este teléfono no tiene NFC.");
            return;
        }
        if (!adapter.isEnabled()) {
            reject(call, "disabled", "El NFC está apagado.");
            return;
        }
        if (activity == null) {
            reject(call, "failed", "La app no está en primer plano.");
            return;
        }

        synchronized (this) {
            if (pendingCall != null) {
                reject(call, "failed", "Ya hay una lectura NFC en curso.");
                return;
            }
            pendingCall = call;
            readingTag = false;
        }

        timeoutRunnable = () -> finishWithError("timeout", "No se detectó ninguna tarjeta a tiempo.");
        mainHandler.postDelayed(timeoutRunnable, READ_TIMEOUT_MS);

        Bundle options = new Bundle();
        // Tiempo de presencia corto: si la tarjeta se aleja, avisar pronto.
        options.putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250);
        try {
            adapter.enableReaderMode(
                activity,
                this,
                NfcAdapter.FLAG_READER_NFC_A
                    | NfcAdapter.FLAG_READER_NFC_B
                    | NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,
                options
            );
        } catch (Throwable t) {
            finishWithError("failed", "No se pudo activar el lector NFC.");
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        finishWithError("cancelled", "Lectura cancelada.");
        call.resolve();
    }

    @Override
    public void onTagDiscovered(Tag tag) {
        PluginCall call;
        synchronized (this) {
            if (pendingCall == null || readingTag) return;
            readingTag = true;
            call = pendingCall;
        }
        executor.execute(() -> readTag(tag, call));
    }

    private void readTag(Tag tag, PluginCall call) {
        IsoDep isoDep = IsoDep.get(tag);
        if (isoDep == null) {
            finishWithError("not_tullave", "La tarjeta no presenta IsoDep.");
            return;
        }
        try {
            isoDep.setTimeout(ISO_DEP_TIMEOUT_MS);
            isoDep.connect();

            byte[] selected = isoDep.transceive(SELECT_APP);
            if (!isOk(selected)) {
                finishWithError("not_tullave", "La tarjeta no respondió como TuLlave.");
                return;
            }

            byte[] balance = isoDep.transceive(BALANCE);
            if (!isOk(balance)) {
                finishWithError("not_tullave", "La tarjeta no devolvió el saldo TuLlave.");
                return;
            }

            String purse = transceiveOrEmpty(isoDep, PURSE);
            String card = transceiveOrEmpty(isoDep, SELECT_CARD);

            JSONArray records = new JSONArray();
            for (int n = 1; n <= 10; n++) {
                byte[] recordCommand = { 0x00, (byte) 0xB2, (byte) n, 0x24, 0x2E };
                try {
                    records.put(bytesToHex(isoDep.transceive(recordCommand)));
                } catch (IOException ignored) {
                    // Un registro ilegible no invalida saldo ni número.
                    records.put(JSONObject.NULL);
                }
            }

            JSObject result = new JSObject();
            result.put("balance", bytesToHex(balance));
            result.put("purse", purse);
            result.put("card", card);
            result.put("records", records);
            finishWithSuccess(call, result);
        } catch (TagLostException e) {
            finishWithError("lost", "La tarjeta se alejó durante la lectura.");
        } catch (IOException e) {
            finishWithError("failed", "No se pudo leer la tarjeta.");
        } catch (Throwable t) {
            finishWithError("failed", "No se pudo leer la tarjeta.");
        } finally {
            try {
                isoDep.close();
            } catch (Throwable ignored) {
            }
        }
    }

    private String transceiveOrEmpty(IsoDep isoDep, byte[] command) {
        try {
            return bytesToHex(isoDep.transceive(command));
        } catch (IOException e) {
            return "";
        }
    }

    private boolean isOk(byte[] response) {
        return response != null
            && response.length >= 2
            && response[response.length - 2] == (byte) 0x90
            && response[response.length - 1] == 0x00;
    }

    private String bytesToHex(byte[] bytes) {
        StringBuilder out = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) out.append(String.format("%02x", b & 0xff));
        return out.toString();
    }

    private void finishWithSuccess(PluginCall expectedCall, JSObject result) {
        PluginCall call = takePendingCall(expectedCall);
        if (call != null) call.resolve(result);
    }

    private void finishWithError(String code, String message) {
        PluginCall call = takePendingCall(null);
        if (call != null) reject(call, code, message);
    }

    /** Cierra la sesión una sola vez y desactiva reader mode en el hilo principal. */
    private PluginCall takePendingCall(PluginCall expectedCall) {
        PluginCall call;
        synchronized (this) {
            if (pendingCall == null) return null;
            if (expectedCall != null && pendingCall != expectedCall) return null;
            call = pendingCall;
            pendingCall = null;
            readingTag = false;
        }
        if (timeoutRunnable != null) {
            mainHandler.removeCallbacks(timeoutRunnable);
            timeoutRunnable = null;
        }
        mainHandler.post(this::disableReaderMode);
        return call;
    }

    private void disableReaderMode() {
        try {
            Activity activity = getActivity();
            NfcAdapter adapter = NfcAdapter.getDefaultAdapter(getContext());
            if (activity != null && adapter != null) adapter.disableReaderMode(activity);
        } catch (Throwable ignored) {
        }
    }

    private void reject(PluginCall call, String code, String message) {
        JSObject data = new JSObject();
        data.put("code", code);
        call.reject(message, code, data);
    }

    @Override
    protected void handleOnPause() {
        // Reader mode exige primer plano; no dejar una sesión colgada.
        finishWithError("cancelled", "Lectura cancelada.");
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        finishWithError("cancelled", "Lectura cancelada.");
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
