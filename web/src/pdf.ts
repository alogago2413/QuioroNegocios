import normal from './fuentes/hanken-grotesk-400.ttf?url';
import negrita from './fuentes/hanken-grotesk-700.ttf?url';
import pdfMake from 'pdfmake/build/pdfmake.js';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { conUnidad, formatoDinero } from '../../shared/dinero.ts';
import { fechaLarga, hoy } from '../../shared/fechas.ts';
import { MARCA, LOGO } from '../../shared/marca.ts';
import { MEDIOS, nombreTasa, plazo } from '../../shared/negocio.ts';
import { fechaTexto } from './contexto.ts';
import type { ClienteDetalle, Cotizacion, Empresa, Recibo, Venta, VentasDe } from './tipos.ts';

const TINTA = '#12262d', LINEA = '#d9e2e4', SUAVE = '#5b6f77', FONDO = '#eef4f4', OSCURO = '#24414a', ACENTO = '#0b7a75', ROJO = '#b3341f';
const INTERNO = 'Comprobante interno. No es un comprobante electrónico del Ministerio de Hacienda.';
/** La letra del documento no trae el símbolo del colón: la moneda se aclara una vez. */
const plata = (v: number) => formatoDinero(v).replace('₡', '');
const num = (v: number, extra: object = {}): TableCell => ({ text: plata(v), alignment: 'right', noWrap: true, ...extra });
const CUADRO = { hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => LINEA, paddingTop: () => 5, paddingBottom: () => 5, paddingLeft: () => 7, paddingRight: () => 7, fillColor: (fila: number) => (fila === 0 ? OSCURO : null) };
const LINEAS = { hLineWidth: (i: number) => (i === 0 ? 0 : 0.6), vLineWidth: () => 0, hLineColor: () => LINEA, paddingTop: () => 3.6, paddingBottom: () => 3.6 };
const cabecera = (izquierda: string[], derecha: string[]): TableCell[] => [...izquierda.map((text) => ({ text })), ...derecha.map((text) => ({ text, alignment: 'right' as const }))].map((c) => ({ ...c, color: '#ffffff', bold: true, fontSize: 8.5 }));
const subtitulo = (text: string): Content => ({ text, bold: true, fontSize: 11.5, margin: [0, 0, 0, 5] });
/** El documento es del negocio: la marca del sistema va abajo, sin competir con su logo. */
const sello = (ancho: number): Content => ({ columns: [{ svg: LOGO, width: 20 }, { text: MARCA, bold: true, fontSize: 8.5, color: ACENTO, margin: [0, 5.5, 0, 0], width: 'auto' }], columnGap: 5, width: ancho } as Content);
const renglones = (l: string[]): string => l.filter(Boolean).join('\n');

function crear(titulo: string, content: Content[], recibo = false): Promise<Blob> {
  const url = (x: string) => new URL(x, window.location.origin).href;
  pdfMake.addFonts({ Hanken: { normal: url(normal), bold: url(negrita), italics: url(normal), bolditalics: url(negrita) } });
  const doc: TDocumentDefinitions = {
    ...(recibo ? { pageSize: { width: 280, height: 'auto' }, pageMargins: [18, 18, 18, 18] } : { pageSize: 'LETTER', pageMargins: [42, 42, 42, 46] }),
    info: { title: titulo }, defaultStyle: { font: 'Hanken', fontSize: recibo ? 9 : 9.5, color: TINTA },
    footer: recibo ? undefined : (pagina, total) => ({ columns: [sello(110), { text: INTERNO, width: '*', margin: [0, 2, 0, 0] }, { text: `Página ${pagina} de ${total}`, alignment: 'right', width: 80, margin: [0, 2, 0, 0] }], margin: [42, 14, 42, 0], fontSize: 8, color: SUAVE }),
    content,
  };
  return pdfMake.createPdf(doc).getBlob();
}
const datosEmpresa = (e: Empresa) => renglones([e.cedula && `Cédula ${e.cedula}`, [e.telefono && `Tel. ${e.telefono}`, e.correo].filter(Boolean).join('   '), e.direccion]);
/** Membrete: el negocio a la izquierda y el documento a la derecha. */
const membrete = (e: Empresa, documento: string, numero: string, abajo: string): Content => ({
  columns: [
    ...(e.logo ? [{ image: e.logo, fit: [74, 60] as [number, number], width: 84 }] : []),
    { stack: [{ text: e.nombre, bold: true, fontSize: 16 }, { text: datosEmpresa(e), color: SUAVE, fontSize: 8.8, lineHeight: 1.15, margin: [0, 3, 0, 0] }], width: '*' },
    { stack: [{ text: documento, color: SUAVE, fontSize: 9 }, { text: numero, bold: true, fontSize: 16, color: ACENTO }, { text: abajo, fontSize: 9, margin: [0, 3, 0, 0] }], width: 170, alignment: 'right' },
  ], margin: [0, 0, 0, 18],
});
const anulado = (motivo: string): Content => ({ table: { widths: ['*'], body: [[{ text: `ANULADA${motivo ? `. ${motivo}` : ''}`, bold: true, color: ROJO, alignment: 'center', fillColor: '#fdeaee', margin: [0, 5, 0, 5] }]] }, layout: 'noBorders', margin: [0, 0, 0, 12] });

type Vendido = Pick<Cotizacion, 'subtotal' | 'descuento' | 'impuesto' | 'total' | 'cliente' | 'contacto' | 'lineas'>;
const dato = (rot: string, valor: string): Content => ({ stack: [{ text: rot, color: SUAVE, fontSize: 8.5 }, { text: valor, margin: [0, 2, 0, 0] }] });
const datosCliente = ({ cliente, contacto: c }: Vendido) => renglones([cliente, c?.cedula ? `Cédula ${c.cedula}` : '', c?.telefono ?? '', c?.direccion ?? '']);
const fichas = (...x: Content[]): Content => ({ table: { widths: ['*', 130, 130], body: [x.map((y) => ({ ...(y as object), fillColor: FONDO, margin: [8, 7, 8, 7] })) as TableCell[]] }, layout: 'noBorders', margin: [0, 0, 0, 14] });
const sumas = (v: Vendido): TableCell[][] => [
  ...(v.descuento > 0 ? [[{ text: 'Descuento ya aplicado' }, num(v.descuento)]] : []),
  ...(v.impuesto > 0 ? [[{ text: 'Subtotal sin IVA' }, num(v.subtotal)], [{ text: 'IVA' }, num(v.impuesto)]] : []),
  [{ text: 'Total en colones', bold: true, fontSize: 12 }, num(v.total, { bold: true, fontSize: 13 })],
];
function tablaProductos(v: Vendido): Content {
  const conIva = v.impuesto > 0, conDescuento = v.descuento > 0;
  return { table: { headerRows: 1, dontBreakRows: true, widths: [58, '*', 72, ...(conDescuento ? [66] : []), ...(conIva ? [40] : []), 82], body: [
    cabecera(['Cantidad', 'Descripción'], ['Precio', ...(conDescuento ? ['Descuento'] : []), ...(conIva ? ['IVA'] : []), 'Total']),
    ...v.lineas.map((l): TableCell[] => [{ text: conUnidad(l.cantidad, l.unidad) }, { stack: [{ text: l.nombre }, ...(l.codigo ? [{ text: l.codigo, fontSize: 8, color: SUAVE }] : [])] }, num(l.precio), ...(conDescuento ? [l.descuento ? num(l.descuento) : { text: '' }] : []), ...(conIva ? [{ text: nombreTasa(l.tasa), alignment: 'right' as const, color: SUAVE }] : []), num(l.total)]),
  ] }, layout: CUADRO, margin: [0, 0, 0, 12] };
}
const cierre = (nota: string, conIva: boolean, totales: TableCell[][]): Content => ({ columns: [
  { width: '*', stack: [...(nota ? [{ text: nota, color: SUAVE }] : []), ...(conIva ? [{ text: 'Los precios incluyen el IVA.', color: SUAVE, fontSize: 8.5, margin: [0, 4, 0, 0] as [number, number, number, number] }] : [])] },
  { width: 230, table: { widths: ['*', 'auto'], body: totales }, layout: LINEAS },
], columnGap: 24, margin: [0, 0, 0, 14] });

export function pdfCotizacion(q: Cotizacion, e: Empresa): Promise<Blob> {
  return crear(`Cotización ${q.numero}`, [
    membrete(e, 'Cotización', q.numero, fechaLarga(q.fecha)),
    fichas(dato('Para', datosCliente(q)), dato('Vale hasta', fechaLarga(q.vence)), dato('Atendió', q.usuario)),
    tablaProductos(q),
    cierre(q.nota, q.impuesto > 0, sumas(q)),
    { text: `Precios válidos hasta el ${fechaLarga(q.vence)}. Sujeto a existencias.`, color: SUAVE },
  ]);
}

/** Se guarda en negativo; en el papel va en positivo. */
function pdfDevolucion(v: Venta, e: Empresa): Promise<Blob> {
  const x = { ...v, total: -v.total, subtotal: -v.subtotal, impuesto: -v.impuesto, descuento: 0, lineas: v.lineas.map((l) => ({ ...l, cantidad: -l.cantidad, total: -l.total, descuento: 0 })) };
  const rebaja = x.total - v.reembolso;
  return crear(`Devolución ${v.numero}`, [
    membrete(e, 'Devolución', v.numero, `${fechaLarga(v.fecha)}, ${v.hora}`),
    ...(v.anulada ? [anulado(v.motivo)] : []),
    fichas(dato('Cliente', datosCliente(x)), dato('De la factura', v.devuelve?.numero ?? ''), dato('Vendedor', v.vendedor)),
    tablaProductos(x),
    cierre(v.nota, x.impuesto > 0, [...sumas(x), ...(v.reembolso ? [[{ text: `Devuelto en ${MEDIOS[v.medio_reembolso || 'otro'].toLowerCase()}` }, num(v.reembolso)]] : []), ...(rebaja ? [[{ text: 'Rebajado de lo que debía' }, num(rebaja)]] : [])]),
  ]);
}
export function pdfFactura(v: Venta, e: Empresa): Promise<Blob> {
  if (v.devuelve_id) return pdfDevolucion(v, e);
  const conIva = v.impuesto > 0;
  const formas = [...new Set(v.cobros.filter((x) => !x.recibo_id).map((x) => MEDIOS[x.medio]))].join(', ');
  const totales: TableCell[][] = [
    ...sumas(v),
    ...(v.devoluciones.some((d) => !d.anulada) ? [[{ text: 'Devuelto' }, num(-v.devoluciones.reduce((s, d) => s + (d.anulada ? 0 : d.total), 0))]] : []),
    ...(v.tipo === 'credito' && !v.anulada ? [...(v.prima ? [[{ text: 'Prima' }, num(v.prima)]] : []), ...(v.total - v.prima - v.rebajado - v.saldo > 0 ? [[{ text: 'Abonado' }, num(v.total - v.prima - v.rebajado - v.saldo)]] : []), [{ text: 'Saldo', bold: true }, num(v.saldo, { bold: true, color: v.saldo ? ACENTO : TINTA })]] : []),
  ];
  return crear(`Factura ${v.numero}`, [
    membrete(e, 'Factura', v.numero, `${fechaLarga(v.fecha)}, ${v.hora}`),
    ...(v.anulada ? [anulado(v.motivo)] : []),
    fichas(dato('Cliente', datosCliente(v)), dato('Condición', v.tipo === 'credito' ? `Crédito${v.forma && v.forma !== 'unico' && v.cuotas.length ? ` a ${plazo(v.forma, v.cuotas.length)}` : ''}` : `Contado${formas ? `, ${formas.toLowerCase()}` : ''}`), dato('Vendedor', v.vendedor)),
    tablaProductos(v),
    cierre(v.nota, conIva, totales),
    ...(v.cuotas.length && v.saldo ? [{ unbreakable: true, margin: [0, 0, 0, 14], stack: [subtitulo(v.cuotas.length === 1 ? 'Fecha de pago' : 'Plan de pagos'), { table: { headerRows: 1, widths: [40, '*', 90, 90], body: [cabecera(['Pago', 'Vence'], ['Monto', 'Pendiente']), ...v.cuotas.map((q): TableCell[] => [{ text: String(q.n) }, { text: fechaLarga(q.fecha) }, num(q.monto), num(q.monto - q.pagado)])] }, layout: CUADRO }] } as Content] : []),
    ...(e.como_pagar && v.saldo ? [{ text: [{ text: 'Cómo pagar: ', bold: true }, e.como_pagar], margin: [0, 0, 0, 10] } as Content] : []),
    ...(e.pie ? [{ text: e.pie, alignment: 'center', color: SUAVE, margin: [0, 8, 0, 0] } as Content] : []),
  ]);
}

export function pdfRecibo(r: Recibo, e: Empresa): Promise<Blob> {
  return crear(`Recibo ${r.numero}`, [
    ...(e.logo ? [{ image: e.logo, fit: [80, 54] as [number, number], alignment: 'center' as const, margin: [0, 0, 0, 6] as [number, number, number, number] }] : []),
    { text: e.nombre, bold: true, fontSize: 13, alignment: 'center' }, { text: datosEmpresa(e), color: SUAVE, fontSize: 8, alignment: 'center', margin: [0, 2, 0, 10] },
    ...(r.anulado ? [{ ...(anulado('') as object), table: { widths: ['*'], body: [[{ text: 'RECIBO ANULADO', bold: true, color: ROJO, alignment: 'center', fillColor: '#fdeaee', margin: [0, 5, 0, 5] }]] } } as Content] : []),
    { table: { widths: ['*'], body: [[{ stack: [{ text: `Recibo ${r.numero}`, fontSize: 9, color: SUAVE }, { text: `${plata(r.monto)} colones`, bold: true, fontSize: 17, color: OSCURO }], alignment: 'center', fillColor: FONDO, margin: [0, 8, 0, 8] }]] }, layout: 'noBorders', margin: [0, 0, 0, 8] },
    { table: { widths: ['auto', '*'], body: ([['Recibimos de', r.cliente], ['Fecha', fechaLarga(r.fecha)], ['Forma de pago', MEDIOS[r.medio]], ['Recibió', r.usuario], ...(r.nota ? [['Nota', r.nota]] : [])] as [string, string][]).map(([a, b]): TableCell[] => [{ text: a, color: SUAVE }, { text: b, alignment: 'right' }]) }, layout: LINEAS, margin: [0, 0, 0, 8] },
    { text: 'Se aplicó a', bold: true, margin: [0, 2, 0, 2] },
    { table: { widths: ['*', 'auto'], body: r.aplicado.map((a): TableCell[] => [{ text: `Factura ${a.numero}` }, num(a.monto)]) }, layout: LINEAS, margin: [0, 0, 0, 8] },
    { table: { widths: ['*', 'auto'], body: [[{ text: 'Debía' }, num(r.saldo_antes)], [{ text: 'Abono' }, num(r.monto)], [{ text: 'Queda debiendo', bold: true }, num(r.saldo_despues, { bold: true })]] }, layout: LINEAS },
    { text: INTERNO, fontSize: 7, color: SUAVE, alignment: 'center', margin: [0, 12, 0, 7] },
    { columns: [{ text: '', width: '*' }, sello(100), { text: '', width: '*' }] },
  ], true);
}

export function pdfVendedores(lista: VentasDe[], desde: string, hasta: string, e: Empresa): Promise<Blob> {
  const suma = (k: 'cuantas' | 'contado' | 'credito' | 'total') => lista.reduce((t, v) => t + v[k], 0);
  const n = (x: number, extra: object = {}): TableCell => ({ text: String(x), alignment: 'right', ...extra });
  const total = suma('total');
  return crear('Ventas por vendedor', [
    membrete(e, 'Reporte', 'Ventas por vendedor', `Del ${fechaLarga(desde)} al ${fechaLarga(hasta)}`),
    { table: { headerRows: 1, dontBreakRows: true, widths: ['*', 50, 82, 82, 86, 44], body: [cabecera(['Vendedor'], ['Facturas', 'Contado', 'Crédito', 'Total', 'Parte']),
      ...lista.map((v): TableCell[] => [{ text: v.nombre }, n(v.cuantas), num(v.contado), num(v.credito), num(v.total, { bold: true }), { text: total > 0 ? `${Math.round(v.total / total * 100)} %` : '', alignment: 'right' }]),
      [{ text: 'Total', bold: true }, n(suma('cuantas'), { bold: true }), num(suma('contado'), { bold: true }), num(suma('credito'), { bold: true }), num(total, { bold: true }), { text: '' }]] }, layout: CUADRO, margin: [0, 0, 0, 12] },
    { text: 'Montos en colones. Ya se restaron las devoluciones y no cuentan las facturas anuladas.', color: SUAVE, fontSize: 8.5 },
  ]);
}

export function pdfEstado(c: ClienteDetalle, e: Empresa): Promise<Blob> {
  const dato = (rot: string, v: number, color = TINTA): Content => ({ stack: [{ text: rot, color: SUAVE, fontSize: 8.5 }, { text: plata(v), bold: true, fontSize: 15, color, margin: [0, 2, 0, 0] }] });
  const recibos = c.recibos.filter((r) => !r.anulado).slice(0, 15);
  return crear(`Estado de cuenta de ${c.nombre}`, [
    membrete(e, 'Estado de cuenta', c.nombre, `Al ${fechaLarga(hoy())}`),
    { columns: [dato('Debe en total', c.saldo), dato('Atrasado', c.vencido, c.vencido ? ROJO : TINTA), dato('Facturas pendientes', 0)].map((x, i) => (i === 2 ? { stack: [{ text: 'Facturas pendientes', color: SUAVE, fontSize: 8.5 }, { text: String(c.deben.length), bold: true, fontSize: 15, margin: [0, 2, 0, 0] as [number, number, number, number] }] } : x)), margin: [0, 0, 0, 16] },
    subtitulo('Facturas pendientes'),
    c.deben.length ? { table: { headerRows: 1, dontBreakRows: true, widths: [70, 70, '*', 76, 76, 76], body: [cabecera(['Factura', 'Fecha', 'Próximo pago'], ['Total', 'Atrasado', 'Saldo']), ...c.deben.map((v): TableCell[] => [{ text: v.numero }, { text: fechaTexto(v.fecha) }, { text: v.proxima ? fechaTexto(v.proxima) : '' }, num(v.total), num(v.vencido, v.vencido ? { color: ROJO } : {}), num(v.saldo, { bold: true })])] }, layout: CUADRO, margin: [0, 0, 0, 16] } : { text: 'No debe nada.', margin: [0, 0, 0, 16] },
    ...(recibos.length ? [subtitulo('Últimos abonos'), { table: { headerRows: 1, dontBreakRows: true, widths: [70, 70, '*', 90], body: [cabecera(['Recibo', 'Fecha', 'Forma de pago'], ['Monto']), ...recibos.map((r): TableCell[] => [{ text: r.numero }, { text: fechaTexto(r.fecha) }, { text: MEDIOS[r.medio] }, num(r.monto)])] }, layout: CUADRO, margin: [0, 0, 0, 16] } as Content] : []),
    { text: 'Montos en colones.', color: SUAVE, fontSize: 8.5 },
    ...(e.como_pagar && c.saldo ? [{ text: [{ text: 'Cómo pagar: ', bold: true }, e.como_pagar], margin: [0, 8, 0, 0] } as Content] : []),
  ]);
}
