import { useState } from 'react';
import { HandCoins } from 'lucide-react';
import { Link } from 'react-router';
import { leToca } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { coincide, contar, usarNegocio } from '../contexto.ts';
import type { Pendiente } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { VerRecibo } from '../ui/documentos.tsx';
import { Abonar, Buscar, Vence } from '../ui/negocio.tsx';

export default function PorCobrar() {
  const { vende } = usarNegocio();
  const { data, error } = usar<Pendiente[]>('/cobranza');
  const [ver, setVer] = useState<'todos' | 'atrasados'>('todos');
  const [busca, setBusca] = useState('');
  const [abono, setAbono] = useState<{ id: number; nombre: string; saldo: number; toca: number } | null>(null);
  const [recibo, setRecibo] = useState(0);
  if (!data) return <Carga error={error} />;
  const suma = (l: Pendiente[], k: 'saldo' | 'vencido') => l.reduce((t, v) => t + v[k], 0);
  const personas = [...Map.groupBy(data, (v) => v.cliente_id).values()].map((l) => ({ id: l[0]!.cliente_id, nombre: l[0]!.cliente, telefono: l[0]!.telefono, saldo: suma(l, 'saldo'), vencido: suma(l, 'vencido'), proxima: l[0]!.proxima, siguiente: l[0]!.faltan[0]?.monto ?? 0, toca: leToca(l), facturas: l }));
  const lista = personas.filter((p) => (ver === 'todos' || p.vencido > 0) && coincide(`${p.nombre} ${p.telefono} ${p.facturas.map((v) => v.numero).join(' ')}`, busca)).sort((a, b) => b.vencido - a.vencido || (a.proxima ?? '').localeCompare(b.proxima ?? ''));
  return (
    <>
      <Encabezado titulo="Por cobrar" bajada="Quiénes compraron a crédito y todavía deben." />
      <div className="kpis">
        <div data-tono="heroe"><span className="rot">Le deben en total</span><span className="valor"><Dinero v={suma(data, 'saldo')} /></span><small>{data.length === 1 ? '1 factura' : `${data.length} facturas`}</small></div>
        <div data-tono="sale"><span className="rot">Atrasado</span><span className="valor"><Dinero v={suma(data, 'vencido')} /></span><small>{contar(personas.filter((p) => p.vencido).length, 'cliente')}</small></div>
        <div data-tono="entra"><span className="rot">Al día</span><span className="valor"><Dinero v={suma(data, 'saldo') - suma(data, 'vencido')} /></span><small>Todavía no vence</small></div>
      </div>
      {data.length > 0 && <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={setVer} opciones={[['todos', 'Todos'], ['atrasados', 'Atrasados']]} /><Buscar valor={busca} cambiar={setBusca} texto="Buscar cliente o factura" /></div>}
      <section className="panel tabla-panel">{lista.length === 0 ? <Vacio titulo={data.length ? 'Nadie coincide' : 'Nadie le debe'}>{data.length ? undefined : 'Aquí aparecen los clientes cuando les vende a crédito.'}</Vacio> : <table className="tabla">
        <thead><tr><th>Cliente</th><th>Facturas</th><th>Próximo pago</th><th className="num">Atrasado</th><th className="num">Debe</th><th><span className="oculto">Acciones</span></th></tr></thead>
        <tbody>{lista.map((p) => <tr key={p.id}><td><Link to={`/clientes/${p.id}`}>{p.nombre}</Link>{p.telefono && <small>{p.telefono}</small>}</td><td>{p.facturas.slice(0, 3).map((v, i) => <span key={v.id}>{i > 0 && ', '}<Link to={`/ventas/${v.id}`}>{v.numero}</Link></span>)}{p.facturas.length > 3 && ` y ${p.facturas.length - 3} más`}</td><td><Vence fecha={p.proxima} /><small><Dinero v={p.siguiente} /></small></td><td className="num" data-rot="Atrasado">{p.vencido ? <Dinero v={p.vencido} tono="negativo" /> : 'Nada'}</td><td className="num" data-rot="Debe"><Dinero v={p.saldo} /></td><td className="num">{vende && <button type="button" className="boton chico" aria-label={`Registrar abono de ${p.nombre}`} onClick={() => setAbono(p)}><HandCoins size={15} aria-hidden />Abono</button>}</td></tr>)}</tbody></table>}</section>
      {abono && <Abonar cliente_id={abono.id} cliente={abono.nombre} saldo={abono.saldo} toca={abono.toca} cerrar={() => setAbono(null)} listo={setRecibo} />}
      {recibo > 0 && <VerRecibo id={recibo} cerrar={() => setRecibo(0)} />}
    </>
  );
}
