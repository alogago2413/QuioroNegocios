// Lee archivos de Excel (.xlsx), CSV y tablas guardadas como página, sin librerías: el archivo no sale del equipo.
export type Tabla = string[][];
const TOPE = 8_000_000, FILAS = 5000, COLUMNAS = 60;
export class ErrorHoja extends Error {}

/** Saca de un .zip solo las partes pedidas. Un .xlsx es un .zip con textos adentro. */
async function abrirZip(datos: Uint8Array<ArrayBuffer>): Promise<(nombre: string) => Promise<string | null>> {
  const v = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
  let fin = datos.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin -= 1;
  if (fin < 0) throw new ErrorHoja('El archivo está dañado o incompleto. Descárguelo de nuevo.');
  const partes = new Map<string, { metodo: number; largo: number; desde: number }>();
  let p = v.getUint32(fin + 16, true);
  for (let i = v.getUint16(fin + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i -= 1) {
    const nombre = v.getUint16(p + 28, true);
    partes.set(new TextDecoder().decode(datos.subarray(p + 46, p + 46 + nombre)), { metodo: v.getUint16(p + 10, true), largo: v.getUint32(p + 20, true), desde: v.getUint32(p + 42, true) });
    p += 46 + nombre + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (nombre) => {
    const x = partes.get(nombre);
    if (!x) return null;
    const inicio = x.desde + 30 + v.getUint16(x.desde + 26, true) + v.getUint16(x.desde + 28, true);
    const crudo = datos.slice(inicio, inicio + x.largo);
    if (x.metodo === 0) return new TextDecoder().decode(crudo);
    const lector = new Blob([crudo]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const texto = new TextDecoder();
    let r = '', leido = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) return r + texto.decode();
      leido += value.length;
      if (leido > TOPE * 8) { void lector.cancel(); throw new ErrorHoja('El archivo es demasiado grande. Divídalo en partes.'); }
      r += texto.decode(value, { stream: true });
    }
  };
}
const xml = (t: string) => new DOMParser().parseFromString(t, 'application/xml');
const hijos = (n: Element | Document, nombre: string) => [...n.getElementsByTagNameNS('*', nombre)];
const columnaDe = (ref: string) => [...ref.replace(/\d+$/, '')].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
/** Excel guarda las fechas como días contados desde 1900. */
const fechaDe = (n: number) => new Date(Math.round((n - 25_569) * 86_400_000)).toISOString().slice(0, 10);
const esFormatoFecha = (id: number, codigo = '') => (id >= 14 && id <= 17) || id === 22 || /[dy]/i.test(codigo.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));

async function leerXlsx(datos: Uint8Array<ArrayBuffer>): Promise<Tabla> {
  const parte = await abrirZip(datos);
  const libro = await parte('xl/workbook.xml'), enlaces = await parte('xl/_rels/workbook.xml.rels');
  if (!libro || !enlaces) throw new ErrorHoja('No parece un archivo de Excel. Guárdelo como .xlsx o CSV.');
  const visible = hijos(xml(libro), 'sheet').find((s) => !s.getAttribute('state'));
  const rid = visible && [...visible.attributes].find((a) => a.localName === 'id' && a.name !== 'sheetId')?.value;
  const ruta = hijos(xml(enlaces), 'Relationship').find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target');
  const hoja = ruta && await parte(ruta.startsWith('/') ? ruta.slice(1) : `xl/${ruta}`);
  if (!hoja) throw new ErrorHoja('No se encontró la hoja con los datos.');
  const textos = hijos(xml(await parte('xl/sharedStrings.xml') ?? '<x/>'), 'si').map((s) => hijos(s, 't').filter((t) => (t.parentNode as Element).localName !== 'rPh').map((t) => t.textContent).join(''));
  const estilos = xml(await parte('xl/styles.xml') ?? '<x/>');
  const propios = new Map(hijos(estilos, 'numFmt').map((n) => [Number(n.getAttribute('numFmtId')), n.getAttribute('formatCode') ?? '']));
  const fechas = hijos(estilos, 'cellXfs').flatMap((c) => hijos(c, 'xf')).map((x) => { const id = Number(x.getAttribute('numFmtId')); return esFormatoFecha(id, propios.get(id)); });
  return hijos(xml(hoja), 'row').slice(0, FILAS + 50).map((fila) => {
    const r: string[] = [];
    for (const c of hijos(fila, 'c')) {
      const i = c.getAttribute('r') ? columnaDe(c.getAttribute('r')!) : r.length;
      if (i >= COLUMNAS) continue;
      const tipo = c.getAttribute('t'), valor = hijos(c, 'v')[0]?.textContent ?? '';
      while (r.length < i) r.push('');
      // Un número va con coma y sin separar miles, para que no se confunda al leerlo.
      r[i] = tipo === 's' ? textos[Number(valor)] ?? '' : tipo === 'inlineStr' ? hijos(c, 't').map((t) => t.textContent).join('') : tipo === 'e' ? '' : tipo || !valor || !Number.isFinite(Number(valor)) ? valor
        : fechas[Number(c.getAttribute('s'))] ? fechaDe(Number(valor)) : numeroTexto(Number(valor));
    }
    return r;
  });
}
/** Hasta cuatro decimales; nunca tres, porque 1,250 se leería como mil doscientos cincuenta. */
function numeroTexto(n: number): string {
  const [entero, decimal = ''] = String(Math.round(n * 10_000) / 10_000).split('.');
  return decimal ? `${entero},${decimal.length === 3 ? `${decimal}0` : decimal}` : entero!;
}
function leerCsv(texto: string): Tabla {
  const muestra = texto.split(/\r?\n/).slice(0, 30);
  const separador = [';', '\t', ',', '|'].map((s) => [s, muestra.map((l) => l.split(s).length - 1).filter(Boolean).length * 100 + Math.max(...muestra.map((l) => l.split(s).length))] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const filas: Tabla = [];
  let fila: string[] = [], campo = '', comillas = false;
  const cerrar = () => { fila.push(campo); campo = ''; };
  for (let i = 0; i < texto.length && filas.length < FILAS + 50; i += 1) {
    const c = texto[i]!;
    if (comillas) { if (c !== '"') campo += c; else if (texto[i + 1] === '"') { campo += '"'; i += 1; } else comillas = false; }
    else if (c === '"' && !campo.trim()) { comillas = true; campo = ''; }
    else if (c === separador) cerrar();
    else if (c === '\n') { cerrar(); filas.push(fila); fila = []; }
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) { cerrar(); filas.push(fila); }
  return filas;
}
/** Varios bancos entregan una página con extensión .xls. Aquí solo se lee su texto: nada de ella se muestra ni se ejecuta. */
function leerPagina(texto: string): Tabla {
  const doc = new DOMParser().parseFromString(texto, 'text/html');
  return [...doc.querySelectorAll('tr')].filter((f) => !f.querySelector('table')).slice(0, FILAS + 50).map((f) => [...f.children].slice(0, COLUMNAS).map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()));
}
/** Los archivos viejos no vienen en UTF-8: sin esto, las tildes salen mal. */
function aTexto(d: Uint8Array): string {
  if (d[0] === 0xff && d[1] === 0xfe) return new TextDecoder('utf-16le').decode(d);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(d); } catch { return new TextDecoder('windows-1252').decode(d); }
}

export async function leerHoja(archivo: File): Promise<Tabla> {
  if (archivo.size > TOPE) throw new ErrorHoja('El archivo pasa de 8 MB. Divídalo en partes.');
  const d = new Uint8Array(await archivo.arrayBuffer());
  const empieza = (...b: number[]) => b.every((x, i) => d[i] === x);
  if (empieza(0xd0, 0xcf, 0x11, 0xe0)) throw new ErrorHoja('Es un Excel de formato antiguo. Ábralo y guárdelo como .xlsx o CSV.');
  if (empieza(0x25, 0x50, 0x44, 0x46)) throw new ErrorHoja('Es un PDF. Descargue el archivo en Excel o CSV.');
  let tabla: Tabla;
  if (empieza(0x50, 0x4b)) tabla = await leerXlsx(d);
  else { const t = aTexto(d); tabla = /^\s*</.test(t.slice(0, 200)) ? leerPagina(t) : leerCsv(t); }
  tabla = tabla.map((f) => f.map((c) => c.trim())).filter((f) => f.some(Boolean));
  if (tabla.length < 2) throw new ErrorHoja('El archivo no tiene datos.');
  if (tabla.length > FILAS) throw new ErrorHoja(`Tiene más de ${FILAS} filas. Divídalo en partes.`);
  return tabla;
}
export const llano = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
/** Busca la fila de títulos y qué columna es cada dato. Los bancos suelen poner varias líneas antes. */
export function reconocer<K extends string>(tabla: Tabla, claves: Record<K, RegExp>): { titulos: number; columnas: Record<K, number> } {
  let mejor = { titulos: 0, aciertos: 0, columnas: {} as Record<K, number> };
  for (const [n, fila] of tabla.slice(0, 40).entries()) {
    const usadas = new Set<number>(), columnas = {} as Record<K, number>;
    for (const [k, r] of Object.entries(claves) as [K, RegExp][]) { const i = fila.findIndex((c, x) => !usadas.has(x) && c.length < 50 && r.test(llano(c))); columnas[k] = i; if (i >= 0) usadas.add(i); }
    if (usadas.size > mejor.aciertos) mejor = { titulos: n, aciertos: usadas.size, columnas };
  }
  if (!mejor.aciertos) mejor.columnas = Object.fromEntries(Object.keys(claves).map((k) => [k, -1])) as Record<K, number>;
  return mejor;
}
