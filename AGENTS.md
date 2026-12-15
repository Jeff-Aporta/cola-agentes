# cola-agentes

Cola de agentes de IA (o de cualquier comando) con prioridades, dependencias, cotas por llave, nodos SSH y panel web.
Node >= 20, sin dependencias npm. El panel es un **plugin del kit** (`iswc-plugin/v1`).

<!-- INICIO ÍNDICE GENERADO POR migrar-agents.mjs -->
## Runbooks

- [encolar-y-seguir-un-encargo](agents/runbooks/encolar-y-seguir-un-encargo.md) — Encolar un trabajo en la cola de agentes y seguirlo hasta que termina: qué se mira, qué se toca cuando se queda esperando, cómo se recupera un trabajo fallido y cómo se retira. Úsalo cuando haya que mandar un encargo a la cola, comprobar si está corriendo, entender por qué un trabajo no sale o levantar uno que falló.

## Especificaciones

- [cola-agentes](agents/specs/cola-agentes.md) — Qué garantiza la cola de agentes: qué trabajo entra, en qué orden sale, qué límites respeta (tope global, tope por nodo con préstamo, tope por llave, cotas por cuota, pausa global, franja y turnos pesados) y qué contrato cumplen la API y el panel. Úsala cuando hay que saber qué promete la cola, qué estados tiene un trabajo o qué reglas rigen el gasto.

## Skills

- [SKILL](agents/skills/cola-agentes/SKILL.md) — Usar la cola de agentes para mandar un encargo y seguirlo: cómo se encola, cómo se mira, qué hacer cuando el trabajo no sale, cómo se levanta uno que falló y cómo se retira. Úsala cuando haya que encolar un trabajo, comprobar si un encargo corre, entender por qué la cola no avanza o cerrar un encargo. El estado de la cola NO se edita a mano: todo pasa por la API.

## Subproyectos

- [cola-panel](src/js/components/cola/panel/cola-panel.md) — tag: cola-panel

## Documentación

- [README](README.md) — Cola de agentes de IA (o de cualquier comando) con panel web. Sin dependencias npm: Node >= 20.
- [SECURITY](SECURITY.md) — - El servidor escucha en `127.0.0.1` por defecto. Si lo expones, define `COLA_ADMIN_TOKEN` y ponlo detrás de HTTPS.

<!-- FIN ÍNDICE GENERADO POR migrar-agents.mjs -->

## Estructura

| Ruta | Qué es |
|---|---|
| `src/` | El código del producto: gestor, servidor, cola, launcher y el componente del panel (`src/js/components/cola/panel/`). |
| `view/` | Las vistas HTML que sirve el producto: `view/panel/` (la vista del plugin) y `view/demo/` (la demo del playground). |
| `agents/specs/` | Qué garantiza la cola (el contrato: qué entra, qué sale, qué límites y qué API). |
| `agents/runbooks/` | Los procedimientos repetibles (uno por `.md`), con sus rutas PC/VPS y su informe fijo. |
| `agents/skills/` | Las skills del repo (una por carpeta, con su `SKILL.md`), que se cargan antes de actuar. |
| `agents/scripts/` | Los scripts de los procedimientos: `build.mjs` (el build del plugin con el conversor del kit), `build-scss.mjs` y los del formato (`check-formato.mjs`, `codemod-formato.mjs`, `tipos-formato.mjs`). |
| `pruebas/` | Las pruebas del gate (`node --test pruebas/*.test.mjs`). |
| `dist/cdn/` | Lo que el build publica y el servidor sirve en `/dist/cdn/*` (se versiona). |
| `bin/` | La CLI (`cola`). |
| `.github/workflows/` | La CI: `avisar-vps.yml` avisa al VPS en cada push para que haga pull al momento. |

## La demo

La demo (el playground del plugin) vive en `view/demo/`: el catálogo en `view/demo/manifest.json` y las páginas en
`view/demo/<componente>/index.html`. El build la publica en `dist/cdn/demo/manifest.json`.

## El formato del código (autor, 11-dic-2026)

Tres reglas, en orden de importancia: **una sentencia por línea**, **un type por línea** y **`type` en vez de
`interface`**. Los tipos del panel viven en `src/js/components/cola/panel/schemas.ts` (uno por línea).

La regla **falla sola**: `agents/scripts/check-formato.mjs` las comprueba y `pruebas/formato.test.mjs` (en el gate)
sale en rojo si alguien las rompe. Para el estado: `node agents/scripts/check-formato.mjs --repo .`.

## El aviso al VPS (CI)

Cada push a `main` dispara `.github/workflows/avisar-vps.yml`: el VPS hace pull al momento (sin esperar al temporizador).
La plantilla vive en `dsh-agentes/despliegue/github/avisar-vps.yml` y los secretos del repo (`VPS_SYNC_KEY` y
`VPS_SYNC_HOST`) los pone `dsh-agentes/herramientas/gh-triggers.mjs` (desde el PC, que es donde vive la llave dedicada).

## El gate

```sh
deno task check                          # el typecheck del componente (el kit se resuelve por CDN con su pin)
node --test pruebas/*.test.mjs           # las pruebas del gate (Node puro, sin red)
node agents/scripts/check-formato.mjs --repo .   # las tres reglas de formato
```

El índice maestro se verifica con la herramienta del estándar:
`node <dsh-agentes>/herramientas/migrar-agents.mjs <este-repo> --verificar-indice` (cero huérfanos).
