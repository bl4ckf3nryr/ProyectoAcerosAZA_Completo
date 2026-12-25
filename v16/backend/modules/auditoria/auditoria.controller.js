import { Router } from 'express';
import { query } from '../../config/db.js';
import { authenticateJWT, requireRole } from '../../shared/middlewares/auth.middleware.js';
import {
  buildCsvBuffer,
  buildExcelBuffer,
  buildPdfBuffer,
  parseExportFormat,
  sendExportResponse,
} from '../../shared/helpers/exportHelper.js';

export const auditoriaRouter = Router();

const ACCIONES_VALIDAS = new Set(['CREAR', 'EDITAR', 'DESHABILITAR']);
const TABLAS_VALIDAS = new Set(['USUARIO', 'RECETA']);

/**
 * Valida una fecha ISO 8601 (YYYY-MM-DD o fecha-hora completa) y la normaliza a ISO UTC.
 * Retorna { value, error }.
 */
function parseIsoDateParam(rawValue, label, isEndDate = false) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { value: null, error: null };
  }

  if (typeof rawValue !== 'string') {
    return {
      value: null,
      error: `El parámetro "${label}" debe ser una fecha ISO 8601 válida (ej. YYYY-MM-DD o YYYY-MM-DDTHH:mm:ssZ).`,
    };
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { value: null, error: null };
  }

  // Formato solo fecha: YYYY-MM-DD
  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const checkDate = new Date(Date.UTC(year, month - 1, day));

    if (
      checkDate.getUTCFullYear() !== year ||
      checkDate.getUTCMonth() + 1 !== month ||
      checkDate.getUTCDate() !== day
    ) {
      return {
        value: null,
        error: `La fecha "${label}" (${trimmed}) no es una fecha de calendario válida.`,
      };
    }

    const suffix = isEndDate ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    return { value: `${trimmed}${suffix}`, error: null };
  }

  // Formato fecha-hora ISO 8601
  const dateTimeMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/
  );
  if (!dateTimeMatch) {
    return {
      value: null,
      error: `El parámetro "${label}" (${trimmed}) no tiene un formato ISO 8601 válido.`,
    };
  }

  const year = Number(dateTimeMatch[1]);
  const month = Number(dateTimeMatch[2]);
  const day = Number(dateTimeMatch[3]);
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() + 1 !== month ||
    calendarCheck.getUTCDate() !== day
  ) {
    return {
      value: null,
      error: `La fecha "${label}" (${trimmed}) no es una fecha de calendario válida.`,
    };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return {
      value: null,
      error: `La fecha "${label}" (${trimmed}) no es válida.`,
    };
  }

  return { value: parsed.toISOString(), error: null };
}

/**
 * GET /api/admin/auditoria/exportar
 * Genera y descarga el informe de gestión CRUD en formato CSV (por defecto), Excel (.xlsx) o PDF.
 * Solo Administrador.
 * Query params opcionales: format (csv|xlsx|pdf), usuario_id, accion, tabla_afectada, desde, hasta.
 */
auditoriaRouter.get('/exportar', authenticateJWT, requireRole('Administrador'), async (req, res) => {
  try {
    const { format, usuario_id, accion, tabla_afectada, desde, hasta } = req.query;

    const parsedFormat = parseExportFormat(format);
    if (parsedFormat.error) {
      res.status(400).json({ error: parsedFormat.error });
      return;
    }

    const conditions = [];
    const params = [];
    const filtrosResumen = [];

    if (usuario_id !== undefined && usuario_id !== null && String(usuario_id).trim() !== '') {
      const usuarioIdStr = String(usuario_id).trim();
      if (!/^\d+$/.test(usuarioIdStr) || Number(usuarioIdStr) <= 0) {
        res.status(400).json({ error: 'El parámetro "usuario_id" debe ser un número entero positivo.' });
        return;
      }
      conditions.push('a.usuario_id = ?');
      params.push(Number(usuarioIdStr));
      filtrosResumen.push(`Usuario ID: ${usuarioIdStr}`);
    }

    if (accion !== undefined && accion !== null && String(accion).trim() !== '') {
      const accionNorm = String(accion).trim().toUpperCase();
      if (!ACCIONES_VALIDAS.has(accionNorm)) {
        res.status(400).json({
          error: 'El parámetro "accion" debe ser uno de: CREAR, EDITAR, DESHABILITAR.',
        });
        return;
      }
      conditions.push('a.accion = ?');
      params.push(accionNorm);
      filtrosResumen.push(`Acción: ${accionNorm}`);
    }

    if (tabla_afectada !== undefined && tabla_afectada !== null && String(tabla_afectada).trim() !== '') {
      const tablaNorm = String(tabla_afectada).trim().toUpperCase();
      if (!TABLAS_VALIDAS.has(tablaNorm)) {
        res.status(400).json({
          error: 'El parámetro "tabla_afectada" debe ser uno de: USUARIO, RECETA.',
        });
        return;
      }
      conditions.push('a.tabla_afectada = ?');
      params.push(tablaNorm);
      filtrosResumen.push(`Tabla: ${tablaNorm}`);
    }

    const parsedDesde = parseIsoDateParam(desde, 'desde', false);
    if (parsedDesde.error) {
      res.status(400).json({ error: parsedDesde.error });
      return;
    }

    const parsedHasta = parseIsoDateParam(hasta, 'hasta', true);
    if (parsedHasta.error) {
      res.status(400).json({ error: parsedHasta.error });
      return;
    }

    if (
      parsedDesde.value &&
      parsedHasta.value &&
      new Date(parsedDesde.value).getTime() > new Date(parsedHasta.value).getTime()
    ) {
      res.status(400).json({
        error: 'La fecha "desde" no puede ser posterior a la fecha "hasta".',
      });
      return;
    }

    if (parsedDesde.value) {
      conditions.push('datetime(a.fecha_hora) >= datetime(?)');
      params.push(parsedDesde.value);
      filtrosResumen.push(`Desde: ${String(desde).trim()}`);
    }

    if (parsedHasta.value) {
      conditions.push('datetime(a.fecha_hora) <= datetime(?)');
      params.push(parsedHasta.value);
      filtrosResumen.push(`Hasta: ${String(hasta).trim()}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const registros = await query(
      `
      SELECT
        a.id,
        a.fecha_hora,
        a.accion,
        a.tabla_afectada,
        a.registro_id,
        a.detalles,
        u.nombre_usuario,
        u.apellido
      FROM AUDITORIA a
      LEFT JOIN USUARIO u ON a.usuario_id = u.id_usuario
      ${whereClause}
      ORDER BY a.id DESC;
    `,
      params
    );

    const rowsObj = registros.map((row) => ({
      id: row.id,
      fecha_hora: row.fecha_hora,
      usuario: row.nombre_usuario
        ? `${row.nombre_usuario}${row.apellido ? ` ${row.apellido}` : ''}`
        : 'Sistema',
      accion: row.accion,
      tabla_afectada: row.tabla_afectada,
      registro_id: row.registro_id ?? '',
      detalles: row.detalles ?? '',
    }));

    const columns = [
      { header: 'ID', key: 'id', width: 8, pdfWidth: 6, align: 'right' },
      { header: 'Fecha/Hora', key: 'fecha_hora', width: 24, pdfWidth: 16 },
      { header: 'Usuario', key: 'usuario', width: 22, pdfWidth: 14 },
      { header: 'Acción', key: 'accion', width: 15, pdfWidth: 11 },
      { header: 'Tabla Afectada', key: 'tabla_afectada', width: 16, pdfWidth: 11 },
      { header: 'ID Registro', key: 'registro_id', width: 12, pdfWidth: 8, align: 'right' },
      { header: 'Detalles', key: 'detalles', width: 52, pdfWidth: 34, wrapText: true },
    ];

    let buffer;
    if (parsedFormat.value === 'xlsx') {
      buffer = await buildExcelBuffer({
        sheetName: 'Auditoría',
        columns,
        rows: rowsObj,
      });
    } else if (parsedFormat.value === 'pdf') {
      buffer = await buildPdfBuffer({
        title: 'Informe de Auditoría — Aceros AZA',
        subtitle: 'Registro de operaciones CRUD sobre usuarios y recetas',
        filtrosResumen,
        columns,
        rows: rowsObj,
      });
    } else {
      const csvHeaders = columns.map((c) => c.header);
      const csvRows = rowsObj.map((r) => columns.map((c) => r[c.key]));
      buffer = buildCsvBuffer(csvHeaders, csvRows);
    }

    sendExportResponse(res, {
      format: parsedFormat.value,
      baseFilename: 'auditoria_crud',
      buffer,
      totalRows: rowsObj.length,
    });
  } catch (err) {
    console.error('[AUDITORIA] Error al exportar informe:', err);
    res.status(500).json({ error: 'Error al generar el informe de auditoría' });
  }
});
