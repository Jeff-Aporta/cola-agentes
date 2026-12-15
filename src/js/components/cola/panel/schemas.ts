// schemas.ts — los tipos del panel de la cola: uno por línea, con `type` (nunca `interface`).

/** Una llave del proveedor con su cuota y su uso. */
export type Llave = { nombre: string; proveedor: string; uso: { cincoHoras: number; semanal: number }; cota: { cincoHoras: number; semanal: number }; suspension: { estado: string; motivo: string } | null; };

/** Un nodo de la cola (local o ssh) con su tope y su ocupación. */
export type Nodo = { id: string; tipo: string; tope: number; prestar: boolean; ocupados: number; };

/** Un trabajo de la cola. */
export type Trabajo = { id: string; brief: string; estado: string; prioridad: number; depende: string[]; nodo?: string | null; nodoAsignado?: string | null; llave?: string | null; };

/** La franja horaria en la que la cola trabaja aunque la pausa global esté puesta. */
export type Franja = { activa: boolean; desde: string; hasta: string; dentro: boolean; };

/** La instantánea que el servidor manda por el flujo de eventos. */
export type Instantanea = { t: number; tope: number | null; pausaGlobal: boolean; franja: Franja | null; nodos: Nodo[]; llaves: Llave[]; trabajos: Trabajo[]; };

/** Una ruta de la API del panel. */
export type Ruta = { metodo: string; ruta: string; descripcion: string; };

/** Fila de la rejilla de la cola (solo lo que se muestra). */
export type Fila = { id: string; estado: string; prioridad: number; depende: string; nodo: string; llave: string; brief: string; };
