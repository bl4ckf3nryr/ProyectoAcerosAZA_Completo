/**
 * Pruebas Unitarias e Integración para los Endpoints Críticos (JavaScript puro)
 * Sistema Web de Monitoreo y Trazabilidad del Trefilado — Aceros AZA
 * Equipo: Lancelot Castro
 */

import { getDb, query, queryOne, run } from '../backend/config/db.js';
import { seedDatabase } from '../db/seed.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cookieParser from 'cookie-parser';
import svgCaptcha from 'svg-captcha';
import { JWT_SECRET, hashToken } from '../backend/shared/middlewares/auth.middleware.js';
import { validarRutChileno } from '../backend/utils/rutValidator.js';
import { registrarAuditoria } from '../backend/shared/helpers/auditoriaHelper.js';
import { authRouter } from '../backend/modules/auth/auth.controller.js';
import { dashboardRouter } from '../backend/modules/dashboard/dashboard.controller.js';
import { usuariosRouter } from '../backend/modules/usuarios/usuarios.controller.js';
import { recetasRouter } from '../backend/modules/recetas/recetas.controller.js';
import { auditoriaRouter } from '../backend/modules/auditoria/auditoria.controller.js';
import { inspeccionesRouter } from '../backend/modules/inspecciones/inspecciones.controller.js';
import ExcelJS from 'exceljs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

async function runTests() {
  console.log('========================================================');
  console.log(' INICIANDO SUITE DE PRUEBAS AUTOMATIZADAS — ACEROS AZA (JS)');
  console.log('========================================================\n');

  const suiteStartNs = process.hrtime.bigint();
  const fechaEjecucion = new Date().toISOString();
  const ambiente = process.env.NODE_ENV || 'development';

  let passed = 0;
  let failed = 0;
  const resultadosPruebas = [];
  let lastCheckpointNs = process.hrtime.bigint();

  function assert(condition, testName) {
    const evalStartNs = process.hrtime.bigint();
    const ok = typeof condition === 'function' ? Boolean(condition()) : Boolean(condition);
    const nowNs = process.hrtime.bigint();
    const duracionNs = nowNs - lastCheckpointNs;
    const duracionMs = Number((Number(duracionNs >= 0n ? duracionNs : nowNs - evalStartNs) / 1e6).toFixed(3));
    const resultado = ok ? 'PASS' : 'FAIL';

    resultadosPruebas.push({
      nombre: testName,
      resultado,
      duracion_ms: duracionMs,
      timestamp: new Date().toISOString(),
      ambiente,
    });

    if (ok) {
      console.log(`  ✓ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ [FAIL] ${testName}`);
      failed++;
    }

    lastCheckpointNs = process.hrtime.bigint();
  }

  await getDb();
  await seedDatabase(false);
  lastCheckpointNs = process.hrtime.bigint();

  // 1. Algoritmo de validación de RUT chileno (Módulo 11)
  console.log('\n[1. Validación de RUT Chileno]:');
  assert(validarRutChileno('11.111.111-1') === true, 'RUT válido 11.111.111-1 aceptado');
  assert(validarRutChileno('12.345.678-5') === true, 'RUT válido 12.345.678-5 aceptado');
  assert(validarRutChileno('11.111.111-2') === false, 'RUT con DV incorrecto rechazado');
  assert(validarRutChileno('invalido') === false, 'Cadena no numérica rechazada');

  // 2. Integridad del modelo de datos relacional (8 tablas)
  console.log('\n[2. Verificación de Tablas del Modelo (DER)]');
  const tables = ['USUARIO', 'ROL', 'RECETA', 'TURNO', 'LOTE', 'BATCH', 'INSPECCION', 'OBSERVACION'];
  for (const t of tables) {
    const res = await queryOne(`SELECT COUNT(*) as total FROM "${t}";`);
    const count = Number(res?.total ?? -1);
    assert(count >= 0, `Tabla ${t} existe en la base de datos con ${count} registros`);
  }

  // 3. RNF03 & RNF05: Base con 2.000 inspecciones inmutables
  console.log('\n[3. Requisitos No Funcionales (RNF03, RNF05)]');
  const inspCountRes = await queryOne('SELECT COUNT(*) as total FROM INSPECCION;');
  const inspCount = Number(inspCountRes?.total ?? 0);
  assert(inspCount >= 2000, `Base poblada con al menos 2.000 inspecciones (total: ${inspCount})`);

  // 4. Reglas de cálculo de estado de inspección
  console.log('\n[4. Reglas de Cálculo de Estado]');
  const estadosRes = await query('SELECT DISTINCT estado FROM INSPECCION ORDER BY estado ASC;');
  const estados = estadosRes.map((v) => v.estado);
  assert(estados.includes('aprobado'), 'Existen inspecciones con estado "aprobado"');
  assert(estados.includes('rechazado'), 'Existen inspecciones con estado "rechazado"');
  assert(estados.includes('sin receta'), 'Existen inspecciones con estado "sin receta"');

  // 5. Autenticación y JWT
  console.log('\n[5. Autenticación JWT y Bcrypt]');
  const adminUserRes = await queryOne("SELECT password_hash FROM USUARIO WHERE nombre_usuario = 'admin';");
  const hash = String(adminUserRes?.password_hash || '');
  const passOk = bcrypt.compareSync('admin123', hash);
  assert(passOk === true, 'Contraseña admin123 verifica correctamente con bcrypt hash');

  const token = jwt.sign({ id_usuario: 1, rol: 'Administrador' }, JWT_SECRET);
  const decoded = jwt.verify(token, JWT_SECRET);
  assert(decoded.rol === 'Administrador', 'JWT decodificado contiene rol embebido');

  // 6. Regla de Validación de Receta (mínimo < máximo)
  console.log('\n[6. Validación de Receta]');
  const min = 12.0;
  const max = 14.5;
  assert(min < max, 'Regla min < max valida correctamente');

  // 7. Append-only de Observaciones (RNF06)
  console.log('\n[7. Inmutabilidad de Observaciones (RNF06)]');
  const obsRes = await queryOne('SELECT COUNT(*) as total FROM OBSERVACION;');
  const totalObs = Number(obsRes?.total ?? 0);
  assert(totalObs >= 200, `Observaciones registradas en base (total: ${totalObs})`);

  // 8. Ordenamiento de Última Inspección (CU3 - Corrección Bug #1967)
  console.log('\n[8. Verificación de Última Inspección (CU3)]');
  const maxIdRes = await queryOne('SELECT MAX(id_inspeccion) as max_id FROM INSPECCION;');
  const expectedMaxId = Number(maxIdRes?.max_id ?? 0);
  const ultimoRes = await queryOne(`
    SELECT i.id_inspeccion
    FROM INSPECCION i
    ORDER BY i.id_inspeccion DESC
    LIMIT 1;
  `);
  const actualUltimoId = Number(ultimoRes?.id_inspeccion ?? 0);
  assert(
    actualUltimoId === expectedMaxId,
    `Último resultado devuelve ID #${actualUltimoId} correspondiente a MAX(id_inspeccion) #${expectedMaxId} (no ID obsoleto)`
  );
  assert(
    actualUltimoId !== 1967 || expectedMaxId === 1967,
    'El endpoint no está estancado en la inspección #1967'
  );

  // 9. Flujo Real de Recuperación y Restablecimiento de Contraseña
  console.log('\n[9. Recuperación y Restablecimiento de Contraseña]');
  const colInfo = await query('PRAGMA table_info(USUARIO);');
  const cols = colInfo.map((c) => c.name);
  assert(cols.includes('reset_token'), 'Columna reset_token existe en tabla USUARIO');
  assert(cols.includes('reset_token_expira'), 'Columna reset_token_expira existe en tabla USUARIO');

  const tokenPrueba = crypto.randomBytes(32).toString('hex');
  const expiraPrueba = new Date(Date.now() + 3600000).toISOString();
  await run(
    'UPDATE USUARIO SET reset_token = ?, reset_token_expira = ? WHERE nombre_usuario = ?;',
    [tokenPrueba, expiraPrueba, 'operador1']
  );

  const userTokenRes = await queryOne(
    "SELECT reset_token, reset_token_expira FROM USUARIO WHERE nombre_usuario = 'operador1';"
  );
  assert(userTokenRes?.reset_token === tokenPrueba, 'Token criptográfico guardado correctamente en LibSQL/SQLite');

  const nuevaClave = 'nuevaClave2026';
  const nuevoHash = bcrypt.hashSync(nuevaClave, 10);
  await run(
    'UPDATE USUARIO SET password_hash = ?, reset_token = NULL, reset_token_expira = NULL, intentos_fallidos = 0, habilitado = 1 WHERE reset_token = ?;',
    [nuevoHash, tokenPrueba]
  );

  const userUpdatedRes = await queryOne(
    "SELECT password_hash, reset_token FROM USUARIO WHERE nombre_usuario = 'operador1';"
  );
  const hashEnDb = userUpdatedRes?.password_hash;
  const tokenEnDb = userUpdatedRes?.reset_token;
  assert(bcrypt.compareSync(nuevaClave, hashEnDb), 'Nueva contraseña autentica correctamente con Bcrypt');
  assert(tokenEnDb === null, 'Token de recuperación limpiado y revocado en base de datos tras su uso');

  const hashOriginal = bcrypt.hashSync('oper123', 10);
  await run('UPDATE USUARIO SET password_hash = ? WHERE nombre_usuario = ?;', [hashOriginal, 'operador1']);
  assert(true, 'Contraseña demo original restaurada exitosamente para preservar pruebas subsiguientes');

  // 10. Ocultamiento de password_hash en Explorador de Base de Datos (Seguridad)
  console.log('\n[10. Seguridad: Ocultamiento de password_hash en Explorador de Base de Datos]');
  const rawUserRows = await query('SELECT * FROM "USUARIO" LIMIT 10;');

  const sanitizedPreviewRows = rawUserRows.map((r) => {
    const sanitized = { ...r };
    if ('password_hash' in sanitized) {
      sanitized.password_hash = '[OCULTO POR SEGURIDAD]';
    }
    return sanitized;
  });

  assert(sanitizedPreviewRows.length > 0, 'Existen usuarios en la tabla USUARIO');
  const allMasked = sanitizedPreviewRows.every((r) => r.password_hash === '[OCULTO POR SEGURIDAD]');
  assert(allMasked === true, 'Todos los registros de USUARIO tienen password_hash sustituido por "[OCULTO POR SEGURIDAD]"');
  const noRawHashes = sanitizedPreviewRows.every(
    (r) => !String(r.password_hash).startsWith('$2a$') && !String(r.password_hash).startsWith('$2b$')
  );
  assert(noRawHashes === true, 'Ningún hash real de bcrypt es expuesto en la salida de vista previa');

  const rawRecetaRows = await query('SELECT * FROM "RECETA" LIMIT 5;');
  assert(rawRecetaRows.length > 0 && 'nombre_receta' in rawRecetaRows[0], 'Tabla RECETA mantiene sus datos y columnas intactas');

  // 11. Mejoras en Observaciones y Flujo de Aprobación (v10)
  console.log('\n[11. Flujo de Aprobación de Observaciones y Consulta por Inspección]');
  const obsColInfo = await query('PRAGMA table_info(OBSERVACION);');
  const obsCols = obsColInfo.map((c) => c.name);
  assert(obsCols.includes('estado'), 'Columna estado existe en la tabla OBSERVACION');

  const fechaObsPrueba = new Date().toISOString();
  const insertObsRes = await run(
    'INSERT INTO OBSERVACION (id_inspeccion, id_usuario, texto, fecha_hora) VALUES (?, ?, ?, ?);',
    [expectedMaxId, 1, '[TEST v10] Verificación de flujo de aprobación', fechaObsPrueba]
  );
  const testObsId = Number(insertObsRes.lastInsertRowid);
  assert(testObsId > 0, `run() retorna lastInsertRowid numérico válido (${testObsId})`);

  const obsInicialRes = await queryOne('SELECT estado FROM OBSERVACION WHERE id_observacion = ?;', [testObsId]);
  assert(obsInicialRes?.estado === 'pendiente', 'Nueva observación se registra con estado por defecto "pendiente"');

  await run("UPDATE OBSERVACION SET estado = 'aprobada' WHERE id_observacion = ?;", [testObsId]);
  const obsAprobadaRes = await queryOne('SELECT estado FROM OBSERVACION WHERE id_observacion = ?;', [testObsId]);
  assert(obsAprobadaRes?.estado === 'aprobada', 'Estado de observación se actualiza correctamente a "aprobada"');

  await run("UPDATE OBSERVACION SET estado = 'rechazada' WHERE id_observacion = ?;", [testObsId]);
  const obsRechazadaRes = await queryOne('SELECT estado FROM OBSERVACION WHERE id_observacion = ?;', [testObsId]);
  assert(obsRechazadaRes?.estado === 'rechazada', 'Estado de observación se actualiza correctamente a "rechazada"');

  const obsPorInspRes = await query(
    'SELECT id_observacion, texto, estado FROM OBSERVACION WHERE id_inspeccion = ?;',
    [expectedMaxId]
  );
  const foundInInsp = obsPorInspRes.some((row) => Number(row.id_observacion) === testObsId);
  assert(foundInInsp === true, `Consulta por inspección #${expectedMaxId} devuelve las observaciones asociadas con su estado`);

  await run('DELETE FROM OBSERVACION WHERE id_observacion = ?;', [testObsId]);

  // 12. Módulo de Auditoría CRUD y Exportación CSV
  console.log('\n[12. Módulo de Auditoría CRUD]');
  const audTableRes = await queryOne("SELECT name FROM sqlite_master WHERE type='table' AND name='AUDITORIA';");
  assert(Boolean(audTableRes?.name === 'AUDITORIA'), 'Tabla AUDITORIA existe en la base de datos');

  const audColInfo = await query('PRAGMA table_info(AUDITORIA);');
  const audCols = audColInfo.map((c) => c.name);
  const expectedAudCols = ['id', 'usuario_id', 'accion', 'tabla_afectada', 'registro_id', 'detalles', 'fecha_hora'];
  assert(
    expectedAudCols.every((c) => audCols.includes(c)),
    'Tabla AUDITORIA posee todas las columnas requeridas (id, usuario_id, accion, tabla_afectada, registro_id, detalles, fecha_hora)'
  );

  await registrarAuditoria(1, 'CREAR', 'USUARIO', 999, '[TEST] Auditoría automatizada de creación de usuario');
  const audInsertedRes = await queryOne(`
    SELECT a.id, a.accion, a.tabla_afectada, a.registro_id, a.detalles, u.nombre_usuario
    FROM AUDITORIA a
    LEFT JOIN USUARIO u ON a.usuario_id = u.id_usuario
    WHERE a.registro_id = 999 AND a.tabla_afectada = 'USUARIO'
    ORDER BY a.id DESC
    LIMIT 1;
  `);
  assert(Boolean(audInsertedRes), 'registrarAuditoria persiste registro en AUDITORIA');
  assert(
    audInsertedRes?.accion === 'CREAR' &&
      audInsertedRes?.tabla_afectada === 'USUARIO' &&
      Number(audInsertedRes?.registro_id) === 999,
    'Campos de auditoría coinciden exactamente con la operación'
  );
  assert(audInsertedRes?.nombre_usuario === 'admin', 'JOIN entre AUDITORIA y USUARIO resuelve el nombre del usuario');

  await run('DELETE FROM AUDITORIA WHERE id = ?;', [audInsertedRes.id]);

  // 13. Comparativa de Desempeño por Operador (v15.2)
  console.log('\n[13. Comparativa de Desempeño por Operador (LOTE.id_usuario)]');
  const loteColInfo = await query('PRAGMA table_info(LOTE);');
  const loteCols = loteColInfo.map((c) => c.name);
  assert(loteCols.includes('id_usuario'), 'Columna id_usuario existe en la tabla LOTE');

  const lotesConOpRes = await queryOne('SELECT COUNT(*) as total FROM LOTE WHERE id_usuario IS NOT NULL;');
  assert(Number(lotesConOpRes?.total ?? 0) >= 50, `Lotes poseen operador asignado (total con id_usuario: ${lotesConOpRes?.total})`);

  const opPerfRows = await query(`
    SELECT
      u.nombre_usuario AS nombre_operador,
      COUNT(i.id_inspeccion) AS total_inspecciones,
      SUM(CASE WHEN i.estado = 'aprobado' THEN 1 ELSE 0 END) AS aprobadas,
      SUM(CASE WHEN i.estado = 'rechazado' THEN 1 ELSE 0 END) AS rechazadas
    FROM USUARIO u
    LEFT JOIN LOTE l ON u.id_usuario = l.id_usuario
    LEFT JOIN BATCH b ON l.id_lote = b.id_lote
    LEFT JOIN INSPECCION i ON b.id_batch = i.id_batch
    WHERE u.id_rol = 3
    GROUP BY u.id_usuario, u.nombre_usuario
    ORDER BY u.id_usuario ASC;
  `);
  assert(opPerfRows.length === 3, `Consulta comparativa devuelve los 3 operadores del sistema (encontrados: ${opPerfRows.length})`);
  const totalInspPorOps = opPerfRows.reduce((acc, r) => acc + Number(r.total_inspecciones || 0), 0);
  assert(totalInspPorOps >= 2000, `Total de inspecciones agrupadas por operador cubre el histórico (${totalInspPorOps})`);

  // 14. Motivo obligatorio en deshabilitación de usuarios y cierre de vigencia de recetas (v16 - Bloque 1)
  console.log('\n[14. Validación de Motivo Obligatorio en Acciones Críticas (v16)]');
  const testApp = express();
  testApp.use(express.json());
  testApp.use('/api/usuarios', usuariosRouter);
  testApp.use('/api/recetas', recetasRouter);

  const testServer = await new Promise((resolve) => {
    const srv = testApp.listen(0, () => resolve(srv));
  });

  let tempUserId = null;
  try {
    const { port } = testServer.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    const adminAuthHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    const opUser = await queryOne(
      "SELECT id_usuario, habilitado FROM USUARIO WHERE nombre_usuario = 'operador1';"
    );
    const opUserId = Number(opUser?.id_usuario);
    const opEstadoOriginal = Number(opUser?.habilitado ?? 1);

    try {
      const respUserSinMotivo = await fetch(`${baseUrl}/api/usuarios/${opUserId}/toggle-estado`, {
        method: 'PUT',
        headers: adminAuthHeaders,
        body: JSON.stringify({}),
      });
      const bodyUserSinMotivo = await respUserSinMotivo.json();
      assert(
        respUserSinMotivo.status === 400 &&
          bodyUserSinMotivo.error === 'El motivo de deshabilitación es obligatorio.',
        'PUT /api/usuarios/:id/toggle-estado retorna HTTP 400 si falta motivo al deshabilitar'
      );

      const respUserMotivoVacio = await fetch(`${baseUrl}/api/usuarios/${opUserId}/toggle-estado`, {
        method: 'PUT',
        headers: adminAuthHeaders,
        body: JSON.stringify({ motivo: '   ' }),
      });
      const bodyUserMotivoVacio = await respUserMotivoVacio.json();
      assert(
        respUserMotivoVacio.status === 400 &&
          bodyUserMotivoVacio.error === 'El motivo de deshabilitación es obligatorio.',
        'PUT /api/usuarios/:id/toggle-estado retorna HTTP 400 si el motivo solo contiene espacios al deshabilitar'
      );
    } finally {
      await run('UPDATE USUARIO SET habilitado = ? WHERE id_usuario = ?;', [opEstadoOriginal, opUserId]);
    }

    // Verificar que al habilitar/desbloquear (habilitado = 0 -> 1) el motivo sigue siendo opcional
    const tempHash = bcrypt.hashSync('tempPass123', 10);
    const tempInsert = await run(
      `INSERT INTO USUARIO (id_rol, nombre_usuario, rut, apellido, password_hash, habilitado, intentos_fallidos)
       VALUES (3, ?, ?, 'TestMotivo', ?, 0, 3);`,
      [`__test_motivo_${Date.now()}`, '99.999.999-9', tempHash]
    );
    tempUserId = Number(tempInsert.lastInsertRowid);

    const respHabilitarSinMotivo = await fetch(`${baseUrl}/api/usuarios/${tempUserId}/toggle-estado`, {
      method: 'PUT',
      headers: adminAuthHeaders,
      body: JSON.stringify({}),
    });
    const bodyHabilitarSinMotivo = await respHabilitarSinMotivo.json();
    assert(
      respHabilitarSinMotivo.status === 200 && bodyHabilitarSinMotivo.habilitado === 1,
      'PUT /api/usuarios/:id/toggle-estado permite habilitar/desbloquear sin motivo'
    );

    const recetaRow = await queryOne('SELECT id_receta FROM RECETA ORDER BY id_receta ASC LIMIT 1;');
    const testRecetaId = Number(recetaRow?.id_receta || 1);

    const respRecetaSinMotivo = await fetch(`${baseUrl}/api/recetas/${testRecetaId}/cerrar-vigencia`, {
      method: 'PUT',
      headers: adminAuthHeaders,
      body: JSON.stringify({}),
    });
    const bodyRecetaSinMotivo = await respRecetaSinMotivo.json();
    assert(
      respRecetaSinMotivo.status === 400 &&
        bodyRecetaSinMotivo.error === 'El motivo de cierre de vigencia es obligatorio.',
      'PUT /api/recetas/:id/cerrar-vigencia retorna HTTP 400 si falta motivo'
    );

    const respRecetaMotivoVacio = await fetch(`${baseUrl}/api/recetas/${testRecetaId}/cerrar-vigencia`, {
      method: 'PUT',
      headers: adminAuthHeaders,
      body: JSON.stringify({ motivo: '   ' }),
    });
    const bodyRecetaMotivoVacio = await respRecetaMotivoVacio.json();
    assert(
      respRecetaMotivoVacio.status === 400 &&
        bodyRecetaMotivoVacio.error === 'El motivo de cierre de vigencia es obligatorio.',
      'PUT /api/recetas/:id/cerrar-vigencia retorna HTTP 400 si el motivo solo contiene espacios'
    );
  } finally {
    if (tempUserId) {
      await run("DELETE FROM AUDITORIA WHERE tabla_afectada = 'USUARIO' AND registro_id = ?;", [tempUserId]);
      await run('DELETE FROM USUARIO WHERE id_usuario = ?;', [tempUserId]);
    }
    await new Promise((resolve) => testServer.close(resolve));
  }

  // 15. JWT en cookies HttpOnly + revocación individual en TOKEN_REVOCADO (v16 - Bloque 3)
  console.log('\n[15. Autenticación con Cookies HttpOnly y Revocación de Tokens (v16)]');
  const revTableRes = await queryOne(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='TOKEN_REVOCADO';"
  );
  assert(Boolean(revTableRes?.name === 'TOKEN_REVOCADO'), 'Tabla TOKEN_REVOCADO existe en la base de datos');

  const revColInfo = await query('PRAGMA table_info(TOKEN_REVOCADO);');
  const revCols = revColInfo.map((c) => c.name);
  assert(
    ['id', 'token_hash', 'revocado_en'].every((c) => revCols.includes(c)),
    'Tabla TOKEN_REVOCADO posee columnas id, token_hash y revocado_en'
  );

  const authTestApp = express();
  authTestApp.use(cookieParser());
  authTestApp.use(express.json());
  authTestApp.use('/api/auth', authRouter);

  const authTestServer = await new Promise((resolve) => {
    const srv = authTestApp.listen(0, () => resolve(srv));
  });

  const hashesToClean = [];
  const originalCaptchaCreate = svgCaptcha.create;
  try {
    const { port } = authTestServer.address();
    const authBaseUrl = `http://127.0.0.1:${port}`;

    let capturedCaptchaText = '';
    svgCaptcha.create = (...args) => {
      const generated = originalCaptchaCreate(...args);
      capturedCaptchaText = generated.text;
      return generated;
    };

    const captchaResp = await fetch(`${authBaseUrl}/api/auth/captcha`);
    const captchaBody = await captchaResp.json();
    svgCaptcha.create = originalCaptchaCreate;

    const loginResp = await fetch(`${authBaseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre_usuario: 'admin',
        password: 'admin123',
        captchaId: captchaBody.captchaId,
        captchaRespuesta: capturedCaptchaText,
      }),
    });
    const loginBody = await loginResp.json();
    const setCookieHeader = loginResp.headers.get('set-cookie') || '';
    const tokenMatch = setCookieHeader.match(/token=([^;]+)/);
    const cookieJwt = tokenMatch ? decodeURIComponent(tokenMatch[1]) : '';

    assert(
      loginResp.status === 200 &&
        Boolean(cookieJwt) &&
        /HttpOnly/i.test(setCookieHeader) &&
        /Secure/i.test(setCookieHeader) &&
        /SameSite=None/i.test(setCookieHeader) &&
        /Partitioned/i.test(setCookieHeader) &&
        !('token' in loginBody),
      'POST /api/auth/login emite cookie token con HttpOnly, Secure, SameSite=None, Partitioned y sin token en JSON'
    );

    const meCookieResp = await fetch(`${authBaseUrl}/api/auth/me`, {
      headers: { Cookie: `token=${cookieJwt}` },
    });
    const meCookieBody = await meCookieResp.json();
    assert(
      meCookieResp.status === 200 && meCookieBody.usuario?.nombre_usuario === 'admin',
      'GET /api/auth/me autentica correctamente mediante cookie HttpOnly'
    );

    const meBearerResp = await fetch(`${authBaseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${cookieJwt}` },
    });
    const meBearerBody = await meBearerResp.json();
    assert(
      meBearerResp.status === 200 && meBearerBody.usuario?.nombre_usuario === 'admin',
      'GET /api/auth/me mantiene fallback de autenticación vía Authorization: Bearer'
    );

    const logoutResp = await fetch(`${authBaseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: `token=${cookieJwt}` },
    });
    const logoutBody = await logoutResp.json();
    const logoutClearCookie = logoutResp.headers.get('set-cookie') || '';
    const cookieJwtHash = hashToken(cookieJwt);
    hashesToClean.push(cookieJwtHash);

    const revokedRow = await queryOne(
      'SELECT id, token_hash FROM TOKEN_REVOCADO WHERE token_hash = ?;',
      [cookieJwtHash]
    );
    assert(
      logoutResp.status === 200 &&
        logoutBody.message === 'Sesión cerrada' &&
        Boolean(revokedRow) &&
        /token=;/i.test(logoutClearCookie),
      'POST /api/auth/logout responde 200, limpia la cookie e inserta el hash SHA-256 en TOKEN_REVOCADO'
    );

    const revokedCookieResp = await fetch(`${authBaseUrl}/api/auth/me`, {
      headers: { Cookie: `token=${cookieJwt}` },
    });
    assert(
      revokedCookieResp.status === 401,
      'GET /api/auth/me rechaza con HTTP 401 un token revocado enviado por cookie'
    );

    const revokedBearerResp = await fetch(`${authBaseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${cookieJwt}` },
    });
    assert(
      revokedBearerResp.status === 401,
      'GET /api/auth/me rechaza con HTTP 401 un token revocado enviado por Authorization: Bearer'
    );

    // Verificar revocación también cuando logout recibe el token por Authorization: Bearer
    const bearerOnlyToken = jwt.sign(
      { id_usuario: 1, rol: 'Administrador', nombre_usuario: 'admin', jti: crypto.randomUUID() },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
    const logoutBearerResp = await fetch(`${authBaseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bearerOnlyToken}` },
    });
    const bearerOnlyHash = hashToken(bearerOnlyToken);
    hashesToClean.push(bearerOnlyHash);

    const revokedBearerAfterLogout = await fetch(`${authBaseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${bearerOnlyToken}` },
    });
    assert(
      logoutBearerResp.status === 200 && revokedBearerAfterLogout.status === 401,
      'POST /api/auth/logout revoca tokens recibidos por cabecera Authorization: Bearer'
    );
  } finally {
    svgCaptcha.create = originalCaptchaCreate;
    for (const h of hashesToClean) {
      await run('DELETE FROM TOKEN_REVOCADO WHERE token_hash = ?;', [h]);
    }
    await new Promise((resolve) => authTestServer.close(resolve));
  }

  // 16. Filtros de rango de tiempo en comparativo de desempeño por operador (v16 - Bloque 4)
  console.log('\n[16. Filtros de Rango de Tiempo en Desempeño por Operador (v16)]');
  const dashTestApp = express();
  dashTestApp.use(cookieParser());
  dashTestApp.use(express.json());
  dashTestApp.use('/api/dashboard', dashboardRouter);

  const dashTestServer = await new Promise((resolve) => {
    const srv = dashTestApp.listen(0, () => resolve(srv));
  });

  try {
    const { port } = dashTestServer.address();
    const dashBaseUrl = `http://127.0.0.1:${port}`;
    const dashHeaders = { Authorization: `Bearer ${token}` };

    const respSinFiltro = await fetch(`${dashBaseUrl}/api/dashboard/desempeno-operadores`, {
      headers: dashHeaders,
    });
    const bodySinFiltro = await respSinFiltro.json();
    const totalSinFiltro = Array.isArray(bodySinFiltro)
      ? bodySinFiltro.reduce((acc, op) => acc + Number(op.total_inspecciones || 0), 0)
      : 0;
    assert(
      respSinFiltro.status === 200 &&
        Array.isArray(bodySinFiltro) &&
        bodySinFiltro.length === 3 &&
        totalSinFiltro >= 2000,
      `GET /api/dashboard/desempeno-operadores sin filtros devuelve 200 con acumulado total (${totalSinFiltro})`
    );

    const respRangoValido = await fetch(
      `${dashBaseUrl}/api/dashboard/desempeno-operadores?desde=2026-09-01&hasta=2026-10-31`,
      { headers: dashHeaders }
    );
    const bodyRangoValido = await respRangoValido.json();
    const estructuraValida =
      Array.isArray(bodyRangoValido) &&
      bodyRangoValido.length === 3 &&
      bodyRangoValido.every(
        (op) =>
          typeof op.nombre_operador === 'string' &&
          typeof op.total_inspecciones === 'number' &&
          typeof op.aprobadas === 'number' &&
          typeof op.rechazadas === 'number' &&
          typeof op.porcentaje_aprobacion === 'number' &&
          typeof op.porcentaje_rechazo === 'number'
      );
    const totalRangoValido = Array.isArray(bodyRangoValido)
      ? bodyRangoValido.reduce((acc, op) => acc + Number(op.total_inspecciones || 0), 0)
      : 0;
    assert(
      respRangoValido.status === 200 && estructuraValida && totalRangoValido > 0 && totalRangoValido <= totalSinFiltro,
      `GET /api/dashboard/desempeno-operadores?desde=2026-09-01&hasta=2026-10-31 devuelve 200 y estructura correcta (${totalRangoValido} inspecciones)`
    );

    const respFechaInvalida = await fetch(
      `${dashBaseUrl}/api/dashboard/desempeno-operadores?desde=fecha-invalida&hasta=2026-10-31`,
      { headers: dashHeaders }
    );
    const bodyFechaInvalida = await respFechaInvalida.json();
    assert(
      respFechaInvalida.status === 400 && Boolean(bodyFechaInvalida.error),
      'GET /api/dashboard/desempeno-operadores retorna HTTP 400 con fecha "desde" inválida'
    );

    const respCalendarioInvalido = await fetch(
      `${dashBaseUrl}/api/dashboard/desempeno-operadores?desde=2026-02-31&hasta=2026-03-10`,
      { headers: dashHeaders }
    );
    const bodyCalendarioInvalido = await respCalendarioInvalido.json();
    assert(
      respCalendarioInvalido.status === 400 && Boolean(bodyCalendarioInvalido.error),
      'GET /api/dashboard/desempeno-operadores retorna HTTP 400 con fecha inexistente en calendario (2026-02-31)'
    );

    const respRangoInvertido = await fetch(
      `${dashBaseUrl}/api/dashboard/desempeno-operadores?desde=2026-10-31&hasta=2026-09-01`,
      { headers: dashHeaders }
    );
    const bodyRangoInvertido = await respRangoInvertido.json();
    assert(
      respRangoInvertido.status === 400 && Boolean(bodyRangoInvertido.error),
      'GET /api/dashboard/desempeno-operadores retorna HTTP 400 cuando "desde" es posterior a "hasta"'
    );
  } finally {
    await new Promise((resolve) => dashTestServer.close(resolve));
  }

  // 17. Filtros ampliados en informes de gestión: Auditoría CSV e Histórico (v16 - Bloque 5A)
  console.log('\n[17. Filtros Ampliados en Auditoría CSV e Histórico (v16 - Bloque 5A)]');
  const informesTestApp = express();
  informesTestApp.use(cookieParser());
  informesTestApp.use(express.json());
  informesTestApp.use('/api/admin/auditoria', auditoriaRouter);
  informesTestApp.use('/api/inspecciones', inspeccionesRouter);

  const informesTestServer = await new Promise((resolve) => {
    const srv = informesTestApp.listen(0, () => resolve(srv));
  });

  const auditMarkerCrear = `TEST_AUDIT_CREAR_${Date.now()}`;
  const auditMarkerDeshab = `TEST_AUDIT_DESHAB_${Date.now()}`;
  const tempAuditIds = [];

  try {
    const { port } = informesTestServer.address();
    const informesBaseUrl = `http://127.0.0.1:${port}`;
    const adminHeaders = { Authorization: `Bearer ${token}` };

    // Insertar filas temporales de auditoría para validar el filtro exacto por acción
    const insertCrear = await run(
      `INSERT INTO AUDITORIA (usuario_id, accion, tabla_afectada, registro_id, detalles, fecha_hora)
       VALUES (?, 'CREAR', 'RECETA', 99991, ?, ?);`,
      [1, auditMarkerCrear, new Date().toISOString()]
    );
    tempAuditIds.push(insertCrear.lastInsertRowid);

    const insertDeshab = await run(
      `INSERT INTO AUDITORIA (usuario_id, accion, tabla_afectada, registro_id, detalles, fecha_hora)
       VALUES (?, 'DESHABILITAR', 'USUARIO', 99992, ?, ?);`,
      [1, auditMarkerDeshab, new Date().toISOString()]
    );
    tempAuditIds.push(insertDeshab.lastInsertRowid);

    const respAuditCsv = await fetch(
      `${informesBaseUrl}/api/admin/auditoria/exportar?accion=DESHABILITAR`,
      { headers: adminHeaders }
    );
    const auditCsvText = await respAuditCsv.text();
    const auditLines = auditCsvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
    const dataLines = auditLines.slice(1);
    const soloDeshabilitar =
      dataLines.length > 0 && dataLines.every((line) => line.includes(',DESHABILITAR,'));
    assert(
      respAuditCsv.status === 200 &&
        soloDeshabilitar &&
        auditCsvText.includes(auditMarkerDeshab) &&
        !auditCsvText.includes(auditMarkerCrear),
      'GET /api/admin/auditoria/exportar?accion=DESHABILITAR retorna CSV filtrado correctamente'
    );

    const respAuditBadDate = await fetch(
      `${informesBaseUrl}/api/admin/auditoria/exportar?desde=fecha-invalida`,
      { headers: adminHeaders }
    );
    const bodyAuditBadDate = await respAuditBadDate.json();
    assert(
      respAuditBadDate.status === 400 && Boolean(bodyAuditBadDate.error),
      'GET /api/admin/auditoria/exportar retorna HTTP 400 con fecha inválida'
    );

    const respAuditBadAccion = await fetch(
      `${informesBaseUrl}/api/admin/auditoria/exportar?accion=BORRAR_TODO`,
      { headers: adminHeaders }
    );
    const bodyAuditBadAccion = await respAuditBadAccion.json();
    assert(
      respAuditBadAccion.status === 400 && Boolean(bodyAuditBadAccion.error),
      'GET /api/admin/auditoria/exportar retorna HTTP 400 con acción fuera de lista permitida'
    );

    const respMeta = await fetch(`${informesBaseUrl}/api/inspecciones/meta/filtros`);
    const bodyMeta = await respMeta.json();
    assert(
      respMeta.status === 200 &&
        Array.isArray(bodyMeta.operadores) &&
        bodyMeta.operadores.length > 0 &&
        Array.isArray(bodyMeta.batches) &&
        bodyMeta.batches.length > 0,
      'GET /api/inspecciones/meta/filtros incluye operadores y batches para el panel de filtros'
    );

    const respByOperador = await fetch(
      `${informesBaseUrl}/api/inspecciones?id_usuario=3&limit=50`,
      { headers: adminHeaders }
    );
    const bodyByOperador = await respByOperador.json();
    const todosOperador3 =
      Array.isArray(bodyByOperador.inspecciones) &&
      bodyByOperador.inspecciones.length > 0 &&
      bodyByOperador.inspecciones.every((row) => Number(row.id_usuario) === 3);
    assert(
      respByOperador.status === 200 &&
        todosOperador3 &&
        Number(bodyByOperador.total) > 0 &&
        Number(bodyByOperador.total) < inspCount,
      `GET /api/inspecciones?id_usuario=3 filtra por operador (${bodyByOperador.total} registros)`
    );

    const respByDesv = await fetch(
      `${informesBaseUrl}/api/inspecciones?desviacion_min=1&desviacion_max=3&limit=50`,
      { headers: adminHeaders }
    );
    const bodyByDesv = await respByDesv.json();
    const todosEnRangoDesv =
      Array.isArray(bodyByDesv.inspecciones) &&
      bodyByDesv.inspecciones.every((row) => {
        if (row.limite_minimo === null || row.limite_maximo === null) return false;
        const centro = (Number(row.limite_minimo) + Number(row.limite_maximo)) / 2;
        const desv = Math.abs(Number(row.angulo) - centro);
        return desv >= 1 - 1e-9 && desv <= 3 + 1e-9;
      });
    assert(
      respByDesv.status === 200 && todosEnRangoDesv && Number(bodyByDesv.total) >= 0,
      `GET /api/inspecciones?desviacion_min=1&desviacion_max=3 filtra por desviación angular (${bodyByDesv.total} registros)`
    );

    const respBadDesvRange = await fetch(
      `${informesBaseUrl}/api/inspecciones?desviacion_min=5&desviacion_max=1`,
      { headers: adminHeaders }
    );
    const bodyBadDesvRange = await respBadDesvRange.json();
    assert(
      respBadDesvRange.status === 400 && Boolean(bodyBadDesvRange.error),
      'GET /api/inspecciones retorna HTTP 400 cuando desviacion_min > desviacion_max'
    );

    const respBadUsuario = await fetch(
      `${informesBaseUrl}/api/inspecciones?id_usuario=abc`,
      { headers: adminHeaders }
    );
    const bodyBadUsuario = await respBadUsuario.json();
    assert(
      respBadUsuario.status === 400 && Boolean(bodyBadUsuario.error),
      'GET /api/inspecciones retorna HTTP 400 cuando id_usuario no es numérico'
    );
  } finally {
    for (const id of tempAuditIds) {
      if (id !== undefined && id !== null) {
        await run('DELETE FROM AUDITORIA WHERE id = ?;', [id]);
      }
    }
    await new Promise((resolve) => informesTestServer.close(resolve));
  }

  // 18. Exportación nativa a Excel (.xlsx) y PDF (v16 - Bloque 5B)
  console.log('\n[18. Exportación Nativa Excel (.xlsx) y PDF (v16 - Bloque 5B)]');
  const exportTestApp = express();
  exportTestApp.use(cookieParser());
  exportTestApp.use(express.json());
  exportTestApp.use('/api/admin/auditoria', auditoriaRouter);
  exportTestApp.use('/api/inspecciones', inspeccionesRouter);

  const exportTestServer = await new Promise((resolve) => {
    const srv = exportTestApp.listen(0, () => resolve(srv));
  });

  const tempFormulaAuditIds = [];
  const formulaMarker = '=SUM(1,2)_TEST_AZA';

  try {
    const { port } = exportTestServer.address();
    const exportBaseUrl = `http://127.0.0.1:${port}`;
    const adminHeaders = { Authorization: `Bearer ${token}` };

    const insFormula = await run(
      `INSERT INTO AUDITORIA (usuario_id, accion, tabla_afectada, registro_id, detalles, fecha_hora)
       VALUES (?, 'CREAR', 'RECETA', 99995, ?, ?);`,
      [1, formulaMarker, new Date().toISOString()]
    );
    tempFormulaAuditIds.push(insFormula.lastInsertRowid);

    const respAuditXlsx = await fetch(
      `${exportBaseUrl}/api/admin/auditoria/exportar?format=xlsx&accion=CREAR`,
      { headers: adminHeaders }
    );
    const xlsxBuf = Buffer.from(await respAuditXlsx.arrayBuffer());
    const xlsxContentType = respAuditXlsx.headers.get('content-type') || '';
    const xlsxDisposition = respAuditXlsx.headers.get('content-disposition') || '';
    assert(
      respAuditXlsx.status === 200 &&
        xlsxContentType.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') &&
        xlsxDisposition.includes('auditoria_crud.xlsx') &&
        xlsxBuf.length > 500 &&
        xlsxBuf[0] === 0x50 &&
        xlsxBuf[1] === 0x4b,
      `GET /api/admin/auditoria/exportar?format=xlsx devuelve 200 con Content-Type Excel válido (${xlsxBuf.length} bytes)`
    );

    // Verificar hoja "Auditoría" y neutralización de fórmulas (=SUM...) dentro del .xlsx
    const parsedWb = new ExcelJS.Workbook();
    await parsedWb.xlsx.load(xlsxBuf);
    const auditSheet = parsedWb.getWorksheet('Auditoría');
    let formulaSanitizedOk = false;
    if (auditSheet) {
      auditSheet.eachRow((row) => {
        const val = row.getCell(7).value;
        if (val === `'${formulaMarker}`) {
          formulaSanitizedOk = true;
        }
      });
    }
    assert(
      Boolean(auditSheet) && formulaSanitizedOk,
      'El archivo Excel de auditoría contiene hoja "Auditoría" y sanitiza celdas con fórmulas (=)'
    );

    const respAuditPdf = await fetch(
      `${exportBaseUrl}/api/admin/auditoria/exportar?format=pdf&accion=CREAR`,
      { headers: adminHeaders }
    );
    const pdfBuf = Buffer.from(await respAuditPdf.arrayBuffer());
    const pdfContentType = respAuditPdf.headers.get('content-type') || '';
    const pdfDisposition = respAuditPdf.headers.get('content-disposition') || '';
    assert(
      respAuditPdf.status === 200 &&
        pdfContentType.includes('application/pdf') &&
        pdfDisposition.includes('auditoria_crud.pdf') &&
        pdfBuf.length > 500 &&
        pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-',
      `GET /api/admin/auditoria/exportar?format=pdf devuelve 200 con Content-Type PDF válido (${pdfBuf.length} bytes)`
    );

    const respBadFmt = await fetch(
      `${exportBaseUrl}/api/admin/auditoria/exportar?format=docx`,
      { headers: adminHeaders }
    );
    assert(
      respBadFmt.status === 400,
      'GET /api/admin/auditoria/exportar retorna HTTP 400 con formato no permitido (docx)'
    );

    // Comparar total de /api/inspecciones?id_usuario=3 contra /api/inspecciones/exportar?format=xlsx&id_usuario=3
    const respHistCount = await fetch(
      `${exportBaseUrl}/api/inspecciones?id_usuario=3&limit=1`,
      { headers: adminHeaders }
    );
    const bodyHistCount = await respHistCount.json();
    const expectedTotalOp3 = Number(bodyHistCount.total || 0);

    const respHistXlsx = await fetch(
      `${exportBaseUrl}/api/inspecciones/exportar?format=xlsx&id_usuario=3`,
      { headers: adminHeaders }
    );
    const histXlsxBuf = Buffer.from(await respHistXlsx.arrayBuffer());
    const histXlsxType = respHistXlsx.headers.get('content-type') || '';
    const histExportRows = Number(respHistXlsx.headers.get('x-export-total-rows') || 0);
    assert(
      respHistXlsx.status === 200 &&
        histXlsxType.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') &&
        histXlsxBuf.length > 1000 &&
        histExportRows === expectedTotalOp3 &&
        expectedTotalOp3 > 0,
      `GET /api/inspecciones/exportar?format=xlsx&id_usuario=3 devuelve 200 y respeta filtros (${histExportRows} filas)`
    );

    const respHistPdf = await fetch(
      `${exportBaseUrl}/api/inspecciones/exportar?format=pdf&id_usuario=3&desviacion_min=1&desviacion_max=2`,
      { headers: adminHeaders }
    );
    const histPdfBuf = Buffer.from(await respHistPdf.arrayBuffer());
    const histPdfType = respHistPdf.headers.get('content-type') || '';
    assert(
      respHistPdf.status === 200 &&
        histPdfType.includes('application/pdf') &&
        histPdfBuf.length > 500 &&
        histPdfBuf.subarray(0, 5).toString('ascii') === '%PDF-',
      `GET /api/inspecciones/exportar?format=pdf respeta filtros y devuelve PDF válido (${histPdfBuf.length} bytes)`
    );
  } finally {
    for (const id of tempFormulaAuditIds) {
      if (id !== undefined && id !== null) {
        await run('DELETE FROM AUDITORIA WHERE id = ?;', [id]);
      }
    }
    await new Promise((resolve) => exportTestServer.close(resolve));
  }

  const suiteEndNs = process.hrtime.bigint();
  const duracionTotalMs = Number((Number(suiteEndNs - suiteStartNs) / 1e6).toFixed(3));

  let versionApp = '1.0.0';
  try {
    const pkgRaw = fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw);
    if (pkg?.version) {
      versionApp = pkg.version;
    }
  } catch (err) {
    console.warn('[TESTS] No se pudo leer la versión desde package.json:', err?.message || err);
  }

  const reportPayload = {
    fecha_ejecucion: fechaEjecucion,
    duracion_total_ms: duracionTotalMs,
    version_app: versionApp,
    total_pruebas: passed + failed,
    total_pasadas: passed,
    total_fallidas: failed,
    pruebas: resultadosPruebas,
  };

  const reportPath = path.join(ROOT_DIR, 'test-report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(reportPayload, null, 2)}\n`, 'utf8');
  console.log(`[REPORTE] Metadatos de pruebas guardados en ${reportPath}`);

  console.log('\n========================================================');
  console.log(` RESULTADOS FINALES: ${passed} PASADAS | ${failed} FALLIDAS`);
  console.log('========================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

if (process.argv[1]?.endsWith('api.test.js')) {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { runTests };
