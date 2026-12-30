import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router';
import { hoy, sumarDias } from '../../../shared/fechas.ts';
import type { Medio } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { usarNegocio } from '../contexto.ts';
import type { Producto, Proveedor } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { CampoFecha } from '../ui/fecha.tsx';
import { EditorProveedor, OPCIONES_MEDIO, Volver } from '../ui/negocio.tsx';
import { VentanaProducto } from '../ui/producto.tsx';
import { agregarRenglon, BuscadorProducto, Renglones, resumenIva, sumarRenglones, type Renglon } from '../ui/renglones.tsx';

interface Borrador { llave: string; lineas: Renglon[]; proveedor: number; factura: string; fecha: string; tipo: 'contado' | 'credito'; vence: string; medio: Medio; nota: string }
const vacio = (): Borrador => ({ llave: crypto.randomUUID(), lineas: [], proveedor: 0, factura: '', fecha: hoy(), tipo: 'contado', vence: sumarDias(hoy(), 30), medio: 'efectivo', nota: '' });
const leer = (clave: string): Borrador => { try { return { ...vacio(), ...JSON.parse(sessionStorage.getItem(clave) ?? '{}') as Partial<Borrador> }; } catch { return vacio(); } };

export default function NuevaCompra() {
  const { usuario, empresa } = usarNegocio();
  const clave = `negocios-compra-${usuario.id}`;
  const productos = usar<Producto[]>('/productos');
  const proveedores = usar<Proveedor[]>('/proveedores');
  const accion = usarAccion();
  const navegar = useNavigate();
  const [b, setB] = useState(() => leer(clave));
  const [nuevoProducto, setNuevoProducto] = useState('');
  const [nuevoProveedor, setNuevoProveedor] = useState(false);
  const [esperado, setEsperado] = useState(0);
  useEffect(() => { if (b.lineas.length) sessionStorage.setItem(clave, JSON.stringify(b)); else sessionStorage.removeItem(clave); }, [b, clave]);
  const mapa = useMemo(() => new Map(productos.data?.map((p) => [p.id, p])), [productos.data]);
  const poner = (x: Partial<Borrador>) => setB((a) => ({ ...a, ...x }));
  useEffect(() => { const p = esperado ? mapa.get(esperado) : undefined; if (p) { setB((a) => ({ ...a, lineas: agregarRenglon(a.lineas, p, 'compra') })); setEsperado(0); } }, [esperado, mapa]);
  if (!productos.data || !proveedores.data) return <Carga error={productos.error ?? proveedores.error} />;
  const lineas = b.lineas.filter((l) => mapa.has(l.producto_id));
  const t = sumarRenglones(lineas, Boolean(empresa.cobra_iva));
  const activos = proveedores.data.filter((p) => p.activo);
  const elegido = activos.some((p) => p.id === b.proveedor);
  const credito = b.tipo === 'credito';
  const falta = t.malo ? 'Revise las cantidades y los costos.' : !elegido ? 'Escoja el proveedor.' : credito && b.vence < b.fecha ? 'El pago no puede vencer antes de la compra.' : '';
  const guardar = () => accion.mutate({ ruta: '/compras', cuerpo: { llave: b.llave, proveedor_id: b.proveedor, factura: b.factura, fecha: b.fecha, tipo: b.tipo, vence: credito ? b.vence : '', medio: b.medio, nota: b.nota, lineas }, listo: 'Compra registrada' },
    { onSuccess: (r) => { sessionStorage.removeItem(clave); setB(vacio()); navegar(`/compras/${r.id}`, { replace: true }); } });
  return (
    <>
      <Volver a="/compras">Compras</Volver>
      <Encabezado titulo="Registrar compra" bajada={`Los productos entran al inventario al guardarla.${empresa.cobra_iva ? ' Escriba el costo con el IVA incluido, como viene en la factura.' : ''}`}>{b.lineas.length > 0 && <button type="button" className="boton texto-peligro" onClick={() => setB(vacio())}>Vaciar</button>}</Encabezado>
      <div className="venta">
        <div className="pila">
          <BuscadorProducto productos={productos.data} agregar={(p) => poner({ lineas: agregarRenglon(lineas, p, 'compra') })} crear={setNuevoProducto} />
          <section className="panel tabla-panel">{lineas.length === 0 ? <Vacio titulo="Agregue lo que compró">Si el producto es nuevo, escríbalo en el buscador y créelo de una vez.</Vacio> : <Renglones lista={lineas} productos={mapa} modo="compra" cambiar={(l) => poner({ lineas: l })} />}</section>
        </div>
        <form className="panel venta-lado" onSubmit={(e) => { e.preventDefault(); if (!falta) guardar(); }}>
          <div className="campo"><label htmlFor="proveedor">Proveedor</label><div className="fila-campo"><select id="proveedor" required value={elegido ? b.proveedor : ''} onChange={(e) => poner({ proveedor: Number(e.target.value) })}><option value="" disabled>Escoja uno</option>{activos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select><button type="button" className="boton" onClick={() => setNuevoProveedor(true)} aria-label="Proveedor nuevo" title="Proveedor nuevo"><Plus size={17} /></button></div></div>
          <div className="campo"><label htmlFor="factura">Número de su factura<i> (opcional)</i></label><input id="factura" type="text" maxLength={60} autoComplete="off" value={b.factura} onChange={(e) => poner({ factura: e.target.value })} /></div>
          <div className="campo"><label htmlFor="fecha">Fecha de la compra</label><CampoFecha id="fecha" required valor={b.fecha} cambiar={(fecha) => poner({ fecha })} /></div>
          <Pestanas etiqueta="Condición" valor={b.tipo} cambiar={(tipo) => poner({ tipo })} opciones={[['contado', 'De contado'], ['credito', 'A crédito']]} />
          {credito ? <div className="campo"><label htmlFor="vence">Hay que pagarla el</label><CampoFecha id="vence" required valor={b.vence} cambiar={(vence) => poner({ vence })} /></div>
            : <div className="campo" role="group" aria-label="Forma de pago"><span className="rotulo">Forma de pago</span><div className="medios">{OPCIONES_MEDIO.map(([k, x]) => <button key={k} type="button" aria-pressed={k === b.medio} onClick={() => poner({ medio: k })}>{x}</button>)}</div></div>}
          <details><summary>Nota</summary><textarea aria-label="Nota" rows={2} maxLength={300} value={b.nota} onChange={(e) => poner({ nota: e.target.value })} /></details>
          <dl className="totales"><div className="total"><dt>Total</dt><dd><Dinero v={t.total} /></dd></div>{t.impuesto > 0 && <small>{resumenIva(t.impuesto)}</small>}</dl>
          {falta && lineas.length > 0 && <p className="nota-aviso" role="status">{falta}</p>}
          <button type="submit" className="boton primario cobrar" disabled={accion.isPending || !lineas.length || falta !== ''}>{accion.isPending ? 'Guardando…' : 'Registrar compra'}</button>
        </form>
      </div>
      {nuevoProducto && <VentanaProducto nombre={nuevoProducto} cerrar={() => setNuevoProducto('')} listo={setEsperado} />}
      {nuevoProveedor && <EditorProveedor cerrar={() => setNuevoProveedor(false)} listo={(proveedor) => poner({ proveedor })} />}
    </>
  );
}
