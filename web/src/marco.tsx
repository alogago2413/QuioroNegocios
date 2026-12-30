import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import {
  Banknote, Building2, ChartNoAxesColumn, CircleUserRound, HandCoins, House, LogOut, MapPin, Menu, Package, PanelLeftClose, PanelLeftOpen, Plus, ReceiptText, ScrollText, ShoppingCart, Store, Tags, Truck, Users, Wallet, X, CalendarClock, type LucideIcon,
} from 'lucide-react';
import type { Empresa, Usuario } from './tipos.ts';
import { Inactividad, salir } from './ui/inactividad.tsx';

type Enlace = [string, string, LucideIcon];
const VENTAS: Enlace[] = [['/', 'Resumen', House], ['/ventas', 'Facturas', ReceiptText], ['/por-cobrar', 'Por cobrar', HandCoins], ['/clientes', 'Clientes', Users]];
const PRODUCTOS: Enlace = ['/productos', 'Productos', Package];
const COMPRAS: Enlace[] = [['/categorias', 'Categorías', Tags], ['/compras', 'Compras', ShoppingCart], ['/proveedores', 'Proveedores', Truck]];
const DINERO: Enlace[] = [['/gastos', 'Gastos e ingresos', Wallet], ['/por-pagar', 'Por pagar', CalendarClock], ['/caja', 'Caja del día', Banknote], ['/reportes', 'Reportes', ChartNoAxesColumn]];
const SUPER: Enlace[] = [['/empresas', 'Empresas', Building2], ['/accesos', 'Accesos', MapPin], ['/bitacora', 'Bitácora', ScrollText]];
const TUCAN = <><path className="pico" d="M29 17C46 14 57 23 57 38C52 33 43 32 30 33Z" /><path className="bajo" d="M31 36C42 35 49 36 53 40C46 43 38 44 30 43Z" /><path className="cabeza" d="M26 15A15 15 0 0 1 33 43C33 49 29 53 22 55H9V32A17 17 0 0 1 26 15Z" /><circle className="oscuro" cx="25" cy="28" r="3.6" /></>;
/** El tucán grande de la entrada, asomado entre hojas. */
export const Tucan = () => <svg className="tucan" viewBox="0 0 120 84" aria-hidden><path className="hoja" d="M4 84C-2 52 12 26 42 14C46 44 34 70 4 84Z" /><path className="hoja clara" d="M120 84C92 82 76 68 72 44C98 44 116 58 120 84Z" /><path className="nervio" d="M4 84C14 56 26 34 42 14M120 84C104 66 90 54 72 44" /><g transform="translate(12 -8) scale(1.68)">{TUCAN}<circle className="cabeza" cx="26.200" cy="26.800" r="1" /></g></svg>;
export const Logo = () => (
  <span className="logo"><svg viewBox="0 0 64 64" width="42" aria-hidden><rect width="64" height="64" rx="16" />{TUCAN}</svg><span>Quioro<small>Negocios</small></span></span>
);

export function Marco({ usuario, empresa, children }: { usuario: Usuario; empresa: Empresa | null; children: ReactNode }) {
  const [menu, setMenu] = useState(false);
  // Angosto: solo iconos. Queda como la persona lo dejó en este equipo.
  const [angosto, setAngosto] = useState(() => localStorage.getItem('negocios-menu') === 'angosto');
  const cambiarAncho = () => { localStorage.setItem('negocios-menu', angosto ? 'ancho' : 'angosto'); setAngosto(!angosto); };
  const navegar = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [pathname]);
  const { rol } = usuario;
  const grupos: [string, Enlace[]][] = rol === 'superadmin' ? [['', SUPER]] : rol === 'vendedor' ? [['', [...VENTAS, PRODUCTOS]]]
    : [['', VENTAS], ['Inventario', [PRODUCTOS, ...COMPRAS]], ['Dinero', DINERO.filter(([a]) => a !== '/caja' || empresa?.usa_caja)], ...(rol === 'admin' ? [['Configuración', [['/empresa', 'Mi empresa', Store]]] as [string, Enlace[]]] : [])];
  const factura = rol === 'admin' || rol === 'vendedor';
  const enlace = ([a, t, I]: Enlace) => <NavLink key={a} to={a} end={a === '/'} title={angosto ? t : undefined}><I size={18} aria-hidden /><span>{t}</span></NavLink>;
  return (
    <div className="marco" data-angosto={angosto || undefined}>
      <a className="saltar" href="#contenido">Ir al contenido</a>
      <aside className="lado" data-abierto={menu || undefined}>
        <div className="lado-alto"><Logo /><button type="button" className="icono solo-movil" onClick={() => setMenu(false)} aria-label="Cerrar menú"><X size={20} /></button><button type="button" className="icono solo-escritorio" onClick={cambiarAncho} aria-label={angosto ? 'Abrir el menú' : 'Encoger el menú'} title={angosto ? 'Abrir el menú' : 'Encoger el menú'}>{angosto ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</button></div>
        {empresa && <p className="lado-empresa" title={empresa.nombre}>{empresa.nombre}</p>}
        {factura && <button type="button" className="boton primario solo-escritorio" onClick={() => navegar('/facturar')} title={angosto ? 'Facturar' : undefined}><Plus size={18} aria-hidden /><span>Facturar</span></button>}
        <nav aria-label="Principal">{grupos.map(([g, lista]) => <div key={g}>{g && <h2><span>{g}</span></h2>}{lista.map(enlace)}</div>)}</nav>
        <div className="lado-pie">
          {enlace(['/cuenta', usuario.nombre, CircleUserRound])}
          <button type="button" onClick={() => salir()} title={angosto ? 'Salir' : undefined}><LogOut size={18} aria-hidden /><span>Salir</span></button>
        </div>
      </aside>
      <header className="marca-movil"><Logo /></header>
      <main id="contenido">{children}</main>
      <nav className="abajo" aria-label="Accesos rápidos">
        {rol === 'superadmin' ? <>{SUPER.map(enlace)}{enlace(['/cuenta', 'Mi cuenta', CircleUserRound])}<button type="button" onClick={() => salir()}><LogOut size={19} aria-hidden /><span>Salir</span></button></> : <>
          {enlace(['/', 'Resumen', House])}{enlace(['/productos', 'Productos', Package])}
          {factura ? <button type="button" className="mas" onClick={() => navegar('/facturar')} aria-label="Facturar"><Plus size={26} /></button> : enlace(['/ventas', 'Facturas', ReceiptText])}
          {enlace(['/por-cobrar', 'Por cobrar', HandCoins])}
          <button type="button" onClick={() => setMenu(true)} aria-expanded={menu}><Menu size={19} aria-hidden /><span>Más</span></button></>}
      </nav>
      <Inactividad />
    </div>
  );
}
