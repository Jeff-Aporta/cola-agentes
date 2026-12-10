// lanzador.mjs — arma el comando del agente desde la plantilla de configuración.
// {brief} = brief entre comillas simples, {carpeta} = carpeta de trabajo, {llave} = NOMBRE de la variable de entorno
// de la llave (el valor nunca va en la línea de comandos; el agente lo lee de su entorno, p. ej. "$MI_VARIABLE").
export const citar = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

export function armarComando(plantilla, { brief, carpeta = '.', llave = '' }) {
  return plantilla
    .replaceAll('{brief}', citar(brief))
    .replaceAll('{carpeta}', citar(carpeta))
    .replaceAll('{llave}', llave);
}
