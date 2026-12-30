import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { MIL } from '../../../shared/dinero.ts';
import { codigoDe } from '../../../shared/negocio.ts';
import { usar } from '../api.ts';
import { contar, usarNegocio } from '../contexto.ts';
import type { Categoria, Producto } from '../tipos.ts';
import { Acciones, Carga, Dinero, Encabezado, Vacio } from '../ui/base.tsx';
import { Borrar } from '../ui/borrar.tsx';
import { Volver } from '../ui/negocio.tsx';
import { EditorCategoria, Letras } from '../ui/producto.tsx';

export default function Categorias() {
  const { admin } = usarNegocio();
  const { data, error } = usar<Categoria[]>('/categorias');
  const productos = usar<Producto[]>('/productos').data ?? [];
  const [editar, setEditar] = useState<Categoria | 'nueva' | null>(null);
  const [borrar, setBorrar] = useState<Categoria | null>(null);
  const boton = admin && <button type="button" className="boton primario" onClick={() => setEditar('nueva')}><Plus size={17} aria-hidden />Categoría nueva</button>;
  return <>
    <Volver a="/productos">Productos</Volver>
    <Encabezado titulo="Categorías" bajada="Ordenan sus productos y les dan el código.">{boton}</Encabezado>
    {!data ? <Carga error={error} /> : data.length === 0 ? <section className="panel"><Vacio titulo="Cree su primera categoría" accion={boton}>Por ejemplo Bebidas: sus productos serán BEB-0001, BEB-0002 y así.</Vacio></section>
      : <div className="rejilla">{data.map((c) => {
        const valor = productos.filter((p) => p.categoria_id === c.id && p.activo && p.inventario).reduce((t, p) => t + Math.round(Math.max(p.existencia, 0) * p.costo / MIL), 0);
        return <section key={c.id} className="panel lista-tarjeta">
          <div className="producto-nombre"><Letras p={{ codigo: c.letras, categoria_id: c.id }} /><span><b><Link className="cubre sin-estilo" to={`/productos?categoria=${c.id}`}>{c.nombre}</Link></b><small>{contar(c.productos, 'producto')}</small></span></div>
          <dl className="cuenta"><div><dt>Próximo código</dt><dd>{codigoDe(c.letras, c.siguiente)}</dd></div><div><dt>Inventario al costo</dt><dd><Dinero v={valor} /></dd></div></dl>
          {admin && <Acciones nombre={c.nombre} editar={() => setEditar(c)} borrar={c.productos ? undefined : () => setBorrar(c)} />}
        </section>;
      })}</div>}
    {editar && <EditorCategoria categoria={editar === 'nueva' ? undefined : editar} cerrar={() => setEditar(null)} />}
    {borrar && <Borrar que={borrar.nombre} ruta={`/categorias/${borrar.id}`} listo="Categoría borrada" cerrar={() => setBorrar(null)}>No tiene productos. No se puede deshacer.</Borrar>}
  </>;
}
