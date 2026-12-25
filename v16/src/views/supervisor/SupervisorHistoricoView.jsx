import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { BadgeEstado } from '../../components/common/BadgeEstado.jsx';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import { 
  Filter, 
  Download, 
  RotateCcw, 
  MessageSquarePlus, 
  ChevronLeft, 
  ChevronRight, 
  X, 
  Check, 
  Send,
  Layers,
  CheckCircle2,
  XCircle,
  Percent,
  BarChart3,
  FileSpreadsheet,
  FileText,
  ChevronDown,
  Loader2
} from 'lucide-react';

export function SupervisorHistoricoView() {
  const { user } = useAuth();

  const [inspecciones, setInspecciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [limite, setLimite] = useState(20);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const [summaryKpis, setSummaryKpis] = useState({
    total_inspecciones: 0,
    total_aprobadas: 0,
    total_rechazadas: 0,
    total_sin_receta: 0,
    tasa_aprobacion: 0,
  });
  const [loadingSummary, setLoadingSummary] = useState(true);

  const [lotes, setLotes] = useState([]);
  const [batches, setBatches] = useState([]);
  const [operadores, setOperadores] = useState([]);
  const [recetas, setRecetas] = useState([]);
  const [turnos, setTurnos] = useState([]);

  const [filtroFechaDesde, setFiltroFechaDesde] = useState('');
  const [filtroFechaHasta, setFiltroFechaHasta] = useState('');
  const [filtroLote, setFiltroLote] = useState('');
  const [filtroBatch, setFiltroBatch] = useState('');
  const [filtroOperador, setFiltroOperador] = useState('');
  const [filtroReceta, setFiltroReceta] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroTurno, setFiltroTurno] = useState('');
  const [filtroDesviacionMin, setFiltroDesviacionMin] = useState('');
  const [filtroDesviacionMax, setFiltroDesviacionMax] = useState('');
  const [filterError, setFilterError] = useState('');
  const [sortBy, setSortBy] = useState('fecha_hora');
  const [sortOrder, setSortOrder] = useState('DESC');

  const [selectedInsp, setSelectedInsp] = useState(null);
  const [modalObsOpen, setModalObsOpen] = useState(false);
  const [observacionesList, setObservacionesList] = useState([]);
  const [nuevaObsTexto, setNuevaObsTexto] = useState('');
  const [savingObs, setSavingObs] = useState(false);
  const [obsFeedback, setObsFeedback] = useState(null);

  useEffect(() => {
    async function loadMeta() {
      try {
        const res = await api.getFiltrosMeta();
        setLotes(res.lotes || []);
        setBatches(res.batches || []);
        setOperadores(res.operadores || []);
        setRecetas(res.recetas || []);
        setTurnos(res.turnos || []);
      } catch (err) {
        console.error('[HISTORICO] Error al cargar filtros meta:', err);
      }
    }
    loadMeta();
  }, []);

  // Nota de modelo DER (8 tablas): `tipo_acero` y `espesor` no existen en RECETA, LOTE, BATCH ni INSPECCION.
  // Se utiliza `id_receta` (RECETA.nombre_receta) como proxy funcional en los filtros.
  const buildFilterParams = () => ({
    fecha_desde: filtroFechaDesde || undefined,
    fecha_hasta: filtroFechaHasta || undefined,
    id_lote: filtroLote || undefined,
    id_batch: filtroBatch || undefined,
    id_usuario: filtroOperador || undefined,
    id_receta: filtroReceta || undefined,
    estado: filtroEstado || undefined,
    id_turno: filtroTurno || undefined,
    desviacion_min: filtroDesviacionMin !== '' ? filtroDesviacionMin : undefined,
    desviacion_max: filtroDesviacionMax !== '' ? filtroDesviacionMax : undefined,
  });

  const validateFilters = () => {
    if (filtroFechaDesde && filtroFechaHasta && filtroFechaDesde > filtroFechaHasta) {
      return 'La fecha "Desde" no puede ser posterior a la fecha "Hasta".';
    }
    if (filtroDesviacionMin !== '' && filtroDesviacionMax !== '') {
      const minVal = Number(filtroDesviacionMin);
      const maxVal = Number(filtroDesviacionMax);
      if (Number.isFinite(minVal) && Number.isFinite(maxVal) && minVal > maxVal) {
        return 'La desviación angular mínima no puede ser mayor que la máxima.';
      }
    }
    if (filtroDesviacionMin !== '' && Number(filtroDesviacionMin) < 0) {
      return 'La desviación angular mínima debe ser mayor o igual a 0.';
    }
    if (filtroDesviacionMax !== '' && Number(filtroDesviacionMax) < 0) {
      return 'La desviación angular máxima debe ser mayor o igual a 0.';
    }
    return '';
  };

  const batchesDisponibles = filtroLote
    ? batches.filter((b) => String(b.id_lote) === String(filtroLote))
    : batches;

  const cargarResumen = async () => {
    setLoadingSummary(true);
    try {
      const res = await api.getDashboardSummary(buildFilterParams());
      const kpis = res?.kpis || {};
      setSummaryKpis({
        total_inspecciones: Number(kpis.total_inspecciones || 0),
        total_aprobadas: Number(kpis.total_aprobadas || 0),
        total_rechazadas: Number(kpis.total_rechazadas || 0),
        total_sin_receta: Number(kpis.total_sin_receta || 0),
        tasa_aprobacion: Number(kpis.tasa_aprobacion || 0),
      });
    } catch (err) {
      console.error('[HISTORICO] Error al cargar resumen KPI:', err);
    } finally {
      setLoadingSummary(false);
    }
  };

  const cargarHistorico = async () => {
    const validationMsg = validateFilters();
    if (validationMsg) {
      setFilterError(validationMsg);
      setLoading(false);
      return;
    }
    setFilterError('');
    setLoading(true);
    try {
      const res = await api.getHistorico({
        page: pagina,
        limit: limite,
        ...buildFilterParams(),
        sort_by: sortBy,
        order: sortOrder,
      });

      setInspecciones(res.inspecciones || []);
      setTotal(res.total || 0);
      setTotalPaginas(res.total_paginas || 1);
    } catch (err) {
      console.error('[HISTORICO] Error al consultar datos:', err);
      setFilterError(err.message || 'Error al consultar histórico con los filtros indicados.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarResumen();
  }, [filtroFechaDesde, filtroFechaHasta, filtroLote, filtroReceta, filtroEstado, filtroTurno]);

  useEffect(() => {
    cargarHistorico();
  }, [
    pagina,
    limite,
    filtroFechaDesde,
    filtroFechaHasta,
    filtroLote,
    filtroBatch,
    filtroOperador,
    filtroReceta,
    filtroEstado,
    filtroTurno,
    filtroDesviacionMin,
    filtroDesviacionMax,
    sortBy,
    sortOrder,
  ]);

  const limpiarFiltros = () => {
    setFiltroFechaDesde('');
    setFiltroFechaHasta('');
    setFiltroLote('');
    setFiltroBatch('');
    setFiltroOperador('');
    setFiltroReceta('');
    setFiltroEstado('');
    setFiltroTurno('');
    setFiltroDesviacionMin('');
    setFiltroDesviacionMax('');
    setFilterError('');
    setPagina(1);
  };

  const handleOpenObservaciones = async (insp) => {
    setSelectedInsp(insp);
    setNuevaObsTexto('');
    setObsFeedback(null);
    setModalObsOpen(true);

    try {
      const res = await api.getInspeccionDetalle(insp.id_inspeccion);
      setObservacionesList(res.observaciones || []);
    } catch (err) {
      console.error('[OBSERVACIONES] Error al cargar observaciones:', err);
    }
  };

  const handleGuardarObservacion = async (e) => {
    e.preventDefault();
    if (!selectedInsp || !nuevaObsTexto.trim()) return;

    setSavingObs(true);
    try {
      const res = await api.crearObservacion({
        id_inspeccion: selectedInsp.id_inspeccion,
        texto: nuevaObsTexto.trim(),
      });

      setObservacionesList([res.observacion, ...observacionesList]);
      setNuevaObsTexto('');
      setObsFeedback('Observación registrada conforme a normativa inmutable.');
      setTimeout(() => setObsFeedback(null), 3000);

      setInspecciones(prev =>
        prev.map(i =>
          i.id_inspeccion === selectedInsp.id_inspeccion
            ? { ...i, total_observaciones: (i.total_observaciones || 0) + 1 }
            : i
        )
      );
    } catch (err) {
      alert('Error al registrar observación: ' + (err.message || 'Error desconocido'));
    } finally {
      setSavingObs(false);
    }
  };

  const handleExportarFormato = async (formato) => {
    setExportMenuOpen(false);
    if (exportingFormat) return;

    const validationMsg = validateFilters();
    if (validationMsg) {
      setFilterError(validationMsg);
      return;
    }

    setExportingFormat(formato);
    setFilterError('');
    try {
      const blob = await api.exportarHistorico(formato, {
        ...buildFilterParams(),
        sort_by: sortBy,
        order: sortOrder,
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `historico_trefilado_${new Date().toISOString().slice(0, 10)}.${formato}`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(`[HISTORICO] Error al exportar ${formato.toUpperCase()}:`, err);
      setFilterError(err.message || `No se pudo generar el archivo ${formato.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const exportarCSV = async () => {
    if (total === 0 && inspecciones.length === 0) return;

    setExportingCsv(true);
    try {
      let registrosExportar = inspecciones;
      const filterParams = buildFilterParams();

      if (total > 0) {
        const pageSize = 100;
        const firstPage = await api.getHistorico({
          page: 1,
          limit: pageSize,
          ...filterParams,
          sort_by: sortBy,
          order: sortOrder,
        });

        const acumulados = [...(firstPage.inspecciones || [])];
        const pagesNeeded = firstPage.total_paginas || 1;

        for (let p = 2; p <= pagesNeeded; p += 1) {
          const nextPage = await api.getHistorico({
            page: p,
            limit: pageSize,
            ...filterParams,
            sort_by: sortBy,
            order: sortOrder,
          });
          acumulados.push(...(nextPage.inspecciones || []));
        }
        registrosExportar = acumulados;
      }

      if (registrosExportar.length === 0) return;

      const headers = [
        'ID Inspección',
        'Fecha y Hora (ISO)',
        'Ángulo (°)',
        'Estado',
        'Lote',
        'Batch',
        'Operador',
        'Receta',
        'Límite Mínimo',
        'Límite Máximo',
        'Turno',
        'Observaciones',
      ];

      const rows = registrosExportar.map((i) => [
        i.id_inspeccion,
        i.fecha_hora,
        i.angulo,
        i.estado,
        i.lote_correlativo,
        i.batch_correlativo,
        i.operador_nombre || '',
        `"${i.nombre_receta || 'Sin Receta'}"`,
        i.limite_minimo ?? '',
        i.limite_maximo ?? '',
        i.turno_nombre,
        i.total_observaciones,
      ]);

      const csvContent =
        'data:text/csv;charset=utf-8,\uFEFF' +
        [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `trazabilidad_trefilado_aza_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('[HISTORICO] Error al exportar CSV:', err);
    } finally {
      setExportingCsv(false);
    }
  };

  const totalResumen = summaryKpis.total_inspecciones || 0;
  const pctAprobado = totalResumen > 0 ? Math.round((summaryKpis.total_aprobadas / totalResumen) * 100) : 0;
  const pctRechazado = totalResumen > 0 ? Math.round((summaryKpis.total_rechazadas / totalResumen) * 100) : 0;
  const pctSinReceta = totalResumen > 0 ? Math.round((summaryKpis.total_sin_receta / totalResumen) * 100) : 0;

  const distribucionEstadosData = [
    {
      categoria: 'Distribución',
      aprobado: summaryKpis.total_aprobadas,
      rechazado: summaryKpis.total_rechazadas,
      sin_receta: summaryKpis.total_sin_receta,
    },
  ];

  const renderDistribucionTooltip = ({ active, payload }) => {
    if (!active || !payload || payload.length === 0) return null;
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 shadow-lg text-xs text-slate-900 dark:text-slate-100 space-y-1">
        <p className="font-semibold text-slate-900 dark:text-white">
          Distribución de Estados ({totalResumen} inspecciones)
        </p>
        {payload.map((entry) => {
          const val = Number(entry.value || 0);
          const pct = totalResumen > 0 ? ((val / totalResumen) * 100).toFixed(1) : '0.0';
          return (
            <div key={entry.dataKey} className="flex items-center justify-between gap-4 font-mono tabular-nums">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: entry.color }} />
                <span>{entry.name}:</span>
              </span>
              <span className="font-semibold">{val} ({pct}%)</span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">Histórico de Trazabilidad</h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Registro inmutable de inspecciones con filtros combinables, resumen estadístico y bitácora técnica
          </p>
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={exportarCSV}
            disabled={(total === 0 && inspecciones.length === 0) || exportingCsv || Boolean(exportingFormat)}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download size={14} />
            <span>{exportingCsv ? 'Exportando...' : 'Exportar CSV'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              disabled={(total === 0 && inspecciones.length === 0) || exportingCsv || Boolean(exportingFormat)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm shadow-emerald-600/20 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {exportingFormat ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>
                {exportingFormat
                  ? `Generando ${exportingFormat.toUpperCase()}...`
                  : 'Exportar'}
              </span>
              <ChevronDown size={13} />
            </button>

            {exportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setExportMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-44 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleExportarFormato('csv')}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Download size={14} className="text-slate-500" />
                    <span>CSV (.csv)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportarFormato('xlsx')}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileSpreadsheet size={14} className="text-emerald-600 dark:text-emerald-400" />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportarFormato('pdf')}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileText size={14} className="text-rose-600 dark:text-rose-400" />
                    <span>PDF (.pdf)</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Panel de Resumen KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md flex flex-col justify-between transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Inspecciones</span>
            <Layers size={16} className="text-orange-500 dark:text-orange-400 shrink-0" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {loadingSummary ? '—' : summaryKpis.total_inspecciones}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">Registros bajo filtros aplicados</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md flex flex-col justify-between transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Aprobadas</span>
            <CheckCircle2 size={16} className="text-emerald-500 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {loadingSummary ? '—' : summaryKpis.total_aprobadas}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1 font-mono tabular-nums">
            {pctAprobado}% del total filtrado
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md flex flex-col justify-between transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Rechazadas</span>
            <XCircle size={16} className="text-rose-500 dark:text-rose-400 shrink-0" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
              {loadingSummary ? '—' : summaryKpis.total_rechazadas}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1 font-mono tabular-nums">
            {pctRechazado}% del total filtrado
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md flex flex-col justify-between transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Tasa de Aprobación</span>
            <Percent size={16} className="text-emerald-500 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-2">
            <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {loadingSummary ? '—' : `${summaryKpis.tasa_aprobacion}%`}
            </span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, summaryKpis.tasa_aprobacion))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Gráfico de Barras Apiladas: Distribución de Estados */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-md space-y-3 transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 size={16} className="text-orange-500 dark:text-orange-400" />
              <span>Distribución de Estados (Barras Apiladas)</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Proporción acumulada de inspecciones aprobadas, rechazadas y sin receta según filtros activos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              Aprobado: {summaryKpis.total_aprobadas} ({pctAprobado}%)
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-rose-600 dark:text-rose-400 font-semibold">
              Rechazado: {summaryKpis.total_rechazadas} ({pctRechazado}%)
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-600 dark:text-amber-400 font-semibold">
              Sin Receta: {summaryKpis.total_sin_receta} ({pctSinReceta}%)
            </span>
          </div>
        </div>

        {totalResumen === 0 && !loadingSummary ? (
          <div className="h-28 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            No existen inspecciones para graficar con los filtros actuales.
          </div>
        ) : (
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={distribucionEstadosData}
                layout="vertical"
                margin={{ top: 6, right: 20, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" strokeOpacity={0.25} />
                <XAxis type="number" stroke="#64748b" fontSize={11} domain={[0, totalResumen || 'auto']} />
                <YAxis type="category" dataKey="categoria" stroke="#64748b" fontSize={11} width={88} />
                <Tooltip content={renderDistribucionTooltip} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '4px' }} />
                <Bar dataKey="aprobado" name="Aprobado" stackId="estados" fill="#10b981" barSize={32} />
                <Bar dataKey="rechazado" name="Rechazado" stackId="estados" fill="#ef4444" barSize={32} />
                <Bar dataKey="sin_receta" name="Sin Receta" stackId="estados" fill="#f59e0b" barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Panel de Filtros Combinables */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-md space-y-4 transition-colors">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            <Filter size={15} className="text-orange-500 dark:text-orange-400" />
            <span>Filtros Combinables del Histórico</span>
          </div>
          <button
            onClick={limpiarFiltros}
            className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 transition cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Limpiar filtros</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Fecha Desde</label>
            <input
              type="date"
              value={filtroFechaDesde}
              onChange={(e) => { setFiltroFechaDesde(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Fecha Hasta</label>
            <input
              type="date"
              value={filtroFechaHasta}
              onChange={(e) => { setFiltroFechaHasta(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Operador</label>
            <select
              value={filtroOperador}
              onChange={(e) => { setFiltroOperador(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los operadores ({operadores.length})</option>
              {operadores.map((op) => (
                <option key={op.id_usuario} value={op.id_usuario}>
                  {op.nombre_usuario}{op.apellido ? ` ${op.apellido}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Lote</label>
            <select
              value={filtroLote}
              onChange={(e) => {
                const nextLote = e.target.value;
                setFiltroLote(nextLote);
                if (nextLote && filtroBatch) {
                  const pertenece = batches.some(
                    (b) => String(b.id_batch) === String(filtroBatch) && String(b.id_lote) === String(nextLote)
                  );
                  if (!pertenece) setFiltroBatch('');
                }
                setPagina(1);
              }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los lotes ({lotes.length})</option>
              {lotes.map(l => (
                <option key={l.id_lote} value={l.id_lote}>{l.correlativo}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Batch</label>
            <select
              value={filtroBatch}
              onChange={(e) => { setFiltroBatch(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los batches ({batchesDisponibles.length})</option>
              {batchesDisponibles.map((b) => (
                <option key={b.id_batch} value={b.id_batch}>{b.correlativo}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Receta</label>
            <select
              value={filtroReceta}
              onChange={(e) => { setFiltroReceta(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todas las recetas</option>
              <option value="null">Sin Receta asignada</option>
              {recetas.map(r => (
                <option key={r.id_receta} value={r.id_receta}>
                  {r.nombre_receta}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Estado</label>
            <select
              value={filtroEstado}
              onChange={(e) => { setFiltroEstado(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los estados</option>
              <option value="aprobado">Aprobado</option>
              <option value="rechazado">Rechazado</option>
              <option value="sin receta">Sin Receta</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Turno</label>
            <select
              value={filtroTurno}
              onChange={(e) => { setFiltroTurno(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            >
              <option value="">Todos los turnos</option>
              {turnos.map(t => (
                <option key={t.id_turno} value={t.id_turno}>{t.nombre}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Desviación Angular Mín. (°)
            </label>
            <input
              type="number"
              min="0"
              step="0.1"
              placeholder="Ej: 0.5"
              value={filtroDesviacionMin}
              onChange={(e) => { setFiltroDesviacionMin(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Desviación Angular Máx. (°)
            </label>
            <input
              type="number"
              min="0"
              step="0.1"
              placeholder="Ej: 3.0"
              value={filtroDesviacionMax}
              onChange={(e) => { setFiltroDesviacionMax(e.target.value); setPagina(1); }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
            />
          </div>
        </div>

        {filterError && (
          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
            {filterError}
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
          <span>Total registros filtrados: <strong className="text-slate-900 dark:text-white font-mono tabular-nums">{total}</strong></span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">Página {pagina} de {totalPaginas}</span>
        </div>
      </div>

      {/* Tabla de Resultados */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-md overflow-hidden transition-colors">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider">
                <th className="py-3 px-4 cursor-pointer hover:text-slate-900 dark:hover:text-white" onClick={() => { setSortBy('id_inspeccion'); setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); }}>
                  ID
                </th>
                <th className="py-3 px-4 cursor-pointer hover:text-slate-900 dark:hover:text-white" onClick={() => { setSortBy('fecha_hora'); setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); }}>
                  Fecha y Hora
                </th>
                <th className="py-3 px-4">Lote / Turno</th>
                <th className="py-3 px-4">Batch</th>
                <th className="py-3 px-4">Receta de Trefilado</th>
                <th className="py-3 px-4 cursor-pointer hover:text-slate-900 dark:hover:text-white" onClick={() => { setSortBy('angulo'); setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); }}>
                  Ángulo Medido
                </th>
                <th className="py-3 px-4">Tolerancia</th>
                <th className="py-3 px-4 cursor-pointer hover:text-slate-900 dark:hover:text-white" onClick={() => { setSortBy('estado'); setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); }}>
                  Estado
                </th>
                <th className="py-3 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                      <span>Cargando registros históricos...</span>
                    </div>
                  </td>
                </tr>
              ) : inspecciones.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    No se encontraron inspecciones que coincidan con los filtros aplicados.
                  </td>
                </tr>
              ) : (
                inspecciones.map((row) => (
                  <tr key={row.id_inspeccion} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-700 dark:text-slate-300">
                      #{row.id_inspeccion}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {new Date(row.fecha_hora).toLocaleString('es-CL')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-slate-200">{row.lote_correlativo}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Turno {row.turno_nombre}{row.operador_nombre ? ` · Op: ${row.operador_nombre}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                      {row.batch_correlativo}
                    </td>
                    <td className="py-3 px-4">
                      {row.nombre_receta ? (
                        <div className="font-medium text-slate-800 dark:text-slate-200">{row.nombre_receta}</div>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400 font-mono italic">Sin Receta</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-bold text-sm text-orange-600 dark:text-orange-400">
                      {row.angulo}°
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {row.limite_minimo ? `[${row.limite_minimo}° — ${row.limite_maximo}°]` : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <BadgeEstado estado={row.estado} size="sm" />
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => handleOpenObservaciones(row)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                          row.total_observaciones > 0
                            ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30 hover:bg-orange-500/25'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                        title="Ver o registrar observaciones"
                      >
                        <MessageSquarePlus size={13} />
                        <span>{row.total_observaciones > 0 ? `${row.total_observaciones}` : 'Nota'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs transition-colors">
          <div className="text-slate-600 dark:text-slate-400">
            {total === 0 || inspecciones.length === 0 ? (
              <>Mostrando <span className="text-slate-900 dark:text-white font-mono font-semibold">0</span> de <span className="text-slate-900 dark:text-white font-mono font-semibold">{total}</span> registros</>
            ) : (
              <>
                Mostrando{' '}
                <span className="text-slate-900 dark:text-white font-mono font-semibold">
                  {(pagina - 1) * limite + 1}–{Math.min((pagina - 1) * limite + inspecciones.length, total)}
                </span>{' '}
                de <span className="text-slate-900 dark:text-white font-mono font-semibold">{total}</span> registros
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <span>Por página:</span>
              <select
                value={limite}
                onChange={(e) => {
                  setLimite(Number(e.target.value));
                  setPagina(1);
                }}
                aria-label="Registros por página"
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-orange-500"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPagina(p => Math.max(1, p - 1))}
                disabled={pagina <= 1}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer border border-slate-200 dark:border-transparent"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2 font-mono text-slate-800 dark:text-slate-300 font-bold">
                {pagina} / {totalPaginas}
              </span>
              <button
                onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))}
                disabled={pagina >= totalPaginas}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer border border-slate-200 dark:border-transparent"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Observaciones */}
      {modalObsOpen && selectedInsp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh] transition-colors">
            
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Bitácora de Inspección #{selectedInsp.id_inspeccion}</span>
                  <BadgeEstado estado={selectedInsp.estado} size="sm" />
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                  Lote: {selectedInsp.lote_correlativo} | Ángulo: {selectedInsp.angulo}° | Batch: {selectedInsp.batch_correlativo}
                </p>
              </div>
              <button
                onClick={() => setModalObsOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {obsFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
                  <Check size={16} className="text-emerald-600 dark:text-emerald-400" />
                  <span>{obsFeedback}</span>
                </div>
              )}

              <form onSubmit={handleGuardarObservacion} className="space-y-3 bg-slate-50 dark:bg-slate-950/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Registrar Nueva Observación Técnica
                </label>
                <textarea
                  rows={3}
                  required
                  value={nuevaObsTexto}
                  onChange={(e) => setNuevaObsTexto(e.target.value)}
                  placeholder="Describa el motivo de la desviación, ajuste térmico, cambio de hilera, etc..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-orange-500 resize-none"
                />
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    * Registrado por: <strong className="text-slate-800 dark:text-slate-300">{user?.nombre_usuario} ({user?.rol})</strong>
                  </span>
                  <button
                    type="submit"
                    disabled={savingObs || !nuevaObsTexto.trim()}
                    className="px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-orange-600/30 transition disabled:opacity-50 cursor-pointer"
                  >
                    <Send size={13} />
                    <span>{savingObs ? 'Guardando...' : 'Guardar Observación'}</span>
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Historial de Notas ({observacionesList.length})
                </h4>

                {observacionesList.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">
                    No hay observaciones previas registradas para esta inspección.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {observacionesList.map(obs => (
                      <div key={obs.id_observacion} className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-orange-600 dark:text-orange-400 capitalize">
                            {obs.nombre_usuario || user?.nombre_usuario} ({obs.usuario_rol || user?.rol})
                          </span>
                          <span className="font-mono text-slate-500">
                            {new Date(obs.fecha_hora).toLocaleString('es-CL')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {obs.texto}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex justify-end">
              <button
                onClick={() => setModalObsOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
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
