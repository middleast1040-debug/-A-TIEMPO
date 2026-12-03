export interface TransitNewsItem {
  id: string;
  category: 'trancon' | 'marcha' | 'obra' | 'desvio' | 'interes';
  categoryLabel: string;
  title: string;
  description: string;
  affectedCorridor: string;
  timeAgo: string;
  severity: 'alta' | 'media' | 'informativa';
  isCriticalAlert?: boolean; // Only true for alerts that warrant a push notification
}

export interface BogotaWeather {
  temperatureC: number;
  condition: string;
  rainProbability: number;
  advisory: string;
  windSpeedKmH: number;
  uvIndex: number;
}

// NOTA (2026-11-25, limpieza de lo inventado): este archivo ya NO trae
// noticias ni clima fijos. INITIAL_BOGOTA_NEWS (6 ítems con "Hace 8 min"
// etc., incluidos 2 isCriticalAlert) y CURRENT_BOGOTA_WEATHER (16 °C fijo)
// eran datos inventados y se eliminaron. Las interfaces se conservan porque
// las usa src/utils/notifications.ts para alertas reales / de prueba.
// Sin fuente oficial de avisos, la sección muestra "Sin avisos oficiales
// por ahora": no se inventan reemplazos.
