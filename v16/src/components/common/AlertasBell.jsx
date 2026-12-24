import React, { useState, useEffect, useRef } from 'react';
import { Bell, AlertTriangle, CheckCircle2, Check, UserX } from 'lucide-react';
import { api } from '../../services/api.js';

/**
 * Reproduce una señal sonora breve usando Web Audio API.
 */
function reproducirSonidoAlerta() {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.25);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch (err) {
    console.warn('[ALERTAS] No fue posible reproducir sonido de alerta:', err);
  }
}

export function AlertasBell() {
  const [alerta, setAlerta] = useState({
    total_rechazos: 0,
    total_bloqueos: 0,
    ultimo_lote: null,
    mensaje: 'Sin rechazos ni bloqueos recientes',
  });
  const [open, setOpen] = useState(false);
  const [leida, setLeida] = useState(false);

  const containerRef = useRef(null);
  const prevRechazosRef = useRef(null);
  const prevBloqueosRef = useRef(null);
  const prevLoteRef = useRef(null);

  useEffect(() => {
    let active = true;

    const consultarAlertas = async () => {
      try {
        const data = await api.getAlertasRechazos();
        if (!active || !data) return;

        const nuevoRechazos = Number(data.total_rechazos || 0);
        const nuevoBloqueos = Number(data.total_bloqueos || 0);
        const nuevoLote = data.ultimo_lote || null;
        const nuevoMensaje = data.mensaje || 'Sin rechazos ni bloqueos recientes';

        if (prevRechazosRef.current !== null && prevBloqueosRef.current !== null) {
          const aumentoRechazos = nuevoRechazos > prevRechazosRef.current;
          const aumentoBloqueos = nuevoBloqueos > prevBloqueosRef.current;
          const cambioLoteConRechazos = nuevoRechazos > 0 && nuevoLote !== prevLoteRef.current;

          if (aumentoRechazos || aumentoBloqueos || cambioLoteConRechazos) {
            setLeida(false);
          } else if (nuevoRechazos === 0 && nuevoBloqueos === 0) {
            setLeida(false);
          }

          // Reproducir sonido cuando aumente cualquiera de los dos contadores
          if (aumentoRechazos || aumentoBloqueos) {
            reproducirSonidoAlerta();
          }
        }

        prevRechazosRef.current = nuevoRechazos;
        prevBloqueosRef.current = nuevoBloqueos;
        prevLoteRef.current = nuevoLote;

        setAlerta({
          total_rechazos: nuevoRechazos,
          total_bloqueos: nuevoBloqueos,
          ultimo_lote: nuevoLote,
          mensaje: nuevoMensaje,
        });
      } catch (err) {
        console.error('[ALERTAS] Error al consultar alertas del sistema:', err);
      }
    };

    consultarAlertas();
    const intervalId = setInterval(consultarAlertas, 10000);

    const handleRefreshEvent = () => {
      consultarAlertas();
    };
    window.addEventListener('aza:alertas-refresh', handleRefreshEvent);

    return () => {
      active = false;
      clearInterval(intervalId);
      window.removeEventListener('aza:alertas-refresh', handleRefreshEvent);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const totalAlertas = alerta.total_rechazos + alerta.total_bloqueos;
  const hayAlertas = totalAlertas > 0;
  const mostrarContador = hayAlertas && !leida;
  const resumenConteos = `${alerta.total_rechazos} ${alerta.total_rechazos === 1 ? 'rechazo' : 'rechazos'}, ${alerta.total_bloqueos} ${alerta.total_bloqueos === 1 ? 'bloqueo' : 'bloqueos'}`;

  const handleMarcarLeidas = () => {
    setLeida(true);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Alertas de rechazos y bloqueos"
        aria-expanded={open}
        aria-haspopup="true"
        title={resumenConteos}
        className={`relative p-2 rounded-lg transition cursor-pointer ${
          mostrarContador
            ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <Bell size={18} />
        {mostrarContador && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-sm">
            {totalAlertas > 99 ? '99+' : totalAlertas}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Panel de alertas de calidad y seguridad"
          className="absolute right-0 mt-2 w-84 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Centro de Alertas
            </span>
            <span className="text-[11px] font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              {resumenConteos}
            </span>
          </div>

          <div className="p-4 space-y-3">
            {hayAlertas ? (
              <div className="space-y-3">
                {alerta.total_rechazos > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 shrink-0">
                      <AlertTriangle size={16} />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                        {alerta.total_rechazos}{' '}
                        {alerta.total_rechazos === 1 ? 'inspección rechazada' : 'inspecciones rechazadas'} en el último lote
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Lote monitoreado:{' '}
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {alerta.ultimo_lote}
                        </span>
                      </p>
                    </div>
                  </div>
                )}

                {alerta.total_bloqueos > 0 && (
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 shrink-0">
                      <UserX size={16} />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                        {alerta.total_bloqueos}{' '}
                        {alerta.total_bloqueos === 1 ? 'cuenta de usuario bloqueada' : 'cuentas de usuario bloqueadas'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Puede revisar y desbloquear cuentas desde el Dashboard del Supervisor.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 size={16} />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {alerta.mensaje}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sin rechazos activos ni cuentas bloqueadas en el sistema.
                  </p>
                </div>
              </div>
            )}

            {hayAlertas && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {resumenConteos}
                </span>
                {!leida ? (
                  <button
                    type="button"
                    onClick={handleMarcarLeidas}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Check size={13} />
                    <span>Marcar como leídas</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                    <Check size={12} />
                    <span>Marcada como leída</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
