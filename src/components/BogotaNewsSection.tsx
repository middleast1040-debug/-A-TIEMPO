import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Construction,
  Users,
  Compass,
  Info,
  MapPin,
  Bell,
  BellRing,
  BellOff,
  CheckCircle2,
  Send,
  ShieldAlert,
  Activity,
  PhoneCall,
  Volume2,
  Radio,
} from 'lucide-react';

// NOTA (2026-11-25, limpieza de lo inventado): no hay noticias de
// respaldo. FALLBACK_NEWS (2 ítems inventados) y el botón "Actualizar"
// (solo esperaba 600 ms sin consultar nada) se eliminaron. Sin fuente
// oficial de avisos, la sección muestra "Sin avisos oficiales por ahora".

interface BogotaNewsSectionProps {
  citySystem?: any;
}

export const BogotaNewsSection: React.FC<BogotaNewsSectionProps> = ({
  citySystem,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [permissionState, setPermissionState] = useState<string>('default');
  const [isPushActive, setIsPushActive] = useState<boolean>(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isTestingSeismic, setIsTestingSeismic] = useState(false);
  const [seismicFeedback, setSeismicFeedback] = useState<string | null>(null);

  const activeSystemName = citySystem?.name || 'Bogotá (TransMilenio / SITP)';
  const activeSubName = citySystem?.systemName || 'Sistema Integrado de Transporte';
  // Sin noticias oficiales no se muestra nada inventado: estado vacío honesto.
  const news: any[] = citySystem?.news && citySystem.news.length > 0 ? citySystem.news : [];

  const filteredNews = news.filter((item: any) => {
    if (selectedFilter === 'all') return true;
    if (selectedFilter === 'criticas') return item.isCritical;
    return item.category === selectedFilter;
  });

  const handleRequestPermission = async () => {
    setPermissionState('granted');
    setIsPushActive(true);
    setFeedbackMessage('¡Notificaciones activadas correctamente!');
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const handleTogglePush = () => {
    const nextState = !isPushActive;
    setIsPushActive(nextState);
    setFeedbackMessage(nextState ? 'Alertas críticas reactivadas.' : 'Alertas críticas pausadas.');
    setTimeout(() => setFeedbackMessage(null), 3000);
  };

  const handleSendTestAlert = () => {
    setFeedbackMessage('Alerta de prueba enviada a tu dispositivo.');
    setTimeout(() => setFeedbackMessage(null), 3500);
  };

  const handleTestSeismicAlarm = () => {
    setIsTestingSeismic(true);
    setSeismicFeedback('Simulacro sísmico activo: protocolo de evacuación en marcha.');
    setTimeout(() => {
      setIsTestingSeismic(false);
      setSeismicFeedback(null);
    }, 4000);
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'trancon':
        return <AlertTriangle className="w-3.5 h-3.5 text-[#0A1E4A] dark:text-[#FFC400]" />;
      case 'obra':
        return <Construction className="w-3.5 h-3.5 text-[#0A1E4A] dark:text-[#FFC400]" />;
      case 'marcha':
        return <Users className="w-3.5 h-3.5 text-purple-500" />;
      case 'desvio':
        return <Compass className="w-3.5 h-3.5 text-blue-500" />;
      default:
        return <Info className="w-3.5 h-3.5 text-[#0A1E4A] dark:text-[#FFC400]" />;
    }
  };

  return (
    <section className="mt-6 bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-4 sm:p-6 shadow-sm space-y-5 text-left transition-colors">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#1E3570]">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#0B4FFF] animate-pulse"></span>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Alertas del Día · {activeSystemName}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Estado de vías y troncales en {activeSubName}
          </p>
        </div>
      </div>

      {/* Sin barra de clima (2026-11-25): el clima en vivo ya vive en
          la ficha junto al tablero (WeatherChip, Open-Meteo, con las
          próximas 4 horas). Esta barra repetía el mismo uso — temp,
          lluvia, viento y consejo de viaje — con valores fijos del
          catálogo, que podían contradecir el dato en vivo. Las
          noticias y alertas se quedan. */}
      {/* Category Filter Pills — con wrap (Jose, 19:15 -05): en
          scroll horizontal "Obras" quedaba a medias en el borde. */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        {[
          { id: 'all', label: 'Todas' },
          { id: 'criticas', label: 'Críticas' },
          { id: 'trancon', label: 'Trancones' },
          { id: 'obra', label: 'Obras' },
          { id: 'marcha', label: 'Movilizaciones' },
          { id: 'desvio', label: 'Desvíos' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSelectedFilter(tab.id)}
            className={`py-2 px-1.5 text-center font-bold rounded-full transition cursor-pointer whitespace-nowrap text-xs border ${
              selectedFilter === tab.id
                ? 'bg-[#0A1E4A] text-white border-[#0A1E4A] dark:bg-[#FFC400] dark:text-[#0A1E4A] dark:border-[#FFC400]'
                : 'bg-white dark:bg-[#071733] text-[#44557A] dark:text-[#C7D3F2] border-slate-200 dark:border-[#1E3570]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Incident News Cards Grid — vacío honesto sin fuente oficial. */}
      {filteredNews.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF2FB] text-[#0A1E4A] dark:bg-[#16295C] dark:text-[#FFC400]">
            <BellOff className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-[#0A1E4A] dark:text-white">
            Sin avisos oficiales por ahora
          </p>
          <p className="max-w-[280px] text-xs font-medium leading-relaxed text-[#5B6B8C] dark:text-[#A9BBE4]">
            Cuando haya un aviso oficial de vías o troncales, aparecerá aquí.
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredNews.map((item: any) => (
          <div
            key={item.id}
            className="bg-white hover:bg-slate-100 dark:bg-[#050F2A] dark:hover:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-xl p-3.5 transition space-y-2 flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                  {getCategoryIcon(item.category)}
                  <span>{item.categoryLabel}</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {item.timeAgo}
                </span>
              </div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                {item.title}
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.description}
              </p>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#1E3570] flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300 truncate">
                <MapPin className="w-3 h-3 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
                <span className="truncate font-medium">{item.affectedCorridor}</span>
              </span>
            </div>
          </div>
        ))}
      </div>
      )}

      {/* Alerta de Sismos */}
      <div className="pt-2 border-t border-slate-100 dark:border-[#1E3570] space-y-3">
        <div className="bg-white dark:bg-gradient-to-br dark:from-[#050F2A] dark:to-[#050F2A] border border-neutral-200 dark:border-[#FFC400] rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F5F5F5] dark:bg-[#FFC400] text-[#0A1E4A] dark:text-[#071733] border border-neutral-200 dark:border-[#FFC400] flex items-center justify-center shrink-0">
                <Activity className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Alerta de Sismos & Protocolo de Emergencia
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Protocolo de emergencia (simulacro)
                </p>
              </div>
            </div>

          </div>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleTestSeismicAlarm}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#0A1E4A] text-white dark:bg-[#FFC400] dark:text-[#0A1E4A] font-bold text-[13px] transition cursor-pointer active:scale-[0.98]"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>{isTestingSeismic ? 'Simulacro Activo...' : 'Probar Alarma Sísmica'}</span>
            </button>
          </div>

          {seismicFeedback && (
            <div className="p-2.5 rounded-xl bg-white dark:bg-[#050F2A] border border-[#0A1E4A] text-xs font-bold text-[#0A1E4A] dark:text-[#FFC400] flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] animate-spin" />
              <span>{seismicFeedback}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
