import { useState } from 'react';
import { Link } from 'react-router';
import { hoy } from '../../../shared/fechas.ts';
import { usar, usarAccion } from '../api.ts';
import { usarNegocio } from '../contexto.ts';
import type { PorPagar } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Formulario, Vacio, Ventana } from '../ui/base.tsx';
import { OPCIONES_MEDIO, Vence } from '../ui/negocio.tsx';

export default function PorPagarPagina() {
  const { admin } = usarNegocio();
  const { data, error } = usar<PorPagar[]>('/gastos/por-pagar');
  const accion = usarAccion();
  const [pagar, setPagar] = useState<PorPagar | null>(null);
  if (!data) return <Carga error={error} />;
  const suma = (l: PorPagar[]) => l.reduce((t, x) => t + x.saldo, 0);
  const vencidos = data.filter((x) => x.vencido);
  return (
    <>
      <Encabezado titulo="Por pagar" bajada="Compras a crédito y gastos que todavía debe." />
      <div className="kpis"><div data-tono="heroe"><span className="rot">Debe en total</span><span className="valor"><Dinero v={suma(data)} /></span><small>{data.length === 1 ? '1 cuenta' : `${data.length} cuentas`}</small></div><div data-tono="sale"><span className="rot">Atrasado</span><span className="valor"><Dinero v={suma(vencidos)} /></span><small>{vencidos.length === 1 ? '1 cuenta' : `${vencidos.length} cuentas`}</small></div></div>
      <section className="panel tabla-panel">{data.length === 0 ? <Vacio titulo="No debe nada" /> : <table className="tabla">
        <thead><tr><th>A quién</th><th>Qué es</th><th>Cuándo</th><th className="num">Falta</th><th><span className="oculto">Acciones</span></th></tr></thead>
        <tbody>{data.map((x) => <tr key={`${x.que}${x.id}`}><td>{x.que === 'compra' ? <Link to={`/compras/${x.id}`}>{x.nombre}</Link> : <b>{x.nombre}</b>}</td><td>{x.detalle || 'Gasto'}</td><td><Vence fecha={x.vence || null} /></td><td className="num"><Dinero v={x.saldo} />{x.saldo < x.total && <small>de <Dinero v={x.total} /></small>}</td><td className="num">{admin && <button type="button" className="boton chico" aria-label={`Pagar ${x.nombre}`} onClick={() => setPagar(x)}>Pagar</button>}</td></tr>)}</tbody></table>}</section>
      {pagar && <Ventana titulo={`Pagar ${pagar.nombre}`} cerrar={() => setPagar(null)}><Formulario cerrar={() => setPagar(null)} ocupado={accion.isPending} boton="Registrar pago" inicial={{ monto: pagar.saldo, medio: 'transferencia', fecha: hoy() }}
        campos={[{ n: 'monto', e: 'Cuánto paga', t: 'monto', grande: true, si: () => pagar.que === 'compra' }, { n: 'medio', e: 'Forma de pago', t: 'lista', op: OPCIONES_MEDIO, media: true }, { n: 'fecha', e: 'Fecha', t: 'fecha', media: true }]} extra={() => pagar.que === 'gasto' && <p className="nota-info">Se pagan <Dinero v={pagar.saldo} />.</p>}
        guardar={({ monto, ...v }) => accion.mutate({ ruta: pagar.que === 'compra' ? `/compras/${pagar.id}/pagos` : `/gastos/${pagar.id}/pagar`, cuerpo: pagar.que === 'compra' ? { ...v, monto } : v, listo: 'Pago registrado' }, { onSuccess: () => setPagar(null) })} /></Ventana>}
    </>
  );
}
