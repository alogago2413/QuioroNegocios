// Cada documento se pide completo y se muestra en el mismo visor. El generador de PDF se carga solo al usarlo.
import { pedir } from '../api.ts';
import { usarNegocio } from '../contexto.ts';
import type { ClienteDetalle, Cotizacion, Recibo, Venta, VentasDe } from '../tipos.ts';
import { CompartirPdf } from './compartir-pdf.tsx';

export function VerFactura({ id, numero, cerrar }: { id: number; numero: string; cerrar: () => void }) {
  const { empresa } = usarNegocio();
  return <CompartirPdf comprobante titulo={`${numero.startsWith('DEV-') ? 'Devolución' : 'Factura'} ${numero}`} cerrar={cerrar} preparar={async () => { const [m, v] = await Promise.all([import('../pdf.ts'), pedir<Venta>(`/ventas/${id}`)]); return m.pdfFactura(v, empresa); }} />;
}
export function VerCotizacion({ q, cerrar }: { q: Cotizacion; cerrar: () => void }) {
  const { empresa } = usarNegocio();
  return <CompartirPdf titulo={`Cotización ${q.numero}`} cerrar={cerrar} preparar={async () => (await import('../pdf.ts')).pdfCotizacion(q, empresa)} />;
}
export function VerRecibo({ id, cerrar }: { id: number; cerrar: () => void }) {
  const { empresa } = usarNegocio();
  return <CompartirPdf comprobante titulo={`Recibo de ${empresa.nombre}`} ventana="Recibo de abono" cerrar={cerrar} preparar={async () => { const [m, r] = await Promise.all([import('../pdf.ts'), pedir<Recibo>(`/cobranza/recibos/${id}`)]); return m.pdfRecibo(r, empresa); }} />;
}
export function VerVendedores({ lista, desde, hasta, cerrar }: { lista: VentasDe[]; desde: string; hasta: string; cerrar: () => void }) {
  const { empresa } = usarNegocio();
  return <CompartirPdf titulo={`Ventas por vendedor del ${desde} al ${hasta}`} ventana="Ventas por vendedor" cerrar={cerrar} preparar={async () => (await import('../pdf.ts')).pdfVendedores(lista, desde, hasta, empresa)} />;
}
export function VerEstado({ cliente, cerrar }: { cliente: ClienteDetalle; cerrar: () => void }) {
  const { empresa } = usarNegocio();
  return <CompartirPdf titulo={`Estado de cuenta de ${cliente.nombre}`} ventana="Estado de cuenta" cerrar={cerrar} preparar={async () => (await import('../pdf.ts')).pdfEstado(cliente, empresa)} />;
}
