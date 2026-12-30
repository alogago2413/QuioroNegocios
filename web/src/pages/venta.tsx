import { useState } from 'react';
import { FileText, HandCoins } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { conUnidad, formatoDinero } from '../../../shared/dinero.ts';
import { fechaLarga } from '../../../shared/fechas.ts';
import { leToca, MEDIOS, nombreTasa, plazo } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { cuando, fechaTexto, usarNegocio } from '../contexto.ts';
import type { Venta } from '../tipos.ts';
import { Carga, Dinero, Encabezado } from '../ui/base.tsx';
import { VerFactura, VerRecibo } from '../ui/documentos.tsx';
import { Abonar, Anular, EstadoVenta, Volver } from '../ui/negocio.tsx';

const CUOTA = { pagada: ['hecho', 'Pagada'], parcial: ['parcial', 'Abonada'], vencida: ['excedido', 'Atrasada'], pendiente: ['', 'Pendiente'] } as const;
export default function VentaPagina() {
  const { id } = useParams();
  const { admin, vende, veCostos } = usarNegocio();
  const { data: v, error } = usar<Venta>(`/ventas/${id}`);
  const [que, setQue] = useState<'pdf' | 'abono' | 'anular' | null>(null);
  const [recibo, setRecibo] = useState(0);
  const cerrar = () => setQue(null);
  if (!v) return <><Volver a="/ventas">Facturas</Volver><Carga error={error} /></>;
  const abonado = v.total - v.prima - v.saldo;
  const ganancia = v.subtotal - v.costo;
  return (
    <>
      <Volver a="/ventas">Facturas</Volver>
      <Encabezado titulo={`Factura ${v.numero}`} bajada={<>{fechaLarga(v.fecha)}, {v.hora} <EstadoVenta v={{ ...v, vencido: v.cuotas.some((q) => q.estado === 'vencida') ? 1 : 0 }} /></>}>
        <button type="button" className="boton" onClick={() => setQue('pdf')}><FileText size={16} aria-hidden />Ver o compartir</button>
        {vende && v.saldo > 0 && <button type="button" className="boton primario" onClick={() => setQue('abono')}><HandCoins size={17} aria-hidden />Registrar abono</button>}
      </Encabezado>
      {v.anulada && <p className="sello">Anulada: {cuando(v.anulada)} Motivo: {v.motivo}</p>}
      <div className="dos">
        <div className="pila">
          <section className="panel tabla-panel"><table className="tabla"><thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Precio</th><th className="num">Total</th></tr></thead>
            <tbody>{v.lineas.map((l) => <tr key={l.id}><td><Link to={`/productos/${l.producto_id}`}>{l.nombre}</Link><small>{[l.codigo, v.impuesto > 0 && `IVA ${nombreTasa(l.tasa)}`, l.descuento > 0 && `descuento de ${formatoDinero(l.descuento)}`].filter(Boolean).join(', ')}</small></td><td className="num" data-rot="Cantidad">{conUnidad(l.cantidad, l.unidad)}</td><td className="num" data-rot="Precio">{formatoDinero(l.precio)}</td><td className="num"><Dinero v={l.total} /></td></tr>)}</tbody></table></section>
          {v.cuotas.length > 0 && <section className="panel"><h2>Plan de pagos</h2><ul className="lista">{v.cuotas.map((q) => <li key={q.n}><span className="crece"><b>{fechaLarga(q.fecha)}</b><small>Pago {q.n} de {v.cuotas.length}{q.pagado > 0 && q.pagado < q.monto && `, faltan ${formatoDinero(q.monto - q.pagado)}`}</small></span><span className="estado" data-estado={CUOTA[q.estado][0]}>{CUOTA[q.estado][1]}</span><Dinero v={q.monto} /></li>)}</ul></section>}
          {v.cobros.length > 0 && <section className="panel"><h2>Pagos recibidos</h2><ul className="lista">{v.cobros.map((k) => <li key={k.id} data-inactivo={k.anulado || undefined}><span className="crece"><b>{k.recibo ? `Recibo ${k.recibo}` : v.tipo === 'credito' ? 'Prima' : 'Pago de contado'}</b><small>{fechaTexto(k.fecha)}, {MEDIOS[k.medio]}{k.anulado ? ', anulado' : ''}</small></span><Dinero v={k.monto} />{k.recibo_id && <button type="button" className="boton chico" onClick={() => setRecibo(k.recibo_id!)}>Ver recibo</button>}</li>)}</ul></section>}
        </div>
        <div className="pila">
          <section className="panel"><h2>Totales</h2><dl className="totales">
            {v.descuento > 0 && <div><dt>Descuento</dt><dd><Dinero v={v.descuento} /></dd></div>}
            {v.impuesto > 0 && <><div><dt>Sin IVA</dt><dd><Dinero v={v.subtotal} /></dd></div><div><dt>IVA</dt><dd><Dinero v={v.impuesto} /></dd></div></>}
            <div className="total"><dt>Total</dt><dd><Dinero v={v.total} /></dd></div>
            {v.tipo === 'credito' && !v.anulada && <>{v.prima > 0 && <div><dt>Prima</dt><dd><Dinero v={v.prima} /></dd></div>}{abonado > 0 && <div><dt>Abonado</dt><dd><Dinero v={abonado} /></dd></div>}<div><dt><b>Debe</b></dt><dd><b><Dinero v={v.saldo} /></b></dd></div></>}
            {veCostos && !v.anulada && <div><dt>Ganancia</dt><dd><Dinero v={ganancia} tono="auto" /></dd></div>}
          </dl></section>
          <section className="panel"><h2>Cliente</h2><dl className="datos"><div><dt>Nombre</dt><dd>{v.cliente_id ? <Link to={`/clientes/${v.cliente_id}`}>{v.cliente}</Link> : v.cliente}</dd></div>{v.contacto?.telefono && <div><dt>Teléfono</dt><dd>{v.contacto.telefono}</dd></div>}<div><dt>Condición</dt><dd>{v.tipo === 'credito' ? `Crédito${v.forma && v.forma !== 'unico' && v.cuotas.length ? ` a ${plazo(v.forma, v.cuotas.length)}` : ''}` : 'Contado'}</dd></div><div><dt>Atendió</dt><dd>{v.usuario}</dd></div>{v.nota && <div><dt>Nota</dt><dd>{v.nota}</dd></div>}</dl></section>
          {admin && !v.anulada && <button type="button" className="boton texto-peligro" onClick={() => setQue('anular')}>Anular la factura</button>}
        </div>
      </div>
      {que === 'pdf' && <VerFactura id={v.id} numero={v.numero} cerrar={cerrar} />}
      {que === 'abono' && v.cliente_id && <Abonar cliente_id={v.cliente_id} cliente={v.cliente} saldo={v.saldo} toca={leToca([{ vencido: v.cuotas.filter((q) => q.estado === 'vencida').reduce((s, q) => s + q.monto - q.pagado, 0), faltan: v.cuotas.filter((q) => q.estado !== 'pagada').map((q) => ({ fecha: q.fecha, monto: q.monto - q.pagado })) }])} venta={v} cerrar={cerrar} listo={setRecibo} />}
      {que === 'anular' && <Anular que={`la factura ${v.numero}`} ruta={`/ventas/${v.id}/anular`} cerrar={cerrar}>Los productos vuelven al inventario y el dinero deja de contar en la caja. No se puede deshacer.</Anular>}
      {recibo > 0 && <VerRecibo id={recibo} cerrar={() => setRecibo(0)} />}
    </>
  );
}
