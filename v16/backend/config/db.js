import { createClient } from '@libsql/client';
import {
  DB_PATH,
  TURSO_DATABASE_URL,
  TURSO_AUTH_TOKEN,
  TURSO_DATABASE_URL_DEV,
  TURSO_AUTH_TOKEN_DEV,
  TURSO_DATABASE_URL_TEST,
  TURSO_AUTH_TOKEN_TEST,
} from './env.js';

let client = null;
let initPromise = null;
let usingRemote = false;

export function isUsingRemoteDb() {
  return usingRemote;
}

/**
 * Esquema DDL base completo (8 tablas del DER + AUDITORIA + índices).
 * Se ejecuta de forma idempotente (IF NOT EXISTS) al conectar por primera vez.
 */
const BASE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS ROL (
    id_rol INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS USUARIO (
    id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
    id_rol INTEGER NOT NULL,
    nombre_usuario TEXT NOT NULL UNIQUE,
    rut TEXT NOT NULL UNIQUE,
    apellido TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    habilitado INTEGER NOT NULL DEFAULT 1,
    intentos_fallidos INTEGER NOT NULL DEFAULT 0,
    reset_token TEXT,
    reset_token_expira TEXT,
    FOREIGN KEY (id_rol) REFERENCES ROL(id_rol) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS RECETA (
    id_receta INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_receta TEXT NOT NULL,
    limite_minimo REAL NOT NULL,
    limite_maximo REAL NOT NULL,
    vigente_desde TEXT NOT NULL,
    vigente_hasta TEXT,
    CHECK (limite_minimo < limite_maximo)
);

CREATE TABLE IF NOT EXISTS TURNO (
    id_turno INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    hora_inicio TEXT NOT NULL,
    hora_fin TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS LOTE (
    id_lote INTEGER PRIMARY KEY AUTOINCREMENT,
    id_turno INTEGER NOT NULL,
    id_usuario INTEGER,
    correlativo TEXT NOT NULL UNIQUE,
    fecha_creacion TEXT NOT NULL,
    FOREIGN KEY (id_turno) REFERENCES TURNO(id_turno) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (id_usuario) REFERENCES USUARIO(id_usuario) ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS BATCH (
    id_batch INTEGER PRIMARY KEY AUTOINCREMENT,
    id_lote INTEGER NOT NULL,
    correlativo TEXT NOT NULL UNIQUE,
    FOREIGN KEY (id_lote) REFERENCES LOTE(id_lote) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS INSPECCION (
    id_inspeccion INTEGER PRIMARY KEY AUTOINCREMENT,
    angulo REAL NOT NULL,
    estado TEXT NOT NULL CHECK(estado IN ('aprobado', 'rechazado', 'sin receta')),
    id_lote INTEGER NOT NULL,
    id_batch INTEGER NOT NULL,
    id_receta INTEGER,
    fecha_hora TEXT NOT NULL,
    FOREIGN KEY (id_lote) REFERENCES LOTE(id_lote) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (id_batch) REFERENCES BATCH(id_batch) ON UPDATE CASCADE ON DELETE RESTRICT,
    FOREIGN KEY (id_receta) REFERENCES RECETA(id_receta) ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS OBSERVACION (
    id_observacion INTEGER PRIMARY KEY AUTOINCREMENT,
    id_inspeccion INTEGER NOT NULL,
    id_usuario INTEGER NOT NULL,
    texto TEXT NOT NULL,
    fecha_hora TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente', 'aprobada', 'rechazada')),
    FOREIGN KEY (id_inspeccion) REFERENCES INSPECCION(id_inspeccion) ON UPDATE CASCADE ON DELETE CASCADE,
    FOREIGN KEY (id_usuario) REFERENCES USUARIO(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS AUDITORIA (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id INTEGER,
    accion TEXT NOT NULL CHECK(accion IN ('CREAR', 'EDITAR', 'DESHABILITAR')),
    tabla_afectada TEXT NOT NULL CHECK(tabla_afectada IN ('USUARIO', 'RECETA')),
    registro_id INTEGER,
    detalles TEXT,
    fecha_hora DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES USUARIO(id_usuario) ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS CONFIGURACION (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    descripcion TEXT,
    actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS TOKEN_REVOCADO (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT UNIQUE NOT NULL,
    revocado_en DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_inspeccion_fecha_lote ON INSPECCION (fecha_hora, id_lote);
CREATE INDEX IF NOT EXISTS idx_inspeccion_receta ON INSPECCION (id_receta);
CREATE INDEX IF NOT EXISTS idx_lote_turno ON LOTE (id_turno);
CREATE INDEX IF NOT EXISTS idx_inspeccion_fecha_hora ON INSPECCION (fecha_hora DESC);
CREATE INDEX IF NOT EXISTS idx_auditoria_fecha ON AUDITORIA (fecha_hora DESC);
CREATE INDEX IF NOT EXISTS idx_auditoria_tabla ON AUDITORIA (tabla_afectada, registro_id);
CREATE INDEX IF NOT EXISTS idx_token_revocado_hash ON TOKEN_REVOCADO (token_hash);
`;

/**
 * Resuelve la URL y el token de Turso según process.env.NODE_ENV:
 * - development -> TURSO_DATABASE_URL_DEV / TURSO_AUTH_TOKEN_DEV
 * - test        -> TURSO_DATABASE_URL_TEST / TURSO_AUTH_TOKEN_TEST
 * - production (o cualquier otro) -> TURSO_DATABASE_URL / TURSO_AUTH_TOKEN
 *
 * Si las variables específicas del ambiente no están definidas, hace fallback a
 * TURSO_DATABASE_URL / TURSO_AUTH_TOKEN y emite una advertencia por consola.
 */
export function resolveTursoCredentials() {
  const nodeEnv = (process.env.NODE_ENV || 'development').trim().toLowerCase();
  const fallbackUrl = (process.env.TURSO_DATABASE_URL || TURSO_DATABASE_URL || '').trim();
  const fallbackToken = (process.env.TURSO_AUTH_TOKEN || TURSO_AUTH_TOKEN || '').trim();

  if (nodeEnv === 'development') {
    const devUrl = (process.env.TURSO_DATABASE_URL_DEV || TURSO_DATABASE_URL_DEV || '').trim();
    const devToken = (process.env.TURSO_AUTH_TOKEN_DEV || TURSO_AUTH_TOKEN_DEV || '').trim();
    if (devUrl && (devToken || devUrl.startsWith('file:'))) {
      return { url: devUrl, authToken: devToken, envLabel: 'development', usedFallback: false };
    }
    console.warn(
      '[DB] Variables TURSO_DATABASE_URL_DEV/TURSO_AUTH_TOKEN_DEV no definidas para NODE_ENV=development. Usando fallback a TURSO_DATABASE_URL/TURSO_AUTH_TOKEN.'
    );
    return { url: fallbackUrl, authToken: fallbackToken, envLabel: 'development', usedFallback: true };
  }

  if (nodeEnv === 'test') {
    const testUrl = (process.env.TURSO_DATABASE_URL_TEST || TURSO_DATABASE_URL_TEST || '').trim();
    const testToken = (process.env.TURSO_AUTH_TOKEN_TEST || TURSO_AUTH_TOKEN_TEST || '').trim();
    if (testUrl && (testToken || testUrl.startsWith('file:'))) {
      return { url: testUrl, authToken: testToken, envLabel: 'test', usedFallback: false };
    }
    console.warn(
      '[DB] Variables TURSO_DATABASE_URL_TEST/TURSO_AUTH_TOKEN_TEST no definidas para NODE_ENV=test. Usando fallback a TURSO_DATABASE_URL/TURSO_AUTH_TOKEN.'
    );
    return { url: fallbackUrl, authToken: fallbackToken, envLabel: 'test', usedFallback: true };
  }

  // production o cualquier otro ambiente
  return { url: fallbackUrl, authToken: fallbackToken, envLabel: nodeEnv, usedFallback: false };
}

function buildClientConfig() {
  const { url: remoteUrl, authToken, envLabel, usedFallback } = resolveTursoCredentials();

  if (remoteUrl) {
    const config = { url: remoteUrl };
    if (authToken) {
      config.authToken = authToken;
    }
    return { config, isRemote: true, envLabel, usedFallback };
  }

  // Respaldo para desarrollo local cuando no hay URL de Turso configurada
  const localUrl = `file:${DB_PATH}`;
  return { config: { url: localUrl }, isRemote: false, envLabel, usedFallback };
}

function sanitizeArgs(params = []) {
  if (!Array.isArray(params)) return [];
  return params.map((p) => (p === undefined ? null : p));
}

function normalizeRows(rows = []) {
  return rows.map((row) => {
    const obj = {};
    for (const key of Object.keys(row)) {
      const val = row[key];
      obj[key] = typeof val === 'bigint' ? Number(val) : val;
    }
    return obj;
  });
}

async function applyMigrations(libsqlClient) {
  try {
    await libsqlClient.executeMultiple(BASE_SCHEMA_SQL);

    const userTableInfo = await libsqlClient.execute('PRAGMA table_info(USUARIO);');
    const userCols = (userTableInfo.rows || []).map((col) => col.name);
    if (userCols.length > 0) {
      if (!userCols.includes('reset_token')) {
        console.log('[DB] Aplicando migración 002: agregando columna reset_token...');
        await libsqlClient.execute('ALTER TABLE USUARIO ADD COLUMN reset_token TEXT;');
      }
      if (!userCols.includes('reset_token_expira')) {
        console.log('[DB] Aplicando migración 002: agregando columna reset_token_expira...');
        await libsqlClient.execute('ALTER TABLE USUARIO ADD COLUMN reset_token_expira TEXT;');
      }
    }

    const obsTableInfo = await libsqlClient.execute('PRAGMA table_info(OBSERVACION);');
    const obsCols = (obsTableInfo.rows || []).map((col) => col.name);
    if (obsCols.length > 0 && !obsCols.includes('estado')) {
      console.log('[DB] Aplicando migración 004: agregando columna estado a OBSERVACION...');
      await libsqlClient.execute(
        "ALTER TABLE OBSERVACION ADD COLUMN estado TEXT NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente', 'aprobada', 'rechazada'));"
      );
      await libsqlClient.execute("UPDATE OBSERVACION SET estado = 'pendiente' WHERE estado IS NULL;");
    }

    const loteTableInfo = await libsqlClient.execute('PRAGMA table_info(LOTE);');
    const loteCols = (loteTableInfo.rows || []).map((col) => col.name);
    if (loteCols.length > 0) {
      if (!loteCols.includes('id_usuario')) {
        console.log('[DB] Aplicando migración 006: agregando columna id_usuario a LOTE...');
        await libsqlClient.execute(
          'ALTER TABLE LOTE ADD COLUMN id_usuario INTEGER REFERENCES USUARIO(id_usuario) ON UPDATE CASCADE ON DELETE SET NULL;'
        );
        // Asignar operadores existentes (3, 4, 5) a lotes históricos sin operador
        await libsqlClient.execute(`
          UPDATE LOTE
          SET id_usuario = CASE ((id_lote - 1) % 3) WHEN 0 THEN 3 WHEN 1 THEN 4 ELSE 5 END
          WHERE id_usuario IS NULL
            AND (SELECT COUNT(*) FROM USUARIO WHERE id_usuario IN (3, 4, 5)) = 3;
        `);
        await libsqlClient.execute(`
          UPDATE LOTE
          SET id_usuario = (SELECT id_usuario FROM USUARIO WHERE id_rol = 3 ORDER BY id_usuario ASC LIMIT 1)
          WHERE id_usuario IS NULL
            AND EXISTS (SELECT 1 FROM USUARIO WHERE id_rol = 3);
        `);
      }
      await libsqlClient.execute('CREATE INDEX IF NOT EXISTS idx_lote_usuario ON LOTE (id_usuario);');
    }

    // Migración 007: Tabla CONFIGURACION y valores de seguridad predeterminados
    await libsqlClient.execute(`
      CREATE TABLE IF NOT EXISTS CONFIGURACION (
        clave TEXT PRIMARY KEY,
        valor TEXT NOT NULL,
        descripcion TEXT,
        actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const defaultConfigs = [
      ['MAX_LOGIN_ATTEMPTS', '3', 'Máximo de intentos fallidos antes de bloquear la cuenta'],
      ['RATE_LIMIT_WINDOW_MS', '900000', 'Ventana de tiempo del limitador de tasa en milisegundos'],
      ['RATE_LIMIT_MAX_REQ', '5', 'Máximo de solicitudes por IP permitidas en la ventana de tiempo'],
    ];
    for (const [clave, valor, descripcion] of defaultConfigs) {
      await libsqlClient.execute({
        sql: 'INSERT OR IGNORE INTO CONFIGURACION (clave, valor, descripcion) VALUES (?, ?, ?);',
        args: [clave, valor, descripcion],
      });
    }
  } catch (err) {
    console.error('[DB] Error verificando o aplicando migraciones en LibSQL:', err);
  }
}

/**
 * Inicializa y retorna la instancia única del cliente LibSQL (@libsql/client).
 */
export async function getDb() {
  if (client) return client;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const { config, isRemote, envLabel, usedFallback } = buildClientConfig();
    let instance = createClient(config);
    let activeRemote = isRemote;

    if (isRemote) {
      try {
        await instance.execute('SELECT 1;');
        console.log(
          `[DB] Conectado a Turso LibSQL [ambiente: ${envLabel}${usedFallback ? ' (fallback)' : ''}] (${config.url}).`
        );
      } catch (err) {
        console.warn(
          `[DB] No se pudo operar con Turso LibSQL remoto (${err?.message || err}). Cambiando a SQLite local (file:${DB_PATH}).`
        );
        try {
          instance.close();
        } catch {
          // Ignorar error de cierre al cambiar a respaldo local
        }
        instance = createClient({ url: `file:${DB_PATH}` });
        activeRemote = false;
      }
    }

    if (!activeRemote) {
      console.log(`[DB] Conectado a LibSQL local [ambiente: ${envLabel}] (file:${DB_PATH}).`);
    }

    usingRemote = activeRemote;

    try {
      await instance.execute('PRAGMA foreign_keys = ON;');
    } catch (err) {
      console.warn('[DB] Advertencia al habilitar foreign_keys:', err?.message || err);
    }

    await applyMigrations(instance);
    client = instance;
    return client;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

/**
 * Ejecuta una consulta SELECT y retorna un arreglo de objetos planos.
 */
export async function query(sqlStr, params = []) {
  const database = await getDb();
  const args = sanitizeArgs(params);
  const res = args.length > 0
    ? await database.execute({ sql: sqlStr, args })
    : await database.execute(sqlStr);
  return normalizeRows(res.rows);
}

/**
 * Ejecuta una consulta SELECT esperando un único resultado (o null).
 */
export async function queryOne(sqlStr, params = []) {
  const results = await query(sqlStr, params);
  return results.length > 0 ? results[0] : null;
}

/**
 * Ejecuta una sentencia de modificación (INSERT, UPDATE, DELETE).
 * Retorna { lastInsertRowid, changes } como enteros Number estándar.
 */
export async function run(sqlStr, params = []) {
  const database = await getDb();
  const args = sanitizeArgs(params);
  const res = args.length > 0
    ? await database.execute({ sql: sqlStr, args })
    : await database.execute(sqlStr);

  return {
    lastInsertRowid: res.lastInsertRowid !== undefined && res.lastInsertRowid !== null
      ? Number(res.lastInsertRowid)
      : 0,
    changes: res.rowsAffected !== undefined && res.rowsAffected !== null
      ? Number(res.rowsAffected)
      : 0
  };
}

/**
 * Ejecuta un bloque completo de sentencias SQL directas.
 */
export async function exec(sqlStr) {
  const database = await getDb();
  await database.executeMultiple(sqlStr);
}

/**
 * Ejecuta múltiples sentencias SQL parametrizadas en un lote transaccional.
 */
export async function batch(statements, mode = 'write') {
  const database = await getDb();
  const normalized = statements.map((st) =>
    typeof st === 'string'
      ? st
      : { sql: st.sql, args: sanitizeArgs(st.args || []) }
  );
  return database.batch(normalized, mode);
}
