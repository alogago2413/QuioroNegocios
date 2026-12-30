import { describe, expect, it } from 'vitest';
import { conUnidad, formatoCantidad, formatoDinero, leerNumero } from '../shared/dinero.ts';
import { atraso, calcularLinea, costoPromedio, crearCuotas, estadoCuotas } from '../shared/negocio.ts';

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
    expect(c.map((x) => x.monto)).toEqual([33_333, 33_333, 33_334]);
    expect(crearCuotas(500, 'unico', 9, '2026-05-01')).toHaveLength(1);
    expect(crearCuotas(500, 'semanal', 2, '2026-12-28')[1]!.fecha).toBe('2027-01-04');
  });
  it('lo abonado cubre primero lo más viejo', () => {
    const c = crearCuotas(300, 'mensual', 3, '2026-01-10');
    expect(estadoCuotas(c, 150, '2026-02-15').map((x) => x.estado)).toEqual(['pagada', 'vencida', 'pendiente']);
    expect(atraso(c, 150, '2026-02-15')).toEqual({ vencido: 50, proxima: '2026-02-10' });
    expect(atraso(c, 150, '2026-02-10').vencido).toBe(0); // el mismo día todavía no está atrasada
    expect(atraso(c, 300, '2027-01-01')).toEqual({ vencido: 0, proxima: null });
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
