# Quioro Negocios

Control de negocio para empresas pequeñas: facturas, ventas a crédito, inventario, compras, gastos, caja y reportes. Una sola instalación atiende a varias empresas y cada una ve solo lo suyo.

Es de la misma familia que **Quioro Finanzas**, que lleva las finanzas personales.

> La factura es un **comprobante interno**. No es un comprobante electrónico del Ministerio de Hacienda ni lo sustituye, y el PDF lo dice.

## Usarlo en este equipo

Requiere Node.js 24 o superior.

1. Abra `Iniciar Quioro Negocios.cmd` (o ejecute `npm ci`, `npm run build` y `npm start`).
2. La primera vez, la ventana muestra un enlace que termina en `/iniciar#…`. Ábralo y cree la cuenta del superadministrador.
3. Después entre siempre en <http://127.0.0.1:8880>.

El enlace inicial cambia en cada arranque y deja de existir al crear la cuenta.

| Comando | Para qué sirve |
| --- | --- |
| `npm run dev` | Desarrollo, con recarga automática en el puerto 5280 |
| `npm run demo` | Demostración con datos ficticios en el puerto 8890. No toca su base |
| `npm test` y `npm run typecheck` | Pruebas y tipos |
| `npm run build` | Compila la interfaz. Hágalo después de cambiar algo en `web/` |
| `npm run respaldo` | Copia la base en `data/respaldos/`. Conserva las últimas 30 |

Las opciones van en un archivo `.env`; la lista está en [Variables de entorno](docs/PUBLICAR.md#variables-de-entorno). `.env` y `data/` están en `.gitignore`: no los suba a un repositorio.

## Ventas a crédito

Se indica en cuántas **semanas, quincenas o meses** paga el cliente, y el sistema arma el plan con la fecha y el monto de cada pago. Las quincenas son dos por mes: del 15 pasa al 30 o al último día. Un abono cubre primero el pago que vence antes, aunque sea de otra factura.

## Empresas y usuarios

Nadie se registra solo. El superadministrador crea la empresa y después le agrega usuarios, cada uno con su nombre, rol y correo. Quien tenga el rol de administrador puede agregar a los demás.

- Cada persona entra con un **usuario** `nombre.apellido.empresa`, por ejemplo `adriana.garita.garlishop`. El sistema lo arma solo y, si ya existe, le agrega un número. El correo se usa para enviarle sus datos y para recuperar la contraseña. El superadministrador entra con su correo.
- A cada persona le llega por correo una **contraseña temporal** que vence en 3 días. Al entrar con ella, el sistema le exige poner la suya antes de ver nada.
- Quien crea al usuario solo ve la temporal si el correo no se pudo enviar, para entregarla a mano.
- **¿Olvidó su contraseña?** envía un enlace de un solo uso que vence en 1 hora. Necesita el [correo configurado](docs/PUBLICAR.md#variables-de-entorno).
- En **Usuarios → Gestionar** se puede enviar otra contraseña temporal. La anterior deja de servir y se cierran sus sesiones.

| Rol | Qué puede hacer |
| --- | --- |
| Superadministrador | Crea, suspende y borra empresas, y gestiona sus usuarios. No ve ventas ni montos desde la aplicación |
| Administrador | Todo lo de su empresa |
| Vendedor | Factura, cobra abonos y registra clientes. No ve costos ni ganancias, no anula y no cambia el límite de crédito |
| Consulta | Ve la información, sin cambiar nada |

- Una empresa **suspendida** conserva sus datos, pero sus usuarios no entran.
- La sesión se cierra a los 15 minutos sin usarse.
- En **Accesos** queda cada intento de entrar durante 180 días. En **Bitácora**, los cambios importantes.
- Quien administre el servidor sí tiene acceso al archivo de la base.

## Cómo funciona

- **Productos.** Cada uno pertenece a una **categoría**, que hay que crear antes. El código lo pone el sistema con las letras de la categoría y su número: en Bebidas, `BEB-0001`. Si pasa a otra categoría recibe un código nuevo; las facturas ya hechas conservan el anterior. El código de barras va aparte y es opcional.
- **Subir productos de Excel.** En **Productos → Subir de Excel** se carga un `.xlsx` o CSV con muchos productos a la vez. Se revisa antes de guardar, crea las categorías que falten y no toca los productos que ya existen.
- **Costo y ganancia.** Al escribir el costo y el porcentaje de ganancia, el sistema calcula el precio final. También funciona al revés.
- **Facturar.** Toque el producto en la lista, búsquelo por nombre o lea su código de barras. Puede ser de contado o a crédito, con prima y en uno o varios pagos.
- **Vendedor.** Cada factura dice quién vendió. El administrador lo escoge de la lista de empleados; un vendedor siempre factura a su nombre. La factura también guarda quién la registró. El administrador puede corregir el vendedor desde la factura.
- **Empleados.** Están en **Mi empresa → Empleados**. Cada usuario que vende aparece solo, y se puede agregar a alguien que no entra al sistema.
- **IVA.** El precio final lo incluye y la factura lo muestra aparte. En cada producto se escoge si se calcula y con cuál tarifa. En **Mi empresa** se puede apagar para todo el negocio.
- **Por cobrar.** Muestra quién debe, cuánto y qué está atrasado. El abono se aplica primero a lo que vence antes y genera un recibo.
- **Límite de crédito.** Es opcional por cliente. Si tiene uno, no se le puede vender a crédito por encima.
- **Compras.** Al guardarlas, los productos entran al inventario y el costo se promedia con lo que ya había.
- **Inventario.** Cada entrada y salida queda registrada con su motivo. Los productos por acabarse salen en el resumen.
- **Caja del día.** Es opcional: se activa en **Mi empresa**. Es el dinero que de verdad entró y salió. Lo vendido a crédito no cuenta hasta que se cobra.
- **Reportes.** La ganancia es lo vendido sin IVA, menos el costo y los gastos, más otros ingresos. El cuadro de IVA es una guía para su contador, no una declaración.
- **Ventas por vendedor.** En **Reportes → Por vendedor** se ve cuánto vendió cada persona, de contado y a crédito, ya sin las devoluciones. De ahí se pasa a sus facturas, que también se filtran por vendedor en **Facturas**.
- **Devoluciones.** En una factura, **Devolver productos** recibe una parte o todo. Primero rebaja lo que el cliente debe y, si sobra, indica cuánto devolverle. Queda con su propio número `DEV-` y se puede anular.
- **Anular.** Las facturas, compras y recibos no se borran: se anulan con un motivo y conservan su número.
- **Excel.** En Reportes se descargan los datos en CSV.

Las facturas, los recibos y los estados de cuenta se comparten como PDF o como imagen.

## Qué no incluye

Facturación electrónica de Hacienda, varias sucursales o bodegas y planilla.

## Estructura

```mermaid
flowchart LR
  A[Navegador] -->|cookie de sesión| S[server/ · Hono]
  S --> D[(SQLite o Turso)]
  C[shared/ · cálculos] --- S
  C --- A
```

| Carpeta | Contenido |
| --- | --- |
| `shared/` | Dinero, fechas y reglas del negocio. Los usan el servidor y la interfaz |
| `server/` | API, seguridad y base de datos |
| `web/` | Interfaz en React |
| `scripts/` | Demostración, respaldo y publicación |
| `tests/` | Pruebas de cálculos y de la API |

Los montos se guardan como enteros en céntimos y las cantidades en milésimas. Toda consulta filtra por la empresa de la sesión, nunca por un dato que envíe el navegador. Los cambios de la base van en `server/esquema.ts`, siempre como una migración nueva al final; se aplican al arrancar.

## Más

- [Publicarlo en un servidor](docs/PUBLICAR.md)
