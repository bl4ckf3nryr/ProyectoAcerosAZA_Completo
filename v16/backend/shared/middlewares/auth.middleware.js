import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { queryOne } from '../../config/db.js';
import { JWT_SECRET, SERVICE_TOKEN } from '../../config/env.js';

export { JWT_SECRET, SERVICE_TOKEN };

/**
 * Calcula el hash SHA-256 en hexadecimal de un token JWT.
 * Permite almacenar solo el digest en TOKEN_REVOCADO sin exponer el token original.
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Extrae el token JWT priorizando la cookie HttpOnly `token`
 * con fallback a la cabecera `Authorization: Bearer <token>`.
 */
export function extractToken(req) {
  const cookieToken = req.cookies?.token;
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken.length > 0) {
      return bearerToken;
    }
  }

  return null;
}

/**
 * Verifica si el hash del token se encuentra registrado en TOKEN_REVOCADO.
 */
export async function isTokenRevoked(token) {
  const tokenHash = hashToken(token);
  const row = await queryOne('SELECT id FROM TOKEN_REVOCADO WHERE token_hash = ? LIMIT 1;', [tokenHash]);
  return Boolean(row);
}

/**
 * Middleware para validar token JWT de usuario desde cookie HttpOnly
 * o cabecera Authorization: Bearer (fallback), verificando revocación.
 */
export async function authenticateJWT(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'No autorizado: Se requiere sesión activa (cookie o cabecera Authorization Bearer)' });
    return;
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    res.status(401).json({ error: 'Token inválido o expirado' });
    return;
  }

  try {
    const revoked = await isTokenRevoked(token);
    if (revoked) {
      res.status(401).json({ error: 'Token revocado. Inicie sesión nuevamente.' });
      return;
    }
    req.user = decoded;
    req.authToken = token;
    next();
  } catch (err) {
    console.error('[AUTH] Error al verificar revocación de token:', err);
    res.status(500).json({ error: 'Error interno al validar la sesión' });
  }
}

/**
 * Middleware para autorizar roles específicos (RBAC).
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: 'No autenticado' });
      return;
    }

    if (!allowedRoles.includes(req.user.rol)) {
      res.status(403).json({ 
        error: `Acceso denegado: Se requiere rol [${allowedRoles.join(', ')}]. Rol actual: ${req.user.rol}` 
      });
      return;
    }

    next();
  };
}

/**
 * Middleware para registrar inspecciones vía API:
 * Acepta tanto Token de Servicio del simulador (x-service-token o Bearer)
 * como token JWT de usuarios autenticados (cookie HttpOnly o Bearer),
 * validando que no esté revocado.
 */
export async function authenticateServiceOrUser(req, res, next) {
  const serviceHeader = req.headers['x-service-token'];
  const authHeader = req.headers.authorization;

  // 1. Verificación por cabecera de servicio explícita
  if (serviceHeader && serviceHeader === SERVICE_TOKEN) {
    req.isServiceToken = true;
    return next();
  }

  // 2. Verificación si el Bearer coincide con el SERVICE_TOKEN
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken === SERVICE_TOKEN) {
      req.isServiceToken = true;
      return next();
    }
  }

  // 3. Verificación de JWT de usuario (cookie HttpOnly con fallback a Bearer)
  const token = extractToken(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const revoked = await isTokenRevoked(token);
      if (revoked) {
        res.status(401).json({ error: 'Token revocado. Inicie sesión nuevamente.' });
        return;
      }
      req.user = decoded;
      req.authToken = token;
      return next();
    } catch {
      // Continuar al rechazo
    }
  }

  res.status(401).json({ 
    error: 'No autorizado: Se requiere Token de Servicio de máquina (x-service-token) o JWT válido' 
  });
}
