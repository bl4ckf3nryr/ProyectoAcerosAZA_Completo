import React from 'react';
import { Flame } from 'lucide-react';

export function Footer({ compact = false }) {
  if (compact) {
    return (
      <footer className="px-8 py-3.5 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 text-center transition-colors">
        <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
          v15.10 — Desarrollado por Lancelot Castro
        </p>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
          Aceros AZA S.A. / INACAP — Sistema de Monitoreo y Trazabilidad del Trefilado
        </p>
      </footer>
    );
  }

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/90 py-5 text-slate-600 dark:text-slate-400 text-xs transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flame size={15} className="text-orange-500 shrink-0" />
          <span className="font-semibold text-slate-800 dark:text-slate-200">Aceros AZA S.A.</span>
          <span>— Sistema Web de Monitoreo y Trazabilidad del Trefilado</span>
        </div>
        <div className="font-medium text-slate-700 dark:text-slate-300 text-center sm:text-right">
          v15.9 — Desarrollado por Lancelot Castro &amp; Rodrigo Mancilla
        </div>
      </div>
    </footer>
  );
}
