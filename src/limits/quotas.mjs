// quotas.mjs — el uso por llave en ventanas de 5 h y 7 días, la cota (porcentaje del cupo) y la suspensión
// automática o manual.
//
// Regla única: una llave con uso >= cota en alguna ventana se suspende; se levanta sola cuando el uso baja.
// Suspensión manual: no se levanta sola. Forzada: el operador la reanudó aunque pase la cota.
export const WINDOW_5H = 5 * 3600e3;
export const WINDOW_WEEK = 7 * 24 * 3600e3;

/**
 * Registra el uso de una llave.
 * @param {any} state
 * @param {string} key - El nombre de la llave.
 * @param {number} units - Las unidades consumidas.
 * @param {number} now
 */
export function recordUsage(state, key, units, now = Date.now()) {
  (state.usage[key] ??= []).push({ t: now, u: Number(units) || 0 });
  state.usage[key] = state.usage[key].filter((r) => now - r.t < WINDOW_WEEK);
}

/**
 * La suma de las unidades registradas desde un instante.
 * @param {{t: number, u: number}[]} records
 * @param {number} from
 * @returns {number}
 */
const sum = (records, from) => records.filter((r) => r.t >= from).reduce((s, r) => s + r.u, 0);

/**
 * El porcentaje de uso de una llave en cada ventana.
 * @param {any} state
 * @param {any} key - La llave (con su cupo).
 * @param {number} now
 * @returns {{fiveHours: number, weekly: number}}
 */
export function percentages(state, key, now = Date.now()) {
  const records = state.usage[key.name] ?? [];
  return {
    fiveHours: Math.round((100 * sum(records, now - WINDOW_5H)) / key.quota5h),
    weekly: Math.round((100 * sum(records, now - WINDOW_WEEK)) / key.quotaWeekly),
  };
}

/**
 * La cota de una llave: la de por defecto con lo que la sobre.
 * @param {any} state
 * @param {any} config
 * @param {string} name
 * @returns {{fiveHours: number, weekly: number}}
 */
export function quotaOf(state, config, name) {
  return { ...config.defaultQuotas, ...(state.quotas[name] ?? {}) };
}

/**
 * Pone la cota de una llave (en % del cupo).
 * @param {any} state
 * @param {string} name
 * @param {Record<string, number>} quota
 * @returns {Record<string, number>} La cota guardada.
 */
export function setQuota(state, name, quota) {
  const current = (state.quotas[name] ??= {});
  for (const key of ['fiveHours', 'weekly']) {
    if (quota[key] === undefined) continue;
    const value = Number(quota[key]);
    if (!(value >= 0 && value <= 100)) throw new Error(`cota ${key} fuera de 0..100`);
    current[key] = value;
  }
  return current;
}

/**
 * Recalcula las suspensiones automáticas.
 * @param {any} state
 * @param {any} config
 * @param {any[]} keys - Las llaves configuradas.
 * @param {number} now
 * @returns {string[]} Las llaves recién suspendidas.
 */
export function computeSuspensions(state, config, keys, now = Date.now()) {
  const nuevas = [];
  for (const key of keys) {
    const current = state.suspensions[key.name];
    if (current?.manual && current.status === 'suspendida') continue;
    const usage = percentages(state, key, now);
    const quota = quotaOf(state, config, key.name);
    const passed = usage.fiveHours >= quota.fiveHours ? `5 h: ${usage.fiveHours} % (cota ${quota.fiveHours} %)` : usage.weekly >= quota.weekly ? `semana: ${usage.weekly} % (cota ${quota.weekly} %)` : null;
    if (current?.status === 'forzada') {
      if (!passed) delete state.suspensions[key.name];
      continue;
    }
    if (passed && !current) {
      state.suspensions[key.name] = { status: 'suspendida', reason: passed, since: now, manual: false };
      nuevas.push(key.name);
    }
    if (!passed && current && !current.manual) delete state.suspensions[key.name];
  }
  return nuevas;
}

/**
 * Suspende una llave a mano.
 * @param {any} state
 * @param {string} name
 * @param {string} reason
 * @param {number} now
 */
export function suspend(state, name, reason = 'suspendida a mano', now = Date.now()) {
  state.suspensions[name] = { status: 'suspendida', reason, since: now, manual: true };
}

/**
 * Levanta la suspensión de una llave (forzada: no se levanta sola).
 * @param {any} state
 * @param {string} name
 * @param {{force?: boolean}} options
 * @param {number} now
 */
export function resumeKey(state, name, { force = false } = {}, now = Date.now()) {
  if (force) state.suspensions[name] = { status: 'forzada', reason: 'reanudada a mano', since: now, manual: true };
  else delete state.suspensions[name];
}

/**
 * Si una llave se puede usar (no está suspendida).
 * @param {any} state
 * @param {string} name
 * @returns {boolean}
 */
export const keyUsable = (state, name) => state.suspensions[name]?.status !== 'suspendida';
