import React from 'react';
import { X, Scale } from 'lucide-react';
import type { LegalDocument } from '../data/legal';

interface LegalReaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  doc: LegalDocument | null;
}

/**
 * Lector genérico de documentos legales de D' UNA.
 * El texto vive en src/data/legal.ts; este componente solo lo muestra.
 * Mismo patrón de modal que AppSettingsModal / AppTutorialModal.
 */
export const LegalReaderModal: React.FC<LegalReaderModalProps> = ({
  isOpen,
  onClose,
  doc,
}) => {
  if (!isOpen || !doc) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#050F2A] border border-slate-200 dark:border-[#1E3570] rounded-2xl p-5 sm:p-6 shadow-2xl text-left max-h-[90vh] overflow-y-auto no-scrollbar transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-[#1E3570] pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#F5F5F5] dark:bg-[#050F2A] border border-[#E5E5E5] dark:border-[#FFC400] text-[#0A1E4A] dark:text-[#FFC400] shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                {doc.title}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                D&rsquo; UNA · {doc.date}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#050F2A] transition cursor-pointer shrink-0"
            aria-label="Cerrar documento legal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo: secciones del documento */}
        <div className="pt-4 space-y-5">
          {doc.sections.map((section) => (
            <section key={section.title}>
              <h3 className="text-sm font-black text-[#0A1E4A] dark:text-[#FFC400] leading-snug">
                {section.title}
              </h3>
              <div className="mt-1.5 space-y-2.5">
                {section.paragraphs.map((p, i) => (
                  <p
                    key={i}
                    className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200"
                  >
                    {p}
                  </p>
                ))}
                {section.bullets && (
                  <ul className="space-y-2 pl-1">
                    {section.bullets.map((b, i) => (
                      <li
                        key={i}
                        className="flex gap-2 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200"
                      >
                        <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#FFC400]" aria-hidden="true" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {(section.trailingParagraphs ?? []).map((p, i) => (
                  <p
                    key={`t-${i}`}
                    className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200"
                  >
                    {p}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="pt-4 mt-5 text-center text-[10px] text-slate-400 border-t border-slate-100 dark:border-[#1E3570]">
          D&rsquo; UNA · {doc.title} · {doc.date}
        </div>
      </div>
    </div>
  );
};
