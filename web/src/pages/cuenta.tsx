import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { ROLES, type Rol } from '../../../shared/negocio.ts';
import { usarAccion } from '../api.ts';
import type { Usuario } from '../tipos.ts';
import { Encabezado, Formulario, Pestanas } from '../ui/base.tsx';
import { salir } from '../ui/inactividad.tsx';
import { CONFIRMAR } from './acceso.tsx';

type Tema = 'auto' | 'claro' | 'oscuro';
const CLAVE = 'negocios-tema';
function Apariencia() {
  const [tema, setTema] = useState<Tema>((localStorage.getItem(CLAVE) as Tema | null) ?? 'auto');
  const cambiar = (t: Tema) => {
    setTema(t);
    if (t === 'auto') { localStorage.removeItem(CLAVE); delete document.documentElement.dataset.tema; } else { localStorage.setItem(CLAVE, t); document.documentElement.dataset.tema = t; }
  };
  return <section className="panel"><h2>Apariencia</h2><p className="suave">Automático sigue los colores de su equipo.</p><Pestanas etiqueta="Tema" valor={tema} cambiar={cambiar} opciones={[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']]} /></section>;
}
export default function Cuenta({ usuario }: { usuario: Usuario }) {
  const accion = usarAccion();
  const [n, setN] = useState(0); // al cambiarla, el formulario vuelve a quedar vacío
  return (
    <>
      <Encabezado titulo="Mi cuenta" bajada={`${usuario.usuario || usuario.correo}, ${usuario.rol === 'superadmin' ? 'Superadministrador' : ROLES[usuario.rol as Rol]}`}><button type="button" className="boton texto-peligro" onClick={() => salir()}><LogOut size={16} aria-hidden />Salir</button></Encabezado>
      <div className="dos iguales"><div className="pila">
        <section className="panel"><h2>Nombre</h2><Formulario key={usuario.nombre} boton="Guardar" ocupado={accion.isPending} inicial={{ nombre: usuario.nombre }} campos={[{ n: 'nombre', e: 'Nombre', t: 'texto', max: 80, ayuda: 'Aparece en las facturas y recibos que usted hace.' }]} guardar={(v) => accion.mutate({ ruta: '/acceso/perfil', metodo: 'PUT', cuerpo: v, listo: 'Nombre guardado' })} /></section>
        <Apariencia /></div>
        <section className="panel"><h2>Cambiar contraseña</h2><Formulario key={n} boton="Cambiar contraseña" ocupado={accion.isPending} inicial={{ actual: '', clave: '', confirmar: '' }}
          campos={[{ n: 'actual', e: 'Contraseña actual', t: 'clave', auto: 'current-password' }, { n: 'clave', e: 'Contraseña nueva', t: 'clave', auto: 'new-password', ayuda: 'Se cerrarán sus otras sesiones.' }, CONFIRMAR]}
          guardar={(v) => accion.mutate({ ruta: '/acceso/clave', metodo: 'PUT', cuerpo: v, listo: 'Contraseña cambiada' }, { onSuccess: () => setN(n + 1) })} /></section>
      </div>
    </>
  );
}
