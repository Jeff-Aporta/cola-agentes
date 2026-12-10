// cola.mjs — la cola: prioridades, dependencias y estados de cada trabajo (funciones puras sobre el estado).
export const ESTADOS = ['en-cola', 'pausado', 'corriendo', 'suspendido', 'hecho', 'fallido', 'retirado'];

export function encolar(estado, { brief, prioridad = 0, depende = [], nodo = null, proveedor = null, carpeta = null }, ahora = Date.now()) {
  if (typeof brief !== 'string' || !brief.trim()) throw new Error('brief requerido');
  estado.secuencia += 1;
  const t = {
    id: `t${estado.secuencia}`,
    brief,
    prioridad: Number(prioridad) || 0,
    depende: [].concat(depende).filter(Boolean),
    nodo,
    proveedor,
    carpeta,
    estado: 'en-cola',
    creado: ahora,
    intentos: 0,
  };
  estado.trabajos.push(t);
  return t;
}

export const buscar = (estado, id) => estado.trabajos.find((t) => t.id === id);

function exigir(estado, id) {
  const t = buscar(estado, id);
  if (!t) throw new Error(`no existe ${id}`);
  return t;
}

export function retirar(estado, id) {
  const t = exigir(estado, id);
  t.estado = 'retirado';
  return t;
}

export function pausar(estado, id) {
  const t = exigir(estado, id);
  if (['en-cola', 'corriendo', 'suspendido'].includes(t.estado)) t.estado = 'pausado';
  return t;
}

export function reanudar(estado, id) {
  const t = exigir(estado, id);
  if (['pausado', 'suspendido', 'fallido'].includes(t.estado)) t.estado = 'en-cola';
  return t;
}

export function cambiarPrioridad(estado, id, prioridad) {
  const t = exigir(estado, id);
  t.prioridad = Number(prioridad) || 0;
  return t;
}

/** Listo = en cola y con todas sus dependencias hechas. */
export function listos(estado) {
  const hecho = (id) => buscar(estado, id)?.estado === 'hecho';
  return estado.trabajos
    .filter((t) => t.estado === 'en-cola' && t.depende.every(hecho))
    .sort((a, b) => b.prioridad - a.prioridad || a.creado - b.creado);
}

export const corriendo = (estado) => estado.trabajos.filter((t) => t.estado === 'corriendo');
