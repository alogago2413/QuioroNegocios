import { useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useNavigate } from 'react-router';
import { aCentimos, conUnidad, leerNumero, MIL } from '../../../shared/dinero.ts';
import { TASAS, UNIDADES } from '../../../shared/negocio.ts';
import { usarAccion } from '../api.ts';
import { contar, usarNegocio } from '../contexto.ts';
import { ErrorHoja, leerHoja, llano, reconocer, type Tabla } from '../hoja.ts';
import { avisar } from '../ui/avisos.ts';
import { Dinero, Encabezado, Pestanas } from '../ui/base.tsx';
import { Volver } from '../ui/negocio.tsx';

const CLAVES = {
  nombre: /^(nombre|producto|productos|articulo|descripcion|detalle|item)( |$)/, categoria: /^(categoria|familia|grupo|linea|departamento|tipo)/, precio: /^(precio|venta|pvp)/, costo: /^(costo|compra|ultimo costo)/,
  inicial: /^(existencia|cantidad|inventario|stock|hay|saldo|disponible)/, barras: /^(codigo de barras|barras|ean|upc|codigo|cod|sku)/, unidad: /^(unidad|medida|u m|presentacion)/, minimo: /^(minimo|existencia minima|punto de)/, tasa: /^(iva|impuesto|tarifa|tasa)/,
};
type Clave = keyof typeof CLAVES;
const ROTULOS: Record<Clave, string> = { nombre: 'Nombre', categoria: 'Categoría', precio: 'Precio de venta', costo: 'Costo', inicial: 'Existencia', barras: 'Código de barras', unidad: 'Se vende por', minimo: 'Avisar cuando queden', tasa: 'IVA' };
interface Leido { fila: number; nombre: string; categoria: string; precio: number; costo: number; inicial: number; barras: string; unidad: string; minimo: number; tasa: number; problema: string }

/** «Sí» o «13 %» o 0,13: cada quien lo escribe distinto. Vacío toma la tarifa general. */
function leerTasa(t: string): number | null {
  const x = llano(t).replace(' %', '%');
  if (!x || x === 'si' || x === 'gravado') return 1300;
  if (/^(no|exento|sin iva)$/.test(x)) return 0;
  const n = leerNumero(t.replace('%', ''), false);
  const tasa = n === null ? NaN : Math.round((n > 0 && n < 1 ? n * 100 : n) * 100);
  return (TASAS as readonly number[]).includes(tasa) ? tasa : null;
}
function leerFilas(tabla: Tabla, desde: number, col: Record<Clave, number>, general: string, iva: boolean): Leido[] {
  const vistos = new Set<string>();
  return tabla.slice(desde + 1).map((f, i) => {
    const de = (k: Clave) => (col[k] >= 0 ? f[col[k]] ?? '' : '');
    const problemas: string[] = [];
    const numero = (k: Clave, miles: boolean) => { const t = de(k); const n = t ? leerNumero(t, miles) : 0; if (n === null || n < 0) problemas.push(`${ROTULOS[k].toLowerCase()} «${t.slice(0, 20)}»`); return Math.max(n ?? 0, 0); };
    const nombre = de('nombre').slice(0, 120), unidad = llano(de('unidad')), tasa = iva ? leerTasa(de('tasa')) : 0;
    const x = { fila: desde + i + 2, nombre, categoria: (de('categoria') || general).slice(0, 60), precio: aCentimos(numero('precio', true)), costo: aCentimos(numero('costo', true)), inicial: Math.round(numero('inicial', false) * MIL), minimo: Math.round(numero('minimo', false) * MIL), barras: de('barras').slice(0, 60), unidad: UNIDADES.find((u) => u === unidad || `${u}s` === unidad || `${u}es` === unidad) ?? (de('unidad').slice(0, 20) || 'unidad'), tasa: tasa ?? 1300 };
    if (tasa === null) problemas.push(`IVA «${de('tasa').slice(0, 20)}»`);
    const clave = nombre.toLocaleLowerCase('es');
    const problema = !nombre ? 'No tiene nombre' : vistos.has(clave) ? 'Repetido en el archivo' : problemas.length ? `No se entiende: ${problemas.join(', ')}` : '';
    vistos.add(clave);
    return { ...x, problema };
  });
}
const MODELO = 'Nombre;Categoría;Precio de venta;Costo;Existencia;Código de barras;Unidad;Mínimo;IVA\r\nArroz 1 kg;Abarrotes;990;720;24;;unidad;6;1 %\r\nJabón de baño;Limpieza;790;520;12;;unidad;4;13 %\r\n';
function bajarModelo() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF', MODELO], { type: 'text/csv;charset=utf-8' }));
  a.download = 'modelo-productos.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

export default function SubirProductos() {
  const { empresa } = usarNegocio();
  const accion = usarAccion();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [archivo, setArchivo] = useState('');
  const [tabla, setTabla] = useState<Tabla | null>(null);
  const [titulos, setTitulos] = useState(0);
  const [col, setCol] = useState<Record<Clave, number> | null>(null);
  const [general, setGeneral] = useState('General');
  const [ver, setVer] = useState<'listos' | 'revisar'>('listos');
  const [subiendo, setSubiendo] = useState(false);
  const abrir = async (f: File | undefined) => {
    if (!f) return;
    try { const t = await leerHoja(f); const r = reconocer(t, CLAVES); setTabla(t); setTitulos(r.titulos); setCol(r.columnas); setAbierto(r.columnas.nombre < 0 || r.columnas.precio < 0); setArchivo(f.name); setVer('listos'); }
    catch (x) { if (!(x instanceof ErrorHoja)) console.error(x); avisar(x instanceof ErrorHoja ? x.message : 'No se pudo leer el archivo. Guárdelo como .xlsx o CSV.', 'error'); }
  };
  const elegir = <label className="boton primario" role="button"><Upload size={17} aria-hidden />{tabla ? 'Escoger otro archivo' : 'Escoger el archivo'}<input className="oculto" type="file" accept=".xlsx,.csv,.txt,.xls" onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ''; }} /></label>;
  const filas = tabla && col ? leerFilas(tabla, titulos, col, general.trim() || 'General', Boolean(empresa.cobra_iva)) : [];
  const listos = filas.filter((f) => !f.problema), malos = filas.filter((f) => f.problema);
  const muestra = ver === 'listos' ? listos : malos;
  const subir = async () => {
    setSubiendo(true);
    let creados = 0, repetidos = 0;
    try {
      for (let i = 0; i < listos.length; i += 500) {
        const r = await accion.mutateAsync({ ruta: '/productos/subir', cuerpo: { lista: listos.slice(i, i + 500).map(({ fila: _, problema: _p, ...p }) => ({ ...p, inventario: p.unidad !== 'servicio', nota: '' })) } });
        creados += Number(r.creados); repetidos += Number(r.repetidos);
      }
      avisar(`${contar(creados, 'producto agregado', 'productos agregados')}${repetidos ? `. ${contar(repetidos, 'ya estaba y quedó igual', 'ya estaban y quedaron igual')}` : ''}`);
      navegar('/productos');
    } catch { /* el aviso ya se mostró */ } finally { setSubiendo(false); }
  };
  return (
    <>
      <Volver a="/productos">Productos</Volver>
      <Encabezado titulo="Subir productos" bajada={archivo || 'Desde un archivo de Excel o CSV. Nada se guarda hasta que lo revise.'}>{tabla && elegir}</Encabezado>
      {!tabla || !col ? (
        <section className="panel subir"><FileSpreadsheet size={40} aria-hidden /><h2>Un producto por fila, con sus títulos arriba</h2>
          <p>Lo único que debe traer es el nombre y el precio. Si además trae categoría, costo, existencia, código de barras o IVA, también se toman.</p>
          <div className="acciones">{elegir}<button type="button" className="boton" onClick={bajarModelo}><Download size={16} aria-hidden />Descargar un modelo</button></div></section>
      ) : <>
        <details className="panel mapa" open={abierto} onToggle={(x) => setAbierto(x.currentTarget.open)}><summary>Qué es cada columna <small>{Object.values(col).filter((i) => i >= 0).length} reconocidas</small></summary>
          <div className="mapa-campos">{(Object.keys(ROTULOS) as Clave[]).filter((k) => k !== 'tasa' || empresa.cobra_iva).map((k) => <div key={k} className="campo"><label htmlFor={`c-${k}`}>{ROTULOS[k]}</label><select id={`c-${k}`} value={col[k]} onChange={(e) => setCol({ ...col, [k]: Number(e.target.value) })}><option value={-1}>No viene</option>{(tabla[titulos] ?? []).map((t, i) => <option key={i} value={i}>{t || `Columna ${i + 1}`}</option>)}</select></div>)}
            <div className="campo"><label htmlFor="c-general">Categoría si no trae</label><input id="c-general" type="text" maxLength={60} value={general} onChange={(e) => setGeneral(e.target.value)} /></div></div>
          {Boolean(empresa.cobra_iva) && <p className="suave">El precio es el final, con el IVA incluido. El costo va sin IVA.</p>}</details>
        {col.nombre < 0 || col.precio < 0 ? <p className="nota-aviso">Indique cuál columna es el nombre y cuál el precio.</p> : <>
          <div className="barra-filtros"><Pestanas etiqueta="Mostrar" valor={ver} cambiar={setVer} opciones={[['listos', `Listos (${listos.length})`], ['revisar', `Por corregir (${malos.length})`]]} />
            <button type="button" className="boton primario" disabled={!listos.length || subiendo} onClick={() => void subir()}>{subiendo ? 'Guardando…' : `Agregar ${contar(listos.length, 'producto')}`}</button></div>
          <section className="panel tabla-panel">{muestra.length === 0 ? <p className="suave relleno">{ver === 'listos' ? 'Ninguna fila está lista.' : 'Todo está bien.'}</p> : <table className="tabla"><thead><tr><th>Producto</th><th>{ver === 'listos' ? 'Categoría' : 'Qué pasa'}</th><th className="num">Existencia</th><th className="num">Costo</th><th className="num">Precio</th></tr></thead>
            <tbody>{muestra.slice(0, 100).map((p) => <tr key={p.fila}><td><b>{p.nombre || `Fila ${p.fila}`}</b>{(p.barras || p.problema) && <small>{p.problema ? `Fila ${p.fila}` : p.barras}</small>}</td><td>{p.problema ? <span className="negativo">{p.problema}</span> : p.categoria}</td><td className="num" data-rot="Existencia">{conUnidad(p.inicial, p.unidad)}</td><td className="num" data-rot="Costo"><Dinero v={p.costo} /></td><td className="num" data-rot="Precio"><Dinero v={p.precio} /></td></tr>)}</tbody></table>}
            {muestra.length > 100 && <p className="suave relleno">Se muestran 100 de {muestra.length}.</p>}</section></>}
      </>}
    </>
  );
}
