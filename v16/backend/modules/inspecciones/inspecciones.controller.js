import { Router } from 'express';
import { query, queryOne, run } from '../../config/db.js';
import { authenticateServiceOrUser, authenticateJWT } from '../../shared/middlewares/auth.middleware.js';
import { generarCorrelativoLote } from '../../shared/helpers/correlativoHelper.js';

export const inspeccionesRouter = Router();

/**
 * GET /api/inspecciones/ultimo
 * CU3: Vista Operador - Consultar último resultado de inspección
 */
inspeccionesRouter.get('/ultimo', async (_req, res) => {
  try {
    const ultimo = await queryOne(`
      SELECT 
        i.id_inspeccion,
        i.angulo,
        i.estado,
        i.fecha_hora,
        i.id_lote,
        l.correlativo AS lote_correlativo,
        i.id_batch,
        b.correlativo AS batch_correlativo,
        i.id_receta,
        r.nombre_receta,
        r.limite_minimo,
        r.limite_maximo,
        t.nombre AS turno_nombre,
        t.hora_inicio AS turno_inicio,
        t.hora_fin AS turno_fin,
        (SELECT COUNT(*) FROM OBSERVACION o WHERE o.id_inspeccion = i.id_inspeccion) AS total_observaciones
      FROM INSPECCION i
      JOIN LOTE l ON i.id_lote = l.id_lote
      JOIN BATCH b ON i.id_batch = b.id_batch
      JOIN TURNO t ON l.id_turno = t.id_turno
      LEFT JOIN RECETA r ON i.id_receta = r.id_receta
      ORDER BY i.id_inspeccion DESC
      LIMIT 1;
    `);

    if (!ultimo) {
      res.json({
        existe: false,
        mensaje: 'Aún no se han registrado inspecciones en la línea de trefilado.',
        inspeccion: null
      });
      return;
    }

    res.json({
      existe: true,
      inspeccion: ultimo
    });
  } catch (err) {
    console.error('[INSPECCIONES] Error al obtener último resultado:', err);
    res.status(500).json({ error: 'Error al consultar el último resultado de inspección' });
  }
});

const ESTADOS_VALIDOS = new Set(['aprobado', 'rechazado', 'sin receta']);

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

function parsePositiveIntParam(rawValue, label) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { value: null, error: null };
  }
  const str = String(rawValue).trim();
  if (!/^\d+$/.test(str) || Number(str) <= 0) {
    return {
      value: null,
      error: `El parámetro "${label}" debe ser un número entero positivo.`,
    };
  }
  return { value: Number(str), error: null };
}

function parseNonNegativeNumberParam(rawValue, label) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { value: null, error: null };
  }
  const str = String(rawValue).trim();
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0) {
    return {
      value: null,
      error: `El parámetro "${label}" debe ser un número mayor o igual a 0.`,
    };
  }
  return { value: num, error: null };
}

/**
 * GET /api/inspecciones/meta/filtros
 * Retorna opciones para los filtros de la vista Supervisor
 */
inspeccionesRouter.get('/meta/filtros', async (_req, res) => {
  try {
    const lotes = await query(`SELECT id_lote, correlativo FROM LOTE ORDER BY id_lote DESC;`);
    const recetas = await query(`SELECT id_receta, nombre_receta, limite_minimo, limite_maximo, vigente_hasta FROM RECETA ORDER BY id_receta ASC;`);
    const turnos = await query(`SELECT id_turno, nombre FROM TURNO ORDER BY id_turno ASC;`);
    const operadores = await query(
      `SELECT id_usuario, nombre_usuario, apellido FROM USUARIO WHERE id_rol = 3 ORDER BY id_usuario ASC;`
    );
    const batches = await query(
      `SELECT id_batch, id_lote, correlativo FROM BATCH ORDER BY id_lote DESC, id_batch ASC;`
    );
    
    res.json({
      lotes,
      batches,
      operadores,
      recetas,
      turnos,
      estados: ['aprobado', 'rechazado', 'sin receta']
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener metadatos de filtros' });
  }
});

/**
 * GET /api/inspecciones
 * CU4: Consultar histórico de inspecciones con filtros combinables y paginación.
 *
 * Filtros soportados:
 * - fecha_desde, fecha_hasta (ISO 8601)
 * - id_lote, id_batch, id_turno, id_receta ('null'|'0' para sin receta), estado
 * - id_usuario / operador (filtra por l.id_usuario)
 * - desviacion_min, desviacion_max (|angulo - (limite_minimo + limite_maximo) / 2|)
 *
 * Nota de modelo DER (8 tablas): No existen columnas `tipo_acero` ni `espesor`
 * en RECETA, LOTE, BATCH ni INSPECCION; como proxy funcional se utiliza `RECETA.nombre_receta`.
 */
inspeccionesRouter.get('/', authenticateJWT, async (req, res) => {
  try {
    const {
      fecha_desde,
      fecha_hasta,
      id_lote,
      id_batch,
      id_receta,
      id_usuario,
      operador,
      estado,
      id_turno,
      desviacion_min,
      desviacion_max,
      page = '1',
      limit = '20',
      sort_by = 'fecha_hora',
      order = 'DESC'
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const parsedDesde = parseIsoDateParam(fecha_desde, 'fecha_desde', false);
    if (parsedDesde.error) {
      res.status(400).json({ error: parsedDesde.error });
      return;
    }

    const parsedHasta = parseIsoDateParam(fecha_hasta, 'fecha_hasta', true);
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
        error: 'La fecha "fecha_desde" no puede ser posterior a "fecha_hasta".',
      });
      return;
    }

    const parsedLote = parsePositiveIntParam(id_lote, 'id_lote');
    if (parsedLote.error) {
      res.status(400).json({ error: parsedLote.error });
      return;
    }

    const parsedBatch = parsePositiveIntParam(id_batch, 'id_batch');
    if (parsedBatch.error) {
      res.status(400).json({ error: parsedBatch.error });
      return;
    }

    const rawUsuario = id_usuario !== undefined && String(id_usuario).trim() !== '' ? id_usuario : operador;
    const parsedUsuario = parsePositiveIntParam(rawUsuario, id_usuario !== undefined ? 'id_usuario' : 'operador');
    if (parsedUsuario.error) {
      res.status(400).json({ error: parsedUsuario.error });
      return;
    }

    const parsedTurno = parsePositiveIntParam(id_turno, 'id_turno');
    if (parsedTurno.error) {
      res.status(400).json({ error: parsedTurno.error });
      return;
    }

    const parsedDesvMin = parseNonNegativeNumberParam(desviacion_min, 'desviacion_min');
    if (parsedDesvMin.error) {
      res.status(400).json({ error: parsedDesvMin.error });
      return;
    }

    const parsedDesvMax = parseNonNegativeNumberParam(desviacion_max, 'desviacion_max');
    if (parsedDesvMax.error) {
      res.status(400).json({ error: parsedDesvMax.error });
      return;
    }

    if (
      parsedDesvMin.value !== null &&
      parsedDesvMax.value !== null &&
      parsedDesvMin.value > parsedDesvMax.value
    ) {
      res.status(400).json({
        error: 'El valor de "desviacion_min" no puede ser mayor que "desviacion_max".',
      });
      return;
    }

    const conditions = [];
    const params = [];

    if (parsedDesde.value) {
      conditions.push(`datetime(i.fecha_hora) >= datetime(?)`);
      params.push(parsedDesde.value);
    }
    if (parsedHasta.value) {
      conditions.push(`datetime(i.fecha_hora) <= datetime(?)`);
      params.push(parsedHasta.value);
    }
    if (parsedLote.value !== null) {
      conditions.push(`i.id_lote = ?`);
      params.push(parsedLote.value);
    }
    if (parsedBatch.value !== null) {
      conditions.push(`i.id_batch = ?`);
      params.push(parsedBatch.value);
    }
    if (parsedUsuario.value !== null) {
      conditions.push(`l.id_usuario = ?`);
      params.push(parsedUsuario.value);
    }
    if (id_receta !== undefined && id_receta !== null && String(id_receta).trim() !== '') {
      const recetaStr = String(id_receta).trim();
      if (recetaStr === 'null' || recetaStr === '0') {
        conditions.push(`i.id_receta IS NULL`);
      } else {
        const parsedReceta = parsePositiveIntParam(recetaStr, 'id_receta');
        if (parsedReceta.error) {
          res.status(400).json({ error: parsedReceta.error });
          return;
        }
        conditions.push(`i.id_receta = ?`);
        params.push(parsedReceta.value);
      }
    }
    if (estado !== undefined && estado !== null && String(estado).trim() !== '') {
      const estadoNorm = String(estado).trim().toLowerCase();
      if (!ESTADOS_VALIDOS.has(estadoNorm)) {
        res.status(400).json({
          error: 'El parámetro "estado" debe ser uno de: aprobado, rechazado, sin receta.',
        });
        return;
      }
      conditions.push(`i.estado = ?`);
      params.push(estadoNorm);
    }
    if (parsedTurno.value !== null) {
      conditions.push(`l.id_turno = ?`);
      params.push(parsedTurno.value);
    }
    if (parsedDesvMin.value !== null || parsedDesvMax.value !== null) {
      conditions.push(`r.id_receta IS NOT NULL AND r.limite_minimo IS NOT NULL AND r.limite_maximo IS NOT NULL`);
      if (parsedDesvMin.value !== null) {
        conditions.push(`ABS(i.angulo - ((r.limite_minimo + r.limite_maximo) / 2.0)) >= ?`);
        params.push(parsedDesvMin.value);
      }
      if (parsedDesvMax.value !== null) {
        conditions.push(`ABS(i.angulo - ((r.limite_minimo + r.limite_maximo) / 2.0)) <= ?`);
        params.push(parsedDesvMax.value);
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const allowedSortFields = {
      fecha_hora: 'datetime(i.fecha_hora)',
      id_inspeccion: 'i.id_inspeccion',
      angulo: 'i.angulo',
      estado: 'i.estado'
    };
    const sortField = allowedSortFields[sort_by] || 'datetime(i.fecha_hora)';
    const sortDir = (order || '').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const countSql = `
      SELECT COUNT(*) as total
      FROM INSPECCION i
      JOIN LOTE l ON i.id_lote = l.id_lote
      LEFT JOIN RECETA r ON i.id_receta = r.id_receta
      ${whereClause};
    `;
    const countRes = await queryOne(countSql, params);
    const total = countRes ? Number(countRes.total || 0) : 0;

    const dataSql = `
      SELECT 
        i.id_inspeccion,
        i.angulo,
        i.estado,
        i.fecha_hora,
        i.id_lote,
        l.correlativo AS lote_correlativo,
        l.id_usuario,
        u.nombre_usuario AS operador_nombre,
        i.id_batch,
        b.correlativo AS batch_correlativo,
        i.id_receta,
        r.nombre_receta,
        r.limite_minimo,
        r.limite_maximo,
        t.id_turno,
        t.nombre AS turno_nombre,
        (SELECT COUNT(*) FROM OBSERVACION o WHERE o.id_inspeccion = i.id_inspeccion) AS total_observaciones
      FROM INSPECCION i
      JOIN LOTE l ON i.id_lote = l.id_lote
      LEFT JOIN USUARIO u ON l.id_usuario = u.id_usuario
      JOIN BATCH b ON i.id_batch = b.id_batch
      JOIN TURNO t ON l.id_turno = t.id_turno
      LEFT JOIN RECETA r ON i.id_receta = r.id_receta
      ${whereClause}
      ORDER BY ${sortField} ${sortDir}, i.id_inspeccion DESC
      LIMIT ? OFFSET ?;
    `;

    const records = await query(dataSql, [...params, limitNum, offset]);

    res.json({
      total,
      pagina: pageNum,
      limite: limitNum,
      total_paginas: Math.ceil(total / limitNum),
      inspecciones: records
    });
  } catch (err) {
    console.error('[INSPECCIONES] Error al listar histórico:', err);
    res.status(500).json({ error: 'Error al consultar histórico de inspecciones' });
  }
});

/**
 * GET /api/inspecciones/:id
 * Detalle de inspección individual con lista de observaciones
 */
inspeccionesRouter.get('/:id', authenticateJWT, async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: 'ID de inspección inválido' });
    return;
  }

  try {
    const inspeccion = await queryOne(`
      SELECT 
        i.id_inspeccion,
        i.angulo,
        i.estado,
        i.fecha_hora,
        i.id_lote,
        l.correlativo AS lote_correlativo,
        i.id_batch,
        b.correlativo AS batch_correlativo,
        i.id_receta,
        r.nombre_receta,
        r.limite_minimo,
        r.limite_maximo,
        t.nombre AS turno_nombre
      FROM INSPECCION i
      JOIN LOTE l ON i.id_lote = l.id_lote
      JOIN BATCH b ON i.id_batch = b.id_batch
      JOIN TURNO t ON l.id_turno = t.id_turno
      LEFT JOIN RECETA r ON i.id_receta = r.id_receta
      WHERE i.id_inspeccion = ?;
    `, [id]);

    if (!inspeccion) {
      res.status(404).json({ error: 'Inspección no encontrada' });
      return;
    }

    const observaciones = await query(`
      SELECT 
        o.id_observacion,
        o.texto,
        o.fecha_hora,
        COALESCE(o.estado, 'pendiente') AS estado,
        o.id_usuario,
        u.nombre_usuario,
        u.apellido,
        r.nombre AS usuario_rol
      FROM OBSERVACION o
      JOIN USUARIO u ON o.id_usuario = u.id_usuario
      JOIN ROL r ON u.id_rol = r.id_rol
      WHERE o.id_inspeccion = ?
      ORDER BY datetime(o.fecha_hora) DESC;
    `, [id]);

    res.json({
      inspeccion,
      observaciones
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener detalle de la inspección' });
  }
});

/**
 * POST /api/inspecciones/lotes
 * Crear un nuevo lote asignando id_usuario válido (operador autenticado o primero disponible)
 */
inspeccionesRouter.post('/lotes', authenticateServiceOrUser, async (req, res) => {
  const { id_turno, correlativo, id_usuario } = req.body;

  try {
    let turnoId = id_turno ? Number(id_turno) : null;
    if (!turnoId) {
      const firstTurno = await queryOne('SELECT id_turno FROM TURNO ORDER BY id_turno ASC LIMIT 1;');
      turnoId = firstTurno ? Number(firstTurno.id_turno) : null;
    }

    if (!turnoId) {
      res.status(400).json({ error: 'Debe existir o especificarse un turno válido (id_turno)' });
      return;
    }

    const turnoValid = await queryOne('SELECT id_turno, nombre FROM TURNO WHERE id_turno = ?;', [turnoId]);
    if (!turnoValid) {
      res.status(400).json({ error: `El turno con ID ${turnoId} no existe` });
      return;
    }

    let operadorId = id_usuario ? Number(id_usuario) : (req.user?.id_usuario ? Number(req.user.id_usuario) : null);
    if (!operadorId) {
      const primerOperador = await queryOne(
        'SELECT id_usuario FROM USUARIO WHERE id_rol = 3 AND habilitado = 1 ORDER BY id_usuario ASC LIMIT 1;'
      );
      const fallbackUsuario = primerOperador || await queryOne('SELECT id_usuario FROM USUARIO ORDER BY id_usuario ASC LIMIT 1;');
      operadorId = fallbackUsuario ? Number(fallbackUsuario.id_usuario) : null;
    } else {
      const userExists = await queryOne('SELECT id_usuario FROM USUARIO WHERE id_usuario = ?;', [operadorId]);
      if (!userExists) {
        res.status(400).json({ error: `El usuario con ID ${operadorId} no existe` });
        return;
      }
    }

    const maxRes = await queryOne('SELECT COALESCE(MAX(id_lote), 0) AS max_id FROM LOTE;');
    const nextNum = Number(maxRes?.max_id || 0) + 1;
    const fechaCreacionDate = new Date();
    const fechaCreacion = fechaCreacionDate.toISOString();
    const finalCorrelativo =
      (correlativo && String(correlativo).trim()) ||
      generarCorrelativoLote(fechaCreacionDate, turnoId, turnoValid.nombre, nextNum);

    const insertRes = await run(
      'INSERT INTO LOTE (id_turno, id_usuario, correlativo, fecha_creacion) VALUES (?, ?, ?, ?);',
      [turnoId, operadorId, finalCorrelativo, fechaCreacion]
    );

    res.status(201).json({
      message: 'Lote creado exitosamente',
      lote: {
        id_lote: insertRes.lastInsertRowid,
        id_turno: turnoId,
        id_usuario: operadorId,
        correlativo: finalCorrelativo,
        fecha_creacion: fechaCreacion
      }
    });
  } catch (err) {
    console.error('[INSPECCIONES] Error al crear lote:', err);
    res.status(500).json({ error: 'Error al registrar el lote en la base de datos' });
  }
});

/**
 * POST /api/inspecciones
 * CU2 / RNF05: Registrar inspección vía API (Simulador o máquina con Service Token)
 */
inspeccionesRouter.post('/', authenticateServiceOrUser, async (req, res) => {
  const { angulo, id_lote, id_batch, id_receta, fecha_hora } = req.body;

  if (angulo === undefined || id_lote === undefined || id_batch === undefined) {
    res.status(400).json({ 
      error: 'Parámetros obligatorios faltantes: angulo, id_lote, id_batch son requeridos' 
    });
    return;
  }

  const numAngulo = Number(angulo);
  if (isNaN(numAngulo)) {
    res.status(400).json({ error: 'El valor de ángulo debe ser un número real válido' });
    return;
  }

  const fechaInspeccion = fecha_hora ? new Date(fecha_hora).toISOString() : new Date().toISOString();

  try {
    const lote = await queryOne('SELECT id_lote FROM LOTE WHERE id_lote = ?;', [Number(id_lote)]);
    if (!lote) {
      res.status(400).json({ error: `El lote con ID ${id_lote} no existe en el sistema` });
      return;
    }

    const batch = await queryOne('SELECT id_batch FROM BATCH WHERE id_batch = ? AND id_lote = ?;', [Number(id_batch), Number(id_lote)]);
    if (!batch) {
      res.status(400).json({ error: `El batch con ID ${id_batch} no pertenece al lote ${id_lote}` });
      return;
    }

    let estado = 'sin receta';
    let recetaAplicada = null;

    if (id_receta !== undefined && id_receta !== null && id_receta !== 0) {
      recetaAplicada = await queryOne(`
        SELECT id_receta, nombre_receta, limite_minimo, limite_maximo, vigente_desde, vigente_hasta
        FROM RECETA 
        WHERE id_receta = ?
          AND (vigente_hasta IS NULL OR datetime(vigente_hasta) > datetime('now'));
      `, [Number(id_receta)]);

      if (!recetaAplicada) {
        const recetaCerrada = await queryOne(
          'SELECT id_receta, vigente_hasta FROM RECETA WHERE id_receta = ?;',
          [Number(id_receta)]
        );
        if (recetaCerrada) {
          res.status(400).json({
            error: `La receta #${id_receta} cerró su vigencia (${recetaCerrada.vigente_hasta}) y no puede utilizarse en nuevas inspecciones.`,
          });
          return;
        }
      }
    }

    if (!recetaAplicada && id_receta !== null && id_receta !== 0) {
      recetaAplicada = await queryOne(`
        SELECT id_receta, nombre_receta, limite_minimo, limite_maximo, vigente_desde, vigente_hasta
        FROM RECETA
        WHERE datetime(?) >= datetime(vigente_desde)
          AND (vigente_hasta IS NULL OR datetime(vigente_hasta) > datetime(?))
        ORDER BY id_receta DESC
        LIMIT 1;
      `, [fechaInspeccion, fechaInspeccion]);
    }

    let recetaIdToStore = null;
    if (recetaAplicada) {
      recetaIdToStore = recetaAplicada.id_receta;
      if (numAngulo >= recetaAplicada.limite_minimo && numAngulo <= recetaAplicada.limite_maximo) {
        estado = 'aprobado';
      } else {
        estado = 'rechazado';
      }
    } else {
      estado = 'sin receta';
      recetaIdToStore = null;
    }

    const insertSql = `
      INSERT INTO INSPECCION (angulo, estado, id_lote, id_batch, id_receta, fecha_hora)
      VALUES (?, ?, ?, ?, ?, ?);
    `;
    const result = await run(insertSql, [
      numAngulo,
      estado,
      Number(id_lote),
      Number(id_batch),
      recetaIdToStore,
      fechaInspeccion
    ]);

    res.status(201).json({
      message: 'Inspección registrada exitosamente',
      inspeccion: {
        id_inspeccion: result.lastInsertRowid,
        angulo: numAngulo,
        estado,
        id_lote: Number(id_lote),
        id_batch: Number(id_batch),
        id_receta: recetaIdToStore,
        fecha_hora: fechaInspeccion,
        receta: recetaAplicada
      }
    });
  } catch (err) {
    console.error('[INSPECCIONES] Error al registrar inspección:', err);
    res.status(500).json({ error: 'Error al registrar la inspección en la base de datos' });
  }
});
