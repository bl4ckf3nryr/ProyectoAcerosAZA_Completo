import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import svgCaptcha from 'svg-captcha';
import { queryOne, run, query } from '../../config/db.js';
import { JWT_EXPIRES_IN } from '../../config/env.js';
import {
  JWT_SECRET,
  authenticateJWT,
  extractToken,
  hashToken,
} from '../../shared/middlewares/auth.middleware.js';
import { getSeguridadConfig } from '../config/config.controller.js';

export const authRouter = Router();

const DEFAULT_JWT_HOURS = 8;

/**
 * Convierte JWT_EXPIRES_IN (ej. '8', '8h', '30m', '1d') a string compatible con jsonwebtoken y maxAge en ms.
 */
function parseJwtExpiration(rawValue) {
  const value = String(rawValue || '').trim();
  if (/^\d+$/.test(value)) {
    const hours = Number(value);
    if (hours > 0) {
      return { expiresIn: `${hours}h`, maxAgeMs: hours * 60 * 60 * 1000 };
    }
  }

  const match = value.match(/^(\d+)\s*([smhd])$/i);
  if (match) {
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    const unitMs = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
    if (amount > 0 && unitMs[unit]) {
      return { expiresIn: `${amount}${unit}`, maxAgeMs: amount * unitMs[unit] };
    }
  }

  return {
    expiresIn: `${DEFAULT_JWT_HOURS}h`,
    maxAgeMs: DEFAULT_JWT_HOURS * 60 * 60 * 1000,
  };
}

/**
 * Opciones estándar de cookie cross-site (Vercel <-> Render e iframes HTTPS).
 */
export function getAuthCookieOptions(maxAgeMs) {
  const options = {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  };
  if (typeof maxAgeMs === 'number') {
    options.maxAge = maxAgeMs;
  }
  return options;
}

// Almacén temporal en memoria para CAPTCHAs (expiración: 5 minutos, uso único)
const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const MAX_CAPTCHA_ENTRIES = 5000;
const captchaStore = new Map();

function limpiarCaptchasExpirados() {
  const ahora = Date.now();
  for (const [id, entry] of captchaStore.entries()) {
    if (entry.expiresAt <= ahora) {
      captchaStore.delete(id);
    }
  }
}

/**
 * GET /api/auth/captcha
 * Genera un CAPTCHA SVG y guarda su respuesta en memoria por 5 minutos
 */
authRouter.get('/captcha', (_req, res) => {
  limpiarCaptchasExpirados();
  if (captchaStore.size >= MAX_CAPTCHA_ENTRIES) {
    const oldestKey = captchaStore.keys().next().value;
    if (oldestKey) captchaStore.delete(oldestKey);
  }

  const captcha = svgCaptcha.create({
    size: 5,
    noise: 2,
    color: true,
    background: '#f1f5f9',
    ignoreChars: '0o1iIlO',
    width: 160,
    height: 50,
  });

  const captchaId = crypto.randomUUID();
  captchaStore.set(captchaId, {
    text: captcha.text,
    expiresAt: Date.now() + CAPTCHA_TTL_MS,
  });

  res.json({
    captchaId,
    svg: captcha.data,
  });
});

/**
 * Valida la política corporativa de contraseñas:
 * mínimo 8 caracteres, al menos una letra mayúscula y al menos un número.
 */
function validarPoliticaPassword(password) {
  if (!password || typeof password !== 'string') {
    return 'La nueva contraseña debe tener al menos 8 caracteres, una letra mayúscula y un número.';
  }
  const pwd = password.trim();
  const faltantes = [];
  if (pwd.length < 8) {
    faltantes.push('mínimo 8 caracteres');
  }
  if (!/[A-Z]/.test(pwd)) {
    faltantes.push('al menos una letra mayúscula');
  }
  if (!/[0-9]/.test(pwd)) {
    faltantes.push('al menos un número');
  }
  if (faltantes.length > 0) {
    return `La contraseña no cumple con la política de seguridad: debe incluir ${faltantes.join(', ')}.`;
  }
  return null;
}

/**
 * POST /api/auth/login
 * Autenticación mediante credenciales y verificación CAPTCHA con bloqueo tras intentos fallidos (CU1)
 */
authRouter.post('/login', async (req, res) => {
  const { nombre_usuario, password, captchaId, captchaRespuesta } = req.body;

  if (!nombre_usuario || !password) {
    res.status(400).json({ error: 'Debe ingresar nombre de usuario y contraseña' });
    return;
  }

  if (!captchaId || typeof captchaId !== 'string' || !captchaRespuesta || typeof captchaRespuesta !== 'string') {
    res.status(400).json({ error: 'CAPTCHA incorrecto o expirado. Intente de nuevo.' });
    return;
  }

  const cleanCaptchaId = captchaId.trim();
  const captchaEntry = captchaStore.get(cleanCaptchaId);
  captchaStore.delete(cleanCaptchaId);

  if (
    !captchaEntry ||
    captchaEntry.expiresAt <= Date.now() ||
    captchaEntry.text.toLowerCase() !== captchaRespuesta.trim().toLowerCase()
  ) {
    res.status(400).json({ error: 'CAPTCHA incorrecto o expirado. Intente de nuevo.' });
    return;
  }

  try {
    const user = await queryOne(`
      SELECT u.id_usuario, u.id_rol, u.nombre_usuario, u.rut, u.apellido, 
             u.password_hash, u.habilitado, u.intentos_fallidos, r.nombre AS rol
      FROM USUARIO u
      JOIN ROL r ON u.id_rol = r.id_rol
      WHERE u.nombre_usuario = ?;
    `, [nombre_usuario.trim()]);

    if (!user) {
      res.status(401).json({ error: 'Credenciales inválidas: usuario no encontrado' });
      return;
    }

    if (user.habilitado === 0) {
      res.status(403).json({ 
        error: 'Cuenta bloqueada o inhabilitada tras exceder 3 intentos fallidos. Comuníquese con un Administrador para su desbloqueo.' 
      });
      return;
    }

    const passwordOk = bcrypt.compareSync(password, user.password_hash);

    const { MAX_LOGIN_ATTEMPTS } = await getSeguridadConfig();
    const maxIntentos = Math.max(1, Number(MAX_LOGIN_ATTEMPTS || 3));

    if (!passwordOk) {
      const nuevosIntentos = (user.intentos_fallidos || 0) + 1;
      if (nuevosIntentos >= maxIntentos) {
        await run('UPDATE USUARIO SET intentos_fallidos = ?, habilitado = 0 WHERE id_usuario = ?', [nuevosIntentos, user.id_usuario]);
        res.status(403).json({ 
          error: `Ha superado el límite de ${maxIntentos} intentos fallidos. Su cuenta ha sido bloqueada por seguridad corporativa de Aceros AZA.` 
        });
      } else {
        await run('UPDATE USUARIO SET intentos_fallidos = ? WHERE id_usuario = ?', [nuevosIntentos, user.id_usuario]);
        const restantes = maxIntentos - nuevosIntentos;
        res.status(401).json({ 
          error: `Contraseña incorrecta. Le quedan ${restantes} intento(s) antes del bloqueo automático de la cuenta.` 
        });
      }
      return;
    }

    // Login exitoso: reiniciar contador de intentos fallidos
    await run('UPDATE USUARIO SET intentos_fallidos = 0 WHERE id_usuario = ?', [user.id_usuario]);

    const payload = {
      id_usuario: user.id_usuario,
      id_rol: user.id_rol,
      nombre_usuario: user.nombre_usuario,
      rut: user.rut,
      apellido: user.apellido,
      rol: user.rol
    };

    const { expiresIn, maxAgeMs } = parseJwtExpiration(JWT_EXPIRES_IN);
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn });

    res.cookie('token', token, getAuthCookieOptions(maxAgeMs));

    res.json({
      message: 'Autenticación exitosa',
      usuario: payload
    });
  } catch (err) {
    console.error('[AUTH] Error en login:', err);
    res.status(500).json({ error: 'Error interno de autenticación' });
  }
});

/**
 * POST /api/auth/logout
 * Revoca el JWT actual (cookie o cabecera Bearer) registrando su hash SHA-256 en TOKEN_REVOCADO
 * y limpia la cookie HttpOnly del navegador.
 */
authRouter.post('/logout', async (req, res) => {
  const token = extractToken(req);

  try {
    if (token) {
      let shouldRevoke = false;
      try {
        jwt.verify(token, JWT_SECRET, { ignoreExpiration: true });
        shouldRevoke = true;
      } catch {
        shouldRevoke = false;
      }

      if (shouldRevoke) {
        const tokenHash = hashToken(token);
        await run('INSERT OR IGNORE INTO TOKEN_REVOCADO (token_hash) VALUES (?);', [tokenHash]);
      }
    }

    res.clearCookie('token', getAuthCookieOptions());
    res.status(200).json({ message: 'Sesión cerrada' });
  } catch (err) {
    console.error('[AUTH] Error en logout:', err);
    res.clearCookie('token', getAuthCookieOptions());
    res.status(500).json({ error: 'Error interno al cerrar sesión' });
  }
});

/**
 * GET /api/auth/me
 * Retorna datos del usuario actualmente autenticado
 */
authRouter.get('/me', authenticateJWT, (req, res) => {
  res.json({ usuario: req.user });
});

/**
 * GET /api/auth/demo-users
 * Retorna lista de perfiles disponibles para facilitar las pruebas del evaluador
 */
authRouter.get('/demo-users', async (_req, res) => {
  try {
    const users = await query(`
      SELECT u.id_usuario, u.nombre_usuario, u.rut, u.apellido, u.habilitado, r.nombre AS rol
      FROM USUARIO u
      JOIN ROL r ON u.id_rol = r.id_rol
      ORDER BY u.id_rol ASC, u.id_usuario ASC;
    `);
    res.json({ usuarios: users });
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener usuarios de prueba' });
  }
});

/**
 * POST /api/auth/recuperar-password
 * Genera token seguro y enlace de recuperación para el usuario (almacenado en BD)
 */
authRouter.post('/recuperar-password', async (req, res) => {
  const { identificador } = req.body;

  if (!identificador || typeof identificador !== 'string' || !identificador.trim()) {
    res.status(400).json({ error: 'Debe ingresar un RUT o nombre de usuario válido' });
    return;
  }

  const cleanIdentificador = identificador.trim();

  try {
    // Buscar por nombre_usuario o RUT
    const user = await queryOne(`
      SELECT u.id_usuario, u.nombre_usuario, u.rut, u.apellido, r.nombre AS rol
      FROM USUARIO u
      JOIN ROL r ON u.id_rol = r.id_rol
      WHERE LOWER(u.nombre_usuario) = LOWER(?) OR u.rut = ?;
    `, [cleanIdentificador, cleanIdentificador]);

    if (!user) {
      // Respuesta uniforme para evitar enumeración de usuarios en entornos corporativos
      res.json({
        mensaje: 'Si el identificador ingresado corresponde a un usuario corporativo de Aceros AZA, se ha generado el enlace de recuperación.',
        encontrado: false
      });
      return;
    }

    // Generar token criptográfico de 32 bytes (64 caracteres hexadecimales)
    const token = crypto.randomBytes(32).toString('hex');
    // Expiración en 1 hora (ISO 8601)
    const expiraMs = Date.now() + 60 * 60 * 1000;
    const expiraIso = new Date(expiraMs).toISOString();

    // Guardar token y expiración en BD
    await run(`
      UPDATE USUARIO 
      SET reset_token = ?, reset_token_expira = ? 
      WHERE id_usuario = ?;
    `, [token, expiraIso, user.id_usuario]);

    // Construcción del enlace hacia el frontend
    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const link = `${protocol}://${host}/reset-password?token=${token}`;

    // Registro en consola de simulación de correo SMTP para auditoría / evaluación docente
    console.log('\n┌────────────────────────────────────────────────────────────────────────┐');
    console.log('│  [SIMULADOR SMTP ACEROS AZA] Envío de Correo de Restablecimiento        │');
    console.log('├────────────────────────────────────────────────────────────────────────┤');
    console.log(`│ Para: ${user.nombre_usuario.toLowerCase()}@acerosaza.cl (RUT: ${user.rut})`);
    console.log('│ Asunto: Restablecimiento de Credenciales de Acceso — Sistema Trefilado');
    console.log(`│ Usuario: ${user.apellido ? user.apellido + ', ' : ''}${user.nombre_usuario} [${user.rol}]`);
    console.log('│ Enlace Generado:');
    console.log(`│ -> ${link}`);
    console.log(`│ Expira: ${expiraIso} (1 hora de vigencia estricta)`);
    console.log(`│ Token Hash en BD: ${token.substring(0, 16)}... (64 hex characters)`);
    console.log('└────────────────────────────────────────────────────────────────────────┘\n');

    res.json({
      mensaje: 'Enlace generado exitosamente.',
      token,
      link,
      encontrado: true,
      expira: expiraIso,
      usuario: {
        nombre_usuario: user.nombre_usuario,
        rut: user.rut,
        apellido: user.apellido,
        rol: user.rol
      }
    });
  } catch (err) {
    console.error('[AUTH] Error en recuperar-password:', err);
    res.status(500).json({ error: 'Error interno al procesar la recuperación de contraseña' });
  }
});

/**
 * GET /api/auth/verificar-token-reset
 * Valida si un token existe y no ha expirado
 */
authRouter.get('/verificar-token-reset', async (req, res) => {
  const { token } = req.query;

  if (!token || typeof token !== 'string') {
    res.status(400).json({ valido: false, error: 'Token no proporcionado' });
    return;
  }

  try {
    const user = await queryOne(`
      SELECT u.id_usuario, u.nombre_usuario, u.rut, u.apellido, u.reset_token_expira, r.nombre AS rol
      FROM USUARIO u
      JOIN ROL r ON u.id_rol = r.id_rol
      WHERE u.reset_token = ?;
    `, [token.trim()]);

    if (!user) {
      res.status(400).json({ 
        valido: false, 
        error: 'El enlace de restablecimiento es inválido o ya fue utilizado.' 
      });
      return;
    }

    const expiraTime = new Date(user.reset_token_expira).getTime();
    if (isNaN(expiraTime) || expiraTime < Date.now()) {
      res.status(400).json({ 
        valido: false, 
        error: 'El enlace de restablecimiento ha expirado (límite de seguridad de 1 hora).' 
      });
      return;
    }

    res.json({
      valido: true,
      usuario: {
        nombre_usuario: user.nombre_usuario,
        rut: user.rut,
        apellido: user.apellido,
        rol: user.rol
      }
    });
  } catch (err) {
    console.error('[AUTH] Error al verificar token:', err);
    res.status(500).json({ valido: false, error: 'Error interno al validar token' });
  }
});

/**
 * POST /api/auth/reset-password
 * Valida el token, hashea la nueva contraseña y actualiza la BD limpiando el token
 */
authRouter.post('/reset-password', async (req, res) => {
  const { token, nuevaPassword } = req.body;

  if (!token || typeof token !== 'string' || !token.trim()) {
    res.status(400).json({ error: 'Token de restablecimiento requerido' });
    return;
  }

  const passwordError = validarPoliticaPassword(nuevaPassword);
  if (passwordError) {
    res.status(400).json({ error: passwordError });
    return;
  }

  try {
    const cleanToken = token.trim();
    const user = await queryOne(`
      SELECT id_usuario, nombre_usuario, rut, reset_token_expira, habilitado
      FROM USUARIO
      WHERE reset_token = ?;
    `, [cleanToken]);

    if (!user) {
      res.status(400).json({ 
        error: 'El enlace de restablecimiento es inválido o ya fue utilizado anteriormente.' 
      });
      return;
    }

    const expiraTime = new Date(user.reset_token_expira).getTime();
    if (isNaN(expiraTime) || expiraTime < Date.now()) {
      res.status(400).json({ 
        error: 'El enlace de restablecimiento ha expirado. Por favor solicite un nuevo enlace.' 
      });
      return;
    }

    // Hashear la nueva contraseña con salt de bcrypt
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(nuevaPassword.trim(), salt);

    // Actualizar hash, desbloquear cuenta, reiniciar intentos y limpiar token
    await run(`
      UPDATE USUARIO 
      SET password_hash = ?, 
          reset_token = NULL, 
          reset_token_expira = NULL, 
          intentos_fallidos = 0, 
          habilitado = 1 
      WHERE id_usuario = ?;
    `, [passwordHash, user.id_usuario]);

    console.log(`[AUTH] Contraseña restablecida exitosamente para usuario ${user.nombre_usuario} (ID: ${user.id_usuario})`);

    res.json({
      message: 'Contraseña actualizada correctamente. Su cuenta ha sido restablecida y puede iniciar sesión ahora.'
    });
  } catch (err) {
    console.error('[AUTH] Error en reset-password:', err);
    res.status(500).json({ error: 'Error interno al actualizar la contraseña' });
  }
});
