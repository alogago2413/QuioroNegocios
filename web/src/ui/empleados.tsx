// La lista de empleados: de aquí se escoge quién vendió. Entrar al sistema es aparte y se da en Usuarios.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { ROLES } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import type { Empleado } from '../tipos.ts';
import { Acciones, Carga, Formulario, Vacio, Ventana } from './base.tsx';

export function EditorEmpleado({ empleado: x, cerrar, listo }: { empleado?: Empleado; cerrar: () => void; listo?: (id: number) => void }) {
  const accion = usarAccion();
  const propio = !x?.user_id; // quien tiene usuario cambia su nombre y su acceso en Usuarios
  return <Ventana titulo={x ? x.nombre : 'Empleado nuevo'} cerrar={cerrar}><Formulario boton="Guardar" cerrar={cerrar} ocupado={accion.isPending} inicial={{ nombre: x?.nombre ?? '', telefono: x?.telefono ?? '', activo: Boolean(x?.activo ?? 1) }}
    campos={[{ n: 'nombre', e: 'Nombre y apellidos', t: 'texto', max: 160, si: () => propio, ayuda: x ? undefined : 'No necesita usuario ni correo: solo aparece para escogerlo al facturar.' }, { n: 'telefono', e: 'Teléfono', t: 'texto', max: 30, opcional: true, ayuda: propio ? undefined : 'Su nombre y su acceso se cambian en Usuarios.' }, { n: 'activo', e: 'Trabaja aquí', t: 'si', ayuda: 'Apagado, ya no se puede escoger al facturar. Sus ventas se conservan.', si: () => Boolean(x) && propio }]}
    guardar={(v) => accion.mutate({ ruta: x ? `/empleados/${x.id}` : '/empleados', metodo: x ? 'PUT' : 'POST', cuerpo: v, listo: 'Empleado guardado' }, { onSuccess: (r) => { cerrar(); listo?.(Number(r.id)); } })} /></Ventana>;
}
export function Empleados() {
  const { data, error } = usar<Empleado[]>('/empleados');
  const [editar, setEditar] = useState<Empleado | 'nuevo' | null>(null);
  if (!data) return <Carga error={error} />;
  const boton = <button type="button" className="boton primario" onClick={() => setEditar('nuevo')}><Plus size={17} aria-hidden />Agregar empleado</button>;
  return <section className="panel"><div className="panel-alto"><h2>Empleados</h2>{data.length > 0 && boton}</div><p className="suave">Al facturar se escoge de esta lista quién vendió. Quien tiene usuario aparece solo; a los demás agréguelos aquí.</p>
    {data.length === 0 ? <Vacio titulo="Todavía no hay empleados" accion={boton} /> : <ul className="lista">{data.map((x) => <li key={x.id} data-inactivo={!x.activo || undefined}><span className="crece"><b>{x.nombre}</b><small>{[x.rol ? `Entra como ${ROLES[x.rol].toLowerCase()}` : 'No entra al sistema', x.telefono, !x.activo && 'ya no vende'].filter(Boolean).join(', ')}</small></span>
      <Acciones nombre={x.nombre} editar={() => setEditar(x)}><Link className="boton chico" to={`/ventas?vendedor=${x.id}`}>Ver sus facturas</Link></Acciones></li>)}</ul>}
    {editar && <EditorEmpleado empleado={editar === 'nuevo' ? undefined : editar} cerrar={() => setEditar(null)} />}</section>;
}
export function CambiarVendedor({ id, empleado, cerrar }: { id: number; empleado: number | null; cerrar: () => void }) {
  const { data, error } = usar<Empleado[]>('/empleados');
  const accion = usarAccion();
  return <Ventana titulo="Cambiar el vendedor" cerrar={cerrar}>{!data ? <Carga error={error} /> : <Formulario boton="Guardar" cerrar={cerrar} ocupado={accion.isPending} inicial={{ empleado_id: data.some((x) => x.id === empleado && x.activo) ? empleado : null }}
    campos={[{ n: 'empleado_id', e: 'Quién vendió', t: 'lista', op: [['', 'Escoja quién vendió'], ...data.filter((x) => x.activo).map((x): [number, string] => [x.id, x.nombre])], ayuda: 'La venta pasa a contar para esta persona en los reportes. El cambio queda en la bitácora.' }]}
    guardar={(cuerpo) => accion.mutate({ ruta: `/ventas/${id}/vendedor`, metodo: 'PUT', cuerpo, listo: 'Vendedor cambiado' }, { onSuccess: cerrar })} />}</Ventana>;
}
