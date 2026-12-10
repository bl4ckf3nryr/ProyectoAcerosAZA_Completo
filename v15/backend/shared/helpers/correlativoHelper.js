/**
 * Helper para generar correlativos semánticos de Lote y Batch ("Códigos que hablan")
 * Formato Lote : LOT-{YYYYMMDD}-{Turno}-{NumeroSecuencial} (ej. LOT-20261012-M-050)
 * Formato Batch: BAT-{YYYYMMDD}-{Turno}-{NumeroLote}-{LetraBatch} (ej. BAT-20261012-M-050-A)
 * Turno: M (Mañana), T (Tarde), N (Noche)
 */

const MAPA_TURNOS_POR_ID = {
  1: 'M',
  2: 'T',
  3: 'N',
};

export function obtenerCodigoTurno(idTurno, nombreTurno = '') {
  const nombreNormalizado = String(nombreTurno || '').trim().toLowerCase();
  if (nombreNormalizado.startsWith('m')) return 'M';
  if (nombreNormalizado.startsWith('t')) return 'T';
  if (nombreNormalizado.startsWith('n')) return 'N';
  return MAPA_TURNOS_POR_ID[Number(idTurno)] || 'M';
}

export function formatearFechaYYYYMMDD(fechaInput = new Date()) {
  const fecha = fechaInput instanceof Date ? fechaInput : new Date(fechaInput);
  if (Number.isNaN(fecha.getTime())) {
    return new Date().toISOString().slice(0, 10).replace(/-/g, '');
  }
  return fecha.toISOString().slice(0, 10).replace(/-/g, '');
}

export function generarCorrelativoLote(fecha, idTurno, nombreTurno, numeroSecuencial) {
  const yyyymmdd = formatearFechaYYYYMMDD(fecha);
  const codigoTurno = obtenerCodigoTurno(idTurno, nombreTurno);
  const seq = String(Number(numeroSecuencial) || 1).padStart(3, '0');
  return `LOT-${yyyymmdd}-${codigoTurno}-${seq}`;
}

export function generarCorrelativoBatch(fecha, idTurno, nombreTurno, numeroLote, letraBatch = 'A') {
  const yyyymmdd = formatearFechaYYYYMMDD(fecha);
  const codigoTurno = obtenerCodigoTurno(idTurno, nombreTurno);
  const seq = String(Number(numeroLote) || 1).padStart(3, '0');
  const letra = String(letraBatch || 'A').trim().toUpperCase();
  return `BAT-${yyyymmdd}-${codigoTurno}-${seq}-${letra}`;
}
