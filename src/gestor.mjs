// gestor.mjs — el ciclo: recalcula suspensiones, aparca agentes de llaves suspendidas y lanza trabajos listos
// respetando pausa global, franja, tope global, tope por nodo (con préstamo) y máximo de agentes por llave.
import { EventEmitter } from 'node:events';
import { todasLasLlaves } from './config.mjs';
import { crearAlmacen } from './almacen.mjs';
import { listos, corriendo, buscar } from './cola.mjs';
import { calcularSuspensiones, llaveUsable, registrarUso, porcentajes, cotaDe } from './cotas.mjs';
import { dentroDeFranja } from './franja.mjs';
import { ejecutar, elegirNodo } from './nodos.mjs';
import { armarComando } from './lanzador.mjs';

export function crearGestor(config, { spawner, reloj = () => Date.now() } = {}) {
  const almacen = crearAlmacen(config.carpetaDatos);
  const estado = almacen.cargar();
  const eventos = new EventEmitter();
  const procesos = new Map();
  // Al arrancar, lo que figuraba corriendo ya no tiene proceso: vuelve a la cola.
  for (const t of corriendo(estado)) t.estado = 'en-cola';

  const nodos = () => [...config.nodos, ...estado.nodosExtra].filter((n) => !estado.nodosBaja.includes(n.id));
  const llaves = () => todasLasLlaves(config);
  const tope = () => estado.tope ?? config.tope;
  const franja = () => ({ ...config.franja, ...(estado.franja ?? {}) });

  function guardar() {
    almacen.guardar(estado);
    eventos.emit('cambio', instantanea());
  }

  function detener(t, nuevoEstado) {
    const p = procesos.get(t.id);
    t.estado = nuevoEstado;
    if (p) {
      p.aparcado = true;
      p.kill?.();
    }
  }

  function elegirLlave(trabajo, uso) {
    return llaves().find((l) => (!trabajo.proveedor || l.proveedor === trabajo.proveedor) && llaveUsable(estado, l.nombre) && (uso[l.nombre] ?? 0) < l.maxAgentes);
  }

  function lanzar(t, nodo, llave, prestado) {
    const comando = armarComando(config.lanzador.comando, { brief: t.brief, carpeta: t.carpeta ?? nodo.carpeta, llave: llave?.env ?? '' });
    const inicio = reloj();
    Object.assign(t, { estado: 'corriendo', nodoAsignado: nodo.id, llave: llave?.nombre ?? null, prestado, inicio, intentos: t.intentos + 1 });
    const p = ejecutar(nodo, comando, { spawner });
    procesos.set(t.id, p);
    let cola = '';
    const guardarSalida = (d) => (cola = (cola + d).slice(-4000));
    p.stdout?.on('data', guardarSalida);
    p.stderr?.on('data', guardarSalida);
    const fin = (codigo) => {
      if (!procesos.has(t.id)) return;
      procesos.delete(t.id);
      const minutos = (reloj() - inicio) / 60000;
      if (llave) registrarUso(estado, llave.nombre, minutos * (config.lanzador.unidadesPorMinuto ?? 1), reloj());
      t.salida = cola;
      t.fin = reloj();
      if (!p.aparcado) t.estado = codigo === 0 ? 'hecho' : 'fallido';
      t.codigo = codigo;
      ciclo();
    };
    p.on('close', fin);
    p.on('error', (e) => {
      cola += String(e.message);
      fin(-1);
    });
  }

  function ciclo() {
    const ahora = reloj();
    calcularSuspensiones(estado, config, llaves(), ahora);
    for (const t of corriendo(estado)) if (t.llave && !llaveUsable(estado, t.llave)) detener(t, 'suspendido');
    for (const t of estado.trabajos.filter((x) => x.estado === 'suspendido')) if (!t.llave || llaveUsable(estado, t.llave)) t.estado = 'en-cola';
    const pausado = estado.pausaGlobal && !dentroDeFranja(franja(), new Date(ahora));
    if (!pausado) {
      for (const t of listos(estado)) {
        const activos = corriendo(estado);
        if (activos.length >= tope()) break;
        const ocupacion = {};
        const usoLlave = {};
        for (const a of activos) {
          ocupacion[a.nodoAsignado] = (ocupacion[a.nodoAsignado] ?? 0) + 1;
          if (a.llave) usoLlave[a.llave] = (usoLlave[a.llave] ?? 0) + 1;
        }
        const llave = llaves().length ? elegirLlave(t, usoLlave) : null;
        if (llaves().length && !llave) continue;
        const elegido = elegirNodo(nodos(), ocupacion, t.nodo);
        if (!elegido) continue;
        lanzar(t, elegido.nodo, llave, elegido.prestado);
      }
    }
    guardar();
  }

  function pausarGlobal(si) {
    estado.pausaGlobal = !!si;
    if (si && !dentroDeFranja(franja())) for (const t of corriendo(estado)) detener(t, 'en-cola');
    ciclo();
  }

  function instantanea() {
    const ahora = reloj();
    return {
      t: ahora,
      tope: tope(),
      pausaGlobal: estado.pausaGlobal,
      franja: franja().visible ? { ...franja(), dentro: dentroDeFranja(franja(), new Date(ahora)) } : null,
      nodos: nodos().map(({ id, tipo, tope: tp, prestar }) => ({ id, tipo, tope: tp, prestar, ocupados: corriendo(estado).filter((t) => t.nodoAsignado === id).length })),
      llaves: llaves().map((l) => ({ nombre: l.nombre, proveedor: l.proveedor, maxAgentes: l.maxAgentes, uso: porcentajes(estado, l, ahora), cota: cotaDe(estado, config, l.nombre), suspension: estado.suspensiones[l.nombre] ?? null })),
      trabajos: estado.trabajos.map(({ salida, ...t }) => t),
    };
  }

  let temporizador = null;
  return {
    estado,
    eventos,
    config,
    ciclo,
    instantanea,
    pausarGlobal,
    nodos,
    llaves,
    buscar: (id) => buscar(estado, id),
    detener,
    iniciar() {
      ciclo();
      temporizador = setInterval(ciclo, config.tickMs);
      temporizador.unref?.();
    },
    parar() {
      clearInterval(temporizador);
      for (const p of procesos.values()) {
        p.aparcado = true;
        p.kill?.();
      }
    },
  };
}
