import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../services/api.js';
import { BadgeEstado } from '../../components/common/BadgeEstado.jsx';
import { 
  RefreshCw, 
  Activity, 
  Clock, 
  Layers, 
  AlertCircle, 
  Sparkles, 
  Cpu,
  Inbox,
  MessageSquare,
  User,
  CheckCircle2,
  XCircle,
  Send,
  Camera
} from 'lucide-react';

export function OperadorView({ onOpenSimulador }) {
  const [data, setData] = useState(null);
  const [observaciones, setObservaciones] = useState([]);
  const [loadingObs, setLoadingObs] = useState(false);
  const [nuevaObservacion, setNuevaObservacion] = useState('');
  const [enviandoObs, setEnviandoObs] = useState(false);
  const [errorObs, setErrorObs] = useState('');
  const [exitoObs, setExitoObs] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshIntervalSec, setRefreshIntervalSec] = useState(3);
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [secondsUntilNext, setSecondsUntilNext] = useState(3);
  const timerRef = useRef(null);
  const currentInspeccionIdRef = useRef(null);

  const fetchObservacionesInspeccion = async (idInspeccion, silent = false) => {
    if (!idInspeccion) {
      setObservaciones([]);
      return;
    }
    if (!silent) setLoadingObs(true);
    try {
      const obsRes = await api.getObservacionesPorInspeccion(idInspeccion);
      // Evitar condiciones de carrera si cambió la inspección activa durante la solicitud
      if (currentInspeccionIdRef.current === idInspeccion) {
        setObservaciones(obsRes.observaciones || []);
      }
    } catch (err) {
      console.error('[OPERADOR] Error al consultar observaciones de la inspección:', err);
    } finally {
      if (!silent) setLoadingObs(false);
    }
  };

  const fetchUltimo = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.getUltimoResultado();
      const nuevoId = res?.inspeccion?.id_inspeccion || null;
      const cambioInspeccion = nuevoId !== currentInspeccionIdRef.current;

      if (cambioInspeccion) {
        currentInspeccionIdRef.current = nuevoId;
        setObservaciones([]);
        setErrorObs('');
        setExitoObs('');
      }

      setData(res);
      setLastUpdated(new Date());
      setError(null);

      if (nuevoId) {
        await fetchObservacionesInspeccion(nuevoId, silent && !cambioInspeccion);
      } else {
        setObservaciones([]);
      }
    } catch (err) {
      console.error('[OPERADOR] Error al consultar último resultado:', err);
      setError(err.message || 'Error al conectar con la estación de trefilado');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleEnviarObservacion = async (e) => {
    e.preventDefault();
    const textoLimpio = nuevaObservacion.trim();
    const idActual = data?.inspeccion?.id_inspeccion;
    if (!textoLimpio || !idActual || enviandoObs) return;

    setEnviandoObs(true);
    setErrorObs('');
    setExitoObs('');
    try {
      await api.crearObservacion({
        id_inspeccion: idActual,
        texto: textoLimpio,
      });
      setNuevaObservacion('');
      setExitoObs('Observación registrada y enviada a revisión del Supervisor.');
      await fetchObservacionesInspeccion(idActual, true);
      setData((prev) =>
        prev?.inspeccion && prev.inspeccion.id_inspeccion === idActual
          ? {
              ...prev,
              inspeccion: {
                ...prev.inspeccion,
                total_observaciones: (prev.inspeccion.total_observaciones || 0) + 1,
              },
            }
          : prev
      );
    } catch (err) {
      console.error('[OPERADOR] Error al registrar observación:', err);
      setErrorObs(err.message || 'No se pudo enviar la observación.');
    } finally {
      setEnviandoObs(false);
    }
  };

  useEffect(() => {
    fetchUltimo();
  }, []);

  useEffect(() => {
    if (!autoRefresh) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    setSecondsUntilNext(refreshIntervalSec);
    const interval = setInterval(() => {
      setSecondsUntilNext(prev => {
        if (prev <= 1) {
          fetchUltimo(true);
          return refreshIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    timerRef.current = interval;
    return () => clearInterval(interval);
  }, [autoRefresh, refreshIntervalSec]);

  const inspeccion = data?.inspeccion;

  const renderBadgeEstadoObs = (estado) => {
    const est = (estado || 'pendiente').toLowerCase();
    if (est === 'aprobada') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
          <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" />
          <span>Aprobada</span>
        </span>
      );
    }
    if (est === 'rechazada') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0">
          <XCircle size={12} className="text-rose-600 dark:text-rose-400" />
          <span>Rechazada</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
        <Clock size={12} className="text-amber-600 dark:text-amber-400" />
        <span>Pendiente</span>
      </span>
    );
  };

  let gaugePercent = 50;
  if (inspeccion && inspeccion.limite_minimo && inspeccion.limite_maximo) {
    const min = inspeccion.limite_minimo;
    const max = inspeccion.limite_maximo;
    const padding = (max - min) * 0.4;
    const totalSpan = (max + padding) - (min - padding);
    gaugePercent = Math.min(100, Math.max(0, ((inspeccion.angulo - (min - padding)) / totalSpan) * 100));
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">Estación de Trefilado — Control en Línea</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Monitoreo continuo de ángulo de hilera con telemetría en tiempo real
          </p>
        </div>

        {/* Polling & Refresh Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400 dark:bg-slate-600'}`} />
            <label className="text-slate-700 dark:text-slate-300 font-medium cursor-pointer flex items-center gap-2">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded accent-orange-500"
              />
              <span>Auto-refresh</span>
            </label>

            {autoRefresh && (
              <select
                value={refreshIntervalSec}
                onChange={(e) => setRefreshIntervalSec(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 font-mono text-xs rounded border border-slate-300 dark:border-slate-700 px-1 py-0.5 focus:outline-hidden"
              >
                <option value={2}>2s</option>
                <option value={3}>3s</option>
                <option value={5}>5s</option>
                <option value={10}>10s</option>
              </select>
            )}

            {autoRefresh && (
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                ({secondsUntilNext}s)
              </span>
            )}
          </div>

          <button
            onClick={() => fetchUltimo(false)}
            disabled={loading}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
            title="Actualizar manualmente"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-orange-500' : ''} />
          </button>

          <button
            onClick={onOpenSimulador}
            className="px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-orange-600/30 transition cursor-pointer"
          >
            <Cpu size={14} />
            <span>Disparar Telemetría</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-3">
          <AlertCircle size={20} className="shrink-0 text-rose-500 dark:text-rose-400" />
          <p>{error}</p>
        </div>
      )}

      {/* Estado vacío informativo */}
      {!loading && data && !data.existe && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center max-w-lg mx-auto shadow-md transition-colors">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-4">
            <Inbox size={32} />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Sin inspecciones registradas</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-sm mx-auto">
            Aún no se han recibido mediciones de ángulo desde los sensores de trefilado de Aceros AZA.
          </p>
          <div className="mt-6">
            <button
              onClick={onOpenSimulador}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold text-sm inline-flex items-center gap-2 shadow-lg shadow-orange-600/30 transition cursor-pointer"
            >
              <Cpu size={16} />
              <span>Generar Primera Inspección de Prueba</span>
            </button>
          </div>
        </div>
      )}

      {/* Panel principal de resultado de inspección */}
      {inspeccion && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-md flex flex-col justify-between relative overflow-hidden transition-colors">
            {inspeccion.estado === 'sin receta' && (
              <div 
                className="absolute top-0 left-0 right-0 h-2.5 z-10" 
                style={{
                  backgroundImage: 'repeating-linear-gradient(-45deg, #f59e0b, #f59e0b 12px, #d97706 12px, #d97706 24px)'
                }}
                title="Advertencia Industrial: Muestra sin receta"
              />
            )}
            {inspeccion.estado === 'aprobado' && (
              <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
            )}
            {inspeccion.estado === 'rechazado' && (
              <div className="absolute top-0 right-0 w-80 h-80 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />
            )}
            {inspeccion.estado === 'sin receta' && (
              <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />
            )}

            <div>
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Activity size={16} className="text-orange-500 dark:text-orange-400" />
                  <span>Última Medición Registrada (ID #{inspeccion.id_inspeccion})</span>
                </div>
                <BadgeEstado estado={inspeccion.estado} size="lg" />
              </div>

              {/* Panel de Visualización Dual: Cámara Simulada + Gráfico de Ángulo y Datos */}
              <div className="my-4 p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <Camera size={15} className="text-orange-500 dark:text-orange-400" />
                    <span>Visualización Dual de Línea de Trefilado</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Captura Óptica + Telemetría Angular
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                  {/* Columna izquierda: Imagen simulada del alambrón (Cámara de Alta Velocidad) */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                        <span>Cámara de Alta Velocidad (1.660 fps) — Imagen Simulada</span>
                      </p>
                    </div>

                    {(() => {
                      const angVal = Number(inspeccion.angulo) || 0;
                      const visualDeg = Math.min(26, Math.max(5, angVal));
                      const rad = (visualDeg * Math.PI) / 180;
                      const startX = 76;
                      const startY = 128;
                      const wireLen = 235;
                      const endX = startX + wireLen * Math.cos(rad);
                      const endY = startY - wireLen * Math.sin(rad);
                      const arcRadius = 72;
                      const arcEndX = startX + arcRadius * Math.cos(rad);
                      const arcEndY = startY - arcRadius * Math.sin(rad);
                      const accentColor =
                        inspeccion.estado === 'aprobado'
                          ? '#10b981'
                          : inspeccion.estado === 'rechazado'
                            ? '#f43f5e'
                            : '#f59e0b';

                      return (
                        <div className="relative rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-950 shadow-inner">
                          <svg
                            viewBox="0 0 360 210"
                            className="w-full h-auto block"
                            role="img"
                            aria-label={`Captura simulada de alambrón saliendo de hilera a ${angVal.toFixed(2)} grados`}
                          >
                            <defs>
                              <pattern id="cam-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.8" />
                              </pattern>
                              <linearGradient id="wire-metal" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#94a3b8" />
                                <stop offset="45%" stopColor="#f8fafc" />
                                <stop offset="100%" stopColor="#475569" />
                              </linearGradient>
                              <linearGradient id="die-steel" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stopColor="#334155" />
                                <stop offset="100%" stopColor="#1e293b" />
                              </linearGradient>
                            </defs>

                            <rect width="360" height="210" fill="#090f1d" />
                            <rect width="360" height="210" fill="url(#cam-grid)" />

                            {/* Retícula de cámara industrial en esquinas */}
                            <path d="M 14 28 L 14 14 L 28 14" fill="none" stroke="#475569" strokeWidth="1.5" />
                            <path d="M 332 14 L 346 14 L 346 28" fill="none" stroke="#475569" strokeWidth="1.5" />
                            <path d="M 14 182 L 14 196 L 28 196" fill="none" stroke="#475569" strokeWidth="1.5" />
                            <path d="M 332 196 L 346 196 L 346 182" fill="none" stroke="#475569" strokeWidth="1.5" />

                            {/* Bloque de hilera / troquel */}
                            <rect x="20" y="74" width="56" height="108" rx="4" fill="url(#die-steel)" stroke="#64748b" strokeWidth="1.5" />
                            <polygon points="48,116 76,122 76,134 48,140" fill="#0f172a" stroke="#475569" strokeWidth="1" />
                            <text x="48" y="96" textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace" fontWeight="bold">
                              HILERA
                            </text>

                            {/* Alambrón entrando por la izquierda */}
                            <line x1="0" y1="128" x2="48" y2="128" stroke="#64748b" strokeWidth="9" />

                            {/* Eje de referencia horizontal */}
                            <line
                              x1={startX}
                              y1={startY}
                              x2="338"
                              y2={startY}
                              stroke="#38bdf8"
                              strokeWidth="1.2"
                              strokeDasharray="5 4"
                              opacity="0.7"
                            />

                            {/* Alambrón saliendo al ángulo medido */}
                            <line
                              x1={startX}
                              y1={startY}
                              x2={endX}
                              y2={endY}
                              stroke="url(#wire-metal)"
                              strokeWidth="8"
                              strokeLinecap="round"
                            />
                            <line
                              x1={startX}
                              y1={startY}
                              x2={endX}
                              y2={endY}
                              stroke={accentColor}
                              strokeWidth="1.5"
                              strokeDasharray="3 3"
                              opacity="0.9"
                            />

                            {/* Arco de medición angular */}
                            <path
                              d={`M ${startX + arcRadius} ${startY} A ${arcRadius} ${arcRadius} 0 0 0 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}`}
                              fill="none"
                              stroke={accentColor}
                              strokeWidth="2"
                            />
                            <circle cx={startX} cy={startY} r="3.5" fill={accentColor} />

                            {/* Etiqueta de medición dentro del encuadre */}
                            <rect x="162" y="88" width="76" height="22" rx="5" fill="#0f172a" fillOpacity="0.88" stroke={accentColor} strokeWidth="1" />
                            <text x="200" y="103" textAnchor="middle" fill="#f8fafc" fontSize="11" fontFamily="monospace" fontWeight="bold">
                              {angVal.toFixed(2)}°
                            </text>

                            {/* Telemetría superpuesta de cámara */}
                            <text x="22" y="30" fill="#cbd5e1" fontSize="9" fontFamily="monospace">
                              CAM-AZA-01 | 1.660 FPS
                            </text>
                            <text x="338" y="30" textAnchor="end" fill={accentColor} fontSize="9" fontFamily="monospace" fontWeight="bold">
                              {inspeccion.estado.toUpperCase()}
                            </text>
                            <text x="22" y="190" fill="#94a3b8" fontSize="8.5" fontFamily="monospace">
                              {inspeccion.lote_correlativo} · {inspeccion.batch_correlativo}
                            </text>
                          </svg>
                        </div>
                      );
                    })()}

                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2">
                      La imagen del alambrón es simulada para fines de demostración. En producción, se conecta a la cámara de alta velocidad de Aceros AZA.
                    </p>
                  </div>

                  {/* Columna derecha: Datos de producción y gráfico del ángulo de salida */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                          Ángulo de Salida Medido
                        </span>
                        <BadgeEstado estado={inspeccion.estado} size="sm" />
                      </div>
                      <div className="flex items-baseline gap-2.5 my-2">
                        <span className="text-5xl sm:text-6xl font-black font-mono tracking-tight text-slate-900 dark:text-white drop-shadow-xs">
                          {inspeccion.angulo.toFixed(2)}
                        </span>
                        <span className="text-xl sm:text-2xl font-bold text-orange-600 dark:text-orange-400">grados (°)</span>
                      </div>
                    </div>

                    {inspeccion.id_receta ? (
                      <div className="bg-slate-50 dark:bg-slate-950/70 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Tolerancia: <span className="text-slate-900 dark:text-white font-bold">{inspeccion.nombre_receta}</span>
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 font-medium shrink-0">
                            [{inspeccion.limite_minimo}° — {inspeccion.limite_maximo}°]
                          </span>
                        </div>

                        <div className="relative pt-2 pb-1">
                          <div className="h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden relative border border-slate-300 dark:border-slate-700">
                            <div
                              className="absolute top-0 bottom-0 bg-emerald-500/25 border-x border-emerald-500/50"
                              style={{ left: '25%', right: '25%' }}
                            />
                            <div
                              className="absolute top-0 bottom-0 w-2 bg-orange-500 rounded-full shadow-lg shadow-orange-500/50 -translate-x-1"
                              style={{ left: `${gaugePercent}%` }}
                            />
                          </div>

                          <div className="flex justify-between items-center text-[11px] font-mono mt-2 text-slate-500 dark:text-slate-400">
                            <span>Mín: <strong className="text-slate-800 dark:text-slate-200">{inspeccion.limite_minimo}°</strong></span>
                            <span className="text-orange-600 dark:text-orange-400 font-bold">Actual: {inspeccion.angulo}°</span>
                            <span>Máx: <strong className="text-slate-800 dark:text-slate-200">{inspeccion.limite_maximo}°</strong></span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl border-2 border-amber-400 dark:border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-3 relative overflow-hidden">
                        <div 
                          className="absolute left-0 top-0 bottom-0 w-3"
                          style={{
                            backgroundImage: 'repeating-linear-gradient(45deg, #f59e0b, #f59e0b 8px, #d97706 8px, #d97706 16px)'
                          }}
                        />
                        <AlertCircle size={20} className="shrink-0 text-amber-600 dark:text-amber-400 ml-1.5" />
                        <div>
                          <p className="font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wide flex flex-wrap items-center gap-2">
                            <span>Sin Receta Asociada</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 font-mono">
                              FRANJA ACTIVA
                            </span>
                          </p>
                          <p className="text-amber-700 dark:text-amber-200/90 mt-0.5 leading-relaxed">
                            Sin límites de tolerancia asignados en la hilera de trefilado. Notificar al Supervisor de Planta.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Panel: Observaciones de la Inspección */}
              <div className="mt-6 bg-slate-50 dark:bg-slate-950/70 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3 transition-colors">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    <MessageSquare size={15} className="text-orange-500 dark:text-orange-400" />
                    <span>Observaciones de la Inspección</span>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                    {observaciones.length} {observaciones.length === 1 ? 'registro' : 'registros'}
                  </span>
                </div>

                {loadingObs ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    Consultando observaciones de la inspección...
                  </p>
                ) : observaciones.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2 italic">
                    Sin observaciones registradas
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {observaciones.map((obs) => (
                      <div
                        key={obs.id_observacion}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-1.5 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            <User size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                            <span className="font-semibold text-slate-800 dark:text-slate-100 capitalize">
                              {obs.nombre_usuario} {obs.apellido}
                            </span>
                            <span className="text-slate-400 dark:text-slate-500">({obs.usuario_rol})</span>
                          </div>
                          {renderBadgeEstadoObs(obs.estado)}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {obs.texto}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Formulario para que el Operador registre nuevas observaciones */}
                <form
                  onSubmit={handleEnviarObservacion}
                  className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <label
                    htmlFor="operador-observacion-input"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Registrar incidencia o nota técnica para la inspección #{inspeccion.id_inspeccion}
                  </label>
                  <textarea
                    id="operador-observacion-input"
                    rows={2}
                    value={nuevaObservacion}
                    onChange={(e) => {
                      setNuevaObservacion(e.target.value);
                      if (errorObs) setErrorObs('');
                      if (exitoObs) setExitoObs('');
                    }}
                    placeholder="Escribe una observación sobre esta inspección... (ej. Desgaste en troquel #3)"
                    className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500 transition-colors resize-none"
                  />

                  {errorObs && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                      <AlertCircle size={13} className="shrink-0" />
                      <span>{errorObs}</span>
                    </p>
                  )}

                  {exitoObs && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="shrink-0" />
                      <span>{exitoObs}</span>
                    </p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!nuevaObservacion.trim() || enviandoObs}
                      className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs inline-flex items-center gap-1.5 shadow-sm shadow-orange-600/25 transition cursor-pointer"
                    >
                      <Send size={13} />
                      <span>{enviandoObs ? 'Enviando...' : 'Enviar Observación'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mt-6">
              <div className="flex items-center gap-1.5">
                <Clock size={14} className="text-slate-400 dark:text-slate-500" />
                <span>Fecha registro sensor:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold">{new Date(inspeccion.fecha_hora).toLocaleString('es-CL')}</span>
              </div>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Último refresco: {lastUpdated.toLocaleTimeString('es-CL')}
              </span>
            </div>
          </div>

          {/* Trazabilidad Operativa */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-md flex flex-col justify-between space-y-6 transition-colors">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                <Layers size={16} className="text-orange-500 dark:text-orange-400" />
                <span>Trazabilidad Operativa</span>
              </div>

              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Lote de Producción</span>
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-white mt-0.5">{inspeccion.lote_correlativo}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Batch / Sub-lote</span>
                  <p className="font-mono text-base font-bold text-orange-600 dark:text-orange-400 mt-0.5">{inspeccion.batch_correlativo}</p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Turno de Operación</span>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {inspeccion.turno_nombre} <span className="font-mono font-normal text-slate-500 dark:text-slate-400 text-xs">({inspeccion.turno_inicio} - {inspeccion.turno_fin})</span>
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Receta Vigente</span>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                    {inspeccion.nombre_receta || 'Sin Receta Asignada'}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between transition-colors">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Observaciones</span>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                      {inspeccion.total_observaciones} registro(s) asociado(s)
                    </p>
                  </div>
                  {inspeccion.total_observaciones > 0 && (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/30">
                      Con Notas
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900/40 text-[11px] text-orange-900 dark:text-orange-300 flex items-start gap-2">
              <Sparkles size={16} className="shrink-0 text-orange-500 dark:text-orange-400 mt-0.5" />
              <p>
                El estado se evalúa en el sistema de forma inmutable y auditada. Nunca se modifica una inspección una vez emitida.
              </p>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
