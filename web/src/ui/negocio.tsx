// Piezas que comparten varias pantallas del negocio.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { Link } from 'react-router';
import { fechaEnMes, hoy, mesDe, sumarDias, sumarMeses } from '../../../shared/fechas.ts';
import { MEDIOS, nombreTasa, TASAS, UNIDADES, type Medio } from '../../../shared/negocio.ts';
import { usar, usarAccion } from '../api.ts';
import { fechaTexto, usarNegocio } from '../contexto.ts';
import type { Cliente, Producto, Proveedor } from '../tipos.ts';
import { Barra, Dinero, Formulario, Ventana, type Campo } from './base.tsx';
import { CampoFecha } from './fecha.tsx';

export const OPCIONES_MEDIO = Object.entries(MEDIOS) as [Medio, string][];
export const Volver = ({ a, children }: { a: string; children: ReactNode }) => <Link className="volver" to={a}><ArrowLeft size={15} aria-hidden />{children}</Link>;
export const Buscar = ({ valor, cambiar, texto }: { valor: string; cambiar: (v: string) => void; texto: string }) => <div className="buscar"><Search size={17} aria-hidden /><input type="search" aria-label={texto} placeholder={texto} value={valor} onChange={(e) => cambiar(e.target.value)} /></div>;

export interface Rango { desde: string; hasta: string }
export const esteMes = (): Rango => ({ desde: `${mesDe(hoy())}-01`, hasta: hoy() });
/** Fechas con los atajos que más se usan. */
export function Fechas({ valor, cambiar }: { valor: Rango; cambiar: (r: Rango) => void }) {
  const h = hoy(), mes = mesDe(h), pasado = sumarMeses(mes, -1);
  const atajos: [string, Rango][] = [['Hoy', { desde: h, hasta: h }], ['7 días', { desde: sumarDias(h, -6), hasta: h }], ['Este mes', esteMes()], ['Mes pasado', { desde: `${pasado}-01`, hasta: fechaEnMes(pasado, 31) }], ['Este año', { desde: `${h.slice(0, 4)}-01-01`, hasta: h }]];
  const actual = atajos.findLast(([, r]) => r.desde === valor.desde && r.hasta === valor.hasta)?.[0];
  return <div className="barra-filtros"><div className="pestanas" role="group" aria-label="Periodo">{atajos.map(([t, r]) => <button key={t} type="button" aria-pressed={t === actual} onClick={() => cambiar(r)}>{t}</button>)}</div>
    <div className="acciones"><CampoFecha aria-label="Desde" required valor={valor.desde} cambiar={(desde) => desde && cambiar({ desde, hasta: valor.hasta < desde ? desde : valor.hasta })} /><span>a</span><CampoFecha aria-label="Hasta" required valor={valor.hasta} cambiar={(hasta) => hasta && cambiar({ hasta, desde: valor.desde > hasta ? hasta : valor.desde })} /></div></div>;
}
export const EstadoVenta = ({ v }: { v: { tipo: string; saldo: number; anulada: string; vencido?: number } }) => (v.anulada ? <span className="estado" data-estado="excedido">Anulada</span> : v.vencido ? <span className="estado" data-estado="excedido">Atrasada</span> : v.saldo ? <span className="estado" data-estado="parcial">Debe</span> : <span className="estado" data-estado="hecho">{v.tipo === 'credito' ? 'Pagada' : 'Contado'}</span>);
export const Vence = ({ fecha }: { fecha: string | null }) => (!fecha ? <>Sin fecha</> : fecha < hoy() ? <span className="negativo">Venció el {fechaTexto(fecha)}</span> : <>{fecha === hoy() ? 'Vence hoy' : `Vence el ${fechaTexto(fecha)}`}</>);
/** Lista de barras con su monto, para comparar de un vistazo. */
export function Barras({ datos, vacio }: { datos: { nombre: string; total: number; detalle?: string }[]; vacio: string }) {
  const mayor = Math.max(...datos.map((d) => d.total), 1);
  return datos.length ? <ul className="barras">{datos.map((d) => <li key={d.nombre}><div><span>{d.nombre || 'Sin categoría'}{d.detalle && <small> {d.detalle}</small>}</span><Dinero v={d.total} /></div><Barra valor={d.total} total={mayor} /></li>)}</ul> : <p className="suave">{vacio}</p>;
}

export function EditorProducto({ producto, nombre = '', cerrar, listo }: { producto?: Producto; nombre?: string; cerrar: () => void; listo?: (id: number) => void }) {
  const { empresa } = usarNegocio();
  const accion = usarAccion();
  const categorias = [...new Set((usar<Producto[]>('/productos').data ?? []).map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const campos: Campo[] = [
    { n: 'nombre', e: 'Nombre', t: 'texto', max: 120 },
    { n: 'codigo', e: 'Código', t: 'texto', max: 60, opcional: true, media: true, ayuda: 'Puede leerlo con el lector de barras.' }, { n: 'categoria', e: 'Categoría', t: 'texto', max: 60, opcional: true, media: true, sugerencias: categorias },
    { n: 'precio', e: empresa.cobra_iva ? 'Precio de venta, con IVA' : 'Precio de venta', t: 'monto', media: true }, { n: 'costo', e: empresa.cobra_iva ? 'Costo, sin IVA' : 'Costo', t: 'monto', media: true, opcional: true, ayuda: 'Se actualiza con cada compra.' },
    { n: 'tasa', e: 'IVA', t: 'lista', op: TASAS.map((t) => [t, nombreTasa(t)]), media: true, si: () => Boolean(empresa.cobra_iva) }, { n: 'unidad', e: 'Se vende por', t: 'texto', max: 20, media: true, sugerencias: UNIDADES },
    { n: 'inventario', e: 'Llevar inventario', t: 'si', ayuda: 'Apáguelo para servicios o cosas que no se cuentan.' },
    { n: 'inicial', e: 'Cuánto tiene ahora', t: 'cantidad', media: true, opcional: true, si: (v) => Boolean(v.inventario) && !producto }, { n: 'minimo', e: 'Avisar cuando queden', t: 'cantidad', media: true, opcional: true, si: (v) => Boolean(v.inventario) },
    { n: 'nota', e: 'Nota', t: 'nota', opcional: true }, { n: 'activo', e: 'Activo', t: 'si', ayuda: 'Desactivado no aparece al facturar.', si: () => Boolean(producto) },
  ];
  const x = producto ?? { nombre, codigo: '', categoria: '', precio: 0, costo: 0, tasa: 1300, unidad: 'unidad', inventario: 1, minimo: 0, nota: '', activo: 1 };
  return <Ventana titulo={producto ? 'Editar producto' : 'Producto nuevo'} cerrar={cerrar}><Formulario campos={campos} cerrar={cerrar} ocupado={accion.isPending} boton="Guardar"
    inicial={{ nombre: x.nombre, codigo: x.codigo, categoria: x.categoria, precio: x.precio, costo: x.costo, tasa: x.tasa, unidad: x.unidad, inventario: Boolean(x.inventario), minimo: x.minimo, nota: x.nota, activo: Boolean(x.activo), ...(producto ? {} : { inicial: 0 }) }}
    guardar={(v) => accion.mutate({ ruta: producto ? `/productos/${producto.id}` : '/productos', metodo: producto ? 'PUT' : 'POST', cuerpo: v, listo: 'Producto guardado' }, { onSuccess: (r) => { cerrar(); listo?.(Number(r.id)); } })} /></Ventana>;
}
export function EditorCliente({ cliente, cerrar, listo }: { cliente?: Cliente; cerrar: () => void; listo?: (id: number) => void }) {
  const { admin } = usarNegocio();
  const accion = usarAccion();
  const x = cliente ?? { nombre: '', cedula: '', telefono: '', correo: '', direccion: '', limite: 0, nota: '', activo: 1 };
  return <Ventana titulo={cliente ? 'Editar cliente' : 'Cliente nuevo'} cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Guardar"
    campos={[{ n: 'nombre', e: 'Nombre', t: 'texto' }, { n: 'telefono', e: 'Teléfono', t: 'texto', max: 30, opcional: true, media: true }, { n: 'cedula', e: 'Cédula', t: 'texto', max: 30, opcional: true, media: true }, { n: 'correo', e: 'Correo', t: 'correo', max: 200, opcional: true }, { n: 'direccion', e: 'Dirección', t: 'texto', max: 200, opcional: true },
      { n: 'limite', e: 'Límite de crédito', t: 'monto', opcional: true, si: () => admin, ayuda: 'Lo más que puede deber. En blanco, sin límite.' }, { n: 'nota', e: 'Nota', t: 'nota', opcional: true }, { n: 'activo', e: 'Activo', t: 'si', ayuda: 'Desactivado no aparece al facturar.', si: () => Boolean(cliente) }]}
    inicial={{ nombre: x.nombre, telefono: x.telefono, cedula: x.cedula, correo: x.correo, direccion: x.direccion, limite: x.limite, nota: x.nota, activo: Boolean(x.activo) }}
    guardar={(v) => accion.mutate({ ruta: cliente ? `/clientes/${cliente.id}` : '/clientes', metodo: cliente ? 'PUT' : 'POST', cuerpo: v, listo: 'Cliente guardado' }, { onSuccess: (r) => { cerrar(); listo?.(Number(r.id)); } })} /></Ventana>;
}
export function EditorProveedor({ proveedor, cerrar, listo }: { proveedor?: Proveedor; cerrar: () => void; listo?: (id: number) => void }) {
  const accion = usarAccion();
  const x = proveedor ?? { nombre: '', cedula: '', telefono: '', correo: '', contacto: '', nota: '', activo: 1 };
  return <Ventana titulo={proveedor ? 'Editar proveedor' : 'Proveedor nuevo'} cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Guardar"
    campos={[{ n: 'nombre', e: 'Nombre', t: 'texto' }, { n: 'contacto', e: 'Persona de contacto', t: 'texto', opcional: true }, { n: 'telefono', e: 'Teléfono', t: 'texto', max: 30, opcional: true, media: true }, { n: 'cedula', e: 'Cédula', t: 'texto', max: 30, opcional: true, media: true }, { n: 'correo', e: 'Correo', t: 'correo', max: 200, opcional: true }, { n: 'nota', e: 'Nota', t: 'nota', opcional: true }, { n: 'activo', e: 'Activo', t: 'si', si: () => Boolean(proveedor) }]}
    inicial={{ nombre: x.nombre, contacto: x.contacto, telefono: x.telefono, cedula: x.cedula, correo: x.correo, nota: x.nota, activo: Boolean(x.activo) }}
    guardar={(v) => accion.mutate({ ruta: proveedor ? `/proveedores/${proveedor.id}` : '/proveedores', metodo: proveedor ? 'PUT' : 'POST', cuerpo: v, listo: 'Proveedor guardado' }, { onSuccess: (r) => { cerrar(); listo?.(Number(r.id)); } })} /></Ventana>;
}

/** Abono de un cliente: a una factura o a todo lo que debe. */
export function Abonar({ cliente_id, cliente, saldo, toca, venta, cerrar, listo }: { cliente_id: number; cliente: string; saldo: number; /** Lo atrasado o el próximo pago: es lo que se propone cobrar. */ toca: number; venta?: { id: number; numero: string }; cerrar: () => void; listo: (recibo: number) => void }) {
  const { admin } = usarNegocio();
  const accion = usarAccion();
  const [llave] = useState(() => crypto.randomUUID());
  return <Ventana titulo={`Abono de ${cliente}`} cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Registrar abono" inicial={{ monto: toca, medio: 'efectivo', fecha: hoy(), nota: '' }}
    campos={[{ n: 'monto', e: 'Cuánto paga', t: 'monto', grande: true, ayuda: <>Ahora le toca <Dinero v={toca} />. {venta ? `Debe de la factura ${venta.numero}` : 'Debe en total'}: <Dinero v={saldo} />.{!venta && ' Se aplica primero a lo que vence antes.'}</> }, { n: 'medio', e: 'Forma de pago', t: 'lista', op: OPCIONES_MEDIO, media: true }, { n: 'fecha', e: 'Fecha', t: 'fecha', media: true, si: () => admin }, { n: 'nota', e: 'Nota', t: 'texto', max: 300, opcional: true }]}
    guardar={(v) => accion.mutate({ ruta: '/cobranza', cuerpo: { ...v, llave, cliente_id, venta_id: venta?.id ?? null }, listo: 'Abono registrado' }, { onSuccess: (r) => { cerrar(); listo(Number(r.id)); } })} /></Ventana>;
}
/** Anular pide siempre el motivo: queda en la bitácora. */
export function Anular({ que, ruta, children, cerrar }: { que: string; ruta: string; children: ReactNode; cerrar: () => void }) {
  const accion = usarAccion();
  return <Ventana titulo={`Anular ${que}`} cerrar={cerrar}><Formulario cerrar={cerrar} ocupado={accion.isPending} boton="Anular" inicial={{ motivo: '' }} extra={() => <p className="nota-aviso">{children}</p>} campos={[{ n: 'motivo', e: 'Motivo', t: 'texto', max: 200 }]} guardar={(v) => accion.mutate({ ruta, cuerpo: v, listo: 'Quedó anulada' }, { onSuccess: cerrar })} /></Ventana>;
}
