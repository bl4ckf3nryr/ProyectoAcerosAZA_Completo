import { Router } from 'express';
import { query, batch } from '../../config/db.js';
import { authenticateJWT, requireRole } from '../../shared/middlewares/auth.middleware.js';

export const configRouter = Router();

export const DEFAULT_SECURITY_CONFIG = {
  MAX_LOGIN_ATTEMPTS: 3,
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000, // 900000 ms (15 minutos)
  RATE_LIMIT_MAX_REQ: 5,
};

let cachedConfig = null;
const configListeners = new Set();

export function onSecurityConfigChange(listener) {
  configListeners.add(listener);
  return () => configListeners.delete(listener);
}

function parsePositiveInt(rawVal, fallback) {
  const num = Number(rawVal);
  if (Number.isInteger(num) && num > 0) {
    return num;
  }
  return fallback;
}

/**
 * Obtiene la configuración de seguridad vigente desde CONFIGURACION (con caché en memoria).
 */
export async function getSeguridadConfig() {
  if (cachedConfig) {
    return { ...cachedConfig };
  }

  try {
    const rows = await query(
      `SELECT clave, valor FROM CONFIGURACION WHERE clave IN ('MAX_LOGIN_ATTEMPTS', 'RATE_LIMIT_WINDOW_MS', 'RATE_LIMIT_MAX_REQ');`
    );

    const map = new Map(rows.map((r) => [r.clave, r.valor]));
    const resolved = {
      MAX_LOGIN_ATTEMPTS: parsePositiveInt(
        map.get('MAX_LOGIN_ATTEMPTS'),
        DEFAULT_SECURITY_CONFIG.MAX_LOGIN_ATTEMPTS
      ),
      RATE_LIMIT_WINDOW_MS: parsePositiveInt(
        map.get('RATE_LIMIT_WINDOW_MS'),
        DEFAULT_SECURITY_CONFIG.RATE_LIMIT_WINDOW_MS
      ),
      RATE_LIMIT_MAX_REQ: parsePositiveInt(
        map.get('RATE_LIMIT_MAX_REQ'),
        DEFAULT_SECURITY_CONFIG.RATE_LIMIT_MAX_REQ
      ),
    };

    cachedConfig = resolved;
    return { ...resolved };
  } catch (err) {
    console.error('[CONFIG] Error al leer CONFIGURACION, usando valores predeterminados:', err);
    return { ...DEFAULT_SECURITY_CONFIG };
  }
}

/**
 * GET /api/config/seguridad
 * Retorna parámetros de seguridad configurables (solo Administrador).
 */
configRouter.get('/seguridad', authenticateJWT, requireRole('Administrador'), async (_req, res) => {
  try {
    cachedConfig = null;
    const config = await getSeguridadConfig();
    res.json(config);
  } catch (err) {
    console.error('[CONFIG] Error en GET /api/config/seguridad:', err);
    res.status(500).json({ error: 'Error al consultar la configuración de seguridad' });
  }
});

/**
 * PUT /api/config/seguridad
 * Actualiza MAX_LOGIN_ATTEMPTS, RATE_LIMIT_WINDOW_MS y RATE_LIMIT_MAX_REQ en CONFIGURACION.
 */
configRouter.put('/seguridad', authenticateJWT, requireRole('Administrador'), async (req, res) => {
  const { MAX_LOGIN_ATTEMPTS, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_REQ } = req.body;

  const maxAttempts = Number(MAX_LOGIN_ATTEMPTS);
  const windowMs = Number(RATE_LIMIT_WINDOW_MS);
  const maxReq = Number(RATE_LIMIT_MAX_REQ);

  if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
    return res.status(400).json({
      error: 'MAX_LOGIN_ATTEMPTS debe ser un número entero positivo mayor a 0.',
    });
  }
  if (!Number.isInteger(windowMs) || windowMs <= 0) {
    return res.status(400).json({
      error: 'RATE_LIMIT_WINDOW_MS debe ser un número entero positivo mayor a 0 (en milisegundos).',
    });
  }
  if (!Number.isInteger(maxReq) || maxReq <= 0) {
    return res.status(400).json({
      error: 'RATE_LIMIT_MAX_REQ debe ser un número entero positivo mayor a 0.',
    });
  }

  try {
    const entries = [
      [
        'MAX_LOGIN_ATTEMPTS',
        String(maxAttempts),
        'Máximo de intentos fallidos antes de bloquear la cuenta',
      ],
      [
        'RATE_LIMIT_WINDOW_MS',
        String(windowMs),
        'Ventana de tiempo del limitador de tasa en milisegundos',
      ],
      [
        'RATE_LIMIT_MAX_REQ',
        String(maxReq),
        'Máximo de solicitudes por IP permitidas en la ventana de tiempo',
      ],
    ];

    const nowIso = new Date().toISOString();
    await batch(
      entries.map(([clave, valor, descripcion]) => ({
        sql: `
          INSERT INTO CONFIGURACION (clave, valor, descripcion, actualizado_en)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(clave) DO UPDATE SET
            valor = excluded.valor,
            actualizado_en = excluded.actualizado_en;
        `,
        args: [clave, valor, descripcion, nowIso],
      })),
      'write'
    );

    const updated = {
      MAX_LOGIN_ATTEMPTS: maxAttempts,
      RATE_LIMIT_WINDOW_MS: windowMs,
      RATE_LIMIT_MAX_REQ: maxReq,
    };
    cachedConfig = updated;

    for (const listener of configListeners) {
      try {
        listener(updated);
      } catch (listenerErr) {
        console.warn('[CONFIG] Error notificando cambio de configuración:', listenerErr);
      }
    }

    console.log(
      `[CONFIG] Seguridad actualizada por "${req.user?.nombre_usuario || 'admin'}":`,
      updated
    );

    return res.json({
      message: 'Configuración de seguridad actualizada correctamente',
      ...updated,
    });
  } catch (err) {
    console.error('[CONFIG] Error en PUT /api/config/seguridad:', err);
    return res.status(500).json({ error: 'Error al guardar la configuración de seguridad' });
  }
});
