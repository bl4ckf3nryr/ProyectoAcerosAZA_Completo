import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  CartesianGrid, 
  Brush,
  LabelList,
  ReferenceLine
} from 'recharts';
import { 
  BarChart3, 
  TrendingUp, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  RotateCcw, 
  Bookmark, 
  Download, 
  Layers, 
  RefreshCw,
  Filter,
  Maximize2,
  Users,
  LockOpen,
  UserX,
  Calendar,
  CalendarClock
} from 'lucide-react';

function formatLocalDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getOperatorRangeBounds(rangeKey, customDesde, customHasta) {
  const now = new Date();

  if (rangeKey === '24h') {
    const start = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return {
      desde: start.toISOString(),
      hasta: now.toISOString(),
      label: 'Últimas 24 horas',
    };
  }

  if (rangeKey === '7d') {
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return {
      desde: start.toISOString(),
      hasta: now.toISOString(),
      label: 'Últimos 7 días',
    };
  }

  if (rangeKey === '30d') {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return {
      desde: start.toISOString(),
      hasta: now.toISOString(),
      label: 'Últimos 30 días',
    };
  }

  if (rangeKey === '3m') {
    const start = new Date(now);
    start.setMonth(start.getMonth() - 3);
    return {
      desde: start.toISOString(),
      hasta: now.toISOString(),
      label: 'Últimos 3 meses',
    };
  }

  // Personalizado
  const desdeClean = customDesde || '';
  const hastaClean = customHasta || '';
  let label = 'Rango personalizado (acumulado total)';
  if (desdeClean && hastaClean) {
    label = `Desde ${desdeClean} hasta ${hastaClean}`;
  } else if (desdeClean) {
    label = `Desde ${desdeClean}`;
  } else if (hastaClean) {
    label = `Hasta ${hastaClean}`;
  }

  return {
    desde: desdeClean || undefined,
    hasta: hastaClean || undefined,
    label,
  };
}

export function SupervisorDashboardView() {
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [recetaId, setRecetaId] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [turnoId, setTurnoId] = useState('');
  const [loteId, setLoteId] = useState('');

  const [metaFiltros, setMetaFiltros] = useState({
    lotes: [],
    recetas: [],
    turnos: []
  });

  const [kpis, setKpis] = useState(null);
  const [trendData, setTrendData] = useState([]);
  const [byRecipeData, setByRecipeData] = useState([]);
  const [byShiftData, setByShiftData] = useState([]);
  const [histogramData, setHistogramData] = useState([]);
  const [operatorPerfData, setOperatorPerfData] = useState([]);
  const [operatorViewMode, setOperatorViewMode] = useState('total');
  const [operatorRange, setOperatorRange] = useState('3m');
  const [operatorCustomDesde, setOperatorCustomDesde] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return formatLocalDateInput(d);
  });
  const [operatorCustomHasta, setOperatorCustomHasta] = useState(() => formatLocalDateInput(new Date()));
  const [loadingOperators, setLoadingOperators] = useState(false);
  const [operatorError, setOperatorError] = useState('');
  const [loading, setLoading] = useState(true);

  const [savedViews, setSavedViews] = useState([
    { name: 'Vista General Planta', filters: { fechaDesde: '', fechaHasta: '', recetaId: '', estadoFilter: '', turnoId: '', loteId: '' } },
    { name: 'Rechazos Críticos', filters: { fechaDesde: '', fechaHasta: '', recetaId: '', estadoFilter: 'rechazado', turnoId: '', loteId: '' } },
    { name: 'Turno Noche (Auditoría)', filters: { fechaDesde: '', fechaHasta: '', recetaId: '', estadoFilter: '', turnoId: '3', loteId: '' } },
    { name: 'Sin Receta Asignada', filters: { fechaDesde: '', fechaHasta: '', recetaId: 'null', estadoFilter: '', turnoId: '', loteId: '' } },
  ]);
  const [activeBookmark, setActiveBookmark] = useState('Vista General Planta');
  const [newBookmarkName, setNewBookmarkName] = useState('');
  const [showSaveBookmark, setShowSaveBookmark] = useState(false);

  const [drilldownModal, setDrilldownModal] = useState({
    isOpen: false,
    nivel: 'month',
    data: []
  });

  const [autoRefresh, setAutoRefresh] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loadingBlocked, setLoadingBlocked] = useState(true);
  const [unblockingId, setUnblockingId] = useState(null);
  const [unlockFeedback, setUnlockFeedback] = useState('');

  useEffect(() => {
    async function loadMeta() {
      try {
        const meta = await api.getFiltrosMeta();
        setMetaFiltros({
          lotes: meta.lotes || [],
          recetas: meta.recetas || [],
          turnos: meta.turnos || []
        });
      } catch (err) {
        console.error('Error al cargar filtros meta:', err);
      }
    }
    loadMeta();
  }, []);

  const loadOperatorPerformance = async () => {
    if (operatorRange === 'custom' && operatorCustomDesde && operatorCustomHasta && operatorCustomDesde > operatorCustomHasta) {
      setOperatorError('La fecha "Desde" no puede ser posterior a la fecha "Hasta".');
      setOperatorPerfData([]);
      return;
    }

    const { desde, hasta } = getOperatorRangeBounds(operatorRange, operatorCustomDesde, operatorCustomHasta);
    setLoadingOperators(true);
    setOperatorError('');

    try {
      const opRes = await api.getDashboardDesempenoOperadores({
        desde,
        hasta,
        id_receta: recetaId || undefined,
        estado: estadoFilter || undefined,
        id_turno: turnoId || undefined,
        id_lote: loteId || undefined,
      });
      setOperatorPerfData(Array.isArray(opRes) ? opRes : []);
    } catch (err) {
      console.error('[DASHBOARD] Error al cargar desempeño por operador:', err);
      setOperatorError(err.message || 'Error al cargar desempeño por operador.');
      setOperatorPerfData([]);
    } finally {
      setLoadingOperators(false);
    }
  };

  const loadDashboardData = async () => {
    setLoading(true);
    const params = {
      fecha_desde: fechaDesde || undefined,
      fecha_hasta: fechaHasta || undefined,
      id_receta: recetaId || undefined,
      estado: estadoFilter || undefined,
      id_turno: turnoId || undefined,
      id_lote: loteId || undefined
    };

    try {
      const [sumRes, trRes, recRes, shRes, histRes] = await Promise.all([
        api.getDashboardSummary(params),
        api.getDashboardTrend(params),
        api.getDashboardByRecipe(params),
        api.getDashboardByShift(params),
        api.getDashboardHistogram(params),
      ]);

      setKpis(sumRes.kpis);
      setTrendData(trRes.trend || []);
      setByRecipeData(recRes.by_recipe || []);
      setByShiftData(shRes.by_shift || []);
      setHistogramData(histRes.histogram || []);
    } catch (err) {
      console.error('[DASHBOARD] Error al cargar métricas:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadBlockedUsers = async () => {
    setLoadingBlocked(true);
    try {
      const res = await api.getUsuariosBloqueados();
      setBlockedUsers(res.usuarios || []);
    } catch (err) {
      console.error('[SUPERVISOR] Error al cargar usuarios bloqueados:', err);
    } finally {
      setLoadingBlocked(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
    loadBlockedUsers();
  }, [fechaDesde, fechaHasta, recetaId, estadoFilter, turnoId, loteId]);

  useEffect(() => {
    loadOperatorPerformance();
  }, [operatorRange, operatorCustomDesde, operatorCustomHasta, recetaId, estadoFilter, turnoId, loteId]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadDashboardData();
      loadOperatorPerformance();
      loadBlockedUsers();
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, fechaDesde, fechaHasta, recetaId, estadoFilter, turnoId, loteId, operatorRange, operatorCustomDesde, operatorCustomHasta]);

  const handleDesbloquearUsuario = async (usuario) => {
    setUnblockingId(usuario.id_usuario);
    setUnlockFeedback('');
    try {
      await api.toggleUsuarioEstado(usuario.id_usuario);
      setUnlockFeedback(`Usuario "${usuario.nombre_usuario}" desbloqueado exitosamente.`);
      await loadBlockedUsers();
      window.dispatchEvent(new CustomEvent('aza:alertas-refresh'));
    } catch (err) {
      setUnlockFeedback(`Error al desbloquear a "${usuario.nombre_usuario}": ${err.message}`);
    } finally {
      setUnblockingId(null);
    }
  };

  const handleRecipeClick = (entry) => {
    if (!entry) return;
    const targetId = entry.id_receta === 0 ? 'null' : String(entry.id_receta);
    setRecetaId(prev => (prev === targetId ? '' : targetId));
  };

  const handleShiftClick = (entry) => {
    if (!entry) return;
    const targetShift = String(entry.id_turno);
    setTurnoId(prev => (prev === targetShift ? '' : targetShift));
  };

  const handleStatusFilterToggle = (status) => {
    setEstadoFilter(prev => (prev === status ? '' : status));
  };

  const handleApplyBookmark = (bm) => {
    setActiveBookmark(bm.name);
    setFechaDesde(bm.filters.fechaDesde || '');
    setFechaHasta(bm.filters.fechaHasta || '');
    setRecetaId(bm.filters.recetaId || '');
    setEstadoFilter(bm.filters.estadoFilter || '');
    setTurnoId(bm.filters.turnoId || '');
    setLoteId(bm.filters.loteId || '');
  };

  const handleSaveCurrentAsBookmark = () => {
    if (!newBookmarkName.trim()) return;
    const newBm = {
      name: newBookmarkName.trim(),
      filters: { fechaDesde, fechaHasta, recetaId, estadoFilter, turnoId, loteId }
    };
    setSavedViews([...savedViews, newBm]);
    setActiveBookmark(newBm.name);
    setNewBookmarkName('');
    setShowSaveBookmark(false);
  };

  const handleOpenDrilldown = async (nivel = 'month', mes) => {
    try {
      const res = await api.getDashboardDrilldown({ nivel, mes });
      setDrilldownModal({
        isOpen: true,
        nivel,
        mes,
        data: res.data || []
      });
    } catch (err) {
      console.error('Error en drilldown:', err);
    }
  };

  const resetAllSlicers = () => {
    setFechaDesde('');
    setFechaHasta('');
    setRecetaId('');
    setEstadoFilter('');
    setTurnoId('');
    setLoteId('');
    setActiveBookmark('');
  };

  const handleExportCsv = () => {
    if (!trendData.length) return;
    const headers = ['Fecha', 'Total Inspecciones', 'Ángulo Promedio', 'Ángulo Mínimo', 'Ángulo Máximo', 'Aprobadas', 'Rechazadas', 'Sin Receta'];
    const rows = trendData.map(d => [
      d.fecha, d.total, d.angulo_promedio, d.angulo_min, d.angulo_max, d.aprobadas, d.rechazadas, d.sin_receta
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `dashboard_kpis_aza_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const activeOperatorRangeMeta = getOperatorRangeBounds(
    operatorRange,
    operatorCustomDesde,
    operatorCustomHasta
  );

  const activeOperators = operatorPerfData.filter((op) => Number(op.total_inspecciones) > 0);
  const operatorsForStats = activeOperators.length > 0 ? activeOperators : operatorPerfData;

  const bestOperator = operatorsForStats.length > 0
    ? [...operatorsForStats].sort((a, b) => (
        b.porcentaje_aprobacion - a.porcentaje_aprobacion || b.aprobadas - a.aprobadas
      ))[0]
    : null;

  const topVolumeOperator = operatorsForStats.length > 0
    ? [...operatorsForStats].sort((a, b) => (
        b.total_inspecciones - a.total_inspecciones || b.aprobadas - a.aprobadas
      ))[0]
    : null;

  const highestRejectionOperator = operatorsForStats.length > 0
    ? [...operatorsForStats].sort((a, b) => (
        b.porcentaje_rechazo - a.porcentaje_rechazo || b.rechazadas - a.rechazadas
      ))[0]
    : null;

  const avgApprovalPct = operatorsForStats.length > 0
    ? Math.round(
        operatorsForStats.reduce((sum, op) => sum + Number(op.porcentaje_aprobacion || 0), 0) /
          operatorsForStats.length
      )
    : 0;

  const avgApprovedCount = operatorsForStats.length > 0
    ? Math.round(
        operatorsForStats.reduce((sum, op) => sum + Number(op.aprobadas || 0), 0) /
          operatorsForStats.length
      )
    : 0;

  const renderOperatorTooltip = ({ active, payload }) => {
    if (!active || !payload || payload.length === 0) return null;
    const row = payload[0]?.payload;
    if (!row) return null;

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 shadow-lg text-xs text-slate-900 dark:text-slate-100 space-y-1">
        <p className="font-semibold text-slate-900 dark:text-white">
          Operador: {row.nombre_operador} / Aprobadas: {row.aprobadas} ({row.porcentaje_aprobacion}%) / Rechazadas: {row.rechazadas} ({row.porcentaje_rechazo}%)
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Total inspecciones evaluadas: {row.total_inspecciones}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Power BI Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">Dashboard Analítico de Trefilado</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cross-filtering multidimensional, bandas de tolerancia, drill-down y KPIs en tiempo real
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
              autoRefresh 
                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' 
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 dark:hover:text-white'
            }`}
            title="Auto-refrescar cada 10 segundos"
          >
            <RefreshCw size={13} className={autoRefresh ? 'animate-spin' : ''} />
            <span>{autoRefresh ? 'Live (10s)' : 'En Vivo'}</span>
          </button>

          <button
            onClick={() => handleOpenDrilldown('month')}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
          >
            <Maximize2 size={13} className="text-orange-600 dark:text-orange-400" />
            <span>Drill-Down Meses</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
          >
            <Download size={13} />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('supervisor-usuarios-bloqueados');
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer shadow-xs ${
              blockedUsers.length > 0
                ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            <UserX size={13} />
            <span>Usuarios Bloqueados ({blockedUsers.length})</span>
          </button>

          <button
            onClick={resetAllSlicers}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
            title="Limpiar todos los filtros cruzados"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* Bookmarks Bar */}
      <div className="bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs transition-colors">
        <div className="flex items-center gap-2 overflow-x-auto py-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
            <Bookmark size={13} className="text-orange-500 dark:text-orange-400" />
            <span>Vistas Guardadas (Bookmarks):</span>
          </span>
          {savedViews.map(bm => (
            <button
              key={bm.name}
              onClick={() => handleApplyBookmark(bm)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer shrink-0 ${
                activeBookmark === bm.name
                  ? 'bg-orange-600 text-white font-semibold shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {bm.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showSaveBookmark ? (
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800">
              <input
                type="text"
                placeholder="Nombre de vista..."
                value={newBookmarkName}
                onChange={(e) => setNewBookmarkName(e.target.value)}
                className="bg-transparent text-xs text-slate-900 dark:text-white px-2 py-0.5 focus:outline-hidden w-36"
              />
              <button
                onClick={handleSaveCurrentAsBookmark}
                className="px-2 py-0.5 bg-orange-600 text-white text-[11px] rounded font-semibold cursor-pointer"
              >
                Guardar
              </button>
              <button
                onClick={() => setShowSaveBookmark(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white px-1 text-[11px]"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowSaveBookmark(true)}
              className="text-slate-500 dark:text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 text-xs flex items-center gap-1 font-medium transition cursor-pointer"
            >
              <span>+ Guardar Vista Actual</span>
            </button>
          )}
        </div>
      </div>

      {/* Slicers Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md space-y-3 transition-colors">
        <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-orange-500 dark:text-orange-400" />
            <span>Slicers Interactivos (Filtros Globales)</span>
          </div>
          {(fechaDesde || fechaHasta || recetaId || estadoFilter || turnoId || loteId) && (
            <span className="text-orange-600 dark:text-orange-400 normal-case font-semibold text-[11px] bg-orange-50 dark:bg-orange-950/40 px-2 py-0.5 rounded border border-orange-200 dark:border-orange-800/40">
              * Filtros activos afectando todos los gráficos
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">Turno</label>
            <select
              value={turnoId}
              onChange={(e) => setTurnoId(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los turnos</option>
              {metaFiltros.turnos.map(t => (
                <option key={t.id_turno} value={t.id_turno}>{t.nombre}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">Receta</label>
            <select
              value={recetaId}
              onChange={(e) => setRecetaId(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todas las recetas</option>
              <option value="null">Sin Receta</option>
              {metaFiltros.recetas.map(r => (
                <option key={r.id_receta} value={r.id_receta}>{r.nombre_receta}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">Estado</label>
            <select
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los estados</option>
              <option value="aprobado">Aprobado</option>
              <option value="rechazado">Rechazado</option>
              <option value="sin receta">Sin Receta</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">Lote</label>
            <select
              value={loteId}
              onChange={(e) => setLoteId(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los lotes</option>
              {metaFiltros.lotes.map(l => (
                <option key={l.id_lote} value={l.id_lote}>{l.correlativo}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">Desde</label>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">Hasta</label>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div 
          onClick={() => handleStatusFilterToggle('aprobado')}
          className="col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 rounded-2xl p-5 shadow-md relative overflow-hidden transition cursor-pointer group"
        >
          <div className="absolute top-0 right-0 w-28 h-28 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none group-hover:bg-emerald-500/20 transition" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tasa de Aprobación</span>
            <CheckCircle2 size={18} className="text-emerald-500 dark:text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-4xl sm:text-5xl font-black font-mono text-slate-900 dark:text-white">
              {kpis?.tasa_aprobacion ?? 0}%
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
              ({kpis?.total_aprobadas ?? 0} muestras)
            </span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full mt-3 overflow-hidden">
            <div 
              className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${kpis?.tasa_aprobacion ?? 0}%` }}
            />
          </div>
          <p className="text-[10px] text-slate-500 mt-2">Clic para filtrar sólo inspecciones aprobadas</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md flex flex-col justify-between transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Muestras</span>
            <Layers size={16} className="text-orange-500 dark:text-orange-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono text-slate-900 dark:text-white">
              {kpis?.total_inspecciones ?? 0}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">Base histórica cargada</p>
        </div>

        <div 
          onClick={() => handleStatusFilterToggle('rechazado')}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-500/50 rounded-2xl p-4 shadow-md flex flex-col justify-between transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Rechazos</span>
            <XCircle size={16} className="text-rose-500 dark:text-rose-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono text-rose-600 dark:text-rose-400">
              {kpis?.total_rechazadas ?? 0}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">Tasa: {kpis?.tasa_rechazo ?? 0}% (clic para aislar)</p>
        </div>

        <div 
          onClick={() => handleStatusFilterToggle('sin receta')}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/50 rounded-2xl p-4 shadow-md flex flex-col justify-between transition cursor-pointer group"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Sin Receta</span>
            <AlertTriangle size={16} className="text-amber-500 dark:text-amber-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono text-amber-600 dark:text-amber-400">
              {kpis?.total_sin_receta ?? 0}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">Muestras sin calibración</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md flex flex-col justify-between transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Ángulo Promedio</span>
            <TrendingUp size={16} className="text-blue-500 dark:text-blue-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono text-slate-900 dark:text-white">
              {kpis?.angulo_promedio ?? 0}°
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1 font-mono">
            Min {kpis?.angulo_minimo ?? 0}° / Max {kpis?.angulo_maximo ?? 0}°
          </p>
        </div>
      </div>

      {/* Gráfico 1: Tendencia Temporal con Zoom Brush */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-4 transition-colors">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp size={18} className="text-orange-500 dark:text-orange-400" />
              <span>Tendencia Temporal del Ángulo de Trefilado</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Línea continua con promedio diario, bandas de dispersión mínima/máxima y selector de zoom interactivo
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span className="inline-block w-3 h-0.5 bg-orange-500"></span> Promedio
            <span className="inline-block w-3 h-0.5 bg-emerald-500"></span> Mín
            <span className="inline-block w-3 h-0.5 bg-rose-500"></span> Máx
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.6} />
              <XAxis dataKey="fecha" stroke="#64748b" fontSize={11} tickFormatter={(str) => str.slice(5)} />
              <YAxis stroke="#64748b" fontSize={11} domain={['auto', 'auto']} unit="°" />
              <Tooltip
                contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '12px', color: '#0f172a' }}
                formatter={(value, name) => [`${value}°`, name]}
                labelFormatter={(label) => `Fecha: ${label}`}
              />
              <Line type="monotone" dataKey="angulo_promedio" name="Ángulo Promedio" stroke="#f97316" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="angulo_min" name="Ángulo Mínimo" stroke="#10b981" strokeWidth={1} strokeDasharray="4 4" dot={false} />
              <Line type="monotone" dataKey="angulo_max" name="Ángulo Máximo" stroke="#f43f5e" strokeWidth={1} strokeDasharray="4 4" dot={false} />
              <Brush dataKey="fecha" height={25} stroke="#f97316" fill="#f8fafc" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Grid de Gráficos 2 & 3: Producción por Receta & Turno */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Producción por Receta */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-4 transition-colors">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 size={16} className="text-orange-500 dark:text-orange-400" />
                <span>Producción por Receta (Barras Apiladas)</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Clic en cualquier barra para aplicar filtro cruzado instantáneo
              </p>
            </div>
            {recetaId && (
              <button 
                onClick={() => setRecetaId('')}
                className="text-xs text-orange-600 dark:text-orange-400 hover:text-orange-700 font-medium cursor-pointer"
              >
                Quitar filtro receta
              </button>
            )}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byRecipeData} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.6} />
                <XAxis 
                  dataKey="receta" 
                  stroke="#64748b" 
                  fontSize={10} 
                  angle={-15} 
                  textAnchor="end"
                  tickFormatter={(val) => val.length > 15 ? val.slice(0, 15) + '...' : val} 
                />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '12px', color: '#0f172a' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar 
                  dataKey="aprobadas" 
                  name="Aprobadas" 
                  fill="#10b981" 
                  stackId="a" 
                  onClick={handleRecipeClick} 
                  cursor="pointer" 
                />
                <Bar 
                  dataKey="rechazadas" 
                  name="Rechazadas" 
                  fill="#f43f5e" 
                  stackId="a" 
                  onClick={handleRecipeClick} 
                  cursor="pointer" 
                />
                <Bar 
                  dataKey="sin_receta" 
                  name="Sin Receta" 
                  fill="#f59e0b" 
                  stackId="a" 
                  onClick={handleRecipeClick} 
                  cursor="pointer" 
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Desempeño por Turno */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-4 transition-colors">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers size={16} className="text-orange-500 dark:text-orange-400" />
                <span>Desempeño por Turno de Operación</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Clic en un turno para cross-filtering (Mañana, Tarde, Noche)
              </p>
            </div>
            {turnoId && (
              <button 
                onClick={() => setTurnoId('')}
                className="text-xs text-orange-600 dark:text-orange-400 hover:text-orange-700 font-medium cursor-pointer"
              >
                Quitar filtro turno
              </button>
            )}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byShiftData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.6} />
                <XAxis dataKey="turno" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '12px', color: '#0f172a' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="aprobadas" name="Aprobadas" fill="#10b981" onClick={handleShiftClick} cursor="pointer" />
                <Bar dataKey="rechazadas" name="Rechazadas" fill="#f43f5e" onClick={handleShiftClick} cursor="pointer" />
                <Bar dataKey="sin_receta" name="Sin Receta" fill="#f59e0b" onClick={handleShiftClick} cursor="pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* Histograma Gaussiano */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-4 transition-colors">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 size={16} className="text-orange-500 dark:text-orange-400" />
            <span>Histograma de Frecuencia Angular (Distribución Normal Gaussiana)</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Distribución de muestras por intervalos enteros de grados para verificación estadística de dispersión de trefilado
          </p>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={histogramData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.6} />
              <XAxis dataKey="rango_angulo" stroke="#64748b" fontSize={11} unit="°" />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '0.75rem', fontSize: '12px', color: '#0f172a' }}
                formatter={(val, name) => [`${val} inspecciones`, name]}
                labelFormatter={(lbl) => `Rango centrado en: ${lbl}°`}
              />
              <Bar dataKey="cantidad" name="Muestras" fill="#ea580c" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Gráfico 5: Comparativa de Desempeño por Operador */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-4 transition-colors">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users size={16} className="text-orange-500 dark:text-orange-400" />
                <span>Comparativa de Desempeño por Operador</span>
              </h3>
              {bestOperator && bestOperator.total_inspecciones > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  🏆 Mejor Operador: {bestOperator.nombre_operador} ({bestOperator.porcentaje_aprobacion}% de aprobación)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
              <span>Evaluación de inspecciones aprobadas y rechazadas según el operador responsable del lote</span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="inline-flex items-center gap-1 font-semibold text-orange-600 dark:text-orange-400">
                <Calendar size={12} />
                <span>{activeOperatorRangeMeta.label}</span>
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <label
                htmlFor="operator-range-select"
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider"
              >
                Rango:
              </label>
              <select
                id="operator-range-select"
                value={operatorRange}
                onChange={(e) => setOperatorRange(e.target.value)}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500 cursor-pointer"
              >
                <option value="24h">24 horas</option>
                <option value="7d">7 días</option>
                <option value="30d">30 días</option>
                <option value="3m">3 meses</option>
                <option value="custom">Personalizado</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="operator-view-mode"
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider"
              >
                Vista:
              </label>
              <select
                id="operator-view-mode"
                value={operatorViewMode}
                onChange={(e) => setOperatorViewMode(e.target.value)}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500 cursor-pointer"
              >
                <option value="total">Total Inspecciones</option>
                <option value="porcentaje">Porcentaje de Aprobación</option>
              </select>
            </div>
          </div>
        </div>

        {operatorRange === 'custom' && (
          <div className="flex flex-wrap items-end gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
            <div>
              <label
                htmlFor="operator-custom-desde"
                className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Desde
              </label>
              <input
                id="operator-custom-desde"
                type="date"
                value={operatorCustomDesde}
                onChange={(e) => setOperatorCustomDesde(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
              />
            </div>
            <div>
              <label
                htmlFor="operator-custom-hasta"
                className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1"
              >
                Hasta
              </label>
              <input
                id="operator-custom-hasta"
                type="date"
                value={operatorCustomHasta}
                onChange={(e) => setOperatorCustomHasta(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
              />
            </div>
          </div>
        )}

        {operatorError ? (
          <div className="h-72 w-full flex flex-col items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20 text-center px-6 gap-2">
            <AlertTriangle size={28} className="text-rose-500 dark:text-rose-400" />
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{operatorError}</p>
            <p className="text-xs text-rose-600/80 dark:text-rose-400/80">
              Ajuste el rango de fechas para volver a consultar la comparativa.
            </p>
          </div>
        ) : loadingOperators ? (
          <div className="h-72 w-full flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 gap-2">
            <RefreshCw size={22} className="animate-spin text-orange-500" />
            <p className="text-xs font-medium">Actualizando comparativa de operadores...</p>
          </div>
        ) : activeOperators.length === 0 ? (
          <div className="h-72 w-full flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 text-center px-6 gap-2">
            <CalendarClock size={28} className="text-slate-400 dark:text-slate-500" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Sin inspecciones registradas para este rango de tiempo
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
              No se encontraron datos de desempeño para <span className="font-semibold">{activeOperatorRangeMeta.label}</span>. Pruebe seleccionando un período más amplio o ajustando las fechas personalizadas.
            </p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={operatorPerfData}
                margin={{ top: 26, right: 24, left: -10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" strokeOpacity={0.28} />
                <XAxis dataKey="nombre_operador" stroke="#64748b" fontSize={11} />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  unit={operatorViewMode === 'porcentaje' ? '%' : ''}
                  domain={operatorViewMode === 'porcentaje' ? [0, 100] : [0, 'auto']}
                />
                <Tooltip content={renderOperatorTooltip} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                {operatorsForStats.length > 0 && (
                  <ReferenceLine
                    y={operatorViewMode === 'porcentaje' ? avgApprovalPct : avgApprovedCount}
                    stroke="#f59e0b"
                    strokeDasharray="5 5"
                    strokeWidth={2}
                    ifOverflow="extendDomain"
                    label={{
                      value:
                        operatorViewMode === 'porcentaje'
                          ? `Promedio: ${avgApprovalPct}%`
                          : `Promedio: ${avgApprovedCount} (${avgApprovalPct}%)`,
                      position: 'insideTopRight',
                      fill: '#d97706',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                )}
                <Bar
                  dataKey={operatorViewMode === 'porcentaje' ? 'porcentaje_aprobacion' : 'aprobadas'}
                  name="Aprobadas"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                >
                  <LabelList
                    dataKey={operatorViewMode === 'porcentaje' ? 'porcentaje_aprobacion' : 'aprobadas'}
                    position="top"
                    formatter={(val) => (operatorViewMode === 'porcentaje' ? `${val}%` : val)}
                    className="fill-slate-700 dark:fill-slate-200 text-[11px] font-semibold tabular-nums"
                  />
                </Bar>
                <Bar
                  dataKey={operatorViewMode === 'porcentaje' ? 'porcentaje_rechazo' : 'rechazadas'}
                  name="Rechazadas"
                  fill="#ef4444"
                  radius={[4, 4, 0, 0]}
                >
                  <LabelList
                    dataKey={operatorViewMode === 'porcentaje' ? 'porcentaje_rechazo' : 'rechazadas'}
                    position="top"
                    formatter={(val) => (operatorViewMode === 'porcentaje' ? `${val}%` : val)}
                    className="fill-slate-700 dark:fill-slate-200 text-[11px] font-semibold tabular-nums"
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Resumen Ejecutivo */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
          {activeOperators.length > 0 && topVolumeOperator && bestOperator && highestRejectionOperator ? (
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <span className="font-semibold text-slate-900 dark:text-white">Resumen ejecutivo: </span>
              {topVolumeOperator.nombre_operador === bestOperator.nombre_operador
                ? `El ${topVolumeOperator.nombre_operador} lidera tanto en volumen con ${topVolumeOperator.total_inspecciones} inspecciones como en porcentaje de aprobación (${bestOperator.porcentaje_aprobacion}%).`
                : `El ${topVolumeOperator.nombre_operador} tiene la mayor cantidad de inspecciones (${topVolumeOperator.total_inspecciones}), pero el ${bestOperator.nombre_operador} tiene el mejor porcentaje de aprobación (${bestOperator.porcentaje_aprobacion}%).`}{' '}
              El <span className="font-semibold text-rose-600 dark:text-rose-400">{highestRejectionOperator.nombre_operador}</span> presenta la mayor tasa de rechazo ({highestRejectionOperator.porcentaje_rechazo}%).
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No hay inspecciones registradas para los operadores bajo los filtros seleccionados.
            </p>
          )}
        </div>
      </div>

      {/* Sección: Usuarios Bloqueados (Desbloqueo por Supervisor) */}
      <div
        id="supervisor-usuarios-bloqueados"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-4 transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserX size={16} className="text-rose-500" />
              <span>Usuarios Bloqueados</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Cuentas inhabilitadas por superar el máximo de intentos fallidos (`habilitado = 0`). Puede habilitarlas directamente.
            </p>
          </div>
          <button
            type="button"
            onClick={loadBlockedUsers}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw size={13} className={loadingBlocked ? 'animate-spin' : ''} />
            <span>Actualizar</span>
          </button>
        </div>

        {unlockFeedback && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
            {unlockFeedback}
          </div>
        )}

        {blockedUsers.length === 0 ? (
          <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>No hay cuentas de usuario bloqueadas actualmente.</span>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 uppercase">
                <tr>
                  <th className="py-2.5 px-4 border-b border-slate-200 dark:border-slate-800">Usuario</th>
                  <th className="py-2.5 px-4 border-b border-slate-200 dark:border-slate-800">RUT</th>
                  <th className="py-2.5 px-4 border-b border-slate-200 dark:border-slate-800">Rol</th>
                  <th className="py-2.5 px-4 border-b border-slate-200 dark:border-slate-800">Intentos Fallidos</th>
                  <th className="py-2.5 px-4 border-b border-slate-200 dark:border-slate-800 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {blockedUsers.map((u) => (
                  <tr key={u.id_usuario} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                      {u.nombre_usuario} {u.apellido ? `(${u.apellido})` : ''}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">{u.rut}</td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{u.rol_nombre}</td>
                    <td className="py-2.5 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                      {u.intentos_fallidos}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDesbloquearUsuario(u)}
                        disabled={unblockingId === u.id_usuario}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                      >
                        <LockOpen size={13} />
                        <span>{unblockingId === u.id_usuario ? 'Desbloqueando...' : 'Desbloquear'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Drill-down Modal */}
      {drilldownModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[85vh] transition-colors">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Maximize2 size={16} className="text-orange-500 dark:text-orange-400" />
                  <span>Drill-Down Jerárquico: {drilldownModal.nivel === 'month' ? 'Desglose por Meses' : `Desglose Días de ${drilldownModal.mes}`}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Nivel actual: {drilldownModal.nivel === 'month' ? 'Año / Mes' : 'Semanas / Días'} (clic en un mes para profundizar)
                </p>
              </div>
              <button
                onClick={() => setDrilldownModal({ isOpen: false, nivel: 'month', data: [] })}
                className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {drilldownModal.nivel === 'day' && (
                <button
                  onClick={() => handleOpenDrilldown('month')}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  ← Volver al nivel mensual
                </button>
              )}

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase">
                    <th className="py-2.5 px-3">Periodo</th>
                    <th className="py-2.5 px-3">Total Muestras</th>
                    <th className="py-2.5 px-3">Aprobadas</th>
                    <th className="py-2.5 px-3">Rechazadas</th>
                    <th className="py-2.5 px-3">Ángulo Promedio</th>
                    <th className="py-2.5 px-3 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {drilldownModal.data.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">{row.periodo}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">{row.total}</td>
                      <td className="py-2.5 px-3 font-mono text-emerald-600 dark:text-emerald-400 font-bold">{row.aprobadas}</td>
                      <td className="py-2.5 px-3 font-mono text-rose-600 dark:text-rose-400 font-bold">{row.rechazadas}</td>
                      <td className="py-2.5 px-3 font-mono text-orange-600 dark:text-orange-400 font-bold">{row.angulo_promedio}°</td>
                      <td className="py-2.5 px-3 text-center">
                        {drilldownModal.nivel === 'month' ? (
                          <button
                            onClick={() => handleOpenDrilldown('day', row.periodo)}
                            className="px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Ver Días →
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500 font-mono">Nivel Diario</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex justify-end">
              <button
                onClick={() => setDrilldownModal({ isOpen: false, nivel: 'month', data: [] })}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
