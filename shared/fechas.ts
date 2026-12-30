// Fechas como texto ISO (YYYY-MM-DD) y meses como YYYY-MM. Se calcula en UTC para que
// la zona horaria del servidor nunca corra un día.
export const ZONA = 'America/Costa_Rica';

export const hoy = (ahora = new Date(), zona = ZONA): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
export const horaLocal = (ahora = new Date(), zona = ZONA): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ahora);

export const mesDe = (fecha: string): string => fecha.slice(0, 7);
export const diaDe = (fecha: string): number => Number(fecha.slice(8, 10));

export function diasDelMes(mes: string): number {
  const [anio, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(anio, m, 0)).getUTCDate();
}
/** Fecha dentro del mes; si el día no existe (30 de febrero) usa el último. */
export const fechaEnMes = (mes: string, dia: number): string =>
  `${mes}-${String(Math.min(Math.max(1, dia), diasDelMes(mes))).padStart(2, '0')}`;

export function sumarMeses(mes: string, cantidad: number): string {
  const [anio, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(anio, m - 1 + cantidad, 1)).toISOString().slice(0, 7);
}
export function sumarDias(fecha: string, cantidad: number): string {
  const base = new Date(`${fecha}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + cantidad);
  return base.toISOString().slice(0, 10);
}
/** Cuántos días van de una fecha a otra, contando las dos. */
export const cuantosDias = (desde: string, hasta: string): number => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000) + 1;
export function mesesEntre(desde: string, hasta: string): string[] {
  const meses: string[] = [];
  for (let mes = desde; mes <= hasta && meses.length < 600; mes = sumarMeses(mes, 1)) meses.push(mes);
  return meses;
}
export const esFecha = (texto: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombreMes = (mes: string, conAnio = true): string => {
  const nombre = MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
  return conAnio ? `${nombre} ${mes.slice(0, 4)}` : nombre;
};
export const mesCorto = (mes: string): string => nombreMes(mes, false).slice(0, 3);
export const fechaCorta = (fecha: string): string => `${diaDe(fecha)} ${mesCorto(mesDe(fecha))}`;
export const fechaLarga = (fecha: string): string => `${diaDe(fecha)} de ${nombreMes(mesDe(fecha), false)} de ${fecha.slice(0, 4)}`;
