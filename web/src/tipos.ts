import type { CuotaVista, Forma, Medio, Rol } from '../../shared/negocio.ts';
export interface Usuario { id: number; usuario: string; correo: string; nombre: string; rol: Rol | 'superadmin'; empresa_id: number | null; temporal: number }
export interface Empresa { nombre: string; cedula: string; telefono: string; correo: string; direccion: string; logo: string; cobra_iva: number; vende_sin_existencia: number; usa_caja: number; prefijo: string; como_pagar: string; pie: string }
export interface Estado { usuario: Usuario | null; empresa: Empresa | null; falta_superadmin: boolean; olvido: boolean }
export interface Producto { id: number; codigo: string; barras: string; nombre: string; categoria_id: number; categoria: string; unidad: string; precio: number; costo: number; tasa: number; inventario: number; existencia: number; minimo: number; activo: number; nota: string }
export interface Categoria { id: number; nombre: string; letras: string; siguiente: number; productos: number }
export interface MovInventario { id: number; fecha: string; tipo: string; cantidad: number; queda: number; detalle: string; venta_id: number | null; compra_id: number | null; usuario: string }
interface Contacto { id: number; nombre: string; cedula: string; telefono: string; correo: string; activo: number; nota: string; saldo: number }
export interface Cliente extends Contacto { direccion: string; limite: number; vencido: number }
export interface Proveedor extends Contacto { contacto: string }
export interface VentaFila { id: number; numero: string; cliente: string; fecha: string; hora: string; tipo: 'contado' | 'credito'; total: number; saldo: number; anulada: string; /** Quién vendió. */ vendedor: string; /** En una devolución, la factura de donde salió. */ devuelve_id: number | null }
export interface Linea { id: number; producto_id: number; codigo: string; nombre: string; unidad: string; cantidad: number; precio: number; descuento: number; tasa: number; impuesto: number; total: number; costo: number }
export interface Cobro { id: number; fecha: string; monto: number; medio: Medio; anulado: number; recibo_id: number | null; recibo: string | null }
export interface Venta extends VentaFila { cliente_id: number | null; empleado_id: number | null; /** Quién la registró. */ usuario: string; subtotal: number; descuento: number; impuesto: number; costo: number; prima: number; forma: Forma | ''; nota: string; motivo: string; rebajado: number; reembolso: number; medio_reembolso: Medio | ''; devuelve: { id: number; numero: string } | null; devoluciones: { id: number; numero: string; fecha: string; total: number; reembolso: number; anulada: string }[];
  contacto: { cedula: string; telefono: string; correo: string; direccion: string } | null; lineas: (Linea & { devuelto: number })[]; cuotas: CuotaVista[]; cobros: Cobro[] }
export interface CotizacionFila { id: number; numero: string; cliente: string; fecha: string; vence: string; total: number; usuario: string; estado: 'pendiente' | 'facturada' | 'vencida' }
export interface Cotizacion extends CotizacionFila { cliente_id: number | null; subtotal: number; descuento: number; impuesto: number; nota: string; factura: { id: number; numero: string } | null; contacto: Venta['contacto']; lineas: Omit<Linea, 'costo'>[] }
export interface Pendiente { id: number; numero: string; cliente_id: number; cliente: string; telefono: string; fecha: string; total: number; saldo: number; vencido: number; proxima: string | null; faltan: { fecha: string; monto: number }[] }
export interface ReciboFila { id: number; numero: string; fecha: string; monto: number; medio: Medio; anulado: string }
export interface Recibo extends ReciboFila { cliente_id: number; cliente: string; saldo_antes: number; saldo_despues: number; nota: string; usuario: string; aplicado: { id: number; numero: string; monto: number }[] }
export interface ClienteDetalle extends Cliente { deben: Pendiente[]; ventas: VentaFila[]; recibos: ReciboFila[] }
export interface CompraFila { id: number; numero: string; proveedor: string; factura: string; fecha: string; vence: string; tipo: 'contado' | 'credito'; total: number; saldo: number; anulada: string }
export interface Compra extends CompraFila { proveedor_id: number; subtotal: number; descuento: number; impuesto: number; nota: string; motivo: string; usuario: string; lineas: Linea[]; pagos: { id: number; fecha: string; monto: number; medio: Medio; nota: string; anulado: number; usuario: string }[] }
export interface Gasto { id: number; tipo: 'gasto' | 'ingreso'; fecha: string; concepto: string; categoria: string; monto: number; medio: Medio; pagado: string; vence: string; nota: string; usuario: string }
export interface PorPagar { id: number; que: 'compra' | 'gasto'; nombre: string; detalle: string; fecha: string; vence: string; total: number; saldo: number; vencido: boolean }
/** `usuario` y `rol` solo los recibe el administrador, y vienen vacíos en quien no entra al sistema. */
export interface Empleado { id: number; nombre: string; activo: number; user_id: number | null; telefono?: string; usuario?: string | null; rol?: Rol | null }
export interface VentasDe { id: number | null; nombre: string; cuantas: number; total: number; contado: number; credito: number; descuento: number; devuelto: number; ganancia: number; pendiente: number }
export interface Persona { id: number; usuario: string; correo: string; nombre: string; rol: Rol; estado: 'activo' | 'bloqueado'; creado: string; ultimo_ingreso: string | null; con_clave: number }
