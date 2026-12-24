import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, queryOne, run } from '../../config/db.js';
import { authenticateJWT, requireRole } from '../../shared/middlewares/auth.middleware.js';
import { validarRutChileno, formatearRutChileno } from '../../utils/rutValidator.js';
import { registrarAuditoria } from '../../shared/helpers/auditoriaHelper.js';

export const usuariosRouter = Router();

/**
 * GET /api/usuarios
 */
usuariosRouter.get('/', authenticateJWT, requireRole('Administrador'), async (_req, res) => {
  try {
    const usuarios = await query(`
      SELECT 
        u.id_usuario,
        u.id_rol,
        u.nombre_usuario,
        u.rut,
        u.apellido,
        u.habilitado,
        u.intentos_fallidos,
        r.nombre AS rol_nombre,
        (SELECT COUNT(*) FROM OBSERVACION o WHERE o.id_usuario = u.id_usuario) AS total_observaciones
      FROM USUARIO u
      JOIN ROL r ON u.id_rol = r.id_rol
      ORDER BY u.id_usuario ASC;
    `);

    const roles = await query('SELECT id_rol, nombre FROM ROL ORDER BY id_rol ASC;');

    res.json({ usuarios, roles });
  } catch (err) {
    console.error('[USUARIOS] Error al listar usuarios:', err);
    res.status(500).json({ error: 'Error al listar usuarios' });
  }
});

/**
 * GET /api/usuarios/bloqueados
 * Lista usuarios con cuenta bloqueada (habilitado = 0) para Supervisor y Administrador.
 */
usuariosRouter.get(
  '/bloqueados',
  authenticateJWT,
  requireRole('Supervisor', 'Administrador'),
  async (_req, res) => {
    try {
      const usuarios = await query(`
        SELECT 
          u.id_usuario,
          u.id_rol,
          u.nombre_usuario,
          u.rut,
          u.apellido,
          u.habilitado,
          u.intentos_fallidos,
          r.nombre AS rol_nombre
        FROM USUARIO u
        JOIN ROL r ON u.id_rol = r.id_rol
        WHERE u.habilitado = 0
        ORDER BY u.id_usuario ASC;
      `);

      res.json({ usuarios });
    } catch (err) {
      console.error('[USUARIOS] Error al listar usuarios bloqueados:', err);
      res.status(500).json({ error: 'Error al consultar usuarios bloqueados' });
    }
  }
);

/**
 * POST /api/usuarios
 */
usuariosRouter.post('/', authenticateJWT, requireRole('Administrador'), async (req, res) => {
  const { nombre_usuario, rut, apellido, password, id_rol } = req.body;

  if (!nombre_usuario || !rut || !apellido || !password || !id_rol) {
    res.status(400).json({ error: 'Todos los campos son obligatorios: nombre_usuario, rut, apellido, password, id_rol' });
    return;
  }

  if (!validarRutChileno(rut)) {
    res.status(400).json({ 
      error: 'El RUT ingresado no es válido según el algoritmo chileno de módulo 11 (ejemplo: 12.345.678-9)' 
    });
    return;
  }

  const rutFormateado = formatearRutChileno(rut);

  try {
    const userExist = await queryOne('SELECT id_usuario FROM USUARIO WHERE nombre_usuario = ?;', [nombre_usuario.trim()]);
    if (userExist) {
      res.status(400).json({ error: 'El nombre de usuario ya está registrado en el sistema' });
      return;
    }

    const rutExist = await queryOne('SELECT id_usuario FROM USUARIO WHERE rut = ?;', [rutFormateado]);
    if (rutExist) {
      res.status(400).json({ error: 'El RUT ya se encuentra registrado para otro usuario' });
      return;
    }

    const rol = await queryOne('SELECT id_rol FROM ROL WHERE id_rol = ?;', [Number(id_rol)]);
    if (!rol) {
      res.status(400).json({ error: 'El rol seleccionado no es válido' });
      return;
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);

    const result = await run(`
      INSERT INTO USUARIO (id_rol, nombre_usuario, rut, apellido, password_hash, habilitado, intentos_fallidos)
      VALUES (?, ?, ?, ?, ?, 1, 0);
    `, [Number(id_rol), nombre_usuario.trim().toLowerCase(), rutFormateado, apellido.trim(), passwordHash]);

    await registrarAuditoria(
      req.user?.id_usuario,
      'CREAR',
      'USUARIO',
      result.lastInsertRowid,
      `Creación de usuario "${nombre_usuario.trim().toLowerCase()}" (RUT ${rutFormateado}, rol ID ${Number(id_rol)})`
    );

    res.status(201).json({
      message: 'Usuario creado exitosamente',
      usuario: {
        id_usuario: result.lastInsertRowid,
        nombre_usuario: nombre_usuario.trim().toLowerCase(),
        rut: rutFormateado,
        apellido: apellido.trim(),
        id_rol: Number(id_rol),
        habilitado: 1
      }
    });
  } catch (err) {
    console.error('[USUARIOS] Error al crear usuario:', err);
    res.status(500).json({ error: 'Error al registrar usuario en la base de datos' });
  }
});

/**
 * PUT /api/usuarios/:id
 */
usuariosRouter.put('/:id', authenticateJWT, requireRole('Administrador'), async (req, res) => {
  const id = Number(req.params.id);
  const { id_rol, apellido, password, habilitado } = req.body;

  try {
    const usuario = await queryOne('SELECT id_usuario, nombre_usuario, habilitado FROM USUARIO WHERE id_usuario = ?;', [id]);
    if (!usuario) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    const updates = [];
    const params = [];
    const cambios = [];

    if (id_rol !== undefined) {
      updates.push('id_rol = ?');
      params.push(Number(id_rol));
      cambios.push(`rol=${Number(id_rol)}`);
    }
    if (apellido !== undefined) {
      updates.push('apellido = ?');
      params.push(apellido.trim());
      cambios.push(`apellido="${apellido.trim()}"`);
    }
    if (habilitado !== undefined) {
      updates.push('habilitado = ?');
      params.push(habilitado ? 1 : 0);
      cambios.push(`habilitado=${habilitado ? 1 : 0}`);
      if (habilitado) {
        updates.push('intentos_fallidos = 0');
      }
    }
    if (password && password.trim().length > 0) {
      const salt = bcrypt.genSaltSync(10);
      updates.push('password_hash = ?');
      params.push(bcrypt.hashSync(password, salt));
      cambios.push('password=actualizada');
    }

    if (updates.length === 0) {
      res.status(400).json({ error: 'No se enviaron campos para actualizar' });
      return;
    }

    params.push(id);
    await run(`UPDATE USUARIO SET ${updates.join(', ')} WHERE id_usuario = ?;`, params);

    const accionAuditoria = habilitado !== undefined && !habilitado && usuario.habilitado === 1 ? 'DESHABILITAR' : 'EDITAR';
    await registrarAuditoria(
      req.user?.id_usuario,
      accionAuditoria,
      'USUARIO',
      id,
      `Actualización de usuario "${usuario.nombre_usuario}" (${cambios.join(', ')})`
    );

    res.json({ message: 'Usuario actualizado exitosamente' });
  } catch (err) {
    console.error('[USUARIOS] Error al actualizar usuario:', err);
    res.status(500).json({ error: 'Error al actualizar usuario' });
  }
});

/**
 * PUT /api/usuarios/:id/toggle-estado
 * Permite desbloquear o alternar estado a Administrador y Supervisor.
 */
usuariosRouter.put('/:id/toggle-estado', authenticateJWT, requireRole('Administrador', 'Supervisor'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID de usuario inválido' });
    return;
  }

  const rawMotivo = typeof req.body?.motivo === 'string' ? req.body.motivo.trim().slice(0, 300) : '';

  try {
    const usuario = await queryOne(`
      SELECT u.id_usuario, u.nombre_usuario, u.habilitado, r.nombre AS rol_nombre
      FROM USUARIO u
      JOIN ROL r ON u.id_rol = r.id_rol
      WHERE u.id_usuario = ?;
    `, [id]);

    if (!usuario) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    if (req.user?.rol === 'Supervisor' && usuario.habilitado === 1 && usuario.rol_nombre === 'Administrador') {
      res.status(403).json({ error: 'Un Supervisor no puede inhabilitar cuentas de Administrador' });
      return;
    }

    const nuevoEstado = usuario.habilitado === 1 ? 0 : 1;
    if (nuevoEstado === 0 && !rawMotivo) {
      res.status(400).json({ error: 'El motivo de deshabilitación es obligatorio.' });
      return;
    }

    await run('UPDATE USUARIO SET habilitado = ?, intentos_fallidos = 0 WHERE id_usuario = ?;', [nuevoEstado, id]);

    const detalleBase = `Usuario '${usuario.nombre_usuario}' ${nuevoEstado === 1 ? 'habilitado/desbloqueado' : 'deshabilitado'} por ${req.user?.rol || 'Sistema'}`;
    const detallesAuditoria = rawMotivo ? `${detalleBase}. Motivo: ${rawMotivo}` : detalleBase;

    await registrarAuditoria(
      req.user?.id_usuario,
      nuevoEstado === 0 ? 'DESHABILITAR' : 'EDITAR',
      'USUARIO',
      id,
      detallesAuditoria
    );

    res.json({ 
      message: `Usuario ${nuevoEstado === 1 ? 'habilitado' : 'inhabilitado'} exitosamente`,
      habilitado: nuevoEstado 
    });
  } catch (err) {
    res.status(500).json({ error: 'Error al cambiar estado del usuario' });
  }
});
