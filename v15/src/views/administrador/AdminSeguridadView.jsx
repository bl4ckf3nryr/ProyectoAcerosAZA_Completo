import React, { useState, useEffect } from 'react';
import { Shield, Save, Loader2, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { api } from '../../services/api.js';

export function AdminSeguridadView() {
  const [form, setForm] = useState({
    MAX_LOGIN_ATTEMPTS: '3',
    RATE_LIMIT_WINDOW_MS: '900000',
    RATE_LIMIT_MAX_REQ: '5',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const cargarConfiguracion = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const cfg = await api.getSeguridadConfig();
      setForm({
        MAX_LOGIN_ATTEMPTS: String(cfg.MAX_LOGIN_ATTEMPTS ?? 3),
        RATE_LIMIT_WINDOW_MS: String(cfg.RATE_LIMIT_WINDOW_MS ?? 900000),
        RATE_LIMIT_MAX_REQ: String(cfg.RATE_LIMIT_MAX_REQ ?? 5),
      });
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo cargar la configuración de seguridad.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarConfiguracion();
  }, []);

  const handleChange = (field) => (e) => {
    setErrorMsg('');
    setSuccessMsg('');
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const maxAttempts = Number(form.MAX_LOGIN_ATTEMPTS);
    const windowMs = Number(form.RATE_LIMIT_WINDOW_MS);
    const maxReq = Number(form.RATE_LIMIT_MAX_REQ);

    if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
      setErrorMsg('El máximo de intentos fallidos (MAX_LOGIN_ATTEMPTS) debe ser un número entero positivo.');
      return;
    }
    if (!Number.isInteger(windowMs) || windowMs <= 0) {
      setErrorMsg('La ventana de Rate Limiting (RATE_LIMIT_WINDOW_MS) debe ser un número entero positivo.');
      return;
    }
    if (!Number.isInteger(maxReq) || maxReq <= 0) {
      setErrorMsg('El máximo de solicitudes por IP (RATE_LIMIT_MAX_REQ) debe ser un número entero positivo.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateSeguridadConfig({
        MAX_LOGIN_ATTEMPTS: maxAttempts,
        RATE_LIMIT_WINDOW_MS: windowMs,
        RATE_LIMIT_MAX_REQ: maxReq,
      });

      setForm({
        MAX_LOGIN_ATTEMPTS: String(res.MAX_LOGIN_ATTEMPTS ?? maxAttempts),
        RATE_LIMIT_WINDOW_MS: String(res.RATE_LIMIT_WINDOW_MS ?? windowMs),
        RATE_LIMIT_MAX_REQ: String(res.RATE_LIMIT_MAX_REQ ?? maxReq),
      });
      setSuccessMsg(res.message || 'Configuración de seguridad guardada y aplicada correctamente.');
    } catch (err) {
      setErrorMsg(err.message || 'Error al guardar la configuración de seguridad.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestaurarDefaults = () => {
    setErrorMsg('');
    setSuccessMsg('');
    setForm({
      MAX_LOGIN_ATTEMPTS: '3',
      RATE_LIMIT_WINDOW_MS: '900000',
      RATE_LIMIT_MAX_REQ: '5',
    });
  };

  const windowMinutos =
    Number(form.RATE_LIMIT_WINDOW_MS) > 0
      ? (Number(form.RATE_LIMIT_WINDOW_MS) / 60000).toFixed(1)
      : '0';

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Shield size={20} className="text-orange-500" />
            <span>Configuración de Seguridad</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Parametrización dinámica de bloqueo por intentos fallidos y límites de tasa (Rate Limiting) persistida en Turso/SQLite.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRestaurarDefaults}
          disabled={loading || saving}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer disabled:opacity-50"
        >
          <RotateCcw size={14} />
          <span>Valores Recomendados</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 flex items-center justify-center gap-3 text-slate-500 dark:text-slate-400 text-sm">
          <Loader2 size={20} className="animate-spin text-orange-500" />
          <span>Cargando parámetros de seguridad...</span>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-6 transition-colors"
        >
          {errorMsg && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-start gap-2.5">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span className="font-medium">{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-2">
              <label
                htmlFor="cfg-max-login-attempts"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider"
              >
                Intentos Fallidos Máximos
              </label>
              <input
                id="cfg-max-login-attempts"
                type="number"
                min="1"
                step="1"
                required
                value={form.MAX_LOGIN_ATTEMPTS}
                onChange={handleChange('MAX_LOGIN_ATTEMPTS')}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-sm font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Clave: <code className="font-mono font-semibold">MAX_LOGIN_ATTEMPTS</code>. Bloquea la cuenta al alcanzar este límite.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="cfg-rate-limit-window"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider"
              >
                Ventana Rate Limit (ms)
              </label>
              <input
                id="cfg-rate-limit-window"
                type="number"
                min="1"
                step="1"
                required
                value={form.RATE_LIMIT_WINDOW_MS}
                onChange={handleChange('RATE_LIMIT_WINDOW_MS')}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-sm font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Clave: <code className="font-mono font-semibold">RATE_LIMIT_WINDOW_MS</code> ({windowMinutos} min aprox.).
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="cfg-rate-limit-max-req"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider"
              >
                Máx. Peticiones por Ventana
              </label>
              <input
                id="cfg-rate-limit-max-req"
                type="number"
                min="1"
                step="1"
                required
                value={form.RATE_LIMIT_MAX_REQ}
                onChange={handleChange('RATE_LIMIT_MAX_REQ')}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-sm font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Clave: <code className="font-mono font-semibold">RATE_LIMIT_MAX_REQ</code>. Aplica por IP a login y recuperación.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-md shadow-orange-600/25 transition cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Guardando Cambios...</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Guardar Cambios</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
