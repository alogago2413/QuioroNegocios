import { useState } from 'react';
import { PackageCheck, Pencil } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { conUnidad, formatoCantidad } from '../../../shared/dinero.ts';
import { gananciaDe, MOTIVOS, nombreTasa, precioSinIva } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { cuando, usarNegocio } from '../contexto.ts';
import type { MovInventario, Producto } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Formulario, Ventana } from '../ui/base.tsx';
import { Borrar } from '../ui/borrar.tsx';
import { Volver } from '../ui/negocio.tsx';
import { Desglose, Letras, porcentaje } from '../ui/producto.tsx';

const TIPO: Record<string, string> = { inicial: 'Inventario inicial', compra: 'Compra', venta: 'Venta', ajuste: 'Ajuste', anula_venta: 'Factura anulada', anula_compra: 'Compra anulada', devolucion: 'Devolución', anula_devolucion: 'Devolución anulada' };
export default function ProductoPagina() {
  const { id } = useParams();
  const { empresa, admin, veCostos } = usarNegocio();
  const { data: p, error } = usar<Producto & { movimientos: MovInventario[]; mes: { cantidad: number; total: number; ganancia: number } | null }>(`/productos/${id}`);
  const accion = usarAccion();
  const navegar = useNavigate();
  const [que, setQue] = useState<'ajuste' | 'borrar' | null>(null);
  const cerrar = () => setQue(null);
  if (!p) return <><Volver a="/productos">Productos</Volver><Carga error={error} /></>;
  const tasa = empresa.cobra_iva ? p.tasa : 0;
  const gana = gananciaDe(p.costo, p.precio, tasa);
  const usado = p.movimientos.some((m) => m.tipo === 'venta' || m.tipo === 'compra');
  return (
    <>
      <Volver a="/productos">Productos</Volver>
      <Encabezado antes={<Letras p={p} />} titulo={p.nombre} bajada={[p.codigo, p.categoria, !p.activo && 'Inactivo'].filter(Boolean).join(', ')}>
        {admin && <Link className="boton" to="editar"><Pencil size={15} aria-hidden />Editar</Link>}
        {admin && p.inventario === 1 && <button type="button" className="boton primario" onClick={() => setQue('ajuste')}><PackageCheck size={17} aria-hidden />Ajustar inventario</button>}
      </Encabezado>
      <div className="kpis">
        <div data-tono="heroe"><span className="rot">Hay</span><span className="valor">{p.inventario ? conUnidad(p.existencia, p.unidad) : 'No se cuenta'}</span><small>{p.inventario && p.minimo > 0 ? `Avisa cuando queden ${formatoCantidad(p.minimo)}` : ''}</small></div>
        <div data-tono="entra"><span className="rot">Precio de venta</span><span className="valor"><Dinero v={p.precio} /></span><small>{empresa.cobra_iva ? (p.tasa ? `Incluye ${nombreTasa(p.tasa)} de IVA` : 'No lleva IVA') : ''}</small></div>
        {veCostos && <div data-tono="info"><span className="rot">{gana !== null && gana < 0 ? 'Pierde en cada uno' : 'Gana en cada uno'}</span><span className="valor">{gana === null ? 'Sin costo' : <Dinero v={Math.abs(precioSinIva(p.precio, tasa) - p.costo)} />}</span><small>{gana !== null && `${porcentaje(gana)} sobre el costo`}</small></div>}
        {p.mes && <div data-tono="ahorro"><span className="rot">Vendido en 30 días</span><span className="valor"><Dinero v={p.mes.total} /></span><small>{p.mes.cantidad > 0 ? <>{conUnidad(p.mes.cantidad, p.unidad)}, ganó <Dinero v={p.mes.ganancia} /></> : 'Sin ventas'}</small></div>}
      </div>
      <div className="dos">{p.inventario === 1 ? <section className="panel"><h2>Entradas y salidas</h2>{p.movimientos.length === 0 ? <p className="suave">Todavía no tiene movimientos.</p> : <ul className="lista">{p.movimientos.map((m) => {
        const a = m.venta_id ? `/ventas/${m.venta_id}` : m.compra_id && veCostos ? `/compras/${m.compra_id}` : '';
        const texto = <><b>{TIPO[m.tipo] ?? m.tipo}{m.detalle && ` ${m.tipo === 'ajuste' ? `por ${m.detalle.toLowerCase()}` : m.detalle}`}</b><small>{cuando(m.fecha)}, {m.usuario}</small></>;
        return <li key={m.id}>{a ? <Link className="crece sin-estilo" to={a}>{texto}</Link> : <span className="crece">{texto}</span>}<span className="derecha"><b className={m.cantidad < 0 ? 'negativo' : 'positivo'}>{m.cantidad > 0 && '+'}{formatoCantidad(m.cantidad)}</b><small>Quedaron {formatoCantidad(m.queda)}</small></span></li>;
      })}</ul>}</section> : <section className="panel"><h2>Inventario</h2><p className="suave">Este producto no se cuenta: se puede vender siempre.</p></section>}
        <div className="pila">
          {veCostos && <section className="panel"><h2>Costo y precio</h2><Desglose costo={p.costo} precio={p.precio} tasa={p.tasa} /></section>}
          <section className="panel"><h2>Datos</h2><dl className="cuenta"><div><dt>Código</dt><dd>{p.codigo}</dd></div>{p.barras && <div><dt>Código de barras</dt><dd>{p.barras}</dd></div>}<div><dt>Categoría</dt><dd><Link to={`/productos?categoria=${p.categoria_id}`}>{p.categoria}</Link></dd></div><div><dt>Se vende por</dt><dd>{p.unidad}</dd></div>{p.inventario === 1 && <div><dt>Avisar cuando queden</dt><dd>{formatoCantidad(p.minimo)}</dd></div>}</dl>{p.nota && <p className="nota-info">{p.nota}</p>}</section>
        </div></div>
      {admin && !usado && <button type="button" className="boton texto-peligro" style={{ width: 'fit-content' }} onClick={() => setQue('borrar')}>Borrar producto</button>}
      {que === 'ajuste' && <Ventana titulo="Ajustar inventario" cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Guardar ajuste" inicial={{ modo: 'conto', cantidad: 0, motivo: 'conteo', nota: '' }}
        campos={[{ n: 'modo', e: 'Qué pasó', t: 'segmento', op: [['conto', 'Lo conté'], ['entro', 'Entró'], ['salio', 'Salió']], ayuda: 'Las ventas y las compras ya ajustan solas. Esto es para diferencias, daños o consumo.' }, { n: 'cantidad', e: 'Cantidad', t: 'cantidad', opcional: true, ayuda: (v) => (v.modo === 'conto' ? `Escriba cuánto hay de verdad. El sistema tiene ${formatoCantidad(p.existencia)}.` : `Hay ${formatoCantidad(p.existencia)}.`) }, { n: 'motivo', e: 'Motivo', t: 'lista', op: Object.entries(MOTIVOS) }, { n: 'nota', e: 'Detalle', t: 'texto', max: 200, opcional: true }]}
        guardar={(v) => accion.mutate({ ruta: `/productos/${p.id}/ajuste`, cuerpo: v, listo: 'Inventario ajustado' }, { onSuccess: cerrar })} /></Ventana>}
      {que === 'borrar' && <Borrar que={p.nombre} ruta={`/productos/${p.id}`} listo="Producto borrado" cerrar={cerrar} despues={() => navegar('/productos', { replace: true })}>No tiene ventas ni compras. No se puede deshacer.</Borrar>}
    </>
  );
}
