import React, { useEffect, useState } from 'react';
import {
  X,
  Footprints,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  CreditCard,
  Search,
  HelpCircle,
  Users,
} from 'lucide-react';

interface AppTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  cityName?: string;
  /** Paso inicial (0-based), p. ej. al venir desde «Ver cómo funciona». */
  initialStep?: number;
}

interface TutorialStep {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  stepNumber: number;
  badge: string;
  description: string;
  points: string[];
  tip?: string;
}

export const AppTutorialModal: React.FC<AppTutorialModalProps> = ({
  isOpen,
  onClose,
  initialStep = 0,
}) => {
  const [currentStep, setCurrentStep] = useState(initialStep);

  useEffect(() => {
    if (isOpen) setCurrentStep(initialStep);
  }, [isOpen, initialStep]);

  if (!isOpen) return null;

  const handleFinish = () => {
    try {
      localStorage.setItem('atiempo_tutorial_seen_v1', 'true');
    } catch {
      // ignore
    }
    onClose();
  };

  /* Tutorial con lógica de uso real (Jose 2026-12-11): el orden en
     que se usa la app — planear, tablero, mapa, red de pasajeros,
     tarjeta/alertas y ajustes. Sin documentos legales y sin
     menciones de terceros. La red de pasajeros queda en el paso 4
     (índice 3) porque «Ver cómo funciona» abre ahí. */
  const steps: TutorialStep[] = [
    {
      title: '¿Adónde vas?',
      subtitle: 'Desde dónde sales y hasta dónde vas',
      stepNumber: 1,
      badge: 'Paso 1 · Tu viaje',
      icon: <Search className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'Escribe tu salida y tu destino, o toca tu Casa o Trabajo guardados.',
      points: [
        'Define tu Casa, Trabajo, Estudio y Terminal / Vuelo: quedan solo en tu teléfono.',
        'Cada opción dice cuánto tardas, cuánto caminas y cuánto pagas.',
        'Toca una opción y te guía en orden: camina, sube, transborda y baja.',
      ],
    },
    {
      title: 'Tu tablero',
      subtitle: 'Tu próximo bus, en grande',
      stepNumber: 2,
      badge: 'Paso 2 · Tu bus',
      icon: <HelpCircle className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'El cronómetro en solapas te dice en cuánto sale tu bus.',
      points: [
        'Ves el código de la ruta, su destino, tu estación y la hora de salida.',
        '«Horario estimado» es honesto: «EN VIVO» solo aparece con buses reales.',
        '¿Ya te subiste? Toca «Ya me subí» y sigue tu recorrido parada a parada.',
      ],
    },
    {
      title: 'Mapa a pantalla completa',
      subtitle: 'Tu ruta por las calles',
      stepNumber: 3,
      badge: 'Paso 3 · Tu ruta',
      icon: <Footprints className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'El mapa se abre a pantalla completa, con tu ruta por las vías.',
      points: [
        'Los buses van pequeños sobre su vía, en su dirección; toca uno para ver su ficha.',
        'Tu origen y tu destino se ven con su nombre, al principio y al final de la ruta.',
        'Debajo queda tu tablero: en cuánto sale tu bus y el botón «Ya me subí».',
      ],
    },
    {
      title: 'Red de pasajeros',
      subtitle: 'Pasajeros de tu ruta, ayudándose',
      stepNumber: 4,
      badge: 'Paso 4 · Tu red',
      icon: <Users className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description:
        'Toca la píldora «Red de pasajeros» en el tablero para conectar con tu ruta.',
      points: [
        '1. Toca la píldora «Red de pasajeros» y entras a la red: verás cuántos pasajeros están conectados ahora.',
        '2. Reporta en 2 toques o usa mensajes rápidos: bus lleno, ya viene, hay trancón, estación cerrada…',
        '3. Los demás lo reciben al instante y lo confirman; ves cada aviso con su hora y hace cuánto llegó.',
        'También hay un chat corto de tu ruta: mensajes de máximo 140 caracteres, anónimos, sin enlaces ni teléfonos. No compartas datos personales; puedes reportar o bloquear a quien abuse.',
        'Sin cuenta, sin mostrar quién eres ni tu ubicación exacta. Los avisos caducan a los 45 minutos y sales de la red al cerrar el tablero.',
      ],
      tip: 'Si dice «Buscando pasajeros», ya estás dentro: espera a que entre otro pasajero de tu ruta.',
    },
    {
      title: 'Tu tarjeta y alertas',
      subtitle: 'Saldo, recarga y avisos',
      stepNumber: 5,
      badge: 'Paso 5 · Tu tarjeta',
      icon: <CreditCard className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'Abajo, los iconos te llevan a cada parte de la app.',
      points: [
        'Mi Tarjeta: todo lo de tu TuLlave en un solo lugar — saldo, NFC, recarga, gasto, transbordo y puntos de recarga. En Rutas solo ves el saldo.',
        'Alertas: avisos de servicio y sismos recientes.',
        'Ciudades: Bogotá ya funciona; las demás llegan pronto, una por una.',
      ],
    },
    {
      title: 'Ajustes y apoyo',
      subtitle: 'A tu manera, y gratis siempre',
      stepNumber: 6,
      badge: 'Paso 6 · Ajustes',
      icon: <Sparkles className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'Arriba a la derecha: tu lista antes de salir, ajustes y día o noche.',
      points: [
        'Ajustes: texto grande, alto contraste, vibración y este tutorial cuando quieras.',
        'Todo queda en tu teléfono: sin cuenta y sin anuncios.',
        'Una vez al mes te recordaremos con cariño que puedes apoyar: es voluntario, tú eliges el monto y la frecuencia. D\' UNA sigue siendo gratis para ti.',
      ],
    },
  ];
  const current = steps[currentStep];

  return (
    <div className="tutorial-modal fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl shadow-2xl text-left overflow-hidden max-h-[calc(100dvh-24px)] flex flex-col">
        {/* Top Header */}
        <div className="p-4 sm:p-5 pb-3 border-b border-slate-100 dark:border-[#1E3570] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-[#0A1E4A] text-white font-bold text-xs flex items-center justify-center shadow-sm">
              {current.stepNumber}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] px-2.5 py-0.5 rounded-full inline-block shadow-xs mb-0.5">
                {current.badge}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 font-mono block">
                Paso {currentStep + 1} de {steps.length}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#050F2A] transition cursor-pointer"
            aria-label="Cerrar tutorial"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar with Blue indicators */}
        <div
          className="grid gap-1 px-5 pt-2 shrink-0"
          style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
        >
          {steps.map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === currentStep
                  ? 'bg-[#0A1E4A] dark:bg-[#FFC400]'
                  : idx < currentStep
                  ? 'bg-slate-300 dark:bg-slate-700'
                  : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        {/* Scrollable Step Content Body */}
        <div className="p-4 sm:p-6 space-y-3.5 overflow-y-auto no-scrollbar flex-1">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] flex items-center justify-center shrink-0">
              {current.icon}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                {current.title}
              </h3>
              <span className="text-xs text-white font-bold bg-[#0A1E4A] px-2.5 py-0.5 rounded-lg inline-block shadow-xs mt-1">
                {current.subtitle}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {current.description}
          </p>

          {/* Bullet Points with Checkmark Badges */}
          <div className="space-y-2 bg-white dark:bg-[#050F2A] p-3.5 rounded-xl border border-slate-200 dark:border-[#1E3570]">
            {current.points.map((pt, i) => (
              <div key={i} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                <div className="w-4 h-4 rounded-full bg-[#0A1E4A] text-white font-bold text-[9px] flex items-center justify-center shrink-0 mt-0.5">
                  ✓
                </div>
                <span className="leading-snug">{pt}</span>
              </div>
            ))}
          </div>

          {/* Tip */}
          {current.tip && (
            <div className="p-3 bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] rounded-xl text-[11px] text-[#0A1E4A] dark:text-[#FFC400] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0A1E4A] dark:text-[#FFC400] shrink-0" />
              <span>
                <strong>Consejo útil:</strong> {current.tip}
              </span>
            </div>
          )}
        </div>

        {/* Footer Navigation Buttons */}
        <div className="p-4 sm:p-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={currentStep === 0}
            onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              currentStep === 0
                ? 'opacity-30 cursor-not-allowed text-slate-400'
                : 'bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400] hover:bg-[#EEEEEE] dark:hover:bg-[#050F2A] cursor-pointer'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Anterior</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFinish}
              className="px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              Cerrar
            </button>

            {currentStep < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentStep((prev) => Math.min(steps.length - 1, prev + 1))}
                className="px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 cursor-pointer flex items-center gap-2 transition active:scale-95"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-[#0A1E4A] to-[#0A1E4A] hover:from-[#0A1E4A] hover:to-[#0A1E4A] text-white shadow-md shadow-[#0A1E4A]/25 cursor-pointer flex items-center gap-2 transition active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                <span>¡Comenzar a Usar!</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
