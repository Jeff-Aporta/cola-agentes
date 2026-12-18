// legacy-compat.mjs — la capa de compatibilidad de la migración de idioma (autor, 11-dic-2026):
// los ficheros de configuración, de estado y los cuerpos de la API que se guardaron con las claves
// viejas (en español) se siguen leyendo; las nuevas (en inglés) mandan cuando las dos están.
// Las rutas viejas de la API se quedan en `service/server.mjs` (mismo periodo de gracia).

/**
 * Las claves viejas y su nombre nuevo. Se aplican a cualquier profundidad (objetos y arrays).
 * Los VALORES (el estado de un trabajo, el motivo de una suspensión) no se tocan: los muestra el panel.
 */
export const LEGACY_KEYS = {
  // el estado de la cola
  trabajos: 'jobs',
  pausaGlobal: 'globalPause',
  tope: 'limit',
  cotas: 'quotas',
  suspensiones: 'suspensions',
  uso: 'usage',
  nodosExtra: 'extraNodes',
  nodosBaja: 'removedNodes',
  franja: 'timeWindow',
  secuencia: 'sequence',
  // la configuración
  puerto: 'port',
  carpetaDatos: 'dataDir',
  cotasPorDefecto: 'defaultQuotas',
  lanzador: 'launcher',
  proveedores: 'providers',
  nodos: 'nodes',
  turnosPesados: 'heavyTurns',
  tokenAdmin: 'adminToken',
  // el lanzador
  comando: 'command',
  unidadesPorMinuto: 'unitsPerMinute',
  // las llaves de los proveedores
  llaves: 'keys',
  nombre: 'name',
  maxAgentes: 'maxAgents',
  cupo5h: 'quota5h',
  cupoSemanal: 'quotaWeekly',
  proveedor: 'provider',
  // los nodos
  tipo: 'type',
  destino: 'target',
  llaveSsh: 'sshKey',
  puertoSsh: 'sshPort',
  carpeta: 'folder',
  prestar: 'lend',
  // las cuotas y la ventana horaria
  cincoHoras: 'fiveHours',
  semanal: 'weekly',
  activa: 'active',
  desde: 'from',
  hasta: 'to',
  zona: 'zone',
  // los turnos pesados
  plazas: 'slots',
  enfriamientoMs: 'cooldownMs',
  esperaMaxMs: 'maxWaitMs',
  duracionMaxMs: 'maxDurationMs',
  // los turnos pesados (el fichero de la fila)
  fila: 'queue',
  ultimoFin: 'lastEnd',
  enfriar: 'cooldown',
  latido: 'heartbeat',
  activo: 'active',
  // los trabajos y las suspensiones
  estado: 'status',
  prioridad: 'priority',
  depende: 'dependsOn',
  nodo: 'node',
  nodoAsignado: 'assignedNode',
  llave: 'key',
  creado: 'createdAt',
  intentos: 'attempts',
  inicio: 'startedAt',
  fin: 'finishedAt',
  salida: 'output',
  codigo: 'exitCode',
  motivo: 'reason',
};

/**
 * Renombra las claves de un objeto: la clave nueva manda si ya estaba (la vieja se descarta).
 * @param {Record<string, unknown>} obj
 * @param {Record<string, string>} map
 * @returns {Record<string, unknown>}
 */
function renameKeys(obj, map) {
  const salida = {};
  for (const [clave, valor] of Object.entries(obj)) {
    const nueva = map[clave] ?? clave;
    if (nueva !== clave && salida[nueva] !== undefined) continue;
    salida[nueva] = valor;
  }
  return salida;
}

/**
 * Renombra en profundidad: los objetos y los arrays de objetos.
 * @param {unknown} valor
 * @param {Record<string, string>} map
 * @returns {unknown}
 */
function renameDeep(valor, map) {
  if (Array.isArray(valor)) return valor.map((v) => renameDeep(v, map));
  if (valor && typeof valor === 'object') {
    const renombrado = renameKeys(valor, map);
    for (const [clave, contenido] of Object.entries(renombrado)) renombrado[clave] = renameDeep(contenido, map);
    return renombrado;
  }
  return valor;
}

/**
 * Migra un objeto con las claves viejas a las nuevas (configuración, estado o cuerpo de la API).
 * @param {unknown} valor
 * @returns {any} El mismo objeto, con las claves nuevas.
 */
export function migrateLegacy(valor) {
  const salida = renameDeep(valor, LEGACY_KEYS);
  // La suspensión lleva la marca de tiempo («desde»): en la ventana horaria esa palabra es la hora de inicio.
  if (salida && typeof salida === 'object' && salida.suspensions && typeof salida.suspensions === 'object') {
    for (const item of Object.values(salida.suspensions)) {
      if (item && typeof item === 'object') renameKeys(item, { from: 'since' });
    }
  }
  return salida;
}

/**
 * Lee una variable de entorno: la nueva si está, la vieja si no (periodo de gracia).
 * @param {Record<string, string | undefined>} env - El entorno.
 * @param {string} name - El nombre nuevo.
 * @param {string} [legacyName] - El nombre viejo (deprecado; se retira en la Ola 6).
 * @returns {string | undefined} El valor.
 */
export function readEnv(env, name, legacyName) {
  if (env[name] !== undefined && env[name] !== '') return env[name];
  if (legacyName && env[legacyName] !== undefined && env[legacyName] !== '') return env[legacyName];
  return undefined;
}
