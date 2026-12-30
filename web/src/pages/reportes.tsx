import { useState } from 'react';
import { Download } from 'lucide-react';
import { Link } from 'react-router';
import { conUnidad } from '../../../shared/dinero.ts';
import { nombreTasa } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { contar, usarNegocio } from '../contexto.ts';
import { Carga, Dinero, Encabezado } from '../ui/base.tsx';
import { Barras, esteMes, Fechas } from '../ui/negocio.tsx';

interface Grupo { nombre: string; total: number; cuantas?: number }
interface Iva { tasa: number; base: number; impuesto: number }
interface Reporte { ventas: { cuantas: number; total: number; neto: number; impuesto: number; costo: number; descuento: number; credito: number }; gastos: number; ingresos: number; utilidad: number; productos: { id: number; nombre: string; unidad: string; cantidad: number; total: number; ganancia: number }[]; categorias: Grupo[]; vendedores: Grupo[]; gastos_categoria: Grupo[]; iva_ventas: Iva[]; iva_compras: Iva[]; inventario: { productos: number; costo: number; venta: number } }
export default function Reportes() {
  const { empresa } = usarNegocio();
  const [r, setR] = useState(esteMes);
  const [todos, setTodos] = useState(false);
  const { data: d, error } = usar<Reporte>(`/reportes?${new URLSearchParams({ ...r })}`);
  const iva = (l: Iva[]) => l.reduce((t, x) => t + x.impuesto, 0);
  return (
    <>
      <Encabezado titulo="Reportes" />
      <Fechas valor={r} cambiar={setR} />
      {!d ? <Carga error={error} /> : <>
        <div className="kpis">
          <div data-tono="heroe"><span className="rot">{d.utilidad < 0 ? 'Pérdida' : 'Ganancia'}</span><span className="valor"><Dinero v={d.utilidad} /></span><small>{d.ventas.neto > 0 && `${Math.round(d.utilidad / d.ventas.neto * 100)} % de lo vendido sin IVA`}</small></div>
          <div data-tono="entra"><span className="rot">Ventas</span><span className="valor"><Dinero v={d.ventas.total} /></span><small>{contar(d.ventas.cuantas, 'factura')}, <Dinero v={d.ventas.credito} /> a crédito</small></div>
          <div data-tono="sale"><span className="rot">Gastos</span><span className="valor"><Dinero v={d.gastos} /></span></div>
          <div data-tono="info"><span className="rot">Promedio por factura</span><span className="valor"><Dinero v={d.ventas.cuantas ? Math.round(d.ventas.total / d.ventas.cuantas) : 0} /></span></div>
        </div>
        <div className="dos">
          <div className="pila">
            <section className="panel tabla-panel"><div className="panel-alto" style={{ padding: '16px 20px 12px' }}><h2>Lo que más se vendió</h2></div>{d.productos.length === 0 ? <p className="suave" style={{ padding: '0 20px 18px' }}>No hubo ventas en estas fechas.</p> : <><table className="tabla"><thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Vendido</th><th className="num">Ganancia</th></tr></thead><tbody>{d.productos.slice(0, todos ? 50 : 10).map((p) => <tr key={p.id}><td><Link to={`/productos/${p.id}`}>{p.nombre}</Link></td><td className="num" data-rot="Cantidad">{conUnidad(p.cantidad, p.unidad)}</td><td className="num" data-rot="Vendido"><Dinero v={p.total} /></td><td className="num" data-rot="Ganancia"><Dinero v={p.ganancia} tono="auto" /></td></tr>)}</tbody></table>{d.productos.length > 10 && <div className="paginas"><button type="button" className="boton chico" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver ${d.productos.length}`}</button></div>}</>}</section>
            <section className="panel"><h2>Ventas por categoría</h2><Barras datos={d.categorias} vacio="No hubo ventas." /></section>
            <section className="panel"><h2>Gastos por categoría</h2><Barras datos={d.gastos_categoria} vacio="No hubo gastos." /></section>
          </div>
          <div className="pila">
            <section className="panel"><h2>Cómo se llega a la ganancia</h2><dl className="cuenta"><div><dt>Ventas{empresa.cobra_iva ? ' sin IVA' : ''}</dt><dd><Dinero v={d.ventas.neto} /></dd></div><div><dt>Costo de lo vendido</dt><dd><Dinero v={-d.ventas.costo} /></dd></div><div><dt>Gastos</dt><dd><Dinero v={-d.gastos} /></dd></div>{d.ingresos > 0 && <div><dt>Otros ingresos</dt><dd><Dinero v={d.ingresos} /></dd></div>}<div><dt><b>{d.utilidad < 0 ? 'Pérdida' : 'Ganancia'}</b></dt><dd><Dinero v={d.utilidad} tono="auto" /></dd></div></dl><small>Cuenta lo vendido, aunque una parte sea a crédito y no la hayan pagado.</small></section>
            {empresa.cobra_iva === 1 && <section className="panel"><h2>IVA</h2><dl className="cuenta">{d.iva_ventas.filter((x) => x.tasa).map((x) => <div key={`v${x.tasa}`}><dt>Cobrado al {nombreTasa(x.tasa)}</dt><dd><Dinero v={x.impuesto} /></dd></div>)}{d.iva_compras.filter((x) => x.tasa).map((x) => <div key={`c${x.tasa}`}><dt>Pagado en compras al {nombreTasa(x.tasa)}</dt><dd><Dinero v={-x.impuesto} /></dd></div>)}<div><dt><b>Diferencia</b></dt><dd><Dinero v={iva(d.iva_ventas) - iva(d.iva_compras)} /></dd></div></dl><small>Es una guía para su contador. No incluye el IVA de los gastos.</small></section>}
            {d.vendedores.length > 1 && <section className="panel"><h2>Quién vendió</h2><Barras datos={d.vendedores.map((v) => ({ ...v, detalle: contar(v.cuantas ?? 0, 'factura') }))} vacio="" /></section>}
            <section className="panel"><h2>Inventario de hoy</h2><dl className="cuenta"><div><dt>Lo que le costó</dt><dd><Dinero v={d.inventario.costo} /></dd></div><div><dt>Vendido serían</dt><dd><Dinero v={d.inventario.venta} /></dd></div></dl></section>
            <section className="panel"><h2>Descargar para Excel</h2><div className="acciones">{[['ventas', 'Ventas'], ['compras', 'Compras'], ['gastos', 'Gastos'], ['inventario', 'Inventario']].map(([k, t]) => <a key={k} className="boton chico" href={`/api/exportar/${k}?${new URLSearchParams({ ...r })}`} download><Download size={14} aria-hidden />{t}</a>)}</div></section>
          </div>
        </div></>}
    </>
  );
}
