import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { usar, usarAccion } from '../api.ts';
import { coincide, contar, cuando } from '../contexto.ts';
import type { Persona } from '../tipos.ts';
import { Carga, Confirmar, Encabezado, Formulario, Pestanas, Vacio, Ventana, type Campo } from '../ui/base.tsx';
import { Buscar, Volver } from '../ui/negocio.tsx';
import { EnlaceClave, Usuarios, type Invitacion } from '../ui/usuarios.tsx';
import { Version } from '../ui/version.tsx';

interface EmpresaFila { id: number; nombre: string; cedula: string; telefono: string; correo: string; estado: 'activa' | 'suspendida'; creada: string; usuarios: number; ultimo_ingreso: string | null }
type EmpresaDetalle = Omit<EmpresaFila, 'usuarios'> & { usuarios: Persona[] };
const DATOS: Campo[] = [{ n: 'nombre', e: 'Nombre de la empresa', t: 'texto' }, { n: 'cedula', e: 'Cédula', t: 'texto', max: 30, opcional: true, media: true }, { n: 'telefono', e: 'Teléfono', t: 'texto', max: 30, opcional: true, media: true }];
const EstadoEmpresa = ({ estado }: { estado: EmpresaFila['estado'] }) => <span className="estado" data-estado={estado === 'activa' ? 'hecho' : 'excedido'}>{estado === 'activa' ? 'Activa' : 'Suspendida'}</span>;

function Lista() {
  const { data, error } = usar<EmpresaFila[]>('/admin/empresas');
  const accion = usarAccion();
  const [nueva, setNueva] = useState(false);
  const [enlace, setEnlace] = useState<Invitacion & { id: number } | null>(null);
  const [filtro, setFiltro] = useState<'todas' | EmpresaFila['estado']>('todas');
  const [busca, setBusca] = useState('');
  if (!data) return <Carga error={error} />;
  const activas = data.filter((e) => e.estado === 'activa').length;
  const lista = data.filter((e) => (filtro === 'todas' || e.estado === filtro) && coincide(`${e.nombre} ${e.cedula}`, busca));
  const cerrar = () => { setNueva(false); setEnlace(null); };
  const boton = <button type="button" className="boton primario" onClick={() => setNueva(true)}><Plus size={17} aria-hidden />Crear empresa</button>;
  return (
    <>
      <Encabezado titulo="Empresas" bajada="Cada empresa tiene sus propios usuarios y su información. Sus ventas y montos no se ven aquí.">{boton}</Encabezado>
      <div className="kpis">
        <div data-tono="heroe"><span className="rot">Empresas</span><span className="valor">{data.length}</span><small>{contar(data.reduce((t, e) => t + e.usuarios, 0), 'usuario')} en total</small></div>
        <div data-tono="entra"><span className="rot">Activas</span><span className="valor">{activas}</span><small>Pueden entrar y trabajar</small></div>
        <div data-tono="sale"><span className="rot">Suspendidas</span><span className="valor">{data.length - activas}</span><small>Conservan sus datos, pero no entran</small></div>
      </div>
      {data.length === 0 ? <section className="panel"><Vacio titulo="Todavía no hay empresas" accion={boton}>Cree la primera con el nombre y el correo de quien la va a administrar.</Vacio></section> : <>
        <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={filtro} cambiar={setFiltro} opciones={[['todas', 'Todas'], ['activa', 'Activas'], ['suspendida', 'Suspendidas']]} /><Buscar valor={busca} cambiar={setBusca} texto="Buscar empresa" /></div>
        <section className="panel tabla-panel">{lista.length === 0 ? <Vacio titulo="Ninguna empresa coincide" /> : <table className="tabla"><thead><tr><th>Empresa</th><th>Usuarios</th><th>Creada</th><th>Último ingreso</th><th>Estado</th></tr></thead>
          <tbody>{lista.map((e) => <tr key={e.id}><td><Link to={`/empresas/${e.id}`}>{e.nombre}</Link>{e.cedula && <small>{e.cedula}</small>}</td><td data-rot="Usuarios">{e.usuarios}</td><td data-rot="Creada">{new Date(e.creada).toLocaleDateString('es-CR')}</td><td data-rot="Último ingreso">{cuando(e.ultimo_ingreso)}</td><td><EstadoEmpresa estado={e.estado} /></td></tr>)}</tbody></table>}</section></>}
      <Version />
      {nueva && <Ventana titulo="Crear empresa" cerrar={cerrar}>{enlace ? <><div className="cuerpo"><EnlaceClave {...enlace} /></div><footer><Link className="boton" to={`/empresas/${enlace.id}`}>Ver la empresa</Link><button type="button" className="boton primario" onClick={cerrar}>Listo</button></footer></> : <Formulario boton="Crear empresa" cerrar={cerrar} ocupado={accion.isPending} inicial={{ nombre: '', cedula: '', telefono: '', admin_nombre: '', admin_correo: '' }}
        campos={[...DATOS, { n: 'admin_nombre', e: 'Quién la administra', t: 'texto', max: 80 }, { n: 'admin_correo', e: 'Correo del administrador', t: 'correo', max: 200, ayuda: 'Con este correo entra. Después puede agregar a los demás usuarios de su empresa.' }]}
        guardar={(v) => accion.mutate({ ruta: '/admin/empresas', cuerpo: v, listo: 'Empresa creada' }, { onSuccess: (r) => setEnlace({ id: Number(r.id), token: String(r.token), enviado: Boolean(r.enviado), correo: String(v.admin_correo) }) })} />}</Ventana>}
    </>
  );
}

function Detalle({ id }: { id: string }) {
  const { data: e, error } = usar<EmpresaDetalle>(`/admin/empresas/${id}`);
  const accion = usarAccion();
  const navegar = useNavigate();
  const [que, setQue] = useState<'editar' | 'suspender' | 'borrar' | null>(null);
  const cerrar = () => setQue(null);
  if (!e) return <><Volver a="/empresas">Empresas</Volver><Carga error={error} /></>;
  const estado = (x: EmpresaFila['estado'], listo: string) => accion.mutate({ ruta: `/admin/empresas/${e.id}/estado`, metodo: 'PUT', cuerpo: { estado: x }, listo }, { onSuccess: cerrar });
  return (
    <>
      <Volver a="/empresas">Empresas</Volver>
      <Encabezado titulo={e.nombre} bajada={<EstadoEmpresa estado={e.estado} />}><button type="button" className="boton" onClick={() => setQue('editar')}><Pencil size={15} aria-hidden />Editar</button></Encabezado>
      <section className="panel"><h2>Datos</h2><dl className="datos"><div><dt>Cédula</dt><dd>{e.cedula || 'Sin indicar'}</dd></div><div><dt>Teléfono</dt><dd>{e.telefono || 'Sin indicar'}</dd></div><div><dt>Creada</dt><dd>{cuando(e.creada)}</dd></div></dl></section>
      <Usuarios lista={e.usuarios} base={`/admin/empresas/${e.id}/usuarios`} />
      <section className="panel"><h2>Acceso de la empresa</h2>
        <p className="suave">{e.estado === 'activa' ? 'Si la suspende, ninguno de sus usuarios puede entrar. Su información se conserva y puede reactivarla cuando quiera.' : 'Sus usuarios no pueden entrar. Su información está guardada.'}</p>
        <div className="acciones">{e.estado === 'activa' ? <button type="button" className="boton texto-peligro" onClick={() => setQue('suspender')}>Suspender la empresa</button> : <><button type="button" className="boton primario" disabled={accion.isPending} onClick={() => estado('activa', 'Empresa reactivada')}>Reactivar</button><button type="button" className="boton texto-peligro" onClick={() => setQue('borrar')}>Borrar para siempre</button></>}</div></section>
      {que === 'editar' && <Ventana titulo="Editar empresa" cerrar={cerrar}><Formulario campos={DATOS} inicial={{ nombre: e.nombre, cedula: e.cedula, telefono: e.telefono }} boton="Guardar" cerrar={cerrar} ocupado={accion.isPending} guardar={(v) => accion.mutate({ ruta: `/admin/empresas/${e.id}`, metodo: 'PUT', cuerpo: v, listo: 'Empresa guardada' }, { onSuccess: cerrar })} /></Ventana>}
      {que === 'suspender' && <Confirmar titulo={`Suspender ${e.nombre}`} boton="Suspender" cerrar={cerrar} ocupado={accion.isPending} aceptar={() => estado('suspendida', 'Empresa suspendida')}><p>Se cierran las sesiones de sus usuarios y no podrán entrar hasta que la reactive.</p></Confirmar>}
      {que === 'borrar' && <Ventana titulo={`Borrar ${e.nombre}`} cerrar={cerrar}><Formulario campos={[{ n: 'nombre', e: `Escriba ${e.nombre} para confirmar`, t: 'texto' }]} inicial={{ nombre: '' }} boton="Borrar para siempre" cerrar={cerrar} ocupado={accion.isPending} extra={() => <p className="nota-aviso">Se borran la empresa, sus usuarios, ventas, inventario y todo lo demás. No se puede deshacer.</p>}
        guardar={(v) => accion.mutate({ ruta: `/admin/empresas/${e.id}`, metodo: 'DELETE', cuerpo: v, listo: 'Empresa borrada' }, { onSuccess: () => navegar('/empresas', { replace: true }) })} /></Ventana>}
    </>
  );
}
export default function Empresas() { const { id } = useParams(); return id ? <Detalle key={id} id={id} /> : <Lista />; }
