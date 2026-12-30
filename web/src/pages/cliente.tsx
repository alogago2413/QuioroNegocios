import { useState } from 'react';
import { FileText, HandCoins, Pencil } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { leToca, MEDIOS } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { fechaTexto, usarNegocio } from '../contexto.ts';
import type { ClienteDetalle, ReciboFila } from '../tipos.ts';
import { Carga, Confirmar, Dinero, Encabezado } from '../ui/base.tsx';
import { Borrar } from '../ui/borrar.tsx';
import { VerEstado, VerRecibo } from '../ui/documentos.tsx';
import { Abonar, EditorCliente, EstadoVenta, Vence, Volver } from '../ui/negocio.tsx';

export default function ClientePagina() {
  const { id } = useParams();
  const { admin, vende } = usarNegocio();
  const { data: c, error } = usar<ClienteDetalle>(`/clientes/${id}`);
  const accion = usarAccion();
  const navegar = useNavigate();
  const [que, setQue] = useState<'editar' | 'borrar' | 'estado' | 'abono' | null>(null);
  const [recibo, setRecibo] = useState(0);
  const [anular, setAnular] = useState<ReciboFila | null>(null);
  const cerrar = () => setQue(null);
  if (!c) return <><Volver a="/clientes">Clientes</Volver><Carga error={error} /></>;
  const datos = [['Teléfono', c.telefono], ['Cédula', c.cedula], ['Correo', c.correo], ['Dirección', c.direccion], ['Nota', c.nota]].filter(([, v]) => v);
  return (
    <>
      <Volver a="/clientes">Clientes</Volver>
      <Encabezado titulo={c.nombre} bajada={c.activo ? undefined : <span className="estado">Inactivo</span>}>
        {vende && <button type="button" className="boton" onClick={() => setQue('editar')}><Pencil size={15} aria-hidden />Editar</button>}
        <button type="button" className="boton" onClick={() => setQue('estado')}><FileText size={16} aria-hidden />Estado de cuenta</button>
        {vende && c.saldo > 0 && <button type="button" className="boton primario" onClick={() => setQue('abono')}><HandCoins size={17} aria-hidden />Registrar abono</button>}
      </Encabezado>
      <div className="kpis">
        <div data-tono="heroe"><span className="rot">Debe</span><span className="valor"><Dinero v={c.saldo} /></span><small>{c.deben.length === 1 ? '1 factura' : `${c.deben.length} facturas`}</small></div>
        <div data-tono="sale"><span className="rot">Atrasado</span><span className="valor"><Dinero v={c.vencido} /></span><small>{c.vencido ? 'Ya pasó la fecha' : 'Está al día'}</small></div>
        <div data-tono="info"><span className="rot">Límite de crédito</span><span className="valor">{c.limite ? <Dinero v={c.limite} /> : 'Sin límite'}</span><small>{c.limite > 0 && <>Puede llevar <Dinero v={Math.max(c.limite - c.saldo, 0)} /> más</>}</small></div>
      </div>
      <div className="dos">
        <div className="pila">
          {c.deben.length > 0 && <section className="panel"><h2>Lo que debe</h2><ul className="lista">{c.deben.map((v) => <li key={v.id}><Link className="crece sin-estilo" to={`/ventas/${v.id}`}><b>Factura {v.numero}</b><small><Vence fecha={v.proxima} />{v.vencido > 0 && <>, <Dinero v={v.vencido} /> atrasado</>}</small></Link><Dinero v={v.saldo} /></li>)}</ul></section>}
          <section className="panel"><h2>Sus facturas</h2>{c.ventas.length === 0 ? <p className="suave">Todavía no ha comprado.</p> : <ul className="lista alta">{c.ventas.map((v) => <li key={v.id} data-inactivo={v.anulada || undefined}><Link className="crece sin-estilo" to={`/ventas/${v.id}`}><b>{v.numero}</b><small>{fechaTexto(v.fecha)}</small></Link><EstadoVenta v={v} /><Dinero v={v.total} /></li>)}</ul>}</section>
        </div>
        <div className="pila">
          <section className="panel"><h2>Datos</h2>{datos.length ? <dl className="datos">{datos.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl> : <p className="suave">Sin más datos.</p>}{admin && c.ventas.length + c.recibos.length === 0 && <div className="acciones"><button type="button" className="boton chico texto-peligro" onClick={() => setQue('borrar')}>Borrar cliente</button></div>}</section>
          <section className="panel"><h2>Abonos</h2>{c.recibos.length === 0 ? <p className="suave">No tiene abonos.</p> : <ul className="lista alta">{c.recibos.map((r) => <li key={r.id} data-inactivo={r.anulado || undefined}><button type="button" className="crece sin-estilo" onClick={() => setRecibo(r.id)}><b>Recibo {r.numero}</b><small>{fechaTexto(r.fecha)}, {MEDIOS[r.medio]}{r.anulado && ', anulado'}</small></button><Dinero v={r.monto} />{admin && !r.anulado && <button type="button" className="boton chico texto-peligro" aria-label={`Anular el recibo ${r.numero}`} onClick={() => setAnular(r)}>Anular</button>}</li>)}</ul>}</section>
        </div>
      </div>
      {que === 'editar' && <EditorCliente cliente={c} cerrar={cerrar} />}
      {que === 'abono' && <Abonar cliente_id={c.id} cliente={c.nombre} saldo={c.saldo} toca={leToca(c.deben)} cerrar={cerrar} listo={setRecibo} />}
      {que === 'estado' && <VerEstado cliente={c} cerrar={cerrar} />}
      {que === 'borrar' && <Borrar que={c.nombre} ruta={`/clientes/${c.id}`} listo="Cliente borrado" cerrar={cerrar} despues={() => navegar('/clientes', { replace: true })}>No tiene facturas ni abonos. No se puede deshacer.</Borrar>}
      {anular && <Confirmar titulo={`Anular el recibo ${anular.numero}`} boton="Anular" cerrar={() => setAnular(null)} ocupado={accion.isPending} aceptar={() => accion.mutate({ ruta: `/cobranza/recibos/${anular.id}/anular`, listo: 'Recibo anulado' }, { onSuccess: () => setAnular(null) })}><p>El cliente vuelve a deber <Dinero v={anular.monto} /> y ese dinero sale de la caja del {fechaTexto(anular.fecha)}.</p></Confirmar>}
      {recibo > 0 && <VerRecibo id={recibo} cerrar={() => setRecibo(0)} />}
    </>
  );
}
