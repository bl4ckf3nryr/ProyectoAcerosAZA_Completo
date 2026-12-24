import { Router } from 'express';
import multer from 'multer';
import { query, batch } from '../../config/db.js';
import { authenticateJWT, requireRole } from '../../shared/middlewares/auth.middleware.js';
import { registrarAuditoria } from '../../shared/helpers/auditoriaHelper.js';

export const importarRouter = Router();

const EXPECTED_COLUMNS = ['angulo', 'id_lote', 'id_batch', 'id_receta', 'fecha_hora'];
const MAX_ROWS = 10000;
const BATCH_CHUNK_SIZE = 500;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const fileName = (file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const validExt = fileName.endsWith('.csv');
    const validMime = [
      'text/csv',
      'application/csv',
      'application/vnd.ms-excel',
      'text/plain',
      'application/octet-stream',
    ].includes(mime);

    if (!validExt && !validMime) {
      return cb(new Error('Solo se aceptan archivos con extensión .csv'));
    }
    if (!validExt) {
      return cb(new Error('El archivo debe tener extensión .csv'));
    }
    return cb(null, true);
  },
});

const uploadCsvMiddleware = (req, res, next) => {
  const handler = upload.fields([
    { name: 'archivo', maxCount: 1 },
    { name: 'file', maxCount: 1 },
  ]);

  handler(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'El archivo CSV supera el tamaño máximo permitido de 5 MB.' });
        }
        return res.status(400).json({ error: `Error al recibir el archivo: ${err.message}` });
      }
      return res.status(400).json({ error: err.message || 'Archivo CSV inválido.' });
    }
    return next();
  });
};

/**
 * Parsea contenido CSV (RFC 4180) en memoria sin dependencias externas.
 * Soporta comillas dobles escapadas ("") y saltos CRLF / LF.
 */
function parseCsvContent(rawText) {
  const cleanText = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let currentRow = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  // Filtrar líneas completamente vacías al final o intermedias
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

/**
 * GET /api/importar/plantilla
 * Genera y descarga la plantilla CSV oficial con columnas exactas y 1 fila de ejemplo.
 */
importarRouter.get('/plantilla', (_req, res) => {
  const headers = EXPECTED_COLUMNS.join(',');
  const ejemplo = '13.25,1,1,1,2026-10-12T10:30:00Z';
  const csvContent = `${headers}\r\n${ejemplo}\r\n`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="plantilla_inspecciones.csv"');
  res.status(200).send(Buffer.from(csvContent, 'utf8'));
});

/**
 * POST /api/importar/inspecciones
 * Carga masiva de inspecciones desde archivo CSV en memoria (solo Administrador).
 */
importarRouter.post(
  '/inspecciones',
  authenticateJWT,
  requireRole('Administrador'),
  uploadCsvMiddleware,
  async (req, res) => {
    try {
      const uploadedFile = req.files?.archivo?.[0] || req.files?.file?.[0];
      if (!uploadedFile) {
        return res.status(400).json({
          error: 'Debe adjuntar un archivo CSV válido en el campo "archivo".',
        });
      }

      const csvText = uploadedFile.buffer.toString('utf8');
      const parsedRows = parseCsvContent(csvText);

      if (parsedRows.length === 0) {
        return res.status(400).json({
          error: 'El archivo CSV está vacío.',
        });
      }

      const headerRow = parsedRows[0].map((col) => col.trim());
      const headersMatch =
        headerRow.length === EXPECTED_COLUMNS.length &&
        EXPECTED_COLUMNS.every((expected, idx) => headerRow[idx] === expected);

      if (!headersMatch) {
        return res.status(400).json({
          error: `Columnas inválidas. El archivo debe contener exactamente las columnas: ${EXPECTED_COLUMNS.join(', ')}. Recibido: ${headerRow.join(', ')}`,
          insertados: 0,
          errores: 0,
          detalles: [],
        });
      }

      const dataRows = parsedRows.slice(1);
      if (dataRows.length === 0) {
        return res.status(400).json({
          error: 'El archivo CSV contiene solo encabezados y ninguna fila de datos.',
          insertados: 0,
          errores: 0,
          detalles: [],
        });
      }

      if (dataRows.length > MAX_ROWS) {
        return res.status(400).json({
          error: `El archivo supera el límite máximo permitido de ${MAX_ROWS.toLocaleString('es-CL')} filas (recibidas: ${dataRows.length.toLocaleString('es-CL')}).`,
          insertados: 0,
          errores: 0,
          detalles: [],
        });
      }

      // Cargar catálogos de referencia en memoria para validar sin consultas N+1
      const [lotesRows, batchesRows, recetasRows] = await Promise.all([
        query('SELECT id_lote FROM LOTE;'),
        query('SELECT id_batch, id_lote FROM BATCH;'),
        query('SELECT id_receta, limite_minimo, limite_maximo FROM RECETA;'),
      ]);

      const lotesSet = new Set(lotesRows.map((l) => Number(l.id_lote)));
      const batchesMap = new Map(batchesRows.map((b) => [Number(b.id_batch), Number(b.id_lote)]));
      const recetasMap = new Map(
        recetasRows.map((r) => [
          Number(r.id_receta),
          {
            id_receta: Number(r.id_receta),
            limite_minimo: Number(r.limite_minimo),
            limite_maximo: Number(r.limite_maximo),
          },
        ])
      );

      const insertSql = `
        INSERT INTO INSPECCION (angulo, estado, id_lote, id_batch, id_receta, fecha_hora)
        VALUES (?, ?, ?, ?, ?, ?);
      `;

      const validStatements = [];
      const detallesErrores = [];

      for (let i = 0; i < dataRows.length; i++) {
        const filaNumero = i + 2; // Fila 1 corresponde al encabezado
        const row = dataRows[i];

        if (row.length !== EXPECTED_COLUMNS.length) {
          detallesErrores.push({
            fila: filaNumero,
            motivo: `Cantidad de columnas incorrecta (esperadas ${EXPECTED_COLUMNS.length}, encontradas ${row.length}).`,
          });
          continue;
        }

        const [rawAngulo, rawLote, rawBatch, rawReceta, rawFecha] = row;

        // 1. Validar ángulo numérico
        if (rawAngulo === '') {
          detallesErrores.push({ fila: filaNumero, motivo: 'El campo "angulo" es obligatorio.' });
          continue;
        }
        const angulo = Number(rawAngulo.replace(',', '.'));
        if (!Number.isFinite(angulo)) {
          detallesErrores.push({
            fila: filaNumero,
            motivo: `El valor de "angulo" ("${rawAngulo}") no es un número válido.`,
          });
          continue;
        }

        // 2. Validar existencia de Lote
        const idLote = Number(rawLote);
        if (!Number.isInteger(idLote) || idLote <= 0 || !lotesSet.has(idLote)) {
          detallesErrores.push({
            fila: filaNumero,
            motivo: `El lote con id_lote="${rawLote}" no existe en la base de datos.`,
          });
          continue;
        }

        // 3. Validar existencia de Batch y pertenencia al Lote
        const idBatch = Number(rawBatch);
        if (!Number.isInteger(idBatch) || idBatch <= 0 || !batchesMap.has(idBatch)) {
          detallesErrores.push({
            fila: filaNumero,
            motivo: `El batch con id_batch="${rawBatch}" no existe en la base de datos.`,
          });
          continue;
        }
        if (batchesMap.get(idBatch) !== idLote) {
          detallesErrores.push({
            fila: filaNumero,
            motivo: `El batch id_batch=${idBatch} no pertenece al lote id_lote=${idLote}.`,
          });
          continue;
        }

        // 4. Validar fecha_hora válida
        if (!rawFecha) {
          detallesErrores.push({ fila: filaNumero, motivo: 'El campo "fecha_hora" es obligatorio.' });
          continue;
        }
        const parsedDate = new Date(rawFecha);
        if (Number.isNaN(parsedDate.getTime())) {
          detallesErrores.push({
            fila: filaNumero,
            motivo: `La fecha "${rawFecha}" no tiene un formato válido (use ISO 8601, ej. 2026-10-12T10:30:00Z).`,
          });
          continue;
        }
        const fechaIso = parsedDate.toISOString();

        // 5. Validar receta y calcular estado (misma lógica del simulador)
        let idRecetaToStore = null;
        let estado = 'sin receta';

        const trimmedReceta = (rawReceta || '').trim();
        if (trimmedReceta !== '' && trimmedReceta.toLowerCase() !== 'null' && trimmedReceta !== '0') {
          const idReceta = Number(trimmedReceta);
          if (!Number.isInteger(idReceta) || idReceta <= 0 || !recetasMap.has(idReceta)) {
            detallesErrores.push({
              fila: filaNumero,
              motivo: `La receta con id_receta="${rawReceta}" no existe en el sistema.`,
            });
            continue;
          }

          const receta = recetasMap.get(idReceta);
          idRecetaToStore = receta.id_receta;
          estado =
            angulo >= receta.limite_minimo && angulo <= receta.limite_maximo
              ? 'aprobado'
              : 'rechazado';
        }

        validStatements.push({
          sql: insertSql,
          args: [
            Number(angulo.toFixed(2)),
            estado,
            idLote,
            idBatch,
            idRecetaToStore,
            fechaIso,
          ],
        });
      }

      // Insertar en bloques de 500 filas en Turso/LibSQL usando batch()
      for (let idx = 0; idx < validStatements.length; idx += BATCH_CHUNK_SIZE) {
        const chunk = validStatements.slice(idx, idx + BATCH_CHUNK_SIZE);
        await batch(chunk, 'write');
      }

      if (validStatements.length > 0) {
        await registrarAuditoria(
          req.user?.id_usuario ?? null,
          'CREAR',
          'INSPECCION',
          null,
          `Importación masiva CSV (${uploadedFile.originalname}): ${validStatements.length} inspecciones insertadas, ${detallesErrores.length} filas con error.`
        );
      }

      return res.status(200).json({
        insertados: validStatements.length,
        errores: detallesErrores.length,
        detalles: detallesErrores,
      });
    } catch (err) {
      console.error('[IMPORTAR] Error al procesar importación masiva CSV:', err);
      return res.status(500).json({
        error: 'Error interno al procesar la importación masiva de inspecciones.',
      });
    }
  }
);
