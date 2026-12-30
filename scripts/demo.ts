// Levanta el sistema con una base aparte (data/demo.db) y datos ficticios, en el puerto 8890.
// Cada vez se crea de nuevo. No toca su base real. La contraseña se genera al azar o se toma de DEMO_CLAVE.
import { randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
if (process.env.NODE_ENV === 'production') throw new Error('La demostración no se usa en producción.');
for (const s of ['', '-wal', '-shm']) rmSync(`data/demo.db${s}`, { force: true });
// Sin correo de salida: la demostración nunca escribe a nadie.
Object.assign(process.env, { DATABASE_URL: 'file:./data/demo.db', HOST: '127.0.0.1', PORT: '8890', PUBLIC_URL: '', SMTP_HOST: '', SMTP_USER: '' });
const { crearApp } = await import('../server/app.ts');
const { migrar } = await import('../server/db.ts');
const { prepararCodigoInicial } = await import('../server/routes/acceso.ts');
const { hoy, sumarDias } = await import('../shared/fechas.ts');

await migrar();
const app = crearApp();
const clave = process.env.DEMO_CLAVE || `Demo-${randomBytes(9).toString('base64url')}-1`;
/** Todo entra por la API: la demostración cumple las mismas reglas que el uso real. */
function sesion() {
  let cookie = '';
  return async (ruta: string, cuerpo: unknown, method = 'POST'): Promise<{ id: number; clave: string; usuario: string }> => {
    const r = await app.request(`/api${ruta}`, { method, headers: { 'content-type': 'application/json', 'x-quioro': '1', cookie }, body: JSON.stringify(cuerpo) });
    const datos = await r.json() as { id: number; clave: string; usuario: string; error?: string };
    if (!r.ok) throw new Error(`${ruta}: ${datos.error}`);
    cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return datos;
  };
}
const sup = sesion();
await sup('/acceso/inicial', { codigo: await prepararCodigoInicial(), nombre: 'Administración', correo: 'super@negocios.test', clave, confirmar: clave });
async function entrar(temporal: string, usuario: string) {
  const s = sesion();
  await s('/acceso/entrar', { usuario, clave: temporal });
  await s('/acceso/estrenar', { clave, confirmar: clave });
  return s;
}
/** Crea la empresa y le agrega su administrador. */
async function empresa(nombre: string, cedula: string, telefono: string, nombre_admin: string, apellidos: string, correo: string) {
  const { id } = await sup('/admin/empresas', { nombre, cedula, telefono });
  const { clave, usuario } = await sup(`/admin/empresas/${id}/usuarios`, { nombre: nombre_admin, apellidos, correo, rol: 'admin' });
  return { id, clave, usuario };
}
const pulperia = await empresa('Pulpería La Esquina', '3-101-000000', '2222-0000', 'Rosa', 'Jiménez', 'rosa@negocios.test');
await empresa('Ferretería El Tornillo', '', '', 'Marco', 'Arias', 'marco@negocios.test');
const cerrada = await empresa('Bazar Luna', '', '', 'Luna', 'Vega', 'luna@negocios.test');
await sup(`/admin/empresas/${cerrada.id}/estado`, { estado: 'suspendida' }, 'PUT');

const rosa = await entrar(pulperia.clave, pulperia.usuario);
await rosa('/empresa', { nombre: 'Pulpería La Esquina', cedula: '3-101-000000', telefono: '2222-0000', correo: 'ventas@negocios.test', direccion: 'Heredia, 100 metros norte del parque', como_pagar: 'SINPE Móvil 8888-0000', pie: 'Gracias por su compra.', prefijo: 'F-', cobra_iva: true, vende_sin_existencia: false, usa_caja: true }, 'PUT');
const nuevo = await rosa('/empresa/usuarios', { nombre: 'Kevin', apellidos: 'Mora', correo: 'kevin@negocios.test', rol: 'vendedor' });
const kevin = await entrar(nuevo.clave, nuevo.usuario);
await rosa('/empresa/usuarios', { nombre: 'Carla', apellidos: 'Solís', correo: 'conta@negocios.test', rol: 'consulta' });

const { id: lucia } = await rosa('/empleados', { nombre: 'Lucía Brenes', telefono: '8888-0020' });

let semilla = 11;
const azar = (n: number) => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return Math.floor(semilla / 4096) % n; };
const col = (n: number) => n * 100;
const dia = (atras: number) => sumarDias(hoy(), -atras);
const llave = () => crypto.randomUUID();
/** Nombre, categoría, costo sin IVA, precio con IVA, tarifa, cuántas hay, mínimo y unidad. */
const LISTA: [string, string, number, number, number, number, number, string?][] = [
  ['Arroz 1 kg', 'Abarrotes', 780, 990, 100, 120, 20], ['Frijoles negros 800 g', 'Abarrotes', 890, 1_150, 100, 95, 20], ['Azúcar 1 kg', 'Abarrotes', 640, 820, 100, 110, 15], ['Aceite 1 litro', 'Abarrotes', 1_350, 1_750, 100, 70, 10],
  ['Café molido 500 g', 'Abarrotes', 2_300, 3_100, 100, 60, 8], ['Leche 1 litro', 'Lácteos', 720, 920, 100, 80, 24], ['Queso tierno', 'Lácteos', 2_900, 4_100, 1300, 35, 5, 'kg'], ['Huevos, cartón de 30', 'Lácteos', 2_250, 2_900, 100, 40, 6],
  ['Refresco 2,5 litros', 'Bebidas', 1_150, 1_750, 1300, 85, 12], ['Agua 600 ml', 'Bebidas', 330, 650, 1300, 130, 24], ['Galletas surtidas', 'Snacks', 640, 1_100, 1300, 70, 10], ['Papas tostadas', 'Snacks', 410, 750, 1300, 90, 12],
  ['Detergente 1 kg', 'Limpieza', 1_480, 2_350, 1300, 45, 6], ['Papel higiénico, 4 rollos', 'Limpieza', 1_020, 1_650, 1300, 60, 10], ['Jabón de baño', 'Limpieza', 420, 790, 1300, 75, 10], ['Recarga de teléfono', 'Servicios', 950, 1_000, 0, 0, 0, 'servicio'],
];
const categorias = new Map<string, number>();
for (const [, nombre] of LISTA) if (!categorias.has(nombre)) categorias.set(nombre, (await rosa('/categorias', { nombre })).id);
const productos: { id: number; precio: number; costo: number; tasa: number; servicio: boolean; nombre: string }[] = [];
for (const [i, [nombre, categoria, costo, precio, tasa, inicial, minimo, unidad = 'unidad']] of LISTA.entries()) {
  const servicio = unidad === 'servicio';
  const { id } = await rosa('/productos', { barras: String(7_440_000_100 + i * 7), nombre, categoria_id: categorias.get(categoria), unidad, precio: col(precio), costo: col(costo), tasa, inventario: !servicio, inicial: servicio ? 0 : inicial * 8000, minimo: minimo * 1000, activo: true, nota: '' });
  productos.push({ id, precio: col(precio), costo: col(costo), tasa, servicio, nombre });
}
const persona = async (nombre: string, telefono: string, limite = 0) => (await rosa('/clientes', { nombre, telefono, limite: col(limite) })).id;
const marta = await persona('Marta Quesada', '8888-0001', 100_000), diego = await persona('Diego Solano', '8888-0002'), ines = await persona('Inés Araya', '8888-0003', 60_000), soda = await persona('Soda El Buen Gusto', '2222-0004', 250_000);
await persona('José Rojas', '');
const prov = async (nombre: string, contacto: string) => (await rosa('/proveedores', { nombre, contacto, telefono: '2222-0010' })).id;
const central = await prov('Distribuidora Central', 'Carlos'), lacteos = await prov('Lácteos del Valle', 'Paola');
const compra = (proveedor_id: number, factura: string, atras: number, lista: [number, number][], x: object = {}) => rosa('/compras', { llave: llave(), proveedor_id, factura, fecha: dia(atras), tipo: 'contado', vence: '', medio: 'transferencia', nota: '', lineas: lista.map(([i, n]) => { const p = productos[i]!; return { producto_id: p.id, cantidad: n * 1000, precio: Math.round(p.costo * (10_000 + p.tasa) / 10_000), descuento: 0, tasa: p.tasa }; }), ...x });
await compra(central, 'DC-1180', 95, [[0, 60], [1, 60], [2, 40], [8, 48]]);
await compra(lacteos, 'LV-310', 60, [[5, 96], [6, 20], [7, 30]]);
await compra(central, 'DC-1244', 34, [[3, 36], [4, 24], [9, 72], [11, 60]]);
await compra(lacteos, 'LV-355', 12, [[5, 72], [7, 20]], { tipo: 'credito', vence: dia(-3) });
const deuda = await compra(central, 'DC-1302', 20, [[0, 40], [10, 30], [12, 24], [13, 30]], { tipo: 'credito', vence: dia(2) });
await rosa(`/compras/${deuda.id}/pagos`, { fecha: dia(8), monto: col(60_000), medio: 'transferencia', nota: '' });

const MEDIOS = ['efectivo', 'efectivo', 'sinpe', 'tarjeta', 'sinpe'];
for (let atras = 150; atras >= 0; atras -= 1) {
  for (let v = 0; v < 2 + azar(atras < 30 ? 3 : 2); v++) {
    const elegidos = [...new Set([azar(16), azar(16), azar(16)])];
    const quien = atras === 0 || azar(3) === 0 ? kevin : rosa;
    if (quien === kevin && atras > 0) continue; // quien vende solo factura con la fecha de hoy
    await quien('/ventas', { llave: llave(), fecha: dia(atras), tipo: 'contado', medio: MEDIOS[azar(5)], nota: '', lineas: elegidos.map((i) => ({ producto_id: productos[i]!.id, cantidad: (1 + azar(3)) * 1000, precio: productos[i]!.precio, descuento: 0 })), empleado_id: quien === rosa && azar(5) < 2 ? lucia : null });
  }
}
const fiado = (cliente_id: number, atras: number, lista: [number, number][], x: object) => rosa('/ventas', { llave: llave(), fecha: dia(atras), cliente_id, tipo: 'credito', medio: 'efectivo', nota: '', lineas: lista.map(([i, n]) => ({ producto_id: productos[i]!.id, cantidad: n * 1000, precio: productos[i]!.precio, descuento: 0 })), ...x });
const abono = (cliente_id: number, monto: number, atras: number) => rosa('/cobranza', { llave: llave(), cliente_id, monto: col(monto), medio: 'sinpe', nota: '', fecha: dia(atras) });
await fiado(marta, 50, [[0, 5], [1, 5], [4, 2], [12, 2]], { prima: col(5_000), forma: 'quincenal', cuotas: 3, primera: dia(35) });
await abono(marta, 6_000, 33);
await fiado(soda, 18, [[3, 6], [6, 4], [7, 4], [8, 8]], { forma: 'semanal', cuotas: 4, primera: dia(11) });
await abono(soda, 14_000, 10);
await fiado(diego, 9, [[4, 1], [10, 3]], { primera: dia(-6) });
await fiado(ines, 40, [[13, 4], [14, 6]], { primera: dia(12) });
const gasto = (concepto: string, categoria: string, monto: number, atras: number, x: object = {}) => rosa('/gastos', { tipo: 'gasto', fecha: dia(atras), concepto, categoria, monto: col(monto), medio: 'transferencia', pagado: true, vence: '', nota: '', ...x });
for (const [cliente, i] of [['Escuela El Roble', [0, 1, 2]], ['Soda La Parada', [3, 4]]] as [string, number[]][]) await rosa('/cotizaciones', { llave: llave(), cliente, vence: dia(-15), nota: 'Incluye entrega.', lineas: i.map((k) => ({ producto_id: productos[k]!.id, cantidad: 6_000, precio: productos[k]!.precio, descuento: 0 })) });
for (let m = 0; m < 5; m++) { await gasto('Alquiler del local', 'Alquiler', 35_000, 5 + m * 30); await gasto('Recibo de luz', 'Electricidad', 8_500 + azar(3_000), 3 + m * 30); }
await gasto('Internet', 'Internet y teléfono', 14_900, 1, { pagado: false, vence: dia(-5) });
await gasto('Alquiler de espacio para rótulo', '', 10_000, 4, { tipo: 'ingreso' });
await rosa(`/productos/${productos[11]!.id}/ajuste`, { modo: 'salio', cantidad: 3000, motivo: 'dano', nota: 'Bolsas rotas' });
await rosa(`/productos/${productos[6]!.id}/ajuste`, { modo: 'conto', cantidad: 3500, motivo: 'conteo', nota: '' });
await rosa(`/productos/${productos[14]!.id}/ajuste`, { modo: 'conto', cantidad: 0, motivo: 'conteo', nota: '' });
console.log(`\nDemostración en http://127.0.0.1:8890\n  Superadministrador: super@negocios.test\n  Dueña:              rosa@negocios.test\n  Vendedor:           kevin@negocios.test\n  Contraseña:         ${clave}\n`);
await import('../server/index.ts');
