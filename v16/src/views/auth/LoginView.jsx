import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { api } from '../../services/api.js';
import {
  Flame,
  Lock,
  User,
  AlertCircle,
  ArrowRight,
  KeyRound,
  Sun,
  Moon,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { RecuperarPasswordModal } from '../../components/auth/RecuperarPasswordModal.jsx';
import { Footer } from '../../components/layout/Footer.jsx';

export function LoginView({ onNavigateToReset }) {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const [captchaImageUrl, setCaptchaImageUrl] = useState('');
  const [captchaRespuesta, setCaptchaRespuesta] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [recuperarModalOpen, setRecuperarModalOpen] = useState(false);
  const blobUrlRef = useRef(null);

  const cargarCaptcha = useCallback(async () => {
    setLoadingCaptcha(true);
    try {
      const data = await api.getCaptcha();
      setCaptchaId(data.captchaId || '');
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      if (data.svg && typeof data.svg === 'string' && data.svg.trim().startsWith('<svg')) {
        const blob = new Blob([data.svg], { type: 'image/svg+xml' });
        const objectUrl = URL.createObjectURL(blob);
        blobUrlRef.current = objectUrl;
        setCaptchaImageUrl(objectUrl);
      } else {
        setCaptchaImageUrl('');
      }
    } catch (err) {
      console.error('[CAPTCHA] Error al obtener código de verificación:', err);
      setCaptchaId('');
      setCaptchaImageUrl('');
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  useEffect(() => {
    cargarCaptcha();
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [cargarCaptcha]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      await login(username, password, captchaId, captchaRespuesta);
    } catch (err) {
      setErrorMsg(err.message || 'Error al iniciar sesión');
      setCaptchaRespuesta('');
      await cargarCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden transition-colors">
      {/* Botón de alternancia de tema */}
      <div className="absolute top-4 right-4 z-20">
        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer shadow-md"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-orange-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-72 h-72 bg-amber-600/10 rounded-full blur-2xl pointer-events-none" />

      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden z-10 transition-colors">
        
        {/* Branding header */}
        <div className="px-8 pt-8 pb-6 bg-gradient-to-b from-slate-50 dark:from-slate-800/60 to-transparent border-b border-slate-200 dark:border-slate-800/70 text-center">
          <div className="inline-flex p-3 rounded-2xl bg-orange-600/20 text-orange-500 dark:text-orange-400 border border-orange-500/30 mb-3 shadow-inner">
            <Flame size={34} className="animate-pulse" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">ACEROS AZA</h1>
          <p className="text-xs font-semibold text-orange-600 dark:text-orange-400 uppercase tracking-widest mt-1">
            Planta de Trefilado Industrial
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Sistema de Monitoreo & Trazabilidad de Ángulo
          </p>
        </div>

        {/* Form Body */}
        <div className="p-8 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800/60 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2.5 animate-shake">
              <AlertCircle size={18} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">Error de Autenticación</p>
                <p className="mt-0.5 leading-relaxed">{errorMsg}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Nombre de Usuario
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                  <User size={16} />
                </div>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ej. operador1, supervisor, admin"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-sm placeholder-slate-400 dark:placeholder-slate-600 focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Contraseña
                </label>
                <button
                  type="button"
                  onClick={() => setRecuperarModalOpen(true)}
                  className="text-[11px] text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 hover:underline transition cursor-pointer flex items-center gap-1 font-medium"
                >
                  <KeyRound size={12} />
                  <span>¿Olvidaste tu contraseña?</span>
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                  <Lock size={16} />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-sm placeholder-slate-400 dark:placeholder-slate-600 focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition"
                />
              </div>
            </div>

            {/* Verificación CAPTCHA */}
            <div className="pt-1 space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Verificación de Seguridad (CAPTCHA)
              </label>

              <div className="flex items-center gap-2.5">
                <div className="flex-1 h-[52px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 flex items-center justify-center overflow-hidden px-2">
                  {loadingCaptcha ? (
                    <span className="text-xs text-slate-500">Cargando CAPTCHA...</span>
                  ) : captchaImageUrl ? (
                    <img
                      src={captchaImageUrl}
                      alt="Código CAPTCHA de verificación"
                      className="h-[48px] w-auto select-none"
                    />
                  ) : (
                    <span className="text-xs text-rose-600">No disponible</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCaptchaRespuesta('');
                    cargarCaptcha();
                  }}
                  disabled={loadingCaptcha}
                  title="Recargar CAPTCHA"
                  className="px-3 py-2.5 h-[52px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <RefreshCw size={14} className={loadingCaptcha ? 'animate-spin' : ''} />
                  <span>Recargar CAPTCHA</span>
                </button>
              </div>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                  <ShieldCheck size={16} />
                </div>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={captchaRespuesta}
                  onChange={(e) => setCaptchaRespuesta(e.target.value)}
                  placeholder="Escribe el código de la imagen"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white text-sm placeholder-slate-400 dark:placeholder-slate-600 focus:outline-hidden focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition tracking-widest"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !captchaId}
              className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-500 text-white font-semibold text-sm rounded-xl shadow-lg shadow-orange-600/30 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>{loading ? 'Validando Credenciales...' : 'Ingresar al Sistema'}</span>
              <ArrowRight size={16} />
            </button>
          </form>

        </div>

        {/* Footer credits */}
        <Footer compact />

      </div>

      {/* Modal de Recuperación de Contraseña */}
      <RecuperarPasswordModal
        isOpen={recuperarModalOpen}
        onClose={() => setRecuperarModalOpen(false)}
        onNavigateToReset={onNavigateToReset}
      />
    </div>
  );
}
