// Migraciones en orden. Nunca edite una ya publicada: agregue otra al final.
const empresa = 'empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE';
const id = 'id INTEGER PRIMARY KEY AUTOINCREMENT';
const contacto = "nombre TEXT NOT NULL, cedula TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '', correo TEXT NOT NULL DEFAULT ''";

export const MIGRACIONES: string[][] = [[
  `CREATE TABLE empresas (
    ${id}, ${contacto}, direccion TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa','suspendida')), creada TEXT NOT NULL,
    cobra_iva INTEGER NOT NULL DEFAULT 1, vende_sin_existencia INTEGER NOT NULL DEFAULT 0,
    prefijo TEXT NOT NULL DEFAULT 'F-', sig_factura INTEGER NOT NULL DEFAULT 1, sig_recibo INTEGER NOT NULL DEFAULT 1, sig_compra INTEGER NOT NULL DEFAULT 1,
    como_pagar TEXT NOT NULL DEFAULT '', pie TEXT NOT NULL DEFAULT 'Gracias por su compra.')`,
  `CREATE TABLE usuarios (
    ${id}, empresa_id INTEGER REFERENCES empresas(id) ON DELETE CASCADE, correo TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL, clave_hash TEXT,
    rol TEXT NOT NULL CHECK (rol IN ('superadmin','admin','vendedor','consulta')),
    estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo','bloqueado')), creado TEXT NOT NULL, ultimo_ingreso TEXT,
    CHECK ((rol = 'superadmin') = (empresa_id IS NULL)))`,
  'CREATE INDEX ix_usuarios_empresa ON usuarios(empresa_id)',
  `CREATE TABLE sesiones (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, creada TEXT NOT NULL, vence INTEGER NOT NULL, equipo TEXT NOT NULL DEFAULT '')`,
  'CREATE INDEX ix_sesiones_user ON sesiones(user_id)',
  'CREATE TABLE enlaces_clave (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, vence INTEGER NOT NULL)',
  'CREATE TABLE limites (clave TEXT PRIMARY KEY, cuenta INTEGER NOT NULL, vence INTEGER NOT NULL)',
  // Sin empresa: lo que hace el superadministrador. Con empresa: solo lo ve esa empresa.
  `CREATE TABLE auditoria (
    ${id}, empresa_id INTEGER REFERENCES empresas(id) ON DELETE CASCADE, fecha TEXT NOT NULL, actor TEXT NOT NULL, accion TEXT NOT NULL, detalle TEXT NOT NULL DEFAULT '')`,
  'CREATE INDEX ix_auditoria ON auditoria(empresa_id, id)',
  `CREATE TABLE accesos (
    ${id}, user_id INTEGER REFERENCES usuarios(id) ON DELETE CASCADE, correo TEXT NOT NULL, fecha TEXT NOT NULL, resultado TEXT NOT NULL, ip TEXT NOT NULL, lugar TEXT NOT NULL, equipo TEXT NOT NULL)`,
  'CREATE INDEX ix_accesos_fecha ON accesos(fecha)',

  `CREATE TABLE productos (
    ${id}, ${empresa}, codigo TEXT NOT NULL DEFAULT '', nombre TEXT NOT NULL, categoria TEXT NOT NULL DEFAULT '', unidad TEXT NOT NULL DEFAULT 'unidad',
    precio INTEGER NOT NULL, costo INTEGER NOT NULL DEFAULT 0, tasa INTEGER NOT NULL DEFAULT 1300, inventario INTEGER NOT NULL DEFAULT 1,
    existencia INTEGER NOT NULL DEFAULT 0, minimo INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1, nota TEXT NOT NULL DEFAULT '')`,
  "CREATE UNIQUE INDEX ux_productos_codigo ON productos(empresa_id, codigo) WHERE codigo <> ''",
  'CREATE INDEX ix_productos_nombre ON productos(empresa_id, nombre)',
  `CREATE TABLE clientes (
    ${id}, ${empresa}, ${contacto}, direccion TEXT NOT NULL DEFAULT '', limite INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1, nota TEXT NOT NULL DEFAULT '')`,
  'CREATE INDEX ix_clientes ON clientes(empresa_id, nombre)',
  `CREATE TABLE proveedores (
    ${id}, ${empresa}, ${contacto}, contacto TEXT NOT NULL DEFAULT '', activo INTEGER NOT NULL DEFAULT 1, nota TEXT NOT NULL DEFAULT '')`,
  'CREATE INDEX ix_proveedores ON proveedores(empresa_id, nombre)',

  // La factura guarda los nombres y precios del momento: cambiar el producto o el cliente no la altera.
  `CREATE TABLE ventas (
    ${id}, ${empresa}, numero TEXT NOT NULL, llave TEXT NOT NULL, cliente_id INTEGER REFERENCES clientes(id), cliente TEXT NOT NULL, fecha TEXT NOT NULL, hora TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('contado','credito')), subtotal INTEGER NOT NULL, descuento INTEGER NOT NULL, impuesto INTEGER NOT NULL, total INTEGER NOT NULL,
    costo INTEGER NOT NULL, prima INTEGER NOT NULL DEFAULT 0, saldo INTEGER NOT NULL CHECK (saldo >= 0), nota TEXT NOT NULL DEFAULT '',
    anulada TEXT NOT NULL DEFAULT '', motivo TEXT NOT NULL DEFAULT '', user_id INTEGER, usuario TEXT NOT NULL,
    UNIQUE (empresa_id, numero), UNIQUE (empresa_id, llave))`,
  'CREATE INDEX ix_ventas_fecha ON ventas(empresa_id, fecha)',
  'CREATE INDEX ix_ventas_cliente ON ventas(empresa_id, cliente_id)',
  "CREATE INDEX ix_ventas_saldo ON ventas(empresa_id) WHERE saldo > 0",
  `CREATE TABLE venta_lineas (
    ${id}, ${empresa}, venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE, producto_id INTEGER NOT NULL REFERENCES productos(id), codigo TEXT NOT NULL, nombre TEXT NOT NULL, unidad TEXT NOT NULL,
    cantidad INTEGER NOT NULL, precio INTEGER NOT NULL, descuento INTEGER NOT NULL, tasa INTEGER NOT NULL, impuesto INTEGER NOT NULL, total INTEGER NOT NULL, costo INTEGER NOT NULL)`,
  'CREATE INDEX ix_venta_lineas ON venta_lineas(venta_id)',
  'CREATE INDEX ix_venta_lineas_producto ON venta_lineas(producto_id)',
  `CREATE TABLE cuotas (${empresa}, venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE, n INTEGER NOT NULL, fecha TEXT NOT NULL, monto INTEGER NOT NULL, PRIMARY KEY (venta_id, n))`,
  `CREATE TABLE recibos (
    ${id}, ${empresa}, numero TEXT NOT NULL, llave TEXT NOT NULL, cliente_id INTEGER NOT NULL REFERENCES clientes(id), cliente TEXT NOT NULL, fecha TEXT NOT NULL, monto INTEGER NOT NULL, medio TEXT NOT NULL,
    saldo_antes INTEGER NOT NULL, saldo_despues INTEGER NOT NULL, nota TEXT NOT NULL DEFAULT '', anulado TEXT NOT NULL DEFAULT '', usuario TEXT NOT NULL,
    UNIQUE (empresa_id, numero), UNIQUE (empresa_id, llave))`,
  'CREATE INDEX ix_recibos_cliente ON recibos(empresa_id, cliente_id)',
  // Todo lo que entra por ventas pasa por aquí: contado, primas (sin recibo) y abonos (con recibo).
  `CREATE TABLE cobros (
    ${id}, ${empresa}, venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE, recibo_id INTEGER REFERENCES recibos(id) ON DELETE CASCADE,
    fecha TEXT NOT NULL, monto INTEGER NOT NULL CHECK (monto > 0), medio TEXT NOT NULL, anulado INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX ix_cobros_fecha ON cobros(empresa_id, fecha)',
  'CREATE INDEX ix_cobros_venta ON cobros(venta_id)',

  `CREATE TABLE compras (
    ${id}, ${empresa}, numero TEXT NOT NULL, llave TEXT NOT NULL, proveedor_id INTEGER NOT NULL REFERENCES proveedores(id), proveedor TEXT NOT NULL, factura TEXT NOT NULL DEFAULT '', fecha TEXT NOT NULL, vence TEXT NOT NULL DEFAULT '',
    tipo TEXT NOT NULL CHECK (tipo IN ('contado','credito')), subtotal INTEGER NOT NULL, descuento INTEGER NOT NULL, impuesto INTEGER NOT NULL, total INTEGER NOT NULL, saldo INTEGER NOT NULL CHECK (saldo >= 0),
    nota TEXT NOT NULL DEFAULT '', anulada TEXT NOT NULL DEFAULT '', motivo TEXT NOT NULL DEFAULT '', usuario TEXT NOT NULL,
    UNIQUE (empresa_id, numero), UNIQUE (empresa_id, llave))`,
  'CREATE INDEX ix_compras_fecha ON compras(empresa_id, fecha)',
  'CREATE INDEX ix_compras_proveedor ON compras(empresa_id, proveedor_id)',
  `CREATE TABLE compra_lineas (
    ${id}, ${empresa}, compra_id INTEGER NOT NULL REFERENCES compras(id) ON DELETE CASCADE, producto_id INTEGER NOT NULL REFERENCES productos(id), codigo TEXT NOT NULL, nombre TEXT NOT NULL, unidad TEXT NOT NULL,
    cantidad INTEGER NOT NULL, precio INTEGER NOT NULL, descuento INTEGER NOT NULL, tasa INTEGER NOT NULL, impuesto INTEGER NOT NULL, total INTEGER NOT NULL, costo INTEGER NOT NULL)`,
  'CREATE INDEX ix_compra_lineas ON compra_lineas(compra_id)',
  'CREATE INDEX ix_compra_lineas_producto ON compra_lineas(producto_id)',
  `CREATE TABLE pagos (
    ${id}, ${empresa}, compra_id INTEGER NOT NULL REFERENCES compras(id) ON DELETE CASCADE, fecha TEXT NOT NULL, monto INTEGER NOT NULL CHECK (monto > 0), medio TEXT NOT NULL,
    nota TEXT NOT NULL DEFAULT '', anulado INTEGER NOT NULL DEFAULT 0, usuario TEXT NOT NULL)`,
  'CREATE INDEX ix_pagos_fecha ON pagos(empresa_id, fecha)',
  'CREATE INDEX ix_pagos_compra ON pagos(compra_id)',

  `CREATE TABLE gastos (
    ${id}, ${empresa}, tipo TEXT NOT NULL CHECK (tipo IN ('gasto','ingreso')), fecha TEXT NOT NULL, concepto TEXT NOT NULL, categoria TEXT NOT NULL DEFAULT '', monto INTEGER NOT NULL CHECK (monto > 0),
    medio TEXT NOT NULL DEFAULT 'efectivo', pagado TEXT NOT NULL DEFAULT '', vence TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '', usuario TEXT NOT NULL)`,
  'CREATE INDEX ix_gastos_fecha ON gastos(empresa_id, fecha)',
  'CREATE INDEX ix_gastos_pagado ON gastos(empresa_id, pagado)',

  // Historial del inventario: cada entrada y salida, con lo que quedó.
  `CREATE TABLE movimientos (
    ${id}, ${empresa}, producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE, fecha TEXT NOT NULL, tipo TEXT NOT NULL, cantidad INTEGER NOT NULL, queda INTEGER NOT NULL,
    detalle TEXT NOT NULL DEFAULT '', venta_id INTEGER REFERENCES ventas(id) ON DELETE CASCADE, compra_id INTEGER REFERENCES compras(id) ON DELETE CASCADE, usuario TEXT NOT NULL)`,
  'CREATE INDEX ix_movimientos ON movimientos(producto_id, id)',
], [
  // Hasta cuándo sirve la contraseña temporal. En 0, la contraseña ya la escogió su dueño.
  'ALTER TABLE usuarios ADD COLUMN clave_temporal INTEGER NOT NULL DEFAULT 0',
], [
  // Cómo se pactó el crédito: semanal, quincenal, mensual o unico. Vacío en las de contado.
  "ALTER TABLE ventas ADD COLUMN forma TEXT NOT NULL DEFAULT ''",
], [
  // Con qué entra la persona: nombre.apellido.empresa. Vacío entra con su correo, como el superadministrador.
  "ALTER TABLE usuarios ADD COLUMN usuario TEXT NOT NULL DEFAULT ''",
  "CREATE UNIQUE INDEX ix_usuarios_usuario ON usuarios(usuario) WHERE usuario <> ''",
], [
  // Todo producto pertenece a una categoría, que le da las letras y el número de su código. El de barras va aparte.
  `CREATE TABLE categorias (
    ${id}, ${empresa}, nombre TEXT NOT NULL COLLATE NOCASE, letras TEXT NOT NULL, siguiente INTEGER NOT NULL DEFAULT 1,
    UNIQUE (empresa_id, nombre), UNIQUE (empresa_id, letras))`,
  'ALTER TABLE productos ADD COLUMN categoria_id INTEGER REFERENCES categorias(id)',
  "ALTER TABLE productos ADD COLUMN barras TEXT NOT NULL DEFAULT ''",
  // Los productos que ya existían: su categoría escrita pasa a la tabla y lo que tenían como código queda como código de barras.
  "UPDATE productos SET barras = codigo, categoria = CASE WHEN TRIM(categoria) = '' THEN 'General' ELSE TRIM(categoria) END",
  "UPDATE productos SET codigo = ''",
  `INSERT INTO categorias (empresa_id, nombre, letras) SELECT empresa_id, nombre, printf('C%02d', ROW_NUMBER() OVER (PARTITION BY empresa_id ORDER BY nombre))
    FROM (SELECT empresa_id, MIN(categoria) nombre FROM productos GROUP BY empresa_id, categoria COLLATE NOCASE)`,
  'UPDATE productos SET categoria_id = (SELECT c.id FROM categorias c WHERE c.empresa_id = productos.empresa_id AND c.nombre = productos.categoria)',
  `UPDATE productos SET codigo = (SELECT c.letras FROM categorias c WHERE c.id = productos.categoria_id) || printf('-%04d',
    (SELECT COUNT(*) FROM productos p WHERE p.categoria_id = productos.categoria_id AND p.id <= productos.id))`,
  'UPDATE categorias SET siguiente = 1 + (SELECT COUNT(*) FROM productos p WHERE p.categoria_id = categorias.id)',
  'ALTER TABLE productos DROP COLUMN categoria',
  "CREATE UNIQUE INDEX ux_productos_barras ON productos(empresa_id, barras) WHERE barras <> ''",
  'CREATE INDEX ix_productos_categoria ON productos(categoria_id)',
  // La caja del día es opcional: cada empresa decide si la usa.
  'ALTER TABLE empresas ADD COLUMN usa_caja INTEGER NOT NULL DEFAULT 0',
], [
  // Cotizaciones: no mueven inventario ni dinero. Al facturarlas guardan con qué factura quedaron.
  'ALTER TABLE empresas ADD COLUMN sig_cotizacion INTEGER NOT NULL DEFAULT 1',
  `CREATE TABLE cotizaciones (
    ${id}, ${empresa}, numero TEXT NOT NULL, llave TEXT NOT NULL, cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL, cliente TEXT NOT NULL, fecha TEXT NOT NULL, vence TEXT NOT NULL,
    subtotal INTEGER NOT NULL, descuento INTEGER NOT NULL, impuesto INTEGER NOT NULL, total INTEGER NOT NULL, nota TEXT NOT NULL DEFAULT '', venta_id INTEGER REFERENCES ventas(id) ON DELETE SET NULL, usuario TEXT NOT NULL,
    UNIQUE (empresa_id, numero), UNIQUE (empresa_id, llave))`,
  'CREATE INDEX ix_cotizaciones_cliente ON cotizaciones(cliente_id)',
  'CREATE INDEX ix_cotizaciones_venta ON cotizaciones(venta_id)',
  `CREATE TABLE cotizacion_lineas (
    ${id}, ${empresa}, cotizacion_id INTEGER NOT NULL REFERENCES cotizaciones(id) ON DELETE CASCADE, producto_id INTEGER NOT NULL REFERENCES productos(id), codigo TEXT NOT NULL, nombre TEXT NOT NULL, unidad TEXT NOT NULL,
    cantidad INTEGER NOT NULL, precio INTEGER NOT NULL, descuento INTEGER NOT NULL, tasa INTEGER NOT NULL, impuesto INTEGER NOT NULL, total INTEGER NOT NULL)`,
  'CREATE INDEX ix_cotizacion_lineas ON cotizacion_lineas(cotizacion_id)',
  'CREATE INDEX ix_cotizacion_lineas_producto ON cotizacion_lineas(producto_id)',
], [
  // Una devolución es una venta en negativo unida a su factura: así los reportes y la ganancia cuadran solos.
  // En la factura, `rebajado` es lo que se le quitó a la deuda; en la devolución, `reembolso` es el dinero que se entregó.
  'ALTER TABLE empresas ADD COLUMN sig_devolucion INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE ventas ADD COLUMN devuelve_id INTEGER REFERENCES ventas(id) ON DELETE CASCADE',
  'ALTER TABLE ventas ADD COLUMN rebajado INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE ventas ADD COLUMN reembolso INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE ventas ADD COLUMN medio_reembolso TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE venta_lineas ADD COLUMN linea_id INTEGER REFERENCES venta_lineas(id) ON DELETE CASCADE',
  'CREATE INDEX ix_ventas_devuelve ON ventas(devuelve_id)',
  'CREATE INDEX ix_venta_lineas_linea ON venta_lineas(linea_id)',
], [
  // Quién vendió ya no es siempre quien tenía la sesión abierta. `usuario` sigue diciendo quién registró la factura.
  `CREATE TABLE empleados (${id}, ${empresa}, nombre TEXT NOT NULL, telefono TEXT NOT NULL DEFAULT '', user_id INTEGER UNIQUE REFERENCES usuarios(id) ON DELETE SET NULL, activo INTEGER NOT NULL DEFAULT 1)`,
  'CREATE INDEX ix_empleados_empresa ON empleados(empresa_id)',
  "INSERT INTO empleados (empresa_id, nombre, user_id, activo) SELECT empresa_id, nombre, id, rol <> 'consulta' AND estado = 'activo' FROM usuarios u WHERE empresa_id IS NOT NULL AND (rol <> 'consulta' OR EXISTS (SELECT 1 FROM ventas v WHERE v.user_id = u.id))",
  'ALTER TABLE ventas ADD COLUMN empleado_id INTEGER REFERENCES empleados(id)',
  "ALTER TABLE ventas ADD COLUMN vendedor TEXT NOT NULL DEFAULT ''",
  'UPDATE ventas SET empleado_id = (SELECT p.id FROM empleados p WHERE p.user_id = ventas.user_id), vendedor = usuario',
  'CREATE INDEX ix_ventas_empleado ON ventas(empleado_id, fecha)',
]];

/** Todo lo de una empresa, en el orden en que se puede borrar. */
export const TABLAS_EMPRESA = ['cotizacion_lineas', 'cotizaciones', 'movimientos', 'cobros', 'recibos', 'cuotas', 'venta_lineas', 'ventas', 'empleados', 'pagos', 'compra_lineas', 'compras', 'gastos', 'productos', 'categorias', 'clientes', 'proveedores', 'auditoria'];
