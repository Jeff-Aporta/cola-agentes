# cola-agentes

Cola de agentes de IA (o de cualquier comando) con prioridades, dependencias, cotas por llave, nodos SSH y panel web.
Node >= 20, sin dependencias npm. El panel es un **plugin del kit** (`iswc-plugin/v1`).

<!-- catalogo-ecosistema:inicio -->
## Catálogo del ecosistema: reutilizar por plugin, nunca redefinir

Antes de crear **cualquier** componente, búscalo en el catálogo de TODO el ecosistema:
[references/ecosistema.md](https://github.com/Jeff-Aporta/is-webcomponents/blob/main/agents/skills/iswc-base/references/ecosistema.md). Trae el núcleo `iswc-*`, los plugins del kit (ui-kit, data-kit con los
diagramas `iswd-*`, docs-kit) y los componentes de cada app que publica `dist/cdn/plugin.json` (`av-*`, `crm-*`,
`m2-*`, `coco-*`, `cola-*`…). De cada tag da el repo, el prefijo, el SHA fijado, un resumen, la ficha `.md` y el bloque de carga.

1. **Si ya existe, se reutiliza por el sistema de plugins, con su SHA fijado**: el bloque
   `<script type="application/json" data-iswc-plugin>{usuario, repo, sha, tipo}</script>` o `iswcLoader.cargarPlugin(...)`.
   Nunca se copia su código ni se crea un equivalente con otro prefijo (no se crea un `ame-link`, porque ya existe `av-link`).
2. **Si no cubre el caso nuevo, se adapta en SU repo**: se vuelve genérico y transversal, se publica y las demás apps lo
   consumen por plugin.
3. **Crear, cambiar o borrar un componente obliga a actualizar el catálogo.** Lo hace solo el push: `avisar-vps.yml` →
   `dsh-gh-pull` en el VPS → `agents/scripts/vigilante-plugins.ts` del kit sube el pin al HEAD, actualiza el registro
   (`agents/scripts/plugins.json`) y regenera el catálogo. Una app nueva con `plugin.json` entra sola en su primer push.
   A mano, en el kit: `deno task pin-update` y luego `deno task catalogo:ecosistema` (`deno task sync:pins` también lo regenera).
4. El guardián `agents/tests/gobernanza/catalogo-ecosistema.test.ts` del kit falla si un tag publicado falta en el catálogo
   o si este trae un SHA viejo. Esta app publica su `plugin.json`: sus tags tienen que estar en el catálogo.
<!-- catalogo-ecosistema:fin -->

<!-- INICIO ÍNDICE GENERADO POR migrar-agents.mjs -->
## Runbooks

- [encolar-y-seguir-un-encargo](agents/runbooks/encolar-y-seguir-un-encargo.md) — Encolar un trabajo en la cola de agentes y seguirlo hasta que termina: qué se mira, qué se toca cuando se queda esperando, cómo se recupera un trabajo fallido y cómo se retira. Úsalo cuando haya que mandar un encargo a la cola, comprobar si está corriendo, entender por qué un trabajo no sale o levantar uno que falló.

## Especificaciones

- [cola-agentes](agents/specs/cola-agentes.md) — Qué garantiza la cola de agentes: qué trabajo entra, en qué orden sale, qué límites respeta (tope global, tope por nodo con préstamo, tope por llave, cotas por cuota, pausa global, franja y turnos pesados) y qué contrato cumplen la API y el panel. Úsala cuando hay que saber qué promete la cola, qué estados tiene un trabajo o qué reglas rigen el gasto.

## Skills

- [SKILL](agents/skills/cola-agentes/SKILL.md) — Usar la cola de agentes para mandar un encargo y seguirlo: cómo se encola, cómo se mira, qué hacer cuando el trabajo no sale, cómo se levanta uno que falló y cómo se retira. Úsala cuando haya que encolar un trabajo, comprobar si un encargo corre, entender por qué la cola no avanza o cerrar un encargo. El estado de la cola NO se edita a mano: todo pasa por la API.

## Herramientas y scripts

- [README](agents/salud/README.md) — Esta carpeta es el **semillero de los chequeos de salud** de la API de la cola: el contexto

## Subproyectos

- [queue-panel](src/js/components/queue/panel/queue-panel.md) — tag: cola-panel

## Documentación

- [README](README.md) — Cola de agentes de IA (o de cualquier comando) con panel web. Sin dependencias npm: Node >= 20.
- [SECURITY](SECURITY.md) — - El servidor escucha en `127.0.0.1` por defecto. Si lo expones, define `COLA_ADMIN_TOKEN` y ponlo detrás de HTTPS.

<!-- FIN ÍNDICE GENERADO POR migrar-agents.mjs -->

## El idioma del código (autor, 11-dic-2026)

- Los **ficheros, las carpetas y los identificadores** van en **inglés** (`src/queue/queue.mjs`, `createManager`,
  `limit`, `keys`, `jobs`); los **comentarios y los documentos** en **español**; los **textos de la interfaz** y los
  **valores** del estado de un trabajo (`en-cola`, `hecho`…) también en español (los muestra el panel).
- Lo **público** no se rompe: el nombre del repo y del plugin, el tag `cola-panel`, el prefijo `cola-` y la ruta
  publicada del módulo se quedan (el build publica el módulo en inglés también en la ruta vieja, como alias
  temporal).
- Las **claves viejas** de la configuración, del estado y de los cuerpos de la API se siguen leyendo
  (`src/legacy-compat.mjs`) y las **rutas viejas** siguen funcionando: el periodo de gracia termina en la Ola 6.

## Estructura

| Ruta | Qué es |
|---|---|
| `src/` | El código del producto, por dominio: `src/queue/` (la cola, el almacén y el gestor), `src/limits/` (las cotas y la franja), `src/execution/` (los nodos, el lanzador y los turnos pesados), `src/service/` (la configuración y el servidor) y el componente del panel (`src/js/components/queue/panel/`). |
| `view/` | Las vistas HTML que sirve el producto: `view/panel/` (la vista del plugin) y `view/demo/` (la demo del playground). |
| `agents/specs/` | Qué garantiza la cola (el contrato: qué entra, qué sale, qué límites y qué API). |
| `agents/runbooks/` | Los procedimientos repetibles (uno por `.md`), con sus rutas PC/VPS y su informe fijo. |
| `agents/skills/` | Las skills del repo (una por carpeta, con su `SKILL.md`), que se cargan antes de actuar. |
| `agents/scripts/` | Los scripts de los procedimientos: `build.mjs` (el build del plugin con el conversor del kit), `build-scss.mjs` y los del formato (`check-format.mjs`, `codemod-format.mjs`, `format-types.mjs`). |
| `tests/` | Las pruebas del gate (`node --test tests/*.test.mjs`). |
| `dist/cdn/` | Lo que el build publica y el servidor sirve en `/dist/cdn/*` (se versiona). |
| `bin/` | La CLI (`bin/queue.mjs`). |
| `.github/workflows/` | La CI: `avisar-vps.yml` avisa al VPS en cada push para que haga pull al momento. |

## La demo

La demo (el playground del plugin) vive en `view/demo/`: el catálogo en `view/demo/manifest.json` y las páginas en
`view/demo/<componente>/index.html`. El build la publica en `dist/cdn/demo/manifest.json`.

## El formato del código (autor, 11-dic-2026)

Tres reglas, en orden de importancia: **una sentencia por línea**, **un type por línea** y **`type` en vez de
`interface`**. Los tipos del panel viven en `src/js/components/queue/panel/schemas.ts` (uno por línea).

La regla **falla sola**: `agents/scripts/check-format.mjs` las comprueba y `tests/format.test.mjs` (en el gate)
sale en rojo si alguien las rompe. Para el estado: `node agents/scripts/check-format.mjs --repo .`.

## El aviso al VPS (CI)

Cada push a `main` dispara `.github/workflows/avisar-vps.yml`: el VPS hace pull al momento (sin esperar al temporizador).
La plantilla vive en `dsh-agentes/despliegue/github/avisar-vps.yml` y los secretos del repo (`VPS_SYNC_KEY` y
`VPS_SYNC_HOST`) los pone `dsh-agentes/herramientas/gh-triggers.mjs` (desde el PC, que es donde vive la llave dedicada).

## El gate

```sh
deno task check                          # el typecheck del componente (el kit se resuelve por CDN con su pin)
node --test tests/*.test.mjs            # las pruebas del gate (Node puro, sin red)
node agents/scripts/check-format.mjs --repo .   # las tres reglas de formato
```

El índice maestro se verifica con la herramienta del estándar:
`node <dsh-agentes>/herramientas/migrar-agents.mjs <este-repo> --verificar-indice` (cero huérfanos).
