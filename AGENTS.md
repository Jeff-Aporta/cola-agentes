# cola-agentes

Cola de agentes de IA (o de cualquier comando) con prioridades, dependencias, cotas por llave, nodos SSH y panel web.
Node >= 20, sin dependencias npm. El panel es un **plugin del kit** (`iswc-plugin/v1`).

## Estructura

| Ruta | Qué es |
|---|---|
| `src/` | El código del producto: gestor, servidor, cola, launcher y el componente del panel (`src/js/components/cola/panel/`). |
| `view/` | Las vistas HTML que sirve el producto: `view/panel/` (la vista del plugin) y `view/demo/` (la demo del playground). |
| `agents/scripts/` | Los scripts de los procedimientos: `build.mjs` (el build del plugin con el conversor del kit) y `build-scss.mjs`. |
| `pruebas/` | Las pruebas del gate (`node --test pruebas/*.test.mjs`). |
| `dist/cdn/` | Lo que el build publica y el servidor sirve en `/dist/cdn/*` (se versiona). |
| `bin/` | La CLI (`cola`). |

## Índice de los `.md` (cero huérfanos)

- [README.md](README.md) — Qué es la cola, cómo se instala, la configuración, la API y los turnos pesados.
- [SECURITY.md](SECURITY.md) — El modelo de seguridad: el token de administración y qué expone el panel.
- [src/js/components/cola/panel/cola-panel.md](src/js/components/cola/panel/cola-panel.md) — El contrato del componente `cola-panel`: qué hace, qué NO hace y los casos borde.

## La demo

La demo (el playground del plugin) vive en `view/demo/`: el catálogo en `view/demo/manifest.json` y las páginas en
`view/demo/<componente>/index.html`. El build la publica en `dist/cdn/demo/manifest.json`.
