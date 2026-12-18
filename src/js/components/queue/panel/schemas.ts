// schemas.ts — los tipos del panel de la cola: uno por línea, con `type` (nunca `interface`).

/** Una llave del proveedor con su cuota y su uso. */
export type ApiKey = { name: string; provider: string; usage: { fiveHours: number; weekly: number }; quota: { fiveHours: number; weekly: number }; suspension: { status: string; reason: string } | null; };

/** Un nodo de la cola (local o ssh) con su límite y su ocupación. */
export type QueueNode = { id: string; type: string; limit: number; lend: boolean; busy: number; };

/** Un trabajo de la cola. */
export type Job = { id: string; brief: string; status: string; priority: number; dependsOn: string[]; node?: string | null; assignedNode?: string | null; key?: string | null; };

/** La franja horaria en la que la cola trabaja aunque la pausa global esté puesta. */
export type TimeWindow = { active: boolean; from: string; to: string; inside: boolean; };

/** La instantánea que el servidor manda por el flujo de eventos. */
export type Snapshot = { t: number; limit: number | null; globalPause: boolean; timeWindow: TimeWindow | null; nodes: QueueNode[]; keys: ApiKey[]; jobs: Job[]; };

/** Una ruta de la API del panel. */
export type Route = { method: string; path: string; description: string; };

/** Fila de la rejilla de la cola (solo lo que se muestra). */
export type Row = { id: string; status: string; priority: number; dependsOn: string; node: string; key: string; brief: string; };
