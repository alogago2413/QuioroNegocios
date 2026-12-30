import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { consultas, pedir } from '../api.ts';
import { Logo } from '../marco.tsx';
import type { Estado } from '../tipos.ts';
import { Formulario, type Campo, type Valores } from '../ui/base.tsx';
import { MOTIVO, salir } from '../ui/inactividad.tsx';

type Modo = 'entrar' | 'inicial' | 'restablecer' | 'olvido' | 'estrenar';
const CORREO: Campo = { n: 'correo', e: 'Correo', t: 'correo', auto: 'username', max: 200 };
const USUARIO: Campo = { n: 'usuario', e: 'Usuario', t: 'texto', auto: 'username', max: 200 };
const NUEVA: Campo = { n: 'clave', e: 'Contraseña', t: 'clave', auto: 'new-password' };
export const CONFIRMAR: Campo = { n: 'confirmar', e: 'Confirmar contraseña', t: 'clave', auto: 'new-password', igualA: 'clave' };
const TEXTOS: Record<Modo, { titulo: string; bajada: string; boton: string; campos: Campo[] }> = {
  entrar: { titulo: 'Entrar', bajada: 'Use el usuario que le llegó por correo.', boton: 'Entrar', campos: [USUARIO, { n: 'clave', e: 'Contraseña', t: 'clave', auto: 'current-password' }] },
  inicial: { titulo: 'Configurar el sistema', bajada: 'Esta primera cuenta será la del superadministrador, que crea las empresas.', boton: 'Crear superadministrador', campos: [{ n: 'codigo', e: 'Código inicial', t: 'texto', ayuda: 'Aparece en la ventana donde inició el servidor.' }, { n: 'nombre', e: 'Nombre', t: 'texto', max: 80, auto: 'name' }, CORREO, NUEVA, CONFIRMAR] },
  restablecer: { titulo: 'Ponga su contraseña', bajada: 'El enlace sirve una sola vez.', boton: 'Guardar contraseña', campos: [{ ...NUEVA, e: 'Contraseña nueva' }, CONFIRMAR] },
  estrenar: { titulo: 'Ponga su contraseña', bajada: 'Entró con una contraseña temporal. Escoja la suya para continuar.', boton: 'Guardar y entrar', campos: [{ ...NUEVA, e: 'Contraseña nueva' }, CONFIRMAR] },
  olvido: { titulo: '¿Olvidó su contraseña?', bajada: 'Escriba su usuario o su correo. Le enviaremos un enlace al correo registrado para poner una nueva.', boton: 'Enviar enlace', campos: [{ ...USUARIO, e: 'Usuario o correo' }] },
};

export function Acceso({ estado }: { estado: Estado }) {
  const { pathname, hash } = useLocation();
  const navegar = useNavigate();
  const secreto = hash.slice(1); // va después del #, así nunca llega a los registros del servidor
  const [modo, setModo] = useState<Modo>(estado.falta_superadmin ? 'inicial' : pathname === '/restablecer' && secreto ? 'restablecer' : estado.usuario?.temporal ? 'estrenar' : 'entrar');
  const [mensaje, setMensaje] = useState(() => (sessionStorage.getItem(MOTIVO) ? 'La sesión se cerró porque pasó un rato sin usarse. Entre de nuevo para continuar.' : ''));
  useEffect(() => { sessionStorage.removeItem(MOTIVO); document.title = 'Caudal Negocios'; }, []);
  const enviar = useMutation({
    mutationFn: (v: Valores) => pedir<{ mensaje?: string }>(`/acceso/${modo}`, 'POST', modo === 'restablecer' ? { ...v, token: secreto } : v),
    onSuccess: (r) => {
      if (modo === 'olvido' || modo === 'restablecer') { setMensaje(r.mensaje ?? 'Contraseña guardada. Ya puede entrar.'); setModo('entrar'); navegar('/', { replace: true }); return; }
      consultas.clear();
      window.location.replace('/');
    },
  });
  const cambiar = (m: Modo) => { enviar.reset(); setMensaje(''); setModo(m); };
  const t = TEXTOS[modo];
  return (
    <main className="acceso">
      <section className="acceso-arte" aria-hidden>
        <Logo />
        <p>Todo su negocio, claro y en un solo lugar.</p>
        <svg viewBox="0 0 600 200" preserveAspectRatio="none"><path className="guia" d="M0 200H600M0 130H600M0 60H600" /><path d="M0 160C60 160 70 110 130 118S220 160 280 120S360 70 420 78" /><path className="prevista" d="M420 78C480 86 520 30 600 24" /></svg>
      </section>
      <section className="acceso-forma">
        <div>
          <h1>{t.titulo}</h1><p>{t.bajada}</p>
          {mensaje && <p className="nota-ok" role="status">{mensaje}</p>}
          {enviar.error && <p className="nota-error" role="alert">{enviar.error.message}</p>}
          {estado.usuario && !estado.usuario.temporal && mensaje ? <a className="boton primario" href="/">Continuar</a> : <>
            <Formulario key={modo} campos={t.campos} inicial={{ codigo: secreto, nombre: '', usuario: '', correo: '', clave: '', confirmar: '' }} boton={t.boton} ocupado={enviar.isPending}
              guardar={(v) => { setMensaje(''); enviar.mutate(Object.fromEntries(t.campos.map((c) => [c.n, v[c.n]]))); }} />
            {modo === 'entrar' && <p className="cambio"><button type="button" className="enlace" onClick={() => cambiar('olvido')}>¿Olvidó su contraseña?</button></p>}
            {modo === 'olvido' && <p className="cambio">¿Ya la recordó? <button type="button" className="enlace" onClick={() => cambiar('entrar')}>Entrar</button></p>}
            {modo === 'estrenar' && <p className="cambio"><button type="button" className="enlace" onClick={() => salir()}>Salir</button></p>}
            {modo === 'entrar' && <small className="cambio">Las cuentas las crea el administrador de su empresa.</small>}
          </>}
        </div>
      </section>
    </main>
  );
}
