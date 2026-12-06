import React, { useState, useRef } from 'react';
import {
  Upload,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldAlert,
  FileCheck2,
} from 'lucide-react';
import { api } from '../../services/api.js';

export function AdminImportarView() {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resultado, setResultado] = useState(null);

  const handleDescargarPlantilla = async () => {
    if (downloadingTemplate) return;
    setDownloadingTemplate(true);
    setErrorMsg('');

    try {
      const blob = await api.descargarPlantillaCsv();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'plantilla_inspecciones.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[IMPORTAR] Error al descargar plantilla CSV:', err);
      setErrorMsg(err.message || 'No se pudo descargar la plantilla CSV.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setErrorMsg('');
    setResultado(null);

    if (file && !file.name.toLowerCase().endsWith('.csv')) {
      setSelectedFile(null);
      setErrorMsg('Formato no permitido. Seleccione únicamente un archivo con extensión .csv.');
      return;
    }

    setSelectedFile(file);
  };

  const handleImportarCsv = async (e) => {
    e.preventDefault();
    if (!selectedFile || uploading) return;

    setUploading(true);
    setErrorMsg('');
    setResultado(null);

    try {
      const res = await api.importarInspeccionesCsv(selectedFile);
      setResultado(res);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      console.error('[IMPORTAR] Error al importar CSV:', err);
      setErrorMsg(err.message || 'Error al procesar el archivo CSV.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado de la sección */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              Importación Masiva de Inspecciones (CSV)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Carga controlada de lotes de inspección mediante plantilla corporativa con validación referencial y cálculo automático de estado.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDescargarPlantilla}
          disabled={downloadingTemplate}
          className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white border border-emerald-500 shadow-md shadow-emerald-600/20 transition-all cursor-pointer shrink-0"
        >
          <Download size={16} />
          <span>{downloadingTemplate ? 'Descargando...' : 'Descargar Plantilla CSV'}</span>
        </button>
      </div>

      {/* Aviso de seguridad obligatorio */}
      <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 rounded-2xl p-4 flex items-start gap-3 shadow-sm">
        <ShieldAlert size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-1">
          <p className="font-bold">
            Solo se aceptan archivos CSV con el formato de la plantilla. Máximo 10.000 filas.
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-300/90">
            Columnas exactas requeridas:{' '}
            <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono text-[11px] font-semibold">
              angulo, id_lote, id_batch, id_receta, fecha_hora
            </code>
          </p>
        </div>
      </div>

      {/* Formulario de carga de archivo */}
      <form
        onSubmit={handleImportarCsv}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-5 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet size={18} className="text-orange-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            Subir Archivo CSV de Inspecciones
          </h3>
        </div>

        <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 bg-slate-50 dark:bg-slate-950/60 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
            {uploading ? <Loader2 size={24} className="animate-spin" /> : <Upload size={24} />}
          </div>

          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Seleccione un archivo CSV desde su equipo
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Procesamiento directo en memoria sin almacenamiento temporal en disco (máx. 5 MB / 10.000 filas)
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            disabled={uploading}
            aria-label="Seleccionar archivo CSV de inspecciones"
            className="block w-full max-w-md text-xs text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-orange-600 file:text-white hover:file:bg-orange-500 file:cursor-pointer cursor-pointer disabled:opacity-50"
          />

          {selectedFile && (
            <div className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200">
              <FileCheck2 size={15} className="text-emerald-500" />
              <span>{selectedFile.name}</span>
              <span className="text-slate-500 dark:text-slate-400">
                ({(selectedFile.size / 1024).toFixed(1)} KB)
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={!selectedFile || uploading}
            className="px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-md shadow-orange-600/25 transition-all cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Procesando e importando inspecciones...</span>
              </>
            ) : (
              <>
                <Upload size={16} />
                <span>Importar Inspecciones</span>
              </>
            )}
          </button>
        </div>

        {/* Estado de carga explícito */}
        {uploading && (
          <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex items-center gap-3 text-xs text-blue-800 dark:text-blue-200">
            <Loader2 size={18} className="animate-spin shrink-0 text-blue-600 dark:text-blue-400" />
            <span>
              Validando estructura, referencias de lotes/batches y ejecutando inserción en bloques de 500 registros...
            </span>
          </div>
        )}

        {/* Error global de validación o red */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span className="font-medium">{errorMsg}</span>
          </div>
        )}
      </form>

      {/* Resumen de importación */}
      {resultado && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-5 transition-colors">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
              Resumen de Importación
            </h3>
            {resultado.errores === 0 && resultado.insertados > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                <CheckCircle2 size={14} />
                Importación completada sin errores
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                <AlertTriangle size={14} />
                Importación finalizada con observaciones
              </span>
            )}
          </div>

          {/* Tarjetas KPI del resultado */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                  Inspecciones Insertadas
                </p>
                <p className="text-3xl font-black text-emerald-900 dark:text-emerald-200 mt-1">
                  {resultado.insertados}
                </p>
              </div>
              <CheckCircle2 size={28} className="text-emerald-500" />
            </div>

            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/70 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                  Filas con Error
                </p>
                <p className="text-3xl font-black text-rose-900 dark:text-rose-200 mt-1">
                  {resultado.errores}
                </p>
              </div>
              <XCircle size={28} className="text-rose-500" />
            </div>
          </div>

          {/* Detalle de filas rechazadas */}
          {Array.isArray(resultado.detalles) && resultado.detalles.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Detalle de Errores por Fila ({resultado.detalles.length})
              </h4>
              <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-4 font-bold border-b border-slate-200 dark:border-slate-800 w-24">
                        Fila CSV
                      </th>
                      <th className="py-2.5 px-4 font-bold border-b border-slate-200 dark:border-slate-800">
                        Motivo de Rechazo
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {resultado.detalles.map((item, idx) => (
                      <tr key={`${item.fila}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-4 font-mono font-semibold text-rose-600 dark:text-rose-400">
                          #{item.fila}
                        </td>
                        <td className="py-2 px-4 text-slate-700 dark:text-slate-300">
                          {item.motivo}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
