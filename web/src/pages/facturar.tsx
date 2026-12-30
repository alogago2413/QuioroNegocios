import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, CircleCheck, FileText, Plus, Save, UserPlus } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { formatoDinero } from '../../../shared/dinero.ts';
import { fechaLarga, hoy, sumarDias } from '../../../shared/fechas.ts';
import { crearCuotas, FORMAS, plazo, primerPago, type Forma, type Medio } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { contar, usarNegocio } from '../contexto.ts';
import type { Cliente, Cotizacion, Empleado, Producto } from '../tipos.ts';
import { CampoMonto, CampoSugerido, Carga, Dinero, Encabezado, Formulario, Pestanas, Ventana } from '../ui/base.tsx';
import { CampoFecha } from '../ui/fecha.tsx';
import { VerFactura } from '../ui/documentos.tsx';
import { Catalogo } from '../ui/catalogo.tsx';
import { EditorCliente, OPCIONES_MEDIO } from '../ui/negocio.tsx';
import { EditorEmpleado } from '../ui/empleados.tsx';
import { VentanaProducto } from '../ui/producto.tsx';
import { agregarRenglon, Renglones, sumarRenglones, type Renglon } from '../ui/renglones.tsx';

const BILLETES = [1_000, 2_000, 5_000, 10_000, 20_000, 50_000].map((x) => x * 100);
interface Borrador { llave: string; lineas: Renglon[]; tipo: 'contado' | 'credito'; medio: Medio; /** Quién vende. Vacío: falta escogerlo. */ vendedor: number; cliente: string; prima: number; forma: Forma; cuotas: number; /** Vacía: un periodo después de la venta. */ primera: string; fecha: string; nota: string; recibido: number; /** La que se está facturando o cambiando. */ cotizacion: { id: number; numero: string; vence: string } | null }
const vacio = (): Borrador => ({ llave: crypto.randomUUID(), lineas: [], tipo: 'contado', medio: 'efectivo', vendedor: 0, cliente: '', prima: 0, forma: 'mensual', cuotas: 1, primera: '', fecha: hoy(), nota: '', recibido: 0, cotizacion: null });
const leer = (clave: string): Borrador => { try { const x = JSON.parse(sessionStorage.getItem(clave) ?? 'null') as Borrador | null; return x?.lineas.length ? { ...vacio(), ...x } : vacio(); } catch { return vacio(); } };

export default function Facturar() {
  const { usuario, empresa, admin } = usarNegocio();
  const clave = `negocios-factura-${usuario.id}`;
  const productos = usar<Producto[]>('/productos');
  const clientes = usar<Cliente[]>('/clientes');
  const empleados = usar<Empleado[]>('/empleados');
  const accion = usarAccion();
  // Lo que va escrito sobrevive si se cierra la sesión o se cambia de página. Solo en esta pestaña.
  const [b, setB] = useState(() => leer(clave));
  const [hecha, setHecha] = useState<{ id: number; numero: string; vendedor: string; total: number; vuelto: number; saldo: number } | null>(null);
  const [q, setQ] = useSearchParams();
  const navegar = useNavigate();
  const pedida = Number(q.get('cotizacion')) || 0;
  const cotizacion = usar<Cotizacion>(`/cotizaciones/${pedida}`, pedida > 0);
  const [cotizando, setCotizando] = useState(false);
  const [pdf, setPdf] = useState(false);
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [nuevoEmpleado, setNuevoEmpleado] = useState(false);
  const [nuevoProducto, setNuevoProducto] = useState<string | null>(null);
  const [esperado, setEsperado] = useState<{ que: 'cliente' | 'producto' | 'vendedor'; id: number } | null>(null);
  useEffect(() => { if (b.lineas.length) sessionStorage.setItem(clave, JSON.stringify(b)); else sessionStorage.removeItem(clave); }, [b, clave]);
  const mapa = useMemo(() => new Map(productos.data?.map((p) => [p.id, p])), [productos.data]);
  const poner = (x: Partial<Borrador>) => setB((a) => ({ ...a, ...x }));
  // Lo recién creado se escoge solo, apenas llega en la lista.
  useEffect(() => {
    if (esperado?.que === 'cliente') { const c = clientes.data?.find((x) => x.id === esperado.id); if (c) { poner({ cliente: etiqueta(c, clientes.data!) }); setEsperado(null); } }
    if (esperado?.que === 'vendedor' && empleados.data?.some((x) => x.id === esperado.id)) { poner({ vendedor: esperado.id }); setEsperado(null); }
    if (esperado?.que === 'producto') { const p = mapa.get(esperado.id); if (p) { setB((a) => ({ ...a, lineas: agregarRenglon(a.lineas, p, 'venta') })); setEsperado(null); } }
  }, [esperado, clientes.data, empleados.data, mapa]);
  // Al llegar desde una cotización se traen su cliente, sus productos y sus precios.
  useEffect(() => {
    const x = cotizacion.data;
    if (!pedida || !x || !clientes.data) return;
    const c = clientes.data.find((k) => k.id === x.cliente_id);
    setHecha(null);
    setB({ ...vacio(), cliente: c ? etiqueta(c, clientes.data) : x.cliente, nota: x.nota, cotizacion: { id: x.id, numero: x.numero, vence: x.vence }, lineas: x.lineas.map((l) => ({ producto_id: l.producto_id, cantidad: l.cantidad, precio: l.precio, descuento: l.descuento, tasa: l.tasa })) });
    setQ({}, { replace: true });
  }, [pedida, cotizacion.data, clientes.data, setQ]);
  if (!productos.data || !clientes.data || !empleados.data || pedida > 0) return <Carga error={productos.error ?? clientes.error ?? empleados.error ?? cotizacion.error} />;

  if (hecha) return (
    <>
      <Encabezado titulo="Factura lista" />
      <section className="panel hecho"><CircleCheck size={54} aria-hidden /><h2 className="grande">Factura {hecha.numero}</h2><span className="cifra"><Dinero v={hecha.total} /></span><p className="suave">Vendedor: <b>{hecha.vendedor}</b></p>
        {hecha.vuelto > 0 && <p className="nota-info">Vuelto: <b><Dinero v={hecha.vuelto} /></b></p>}{hecha.saldo > 0 && <p className="nota-info">Queda debiendo <b><Dinero v={hecha.saldo} /></b></p>}
        <div className="acciones"><button type="button" className="boton primario" autoFocus onClick={() => setHecha(null)}><Plus size={17} aria-hidden />Otra factura</button><button type="button" className="boton" onClick={() => setPdf(true)}><FileText size={16} aria-hidden />Ver o compartir</button><Link className="boton" to={`/ventas/${hecha.id}`}>Abrir la factura</Link></div>
      </section>
      {pdf && <VerFactura id={hecha.id} numero={hecha.numero} cerrar={() => setPdf(false)} />}
    </>
  );

  const activos = clientes.data.filter((c) => c.activo);
  const cliente = activos.find((c) => etiqueta(c, clientes.data) === b.cliente.trim());
  const desconocido = b.cliente.trim() !== '' && !cliente;
  // El vendedor factura siempre a su nombre. El administrador dice quién vendió, salvo que solo haya una persona.
  const venden = empleados.data.filter((x) => x.activo);
  const vendedor = admin ? venden.find((x) => x.id === b.vendedor) ?? (venden.length === 1 ? venden[0] : undefined) : empleados.data.find((x) => x.user_id === usuario.id);
  const lineas = b.lineas.filter((l) => mapa.has(l.producto_id));
  const t = sumarRenglones(lineas, Boolean(empresa.cobra_iva));
  const credito = b.tipo === 'credito';
  const saldo = credito ? Math.max(t.total - b.prima, 0) : 0;
  const primera = b.primera || primerPago(b.forma, b.fecha || hoy());
  const cuotas = credito && saldo ? crearCuotas(saldo, b.forma, b.cuotas || 1, primera) : [];
  const vuelto = !credito && b.medio === 'efectivo' && b.recibido > t.total ? b.recibido - t.total : 0;
  const falta = !lineas.length ? 'Agregue al menos un producto.' : t.malo ? 'Revise las cantidades, los precios y los descuentos.' : admin && !vendedor ? 'Escoja quién vendió.' : desconocido ? `${b.cliente.trim()} no está en sus clientes. Créelo con el botón de al lado o deje el nombre en blanco.` : credito && !cliente ? 'Para vender a crédito escoja el cliente.' : credito && b.prima >= t.total ? 'La prima cubre todo: márquela de contado.' : credito && b.forma !== 'unico' && !b.cuotas ? 'Indique en cuántos pagos.' : credito && primera < b.fecha ? 'El primer pago no puede ser antes de la venta.' : '';
  const cobrar = () => accion.mutate({ ruta: '/ventas', cuerpo: { llave: b.llave, cliente_id: cliente?.id ?? null, fecha: b.fecha, tipo: b.tipo, medio: b.medio, nota: b.nota, lineas, prima: credito ? b.prima : 0, forma: b.forma, cuotas: b.forma === 'unico' ? 1 : b.cuotas || 1, primera: credito ? primera : undefined, cotizacion_id: b.cotizacion?.id ?? null, empleado_id: admin ? vendedor!.id : null } },
    { onSuccess: (r) => { setHecha({ id: Number(r.id), numero: String(r.numero), vendedor: vendedor?.nombre ?? usuario.nombre, total: t.total, vuelto, saldo }); setB(vacio()); } });
  return (
    <>
      <Encabezado titulo={b.cotizacion ? `Cotización ${b.cotizacion.numero}` : 'Facturar'} bajada={b.cotizacion && 'Factúrela tal como está, o cambie lo que haga falta.'}>{b.lineas.length > 0 && <button type="button" className="boton texto-peligro" onClick={() => setB(vacio())}>{b.cotizacion ? 'Dejarla como estaba' : 'Vaciar'}</button>}</Encabezado>
      <div className="venta">
        <div className="pila">
          <Catalogo productos={productos.data} lleva={new Map(lineas.map((l) => [l.producto_id, l.cantidad]))} agregar={(p) => setB((a) => ({ ...a, lineas: agregarRenglon(a.lineas.filter((l) => mapa.has(l.producto_id)), p, 'venta') }))} crear={admin ? setNuevoProducto : undefined} />
          {lineas.length > 0 && <section className="panel tabla-panel"><Renglones lista={lineas} productos={mapa} modo="venta" cambiar={(l) => poner({ lineas: l })} /></section>}
          {lineas.length > 0 && <button type="button" className="ir-a-cobrar" onClick={() => document.getElementById('cobro')?.scrollIntoView({ behavior: 'smooth' })}><span>{contar(lineas.length, 'producto')}</span><b><Dinero v={t.total} /></b><span>Cobrar<ArrowDown size={16} aria-hidden /></span></button>}
        </div>
        <form id="cobro" className="panel venta-lado" onSubmit={(e) => { e.preventDefault(); if (!falta) cobrar(); }}>
          {admin ? <div className="campo"><label htmlFor="vendedor">Vendedor</label><div className="fila-campo"><select id="vendedor" required value={vendedor?.id ?? ''} onChange={(e) => poner({ vendedor: Number(e.target.value) })}><option value="" disabled>Escoja quién vendió</option>{venden.map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.user_id === usuario.id ? ' (usted)' : ''}</option>)}</select><button type="button" className="boton" onClick={() => setNuevoEmpleado(true)}><UserPlus size={17} aria-hidden />Nuevo</button></div></div>
            : <p className="vende"><span>Vendedor</span><b>{vendedor?.nombre ?? usuario.nombre}</b></p>}
          <div className="campo"><label htmlFor="cliente">Cliente{!credito && <i> (opcional)</i>}</label><div className="fila-campo"><CampoSugerido id="cliente" valor={b.cliente} cambiar={(x) => poner({ cliente: x })} placeholder="Cliente de contado" sugerencias={activos.map((c) => etiqueta(c, clientes.data))} /><button type="button" className="boton" onClick={() => setNuevoCliente(true)} aria-label="Cliente nuevo"><UserPlus size={17} aria-hidden />Nuevo</button></div>
            {cliente && cliente.saldo > 0 && <small className={cliente.vencido ? 'negativo' : undefined}>Ya debe <Dinero v={cliente.saldo} />{cliente.vencido > 0 && <>, <Dinero v={cliente.vencido} /> atrasado</>}</small>}</div>
          <Pestanas etiqueta="Condición" valor={b.tipo} cambiar={(tipo) => poner({ tipo })} opciones={[['contado', 'De contado'], ['credito', 'A crédito']]} />
          {credito && <>
            <div className="campo"><label htmlFor="prima">Prima<i> (opcional)</i></label><CampoMonto id="prima" valor={b.prima} cambiar={(prima) => poner({ prima })} /></div>
            <div className="campo" role="group" aria-label="Plazo"><span className="rotulo">En cuánto tiempo paga</span>
              <div className="plazo">{b.forma !== 'unico' && <input type="number" inputMode="numeric" min={1} max={120} required aria-label={`Cuántas ${FORMAS[b.forma].toLowerCase()}`} value={b.cuotas || ''} onChange={(e) => poner({ cuotas: Math.min(120, Math.max(0, Math.trunc(Number(e.target.value)))) })} />}
                <select aria-label="Semanas, quincenas o meses" value={b.forma} onChange={(e) => poner({ forma: e.target.value as Forma, primera: '' })}>{Object.entries(FORMAS).map(([k, x]) => <option key={k} value={k}>{x}</option>)}</select></div></div>
            <div className="campo"><label htmlFor="primera">{b.forma === 'unico' ? 'Fecha de pago' : 'Primer pago'}</label><CampoFecha id="primera" required valor={primera} cambiar={(x) => poner({ primera: x })} /></div>
            {cuotas.length > 0 && <section className="plan" aria-label="Plan de pagos"><b>{b.forma === 'unico' ? 'Un solo pago' : plazo(b.forma, cuotas.length)} de {formatoDinero(cuotas[0]!.monto)}</b>
              <ol>{cuotas.map((q) => <li key={q.n}><span>{fechaLarga(q.fecha)}</span><Dinero v={q.monto} /></li>)}</ol></section>}
          </>}
          {(!credito || b.prima > 0) && <div className="campo" role="group" aria-label="Forma de pago"><span className="rotulo">{credito ? 'Cómo paga la prima' : 'Forma de pago'}</span><div className="medios">{OPCIONES_MEDIO.map(([k, x]) => <button key={k} type="button" aria-pressed={k === b.medio} onClick={() => poner({ medio: k })}>{x}</button>)}</div></div>}
          {!credito && b.medio === 'efectivo' && <div className="campo"><label htmlFor="recibido">Con cuánto paga<i> (opcional)</i></label><CampoMonto id="recibido" valor={b.recibido} cambiar={(recibido) => poner({ recibido })} />
            {t.total > 0 && <div className="fichas" role="group" aria-label="Billetes">{BILLETES.filter((x) => x > t.total).slice(0, 3).map((x) => <button key={x} type="button" aria-pressed={b.recibido === x} onClick={() => poner({ recibido: x })}>{formatoDinero(x).replace(',00', '')}</button>)}</div>}</div>}
          <details><summary>Nota{admin && ' y fecha'}</summary><div className="campos">
            {admin && <div className="campo"><label htmlFor="fecha">Fecha</label><CampoFecha id="fecha" required valor={b.fecha} cambiar={(fecha) => poner({ fecha })} /></div>}
            <div className="campo"><label htmlFor="nota">Nota en la factura</label><textarea id="nota" rows={2} maxLength={300} value={b.nota} onChange={(e) => poner({ nota: e.target.value })} /></div></div></details>
          <dl className="totales">
            {t.descuento > 0 && <><div><dt>Sin descuento</dt><dd><Dinero v={t.total + t.descuento} /></dd></div><div><dt>Descuento</dt><dd><Dinero v={-t.descuento} /></dd></div></>}
            {t.impuesto > 0 && <><div><dt>Subtotal sin IVA</dt><dd><Dinero v={t.total - t.impuesto} /></dd></div><div><dt>IVA</dt><dd><Dinero v={t.impuesto} /></dd></div></>}
            <div className="total"><dt>Total</dt><dd><Dinero v={t.total} /></dd></div>
            {credito && saldo > 0 && <div><dt>Queda debiendo</dt><dd><Dinero v={saldo} /></dd></div>}
            {vuelto > 0 && <div><dt>Vuelto</dt><dd><b><Dinero v={vuelto} /></b></dd></div>}
          </dl>
          {falta && lineas.length > 0 && <p className="nota-aviso" role="status">{falta}</p>}
          <button type="submit" className="boton primario cobrar" disabled={accion.isPending || falta !== ''}>{accion.isPending ? 'Guardando…' : credito ? 'Facturar a crédito' : 'Cobrar'}</button>
          <button type="button" className="boton" disabled={accion.isPending || !lineas.length || t.malo} onClick={() => setCotizando(true)}><Save size={16} aria-hidden />{b.cotizacion ? 'Guardar cambios en la cotización' : 'Guardar como cotización'}</button>
        </form>
      </div>
      {cotizando && <Ventana titulo={b.cotizacion ? `Cotización ${b.cotizacion.numero}` : 'Cotización nueva'} cerrar={() => setCotizando(false)}><Formulario cerrar={() => setCotizando(false)} ocupado={accion.isPending} boton="Guardar cotización"
        inicial={{ cliente: b.cliente, vence: b.cotizacion && b.cotizacion.vence >= hoy() ? b.cotizacion.vence : sumarDias(hoy(), 15), nota: b.nota }}
        campos={[{ n: 'cliente', e: 'Para quién', t: 'texto', ayuda: 'No hace falta que ya sea su cliente.' }, { n: 'vence', e: 'Vale hasta', t: 'fecha' }, { n: 'nota', e: 'Nota', t: 'nota', opcional: true, max: 300 }]}
        guardar={(v) => accion.mutate({ ruta: b.cotizacion ? `/cotizaciones/${b.cotizacion.id}` : '/cotizaciones', metodo: b.cotizacion ? 'PUT' : 'POST', listo: 'Cotización guardada', cuerpo: { ...v, ...(b.cotizacion ? {} : { llave: b.llave }), cliente_id: activos.find((c) => etiqueta(c, clientes.data) === String(v.cliente).trim())?.id ?? null, lineas } },
          { onSuccess: (r) => { setB(vacio()); navegar(`/cotizaciones/${r.id}`); } })} /></Ventana>}
      {nuevoEmpleado && <EditorEmpleado cerrar={() => setNuevoEmpleado(false)} listo={(id) => setEsperado({ que: 'vendedor', id })} />}
      {nuevoCliente && <EditorCliente nombre={desconocido ? b.cliente.trim() : ''} cerrar={() => setNuevoCliente(false)} listo={(id) => setEsperado({ que: 'cliente', id })} />}
      {nuevoProducto !== null && <VentanaProducto nombre={nuevoProducto} cerrar={() => setNuevoProducto(null)} listo={(id) => setEsperado({ que: 'producto', id })} />}
    </>
  );
}
/** Dos clientes pueden llamarse igual: ahí se agrega algo que los distinga. */
function etiqueta(c: Cliente, todos: Cliente[]): string {
  return todos.filter((x) => x.nombre.trim() === c.nombre.trim()).length > 1 ? `${c.nombre.trim()} (${c.cedula || c.telefono || `n.º ${c.id}`})` : c.nombre.trim();
}
