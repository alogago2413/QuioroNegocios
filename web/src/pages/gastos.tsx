import { useState } from 'react';
import { Plus } from 'lucide-react';
import { hoy } from '../../../shared/fechas.ts';
import { MEDIOS } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { fechaTexto, usarNegocio } from '../contexto.ts';
import type { Gasto } from '../tipos.ts';
import { Acciones, Carga, Dinero, Encabezado, Formulario, Pestanas, Vacio, Ventana } from '../ui/base.tsx';
import { Borrar } from '../ui/borrar.tsx';
import { esteMes, Fechas, OPCIONES_MEDIO } from '../ui/negocio.tsx';

const COMUNES = ['Alquiler', 'Electricidad', 'Agua', 'Internet y teléfono', 'Salarios', 'Transporte', 'Limpieza', 'Impuestos', 'Mantenimiento', 'Publicidad'];
function Editor({ gasto, tipo, cerrar }: { gasto?: Gasto; tipo: Gasto['tipo']; cerrar: () => void }) {
  const accion = usarAccion();
  const categorias = [...new Set([...usar<string[]>('/gastos/categorias').data ?? [], ...(tipo === 'gasto' ? COMUNES : [])])];
  const nombre = tipo === 'gasto' ? 'Gasto' : 'Ingreso';
  const x = gasto ?? { concepto: '', categoria: '', monto: 0, fecha: hoy(), medio: 'efectivo', pagado: hoy(), vence: '', nota: '' };
  return <Ventana titulo={gasto ? `Editar ${nombre.toLowerCase()}` : `${nombre} nuevo`} cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Guardar" inicial={{ monto: x.monto, concepto: x.concepto, categoria: x.categoria, fecha: x.fecha, medio: x.medio, pagado: Boolean(x.pagado), vence: x.vence, nota: x.nota }}
    campos={[{ n: 'monto', e: 'Monto', t: 'monto', grande: true }, { n: 'concepto', e: tipo === 'gasto' ? 'En qué se gastó' : 'De qué es', t: 'texto', ayuda: tipo === 'gasto' ? 'Lo que compra para vender se registra en Compras.' : 'Dinero que no viene de una venta, como alquilar un espacio.' }, { n: 'categoria', e: 'Categoría', t: 'texto', max: 60, opcional: true, media: true, sugerencias: categorias }, { n: 'fecha', e: 'Fecha', t: 'fecha', media: true },
      { n: 'pagado', e: 'Ya está pagado', t: 'si', si: () => tipo === 'gasto', ayuda: 'Si lo debe, queda en Por pagar.' }, { n: 'medio', e: 'Forma de pago', t: 'lista', op: OPCIONES_MEDIO, si: (v) => Boolean(v.pagado) }, { n: 'vence', e: 'Hay que pagarlo el', t: 'fecha', opcional: true, si: (v) => !v.pagado }, { n: 'nota', e: 'Nota', t: 'texto', max: 300, opcional: true }]}
    guardar={(v) => accion.mutate({ ruta: gasto ? `/gastos/${gasto.id}` : '/gastos', metodo: gasto ? 'PUT' : 'POST', cuerpo: { ...v, tipo }, listo: `${nombre} guardado` }, { onSuccess: cerrar })} /></Ventana>;
}
export default function Gastos() {
  const { admin } = usarNegocio();
  const [r, setR] = useState(esteMes);
  const [ver, setVer] = useState<'todos' | Gasto['tipo']>('todos');
  const { data, error } = usar<Gasto[]>(`/gastos?${new URLSearchParams({ ...r })}`);
  const [editar, setEditar] = useState<{ gasto?: Gasto; tipo: Gasto['tipo'] } | null>(null);
  const [borrar, setBorrar] = useState<Gasto | null>(null);
  const suma = (t: Gasto['tipo']) => (data ?? []).filter((g) => g.tipo === t).reduce((s, g) => s + g.monto, 0);
  const lista = (data ?? []).filter((g) => ver === 'todos' || g.tipo === ver);
  return (
    <>
      <Encabezado titulo="Gastos e ingresos" bajada="Lo que se paga para que el negocio funcione y lo que entra aparte de las ventas.">{admin && <><button type="button" className="boton" onClick={() => setEditar({ tipo: 'ingreso' })}><Plus size={16} aria-hidden />Ingreso</button><button type="button" className="boton primario" onClick={() => setEditar({ tipo: 'gasto' })}><Plus size={17} aria-hidden />Gasto</button></>}</Encabezado>
      <Fechas valor={r} cambiar={setR} />
      {!data ? <Carga error={error} /> : <>
        <div className="kpis"><div data-tono="sale"><span className="rot">Gastos</span><span className="valor"><Dinero v={suma('gasto')} /></span></div><div data-tono="entra"><span className="rot">Otros ingresos</span><span className="valor"><Dinero v={suma('ingreso')} /></span></div></div>
        <Pestanas etiqueta="Mostrar" valor={ver} cambiar={setVer} opciones={[['todos', 'Todos'], ['gasto', 'Gastos'], ['ingreso', 'Ingresos']]} />
        <section className="panel tabla-panel">{lista.length === 0 ? <Vacio titulo="No hay nada en estas fechas" /> : <table className="tabla">
          <thead><tr><th>Concepto</th><th>Categoría</th><th>Fecha</th><th>Pago</th><th className="num">Monto</th>{admin && <th><span className="oculto">Acciones</span></th>}</tr></thead>
          <tbody>{lista.map((g) => <tr key={g.id}><td><b>{g.concepto}</b>{g.nota && <small>{g.nota}</small>}</td><td>{g.categoria}</td><td>{fechaTexto(g.fecha)}</td><td>{g.pagado ? MEDIOS[g.medio] : <span className="estado" data-estado="parcial">Por pagar</span>}</td><td className="num"><Dinero v={g.tipo === 'gasto' ? -g.monto : g.monto} tono="auto" /></td>{admin && <td className="num"><Acciones iconos nombre={g.concepto} editar={() => setEditar({ gasto: g, tipo: g.tipo })} borrar={() => setBorrar(g)} /></td>}</tr>)}</tbody></table>}</section></>}
      {editar && <Editor {...editar} cerrar={() => setEditar(null)} />}
      {borrar && <Borrar que={borrar.concepto} ruta={`/gastos/${borrar.id}`} listo="Borrado" cerrar={() => setBorrar(null)}>Se quita de la caja y de los reportes. No se puede deshacer.</Borrar>}
    </>
  );
}
