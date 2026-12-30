import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { usar } from '../api.ts';
import { coincide, usarNegocio } from '../contexto.ts';
import type { Cliente } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { Buscar, EditorCliente } from '../ui/negocio.tsx';

export default function Clientes() {
  const { vende } = usarNegocio();
  const { data, error } = usar<Cliente[]>('/clientes');
  const [ver, setVer] = useState<'activos' | 'deben' | 'inactivos'>('activos');
  const [busca, setBusca] = useState('');
  const [nuevo, setNuevo] = useState(false);
  if (!data) return <Carga error={error} />;
  const lista = data.filter((c) => (ver === 'deben' ? c.saldo > 0 : Boolean(c.activo) === (ver === 'activos')) && coincide(`${c.nombre} ${c.cedula} ${c.telefono}`, busca));
  const boton = vende && <button type="button" className="boton primario" onClick={() => setNuevo(true)}><Plus size={17} aria-hidden />Cliente nuevo</button>;
  return (
    <>
      <Encabezado titulo="Clientes">{boton}</Encabezado>
      {data.length > 0 && <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={setVer} opciones={[['activos', 'Activos'], ['deben', 'Que deben'], ['inactivos', 'Inactivos']]} /><Buscar valor={busca} cambiar={setBusca} texto="Buscar nombre, cédula o teléfono" /></div>}
      <section className="panel tabla-panel">{lista.length === 0 ? <Vacio titulo={data.length ? 'Ningún cliente coincide' : 'Todavía no hay clientes'} accion={data.length ? undefined : boton}>{data.length ? undefined : 'Solo los necesita para vender a crédito o para poner su nombre en la factura.'}</Vacio> : <table className="tabla">
        <thead><tr><th>Cliente</th><th>Teléfono</th><th>Cédula</th><th className="num">Atrasado</th><th className="num">Debe</th></tr></thead>
        <tbody>{lista.map((c) => <tr key={c.id}><td><Link to={`/clientes/${c.id}`}>{c.nombre}</Link></td><td>{c.telefono}</td><td data-rot={c.cedula ? 'Cédula' : undefined}>{c.cedula}</td><td className="num" data-rot={c.vencido ? 'Atrasado' : undefined}>{c.vencido > 0 && <Dinero v={c.vencido} tono="negativo" />}</td><td className="num" data-rot={c.saldo ? 'Debe' : undefined}>{c.saldo > 0 && <Dinero v={c.saldo} />}</td></tr>)}</tbody></table>}</section>
      {nuevo && <EditorCliente cerrar={() => setNuevo(false)} />}
    </>
  );
}
