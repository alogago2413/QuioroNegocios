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
]];

/** Todo lo de una empresa, en el orden en que se puede borrar. */
export const TABLAS_EMPRESA = ['movimientos', 'cobros', 'recibos', 'cuotas', 'venta_lineas', 'ventas', 'pagos', 'compra_lineas', 'compras', 'gastos', 'productos', 'clientes', 'proveedores', 'auditoria'];
