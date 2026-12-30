// Crear y editar productos y categorías. Lo usan la página del producto, Facturar y Compras.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { codigoDe, gananciaDe, letrasDe, nombreTasa, precioPara, precioSinIva, TASAS, UNIDADES } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { usarNegocio } from '../contexto.ts';
import type { Categoria, Producto } from '../tipos.ts';
import { CampoMonto, CampoSugerido, Dinero, Formulario, Ventana } from './base.tsx';

/** Cada categoría conserva su color en todo el sistema. */
export const colorDe = (categoria_id: number) => categoria_id % 7 + 1;
export const Letras = ({ p }: { p: { codigo: string; categoria_id: number } }) => <span className="ficha letras" data-color={colorDe(p.categoria_id)} aria-hidden>{p.codigo.split('-')[0]}</span>;
export const porcentaje = (n: number) => `${String(n).replace('.', ',').replace('-', '−')} %`;

export function EditorCategoria({ categoria, cerrar, listo }: { categoria?: Categoria; cerrar: () => void; listo?: (id: number) => void }) {
  const accion = usarAccion();
  const usadas = (usar<Categoria[]>('/categorias').data ?? []).filter((c) => c.id !== categoria?.id).map((c) => c.letras);
  const fija = Boolean(categoria && categoria.siguiente > 1);
  const letras = (v: Record<string, unknown>) => String(v.letras || '').trim().toUpperCase() || categoria?.letras || letrasDe(String(v.nombre), usadas);
  return <Ventana titulo={categoria ? 'Editar categoría' : 'Categoría nueva'} cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Guardar" inicial={{ nombre: categoria?.nombre ?? '', letras: categoria?.letras ?? '' }}
    campos={[{ n: 'nombre', e: 'Nombre', t: 'texto', max: 60 }, { n: 'letras', e: 'Letras del código', t: 'texto', max: 5, opcional: true, si: () => !fija, ayuda: 'De 2 a 5. En blanco, el sistema las escoge según el nombre.' }]}
    extra={(v) => (String(v.nombre).trim() ? <p className="nota-info">{fija ? 'El próximo producto será' : 'Sus productos serán'} <b>{codigoDe(letras(v), categoria?.siguiente ?? 1)}</b>{!fija && <>, <b>{codigoDe(letras(v), (categoria?.siguiente ?? 1) + 1)}</b> y así</>}.</p> : null)}
    guardar={(v) => accion.mutate({ ruta: categoria ? `/categorias/${categoria.id}` : '/categorias', metodo: categoria ? 'PUT' : 'POST', cuerpo: v, listo: 'Categoría guardada' }, { onSuccess: (r) => { cerrar(); listo?.(Number(r.id)); } })} /></Ventana>;
}

/** Del costo al precio que paga el cliente. */
export function Desglose({ costo, precio, tasa }: { costo: number; precio: number; tasa: number }) {
  const { empresa } = usarNegocio();
  const t = empresa.cobra_iva ? tasa : 0;
  const neto = precioSinIva(precio, t), g = gananciaDe(costo, precio, t);
  return <dl className="totales">
    <div><dt>Costo</dt><dd>{costo ? <Dinero v={costo} /> : 'Sin costo'}</dd></div>
    {g !== null && <div><dt>{g < 0 ? 'Pérdida' : 'Ganancia'} <small>{porcentaje(g)}</small></dt><dd><Dinero v={neto - costo} tono="auto" /></dd></div>}
    {Boolean(empresa.cobra_iva) && <><div><dt>Precio sin IVA</dt><dd><Dinero v={neto} /></dd></div><div><dt>{t ? `IVA ${nombreTasa(t)}` : 'IVA'}</dt><dd>{t ? <Dinero v={precio - neto} /> : 'No lleva'}</dd></div></>}
    <div className="total"><dt>Precio final</dt><dd><Dinero v={precio} /></dd></div>
  </dl>;
}

export function FormaProducto({ producto, nombre = '', cancelar, listo }: { producto?: Producto; nombre?: string; cancelar: () => void; listo: (id: number) => void }) {
  const { empresa } = usarNegocio();
  const accion = usarAccion();
  const categorias = usar<Categoria[]>('/categorias').data ?? [];
  const [v, setV] = useState(() => (producto
    ? { nombre: producto.nombre, categoria_id: producto.categoria_id, barras: producto.barras, unidad: producto.unidad, precio: producto.precio, costo: producto.costo, tasa: producto.tasa, inventario: Boolean(producto.inventario), minimo: producto.minimo, nota: producto.nota, activo: Boolean(producto.activo), inicial: 0 }
    : { nombre, categoria_id: 0, barras: '', unidad: 'unidad', precio: 0, costo: 0, tasa: 1300, inventario: true, minimo: 0, nota: '', activo: true, inicial: 0 }));
  const [nueva, setNueva] = useState(false);
  const poner = (x: Partial<typeof v>) => setV((a) => ({ ...a, ...x }));
  const tasa = empresa.cobra_iva ? v.tasa : 0;
  const categoria = categorias.find((c) => c.id === v.categoria_id);
  const cambia = producto && categoria && producto.categoria_id !== categoria.id;
  const codigo = producto && !cambia ? producto.codigo : categoria ? codigoDe(categoria.letras, categoria.siguiente) : '';
  const ganancia = gananciaDe(v.costo, v.precio, tasa);
  const guardar = () => {
    const { inicial, ...datos } = v;
    accion.mutate({ ruta: producto ? `/productos/${producto.id}` : '/productos', metodo: producto ? 'PUT' : 'POST', cuerpo: producto ? datos : { ...datos, inicial: v.inventario ? inicial : 0 }, listo: producto ? 'Producto guardado' : 'Producto creado' }, { onSuccess: (r) => listo(producto?.id ?? Number(r.id)) });
  };
  return <div className="forma-caja">
    <form className="forma-producto" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
      <div className="pila">
        <section className="panel"><h2>Qué es</h2><div className="campos">
          <div className="campo"><label htmlFor="p-nombre">Nombre</label><input id="p-nombre" type="text" required maxLength={120} autoComplete="off" value={v.nombre} onChange={(e) => poner({ nombre: e.target.value })} /></div>
          <div className="campo" data-media><label htmlFor="p-categoria">Categoría</label><div className="fila-campo"><select id="p-categoria" required value={categoria?.id ?? ''} onChange={(e) => poner({ categoria_id: Number(e.target.value) })}><option value="" disabled>{categorias.length ? 'Escoja una' : 'Cree la primera'}</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select><button type="button" className="boton" onClick={() => setNueva(true)} aria-label="Categoría nueva" title="Categoría nueva"><Plus size={17} aria-hidden /></button></div></div>
          <div className="campo" data-media><span className="rotulo">Código</span><output className="codigo" data-vacio={!codigo || undefined} htmlFor="p-categoria">{codigo || 'Según la categoría'}</output>{cambia && <small>Cambia porque pasa a otra categoría.</small>}</div>
          <div className="campo" data-media><label htmlFor="p-barras">Código de barras<i> (opcional)</i></label><input id="p-barras" type="text" maxLength={60} autoComplete="off" value={v.barras} onChange={(e) => poner({ barras: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); /* el lector termina con Enter: no debe guardar a medias */ }} /></div>
          <div className="campo" data-media><label htmlFor="p-unidad">Se vende por</label><CampoSugerido id="p-unidad" required maxLength={20} valor={v.unidad} sugerencias={UNIDADES} cambiar={(unidad) => poner({ unidad })} /></div>
        </div></section>
        <section className="panel"><h2>Costo y precio</h2><div className="campos">
          {Boolean(empresa.cobra_iva) && <>
            <label className="interruptor" data-media><input type="checkbox" checked={v.tasa > 0} onChange={(e) => poner({ tasa: e.target.checked ? producto?.tasa || 1300 : 0 })} /><span><b>Calcular IVA</b><small>Apáguelo si este producto no lleva.</small></span></label>
            {v.tasa > 0 && <div className="campo" data-media><label htmlFor="p-tasa">Tarifa de IVA</label><select id="p-tasa" value={v.tasa} onChange={(e) => poner({ tasa: Number(e.target.value) })}>{TASAS.filter(Boolean).map((t) => <option key={t} value={t}>{nombreTasa(t)}</option>)}</select></div>}
          </>}
          <div className="campo"><label htmlFor="p-costo">Costo{tasa > 0 && ', sin IVA'}<i> (opcional)</i></label><CampoMonto id="p-costo" valor={v.costo} cambiar={(costo) => poner({ costo })} /><small>Lo que a usted le cuesta. Después se actualiza solo con cada compra.</small></div>
          <div className="campo" data-media><label htmlFor="p-ganancia">Ganancia, en %</label>{v.costo > 0 ? <CampoMonto id="p-ganancia" tipo="cantidad" valor={Math.round((ganancia ?? 0) * 1000)} cambiar={(g) => poner({ precio: precioPara(v.costo, g / 1000, tasa) })} /> : <input id="p-ganancia" type="text" disabled placeholder="Escriba el costo" />}</div>
          <div className="campo" data-media><label htmlFor="p-precio">Precio final{tasa > 0 && ', con IVA'}</label><CampoMonto id="p-precio" requerido valor={v.precio} cambiar={(precio) => poner({ precio })} /></div>
        </div></section>
        <section className="panel"><h2>Inventario</h2><div className="campos">
          <label className="interruptor"><input type="checkbox" checked={v.inventario} onChange={(e) => poner({ inventario: e.target.checked })} /><span><b>Llevar inventario</b><small>Apáguelo para servicios o cosas que no se cuentan.</small></span></label>
          {v.inventario && !producto && <div className="campo" data-media><label htmlFor="p-inicial">Cuánto tiene ahora</label><CampoMonto id="p-inicial" tipo="cantidad" valor={v.inicial} cambiar={(inicial) => poner({ inicial })} /></div>}
          {v.inventario && <div className="campo" data-media><label htmlFor="p-minimo">Avisar cuando queden</label><CampoMonto id="p-minimo" tipo="cantidad" valor={v.minimo} cambiar={(minimo) => poner({ minimo })} /></div>}
        </div></section>
      </div>
      <aside className="panel venta-lado">
        <h2>Así queda</h2>
        <div className="producto-nombre">{codigo && <Letras p={{ codigo, categoria_id: v.categoria_id }} />}<span><b>{v.nombre.trim() || 'Producto'}</b><small>{[codigo, categoria?.nombre].filter(Boolean).join(', ')}</small></span></div>
        <Desglose costo={v.costo} precio={v.precio} tasa={v.tasa} />
        {ganancia !== null && ganancia < 0 && v.precio > 0 && <p className="nota-aviso" role="status">Se está vendiendo por debajo del costo.</p>}
        <div className="campo"><label htmlFor="p-nota">Nota<i> (opcional)</i></label><textarea id="p-nota" rows={2} maxLength={500} value={v.nota} onChange={(e) => poner({ nota: e.target.value })} /></div>
        {producto && <label className="interruptor"><input type="checkbox" checked={v.activo} onChange={(e) => poner({ activo: e.target.checked })} /><span><b>Activo</b><small>Desactivado no aparece al facturar.</small></span></label>}
        <button type="submit" className="boton primario cobrar" disabled={accion.isPending}>{accion.isPending ? 'Guardando…' : producto ? 'Guardar cambios' : 'Crear producto'}</button>
        <button type="button" className="boton" onClick={cancelar}>Cancelar</button>
      </aside>
    </form>
    {nueva && <EditorCategoria cerrar={() => setNueva(false)} listo={(categoria_id) => poner({ categoria_id })} />}
  </div>;
}
/** El mismo formulario sin salir de la factura o la compra que se está haciendo. */
export const VentanaProducto = ({ nombre, cerrar, listo }: { nombre: string; cerrar: () => void; listo: (id: number) => void }) => <Ventana ancha titulo="Producto nuevo" cerrar={cerrar}><div className="cuerpo"><FormaProducto nombre={nombre} cancelar={cerrar} listo={(id) => { cerrar(); listo(id); }} /></div></Ventana>;
