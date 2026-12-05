import { Router } from 'express';
import { queryOne } from '../../config/db.js';
import { authenticateJWT, requireRole } from '../../shared/middlewares/auth.middleware.js';

export const alertasRouter = Router();

/**
 * GET /api/alertas/rechazos
 * Cuenta las inspecciones rechazadas en el último lote registrado.
 * Protegido para Supervisor y Administrador.
 */
alertasRouter.get(
  '/rechazos',
  authenticateJWT,
  requireRole('Supervisor', 'Administrador'),
  async (_req, res) => {
    try {
      const ultimoLote = await queryOne(`
        SELECT id_lote, correlativo
        FROM LOTE
        ORDER BY id_lote DESC
        LIMIT 1;
      `);

      if (!ultimoLote) {
        return res.json({
          total_rechazos: 0,
          ultimo_lote: null,
          mensaje: 'Sin rechazos recientes',
        });
      }

      const conteoRes = await queryOne(
        `
        SELECT COUNT(*) AS total_rechazos
        FROM INSPECCION
        WHERE id_lote = ? AND estado = 'rechazado';
        `,
        [ultimoLote.id_lote]
      );

      const totalRechazos = Number(conteoRes?.total_rechazos || 0);

      if (totalRechazos === 0) {
        return res.json({
          total_rechazos: 0,
          ultimo_lote: null,
          mensaje: 'Sin rechazos recientes',
        });
      }

      const mensaje =
        totalRechazos === 1
          ? '1 inspección rechazada en el último lote'
          : `${totalRechazos} inspecciones rechazadas en el último lote`;

      return res.json({
        total_rechazos: totalRechazos,
        ultimo_lote: ultimoLote.correlativo,
        mensaje,
      });
    } catch (err) {
      console.error('[ALERTAS] Error al consultar rechazos del último lote:', err);
      return res.status(500).json({ error: 'Error al consultar alertas de rechazos' });
    }
  }
);
