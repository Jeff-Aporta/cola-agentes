---
tag: cola-panel
tags:
  - cola-panel
category: panel
status: public
source: ./queue-panel.ts
style: ./queue-panel.scss
preview: ./queue-panel.json
---
# `<cola-panel>`

## Propósito

El panel del 4399 (la cola de agentes) como **componente del plugin `cola-agentes`**: control, franja
horaria, encolado, llaves, nodos, cola y API. La vista (`view/panel/index.html`) monta este componente
dentro del armazón del kit (`<iswc-app-shell>`), así que **el panel no lleva copia local del armazón**:
la plantilla viene del plugin de interfaz del kit (`iswc-ui-kit`) por CDN con su pin.

El componente habla con el servidor de la cola: `GET /api` (las rutas), `GET /events` (el flujo de
eventos con la instantánea del estado) y los `POST` de control (límite, pausa, franja, encolado, cotas,
suspensión y prueba de nodos).

> El tag `cola-panel` es **superficie pública** (lo publica el manifiesto del plugin y lo declara el
> registro del kit): en esta ola de la migración de idioma se publica el SHA nuevo con los nombres
> viejos y el tag pasa a `queue-panel` en la ola siguiente, con `cola-panel` como alias.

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
| `notice` | La línea de aviso (fallo de la API o del flujo de eventos). |

## Estados propios

| Estado | Cuándo |
| --- | --- |
| `sin-conexion` | El flujo de eventos con el servidor se perdió. |

## Contrato con el servidor

| Endpoint | Qué hace |
| --- | --- |
| `GET /api` | Las rutas de la API del panel (se pintan al final). |
| `GET /events` | El flujo de eventos: cada mensaje es la instantánea del estado. |
| `POST /limit` | `{limit}`: los agentes en paralelo. |
| `POST /pause` | `{pause}`: la pausa global. |
| `POST /time-window` | `{active, from, to}`: la franja horaria (si el servidor la muestra). |
| `POST /queue` | `{brief, priority, dependsOn[], node}`: encola un trabajo. |
| `POST /keys/:name/quota` | `{fiveHours}` o `{weekly}`: la cuota de una llave. |
| `POST /keys/:name/suspend` | `{reason?}`: suspende una llave. |
| `POST /keys/:name/resume` | `{force?}`: reanuda una llave. |
| `POST /nodes/:id/test` | Prueba la conexión con un nodo. |

Las rutas viejas (en español: `/estado.json`, `/eventos`, `/cola`, `/tope`, `/pausa`, `/franja`,
`/llaves/:name/...`, `/nodos/...`) siguen funcionando durante el periodo de gracia: se retiran en la
Ola 6 de la migración de idioma.

## Qué NO hacer

- **No** pongas el armazón (la barra, el contenedor) dentro del componente: eso es del kit
  (`<iswc-app-shell>`), no una copia local.
- **No** inventes UI: los controles son del kit (`iswc-button`, `iswc-slider`, `iswc-tag`,
  `iswc-data-grid`) y los tokens son `--iswc-*`.
- **No** cambies el pin a mano: lo fija `deno task pin`.
- Antes de crear un componente, revisa el catálogo del ecosistema (https://github.com/Jeff-Aporta/is-webcomponents/blob/main/agents/skills/iswc-base/references/ecosistema.md) y reutiliza por plugin con SHA fijado; crear, cambiar o borrar un componente regenera ese catálogo (vigilante del VPS).
