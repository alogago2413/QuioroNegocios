import { useState } from 'react';
import { Download } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { conUnidad } from '../../../shared/dinero.ts';
import { nombreTasa } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { contar, usarNegocio } from '../contexto.ts';
import type { VentasDe } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas } from '../ui/base.tsx';
import { cuantosDias } from '../../../shared/fechas.ts';
import { Columnas } from '../ui/graficos.tsx';
import { PorVendedor } from '../ui/por-vendedor.tsx';
import { Barras, esteMes, Fechas, type Rango } from '../ui/negocio.tsx';

interface Grupo { nombre: string; total: number; cuantas?: number }
interface Iva { tasa: number; base: number; impuesto: number }
interface Reporte { ventas: { cuantas: number; total: number; neto: number; impuesto: number; costo: number; descuento: number; credito: number; devuelto: number }; gastos: number; ingresos: number; utilidad: number; productos: { id: number; nombre: string; unidad: string; cantidad: number; total: number; ganancia: number }[]; categorias: Grupo[]; vendedores: VentasDe[]; gastos_categoria: Grupo[]; iva_ventas: Iva[]; iva_compras: Iva[]; inventario: { productos: number; costo: number; venta: number };
  evolucion: { mes: string; ventas: number; utilidad: number }[]; anterior: { total: number; utilidad: number }; semana: { dia: number; total: number; cuantas: number }[];
  pronto: { id: number; nombre: string; unidad: string; existencia: number; vendido: number; dias: number; comprar: number }[]; quietos: { id: number; nombre: string; unidad: string; existencia: number; valor: number }[] }
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** Lo importante del periodo, dicho en palabras. */
function resumir(d: Reporte, dias: number) {
  const vendido = d.productos[0];
  const rentable = d.productos.reduce<Reporte['productos'][number] | undefined>((a, p) => (p.ganancia > (a?.ganancia ?? 0) ? p : a), undefined);
  const gasto = d.gastos_categoria[0];
  const cambio = d.ventas.total - d.anterior.total;
  return [
    vendido && <>Lo que más se vendió fue <b>{vendido.nombre}</b>: <Dinero v={vendido.total} />.</>,
    rentable && <>{rentable.id === vendido?.id ? 'También es lo que más ganancia dejó' : <>Lo que más ganancia dejó fue <b>{rentable.nombre}</b></>}: <Dinero v={rentable.ganancia} />.</>,
    d.anterior.total > 0 && cambio !== 0 && <>Vendió <Dinero v={Math.abs(cambio)} /> {cambio > 0 ? 'más' : 'menos'} que en {dias === 1 ? 'el día anterior' : `los ${dias} días anteriores`}.</>,
    dias >= 14 && d.semana[0] && <>El día que más vende es el <b>{DIAS[d.semana[0].dia]}</b>.</>,
    gasto && <>En lo que más gastó fue <b>{gasto.nombre || 'Sin categoría'}</b>: <Dinero v={gasto.total} />.</>,
  ].filter(Boolean);
}
export default function Reportes() {
  const [q, setQ] = useSearchParams();
  const [r, setR] = useState(esteMes);
  const ver = q.get('ver') === 'vendedores' ? 'vendedores' : 'general';
  return (
    <>
      <Encabezado titulo="Reportes"><Pestanas etiqueta="Reporte" valor={ver} cambiar={(v) => setQ(v === 'general' ? {} : { ver: v }, { replace: true })} opciones={[['general', 'General'], ['vendedores', 'Por vendedor']]} /></Encabezado>
      <Fechas valor={r} cambiar={setR} />
      {ver === 'vendedores' ? <PorVendedor r={r} /> : <General r={r} verVendedores={() => setQ({ ver: 'vendedores' }, { replace: true })} />}
    </>
  );
}
function General({ r, verVendedores }: { r: Rango; verVendedores: () => void }) {
  const { empresa } = usarNegocio();
  const [todos, setTodos] = useState(false);
  const { data: d, error } = usar<Reporte>(`/reportes?${new URLSearchParams({ ...r })}`);
  const iva = (l: Iva[]) => l.reduce((t, x) => t + x.impuesto, 0);
  const hallazgos = d ? resumir(d, cuantosDias(r.desde, r.hasta)) : [];
  return (
    <>
      {!d ? <Carga error={error} /> : <>
        <div className="kpis">
          <div data-tono="heroe"><span className="rot">{d.utilidad < 0 ? 'Pérdida' : 'Ganancia'}</span><span className="valor"><Dinero v={d.utilidad} /></span><small>{d.ventas.neto > 0 && `${Math.round(d.utilidad / d.ventas.neto * 100)} % de lo vendido sin IVA`}</small></div>
          <div data-tono="entra"><span className="rot">Ventas</span><span className="valor"><Dinero v={d.ventas.total} /></span><small>{contar(d.ventas.cuantas, 'factura')}, <Dinero v={d.ventas.credito} /> a crédito{d.ventas.devuelto > 0 && <>. Ya sin <Dinero v={d.ventas.devuelto} /> devueltos</>}</small></div>
          <div data-tono="sale"><span className="rot">Gastos</span><span className="valor"><Dinero v={d.gastos} /></span></div>
          <div data-tono="info"><span className="rot">Promedio por factura</span><span className="valor"><Dinero v={d.ventas.cuantas ? Math.round(d.ventas.total / d.ventas.cuantas) : 0} /></span></div>
        </div>
        {d.evolucion.length > 1 && <section className="panel"><h2>Cómo le fue</h2><Columnas alto={240} datos={d.evolucion} series={[{ clave: 'ventas', nombre: 'Ventas', color: 6 }, { clave: 'utilidad', nombre: 'Ganancia', color: 3 }]} /></section>}
        <div className="dos">
          <div className="pila">
            {hallazgos.length > 0 && <section className="panel"><h2>Lo que conviene saber</h2><ul className="hallazgos">{hallazgos.map((h, i) => <li key={i}>{h}</li>)}</ul></section>}
            <section className="panel tabla-panel"><div className="panel-alto" style={{ padding: '16px 20px 12px' }}><h2>Lo que más se vendió</h2></div>{d.productos.length === 0 ? <p className="suave" style={{ padding: '0 20px 18px' }}>No hubo ventas en estas fechas.</p> : <><table className="tabla"><thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Vendido</th><th className="num">Ganancia</th></tr></thead><tbody>{d.productos.slice(0, todos ? 50 : 10).map((p) => <tr key={p.id}><td><Link to={`/productos/${p.id}`}>{p.nombre}</Link></td><td className="num" data-rot="Cantidad">{conUnidad(p.cantidad, p.unidad)}</td><td className="num" data-rot="Vendido"><Dinero v={p.total} /></td><td className="num" data-rot="Ganancia"><Dinero v={p.ganancia} tono="auto" /></td></tr>)}</tbody></table>{d.productos.length > 10 && <div className="paginas"><button type="button" className="boton chico" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver ${d.productos.length}`}</button></div>}</>}</section>
            <section className="panel"><h2>Ventas por categoría</h2><Barras datos={d.categorias} vacio="No hubo ventas." /></section>
            <section className="panel"><h2>Gastos por categoría</h2><Barras datos={d.gastos_categoria} vacio="No hubo gastos." /></section>
          </div>
          <div className="pila">
            <section className="panel"><h2>Cómo se llega a la ganancia</h2><dl className="cuenta"><div><dt>Ventas{empresa.cobra_iva ? ' sin IVA' : ''}</dt><dd><Dinero v={d.ventas.neto} /></dd></div><div><dt>Costo de lo vendido</dt><dd><Dinero v={-d.ventas.costo} /></dd></div><div><dt>Gastos</dt><dd><Dinero v={-d.gastos} /></dd></div>{d.ingresos > 0 && <div><dt>Otros ingresos</dt><dd><Dinero v={d.ingresos} /></dd></div>}<div><dt><b>{d.utilidad < 0 ? 'Pérdida' : 'Ganancia'}</b></dt><dd><Dinero v={d.utilidad} tono="auto" /></dd></div></dl><small>Cuenta lo vendido, aunque una parte sea a crédito y no la hayan pagado.</small></section>
            {empresa.cobra_iva === 1 && <section className="panel"><h2>IVA</h2><dl className="cuenta">{d.iva_ventas.filter((x) => x.tasa).map((x) => <div key={`v${x.tasa}`}><dt>Cobrado al {nombreTasa(x.tasa)}</dt><dd><Dinero v={x.impuesto} /></dd></div>)}{d.iva_compras.filter((x) => x.tasa).map((x) => <div key={`c${x.tasa}`}><dt>Pagado en compras al {nombreTasa(x.tasa)}</dt><dd><Dinero v={-x.impuesto} /></dd></div>)}<div><dt><b>Diferencia</b></dt><dd><Dinero v={iva(d.iva_ventas) - iva(d.iva_compras)} /></dd></div></dl><small>Es una guía para su contador. No incluye el IVA de los gastos.</small></section>}
            {d.vendedores.length > 0 && <section className="panel"><div className="panel-alto"><h2>Ventas por vendedor</h2><button type="button" className="boton chico" onClick={verVendedores}>Ver el detalle</button></div><Barras datos={d.vendedores.map((v) => ({ ...v, detalle: contar(v.cuantas, 'factura') }))} vacio="" /></section>}
            {d.pronto.length > 0 && <section className="panel"><h2>Qué conviene comprar</h2><p className="suave">Al ritmo de los últimos 30 días, esto se acaba pronto.</p><ul className="lista">{d.pronto.map((p) => <li key={p.id}><Link className="crece" to={`/productos/${p.id}`}><b>{p.nombre}</b><small>{p.existencia <= 0 ? 'Agotado' : `Quedan ${conUnidad(p.existencia, p.unidad)}, ${p.dias === 0 ? 'menos de un día' : `para ${contar(p.dias, 'día')}`}`}</small></Link><span className="derecha"><b>{conUnidad(p.comprar, p.unidad)}</b><small>para un mes</small></span></li>)}</ul></section>}
            {d.quietos.length > 0 && <section className="panel"><h2>Lo que no se está vendiendo</h2><p className="suave">Tiene existencia y lleva 60 días sin ventas.</p><ul className="lista">{d.quietos.map((p) => <li key={p.id}><Link className="crece" to={`/productos/${p.id}`}><b>{p.nombre}</b><small>{conUnidad(p.existencia, p.unidad)}</small></Link><span className="derecha"><Dinero v={p.valor} /><small>invertido</small></span></li>)}</ul></section>}
            <section className="panel"><h2>Inventario de hoy</h2><dl className="cuenta"><div><dt>Lo que le costó</dt><dd><Dinero v={d.inventario.costo} /></dd></div><div><dt>Vendido serían</dt><dd><Dinero v={d.inventario.venta} /></dd></div></dl></section>
            <section className="panel"><h2>Descargar para Excel</h2><div className="acciones">{[['ventas', 'Ventas'], ['compras', 'Compras'], ['gastos', 'Gastos'], ['inventario', 'Inventario']].map(([k, t]) => <a key={k} className="boton chico" href={`/api/exportar/${k}?${new URLSearchParams({ ...r })}`} download><Download size={14} aria-hidden />{t}</a>)}</div></section>
          </div>
        </div></>}
    </>
  );
}
