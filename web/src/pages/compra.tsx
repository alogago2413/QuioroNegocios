import { useState } from 'react';
import { Banknote } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { conUnidad, formatoDinero } from '../../../shared/dinero.ts';
import { fechaLarga, hoy } from '../../../shared/fechas.ts';
import { MEDIOS, nombreTasa } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { cuando, fechaTexto, usarNegocio } from '../contexto.ts';
import type { Compra } from '../tipos.ts';
import { Carga, Confirmar, Dinero, Encabezado, Formulario, Ventana } from '../ui/base.tsx';
import { Anular, OPCIONES_MEDIO, Vence, Volver } from '../ui/negocio.tsx';
import { EstadoCompra } from './compras.tsx';

export default function CompraPagina() {
  const { id } = useParams();
  const { admin } = usarNegocio();
  const { data: k, error } = usar<Compra>(`/compras/${id}`);
  const accion = usarAccion();
  const [que, setQue] = useState<'pagar' | 'anular' | null>(null);
  const [pago, setPago] = useState<Compra['pagos'][number] | null>(null);
  const cerrar = () => { setQue(null); setPago(null); };
  if (!k) return <><Volver a="/compras">Compras</Volver><Carga error={error} /></>;
  return (
    <>
      <Volver a="/compras">Compras</Volver>
      <Encabezado titulo={`Compra ${k.numero}`} bajada={<>{k.proveedor}, {fechaLarga(k.fecha)} <EstadoCompra k={k} /></>}>{admin && k.saldo > 0 && <button type="button" className="boton primario" onClick={() => setQue('pagar')}><Banknote size={17} aria-hidden />Registrar pago</button>}</Encabezado>
      {k.anulada && <p className="sello">Anulada: {cuando(k.anulada)} Motivo: {k.motivo}</p>}
      <div className="dos">
        <div className="pila">
          <section className="panel tabla-panel"><table className="tabla"><thead><tr><th>Producto</th><th className="num">Cantidad</th><th className="num">Costo c/u</th><th className="num">Total</th></tr></thead>
            <tbody>{k.lineas.map((l) => <tr key={l.id}><td><Link to={`/productos/${l.producto_id}`}>{l.nombre}</Link><small>{[l.codigo, k.impuesto > 0 && `IVA ${nombreTasa(l.tasa)}`].filter(Boolean).join(', ')}</small></td><td className="num" data-rot="Cantidad">{conUnidad(l.cantidad, l.unidad)}</td><td className="num" data-rot="Costo">{formatoDinero(l.precio)}</td><td className="num"><Dinero v={l.total} /></td></tr>)}</tbody></table></section>
          {k.pagos.length > 0 && <section className="panel"><h2>Pagos</h2><ul className="lista">{k.pagos.map((p) => <li key={p.id} data-inactivo={p.anulado || undefined}><span className="crece"><b>{fechaTexto(p.fecha)}</b><small>{[MEDIOS[p.medio], p.nota, p.anulado && 'anulado'].filter(Boolean).join(', ')}</small></span><Dinero v={p.monto} />{admin && k.tipo === 'credito' && !p.anulado && <button type="button" className="boton chico texto-peligro" aria-label={`Anular el pago del ${fechaTexto(p.fecha)}`} onClick={() => setPago(p)}>Anular</button>}</li>)}</ul></section>}
        </div>
        <div className="pila">
          <section className="panel"><h2>Totales</h2><dl className="totales">{k.impuesto > 0 && <><div><dt>Sin IVA</dt><dd><Dinero v={k.subtotal} /></dd></div><div><dt>IVA</dt><dd><Dinero v={k.impuesto} /></dd></div></>}<div className="total"><dt>Total</dt><dd><Dinero v={k.total} /></dd></div>{k.saldo > 0 && <div><dt>Falta pagar</dt><dd><b><Dinero v={k.saldo} /></b></dd></div>}</dl></section>
          <section className="panel"><h2>Datos</h2><dl className="datos"><div><dt>Proveedor</dt><dd><Link to={`/proveedores/${k.proveedor_id}`}>{k.proveedor}</Link></dd></div>{k.factura && <div><dt>Factura</dt><dd>{k.factura}</dd></div>}<div><dt>Condición</dt><dd>{k.tipo === 'credito' ? 'Crédito' : 'Contado'}</dd></div>{k.saldo > 0 && <div><dt>Pago</dt><dd><Vence fecha={k.vence} /></dd></div>}<div><dt>Registró</dt><dd>{k.usuario}</dd></div>{k.nota && <div><dt>Nota</dt><dd>{k.nota}</dd></div>}</dl></section>
          {admin && !k.anulada && <button type="button" className="boton texto-peligro" onClick={() => setQue('anular')}>Anular la compra</button>}
        </div>
      </div>
      {que === 'pagar' && <Ventana titulo={`Pagar a ${k.proveedor}`} cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Registrar pago" inicial={{ monto: k.saldo, medio: 'transferencia', fecha: hoy(), nota: '' }}
        campos={[{ n: 'monto', e: 'Cuánto paga', t: 'monto', grande: true, ayuda: <>Se deben <Dinero v={k.saldo} />.</> }, { n: 'medio', e: 'Forma de pago', t: 'lista', op: OPCIONES_MEDIO, media: true }, { n: 'fecha', e: 'Fecha', t: 'fecha', media: true }, { n: 'nota', e: 'Nota', t: 'texto', max: 300, opcional: true }]} guardar={(v) => accion.mutate({ ruta: `/compras/${k.id}/pagos`, cuerpo: v, listo: 'Pago registrado' }, { onSuccess: cerrar })} /></Ventana>}
      {que === 'anular' && <Anular que={`la compra ${k.numero}`} ruta={`/compras/${k.id}/anular`} cerrar={cerrar}>Los productos salen del inventario y el pago deja de contar en la caja. No se puede deshacer.</Anular>}
      {pago && <Confirmar titulo="Anular el pago" boton="Anular" cerrar={cerrar} ocupado={accion.isPending} aceptar={() => accion.mutate({ ruta: `/compras/${k.id}/pagos/${pago.id}/anular`, listo: 'Pago anulado' }, { onSuccess: cerrar })}><p>Vuelve a deber <Dinero v={pago.monto} /> a {k.proveedor}.</p></Confirmar>}
    </>
  );
}
