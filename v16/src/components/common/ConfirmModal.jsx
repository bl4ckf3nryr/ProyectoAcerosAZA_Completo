import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, X } from 'lucide-react';

export function ConfirmModal({
  isOpen,
  title = 'Confirmar Acción',
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'danger',
  loading = false,
  showMotivo = false,
  motivoLabel = 'Motivo de la acción (obligatorio)',
  motivoPlaceholder = 'Ej. Cambio de turno, Despido, Falta grave, Receta obsoleta...',
  onConfirm,
  onCancel,
}) {
  const [motivo, setMotivo] = useState('');
  const [motivoError, setMotivoError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setMotivo('');
      setMotivoError('');
      return;
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onCancel?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  const isDanger = variant === 'danger';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;

    const motivoLimpio = motivo.trim();
    if (showMotivo && !motivoLimpio) {
      setMotivoError('El motivo es obligatorio para confirmar esta acción.');
      return;
    }

    setMotivoError('');
    onConfirm?.(motivoLimpio);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => {
        if (!loading) onCancel?.();
      }}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden transition-colors"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                isDanger
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
              }`}
            >
              <AlertTriangle size={17} />
            </div>
            <h3
              id="confirm-modal-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            aria-label="Cerrar confirmación"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5">
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {message}
          </p>

          {showMotivo && (
            <div className="space-y-1.5">
              <label
                htmlFor="confirm-modal-motivo"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {motivoLabel} <span className="text-rose-500" aria-hidden="true">*</span>
              </label>
              <textarea
                id="confirm-modal-motivo"
                rows={3}
                maxLength={300}
                required
                aria-required="true"
                aria-invalid={Boolean(motivoError)}
                aria-describedby={motivoError ? 'confirm-modal-motivo-error' : undefined}
                disabled={loading}
                value={motivo}
                onChange={(e) => {
                  setMotivo(e.target.value);
                  if (motivoError && e.target.value.trim()) {
                    setMotivoError('');
                  }
                }}
                placeholder={motivoPlaceholder}
                className={`w-full rounded-xl border bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 disabled:opacity-50 resize-none transition ${
                  motivoError
                    ? 'border-rose-500 focus:ring-rose-500/50 focus:border-rose-500'
                    : 'border-slate-300 dark:border-slate-700 focus:ring-orange-500/60 focus:border-orange-500'
                }`}
              />
              <div className="flex items-start justify-between gap-2 min-h-[18px]">
                {motivoError ? (
                  <p
                    id="confirm-modal-motivo-error"
                    role="alert"
                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
                  >
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{motivoError}</span>
                  </p>
                ) : (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    Este motivo quedará registrado en la auditoría.
                  </span>
                )}
                <p className="text-[11px] text-slate-500 dark:text-slate-400 text-right shrink-0">
                  {motivo.length}/300
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium transition disabled:opacity-50 cursor-pointer"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-md transition disabled:opacity-50 cursor-pointer ${
                isDanger
                  ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30'
                  : 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
              }`}
            >
              {loading ? 'Procesando...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
