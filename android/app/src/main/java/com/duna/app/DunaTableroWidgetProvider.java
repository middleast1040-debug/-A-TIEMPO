package com.duna.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Widget D' UNA estilo tablero (muestra premium 10, aprobada por Jose
 * 2026-12-08): la próxima salida en la pantalla de inicio, sin abrir
 * la app. Tarjeta marino, cronómetro MM:SS en solapas blancas, chip
 * en el color de su bus y botones Ya me subí / Ver mapa.
 *
 * Datos reales: la app los escribe en SharedPreferences ("duna_widget")
 * por el puente DunaWidget cada vez que calcula una salida, y pide la
 * actualización del widget en ese momento. Android limita la
 * actualización periódica de widgets (updatePeriodMillis se respeta
 * como mínimo cada 30 min), así que el cronómetro se recalcula en
 * cada actualización desde la hora guardada: en la práctica se ve en
 * minutos y la hora exacta de salida, no un segundero continuo.
 * Sin datos guardados muestra el estado vacío honesto.
 */
public class DunaTableroWidgetProvider extends AppWidgetProvider {

    public static final String PREFS = "duna_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            try {
                manager.updateAppWidget(id, buildViews(context));
            } catch (Throwable ignored) {
            }
        }
    }

    /** Pide redibujar todos los widgets (lo llama el puente al guardar datos). */
    public static void requestUpdate(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(
            new ComponentName(context, DunaTableroWidgetProvider.class));
        for (int id : ids) {
            try {
                manager.updateAppWidget(id, buildViews(context));
            } catch (Throwable ignored) {
            }
        }
    }

    private static PendingIntent openAppIntent(Context context, String action) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra("duna_action", action);
        return PendingIntent.getActivity(
            context,
            action.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String formatTime(long ms) {
        SimpleDateFormat fmt = new SimpleDateFormat("h:mm a", new Locale("es", "CO"));
        return fmt.format(new Date(ms));
    }

    private static int chipDrawable(String colorName) {
        if (colorName == null) return R.drawable.widget_chip_rojo;
        switch (colorName) {
            case "azul":
                return R.drawable.widget_chip_azul;
            case "verde":
                return R.drawable.widget_chip_verde;
            case "naranja":
                return R.drawable.widget_chip_naranja;
            case "morado":
                return R.drawable.widget_chip_morado;
            default:
                return R.drawable.widget_chip_rojo;
        }
    }

    static RemoteViews buildViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_duna_tablero);
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);

        String routeCode = prefs.getString("routeCode", null);
        String destination = prefs.getString("destination", null);
        String originStop = prefs.getString("originStop", null);
        String chipColor = prefs.getString("chipColor", "rojo");
        boolean live = prefs.getBoolean("live", false);
        long departAtMs = prefs.getLong("departAtMs", 0L);
        long nextDepartAtMs = prefs.getLong("nextDepartAtMs", 0L);

        views.setOnClickPendingIntent(R.id.widget_root, openAppIntent(context, "open"));
        views.setOnClickPendingIntent(R.id.widget_btn_boarded, openAppIntent(context, "boarded"));
        views.setOnClickPendingIntent(R.id.widget_btn_map, openAppIntent(context, "map"));

        if (routeCode == null || departAtMs <= 0L) {
            // Estado vacío honesto: ninguna salida inventada.
            views.setViewVisibility(R.id.widget_live, View.GONE);
            views.setTextViewText(R.id.widget_eyebrow, "PRÓXIMA SALIDA");
            setDigits(views, "--:--");
            views.setTextViewText(R.id.widget_chip, "D' UNA");
            views.setInt(R.id.widget_chip, "setBackgroundResource", R.drawable.widget_chip_azul);
            views.setTextViewText(R.id.widget_destination, "Abre D' UNA");
            views.setTextViewText(R.id.widget_times, "para ver tu próxima salida");
            return views;
        }

        long remainingSec = Math.max(0L, (departAtMs - System.currentTimeMillis()) / 1000L);
        long mins = Math.min(99L, remainingSec / 60L);
        long secs = remainingSec % 60L;
        setDigits(views, String.format(Locale.US, "%02d:%02d", mins, secs));

        views.setViewVisibility(R.id.widget_live, live ? View.VISIBLE : View.GONE);
        views.setTextViewText(
            R.id.widget_eyebrow,
            originStop != null && !originStop.isEmpty()
                ? "PRÓXIMA SALIDA · " + originStop.toUpperCase(new Locale("es", "CO"))
                : "PRÓXIMA SALIDA");
        views.setTextViewText(R.id.widget_chip, routeCode);
        views.setInt(R.id.widget_chip, "setBackgroundResource", chipDrawable(chipColor));
        views.setTextViewText(
            R.id.widget_destination,
            destination != null && !destination.isEmpty() ? "→ " + destination : routeCode);
        String times = remainingSec <= 0
            ? "Sal ya · " + formatTime(departAtMs)
            : "Sale " + formatTime(departAtMs);
        if (nextDepartAtMs > departAtMs) {
            times += " · luego " + formatTime(nextDepartAtMs);
        }
        if (!live) {
            times += " · estimado";
        }
        views.setTextViewText(R.id.widget_times, times);
        return views;
    }

    private static void setDigits(RemoteViews views, String mmss) {
        views.setTextViewText(R.id.widget_digit_1, String.valueOf(mmss.charAt(0)));
        views.setTextViewText(R.id.widget_digit_2, String.valueOf(mmss.charAt(1)));
        views.setTextViewText(R.id.widget_digit_3, String.valueOf(mmss.charAt(3)));
        views.setTextViewText(R.id.widget_digit_4, String.valueOf(mmss.charAt(4)));
    }
}
