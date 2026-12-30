import { MARCA } from '../shared/marca.ts';
import { config } from './config.ts';
import { boton as enlace, destacado, parrafo, plantilla } from './correo-html.ts';
import { correoListo, enviarCorreo, type Correo } from './correo.ts';

/** La dirección sale de la configuración y nunca del encabezado Host, que lo puede inventar quien hace la solicitud. */
const BASE = config.urlPublica || `http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.puerto}`;

function armar(para: string, asunto: string, parrafos: string[], boton: { texto: string; ruta: string }, pie: string, dato?: { rot: string; valor: string; nota: string }): Correo {
  const url = `${BASE}${boton.ruta}`;
  const html = plantilla({ titulo: asunto, bajada: 'Su cuenta', avance: parrafos[0]!, contenido: [...parrafos.map((p) => parrafo(p)), dato ? destacado(dato) : '', enlace(boton.texto, url), parrafo(`Si el botón no abre, copie esta dirección en su navegador:\n${url}`, true)].join(''), pie });
  return { para, asunto, texto: [...parrafos, ...(dato ? [dato.nota, `${dato.rot}: ${dato.valor}`] : []), `${boton.texto}: ${url}`, pie].join('\n\n'), html };
}
const cuando = () => new Date().toLocaleString('es-CR', { timeZone: 'America/Costa_Rica', dateStyle: 'long', timeStyle: 'short' });
export const correoTemporal = (para: string, usuario: string, empresa: string, clave: string) => armar(para, `Su usuario de ${MARCA}`, [`Tiene un usuario para entrar al sistema de ${empresa}.`, `Entre con su usuario, ${usuario}, y esta contraseña temporal. Al entrar, el sistema le pedirá que ponga la suya. La temporal vence en 3 días.`], { texto: `Entrar a ${MARCA}`, ruta: '/' }, 'No comparta esta contraseña con nadie. Si no esperaba este correo, no haga nada.', { rot: 'Contraseña temporal', valor: clave, nota: `Usuario: ${usuario}` });
export const correoOlvido = (para: string, usuario: string, token: string) => armar(para, `Cambie su contraseña de ${MARCA}`, ['Recibimos una solicitud para poner una contraseña nueva en su cuenta.', `Su usuario es ${usuario}.`, 'El enlace sirve una sola vez y vence en 1 hora.'], { texto: 'Poner una contraseña nueva', ruta: `/restablecer#${token}` }, 'Si usted no lo pidió, no haga nada: su contraseña sigue igual. No comparta este enlace con nadie.');
export const correoClaveCambiada = (para: string) => armar(para, 'Se cambió la contraseña de su cuenta', [`La contraseña de su cuenta de ${MARCA} se cambió el ${cuando()}.`, 'Si no fue usted, ponga una nueva de inmediato con «¿Olvidó su contraseña?» y avise a quien administra su empresa.'], { texto: `Ir a ${MARCA}`, ruta: '/' }, `${MARCA} nunca le pide su contraseña por correo.`);

/** Avisos que no deben impedir lo que ya se hizo. Dice si salió. */
export async function avisar(correo: Correo): Promise<boolean> {
  if (!correoListo()) return false;
  try { await enviarCorreo(correo); return true; } catch (e) {
    console.error(JSON.stringify({ nivel: 'error', tarea: 'aviso de acceso', error: (e as { code?: string }).code ?? (e as Error).name }));
    return false;
  }
}
