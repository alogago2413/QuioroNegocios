import { Banknote, ChevronRight, PackageMinus, Plus, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { conUnidad } from '../../../shared/dinero.ts';
import { fechaCorta, fechaLarga, hoy } from '../../../shared/fechas.ts';
import { usar } from '../api.ts';
import { usarNegocio } from '../contexto.ts';
import type { Pendiente, PorPagar, VentaFila } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Vacio } from '../ui/base.tsx';
import { Columnas } from '../ui/graficos.tsx';
import { EstadoVenta, Vence } from '../ui/negocio.tsx';

interface Resumen {
  hoy: { cuantas: number; total: number }; ultimas: VentaFila[]; cobrar: { total: number; vencido: number; atrasados: Pendiente[] };
  bajos: { id: number; nombre: string; unidad: string; existencia: number; minimo: number }[]; cuantos_bajos: number; productos: number;
  meses?: { mes: string; ventas: number; utilidad: number }[]; pagar?: { total: number; vencido: number; lista: PorPagar[] };
}
export default function Inicio() {
  const { usuario, empresa, admin, vende } = usarNegocio();
  const { data: d, error } = usar<Resumen>('/resumen');
  if (!d) return <Carga error={error} />;
  const mes = d.meses?.at(-1);
  const debe = d.pagar?.lista.filter((p) => p.vencido || (p.vence && p.vence <= hoy())) ?? [];
  const atencion = d.cobrar.atrasados.length + d.bajos.length + debe.length > 0;
  return (
    <>
      <Encabezado titulo={`Hola, ${usuario.nombre.split(' ')[0]}`} bajada={`${empresa.nombre}, ${fechaLarga(hoy())}`}>{vende && <Link className="boton primario" to="/facturar"><Plus size={17} aria-hidden />Facturar</Link>}</Encabezado>
      {d.productos === 0 && <section className="panel"><Vacio titulo="Empiece por sus productos" accion={admin ? <Link className="boton primario" to="/productos/nuevo">Agregar productos</Link> : undefined}>{admin ? 'Agregue lo que vende con su precio y cuánto tiene. Después ya puede facturar.' : 'El administrador todavía no ha agregado productos.'}</Vacio></section>}
      <div className="kpis">
        <Link to="/ventas" data-tono="heroe"><span className="rot">{admin || d.meses ? 'Ventas de hoy' : 'Sus ventas de hoy'}</span><span className="valor"><Dinero v={d.hoy.total} /></span><small>{d.hoy.cuantas === 1 ? '1 factura' : `${d.hoy.cuantas} facturas`}</small></Link>
        {mes && <Link to="/reportes" data-tono="entra"><span className="rot">Ventas del mes</span><span className="valor"><Dinero v={mes.ventas} /></span><small>{mes.utilidad < 0 ? 'Pérdida' : 'Ganancia'} de <Dinero v={Math.abs(mes.utilidad)} /></small></Link>}
        <Link to="/por-cobrar" data-tono="info"><span className="rot">Le deben</span><span className="valor"><Dinero v={d.cobrar.total} /></span><small>{d.cobrar.vencido ? <><Dinero v={d.cobrar.vencido} /> atrasado</> : 'Nada atrasado'}</small></Link>
        {d.pagar && <Link to="/por-pagar" data-tono="sale"><span className="rot">Usted debe</span><span className="valor"><Dinero v={d.pagar.total} /></span><small>{d.pagar.vencido ? <><Dinero v={d.pagar.vencido} /> atrasado</> : 'Nada atrasado'}</small></Link>}
      </div>
      <div className="dos">
        <div className="pila">
          {d.meses && <section className="panel"><h2>Últimos seis meses</h2><Columnas datos={d.meses} series={[{ clave: 'ventas', nombre: 'Ventas', color: 6 }, { clave: 'utilidad', nombre: 'Ganancia', color: 3 }]} /></section>}
          <section className="panel"><div className="panel-alto"><h2>Últimas facturas</h2><Link to="/ventas">Ver todas</Link></div>
            {d.ultimas.length === 0 ? <p className="suave">Todavía no hay facturas.</p> : <ul className="lista">{d.ultimas.map((v) => <li key={v.id}><Link className="crece sin-estilo" to={`/ventas/${v.id}`}><b>{v.cliente}</b><small>{v.numero}, {v.fecha === hoy() ? v.hora : fechaCorta(v.fecha)}</small></Link><EstadoVenta v={{ ...v, anulada: '' }} /><Dinero v={v.total} /></li>)}</ul>}</section>
        </div>
        <section className="panel atencion"><h2>Necesita atención</h2>
          {!atencion && <p className="suave">Todo está al día: nadie debe pagos atrasados y hay suficiente inventario.</p>}
          <ul className="lista">
            {d.cobrar.atrasados.map((v) => <li key={`c${v.id}`}><Link to={`/ventas/${v.id}`}><span className="aviso-ficha" data-grave><TriangleAlert size={18} aria-hidden /></span><span className="crece"><b>{v.cliente}</b><small>Atrasado en la factura {v.numero}</small></span><Dinero v={v.vencido} /></Link></li>)}
            {debe.map((p) => <li key={`${p.que}${p.id}`}><Link to={p.que === 'compra' ? `/compras/${p.id}` : '/por-pagar'}><span className="aviso-ficha" data-grave={p.vencido || undefined}><Banknote size={18} aria-hidden /></span><span className="crece"><b>{p.nombre}</b><small><Vence fecha={p.vence} /></small></span><Dinero v={p.saldo} /></Link></li>)}
            {d.bajos.map((p) => <li key={`p${p.id}`}><Link to={`/productos/${p.id}`}><span className="aviso-ficha" data-grave={p.existencia <= 0 || undefined}><PackageMinus size={18} aria-hidden /></span><span className="crece"><b>{p.nombre}</b><small>{p.existencia <= 0 ? 'Agotado' : `Quedan ${conUnidad(p.existencia, p.unidad)}`}</small></span><ChevronRight size={17} aria-hidden /></Link></li>)}
          </ul>
          {d.cuantos_bajos > d.bajos.length && <Link className="boton chico" to="/productos?ver=bajos">Ver los {d.cuantos_bajos} por acabarse</Link>}
        </section>
      </div>
    </>
  );
}
