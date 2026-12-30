import { useRef, type ReactNode } from 'react';
import { IdCard, ImageUp, ScrollText, Store, Users, type LucideIcon } from 'lucide-react';
import { NavLink, useParams } from 'react-router';
import { usar, usarAccion } from '../api.ts';
import { usarNegocio } from '../contexto.ts';
import type { Persona } from '../tipos.ts';
import { avisar } from '../ui/avisos.ts';
import { Carga, Encabezado, Formulario, Vacio } from '../ui/base.tsx';
import { Empleados } from '../ui/empleados.tsx';
import { ListaBitacora, Usuarios, type AccionBitacora } from '../ui/usuarios.tsx';

/** Se achica aquí mismo: un logo de cámara pesa megas y en la factura mide dos centímetros. */
async function achicar(archivo: File): Promise<string> {
  const img = await createImageBitmap(archivo);
  for (const lado of [420, 300, 200]) {
    const escala = Math.min(1, lado / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(img.width * escala)); lienzo.height = Math.max(1, Math.round(img.height * escala));
    lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const datos = lienzo.toDataURL('image/png');
    if (datos.length <= 280_000) return datos;
  }
  throw new Error('No se pudo reducir la imagen.');
}
function Logo() {
  const { empresa } = usarNegocio();
  const accion = usarAccion();
  const ref = useRef<HTMLInputElement>(null);
  const guardar = (logo: string) => accion.mutate({ ruta: '/empresa/logo', metodo: 'PUT', cuerpo: { logo }, listo: logo ? 'Logo guardado' : 'Logo quitado' });
  return <section className="panel"><h2>Logo</h2><div className="logo-empresa">{empresa.logo ? <img src={empresa.logo} alt={`Logo de ${empresa.nombre}`} /> : <span><Store size={30} aria-hidden /></span>}
    <div className="acciones"><input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Logo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) achicar(f).then(guardar, () => avisar('No se pudo leer esa imagen. Pruebe con un PNG o JPG.', 'error')); }} /><button type="button" className="boton" disabled={accion.isPending} onClick={() => ref.current?.click()}><ImageUp size={16} aria-hidden />{empresa.logo ? 'Cambiar' : 'Subir logo'}</button>{empresa.logo && <button type="button" className="boton texto-peligro" disabled={accion.isPending} onClick={() => guardar('')}>Quitar</button>}</div></div><small>Sale en las facturas, los recibos y los estados de cuenta.</small></section>;
}
function Datos() {
  const { empresa: e } = usarNegocio();
  const accion = usarAccion();
  return <><section className="panel"><h2>Datos del negocio</h2><Formulario boton="Guardar datos" ocupado={accion.isPending} inicial={{ nombre: e.nombre, cedula: e.cedula, telefono: e.telefono, correo: e.correo, direccion: e.direccion, como_pagar: e.como_pagar, pie: e.pie, prefijo: e.prefijo, cobra_iva: Boolean(e.cobra_iva), vende_sin_existencia: Boolean(e.vende_sin_existencia), usa_caja: Boolean(e.usa_caja) }}
    campos={[{ n: 'nombre', e: 'Nombre del negocio', t: 'texto' }, { n: 'cedula', e: 'Cédula', t: 'texto', max: 30, opcional: true, media: true }, { n: 'telefono', e: 'Teléfono', t: 'texto', max: 30, opcional: true, media: true }, { n: 'correo', e: 'Correo', t: 'correo', max: 200, opcional: true }, { n: 'direccion', e: 'Dirección', t: 'texto', max: 200, opcional: true },
      { n: 'como_pagar', e: 'Cómo le pueden pagar', t: 'texto', max: 300, opcional: true, ayuda: 'Por ejemplo, su SINPE. Sale en las facturas a crédito y los estados de cuenta.' }, { n: 'pie', e: 'Mensaje al final de la factura', t: 'texto', max: 200, opcional: true }, { n: 'prefijo', e: 'Letras antes del número de factura', t: 'texto', max: 8, opcional: true, ayuda: 'Con F- la próxima se ve como F-000001.' },
      { n: 'cobra_iva', e: 'Calcular IVA', t: 'si', ayuda: 'La factura lo muestra aparte. En cada producto se indica si lleva y cuánto. Apagado, no se calcula en ninguno.' }, { n: 'vende_sin_existencia', e: 'Vender aunque el inventario diga que no hay', t: 'si', ayuda: 'La existencia queda en negativo hasta que registre la compra.' },
      { n: 'usa_caja', e: 'Llevar la caja del día', t: 'si', ayuda: 'Agrega al menú lo que entró y salió cada día, y ayuda a cuadrar el efectivo.' }]}
    guardar={(v) => accion.mutate({ ruta: '/empresa', metodo: 'PUT', cuerpo: v, listo: 'Datos guardados' })} /></section><Logo /></>;
}
function Gente() { const { usuario, empresa } = usarNegocio(); const { data, error } = usar<Persona[]>('/empresa/usuarios'); return data ? <Usuarios lista={data} empresa={empresa.nombre} base="/empresa/usuarios" yo={usuario.id} /> : <Carga error={error} />; }
function Bitacora() { const { data, error } = usar<AccionBitacora[]>('/empresa/bitacora'); return data ? <section className="panel"><h2>Bitácora</h2><p className="suave">Anulaciones, ajustes y cambios importantes.</p>{data.length ? <ListaBitacora lista={data} /> : <Vacio titulo="Todavía no hay nada" />}</section> : <Carga error={error} />; }

export default function MiEmpresa() {
  const { empresa } = usarNegocio();
  const { seccion = '' } = useParams();
  const secciones: [string, string, LucideIcon, ReactNode][] = [['', 'Datos', Store, <Datos />], ['usuarios', 'Usuarios', Users, <Gente />], ['empleados', 'Empleados', IdCard, <Empleados />], ['bitacora', 'Bitácora', ScrollText, <Bitacora />]];
  const actual = secciones.find(([k]) => k === seccion) ?? secciones[0]!;
  return <><Encabezado titulo="Mi empresa" bajada={empresa.nombre} /><div className="perfil"><nav aria-label="Secciones">{secciones.map(([k, t, I]) => <NavLink key={k} end to={k ? `/empresa/${k}` : '/empresa'}><I size={17} aria-hidden />{t}</NavLink>)}</nav><div className="pila" key={actual[0]} style={seccion ? { maxWidth: 'none' } : undefined}>{actual[3]}</div></div></>;
}
