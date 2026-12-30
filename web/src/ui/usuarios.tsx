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
export interface Invitacion { token: string; correo: string; enviado: boolean }
/** Quien crea la cuenta nunca pone ni conoce la contraseña: se entrega un enlace. */
export function EnlaceClave({ token, correo, enviado }: Invitacion) {
  const enlace = `${window.location.origin}/restablecer#${token}`;
  return <div className="nota-ok"><p>{enviado ? `Le enviamos a ${correo} un correo para que ponga su contraseña. También puede pasarle este enlace.` : `Envíele este enlace a ${correo} para que ponga su contraseña.`} Sirve una vez y vence en 24 horas.</p><div className="copiar"><code>{enlace}</code><button type="button" className="icono" aria-label="Copiar enlace" onClick={() => navigator.clipboard.writeText(enlace).then(() => avisar('Copiado'), () => avisar('No se pudo copiar.', 'error'))}><Copy size={17} /></button></div></div>;
}

export function Usuarios({ lista, base, yo }: { lista: Persona[]; /** Dirección de la API, sin la barra final. */ base: string; yo?: number }) {
  const accion = usarAccion();
  const [nueva, setNueva] = useState(false);
  const [persona, setPersona] = useState<Persona | null>(null);
  const [editar, setEditar] = useState(false);
  const [enlace, setEnlace] = useState<Invitacion | null>(null);
  const cerrar = () => { setNueva(false); setPersona(null); setEditar(false); setEnlace(null); };
  const cambiar = (u: Persona, cuerpo: object, listo: string) => accion.mutate({ ruta: `${base}/${u.id}`, metodo: 'PUT', cuerpo, listo }, { onSuccess: cerrar });
  const invitado = (correo: string) => ({ onSuccess: (r: Record<string, unknown>) => setEnlace({ token: String(r.token), enviado: Boolean(r.enviado), correo }) });
  return (
    <section className="panel"><div className="panel-alto"><h2>Usuarios</h2><button type="button" className="boton chico" onClick={() => setNueva(true)}><Plus size={15} aria-hidden />Agregar usuario</button></div>
      <ul className="personas gente">
        <li className="personas-cab" aria-hidden><span>Persona</span><span>Tipo</span><span>Último ingreso</span><span>Estado</span><span /></li>
        {lista.map((u) => <li key={u.id}><span><b>{u.nombre}</b><small>{u.correo}</small></span><span>{ROLES[u.rol]}</span><span data-rot="Último ingreso">{cuando(u.ultimo_ingreso)}</span>
          <span>{u.estado === 'bloqueado' ? <span className="estado" data-estado="excedido">Bloqueado</span> : u.con_clave ? <span className="estado" data-estado="hecho">Activo</span> : <span className="estado" data-estado="parcial">Sin entrar</span>}</span>
          <span>{u.id !== yo && <button type="button" className="boton chico" aria-label={`Gestionar a ${u.nombre}`} onClick={() => setPersona(u)}>Gestionar</button>}</span></li>)}
      </ul>
      {nueva && <Ventana titulo="Agregar usuario" cerrar={cerrar}>{enlace ? <><div className="cuerpo"><EnlaceClave {...enlace} /></div><footer><button type="button" className="boton primario" onClick={cerrar}>Listo</button></footer></> : <Formulario boton="Agregar" cerrar={cerrar} ocupado={accion.isPending} inicial={{ nombre: '', correo: '', rol: 'vendedor' }}
        campos={[{ n: 'nombre', e: 'Nombre', t: 'texto', max: 80 }, { n: 'correo', e: 'Correo para entrar', t: 'correo', max: 200 }, ROL]} guardar={(v) => accion.mutate({ ruta: base, cuerpo: v, listo: 'Usuario agregado' }, invitado(String(v.correo)))} />}</Ventana>}
      {persona && <Ventana titulo={persona.nombre} cerrar={cerrar}>{editar
        ? <Formulario boton="Guardar" cerrar={cerrar} ocupado={accion.isPending} inicial={{ nombre: persona.nombre, rol: persona.rol }} campos={[{ n: 'nombre', e: 'Nombre', t: 'texto', max: 80 }, ROL]} guardar={(v) => cambiar(persona, v, 'Usuario guardado')} />
        : <div className="cuerpo opciones">
          <button type="button" className="boton" onClick={() => setEditar(true)}>Cambiar nombre o permisos</button>
          {enlace ? <EnlaceClave {...enlace} /> : <button type="button" className="boton" disabled={accion.isPending} onClick={() => accion.mutate({ ruta: `${base}/${persona.id}/enlace` }, invitado(persona.correo))}>{persona.con_clave ? 'Enlace para cambiar la contraseña' : 'Enlace para poner la contraseña'}</button>}
          <button type="button" className={persona.estado === 'activo' ? 'boton texto-peligro' : 'boton'} disabled={accion.isPending} onClick={() => cambiar(persona, { estado: persona.estado === 'activo' ? 'bloqueado' : 'activo' }, persona.estado === 'activo' ? 'Usuario bloqueado' : 'Usuario desbloqueado')}>{persona.estado === 'activo' ? 'Bloquear el acceso' : 'Desbloquear'}</button>
        </div>}</Ventana>}
    </section>
  );
}
export interface AccionBitacora { id: number; fecha: string; actor: string; accion: string; detalle: string }
export const ListaBitacora = ({ lista }: { lista: AccionBitacora[] }) => <ul className="lista">{lista.map((a) => <li key={a.id}><span className="crece"><b>{a.accion}</b><small>{a.actor}{a.detalle && `, ${a.detalle}`}</small></span><small>{cuando(a.fecha)}</small></li>)}</ul>;
