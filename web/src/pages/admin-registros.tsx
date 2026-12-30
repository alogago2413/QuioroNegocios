import { useState } from 'react';
import { usar } from '../api.ts';
import { coincide, cuando } from '../contexto.ts';
import { Carga, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { ListaBitacora, type AccionBitacora } from '../ui/usuarios.tsx';

interface Acceso { id: number; correo: string; nombre: string | null; empresa: string | null; fecha: string; resultado: 'entro' | 'clave' | 'bloqueado' | 'suspendida' | 'vencida'; ip: string; lugar: string; equipo: string }
const RESULTADO = { entro: 'Entró', clave: 'Datos incorrectos', bloqueado: 'Bloqueado', suspendida: 'Suspendida', vencida: 'Temporal vencida' } as const;

/** Quién intentó entrar, cuándo y desde dónde. */
export function Accesos() {
  const { data, error } = usar<Acceso[]>('/admin/accesos');
  const [ver, setVer] = useState<'todos' | 'entro' | 'fallidos'>('todos');
  const [busca, setBusca] = useState('');
  if (!data) return <Carga error={error} />;
  const lista = data.filter((a) => (ver === 'todos' || (ver === 'entro') === (a.resultado === 'entro')) && coincide([a.nombre, a.empresa, a.correo, a.ip, a.lugar, a.equipo].join(' '), busca));
  return (
    <>
      <Encabezado titulo="Accesos" bajada="Desde dónde se entra al sistema. El lugar se calcula con la IP: es aproximado y puede fallar con datos móviles o VPN." />
      <section className="panel">
        <div className="panel-alto"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={setVer} opciones={[['todos', 'Todos'], ['entro', 'Entraron'], ['fallidos', 'No entraron']]} /><input type="search" className="buscar-persona" aria-label="Buscar persona, empresa, IP o lugar" placeholder="Buscar persona o empresa" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        {lista.length === 0 ? <Vacio titulo={data.length ? 'Ningún acceso coincide' : 'Todavía no hay accesos registrados'} /> : <ul className="personas accesos">
          <li className="personas-cab" aria-hidden><span>Persona</span><span>Fecha</span><span>Lugar e IP</span><span>Resultado</span><span>Equipo</span></li>
          {lista.map((a) => <li key={a.id}><span><b>{a.nombre ?? 'Sin cuenta'}</b><small>{[a.empresa, a.correo].filter(Boolean).join(', ')}</small></span><span>{cuando(a.fecha)}</span><span>{a.lugar || 'Lugar desconocido'}<small>{a.ip}</small></span><span><span className="estado" data-estado={a.resultado === 'entro' ? 'hecho' : 'excedido'}>{RESULTADO[a.resultado]}</span></span><span>{a.equipo}</span></li>)}
        </ul>}
        <small>Se muestran los 500 más recientes.</small>
      </section>
    </>
  );
}
export function Bitacora() {
  const { data, error } = usar<AccionBitacora[]>('/admin/bitacora');
  if (!data) return <Carga error={error} />;
  return <><Encabezado titulo="Bitácora" bajada="Lo que se ha hecho en la administración, de lo más reciente a lo más viejo." /><section className="panel">{data.length === 0 ? <Vacio titulo="Todavía no hay acciones" /> : <ListaBitacora lista={data} />}</section></>;
}
