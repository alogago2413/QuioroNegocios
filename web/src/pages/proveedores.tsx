import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { usar } from '../api.ts';
import { coincide, fechaTexto, usarNegocio } from '../contexto.ts';
import type { CompraFila, Proveedor } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Vacio } from '../ui/base.tsx';
import { Borrar } from '../ui/borrar.tsx';
import { Buscar, EditorProveedor, Volver } from '../ui/negocio.tsx';
import { EstadoCompra } from './compras.tsx';

function Lista() {
  const { admin } = usarNegocio();
  const { data, error } = usar<Proveedor[]>('/proveedores');
  const [busca, setBusca] = useState('');
  const [nuevo, setNuevo] = useState(false);
  if (!data) return <Carga error={error} />;
  const lista = data.filter((p) => coincide(`${p.nombre} ${p.contacto} ${p.telefono} ${p.cedula}`, busca));
  const boton = admin && <button type="button" className="boton primario" onClick={() => setNuevo(true)}><Plus size={17} aria-hidden />Proveedor nuevo</button>;
  return (
    <>
      <Encabezado titulo="Proveedores" bajada="A quiénes les compra.">{boton}</Encabezado>
      {data.length > 0 && <Buscar valor={busca} cambiar={setBusca} texto="Buscar proveedor" />}
      <section className="panel tabla-panel">{lista.length === 0 ? <Vacio titulo={data.length ? 'Ningún proveedor coincide' : 'Todavía no hay proveedores'} accion={data.length ? undefined : boton} /> : <table className="tabla">
        <thead><tr><th>Proveedor</th><th>Contacto</th><th>Teléfono</th><th className="num">Le debe</th></tr></thead>
        <tbody>{lista.map((p) => <tr key={p.id}><td><Link to={`/proveedores/${p.id}`}>{p.nombre}</Link>{!p.activo && <small>Inactivo</small>}</td><td>{p.contacto}</td><td>{p.telefono}</td><td className="num" data-rot={p.saldo ? 'Le debe' : undefined}>{p.saldo > 0 && <Dinero v={p.saldo} />}</td></tr>)}</tbody></table>}</section>
      {nuevo && <EditorProveedor cerrar={() => setNuevo(false)} />}
    </>
  );
}
function Detalle({ id }: { id: string }) {
  const { admin } = usarNegocio();
  const { data: p, error } = usar<Proveedor & { compras: CompraFila[] }>(`/proveedores/${id}`);
  const navegar = useNavigate();
  const [que, setQue] = useState<'editar' | 'borrar' | null>(null);
  const cerrar = () => setQue(null);
  if (!p) return <><Volver a="/proveedores">Proveedores</Volver><Carga error={error} /></>;
  const datos = [['Contacto', p.contacto], ['Teléfono', p.telefono], ['Cédula', p.cedula], ['Correo', p.correo], ['Nota', p.nota]].filter(([, v]) => v);
  return (
    <>
      <Volver a="/proveedores">Proveedores</Volver>
      <Encabezado titulo={p.nombre} bajada={p.activo ? undefined : <span className="estado">Inactivo</span>}>{admin && <button type="button" className="boton" onClick={() => setQue('editar')}><Pencil size={15} aria-hidden />Editar</button>}</Encabezado>
      <div className="dos">
        <section className="panel"><div className="panel-alto"><h2>Compras</h2>{p.saldo > 0 && <span>Le debe <b><Dinero v={p.saldo} /></b></span>}</div>{p.compras.length === 0 ? <p className="suave">Todavía no le ha comprado.</p> : <ul className="lista">{p.compras.map((k) => <li key={k.id} data-inactivo={k.anulada || undefined}><Link className="crece sin-estilo" to={`/compras/${k.id}`}><b>{k.numero}</b><small>{fechaTexto(k.fecha)}{k.factura && `, factura ${k.factura}`}</small></Link><EstadoCompra k={k} /><Dinero v={k.total} /></li>)}</ul>}</section>
        <section className="panel"><h2>Datos</h2>{datos.length ? <dl className="datos">{datos.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl> : <p className="suave">Sin más datos.</p>}{admin && p.compras.length === 0 && <div className="acciones"><button type="button" className="boton chico texto-peligro" onClick={() => setQue('borrar')}>Borrar proveedor</button></div>}</section>
      </div>
      {que === 'editar' && <EditorProveedor proveedor={p} cerrar={cerrar} />}
      {que === 'borrar' && <Borrar que={p.nombre} ruta={`/proveedores/${p.id}`} listo="Proveedor borrado" cerrar={cerrar} despues={() => navegar('/proveedores', { replace: true })}>No tiene compras. No se puede deshacer.</Borrar>}
    </>
  );
}
export default function Proveedores() { const { id } = useParams(); return id ? <Detalle key={id} id={id} /> : <Lista />; }
