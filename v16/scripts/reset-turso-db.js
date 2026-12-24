/**
 * Script de utilidad para desarrollo local (v14/v16):
 * Reinicia por completo una base de datos en Turso (DROP + CREATE + SEED)
 * utilizando @libsql/client y el esquema oficial db/migrations/001_init.sql.
 *
 * Uso manual desde computador local:
 *   node scripts/reset-turso-db.js
 *
 * Para poblar la base de producción por primera vez de forma controlada:
 *   NODE_ENV=production node scripts/reset-turso-db.js --force-prod
 *
 * NOTA: Sin el flag explícito --force-prod, la ejecución permanece bloqueada
 * cuando NODE_ENV=production o RENDER=true.
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { createClient } from '@libsql/client';

dotenv.config();

const MIGRATION_SQL_PATH = path.resolve(process.cwd(), 'db', 'migrations', '001_init.sql');

function resolveTursoCredentials() {
  const nodeEnv = (process.env.NODE_ENV || 'development').trim().toLowerCase();
  const fallbackUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const fallbackToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

  if (nodeEnv === 'development') {
    const devUrl = (process.env.TURSO_DATABASE_URL_DEV || '').trim();
    const devToken = (process.env.TURSO_AUTH_TOKEN_DEV || '').trim();
    if (devUrl && (devToken || devUrl.startsWith('file:'))) {
      return {
        url: devUrl,
        authToken: devToken,
        envLabel: 'development',
        urlVar: 'TURSO_DATABASE_URL_DEV',
        tokenVar: 'TURSO_AUTH_TOKEN_DEV',
        usedFallback: false,
      };
    }
    console.warn(
      '[WARN] Variables TURSO_DATABASE_URL_DEV/TURSO_AUTH_TOKEN_DEV no definidas para NODE_ENV=development. Usando fallback a TURSO_DATABASE_URL/TURSO_AUTH_TOKEN.'
    );
    return {
      url: fallbackUrl,
      authToken: fallbackToken,
      envLabel: 'development',
      urlVar: 'TURSO_DATABASE_URL',
      tokenVar: 'TURSO_AUTH_TOKEN',
      usedFallback: true,
    };
  }

  if (nodeEnv === 'test') {
    const testUrl = (process.env.TURSO_DATABASE_URL_TEST || '').trim();
    const testToken = (process.env.TURSO_AUTH_TOKEN_TEST || '').trim();
    if (testUrl && (testToken || testUrl.startsWith('file:'))) {
      return {
        url: testUrl,
        authToken: testToken,
        envLabel: 'test',
        urlVar: 'TURSO_DATABASE_URL_TEST',
        tokenVar: 'TURSO_AUTH_TOKEN_TEST',
        usedFallback: false,
      };
    }
    console.warn(
      '[WARN] Variables TURSO_DATABASE_URL_TEST/TURSO_AUTH_TOKEN_TEST no definidas para NODE_ENV=test. Usando fallback a TURSO_DATABASE_URL/TURSO_AUTH_TOKEN.'
    );
    return {
      url: fallbackUrl,
      authToken: fallbackToken,
      envLabel: 'test',
      urlVar: 'TURSO_DATABASE_URL',
      tokenVar: 'TURSO_AUTH_TOKEN',
      usedFallback: true,
    };
  }

  return {
    url: fallbackUrl,
    authToken: fallbackToken,
    envLabel: nodeEnv,
    urlVar: 'TURSO_DATABASE_URL',
    tokenVar: 'TURSO_AUTH_TOKEN',
    usedFallback: false,
  };
}

// Orden estricto de eliminación respetando claves foráneas (hijos antes que padres)
const TABLES_DROP_ORDER = [
  'AUDITORIA',
  'OBSERVACION',
  'INSPECCION',
  'BATCH',
  'LOTE',
  'RECETA',
  'USUARIO',
  'TURNO',
  'ROL'
];

const BATCH_CHUNK_SIZE = 500;
const TOTAL_LOTES = 125;
const BATCHES_POR_LOTE = 4;
const TOTAL_INSPECCIONES = 5000;
const TOTAL_OBSERVACIONES = 500;

const MAPA_TURNOS = { 1: 'M', 2: 'T', 3: 'N' };

function generarCorrelativoLote(date, turnoId, numeroSecuencial) {
  const yyyymmdd = date.toISOString().slice(0, 10).replace(/-/g, '');
  const codigoTurno = MAPA_TURNOS[Number(turnoId)] || 'M';
  const seq = String(numeroSecuencial).padStart(3, '0');
  return `LOT-${yyyymmdd}-${codigoTurno}-${seq}`;
}

function generarCorrelativoBatch(date, turnoId, numeroLote, letraBatch) {
  const yyyymmdd = date.toISOString().slice(0, 10).replace(/-/g, '');
  const codigoTurno = MAPA_TURNOS[Number(turnoId)] || 'M';
  const seq = String(numeroLote).padStart(3, '0');
  return `BAT-${yyyymmdd}-${codigoTurno}-${seq}-${letraBatch}`;
}

async function executeBatchesInChunks(client, statements) {
  for (let i = 0; i < statements.length; i += BATCH_CHUNK_SIZE) {
    const chunk = statements.slice(i, i + BATCH_CHUNK_SIZE);
    await client.batch(chunk, 'write');
  }
}

async function resetTursoDatabase() {
  console.log('====================================================================');
  console.log(' REINICIO COMPLETO DE BASE DE DATOS TURSO (DROP + CREATE + SEED)');
  console.log(' Sistema Web de Monitoreo y Trazabilidad del Trefilado — Aceros AZA');
  console.log('====================================================================\n');

  const cliArgs = process.argv.slice(2);
  const forceProd = cliArgs.includes('--force-prod');
  const isProductionEnv = process.env.RENDER === 'true' || process.env.NODE_ENV === 'production';

  if (isProductionEnv && !forceProd) {
    console.error('[SEGURIDAD] Ejecución bloqueada: este script no se ejecuta en producción por defecto (NODE_ENV=production o RENDER=true).');
    console.error('            Para una inicialización controlada, pase el flag explícito --force-prod:');
    console.error('            NODE_ENV=production node scripts/reset-turso-db.js --force-prod');
    process.exit(1);
  }

  if (isProductionEnv && forceProd) {
    console.warn('[ADVERTENCIA] Flag explícito --force-prod detectado. Ejecutando reinicio completo en ambiente de PRODUCCIÓN.');
    console.warn('              Esta operación eliminará y volverá a crear todas las tablas de la base destino.\n');
  }

  const {
    url: activeUrl,
    authToken: activeToken,
    envLabel,
    urlVar,
    tokenVar,
    usedFallback,
  } = resolveTursoCredentials();

  if (!activeUrl) {
    const fallbackHint = urlVar !== 'TURSO_DATABASE_URL' ? ' (o TURSO_DATABASE_URL)' : '';
    console.error(`[ERROR] Falta la variable ${urlVar}${fallbackHint} en el archivo .env.`);
    console.error(`        Ejemplo: ${urlVar}=libsql://tu-db-${envLabel}.turso.io`);
    process.exit(1);
  }

  const isLocalFile = activeUrl.startsWith('file:');
  if (!isLocalFile && !activeToken) {
    const fallbackHint = tokenVar !== 'TURSO_AUTH_TOKEN' ? ' (o TURSO_AUTH_TOKEN)' : '';
    console.error(`[ERROR] Falta la variable ${tokenVar}${fallbackHint} en el archivo .env.`);
    process.exit(1);
  }

  if (!fs.existsSync(MIGRATION_SQL_PATH)) {
    console.error(`[ERROR] No se encontró el archivo DDL en: ${MIGRATION_SQL_PATH}`);
    process.exit(1);
  }

  // 1. Conectar a Turso
  console.log(
    `[1/5] Conectando a Turso [ambiente: ${envLabel}${usedFallback ? ' (fallback)' : ''}] (${activeUrl})...`
  );
  const clientConfig = { url: activeUrl };
  if (activeToken) {
    clientConfig.authToken = activeToken;
  }
  const client = createClient(clientConfig);
  await client.execute('SELECT 1;');
  console.log('      Conexión establecida exitosamente.\n');

  // 2. Eliminar tablas existentes en orden seguro de Foreign Keys
  console.log('[2/5] Eliminando tablas existentes en orden seguro (FK)...');
  for (const table of TABLES_DROP_ORDER) {
    await client.execute(`DROP TABLE IF EXISTS "${table}";`);
    console.log(`      - Tabla ${table} eliminada (si existía).`);
  }
  console.log('');

  // 3. Recrear esquema DDL desde 001_init.sql
  console.log('[3/5] Creando tablas e índices desde db/migrations/001_init.sql...');
  const ddl = fs.readFileSync(MIGRATION_SQL_PATH, 'utf-8');
  await client.executeMultiple(ddl);
  console.log('      Esquema DDL recreado correctamente.\n');

  // 4. Poblar datos iniciales (Seed completo equivalente a db/seed.js)
  console.log(`[4/5] Insertando datos iniciales (${TOTAL_INSPECCIONES.toLocaleString('es-CL')} inspecciones)...`);
  console.time('[TURSO RESET] Tiempo total de inserción');

  // 4.1 ROLES
  await client.batch(
    [
      { sql: 'INSERT INTO ROL (id_rol, nombre) VALUES (?, ?);', args: [1, 'Administrador'] },
      { sql: 'INSERT INTO ROL (id_rol, nombre) VALUES (?, ?);', args: [2, 'Supervisor'] },
      { sql: 'INSERT INTO ROL (id_rol, nombre) VALUES (?, ?);', args: [3, 'Operador'] }
    ],
    'write'
  );
  console.log('      ✓ 3 Roles insertados.');

  // 4.2 USUARIOS
  const salt = bcrypt.genSaltSync(10);
  const hashAdmin = bcrypt.hashSync('admin123', salt);
  const hashSuper = bcrypt.hashSync('super123', salt);
  const hashOper = bcrypt.hashSync('oper123', salt);

  const insertUserSql = `
    INSERT INTO USUARIO (id_usuario, id_rol, nombre_usuario, rut, apellido, password_hash, habilitado, intentos_fallidos)
    VALUES (?, ?, ?, ?, ?, ?, 1, 0);
  `;
  await client.batch(
    [
      { sql: insertUserSql, args: [1, 1, 'admin', '11.111.111-1', 'Castro', hashAdmin] },
      { sql: insertUserSql, args: [2, 2, 'supervisor', '12.222.222-2', 'Castro', hashSuper] },
      { sql: insertUserSql, args: [3, 3, 'operador1', '13.333.333-3', 'Soto', hashOper] },
      { sql: insertUserSql, args: [4, 3, 'operador2', '14.444.444-4', 'Vargas', hashOper] },
      { sql: insertUserSql, args: [5, 3, 'operador3', '15.555.555-5', 'Navarro', hashOper] }
    ],
    'write'
  );
  console.log('      ✓ 5 Usuarios insertados.');

  // 4.3 RECETAS
  const recetas = [
    {
      id: 1,
      nombre: 'Alambrón 5.5mm Grado 1008',
      min: 12.0,
      max: 14.5,
      desde: '2026-01-01T00:00:00Z',
      hasta: null
    },
    {
      id: 2,
      nombre: 'Alambre Galvanizado 2.2mm',
      min: 10.5,
      max: 13.0,
      desde: '2026-01-01T00:00:00Z',
      hasta: null
    },
    {
      id: 3,
      nombre: 'Barra Trefilada Alta Resistencia 8.0mm',
      min: 14.0,
      max: 16.5,
      desde: '2026-01-01T00:00:00Z',
      hasta: null
    },
    {
      id: 4,
      nombre: 'Alambre Recocido Industrial 3.0mm',
      min: 11.0,
      max: 13.5,
      desde: '2026-01-01T00:00:00Z',
      hasta: null
    },
    {
      id: 5,
      nombre: 'Micro-alambre Especial 1.2mm (Versión Histórica)',
      min: 9.0,
      max: 11.5,
      desde: '2025-06-01T00:00:00Z',
      hasta: '2026-02-15T23:59:59Z'
    }
  ];

  const insertRecetaSql = `
    INSERT INTO RECETA (id_receta, nombre_receta, limite_minimo, limite_maximo, vigente_desde, vigente_hasta)
    VALUES (?, ?, ?, ?, ?, ?);
  `;
  await client.batch(
    recetas.map((r) => ({
      sql: insertRecetaSql,
      args: [r.id, r.nombre, r.min, r.max, r.desde, r.hasta]
    })),
    'write'
  );
  console.log('      ✓ 5 Recetas insertadas.');

  // 4.4 TURNOS
  await client.batch(
    [
      { sql: 'INSERT INTO TURNO (id_turno, nombre, hora_inicio, hora_fin) VALUES (?, ?, ?, ?);', args: [1, 'Mañana', '08:00', '16:00'] },
      { sql: 'INSERT INTO TURNO (id_turno, nombre, hora_inicio, hora_fin) VALUES (?, ?, ?, ?);', args: [2, 'Tarde', '16:00', '00:00'] },
      { sql: 'INSERT INTO TURNO (id_turno, nombre, hora_inicio, hora_fin) VALUES (?, ?, ?, ?);', args: [3, 'Noche', '00:00', '08:00'] }
    ],
    'write'
  );
  console.log('      ✓ 3 Turnos insertados.');

  // 4.5 LOTES (125 lotes con operador responsable asignado y correlativo semántico)
  const now = new Date('2026-10-12T10:00:00Z');
  const lotesFechas = [];
  const lotesMeta = [];
  const loteStmts = [];
  const operadoresIds = [3, 4, 5];
  const insertLoteSql = 'INSERT INTO LOTE (id_lote, id_turno, id_usuario, correlativo, fecha_creacion) VALUES (?, ?, ?, ?, ?);';

  for (let l = 1; l <= TOTAL_LOTES; l++) {
    const turnoId = ((l - 1) % 3) + 1;
    const idUsuario = operadoresIds[Math.floor(Math.random() * operadoresIds.length)];
    const daysAgo = Math.floor(((TOTAL_LOTES - l) / TOTAL_LOTES) * 60);
    const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const correlativo = generarCorrelativoLote(date, turnoId, l);
    const isoDate = date.toISOString();
    lotesFechas.push(isoDate);
    lotesMeta.push({ date, turnoId });
    loteStmts.push({ sql: insertLoteSql, args: [l, turnoId, idUsuario, correlativo, isoDate] });
  }
  await executeBatchesInChunks(client, loteStmts);
  console.log(`      ✓ ${TOTAL_LOTES} Lotes insertados.`);

  // 4.6 BATCHES (500 batches: 4 por lote con correlativo semántico consistente con su lote)
  const letras = ['A', 'B', 'C', 'D'];
  let batchIdCounter = 1;
  const batchStmts = [];
  const insertBatchSql = 'INSERT INTO BATCH (id_batch, id_lote, correlativo) VALUES (?, ?, ?);';

  for (let l = 1; l <= TOTAL_LOTES; l++) {
    const meta = lotesMeta[l - 1];
    for (let b = 0; b < BATCHES_POR_LOTE; b++) {
      const correlativo = generarCorrelativoBatch(meta.date, meta.turnoId, l, letras[b]);
      batchStmts.push({ sql: insertBatchSql, args: [batchIdCounter, l, correlativo] });
      batchIdCounter++;
    }
  }
  await executeBatchesInChunks(client, batchStmts);
  console.log(`      ✓ ${TOTAL_LOTES * BATCHES_POR_LOTE} Batches insertados.`);

  // 4.7 INSPECCIONES (5.000 inspecciones determinísticas para pruebas de rendimiento)
  console.log(`      · Generando e insertando ${TOTAL_INSPECCIONES.toLocaleString('es-CL')} inspecciones...`);
  const insertInspSql = `
    INSERT INTO INSPECCION (id_inspeccion, angulo, estado, id_lote, id_batch, id_receta, fecha_hora)
    VALUES (?, ?, ?, ?, ?, ?, ?);
  `;

  const recetasActivas = recetas.slice(0, 4);
  let seed = 42;
  function random() {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  }

  const inspeccionesCreadas = [];
  const inspStmts = [];

  for (let i = 1; i <= TOTAL_INSPECCIONES; i++) {
    const loteIndex = Math.min(TOTAL_LOTES - 1, Math.floor(((i - 1) / TOTAL_INSPECCIONES) * TOTAL_LOTES));
    const loteId = loteIndex + 1;
    const batchOffset = Math.floor(random() * BATCHES_POR_LOTE);
    const batchId = (loteId - 1) * BATCHES_POR_LOTE + batchOffset + 1;

    const loteDate = new Date(lotesFechas[loteIndex]);
    const hoursOffset = (i % 24) + random() * 4;
    const inspDate = new Date(loteDate.getTime() + hoursOffset * 3600 * 1000);
    const fechaHora = inspDate.toISOString();

    const probTipo = random();
    let idReceta = null;
    let angulo = 0;
    let estado = 'aprobado';

    if (probTipo < 0.07) {
      idReceta = null;
      angulo = parseFloat((10.0 + random() * 6.0).toFixed(2));
      estado = 'sin receta';
    } else {
      const rec = recetasActivas[Math.floor(random() * recetasActivas.length)];
      idReceta = rec.id;
      const centro = (rec.min + rec.max) / 2;
      const semiRango = (rec.max - rec.min) / 2;

      if (probTipo < 0.07 + 0.15) {
        const salirPorAbajo = random() < 0.5;
        angulo = salirPorAbajo
          ? parseFloat((rec.min - 0.2 - random() * 1.8).toFixed(2))
          : parseFloat((rec.max + 0.2 + random() * 1.8).toFixed(2));
        estado = 'rechazado';
      } else {
        const u1 = random();
        const u2 = random();
        const gaussian = Math.sqrt(-2.0 * Math.log(u1 || 0.001)) * Math.cos(2.0 * Math.PI * u2);
        const stdDev = semiRango * 0.45;
        let ang = centro + gaussian * stdDev;
        if (ang < rec.min) ang = rec.min + 0.05;
        if (ang > rec.max) ang = rec.max - 0.05;
        angulo = parseFloat(ang.toFixed(2));
        estado = 'aprobado';
      }
    }

    inspStmts.push({ sql: insertInspSql, args: [i, angulo, estado, loteId, batchId, idReceta, fechaHora] });
    inspeccionesCreadas.push({ id: i, angulo, estado, loteId });
  }

  for (let idx = 0; idx < inspStmts.length; idx += BATCH_CHUNK_SIZE) {
    await client.batch(inspStmts.slice(idx, idx + BATCH_CHUNK_SIZE), 'write');
    console.log(`        -> ${Math.min(idx + BATCH_CHUNK_SIZE, inspStmts.length)} / ${inspStmts.length} inspecciones...`);
  }
  console.log(`      ✓ ${TOTAL_INSPECCIONES.toLocaleString('es-CL')} Inspecciones insertadas.`);

  // 4.8 OBSERVACIONES (500 observaciones asociadas)
  const textosObservacion = [
    'Ángulo fuera de tolerancia por desgaste prematuro en hilera de diamante policristalino.',
    'Verificado con calibre óptico. Se autoriza reproceso para este batch del lote.',
    'Ligera variación térmica en cabezal de trefilado #3. Parámetro corregido tras reajuste.',
    'Muestra tomada al inicio de bobina tras cambio de matriz de carburo de tungsteno.',
    'Se detiene línea 10 minutos para lubricación de emulsionado y calibración de troquel.',
    'Revisión solicitada por operador de turno. Aprobado bajo criterio de tolerancia B.',
    'Ángulo dentro de tolerancia óptima. Acabado superficial de alta uniformidad.',
    'Microfisura superficial descartada en ensayo no destructivo.',
    'Cambio de cono de reducción completado. Inspección post-mantenimiento conforme.',
    'Alambre sin receta activa al momento del registro. Se coordina validación con Ingeniería metalúrgica.',
    'Tensión de bobinado reajustada para mitigar deformación angular.',
    'Lote conforme para despacho hacia planta de trefilación secundaria.'
  ];

  const insertObsSql = `
    INSERT INTO OBSERVACION (id_observacion, id_inspeccion, id_usuario, texto, fecha_hora)
    VALUES (?, ?, ?, ?, ?);
  `;

  const inspeccionesElegibles = inspeccionesCreadas.filter((insp) => insp.estado !== 'aprobado');
  const inspeccionesNormales = inspeccionesCreadas.filter((insp) => insp.estado === 'aprobado');
  const obsStmts = [];

  for (let o = 1; o <= TOTAL_OBSERVACIONES; o++) {
    const inspSelected =
      random() < 0.7 && inspeccionesElegibles.length > 0
        ? inspeccionesElegibles[Math.floor(random() * inspeccionesElegibles.length)]
        : inspeccionesNormales[Math.floor(random() * inspeccionesNormales.length)];

    const idUsuario = random() < 0.65 ? 2 : 3 + Math.floor(random() * 3);
    const texto = textosObservacion[Math.floor(random() * textosObservacion.length)];
    const obsDate = new Date(now.getTime() - Math.floor(random() * 45) * 24 * 3600 * 1000);
    const fechaHora = obsDate.toISOString();

    obsStmts.push({ sql: insertObsSql, args: [o, inspSelected.id, idUsuario, texto, fechaHora] });
  }
  await executeBatchesInChunks(client, obsStmts);
  console.log(`      ✓ ${TOTAL_OBSERVACIONES} Observaciones insertadas.`);
  console.timeEnd('[TURSO RESET] Tiempo total de inserción');
  console.log('');

  // 5. Verificación final de conteos en Turso
  console.log('[5/5] Verificando conteo final de registros en Turso...');
  const verifyTables = ['ROL', 'USUARIO', 'RECETA', 'TURNO', 'LOTE', 'BATCH', 'INSPECCION', 'OBSERVACION', 'AUDITORIA'];
  for (const t of verifyTables) {
    const res = await client.execute(`SELECT COUNT(*) as total FROM "${t}";`);
    const total = Number(res.rows[0]?.total ?? 0);
    console.log(`      - ${t.padEnd(13)}: ${total} registros`);
  }

  console.log('\nBase de datos Turso reiniciada y poblada exitosamente');
}

resetTursoDatabase().catch((err) => {
  console.error('\n[FATAL] Error al reiniciar la base de datos Turso:', err);
  process.exit(1);
});
