// Productos de una venta o de una compra: buscador y renglones editables.
import { useEffect, useId, useRef, useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import { formatoCantidad, formatoDinero, MIL } from '../../../shared/dinero.ts';
import { calcularLinea, nombreTasa, TASAS } from '../../../shared/negocio.ts';
import { coincide, usarNegocio } from '../contexto.ts';
import type { Producto } from '../tipos.ts';
import { CampoMonto, Dinero } from './base.tsx';

export interface Renglon { producto_id: number; cantidad: number; precio: number; descuento: number; tasa: number }
type Modo = 'venta' | 'compra';

export function BuscadorProducto({ productos, modo, agregar, crear }: { productos: Producto[]; modo: Modo; agregar: (p: Producto) => void; crear?: (nombre: string) => void }) {
  const { empresa } = usarNegocio();
  const [texto, setTexto] = useState('');
  const [activa, setActiva] = useState(0);
  const [abierta, setAbierta] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => { if (window.matchMedia('(pointer: fine)').matches) ref.current?.focus(); }, []);
  const t = texto.trim();
  const lista = t ? productos.filter((p) => p.activo && coincide(`${p.nombre} ${p.codigo} ${p.categoria}`, t)).slice(0, 30) : [];
  const agotado = (p: Producto) => modo === 'venta' && Boolean(p.inventario) && p.existencia <= 0 && !empresa.vende_sin_existencia;
  const escoger = (p: Producto | undefined) => { if (!p || agotado(p)) return; agregar(p); setTexto(''); setActiva(0); ref.current?.focus(); };
  return (
    <div className="escoger">
      <Search size={18} aria-hidden />
      <input ref={ref} type="text" role="combobox" aria-expanded={abierta && t !== ''} aria-controls={id} aria-autocomplete="list" aria-activedescendant={lista.length ? `${id}-${activa}` : undefined} aria-label="Buscar producto" autoComplete="off" placeholder="Busque el producto o lea su código" value={texto}
        onFocus={() => setAbierta(true)} onBlur={() => setAbierta(false)} onChange={(e) => { setTexto(e.target.value); setActiva(0); setAbierta(true); }}
        onKeyDown={(e) => {
          // El lector de barras escribe el código y presiona Enter: si es exacto, entra de una vez.
          if (e.key === 'Enter') { e.preventDefault(); escoger(productos.find((p) => p.activo && p.codigo && p.codigo.toLowerCase() === t.toLowerCase()) ?? lista[activa]); }
          if (e.key === 'Escape') setTexto('');
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && lista.length) { e.preventDefault(); setActiva((a) => (a + (e.key === 'ArrowDown' ? 1 : lista.length - 1)) % lista.length); }
        }} />
      {abierta && t && <ul id={id} role="listbox" aria-label="Productos" onMouseDown={(e) => e.preventDefault()}>
        {lista.map((p, i) => <li key={p.id} id={`${id}-${i}`} role="option" aria-selected={i === activa} aria-disabled={agotado(p) || undefined} ref={i === activa ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} onClick={() => escoger(p)}>
          <span><b>{p.nombre}</b><small>{[p.codigo, p.inventario ? (p.existencia > 0 ? `Quedan ${formatoCantidad(p.existencia)}` : 'Agotado') : ''].filter(Boolean).join(', ')}</small></span><Dinero v={modo === 'venta' ? p.precio : p.costo} /></li>)}
        {!lista.length && <li aria-disabled={crear ? undefined : true} role="option" aria-selected={false} onClick={() => crear?.(t)}>{crear ? <span><b>Crear «{t}»</b><small>No hay ningún producto con ese nombre</small></span> : 'Ningún producto coincide'}</li>}
      </ul>}
    </div>
  );
}

export function Renglones({ lista, productos, modo, cambiar }: { lista: Renglon[]; productos: Map<number, Producto>; modo: Modo; cambiar: (l: Renglon[]) => void }) {
  const { empresa } = usarNegocio();
  const poner = (i: number, x: Partial<Renglon>) => cambiar(lista.map((r, k) => (k === i ? { ...r, ...x } : r)));
  const conIva = modo === 'compra' && Boolean(empresa.cobra_iva);
  return (
    <ul className="renglones">
      <li className="renglon renglon-cab" aria-hidden><span>Producto</span><span>Cantidad</span><span>{modo === 'venta' ? 'Precio' : 'Costo c/u'}</span><span>{conIva ? 'IVA' : 'Descuento'}</span><span>Total</span><span /></li>
      {lista.map((r, i) => {
        const p = productos.get(r.producto_id);
        const nombre = p?.nombre ?? 'Producto';
        const total = calcularLinea(r)?.total ?? null;
        const falta = modo === 'venta' && p?.inventario && !empresa.vende_sin_existencia && r.cantidad > p.existencia;
        return (
          <li key={r.producto_id} className="renglon">
            <span><b>{nombre}</b><small className={falta ? 'falta' : undefined}>{p?.inventario ? `${falta ? 'Solo quedan' : 'Quedan'} ${formatoCantidad(p.existencia)}` : ''}{p && p.unidad !== 'unidad' ? ` ${p.unidad}` : ''}</small></span>
            <span><span className="rot">Cantidad</span><span className="contador-n"><button type="button" className="icono" aria-label={`Quitar uno de ${nombre}`} disabled={r.cantidad <= MIL} onClick={() => poner(i, { cantidad: r.cantidad - MIL })}><Minus size={15} /></button><CampoMonto tipo="cantidad" requerido etiqueta={`Cantidad de ${nombre}`} valor={r.cantidad} cambiar={(cantidad) => poner(i, { cantidad })} /><button type="button" className="icono" aria-label={`Agregar uno de ${nombre}`} onClick={() => poner(i, { cantidad: r.cantidad + MIL })}><Plus size={15} /></button></span></span>
            <span><span className="rot">{modo === 'venta' ? 'Precio' : 'Costo c/u'}</span><CampoMonto etiqueta={`${modo === 'venta' ? 'Precio' : 'Costo'} de ${nombre}`} valor={r.precio} cambiar={(precio) => poner(i, { precio })} /></span>
            <span><span className="rot">{conIva ? 'IVA' : 'Descuento'}</span>{conIva ? <select aria-label={`IVA de ${nombre}`} value={r.tasa} onChange={(e) => poner(i, { tasa: Number(e.target.value) })}>{TASAS.map((t) => <option key={t} value={t}>{nombreTasa(t)}</option>)}</select> : <CampoMonto etiqueta={`Descuento de ${nombre}`} valor={r.descuento} cambiar={(descuento) => poner(i, { descuento })} />}</span>
            {total === null ? <small className="falta">Revise el monto</small> : <Dinero v={total} />}
            <button type="button" className="icono" aria-label={`Quitar ${nombre}`} onClick={() => cambiar(lista.filter((_, k) => k !== i))}><X size={17} /></button>
          </li>
        );
      })}
    </ul>
  );
}
export function sumarRenglones(lista: Renglon[], conIva: boolean): { total: number; impuesto: number; descuento: number; malo: boolean } {
  const c = lista.map((r) => calcularLinea({ ...r, tasa: conIva ? r.tasa : 0 }));
  const suma = (k: 'total' | 'impuesto') => c.reduce((t, x) => t + (x?.[k] ?? 0), 0);
  return { total: suma('total'), impuesto: suma('impuesto'), descuento: lista.reduce((t, r) => t + r.descuento, 0), malo: c.some((x) => !x) || lista.some((r) => !r.cantidad) };
}
/** Agregar algo que ya está suma uno en vez de repetir el renglón. */
export function agregarRenglon(lista: Renglon[], p: Producto, modo: Modo): Renglon[] {
  return lista.some((r) => r.producto_id === p.id) ? lista.map((r) => (r.producto_id === p.id ? { ...r, cantidad: r.cantidad + MIL } : r)) : [...lista, { producto_id: p.id, cantidad: MIL, precio: modo === 'venta' ? p.precio : Math.round(p.costo * (10_000 + p.tasa) / 10_000), descuento: 0, tasa: p.tasa }];
}
export const resumenIva = (impuesto: number) => `Incluye ${formatoDinero(impuesto)} de IVA`;
