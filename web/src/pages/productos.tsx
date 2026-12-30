import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { conUnidad, formatoCantidad, MIL } from '../../../shared/dinero.ts';
import { usar } from '../api.ts';
import { coincide, contar, usarNegocio } from '../contexto.ts';
import type { Producto } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { Buscar, EditorProducto } from '../ui/negocio.tsx';

export const Existencia = ({ p }: { p: Producto }) => (!p.inventario ? <span className="suave">No se cuenta</span> : p.existencia <= 0 ? <span className="estado" data-estado="excedido">{p.existencia < 0 ? formatoCantidad(p.existencia) : 'Agotado'}</span> : p.existencia <= p.minimo ? <span className="estado" data-estado="parcial">{conUnidad(p.existencia, p.unidad)}, pocas</span> : <>{conUnidad(p.existencia, p.unidad)}</>);
export default function Productos() {
  const { admin, veCostos } = usarNegocio();
  const { data, error } = usar<Producto[]>('/productos');
  const [url, setUrl] = useSearchParams();
  const ver = url.get('ver') === 'bajos' ? 'bajos' : url.get('ver') === 'inactivos' ? 'inactivos' : 'activos';
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');
  const [nuevo, setNuevo] = useState(false);
  if (!data) return <Carga error={error} />;
  const activos = data.filter((p) => p.activo), contados = activos.filter((p) => p.inventario);
  const bajos = contados.filter((p) => p.existencia <= p.minimo);
  const valor = (k: 'costo' | 'precio') => contados.reduce((t, p) => t + Math.round(Math.max(p.existencia, 0) * p[k] / MIL), 0);
  const categorias = [...new Set(data.map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const lista = { activos, bajos, inactivos: data.filter((p) => !p.activo) }[ver].filter((p) => (!categoria || p.categoria === categoria) && coincide(`${p.nombre} ${p.codigo} ${p.categoria}`, busca));
  const boton = admin && <button type="button" className="boton primario" onClick={() => setNuevo(true)}><Plus size={17} aria-hidden />Producto nuevo</button>;
  return (
    <>
      <Encabezado titulo="Productos">{boton}</Encabezado>
      {data.length > 0 && <>
        <div className="kpis">
          <div data-tono="heroe"><span className="rot">Productos activos</span><span className="valor">{activos.length}</span><small>{contados.length} con inventario</small></div>
          {veCostos && <div data-tono="info"><span className="rot">Inventario al costo</span><span className="valor"><Dinero v={valor('costo')} /></span><small>Vendido serían <Dinero v={valor('precio')} /></small></div>}
          <div data-tono="sale"><span className="rot">Por acabarse</span><span className="valor">{bajos.length}</span><small>{contar(bajos.filter((p) => p.existencia <= 0).length, 'agotado')}</small></div>
        </div>
        <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={(v) => setUrl(v === 'activos' ? {} : { ver: v }, { replace: true })} opciones={[['activos', 'Activos'], ['bajos', 'Por acabarse'], ['inactivos', 'Inactivos']]} />
          <div className="filtros">{categorias.length > 0 && <select aria-label="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)}><option value="">Todas las categorías</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select>}<Buscar valor={busca} cambiar={setBusca} texto="Buscar nombre o código" /></div></div></>}
      <section className="panel tabla-panel">{lista.length === 0 ? <Vacio titulo={data.length ? 'Ningún producto coincide' : 'Todavía no hay productos'} accion={data.length ? undefined : boton}>{data.length ? undefined : 'Agregue lo que vende, con su precio y cuánto tiene.'}</Vacio> : <table className="tabla">
        <thead><tr><th>Producto</th><th>Categoría</th><th>Existencia</th>{veCostos && <th className="num">Costo</th>}<th className="num">Precio</th></tr></thead>
        <tbody>{lista.map((p) => <tr key={p.id}><td><Link to={`/productos/${p.id}`}>{p.nombre}</Link>{p.codigo && <small>{p.codigo}</small>}</td><td>{p.categoria}</td><td data-rot={p.inventario ? 'Hay' : undefined}><Existencia p={p} /></td>{veCostos && <td className="num" data-rot="Costo">{p.costo ? <Dinero v={p.costo} /> : 'Sin costo'}</td>}<td className="num" data-rot="Precio"><Dinero v={p.precio} /></td></tr>)}</tbody></table>}</section>
      {nuevo && <EditorProducto cerrar={() => setNuevo(false)} />}
    </>
  );
}
