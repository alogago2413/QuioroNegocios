import { describe, expect, it } from 'vitest';
import { conUnidad, formatoCantidad, formatoDinero, leerNumero } from '../shared/dinero.ts';
import { atraso, calcularLinea, codigoDe, costoPromedio, crearCuotas, estadoCuotas, fechaPago, gananciaDe, letrasDe, leToca, precioPara, primerPago, repartir } from '../shared/negocio.ts';

describe('líneas', () => {
  it('separa el IVA incluido sin perder céntimos', () => {
    for (const precio of [100, 113_000, 99_999, 1, 7_777_777]) for (const tasa of [0, 100, 400, 1300]) {
      const x = calcularLinea({ cantidad: 1500, precio, descuento: 0, tasa })!;
      expect(x.base + x.impuesto).toBe(x.total);
    }
    expect(calcularLinea({ cantidad: 1000, precio: 113_000, descuento: 0, tasa: 1300 })).toEqual({ bruto: 113_000, total: 113_000, base: 100_000, impuesto: 13_000 });
  });
  it('rechaza descuentos mayores que la línea y montos desmedidos', () => {
    expect(calcularLinea({ cantidad: 1000, precio: 100, descuento: 101, tasa: 0 })).toBeNull();
    expect(calcularLinea({ cantidad: 1e9, precio: 1e11, descuento: 0, tasa: 0 })).toBeNull();
  });
});
describe('costo promedio', () => {
  it('pondera, y si no había nada manda el nuevo', () => {
    expect(costoPromedio(10_000, 100, 10_000, 2_000)).toBe(150);
    expect(costoPromedio(0, 100, 5_000, 1_000)).toBe(200);
    expect(costoPromedio(-3_000, 100, 5_000, 1_000)).toBe(200);
  });
});
describe('cuotas', () => {
  it('suman exactamente el saldo y respetan los meses cortos', () => {
    const c = crearCuotas(100_000, 'mensual', 3, '2026-01-31');
    expect(c.map((x) => x.fecha)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(c.map((x) => x.monto)).toEqual([33_300, 33_300, 33_400]);
    expect(crearCuotas(5, 'mensual', 3, '2026-01-31').map((x) => x.monto)).toEqual([1, 1, 3]);
    expect(crearCuotas(500, 'unico', 9, '2026-05-01')).toHaveLength(1);
    expect(crearCuotas(500, 'semanal', 2, '2026-12-28')[1]!.fecha).toBe('2027-01-04');
  });
  it('las quincenas son dos por mes y no se corren', () => {
    const q = (primera: string, n: number) => Array.from({ length: n }, (_, i) => fechaPago('quincenal', primera, i));
    expect(q('2026-01-15', 5)).toEqual(['2026-01-15', '2026-01-30', '2026-02-15', '2026-02-28', '2026-03-15']);
    expect(q('2026-11-30', 4)).toEqual(['2026-11-30', '2026-12-15', '2026-12-30', '2027-01-15']);
    expect(q('2026-01-31', 3)).toEqual(['2026-01-31', '2026-02-15', '2026-02-28']);
    expect(q('2026-01-05', 3)).toEqual(['2026-01-05', '2026-01-20', '2026-02-05']);
  });
  it('el primer pago es un periodo después de la venta', () => {
    expect((['semanal', 'quincenal', 'mensual', 'unico'] as const).map((f) => primerPago(f, '2026-01-31'))).toEqual(['2026-02-07', '2026-02-15', '2026-02-28', '2026-02-28']);
  });
  it('un abono se reparte pago por pago entre las facturas', () => {
    const a = { id: 1, vencido: 0, faltan: [{ fecha: '2026-01-05', monto: 100 }, { fecha: '2026-02-05', monto: 100 }] }, b = { id: 2, vencido: 0, faltan: [{ fecha: '2026-01-10', monto: 50 }] };
    expect([...repartir([a, b], 160)]).toEqual([[1, 110], [2, 50]]);
    expect(leToca([b, a])).toBe(100);
    expect(leToca([b, { ...a, vencido: 30 }])).toBe(30);
  });
  it('lo abonado cubre primero lo más viejo', () => {
    const c = crearCuotas(300, 'mensual', 3, '2026-01-10');
    expect(estadoCuotas(c, 150, '2026-02-15').map((x) => x.estado)).toEqual(['pagada', 'vencida', 'pendiente']);
    expect(atraso(c, 150, '2026-02-15')).toMatchObject({ vencido: 50, proxima: '2026-02-10' });
    expect(atraso(c, 150, '2026-02-10').vencido).toBe(0); // el mismo día todavía no está atrasada
    expect(atraso(c, 300, '2027-01-01')).toEqual({ vencido: 0, proxima: null, faltan: [] });
  });
});
describe('números', () => {
  it('lee lo que se escribe', () => {
    expect(leerNumero('12 500,50')).toBe(12_500.5);
    expect(leerNumero('12500')).toBe(12_500);
    expect(leerNumero('1,5', false)).toBe(1.5);
    expect(leerNumero('1.5', false)).toBe(1.5);
    expect(leerNumero('hola')).toBeNull();
    expect(leerNumero(formatoDinero(1_234_567_89).replace('₡', ''))).toBe(1_234_567.89);
    expect(leerNumero(formatoCantidad(1_250), false)).toBe(1.25);
    expect(leerNumero(formatoCantidad(12_345_000), false)).toBe(12_345);
  });
});

it('nombra las cantidades según se vende', () => {
  expect(conUnidad(32_000, 'servicio')).toBe('32');
  expect(conUnidad(1_000, 'caja')).toBe('1 caja');
  expect(conUnidad(3_000, 'caja')).toBe('3 cajas');
  expect(conUnidad(1_500, 'kg')).toBe('1,5 kg');
});

describe('precio y códigos', () => {
  it('del costo y la ganancia sale el precio, y al revés', () => {
    expect(precioPara(100_000, 30, 1300)).toBe(146_900);
    expect(gananciaDe(100_000, 146_900, 1300)).toBe(30);
    expect(precioPara(100_000, 30, 0)).toBe(130_000);
    expect(gananciaDe(100_000, 90_400, 1300)).toBe(-20);
    expect(gananciaDe(0, 90_400, 1300)).toBeNull();
  });
  it('las letras de cada categoría son cortas y distintas', () => {
    expect(letrasDe('Lácteos', [])).toBe('LAC');
    expect(letrasDe('Lácteos', ['LAC'])).toBe('LAT');
    expect(letrasDe('Ñ', [])).toBe('NXX');
    expect(letrasDe('Ñ', ['NXX'])).toBe('NX2');
    expect(codigoDe('LAC', 12)).toBe('LAC-0012');
  });
});
