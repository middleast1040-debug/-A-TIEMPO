import React, { useState } from 'react';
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
} from 'lucide-react';

interface AppTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  cityName?: string;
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
}) => {
  const [currentStep, setCurrentStep] = useState(0);

  if (!isOpen) return null;

  const handleFinish = () => {
    try {
      localStorage.setItem('atiempo_tutorial_seen_v1', 'true');
    } catch {
      // ignore
    }
    onClose();
  };

  const steps: TutorialStep[] = [
    {
      title: 'Dónde está todo',
      subtitle: '5 pestañas abajo, cada cosa en su sitio',
      stepNumber: 1,
      badge: 'Paso 1 · Tu mapa',
      icon: <HelpCircle className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description:
        'Abajo tienes 5 pestañas: Rutas, Ciudades, Más servicios, Mi Tarjeta y Alertas.',
      points: [
        'Rutas: ¿Adónde vas?, tu próximo bus y el mapa.',
        'Más servicios: tu viaje (mini tablero, Modo GO, último bus) y ayuda (servicios cercanos, 123, reportes).',
        'Ajustes: texto grande, vibración y los 2 documentos legales.',
      ],
    },
    {
      title: 'Busca y sube',
      subtitle: 'Tu destino o tu ruta, en un toque',
      stepNumber: 2,
      badge: 'Paso 2 · Tu bus',
      icon: <Search className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'Escribe tu destino o el código de tu ruta (H27, T25, Z8).',
      points: [
        'Al elegir un destino verás qué buses pasan por ahí.',
        '¿Ya te subiste? Toca «Ya me subí» y sigue tu recorrido con tu llegada estimada.',
        'En «Seguir una línea» ves los buses en vivo, el más cercano a ti primero.',
      ],
    },
    {
      title: 'Tu viaje, paso a paso',
      subtitle: 'Transbordos y caminata, sin enredos',
      stepNumber: 3,
      badge: 'Paso 3 · Tu viaje',
      icon: <Footprints className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'El planeador te da opciones con transbordos y caminata.',
      points: [
        'Cada opción dice cuánto tardas, cuánto caminas y cuántos transbordos.',
        'La letra es el vagón y los números, las puertas: «A - 2 ó 5» = vagón A, puertas 2 ó 5.',
        'El código (PA72935…) es el número oficial de la parada.',
      ],
    },
    {
      title: 'Tu tarjeta y tus alertas',
      subtitle: 'Saldo, recargas y avisos',
      stepNumber: 4,
      badge: 'Paso 4 · Tu tarjeta',
      icon: <CreditCard className="w-6 h-6 text-[#0A1E4A] dark:text-[#FFC400]" />,
      description: 'Todo lo de tu tarjeta y tus avisos, en dos pestañas.',
      points: [
        'Mi Tarjeta: saldo, recarga y TransMiPass (solo información).',
        'Alertas: avisos oficiales y sismos recientes.',
        'Apoyar es voluntario: tú eliges el monto y la frecuencia.',
      ],
    },
  ];
  const current = steps[currentStep];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl shadow-2xl text-left overflow-hidden max-h-[92vh] flex flex-col">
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
        <div className="p-4 sm:p-5 pt-3 border-t border-slate-100 dark:border-[#1E3570] bg-white dark:bg-[#050F2A] flex items-center justify-between gap-3 shrink-0">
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
