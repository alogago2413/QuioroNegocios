// Los productos a la vista, por categoría, para facturar con un toque.
import { useEffect, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { conUnidad, formatoCantidad } from '../../../shared/dinero.ts';
import { coincide, usarNegocio } from '../contexto.ts';
import type { Producto } from '../tipos.ts';
import { Dinero } from './base.tsx';
import { colorDe, Letras } from './producto.tsx';

export function FiltroCategorias({ productos, valor, cambiar }: { productos: Producto[]; valor: number; cambiar: (id: number) => void }) {
  const hay = [...Map.groupBy(productos, (p) => p.categoria_id)].map(([id, l]) => ({ id, nombre: l[0]!.categoria, n: l.length })).sort((a, b) => a.nombre.localeCompare(b.nombre));
  if (hay.length < 2 && !valor) return null;
  return <div className="filtro-cat" role="group" aria-label="Categoría"><button type="button" aria-pressed={!valor} onClick={() => cambiar(0)}>Todas <small>{productos.length}</small></button>
    {hay.map((c) => <button key={c.id} type="button" data-color={colorDe(c.id)} aria-pressed={c.id === valor} onClick={() => cambiar(c.id === valor ? 0 : c.id)}><i className="punto" aria-hidden />{c.nombre} <small>{c.n}</small></button>)}</div>;
}

const TOPE = 60;
export function Catalogo({ productos, lleva, agregar, crear }: { productos: Producto[]; /** Cuánto va de cada uno en la factura. */ lleva: Map<number, number>; agregar: (p: Producto) => void; crear?: (nombre: string) => void }) {
  const { empresa } = usarNegocio();
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (window.matchMedia('(pointer: fine)').matches) ref.current?.focus(); }, []);
  const t = texto.trim();
  const activos = productos.filter((p) => p.activo);
  // Al escribir se busca en todas las categorías: quien lee un código no piensa en el filtro.
  const lista = t ? activos.filter((p) => coincide(`${p.nombre} ${p.codigo} ${p.barras} ${p.categoria}`, t)) : activos.filter((p) => !categoria || p.categoria_id === categoria);
  const agotado = (p: Producto) => Boolean(p.inventario) && p.existencia <= 0 && !empresa.vende_sin_existencia;
  const exacto = activos.find((p) => [p.barras, p.codigo].some((c) => c && c.toLowerCase() === t.toLowerCase()));
  const poner = (p: Producto | undefined) => { if (!p || agotado(p)) return; agregar(p); setTexto(''); };
  return (
    <section className="panel catalogo" aria-label="Productos">
      <div className="escoger"><Search size={18} aria-hidden /><input ref={ref} type="search" aria-label="Buscar producto" autoComplete="off" placeholder="Busque el producto o lea su código" value={texto} onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          // El lector de barras escribe el código y presiona Enter: si es exacto, entra de una vez.
          if (e.key === 'Enter') { e.preventDefault(); if (t) poner(exacto ?? lista[0]); }
          if (e.key === 'Escape') setTexto('');
        }} /></div>
      {!t && <FiltroCategorias productos={activos} valor={categoria} cambiar={setCategoria} />}
      {lista.length > 0 && <div className="fichas-p">{lista.slice(0, TOPE).map((p) => { const n = lleva.get(p.id) ?? 0; return (
        <button key={p.id} type="button" disabled={agotado(p)} data-lleva={n > 0 || undefined} onClick={() => poner(p)}>
          <span className="ficha-p-alto"><Letras p={p} />{n > 0 && <em>{formatoCantidad(n)}<span className="oculto"> en la factura</span></em>}</span>
          <b>{p.nombre}</b><Dinero v={p.precio} />
          <small className={p.inventario && p.existencia <= p.minimo ? 'pocas' : undefined}>{!p.inventario ? p.codigo : p.existencia > 0 ? `Quedan ${conUnidad(p.existencia, p.unidad)}` : 'Agotado'}</small>
        </button>); })}</div>}
      {lista.length > TOPE && <small>Se muestran {TOPE} de {lista.length}. Escriba el nombre para encontrar los demás.</small>}
      {t && !lista.length && <div className="vacio"><h3>Ningún producto coincide con «{t}»</h3>{crear && <button type="button" className="boton" onClick={() => { crear(t); setTexto(''); }}><Plus size={16} aria-hidden />Crear «{t}»</button>}</div>}
      {!activos.length && !t && <div className="vacio"><h3>Todavía no hay productos</h3>{crear && <button type="button" className="boton primario" onClick={() => crear('')}><Plus size={16} aria-hidden />Producto nuevo</button>}</div>}
    </section>
  );
}
