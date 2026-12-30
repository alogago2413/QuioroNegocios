// Los montos se guardan como enteros en céntimos y las cantidades en milésimas, para no arrastrar errores de redondeo.
export const SIMBOLO = '₡';
export const aCentimos = (valor: number): number => Math.round((valor + Number.EPSILON) * 100);

/** Formato costarricense, siempre con dos decimales: ₡12 500,00. */
export function formatoDinero(centimos: number): string {
  const absoluto = Math.abs(Math.round(centimos));
  const entero = Math.floor(absoluto / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${centimos < 0 ? '−' : ''}${SIMBOLO}${entero},${(absoluto % 100).toString().padStart(2, '0')}`;
}
/** Versión corta para ejes: ₡1,2 M, ₡350 mil. */
export function formatoCorto(centimos: number): string {
  const valor = Math.abs(centimos) / 100;
  const signo = centimos < 0 ? '−' : '';
  const numero = (n: number) => n.toFixed(n < 10 ? 1 : 0).replace('.', ',').replace(',0', '');
  if (valor >= 999_500) return `${signo}${SIMBOLO}${numero(valor / 1_000_000)} M`;
  if (valor >= 1000) return `${signo}${SIMBOLO}${Math.round(valor / 1000)} mil`;
  return `${signo}${SIMBOLO}${Math.round(valor)}`;
}

/**
 * Lee un número escrito por una persona ("12.500,00", "12,500.00", "12500"). Con un solo separador seguido de
 * exactamente tres dígitos se toma como miles, salvo en cantidades (`miles = false`), donde 1,250 es uno y cuarto.
 */
export function leerNumero(entrada: string, miles = true): number | null {
  const texto = entrada.replace(/[₡'’\s\u00a0\u202f]/g, '').replace('−', '-');
  if (!/^-?\d[\d.,]*$/.test(texto)) return null;
  let numero = texto.replace(/[.,]+$/, '');
  const ultimo = Math.max(numero.lastIndexOf('.'), numero.lastIndexOf(','));
  if (ultimo >= 0) {
    const separador = numero[ultimo]!;
    const decimales = numero.length - ultimo - 1;
    const hayOtro = numero.includes(separador === '.' ? ',' : '.');
    const esDecimal = numero.split(separador).length === 2 && (hayOtro || !miles || decimales !== 3);
    numero = esDecimal ? `${numero.slice(0, ultimo).replace(/[.,]/g, '')}.${numero.slice(ultimo + 1)}` : numero.replace(/[.,]/g, '');
  }
  const valor = Number(numero);
  return Number.isFinite(valor) ? valor : null;
}

export const MIL = 1000;
/** Cantidad en milésimas a texto: 1500 es «1,5». */
export function formatoCantidad(milesimas: number): string {
  const absoluto = Math.abs(milesimas);
  const decimales = String(absoluto % MIL).padStart(3, '0').replace(/0+$/, '');
  return `${milesimas < 0 ? '−' : ''}${Math.floor(absoluto / MIL).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}${decimales && `,${decimales}`}`;
}

const PLURAL: Record<string, string> = { litro: 'litros', metro: 'metros', caja: 'cajas', paquete: 'paquetes', par: 'pares', docena: 'docenas' };
/** «3 cajas», «1,5 kg». Lo que se cuenta por unidad o servicio lleva solo el número. */
export const conUnidad = (cantidad: number, unidad: string): string => `${formatoCantidad(cantidad)}${unidad === 'unidad' || unidad === 'servicio' ? '' : ` ${cantidad === MIL ? unidad : PLURAL[unidad] ?? unidad}`}`;
