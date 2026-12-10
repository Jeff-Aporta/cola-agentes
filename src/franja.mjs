// franja.mjs — franja horaria en la que la cola trabaja aunque la pausa global esté puesta.
// Presente pero DESACTIVADA y OCULTA por defecto (config.franja.activa / visible).
export function aMinutos(v) {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(String(v ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  return h <= 23 && mi <= 59 ? h * 60 + mi : null;
}

export function minutoEnZona(fecha, zona) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(fecha);
  const val = (t) => Number(p.find((x) => x.type === t).value);
  return val('hour') * 60 + val('minute');
}

export function dentroDeFranja(franja, fecha = new Date()) {
  if (!franja?.activa) return false;
  const d = aMinutos(franja.desde);
  const h = aMinutos(franja.hasta);
  if (d === null || h === null) return false;
  if (d === h) return true;
  const m = minutoEnZona(fecha, franja.zona ?? 'UTC');
  return d < h ? m >= d && m < h : m >= d || m < h;
}
