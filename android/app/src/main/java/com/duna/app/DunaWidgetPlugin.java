package com.duna.app;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Puente mínimo app → widget tablero (2026-12-08). La app calcula la
 * próxima salida con datos reales (GTFS / en vivo) y la guarda aquí
 * en SharedPreferences; el widget la lee y se redibuja al instante.
 * No hay @capacitor/preferences instalado: este plugin propio evita
 * añadir una dependencia solo para esto.
 */
@CapacitorPlugin(name = "DunaWidget")
public class DunaWidgetPlugin extends Plugin {

    @PluginMethod
    public void updateNextDeparture(PluginCall call) {
        String routeCode = call.getString("routeCode");
        Double departAtMs = call.getDouble("departAtMs");
        if (routeCode == null || departAtMs == null) {
            call.reject("routeCode y departAtMs son obligatorios");
            return;
        }
        Context context = getContext();
        SharedPreferences.Editor editor =
            context.getSharedPreferences(DunaTableroWidgetProvider.PREFS, Context.MODE_PRIVATE).edit();
        editor.putString("routeCode", routeCode);
        editor.putString("destination", call.getString("destination", ""));
        editor.putString("originStop", call.getString("originStop", ""));
        editor.putString("chipColor", call.getString("chipColor", "rojo"));
        editor.putBoolean("live", Boolean.TRUE.equals(call.getBoolean("live", false)));
        editor.putLong("departAtMs", departAtMs.longValue());
        Double nextDepartAtMs = call.getDouble("nextDepartAtMs");
        editor.putLong("nextDepartAtMs", nextDepartAtMs != null ? nextDepartAtMs.longValue() : 0L);
        editor.apply();
        try {
            DunaTableroWidgetProvider.requestUpdate(context);
        } catch (Throwable ignored) {
            // El widget nunca debe romper la app.
        }
        call.resolve();
    }
}
