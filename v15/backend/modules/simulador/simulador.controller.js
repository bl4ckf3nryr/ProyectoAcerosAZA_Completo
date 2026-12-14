import { Router } from 'express';
import { query, queryOne, run } from '../../config/db.js';
import { SERVICE_TOKEN } from '../../shared/middlewares/auth.middleware.js';
import { generarCorrelativoLote, generarCorrelativoBatch } from '../../shared/helpers/correlativoHelper.js';

export const simuladorRouter = Router();

async function resolveOperadorId(preferredUserId) {
  if (preferredUserId) {
    const userExists = await queryOne(
      'SELECT id_usuario FROM USUARIO WHERE id_usuario = ? AND habilitado = 1;',
      [Number(preferredUserId)]
    );
    if (userExists) return Number(userExists.id_usuario);
  }

  const operadores = await query(
    'SELECT id_usuario FROM USUARIO WHERE id_rol = 3 AND habilitado = 1 ORDER BY id_usuario ASC;'
  );
  if (operadores.length > 0) {
    return Number(operadores[Math.floor(Math.random() * operadores.length)].id_usuario);
  }

  const anyUser = await queryOne('SELECT id_usuario FROM USUARIO ORDER BY id_usuario ASC LIMIT 1;');
  return anyUser ? Number(anyUser.id_usuario) : null;
}

/**
 * POST /api/simulador/disparar
 */
simuladorRouter.post('/disparar', async (req, res) => {
  try {
    let lote = await queryOne('SELECT id_lote, id_usuario, id_turno, correlativo, fecha_creacion FROM LOTE ORDER BY id_lote DESC LIMIT 1;');

    // Si no existen lotes o se solicita explícitamente un lote nuevo, crear uno con operador asignado
    if (!lote || req.body?.crear_lote === true) {
      const turno = await queryOne('SELECT id_turno, nombre FROM TURNO ORDER BY id_turno ASC LIMIT 1;');
      if (!turno) {
        res.status(400).json({ error: 'No hay turnos configurados para crear un lote simulado' });
        return;
      }

      const idUsuario = await resolveOperadorId(req.body?.id_usuario);
      const countRes = await queryOne('SELECT COALESCE(MAX(id_lote), 0) AS max_id FROM LOTE;');
      const nextNum = Number(countRes?.max_id || 0) + 1;
      const nowDateLote = new Date();
      const nowIsoLote = nowDateLote.toISOString();
      const correlativoLote = generarCorrelativoLote(nowDateLote, turno.id_turno, turno.nombre, nextNum);

      const insertLoteRes = await run(
        'INSERT INTO LOTE (id_turno, id_usuario, correlativo, fecha_creacion) VALUES (?, ?, ?, ?);',
        [Number(turno.id_turno), idUsuario, correlativoLote, nowIsoLote]
      );
      const newLoteId = Number(insertLoteRes.lastInsertRowid);
      const correlativoBatch = generarCorrelativoBatch(nowDateLote, turno.id_turno, turno.nombre, nextNum, 'A');
      await run('INSERT INTO BATCH (id_lote, correlativo) VALUES (?, ?);', [newLoteId, correlativoBatch]);

      lote = {
        id_lote: newLoteId,
        id_usuario: idUsuario,
        id_turno: Number(turno.id_turno),
        correlativo: correlativoLote,
        fecha_creacion: nowIsoLote
      };
    } else if (!lote.id_usuario) {
      const idUsuario = await resolveOperadorId(req.body?.id_usuario);
      if (idUsuario) {
        await run('UPDATE LOTE SET id_usuario = ? WHERE id_lote = ?;', [idUsuario, lote.id_lote]);
        lote.id_usuario = idUsuario;
      }
    }

    let batches = await query('SELECT id_batch, correlativo FROM BATCH WHERE id_lote = ? ORDER BY id_batch ASC;', [lote.id_lote]);
    if (batches.length === 0) {
      const turnoLote = lote.id_turno
        ? await queryOne('SELECT id_turno, nombre FROM TURNO WHERE id_turno = ?;', [lote.id_turno])
        : null;
      const correlativoBatch = generarCorrelativoBatch(
        lote.fecha_creacion || new Date(),
        lote.id_turno || 1,
        turnoLote?.nombre || '',
        lote.id_lote,
        'A'
      );
      const insertBatchRes = await run('INSERT INTO BATCH (id_lote, correlativo) VALUES (?, ?);', [lote.id_lote, correlativoBatch]);
      batches = [{ id_batch: Number(insertBatchRes.lastInsertRowid), correlativo: correlativoBatch }];
    }

    const batch = batches[Math.floor(Math.random() * batches.length)];

    const recetas = await query("SELECT id_receta, nombre_receta, limite_minimo, limite_maximo FROM RECETA WHERE vigente_hasta IS NULL OR datetime(vigente_hasta) > datetime('now');");
    const tipo = Math.random();

    let idReceta = null;
    let angulo = 0;
    let estado = 'aprobado';
    let recetaUsada = null;

    if (tipo < 0.10 || recetas.length === 0) {
      estado = 'sin receta';
      angulo = parseFloat((11.0 + Math.random() * 4.0).toFixed(2));
      idReceta = null;
    } else {
      recetaUsada = recetas[Math.floor(Math.random() * recetas.length)];
      idReceta = recetaUsada.id_receta;

      if (tipo < 0.25) {
        estado = 'rechazado';
        if (Math.random() < 0.5) {
          angulo = parseFloat((recetaUsada.limite_minimo - 0.2 - Math.random() * 1.5).toFixed(2));
        } else {
          angulo = parseFloat((recetaUsada.limite_maximo + 0.2 + Math.random() * 1.5).toFixed(2));
        }
      } else {
        estado = 'aprobado';
        const min = recetaUsada.limite_minimo;
        const max = recetaUsada.limite_maximo;
        angulo = parseFloat((min + 0.1 + Math.random() * (max - min - 0.2)).toFixed(2));
      }
    }

    const nowIso = new Date().toISOString();
    const result = await run(`
      INSERT INTO INSPECCION (angulo, estado, id_lote, id_batch, id_receta, fecha_hora)
      VALUES (?, ?, ?, ?, ?, ?);
    `, [angulo, estado, lote.id_lote, batch.id_batch, idReceta, nowIso]);

    res.status(201).json({
      message: 'Inspección de prueba simulada exitosamente',
      service_token: SERVICE_TOKEN,
      inspeccion: {
        id_inspeccion: result.lastInsertRowid,
        angulo,
        estado,
        id_lote: lote.id_lote,
        id_usuario_lote: lote.id_usuario ?? null,
        lote_correlativo: lote.correlativo,
        id_batch: batch.id_batch,
        batch_correlativo: batch.correlativo,
        id_receta: idReceta,
        nombre_receta: recetaUsada?.nombre_receta || 'Sin Receta',
        limite_minimo: recetaUsada?.limite_minimo ?? null,
        limite_maximo: recetaUsada?.limite_maximo ?? null,
        fecha_hora: nowIso
      }
    });
  } catch (err) {
    console.error('[SIMULADOR] Error al disparar inspección simulada:', err);
    res.status(500).json({ error: 'Error en el simulador de inspecciones' });
  }
});
