// Piezas de los correos. Van con tablas y estilos en cada etiqueta porque los programas de correo no leen hojas de estilo.
// Cada pieza escapa el texto que recibe; solo `contenido` y lo que se llame `html` llegan ya armados.
import { MARCA } from '../shared/marca.ts';

export const escapar = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lineas = (t: string) => escapar(t).replace(/\r?\n/g, '<br>');

const TINTA = '#12262d', OSCURO = '#0c3440', SUAVE = '#5b6f77', LINEA = '#dfe7e6', FONDO = '#eef3f3';
const TONOS = {
  normal: { fondo: '#e6f4f1', letra: '#0b6560' }, alerta: { fondo: '#fcece7', letra: '#a83217' }, aviso: { fondo: '#fdf3dc', letra: '#80560a' }, gris: { fondo: '#f1f5f5', letra: SUAVE },
} as const;
export type Tono = keyof typeof TONOS;
const LETRA = "font-family:'Segoe UI',Helvetica,Arial,sans-serif";
const tabla = (filas: string, estilo = '', extra = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${extra} style="border-collapse:separate;${estilo}">${filas}</table>`;

export interface Hoja {
  /** Nombre grande de arriba y la línea que lo acompaña. */ titulo: string; bajada: string;
  /** Lo que se lee en la bandeja de entrada antes de abrirlo. */ avance: string;
  contenido: string; pie: string;
}
/** Hoja común de todos los correos. */
export const plantilla = ({ titulo, bajada, avance, contenido, pie }: Hoja): string => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapar(titulo)}</title></head>
<body style="margin:0;padding:0;background:${FONDO}"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapar(avance)}</div>
${tabla(`<tr><td align="center" style="padding:24px 10px">${tabla(`
<tr><td bgcolor="${OSCURO}" style="background:${OSCURO};padding:26px 28px 24px;border-radius:14px 14px 0 0;border-bottom:4px solid #18a999"><img src="cid:marca" width="36" height="36" alt="" style="vertical-align:middle;border:0"><b style="padding-left:10px;color:#ffffff;font-size:16px;vertical-align:middle">${MARCA}</b><span style="display:block;padding-top:18px;color:#ffffff;font-size:23px;line-height:1.25;font-weight:700">${escapar(titulo)}</span><span style="display:block;padding-top:4px;color:#b9d6d6;font-size:14px">${escapar(bajada)}</span></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:26px 28px 24px;border-radius:0 0 14px 14px">${contenido}</td></tr>
<tr><td style="padding:16px 28px 0;color:${SUAVE};font-size:12px;line-height:1.5;text-align:center">${lineas(pie)}</td></tr>`, `max-width:600px;text-align:left;${LETRA};color:${TINTA};font-size:15px;line-height:1.55`, 'align="center"')}</td></tr>`, '', `bgcolor="${FONDO}"`)}</body></html>`;

export const parrafo = (t: string, suave = false) => `<p style="margin:0 0 14px${suave ? `;color:${SUAVE};font-size:13px` : ''}">${lineas(t)}</p>`;
export const subtitulo = (t: string) => `<h2 style="margin:24px 0 10px;font-size:16px;line-height:1.3;color:${OSCURO}">${escapar(t)}</h2>`;
export const boton = (texto: string, url: string) => `<p style="margin:20px 0"><a href="${escapar(url)}" style="display:inline-block;background:#0b7a75;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:9px">${escapar(texto)}</a></p>`;
/** Un recuadro de color con título, como «Cómo pagar». */
export const recuadro = (titulo: string, texto: string, tono: Tono = 'normal') => tabla(`<tr><td bgcolor="${TONOS[tono].fondo}" style="background:${TONOS[tono].fondo};padding:14px 16px;border-radius:10px"><b style="color:${TONOS[tono].letra}">${escapar(titulo)}</b><br>${lineas(texto)}</td></tr>`, 'margin:18px 0');

export interface Cifra { rot: string; valor: string; nota?: string }
/** El monto que importa, en grande. */
export const destacado = ({ rot, valor, nota }: Cifra, tono: Tono = 'normal') => tabla(`<tr><td align="center" bgcolor="${TONOS[tono].fondo}" style="background:${TONOS[tono].fondo};padding:20px 16px;border-radius:12px;text-align:center"><span style="display:block;color:${SUAVE};font-size:13px">${escapar(rot)}</span><span style="display:block;color:${TONOS[tono].letra};font-size:30px;line-height:1.25;font-weight:700">${escapar(valor)}</span>${nota ? `<span style="display:block;color:${TINTA};font-size:14px">${escapar(nota)}</span>` : ''}</td></tr>`, 'margin:4px 0 14px');
const cifras = (lista: Cifra[]) => tabla(`<tr>${lista.map((c, i) => `<td valign="top" style="padding:0 ${i === lista.length - 1 ? 0 : 8}px 0 0;font-size:12px;color:${SUAVE}">${escapar(c.rot)}<br><b style="font-size:15px;color:${TINTA}">${escapar(c.valor)}</b></td>`).join('')}</tr>`, 'margin-top:12px');
const avance = (parte: number) => {
  const p = Math.max(0, Math.min(100, Math.round(parte * 100)));
  return `${tabla(`<tr>${p ? `<td width="${p}%" height="8" bgcolor="#18a999" style="background:#18a999;font-size:0;line-height:0;border-radius:4px">&nbsp;</td>` : ''}${p < 100 ? `<td height="8" bgcolor="#dfe7e6" style="background:#dfe7e6;font-size:0;line-height:0;border-radius:4px">&nbsp;</td>` : ''}</tr>`, 'margin-top:14px')}<span style="font-size:12px;color:${SUAVE}">${p} % pagado</span>`;
};
/** Tabla de datos. La primera columna que lleva dinero y las que siguen van a la derecha. */
export const cuadro = (columnas: string[], filas: string[][], numericas: number) => {
  const lado = (i: number) => (i >= columnas.length - numericas ? 'right' : 'left');
  const celda = (t: string, i: number, estilo: string) => `<td align="${lado(i)}" valign="top" style="padding:8px ${i === columnas.length - 1 ? 0 : 8}px 8px 0;border-top:1px solid ${LINEA};${lado(i) === 'right' ? 'white-space:nowrap;' : ''}${estilo}">${lineas(t)}</td>`;
  return tabla(`<tr>${columnas.map((t, i) => `<td align="${lado(i)}" style="padding:0 ${i === columnas.length - 1 ? 0 : 8}px 6px 0;font-size:12px;color:${SUAVE}">${escapar(t)}</td>`).join('')}</tr>${filas.map((f) => `<tr>${f.map((t, i) => celda(t, i, `font-size:13px;${i === columnas.length - 1 ? 'font-weight:700;' : ''}`)).join('')}</tr>`).join('')}`, 'margin-top:16px');
};
export interface Ficha { titulo: string; estado?: { texto: string; tono: Tono }; monto?: string; bajoMonto?: string; detalle?: string[]; cifras?: Cifra[]; pagado?: number; html?: string; url?: string }
/** Una tarjeta por préstamo, pago o abono. */
export const ficha = (f: Ficha) => tabla(`<tr><td style="padding:16px 18px;border:1px solid ${LINEA};border-radius:12px">${tabla(`<tr><td valign="top"><b style="font-size:16px;color:${OSCURO}">${f.url ? `<a href="${escapar(f.url)}" style="color:${OSCURO};text-decoration:none">${escapar(f.titulo)}</a>` : escapar(f.titulo)}</b>${f.estado ? `<br><span style="display:inline-block;margin-top:5px;padding:2px 10px;border-radius:99px;background:${TONOS[f.estado.tono].fondo};color:${TONOS[f.estado.tono].letra};font-size:12px;font-weight:700">${escapar(f.estado.texto)}</span>` : ''}</td>${f.monto ? `<td align="right" valign="top" style="padding-left:12px;white-space:nowrap;font-size:18px;font-weight:700">${escapar(f.monto)}${f.bajoMonto ? `<br><span style="font-size:12px;font-weight:400;color:${SUAVE}">${escapar(f.bajoMonto)}</span>` : ''}</td>` : ''}</tr>`)}${(f.detalle ?? []).map((t) => `<span style="display:block;padding-top:6px;color:${SUAVE};font-size:14px">${escapar(t)}</span>`).join('')}${f.cifras ? cifras(f.cifras) : ''}${f.pagado == null ? '' : avance(f.pagado)}${f.html ?? ''}</td></tr>`, 'margin:0 0 12px');
