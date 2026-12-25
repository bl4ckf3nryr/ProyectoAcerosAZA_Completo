import React, { useState } from 'react';
import { 
  ShieldCheck, 
  BookOpen, 
  Users, 
  Database,
  Download,
  AlertCircle,
  Upload,
  Shield,
  Filter,
  RotateCcw,
  X,
  FileSpreadsheet,
  FileText,
  Loader2
} from 'lucide-react';
import { AdminRecetasView } from './AdminRecetasView.jsx';
import { AdminUsuariosView } from './AdminUsuariosView.jsx';
import { AdminExploradorBDView } from './AdminExploradorBDView.jsx';
import { AdminImportarView } from './AdminImportarView.jsx';
import { AdminSeguridadView } from './AdminSeguridadView.jsx';
import { api } from '../../services/api.js';

export function AdminPanelView({ initialTab = 'recetas' }) {
  const [activeSubTab, setActiveSubTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam && ['recetas', 'usuarios', 'database', 'importar', 'seguridad'].includes(tabParam)) {
        return tabParam;
      }
    }
    return initialTab;
  });

  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [csvError, setCsvError] = useState('');

  // Estado del modal de filtros para exportación CSV de auditoría
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditUsuarios, setAuditUsuarios] = useState([]);
  const [loadingAuditUsuarios, setLoadingAuditUsuarios] = useState(false);
  const [auditFiltroUsuario, setAuditFiltroUsuario] = useState('');
  const [auditFiltroAccion, setAuditFiltroAccion] = useState('');
  const [auditFiltroTabla, setAuditFiltroTabla] = useState('');
  const [auditFiltroDesde, setAuditFiltroDesde] = useState('');
  const [auditFiltroHasta, setAuditFiltroHasta] = useState('');
  const [auditFormato, setAuditFormato] = useState('csv');
  const [auditModalError, setAuditModalError] = useState('');

  // Sincronizar parámetro opcional ?tab=... en la URL sin recargar
  const handleSelectTab = (tabId) => {
    setActiveSubTab(tabId);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tabId);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleOpenAuditModal = async () => {
    setCsvError('');
    setAuditModalError('');
    setAuditModalOpen(true);

    if (auditUsuarios.length === 0) {
      setLoadingAuditUsuarios(true);
      try {
        const res = await api.getUsuarios();
        const lista = Array.isArray(res) ? res : (res?.usuarios || []);
        setAuditUsuarios(lista);
      } catch (err) {
        console.error('[AUDITORIA] Error al cargar usuarios para filtro:', err);
      } finally {
        setLoadingAuditUsuarios(false);
      }
    }
  };

  const handleLimpiarFiltrosAuditoria = () => {
    setAuditFiltroUsuario('');
    setAuditFiltroAccion('');
    setAuditFiltroTabla('');
    setAuditFiltroDesde('');
    setAuditFiltroHasta('');
    setAuditModalError('');
  };

  const handleDescargarAuditoriaCsv = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (downloadingCsv) return;

    setAuditModalError('');
    setCsvError('');

    if (auditFiltroDesde && auditFiltroHasta && auditFiltroDesde > auditFiltroHasta) {
      setAuditModalError('La fecha "Desde" no puede ser posterior a la fecha "Hasta".');
      return;
    }

    setDownloadingCsv(true);

    try {
      const params = {
        usuario_id: auditFiltroUsuario || undefined,
        accion: auditFiltroAccion || undefined,
        tabla_afectada: auditFiltroTabla || undefined,
        desde: auditFiltroDesde || undefined,
        hasta: auditFiltroHasta || undefined,
      };

      const blob = await api.exportarAuditoria(auditFormato, params);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `auditoria_crud.${auditFormato}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setAuditModalOpen(false);
    } catch (err) {
      console.error('[AUDITORIA] Error al descargar informe:', err);
      const msg = err.message || 'No se pudo descargar el informe de auditoría.';
      setAuditModalError(msg);
      setCsvError(msg);
    } finally {
      setDownloadingCsv(false);
    }
  };

  const tabs = [
    {
      id: 'recetas',
      label: 'Gestión de Recetas',
      description: 'Límites angulares y versionado por vigencia',
      icon: BookOpen,
      component: AdminRecetasView,
    },
    {
      id: 'usuarios',
      label: 'Gestión de Usuarios',
      description: 'Cuentas, roles únicos, RUT y bloqueo',
      icon: Users,
      component: AdminUsuariosView,
    },
    {
      id: 'database',
      label: 'Explorador de Base de Datos',
      description: 'Tablas, esquema y consola SQL segura',
      icon: Database,
      component: AdminExploradorBDView,
    },
    {
      id: 'importar',
      label: 'Importar Inspecciones',
      description: 'Carga masiva desde plantilla CSV validada',
      icon: Upload,
      component: AdminImportarView,
    },
    {
      id: 'seguridad',
      label: 'Configuración de Seguridad',
      description: 'Intentos fallidos y parámetros de Rate Limiting',
      icon: Shield,
      component: AdminSeguridadView,
    },
  ];

  const CurrentComponent = tabs.find(t => t.id === activeSubTab)?.component || AdminRecetasView;

  return (
    <div className="space-y-6">
      {/* Encabezado Superior del Panel de Administración */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md relative overflow-hidden transition-colors">
        {/* Glow de acento administrativo en fondo */}
        <div className="absolute top-0 right-0 w-80 h-32 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-700 flex items-center justify-center text-white shadow-lg shadow-purple-600/25 shrink-0">
              <ShieldCheck size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  Panel de Administración del Sistema
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Gobierno corporativo de Aceros AZA: gestión de recetas de trefilado, administración de usuarios y auditoría de base de datos.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenAuditModal}
            disabled={downloadingCsv}
            className="w-full md:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white border border-emerald-500 shadow-md shadow-emerald-600/25 shrink-0"
          >
            {downloadingCsv ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            <span>{downloadingCsv ? 'Generando informe...' : 'Descargar Informe de Auditoría'}</span>
          </button>
        </div>

        {/* Barra de Pestañas Principales del Panel */}
        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800/80">
          <nav className="w-full flex items-center gap-2 overflow-x-auto pb-1.5" aria-label="Pestañas de Administración">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-all cursor-pointer whitespace-nowrap border ${
                    isActive
                      ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white border-orange-500 shadow-md shadow-orange-600/25'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border-slate-200 dark:bg-slate-950/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 dark:border-slate-800'
                  }`}
                >
                  <Icon size={16} className={isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {csvError && !auditModalOpen && (
          <div className="mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{csvError}</span>
          </div>
        )}
      </div>

      {/* Contenedor dinámico que renderiza la vista de la pestaña activa */}
      <div className="transition-opacity duration-150">
        <CurrentComponent />
      </div>

      {/* Modal de Filtros para Exportación de Informe de Auditoría (CSV) */}
      {auditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden transition-colors">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Filter size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Exportar Informe de Auditoría
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Elija el formato y filtros opcionales; sin filtros se descarga el historial completo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                aria-label="Cerrar modal de filtros"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDescargarAuditoriaCsv} className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Formato de exportación
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'csv', label: 'CSV', icon: Download },
                    { id: 'xlsx', label: 'Excel (.xlsx)', icon: FileSpreadsheet },
                    { id: 'pdf', label: 'PDF', icon: FileText },
                  ].map((opt) => {
                    const OptIcon = opt.icon;
                    const active = auditFormato === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAuditFormato(opt.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800'
                        }`}
                      >
                        <OptIcon size={14} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Usuario / Actor
                  </label>
                  <select
                    value={auditFiltroUsuario}
                    onChange={(e) => setAuditFiltroUsuario(e.target.value)}
                    disabled={loadingAuditUsuarios}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-emerald-500 disabled:opacity-60"
                  >
                    <option value="">
                      {loadingAuditUsuarios ? 'Cargando usuarios...' : 'Todos los usuarios'}
                    </option>
                    {auditUsuarios.map((u) => (
                      <option key={u.id_usuario} value={u.id_usuario}>
                        {u.nombre_usuario}{u.apellido ? ` ${u.apellido}` : ''} {u.rol ? `(${u.rol})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Acción
                  </label>
                  <select
                    value={auditFiltroAccion}
                    onChange={(e) => setAuditFiltroAccion(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-emerald-500"
                  >
                    <option value="">Todas las acciones</option>
                    <option value="CREAR">CREAR</option>
                    <option value="EDITAR">EDITAR</option>
                    <option value="DESHABILITAR">DESHABILITAR</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Tabla Afectada
                  </label>
                  <select
                    value={auditFiltroTabla}
                    onChange={(e) => setAuditFiltroTabla(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-emerald-500"
                  >
                    <option value="">Todas las tablas</option>
                    <option value="USUARIO">USUARIO</option>
                    <option value="RECETA">RECETA</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Fecha Desde
                  </label>
                  <input
                    type="date"
                    value={auditFiltroDesde}
                    onChange={(e) => setAuditFiltroDesde(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Fecha Hasta
                  </label>
                  <input
                    type="date"
                    value={auditFiltroHasta}
                    onChange={(e) => setAuditFiltroHasta(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-hidden focus:border-emerald-500"
                  />
                </div>
              </div>

              {auditModalError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{auditModalError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleLimpiarFiltrosAuditoria}
                  disabled={downloadingCsv}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center sm:justify-start gap-1.5 transition cursor-pointer py-1.5 disabled:opacity-50"
                >
                  <RotateCcw size={13} />
                  <span>Limpiar filtros</span>
                </button>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAuditModalOpen(false)}
                    disabled={downloadingCsv}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={downloadingCsv}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition cursor-pointer"
                  >
                    {downloadingCsv ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    <span>
                      {downloadingCsv
                        ? `Generando ${auditFormato.toUpperCase()}...`
                        : `Descargar ${auditFormato.toUpperCase()}`}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
