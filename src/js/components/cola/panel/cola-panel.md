---
tag: cola-panel
tags:
  - cola-panel
category: panel
status: public
source: ./cola-panel.ts
style: ./cola-panel.scss
preview: ./cola-panel.json
---
# `<cola-panel>`

## Propósito

El panel del 4399 (la cola de agentes) como **componente del plugin `cola-agentes`**: control, franja
horaria, encolado, llaves, nodos, cola y API. La vista (`view/panel/index.html`) monta este componente
dentro del armazón del kit (`<iswc-app-shell>`), así que **el panel no lleva copia local del armazón**:
la plantilla viene del plugin de interfaz del kit (`iswc-ui-kit`) por CDN con su pin.

El componente habla con el servidor de la cola: `GET /api` (las rutas), `GET /eventos` (el flujo de
eventos con la instantánea del estado) y los `POST` de control (tope, pausa, franja, encolado, cotas,
suspensión y prueba de nodos).

## Cuándo usarlo

- En la vista del panel que publica este plugin (`view/panel/index.html`).
- En cualquier página que quiera el panel de la cola contra un servidor propio (con `api-base`).

## Importación

```js
import { iswcLoader as L } from 'https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@<SHA>/dist/cdn/core/loader.min.mjs';
await L.load('cola-panel');
```

El componente pide al loader sus hijos (`iswc-button`, `iswc-slider`, `iswc-tag`, `iswc-data-grid`)
con `static deps`; la vista los importa por CDN con su pin.

## Atributos

| Atributo | Tipo | Notas |
| --- | --- | --- |
| `api-base` | string | Raíz de la API del servidor (por defecto, el mismo origen de la página). |

## Slots

Ninguno: el componente pinta todo su contenido.

## Partes

| Part | Nodo |
| --- | --- |
| `aviso` | La línea de aviso (fallo de la API o del flujo de eventos). |

## Estados propios

| Estado | Cuándo |
| --- | --- |
| `sin-conexion` | El flujo de eventos con el servidor se perdió. |

## Contrato con el servidor

| Endpoint | Qué hace |
| --- | --- |
| `GET /api` | Las rutas de la API del panel (se pintan al final). |
| `GET /eventos` | El flujo de eventos: cada mensaje es la instantánea del estado. |
| `POST /tope` | `{tope}`: los agentes en paralelo. |
| `POST /pausa` | `{pausa}`: la pausa global. |
| `POST /franja` | `{activa, desde, hasta}`: la franja horaria (si el servidor la muestra). |
| `POST /cola` | `{brief, prioridad, depende[], nodo}`: encola un trabajo. |
| `POST /llaves/:nombre/cota` | `{cincoHoras}` o `{semanal}`: la cuota de una llave. |
| `POST /llaves/:nombre/suspender` | `{motivo?}`: suspende una llave. |
| `POST /llaves/:nombre/reanudar` | `{forzar?}`: reanuda una llave. |
| `POST /nodos/:id/probar` | Prueba la conexión con un nodo. |

## Qué NO hacer

- **No** pongas el armazón (la barra, el contenedor) dentro del componente: eso es del kit
  (`<iswc-app-shell>`), no una copia local.
- **No** inventes UI: los controles son del kit (`iswc-button`, `iswc-slider`, `iswc-tag`,
  `iswc-data-grid`) y los tokens son `--iswc-*`.
- **No** cambies el pin a mano: lo fija `deno task pin`.
