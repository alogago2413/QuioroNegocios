import { useState } from 'react';
import { FileSpreadsheet, Plus, Tags } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { conUnidad, formatoCantidad, MIL } from '../../../shared/dinero.ts';
import { gananciaDe } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { coincide, contar, usarNegocio } from '../contexto.ts';
import type { Producto } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Pestanas, Vacio } from '../ui/base.tsx';
import { Buscar } from '../ui/negocio.tsx';
import { Letras, porcentaje } from '../ui/producto.tsx';
import { FiltroCategorias } from '../ui/catalogo.tsx';

const Existencia = ({ p }: { p: Producto }) => (!p.inventario ? <span className="suave">No se cuenta</span> : p.existencia <= 0 ? <span className="estado" data-estado="excedido">{p.existencia < 0 ? formatoCantidad(p.existencia) : 'Agotado'}</span> : p.existencia <= p.minimo ? <span className="estado" data-estado="parcial">{conUnidad(p.existencia, p.unidad)}, pocas</span> : <>{conUnidad(p.existencia, p.unidad)}</>);
type Orden = 'nombre' | 'codigo' | 'existencia' | 'precio' | 'ganancia';
export default function Productos() {
  const { empresa, admin, veCostos } = usarNegocio();
  const { data, error } = usar<Producto[]>('/productos');
  const [url, setUrl] = useSearchParams();
  const ver = url.get('ver') === 'bajos' ? 'bajos' : url.get('ver') === 'inactivos' ? 'inactivos' : 'activos';
  const categoria = Number(url.get('categoria')) || 0;
  const filtrar = (k: string, v: string) => setUrl((u) => { if (v) u.set(k, v); else u.delete(k); return u; }, { replace: true });
  const [busca, setBusca] = useState('');
  const [orden, setOrden] = useState<Orden>('nombre');
  if (!data) return <Carga error={error} />;
  const activos = data.filter((p) => p.activo), contados = activos.filter((p) => p.inventario);
  const bajos = contados.filter((p) => p.existencia <= p.minimo);
  const costo = contados.reduce((t, p) => t + Math.round(Math.max(p.existencia, 0) * p.costo / MIL), 0), venta = contados.reduce((t, p) => t + Math.round(Math.max(p.existencia, 0) * p.precio / MIL), 0);
  const gana = (p: Producto) => gananciaDe(p.costo, p.precio, empresa.cobra_iva ? p.tasa : 0);
  const grupo = { activos, bajos, inactivos: data.filter((p) => !p.activo) }[ver];
  const lista = grupo.filter((p) => (!categoria || p.categoria_id === categoria) && coincide(`${p.nombre} ${p.codigo} ${p.barras} ${p.categoria}`, busca)).sort({
    nombre: () => 0, // así vienen del servidor
    codigo: (a: Producto, b: Producto) => a.codigo.localeCompare(b.codigo), precio: (a: Producto, b: Producto) => b.precio - a.precio,
    existencia: (a: Producto, b: Producto) => (a.inventario ? a.existencia : Infinity) - (b.inventario ? b.existencia : Infinity) || 0, ganancia: (a: Producto, b: Producto) => (gana(a) ?? Infinity) - (gana(b) ?? Infinity) || 0,
  }[orden]);
  const boton = admin && <Link className="boton primario" to="/productos/nuevo"><Plus size={17} aria-hidden />Producto nuevo</Link>;
  const subir = admin && <Link className="boton" to="/productos/subir"><FileSpreadsheet size={16} aria-hidden />Subir de Excel</Link>;
  return (
    <>
      <Encabezado titulo="Productos">{veCostos && <Link className="boton" to="/categorias"><Tags size={16} aria-hidden />Categorías</Link>}{subir}{boton}</Encabezado>
      {data.length === 0 ? <section className="panel"><Vacio titulo="Todavía no hay productos" accion={boton}>Agregue lo que vende, con su costo, su precio y cuánto tiene.</Vacio></section> : <>
        <div className="kpis">
          <div data-tono="heroe"><span className="rot">Productos activos</span><span className="valor">{activos.length}</span><small>{contados.length} con inventario</small></div>
          {veCostos && <div data-tono="info"><span className="rot">Inventario al costo</span><span className="valor"><Dinero v={costo} /></span><small>Lo que tiene invertido</small></div>}
          {veCostos && <div data-tono="entra"><span className="rot">Si lo vende todo</span><span className="valor"><Dinero v={venta} /></span><small>Al precio final</small></div>}
          <div data-tono="sale"><span className="rot">Por acabarse</span><span className="valor">{bajos.length}</span><small>{contar(bajos.filter((p) => p.existencia <= 0).length, 'agotado')}</small></div>
        </div>
        <FiltroCategorias productos={grupo} valor={categoria} cambiar={(c) => filtrar('categoria', c ? String(c) : '')} />
        <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={(v) => filtrar('ver', v === 'activos' ? '' : v)} opciones={[['activos', 'Activos'], ['bajos', 'Por acabarse'], ['inactivos', 'Inactivos']]} />
          <div className="filtros"><select aria-label="Ordenar por" value={orden} onChange={(e) => setOrden(e.target.value as Orden)}><option value="nombre">Por nombre</option><option value="codigo">Por código</option><option value="existencia">Menos existencia</option><option value="precio">Mayor precio</option>{veCostos && <option value="ganancia">Menor ganancia</option>}</select><Buscar valor={busca} cambiar={setBusca} texto="Buscar nombre o código" /></div></div>
        <section className="panel tabla-panel">{lista.length === 0 ? <Vacio titulo="Ningún producto coincide" /> : <table className="tabla">
          <thead><tr><th>Producto</th><th>Categoría</th><th>Existencia</th>{veCostos && <th className="num">Costo</th>}{veCostos && <th className="num">Ganancia</th>}<th className="num">Precio</th></tr></thead>
          <tbody>{lista.map((p) => { const g = veCostos ? gana(p) : null; return <tr key={p.id}><td><span className="producto-nombre"><Letras p={p} /><span><Link to={`/productos/${p.id}`}>{p.nombre}</Link><small>{p.codigo}</small></span></span></td><td>{p.categoria}</td><td data-rot={p.inventario ? 'Hay' : undefined}><Existencia p={p} /></td>
            {veCostos && <td className="num" data-rot="Costo">{p.costo ? <Dinero v={p.costo} /> : <span className="suave">Sin costo</span>}</td>}{veCostos && <td className="num" data-rot={g === null ? undefined : 'Ganancia'}>{g !== null && <span className={g < 0 ? 'negativo' : 'positivo'}>{porcentaje(g)}</span>}</td>}
            <td className="num" data-rot="Precio"><Dinero v={p.precio} />{Boolean(empresa.cobra_iva) && !p.tasa && <small>Sin IVA</small>}</td></tr>; })}</tbody></table>}</section></>}
    </>
  );
}
