import { useState } from 'react';
import { PackageCheck, Pencil } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { conUnidad, formatoCantidad } from '../../../shared/dinero.ts';
import { MOTIVOS, nombreTasa } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { cuando, usarNegocio } from '../contexto.ts';
import type { MovInventario, Producto } from '../tipos.ts';
import { Carga, Dinero, Encabezado, Formulario, Ventana } from '../ui/base.tsx';
import { Borrar } from '../ui/borrar.tsx';
import { EditorProducto, Volver } from '../ui/negocio.tsx';

const TIPO: Record<string, string> = { inicial: 'Inventario inicial', compra: 'Compra', venta: 'Venta', ajuste: 'Ajuste', anula_venta: 'Factura anulada', anula_compra: 'Compra anulada' };
export default function ProductoPagina() {
  const { id } = useParams();
  const { empresa, admin, veCostos } = usarNegocio();
  const { data: p, error } = usar<Producto & { movimientos: MovInventario[] }>(`/productos/${id}`);
  const accion = usarAccion();
  const navegar = useNavigate();
  const [que, setQue] = useState<'editar' | 'ajuste' | 'borrar' | null>(null);
  const cerrar = () => setQue(null);
  if (!p) return <><Volver a="/productos">Productos</Volver><Carga error={error} /></>;
  const neto = empresa.cobra_iva ? Math.round(p.precio * 10_000 / (10_000 + p.tasa)) : p.precio;
  const ganancia = neto - p.costo;
  const usado = p.movimientos.some((m) => m.tipo === 'venta' || m.tipo === 'compra');
  return (
    <>
      <Volver a="/productos">Productos</Volver>
      <Encabezado titulo={p.nombre} bajada={[p.codigo && `Código ${p.codigo}`, p.categoria, !p.activo && 'Inactivo'].filter(Boolean).join(', ') || undefined}>
        {admin && <button type="button" className="boton" onClick={() => setQue('editar')}><Pencil size={15} aria-hidden />Editar</button>}
        {admin && p.inventario === 1 && <button type="button" className="boton primario" onClick={() => setQue('ajuste')}><PackageCheck size={17} aria-hidden />Ajustar inventario</button>}
      </Encabezado>
      <div className="kpis">
        <div data-tono="heroe"><span className="rot">Hay</span><span className="valor">{p.inventario ? conUnidad(p.existencia, p.unidad) : 'No se cuenta'}</span><small>{p.inventario && p.minimo > 0 ? `Avisa cuando queden ${formatoCantidad(p.minimo)}` : ''}</small></div>
        <div data-tono="entra"><span className="rot">Precio de venta</span><span className="valor"><Dinero v={p.precio} /></span><small>{empresa.cobra_iva ? (p.tasa ? `Incluye ${nombreTasa(p.tasa)} de IVA` : 'Exento de IVA') : ''}</small></div>
        {veCostos && <div data-tono="info"><span className="rot">Costo promedio</span><span className="valor">{p.costo ? <Dinero v={p.costo} /> : 'Sin costo'}</span><small>{p.costo > 0 && neto > 0 && <>{ganancia < 0 ? 'Pierde' : 'Gana'} <Dinero v={Math.abs(ganancia)} /> ({Math.round(ganancia / neto * 100)} %)</>}</small></div>}
      </div>
      {p.nota && <p className="nota-info">{p.nota}</p>}
      {p.inventario === 1 && <section className="panel"><h2>Entradas y salidas</h2>{p.movimientos.length === 0 ? <p className="suave">Todavía no tiene movimientos.</p> : <ul className="lista">{p.movimientos.map((m) => {
        const a = m.venta_id ? `/ventas/${m.venta_id}` : m.compra_id && veCostos ? `/compras/${m.compra_id}` : '';
        const texto = <><b>{TIPO[m.tipo] ?? m.tipo}{m.detalle && ` ${m.tipo === 'ajuste' ? `por ${m.detalle.toLowerCase()}` : m.detalle}`}</b><small>{cuando(m.fecha)}, {m.usuario}</small></>;
        return <li key={m.id}>{a ? <Link className="crece sin-estilo" to={a}>{texto}</Link> : <span className="crece">{texto}</span>}<span className="derecha"><b className={m.cantidad < 0 ? 'negativo' : 'positivo'}>{m.cantidad > 0 && '+'}{formatoCantidad(m.cantidad)}</b><small>Quedaron {formatoCantidad(m.queda)}</small></span></li>;
      })}</ul>}</section>}
      {admin && !usado && <button type="button" className="boton texto-peligro" style={{ width: 'fit-content' }} onClick={() => setQue('borrar')}>Borrar producto</button>}
      {que === 'editar' && <EditorProducto producto={p} cerrar={cerrar} />}
      {que === 'ajuste' && <Ventana titulo="Ajustar inventario" cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Guardar ajuste" inicial={{ modo: 'conto', cantidad: 0, motivo: 'conteo', nota: '' }}
        campos={[{ n: 'modo', e: 'Qué pasó', t: 'segmento', op: [['conto', 'Lo conté'], ['entro', 'Entró'], ['salio', 'Salió']], ayuda: 'Las ventas y las compras ya ajustan solas. Esto es para diferencias, daños o consumo.' }, { n: 'cantidad', e: 'Cantidad', t: 'cantidad', opcional: true, ayuda: (v) => (v.modo === 'conto' ? `Escriba cuánto hay de verdad. El sistema tiene ${formatoCantidad(p.existencia)}.` : `Hay ${formatoCantidad(p.existencia)}.`) }, { n: 'motivo', e: 'Motivo', t: 'lista', op: Object.entries(MOTIVOS) }, { n: 'nota', e: 'Detalle', t: 'texto', max: 200, opcional: true }]}
        guardar={(v) => accion.mutate({ ruta: `/productos/${p.id}/ajuste`, cuerpo: v, listo: 'Inventario ajustado' }, { onSuccess: cerrar })} /></Ventana>}
      {que === 'borrar' && <Borrar que={p.nombre} ruta={`/productos/${p.id}`} listo="Producto borrado" cerrar={cerrar} despues={() => navegar('/productos', { replace: true })}>No tiene ventas ni compras. No se puede deshacer.</Borrar>}
    </>
  );
}
