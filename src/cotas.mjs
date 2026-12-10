// cotas.mjs — uso por llave en ventanas de 5 h y 7 días, cota (porcentaje del cupo) y suspensión automática o manual.
//
// Regla única: una llave con uso >= cota en alguna ventana se suspende; se levanta sola cuando el uso baja.
// Suspensión manual: no se levanta sola. Forzada: el operador la reanudó aunque pase la cota.
export const VENTANA_5H = 5 * 3600e3;
export const VENTANA_SEMANA = 7 * 24 * 3600e3;

export function registrarUso(estado, llave, unidades, ahora = Date.now()) {
  (estado.uso[llave] ??= []).push({ t: ahora, u: Number(unidades) || 0 });
  estado.uso[llave] = estado.uso[llave].filter((r) => ahora - r.t < VENTANA_SEMANA);
}

const suma = (regs, desde) => regs.filter((r) => r.t >= desde).reduce((s, r) => s + r.u, 0);

export function porcentajes(estado, llave, ahora = Date.now()) {
  const regs = estado.uso[llave.nombre] ?? [];
  return {
    cincoHoras: Math.round((100 * suma(regs, ahora - VENTANA_5H)) / llave.cupo5h),
    semanal: Math.round((100 * suma(regs, ahora - VENTANA_SEMANA)) / llave.cupoSemanal),
  };
}

export function cotaDe(estado, config, nombre) {
  return { ...config.cotasPorDefecto, ...(estado.cotas[nombre] ?? {}) };
}

export function ponerCota(estado, nombre, cota) {
  const c = (estado.cotas[nombre] ??= {});
  for (const k of ['cincoHoras', 'semanal']) {
    if (cota[k] === undefined) continue;
    const v = Number(cota[k]);
    if (!(v >= 0 && v <= 100)) throw new Error(`cota ${k} fuera de 0..100`);
    c[k] = v;
  }
  return c;
}

/** Recalcula las suspensiones automáticas. Devuelve las llaves recién suspendidas. */
export function calcularSuspensiones(estado, config, llaves, ahora = Date.now()) {
  const nuevas = [];
  for (const l of llaves) {
    const s = estado.suspensiones[l.nombre];
    if (s?.manual && s.estado === 'suspendida') continue;
    const p = porcentajes(estado, l, ahora);
    const c = cotaDe(estado, config, l.nombre);
    const pasada = p.cincoHoras >= c.cincoHoras ? `5 h: ${p.cincoHoras} % (cota ${c.cincoHoras} %)` : p.semanal >= c.semanal ? `semana: ${p.semanal} % (cota ${c.semanal} %)` : null;
    if (s?.estado === 'forzada') {
      if (!pasada) delete estado.suspensiones[l.nombre];
      continue;
    }
    if (pasada && !s) {
      estado.suspensiones[l.nombre] = { estado: 'suspendida', motivo: pasada, desde: ahora, manual: false };
      nuevas.push(l.nombre);
    }
    if (!pasada && s && !s.manual) delete estado.suspensiones[l.nombre];
  }
  return nuevas;
}

export function suspender(estado, nombre, motivo = 'suspendida a mano', ahora = Date.now()) {
  estado.suspensiones[nombre] = { estado: 'suspendida', motivo, desde: ahora, manual: true };
}

export function reanudarLlave(estado, nombre, { forzar = false } = {}, ahora = Date.now()) {
  if (forzar) estado.suspensiones[nombre] = { estado: 'forzada', motivo: 'reanudada a mano', desde: ahora, manual: true };
  else delete estado.suspensiones[nombre];
}

export const llaveUsable = (estado, nombre) => estado.suspensiones[nombre]?.estado !== 'suspendida';
