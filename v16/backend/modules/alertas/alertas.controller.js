import { Router } from 'express';
import { queryOne } from '../../config/db.js';
import { authenticateJWT, requireRole } from '../../shared/middlewares/auth.middleware.js';

export const alertasRouter = Router();

/**
 * GET /api/alertas/rechazos
 * Cuenta las inspecciones rechazadas en el último lote registrado
 * y la cantidad total de usuarios bloqueados (habilitado = 0).
 * Protegido para Supervisor y Administrador.
 */
alertasRouter.get(
  '/rechazos',
  authenticateJWT,
  requireRole('Supervisor', 'Administrador'),
  async (_req, res) => {
    try {
      const [ultimoLote, bloqueosRes] = await Promise.all([
        queryOne(`
          SELECT id_lote, correlativo
          FROM LOTE
          ORDER BY id_lote DESC
          LIMIT 1;
        `),
        queryOne(`
          SELECT COUNT(*) AS total_bloqueos
          FROM USUARIO
          WHERE habilitado = 0;
        `),
      ]);

      const totalBloqueos = Number(bloqueosRes?.total_bloqueos || 0);
      let totalRechazos = 0;
      let ultimoLoteCorrelativo = null;

      if (ultimoLote) {
        const conteoRes = await queryOne(
          `
          SELECT COUNT(*) AS total_rechazos
          FROM INSPECCION
          WHERE id_lote = ? AND estado = 'rechazado';
          `,
          [ultimoLote.id_lote]
        );
        totalRechazos = Number(conteoRes?.total_rechazos || 0);
        if (totalRechazos > 0) {
          ultimoLoteCorrelativo = ultimoLote.correlativo;
        }
      }

      let mensaje = 'Sin rechazos ni bloqueos recientes';
      if (totalRechazos > 0 && totalBloqueos > 0) {
        mensaje = `${totalRechazos} ${totalRechazos === 1 ? 'rechazo' : 'rechazos'}, ${totalBloqueos} ${totalBloqueos === 1 ? 'bloqueo' : 'bloqueos'}`;
      } else if (totalRechazos > 0) {
        mensaje =
          totalRechazos === 1
            ? '1 inspección rechazada en el último lote'
            : `${totalRechazos} inspecciones rechazadas en el último lote`;
      } else if (totalBloqueos > 0) {
        mensaje =
          totalBloqueos === 1
            ? '1 usuario bloqueado por seguridad'
            : `${totalBloqueos} usuarios bloqueados por seguridad`;
      }

      return res.json({
        total_rechazos: totalRechazos,
        total_bloqueos: totalBloqueos,
        ultimo_lote: ultimoLoteCorrelativo,
        mensaje,
      });
    } catch (err) {
      console.error('[ALERTAS] Error al consultar alertas de rechazos y bloqueos:', err);
      return res.status(500).json({ error: 'Error al consultar alertas del sistema' });
    }
  }
);
