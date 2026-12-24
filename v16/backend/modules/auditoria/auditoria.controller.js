import { Router } from 'express';
import { query } from '../../config/db.js';
import { authenticateJWT, requireRole } from '../../shared/middlewares/auth.middleware.js';

export const auditoriaRouter = Router();

const ACCIONES_VALIDAS = new Set(['CREAR', 'EDITAR', 'DESHABILITAR']);
const TABLAS_VALIDAS = new Set(['USUARIO', 'RECETA']);

/**
 * Escapa un valor para formato CSV estándar (RFC 4180) y neutraliza inyección de fórmulas.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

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
 * Genera y descarga el informe de gestión CRUD en formato CSV (solo Administrador).
 * Query params opcionales: usuario_id, accion, tabla_afectada, desde, hasta.
 */
auditoriaRouter.get('/exportar', authenticateJWT, requireRole('Administrador'), async (req, res) => {
  try {
    const { usuario_id, accion, tabla_afectada, desde, hasta } = req.query;

    const conditions = [];
    const params = [];

    if (usuario_id !== undefined && usuario_id !== null && String(usuario_id).trim() !== '') {
      const usuarioIdStr = String(usuario_id).trim();
      if (!/^\d+$/.test(usuarioIdStr) || Number(usuarioIdStr) <= 0) {
        res.status(400).json({ error: 'El parámetro "usuario_id" debe ser un número entero positivo.' });
        return;
      }
      conditions.push('a.usuario_id = ?');
      params.push(Number(usuarioIdStr));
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
    }

    if (parsedHasta.value) {
      conditions.push('datetime(a.fecha_hora) <= datetime(?)');
      params.push(parsedHasta.value);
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

    const headers = [
      'ID',
      'Fecha/Hora',
      'Usuario',
      'Acción',
      'Tabla Afectada',
      'ID Registro',
      'Detalles',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const row of registros) {
      const nombreUsuario = row.nombre_usuario
        ? `${row.nombre_usuario}${row.apellido ? ` ${row.apellido}` : ''}`
        : 'Sistema';

      const csvRow = [
        row.id,
        row.fecha_hora,
        nombreUsuario,
        row.accion,
        row.tabla_afectada,
        row.registro_id ?? '',
        row.detalles ?? '',
      ];

      lines.push(csvRow.map(escapeCsvCell).join(','));
    }

    // BOM UTF-8 (\uFEFF) para correcta apertura con tildes en Microsoft Excel
    const csvContent = '\uFEFF' + lines.join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="auditoria_crud.csv"');
    res.status(200).send(Buffer.from(csvContent, 'utf8'));
  } catch (err) {
    console.error('[AUDITORIA] Error al exportar informe CSV:', err);
    res.status(500).json({ error: 'Error al generar el informe de auditoría en formato CSV' });
  }
});
