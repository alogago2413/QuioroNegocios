// Los usuarios de una empresa. Lo usan el superadministrador y el administrador de la propia empresa.
import { useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import { ROLES, type Rol } from '../../../shared/negocio.ts';
import { usarAccion } from '../api.ts';
import { cuando } from '../contexto.ts';
import type { Persona } from '../tipos.ts';
import { avisar } from './avisos.ts';
import { Formulario, Ventana, type Campo } from './base.tsx';

const ROL: Campo = { n: 'rol', e: 'Qué puede hacer', t: 'segmento', op: Object.entries(ROLES), ayuda: (v) => ({ admin: 'Todo: ventas, compras, gastos, reportes, usuarios y datos de la empresa.', vendedor: 'Factura, cobra abonos y registra clientes. No ve costos, compras, gastos ni reportes.', consulta: 'Ve todo, pero no cambia nada. Sirve para el contador.' })[v.rol as Rol] };
export interface Entrega { correo: string; enviado: boolean; /** Solo viene si el correo no salió. */ clave?: string }
export const entregaDe = (r: Record<string, unknown>, correo: string): Entrega => ({ correo, enviado: Boolean(r.enviado), clave: r.clave ? String(r.clave) : undefined });
/** La contraseña temporal va al correo de la persona. Si no salió, se muestra una sola vez para entregarla a mano. */
export function ClaveTemporal({ correo, enviado, clave }: Entrega) {
  if (enviado || !clave) return <p className="nota-ok">Le enviamos a {correo} una contraseña temporal. Vence en 3 días y, al entrar, pondrá la suya. Si no la ve, que revise Spam.</p>;
  return <div className="nota-aviso"><p>No se pudo enviar el correo a {correo}. Entréguele usted esta contraseña temporal: vence en 3 días y no se vuelve a mostrar.</p><div className="copiar"><code>{clave}</code><button type="button" className="icono" aria-label="Copiar contraseña temporal" onClick={() => navigator.clipboard.writeText(clave).then(() => avisar('Copiada'), () => avisar('No se pudo copiar.', 'error'))}><Copy size={17} /></button></div></div>;
}

export function Usuarios({ lista, base, yo }: { lista: Persona[]; /** Dirección de la API, sin la barra final. */ base: string; yo?: number }) {
  const accion = usarAccion();
  const [nueva, setNueva] = useState(false);
  const [persona, setPersona] = useState<Persona | null>(null);
  const [editar, setEditar] = useState(false);
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const cerrar = () => { setNueva(false); setPersona(null); setEditar(false); setEntrega(null); };
  const cambiar = (u: Persona, cuerpo: object, listo: string) => accion.mutate({ ruta: `${base}/${u.id}`, metodo: 'PUT', cuerpo, listo }, { onSuccess: cerrar });
  const alEntregar = (correo: string) => ({ onSuccess: (r: Record<string, unknown>) => setEntrega(entregaDe(r, correo)) });
  return (
    <section className="panel"><div className="panel-alto"><h2>Usuarios</h2><button type="button" className="boton chico" onClick={() => setNueva(true)}><Plus size={15} aria-hidden />Agregar usuario</button></div>
      <ul className="personas gente">
        <li className="personas-cab" aria-hidden><span>Persona</span><span>Tipo</span><span>Último ingreso</span><span>Estado</span><span /></li>
        {lista.map((u) => <li key={u.id}><span><b>{u.nombre}</b><small>{u.correo}</small></span><span>{ROLES[u.rol]}</span><span data-rot="Último ingreso">{cuando(u.ultimo_ingreso)}</span>
          <span>{u.estado === 'bloqueado' ? <span className="estado" data-estado="excedido">Bloqueado</span> : u.con_clave ? <span className="estado" data-estado="hecho">Activo</span> : <span className="estado" data-estado="parcial">{u.ultimo_ingreso ? 'Contraseña temporal' : 'Sin entrar'}</span>}</span>
          <span>{u.id !== yo && <button type="button" className="boton chico" aria-label={`Gestionar a ${u.nombre}`} onClick={() => setPersona(u)}>Gestionar</button>}</span></li>)}
      </ul>
      {nueva && <Ventana titulo="Agregar usuario" cerrar={cerrar}>{entrega ? <><div className="cuerpo"><ClaveTemporal {...entrega} /></div><footer><button type="button" className="boton primario" onClick={cerrar}>Listo</button></footer></> : <Formulario boton="Agregar" cerrar={cerrar} ocupado={accion.isPending} inicial={{ nombre: '', correo: '', rol: 'vendedor' }}
        campos={[{ n: 'nombre', e: 'Nombre', t: 'texto', max: 80 }, { n: 'correo', e: 'Correo para entrar', t: 'correo', max: 200 }, ROL]} guardar={(v) => accion.mutate({ ruta: base, cuerpo: v, listo: 'Usuario agregado' }, alEntregar(String(v.correo)))} />}</Ventana>}
      {persona && <Ventana titulo={persona.nombre} cerrar={cerrar}>{editar
        ? <Formulario boton="Guardar" cerrar={cerrar} ocupado={accion.isPending} inicial={{ nombre: persona.nombre, rol: persona.rol }} campos={[{ n: 'nombre', e: 'Nombre', t: 'texto', max: 80 }, ROL]} guardar={(v) => cambiar(persona, v, 'Usuario guardado')} />
        : <div className="cuerpo opciones">
          <button type="button" className="boton" onClick={() => setEditar(true)}>Cambiar nombre o permisos</button>
          {entrega ? <ClaveTemporal {...entrega} /> : <button type="button" className="boton" disabled={accion.isPending} onClick={() => accion.mutate({ ruta: `${base}/${persona.id}/temporal` }, alEntregar(persona.correo))}>Enviar contraseña temporal nueva</button>}
          <button type="button" className={persona.estado === 'activo' ? 'boton texto-peligro' : 'boton'} disabled={accion.isPending} onClick={() => cambiar(persona, { estado: persona.estado === 'activo' ? 'bloqueado' : 'activo' }, persona.estado === 'activo' ? 'Usuario bloqueado' : 'Usuario desbloqueado')}>{persona.estado === 'activo' ? 'Bloquear el acceso' : 'Desbloquear'}</button>
        </div>}</Ventana>}
    </section>
  );
}
export interface AccionBitacora { id: number; fecha: string; actor: string; accion: string; detalle: string }
export const ListaBitacora = ({ lista }: { lista: AccionBitacora[] }) => <ul className="lista">{lista.map((a) => <li key={a.id}><span className="crece"><b>{a.accion}</b><small>{a.actor}{a.detalle && `, ${a.detalle}`}</small></span><small>{cuando(a.fecha)}</small></li>)}</ul>;
