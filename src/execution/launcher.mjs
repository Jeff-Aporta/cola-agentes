// launcher.mjs — arma el comando del agente desde la plantilla de configuración.
// {brief} = brief entre comillas simples, {folder} = carpeta de trabajo, {key} = NOMBRE de la variable de
// entorno de la llave (el valor nunca va en la línea de comandos; el agente lo lee de su entorno,
// p. ej. "$MI_VARIABLE"). Los marcadores viejos ({carpeta} y {llave}) siguen valiendo: se retiran en la Ola 6.

/**
 * Cita un valor para la línea de comandos (comillas simples, con las comillas internas escapadas).
 * @param {unknown} value
 * @returns {string}
 */
export const quote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

/**
 * Arma el comando del agente desde la plantilla.
 * @param {string} template - La plantilla de la configuración.
 * @param {{brief: string, folder?: string, key?: string}} values
 * @returns {string} El comando.
 */
export function buildCommand(template, { brief, folder = '.', key = '' }) {
  return template
    .replaceAll('{brief}', quote(brief))
    .replaceAll('{folder}', quote(folder))
    .replaceAll('{key}', key)
    .replaceAll('{carpeta}', quote(folder))
    .replaceAll('{llave}', key);
}
