import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import {
  Banknote, Building2, ChartNoAxesColumn, CircleUserRound, FileText, HandCoins, House, LogOut, MapPin, Menu, Package, PanelLeftClose, PanelLeftOpen, Plus, ReceiptText, ScrollText, ShoppingCart, Store, Tags, Truck, Users, Wallet, X, CalendarClock, type LucideIcon,
} from 'lucide-react';
import type { Empresa, Usuario } from './tipos.ts';
import { Inactividad, salir } from './ui/inactividad.tsx';

type Enlace = [string, string, LucideIcon];
const VENTAS: Enlace[] = [['/', 'Resumen', House], ['/ventas', 'Facturas', ReceiptText], ['/cotizaciones', 'Cotizaciones', FileText], ['/por-cobrar', 'Por cobrar', HandCoins], ['/clientes', 'Clientes', Users]];
const PRODUCTOS: Enlace = ['/productos', 'Productos', Package];
const COMPRAS: Enlace[] = [['/categorias', 'Categorías', Tags], ['/compras', 'Compras', ShoppingCart], ['/proveedores', 'Proveedores', Truck]];
const DINERO: Enlace[] = [['/gastos', 'Gastos e ingresos', Wallet], ['/por-pagar', 'Por pagar', CalendarClock], ['/caja', 'Caja del día', Banknote], ['/reportes', 'Reportes', ChartNoAxesColumn]];
const SUPER: Enlace[] = [['/empresas', 'Empresas', Building2], ['/accesos', 'Accesos', MapPin], ['/bitacora', 'Bitácora', ScrollText]];
export const Logo = ({ grande }: { grande?: boolean }) => (
  <span className="logo"><img src={grande ? '/logo.svg' : '/icono.svg'} alt="" /><span>Quioro<small>Negocios</small></span></span>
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
          {factura ? <button type="button" className="mas" onClick={() => navegar('/facturar')} ><i><Plus size={24} aria-hidden /></i><span>Facturar</span></button> : enlace(['/ventas', 'Facturas', ReceiptText])}
          {enlace(['/por-cobrar', 'Por cobrar', HandCoins])}
          <button type="button" onClick={() => setMenu(true)} aria-expanded={menu}><Menu size={19} aria-hidden /><span>Más</span></button></>}
      </nav>
      <Inactividad />
    </div>
  );
}
