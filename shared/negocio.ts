// Reglas del negocio que comparten el servidor y la pantalla.
import { MIL } from './dinero.ts';
import { diaDe, diasDelMes, fechaEnMes, mesDe, sumarDias, sumarMeses } from './fechas.ts';

export const ROLES = { admin: 'Administrador', vendedor: 'Vendedor', consulta: 'Consulta' } as const;
export type Rol = keyof typeof ROLES;
export const MEDIOS = { efectivo: 'Efectivo', sinpe: 'SINPE Móvil', tarjeta: 'Tarjeta', transferencia: 'Transferencia', otro: 'Otro' } as const;
export type Medio = keyof typeof MEDIOS;
/** Tarifas de IVA, en centésimas de punto: 1300 es 13 %. */
export const TASAS = [1300, 400, 200, 100, 0] as const;
export const nombreTasa = (t: number): string => (t ? `${t / 100} %` : 'Exento');
export const MOTIVOS = { conteo: 'Conteo físico', dano: 'Dañado o vencido', consumo: 'Consumo del negocio', devolucion: 'Devolución', otro: 'Otro' } as const;
export type Motivo = keyof typeof MOTIVOS;
export const UNIDADES = ['unidad', 'kg', 'g', 'litro', 'metro', 'caja', 'paquete', 'par', 'docena', 'servicio'];
export const FORMAS = { semanal: 'Semanas', quincenal: 'Quincenas', mensual: 'Meses', unico: 'Una fecha' } as const;
export type Forma = keyof typeof FORMAS;
const PLAZO: Record<Forma, [string, string]> = { semanal: ['semana', 'semanas'], quincenal: ['quincena', 'quincenas'], mensual: ['mes', 'meses'], unico: ['pago', 'pagos'] };
export const plazo = (forma: Forma, n: number): string => `${n} ${PLAZO[forma][n === 1 ? 0 : 1]}`;

export const precioSinIva = (precio: number, tasa: number): number => Math.round(precio * 10_000 / (10_000 + tasa));
/** Precio final, en colones enteros, para ganar ese porcentaje sobre el costo. */
export const precioPara = (costo: number, porcentaje: number, tasa: number): number => Math.round(costo * (100 + porcentaje) * (10_000 + tasa) / 100_000_000) * 100;
/** Cuánto se gana sobre el costo, en porcentaje con un decimal. Sin costo no se sabe. */
export const gananciaDe = (costo: number, precio: number, tasa: number): number | null => (costo > 0 ? Math.round((precioSinIva(precio, tasa) - costo) / costo * 1000) / 10 : null);

export const codigoDe = (letras: string, n: number): string => `${letras}-${String(n).padStart(4, '0')}`;
/** Tres letras para los códigos de una categoría, distintas de las que ya se usan: Bebidas es BEB. */
export function letrasDe(nombre: string, usadas: string[]): string {
  const t = nombre.normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '').padEnd(3, 'X');
  const opciones = [t.slice(0, 3), ...[...t.slice(3)].map((l) => t.slice(0, 2) + l)];
  for (let n = 2; n <= usadas.length + 2; n++) opciones.push(`${t.slice(0, 2)}${n}`);
  return opciones.find((o) => !usadas.includes(o))!;
}

export interface Entrada { cantidad: number; precio: number; descuento: number; tasa: number }
export interface Calculo { bruto: number; total: number; impuesto: number; base: number }
/** El precio es el que paga el cliente, con el IVA incluido; aquí se separa. `null` si el descuento pasa el valor de la línea o el monto es desmedido. */
export function calcularLinea({ cantidad, precio, descuento, tasa }: Entrada): Calculo | null {
  if (cantidad * precio > Number.MAX_SAFE_INTEGER) return null;
  const bruto = Math.round(cantidad * precio / MIL);
  const total = bruto - descuento;
  if (total < 0) return null;
  const base = Math.round(total * 10_000 / (10_000 + tasa));
  return { bruto, total, base, impuesto: total - base };
}

/** Costo promedio ponderado después de una entrada. Si no quedaba nada, manda el costo nuevo. */
export function costoPromedio(existencia: number, costo: number, cantidad: number, costoLinea: number): number {
  const antes = Math.max(existencia, 0);
  return antes + cantidad > 0 ? Math.round((antes * costo / MIL + costoLinea) * MIL / (antes + cantidad)) : costo;
}

export interface Cuota { n: number; fecha: string; monto: number }
/** Fecha del pago `i`, contando desde cero. Las quincenas son dos por mes: del 15 pasa al 30, o al último día si el mes es más corto. */
export function fechaPago(forma: Forma, primera: string, i: number): string {
  if (forma === 'unico' || i === 0) return primera;
  if (forma === 'semanal') return sumarDias(primera, i * 7);
  const mes = mesDe(primera), dia = diaDe(primera);
  if (forma === 'mensual') return fechaEnMes(sumarMeses(mes, i), dia);
  const d = dia === diasDelMes(mes) ? 30 : dia;
  const mitad = (d > 15 ? 1 : 0) + i; // cuántas quincenas van desde el inicio del mes
  return fechaEnMes(sumarMeses(mes, Math.floor(mitad / 2)), (d > 15 ? d - 15 : d) + (mitad % 2) * 15);
}
/** Si no se indica otra fecha, el primer pago es un periodo después de la venta. */
export const primerPago = (forma: Forma, venta: string): string => fechaPago(forma === 'unico' ? 'mensual' : forma, venta, 1);
/** Reparte el saldo en partes iguales, en colones enteros; lo que sobra va en la última. */
export function crearCuotas(saldo: number, forma: Forma, cuantas: number, primera: string): Cuota[] {
  const n = forma === 'unico' ? 1 : cuantas;
  const parte = Math.floor(saldo / n / 100) * 100 || Math.floor(saldo / n);
  return Array.from({ length: n }, (_, i) => ({
    n: i + 1, monto: i === n - 1 ? saldo - parte * (n - 1) : parte,
    fecha: fechaPago(forma, primera, i),
  }));
}
export interface CuotaVista extends Cuota { pagado: number; estado: 'pagada' | 'parcial' | 'vencida' | 'pendiente' }
/** Lo devuelto de una factura a crédito se le quita a sus últimos pagos: los que siguen no cambian. */
export function rebajarCuotas<T extends Cuota>(cuotas: T[], rebaja: number): T[] {
  let queda = rebaja;
  return cuotas.toReversed().map((c) => { const x = Math.min(queda, c.monto); queda -= x; return { ...c, monto: c.monto - x }; }).filter((c) => c.monto > 0).toReversed();
}
/** Parte de un monto que toca a `cantidad` de `de`, después de otras `antes`. Por partes o de una vez, siempre suma lo mismo. */
export const parteDe = (monto: number, de: number, antes: number, cantidad: number): number => Math.round(monto * ((antes + cantidad) / de)) - Math.round(monto * (antes / de));
/** Lo abonado cubre primero las cuotas más viejas. No se guarda: siempre se calcula. */
export function estadoCuotas(cuotas: Cuota[], abonado: number, hoy: string): CuotaVista[] {
  let queda = abonado;
  return cuotas.map((c) => {
    const pagado = Math.min(queda, c.monto);
    queda -= pagado;
    return { ...c, pagado, estado: pagado >= c.monto ? 'pagada' : c.fecha < hoy ? 'vencida' : pagado > 0 ? 'parcial' : 'pendiente' };
  });
}
export function atraso(cuotas: Cuota[], abonado: number, hoy: string): { vencido: number; proxima: string | null; faltan: { fecha: string; monto: number }[] } {
  const lista = estadoCuotas(cuotas, abonado, hoy);
  const faltan = lista.filter((c) => c.estado !== 'pagada').map((c) => ({ fecha: c.fecha, monto: c.monto - c.pagado }));
  return { faltan, vencido: lista.filter((c) => c.estado === 'vencida').reduce((t, c) => t + c.monto - c.pagado, 0), proxima: faltan[0]?.fecha ?? null };
}
/** Reparte un abono entre varias facturas, pago por pago: primero lo que vence antes. */
export function repartir(facturas: { id: number; faltan: { fecha: string; monto: number }[] }[], abono: number): Map<number, number> {
  const partes = new Map<number, number>();
  let queda = abono;
  for (const p of facturas.flatMap((f) => f.faltan.map((x) => ({ ...x, id: f.id }))).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id)) {
    const parte = Math.min(queda, p.monto);
    if (!parte) break;
    partes.set(p.id, (partes.get(p.id) ?? 0) + parte);
    queda -= parte;
  }
  return partes;
}
/** Lo que al cliente le toca pagar ya: todo lo atrasado o, si está al día, el próximo pago. */
export const leToca = (facturas: { vencido: number; faltan: { fecha: string; monto: number }[] }[]): number =>
  facturas.reduce((s, f) => s + f.vencido, 0) || (facturas.flatMap((f) => f.faltan).sort((a, b) => a.fecha.localeCompare(b.fecha))[0]?.monto ?? 0);
