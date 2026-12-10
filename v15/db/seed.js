import bcrypt from 'bcryptjs';
import { queryOne, exec, batch } from '../backend/config/db.js';
import { generarCorrelativoLote, generarCorrelativoBatch } from '../backend/shared/helpers/correlativoHelper.js';

const TOTAL_LOTES = 125;
const BATCHES_POR_LOTE = 4;
const TOTAL_INSPECCIONES = 5000;
const TOTAL_OBSERVACIONES = 500;

export async function seedDatabase(force = false) {
  const countRes = await queryOne('SELECT COUNT(*) as count FROM INSPECCION;');
  const existingCount = countRes ? Number(countRes.count) : 0;

  if (existingCount >= TOTAL_INSPECCIONES && !force) {
    console.log(`[SEED] La base de datos ya contiene ${existingCount} inspecciones. Omitiendo seed.`);
    return;
  }

  console.log(`[SEED] Iniciando población de datos para Aceros AZA (${TOTAL_INSPECCIONES.toLocaleString('es-CL')} inspecciones)...`);
  console.time('[SEED] Tiempo total de inserción');

  await exec(`
    PRAGMA foreign_keys = OFF;
    DELETE FROM AUDITORIA;
    DELETE FROM OBSERVACION;
    DELETE FROM INSPECCION;
    DELETE FROM BATCH;
    DELETE FROM LOTE;
    DELETE FROM RECETA;
    DELETE FROM TURNO;
    DELETE FROM USUARIO;
    DELETE FROM ROL;
    DELETE FROM sqlite_sequence;
    PRAGMA foreign_keys = ON;
  `);

  // 1. ROLES
  await batch([
    { sql: 'INSERT INTO ROL (id_rol, nombre) VALUES (?, ?);', args: [1, 'Administrador'] },
    { sql: 'INSERT INTO ROL (id_rol, nombre) VALUES (?, ?);', args: [2, 'Supervisor'] },
    { sql: 'INSERT INTO ROL (id_rol, nombre) VALUES (?, ?);', args: [3, 'Operador'] }
  ]);

  // 2. USUARIOS (5 usuarios de prueba con hash bcrypt)
  const salt = bcrypt.genSaltSync(10);
  const hashAdmin = bcrypt.hashSync('admin123', salt);
  const hashSuper = bcrypt.hashSync('super123', salt);
  const hashOper = bcrypt.hashSync('oper123', salt);

  const insertUserSql = `
    INSERT INTO USUARIO (id_usuario, id_rol, nombre_usuario, rut, apellido, password_hash, habilitado, intentos_fallidos)
    VALUES (?, ?, ?, ?, ?, ?, 1, 0);
  `;
  await batch([
    { sql: insertUserSql, args: [1, 1, 'admin', '11.111.111-1', 'Mancilla', hashAdmin] },
    { sql: insertUserSql, args: [2, 2, 'supervisor', '12.222.222-2', 'Castro', hashSuper] },
    { sql: insertUserSql, args: [3, 3, 'operador1', '13.333.333-3', 'Soto', hashOper] },
    { sql: insertUserSql, args: [4, 3, 'operador2', '14.444.444-4', 'Vargas', hashOper] },
    { sql: insertUserSql, args: [5, 3, 'operador3', '15.555.555-5', 'Navarro', hashOper] }
  ]);

  // 3. RECETAS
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
  await batch(
    recetas.map((r) => ({
      sql: insertRecetaSql,
      args: [r.id, r.nombre, r.min, r.max, r.desde, r.hasta]
    }))
  );

  // 4. TURNOS
  await batch([
    { sql: 'INSERT INTO TURNO (id_turno, nombre, hora_inicio, hora_fin) VALUES (?, ?, ?, ?);', args: [1, 'Mañana', '08:00', '16:00'] },
    { sql: 'INSERT INTO TURNO (id_turno, nombre, hora_inicio, hora_fin) VALUES (?, ?, ?, ?);', args: [2, 'Tarde', '16:00', '00:00'] },
    { sql: 'INSERT INTO TURNO (id_turno, nombre, hora_inicio, hora_fin) VALUES (?, ?, ?, ?);', args: [3, 'Noche', '00:00', '08:00'] }
  ]);

  // 5. LOTES (125 lotes con operador responsable asignado y correlativo semántico)
  const now = new Date('2026-10-12T10:00:00Z');
  const lotesFechas = [];
  const lotesMeta = [];
  const loteStmts = [];
  const operadoresIds = [3, 4, 5];
  const turnosNombre = { 1: 'Mañana', 2: 'Tarde', 3: 'Noche' };
  const insertLoteSql = 'INSERT INTO LOTE (id_lote, id_turno, id_usuario, correlativo, fecha_creacion) VALUES (?, ?, ?, ?, ?);';

  for (let l = 1; l <= TOTAL_LOTES; l++) {
    const turnoId = ((l - 1) % 3) + 1;
    const turnoNombre = turnosNombre[turnoId];
    const idUsuario = operadoresIds[Math.floor(Math.random() * operadoresIds.length)];
    const daysAgo = Math.floor(((TOTAL_LOTES - l) / TOTAL_LOTES) * 60);
    const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const correlativo = generarCorrelativoLote(date, turnoId, turnoNombre, l);
    const isoDate = date.toISOString();
    lotesFechas.push(isoDate);
    lotesMeta.push({ date, turnoId, turnoNombre });
    loteStmts.push({ sql: insertLoteSql, args: [l, turnoId, idUsuario, correlativo, isoDate] });
  }
  await batch(loteStmts);

  // 6. BATCHES (500 batches: 4 por lote con correlativo semántico consistente con su lote)
  const letras = ['A', 'B', 'C', 'D'];
  let batchIdCounter = 1;
  const batchStmts = [];
  const insertBatchSql = 'INSERT INTO BATCH (id_batch, id_lote, correlativo) VALUES (?, ?, ?);';

  for (let l = 1; l <= TOTAL_LOTES; l++) {
    const meta = lotesMeta[l - 1];
    for (let b = 0; b < BATCHES_POR_LOTE; b++) {
      const correlativo = generarCorrelativoBatch(meta.date, meta.turnoId, meta.turnoNombre, l, letras[b]);
      batchStmts.push({ sql: insertBatchSql, args: [batchIdCounter, l, correlativo] });
      batchIdCounter++;
    }
  }
  await batch(batchStmts);

  // 7. INSPECCIONES (5.000 inspecciones simuladas para pruebas de rendimiento)
  console.log(`[SEED] Generando ${TOTAL_INSPECCIONES.toLocaleString('es-CL')} inspecciones simuladas...`);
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
        if (salirPorAbajo) {
          angulo = parseFloat((rec.min - 0.2 - random() * 1.8).toFixed(2));
        } else {
          angulo = parseFloat((rec.max + 0.2 + random() * 1.8).toFixed(2));
        }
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

  for (let idx = 0; idx < inspStmts.length; idx += 500) {
    await batch(inspStmts.slice(idx, idx + 500));
  }

  // 8. OBSERVACIONES (500 observaciones asociadas)
  console.log(`[SEED] Generando ${TOTAL_OBSERVACIONES} observaciones asociadas...`);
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
    let inspSelected;
    if (random() < 0.7 && inspeccionesElegibles.length > 0) {
      inspSelected = inspeccionesElegibles[Math.floor(random() * inspeccionesElegibles.length)];
    } else {
      inspSelected = inspeccionesNormales[Math.floor(random() * inspeccionesNormales.length)];
    }

    const idUsuario = random() < 0.65 ? 2 : 3 + Math.floor(random() * 3);
    const texto = textosObservacion[Math.floor(random() * textosObservacion.length)];
    const obsDate = new Date(now.getTime() - Math.floor(random() * 45) * 24 * 3600 * 1000);
    const fechaHora = obsDate.toISOString();

    obsStmts.push({ sql: insertObsSql, args: [o, inspSelected.id, idUsuario, texto, fechaHora] });
  }
  await batch(obsStmts);

  console.timeEnd('[SEED] Tiempo total de inserción');
  console.log(`[SEED] Población completada con éxito:
  - 3 Roles
  - 5 Usuarios de prueba
  - 5 Recetas de trefilado
  - 3 Turnos
  - ${TOTAL_LOTES} Lotes
  - ${TOTAL_LOTES * BATCHES_POR_LOTE} Batches (${BATCHES_POR_LOTE} por lote)
  - ${TOTAL_INSPECCIONES.toLocaleString('es-CL')} Inspecciones (con estados calculados e inmutables)
  - ${TOTAL_OBSERVACIONES} Observaciones`);
}

if (process.argv[1]?.endsWith('seed.js')) {
  seedDatabase(true).catch(console.error);
}
