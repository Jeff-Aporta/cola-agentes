# Salud de la API (cola de agentes)

Esta carpeta es el **semillero de los chequeos de salud** de la API de la cola: el contexto
`consistencia` del sistema de pruebas del kit ISWC (chequeos periódicos de salud de una API ya
en funcionamiento). El sistema tiene **dos contextos**: `e2e` (el gate, `node --test tests/*.test.mjs`)
y `consistencia` (esto).

- `suite.json` — los casos base de la API, con su intervalo y su reconfirmación.
- `logs.sqlite` — el SQLite de logs de tests del repo (tablas `salud_corridas`, `salud_chequeos`,
  `salud_cooldowns`, `salud_reconfirmaciones`; columna `contexto`; retención 30 días). Va trackeado
  en el repo: guarda la traza de las corridas y de los cooldowns.

## Cómo se corre

El runner es el del kit, por CDN con el SHA pineado (nunca `@main`):

```sh
deno task salud correr --suite agents/salud/suite.json --sqlite agents/salud/logs.sqlite
deno task salud estado --sqlite agents/salud/logs.sqlite
deno task salud purgar --sqlite agents/salud/logs.sqlite   # saca lo de más de 30 días
```

- `migrar` — importa los cooldowns del JSON legacy (`.tmp/test-cooldown.json`) al SQLite; los
  **vigentes** se conservan con su mismo `until` (el cooldown es el control de calidad: nunca se
  desactiva).
- `estado` — el último estado por contexto (corridas, casos, cooldowns).
- `purgar` — saca los registros con más de 30 días (retención).

Un rojo no es una caída: el caso entra en **reconfirmación** (`reconfirmacion.cadaMin` y
`holguraMin`) y solo se reporta si **persiste**. Si la falla se confirma, se reporta al sistema de
errores de la API (`--reportar <baseUrl>`), que despierta al admin de esta app.

## Los casos base

Los cuatro casos son **comandos** (`agents/scripts/salud-api.mjs <caso>`): el script arranca la API
en un puerto efímero, con los datos en una carpeta temporal (hermético: no toca el estado real ni
lanza procesos) y comprueba **un** invariante:

| Caso | Qué comprueba |
| --- | --- |
| `panel-carga` | La API arranca y sirve el panel (el tag `<cola-panel>`). |
| `estado-cola` | `GET /state.json` responde 200 con trabajos, nodos, llaves y límite. |
| `catalogo-rutas` | `GET /api` responde 200 y publica `POST /queue` y `GET /state.json`. |
| `encolado` | `POST /queue` encola un trabajo y ese trabajo sale en el estado. |

## Dar de alta un caso nuevo

1. Si el caso es un invariante nuevo de la API, primero se comprueba a mano con el script:
   `node agents/scripts/salud-api.mjs <caso>` (salida 0 = verde). Si el invariante necesita código
   nuevo, se añade un argumento al script.
2. Copia un `checks[]` del `suite.json` y cambia `caso`, `descripcion`, `criterio` y el `comando`.
   El `caso` es la clave del cooldown y del historial: si ya existe, se **edita** el existente (no se
   duplica).
3. `intervaloMin` es el intervalo prudente del caso (30 min por defecto, el del autor).
4. `reconfirmacion` es su temporizador propio: cada cuánto se vuelve a mirar (`cadaMin`) y cuánto
   dura la holgura (`holguraMin`). Si la falla persiste al acabar la holgura, se reporta.
5. Se corre el runner (`deno task salud correr ...`) y se comprueba con `deno task salud estado`.
