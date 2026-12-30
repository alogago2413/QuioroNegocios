import '@fontsource-variable/hanken-grotesk';
import './estilos.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { consultas, usar } from './api.ts';
import { Contexto } from './contexto.ts';
import { Marco } from './marco.tsx';
import { Acceso } from './pages/acceso.tsx';
import type { Estado } from './tipos.ts';
import { Avisos, Carga } from './ui/base.tsx';

// Si se publicó otra versión, las páginas viejas ya no existen: se recarga una vez.
window.addEventListener('vite:preloadError', (e) => {
  if (Date.now() - Number(sessionStorage.getItem('recarga') ?? 0) < 10_000) return;
  e.preventDefault();
  sessionStorage.setItem('recarga', String(Date.now()));
  window.location.reload();
});

const Inicio = lazy(() => import('./pages/inicio.tsx'));
const Facturar = lazy(() => import('./pages/facturar.tsx'));
const Ventas = lazy(() => import('./pages/ventas.tsx'));
const Venta = lazy(() => import('./pages/venta.tsx'));
const Cotizaciones = lazy(() => import('./pages/cotizaciones.tsx'));
const Cotizacion = lazy(() => import('./pages/cotizacion.tsx'));
const PorCobrar = lazy(() => import('./pages/por-cobrar.tsx'));
const Clientes = lazy(() => import('./pages/clientes.tsx'));
const Cliente = lazy(() => import('./pages/cliente.tsx'));
const Productos = lazy(() => import('./pages/productos.tsx'));
const Producto = lazy(() => import('./pages/producto.tsx'));
const ProductosSubir = lazy(() => import('./pages/productos-subir.tsx'));
const ProductoEditar = lazy(() => import('./pages/producto-editar.tsx'));
const Categorias = lazy(() => import('./pages/categorias.tsx'));
const Compras = lazy(() => import('./pages/compras.tsx'));
const NuevaCompra = lazy(() => import('./pages/compra-nueva.tsx'));
const Compra = lazy(() => import('./pages/compra.tsx'));
const Proveedores = lazy(() => import('./pages/proveedores.tsx'));
const Gastos = lazy(() => import('./pages/gastos.tsx'));
const PorPagar = lazy(() => import('./pages/por-pagar.tsx'));
const Caja = lazy(() => import('./pages/caja.tsx'));
const Reportes = lazy(() => import('./pages/reportes.tsx'));
const MiEmpresa = lazy(() => import('./pages/empresa.tsx'));
const Cuenta = lazy(() => import('./pages/cuenta.tsx'));
const Empresas = lazy(() => import('./pages/admin.tsx'));
const Accesos = lazy(() => import('./pages/admin-registros.tsx').then((m) => ({ default: m.Accesos })));
const Bitacora = lazy(() => import('./pages/admin-registros.tsx').then((m) => ({ default: m.Bitacora })));

function App() {
  const { data, error } = usar<Estado>('/acceso/estado');
  if (!data) return <main className="centro"><Carga error={error} /></main>;
  const { usuario, empresa } = data;
  if (!usuario || usuario.temporal || (window.location.hash && window.location.pathname === '/restablecer')) return <Acceso estado={data} />;
  if (!empresa) return (
    <Marco usuario={usuario} empresa={null}><Suspense fallback={<Carga />}><Routes>
      <Route path="/empresas/:id?" element={<Empresas />} />
      <Route path="/accesos" element={<Accesos />} />
      <Route path="/bitacora" element={<Bitacora />} />
      <Route path="/cuenta" element={<Cuenta usuario={usuario} />} />
      <Route path="*" element={<Navigate to="/empresas" replace />} />
    </Routes></Suspense></Marco>
  );
  const vende = usuario.rol !== 'consulta', negocio = usuario.rol !== 'vendedor', admin = usuario.rol === 'admin';
  return (
    <Contexto value={{ usuario, empresa }}><Marco usuario={usuario} empresa={empresa}><Suspense fallback={<Carga />}><Routes>
      <Route path="/" element={<Inicio />} />
      {vende && <Route path="/facturar" element={<Facturar />} />}
      <Route path="/ventas" element={<Ventas />} />
      <Route path="/ventas/:id" element={<Venta />} />
      <Route path="/cotizaciones" element={<Cotizaciones />} />
      <Route path="/cotizaciones/:id" element={<Cotizacion />} />
      <Route path="/por-cobrar" element={<PorCobrar />} />
      <Route path="/clientes" element={<Clientes />} />
      <Route path="/clientes/:id" element={<Cliente />} />
      <Route path="/productos" element={<Productos />} />
      <Route path="/productos/:id" element={<Producto />} />
      {admin && <><Route path="/productos/subir" element={<ProductosSubir />} /><Route path="/productos/nuevo" element={<ProductoEditar />} /><Route path="/productos/:id/editar" element={<ProductoEditar />} /></>}
      {negocio && <>
        <Route path="/categorias" element={<Categorias />} />
        <Route path="/compras" element={<Compras />} />
        {admin && <Route path="/compras/nueva" element={<NuevaCompra />} />}
        <Route path="/compras/:id" element={<Compra />} />
        <Route path="/proveedores/:id?" element={<Proveedores />} />
        <Route path="/gastos" element={<Gastos />} />
        <Route path="/por-pagar" element={<PorPagar />} />
        {empresa.usa_caja === 1 && <Route path="/caja" element={<Caja />} />}
        <Route path="/reportes" element={<Reportes />} />
      </>}
      {admin && <Route path="/empresa/:seccion?" element={<MiEmpresa />} />}
      <Route path="/cuenta" element={<Cuenta usuario={usuario} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense></Marco></Contexto>
  );
}
createRoot(document.getElementById('raiz')!).render(
  <StrictMode><QueryClientProvider client={consultas}><BrowserRouter><App /><Avisos /></BrowserRouter></QueryClientProvider></StrictMode>,
);
