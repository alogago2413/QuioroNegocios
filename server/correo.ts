import { createTransport, type Transporter } from 'nodemailer';
import { MARCA } from '../shared/marca.ts';
import { config } from './config.ts';
import { LOGO } from './logo-correo.ts';

/** `de` es el nombre visible y `responder` a quién le llega la respuesta; la dirección que envía es siempre la del sistema. */
export interface Correo { para: string; asunto: string; texto: string; html: string; de?: string; responder?: string; adjunto?: { nombre: string; contenido: Buffer } }
export type Enviar = (c: Correo) => Promise<void>;

let sustituto: Enviar | undefined;
/** Solo para las pruebas: recibe los correos en vez de enviarlos. */
export const sustituirEnvio = (e?: Enviar): void => { sustituto = e; };
export const correoListo = (): boolean => Boolean(sustituto) || Boolean(config.correo.servidor && config.correo.remitente && (!config.correo.usuario || config.correo.clave));

let transporte: Transporter | undefined;
/** Envía por el servidor SMTP de las variables de entorno. Siempre con conexión cifrada, salvo un servidor en este mismo equipo. */
export const enviarCorreo: Enviar = async (correo) => {
  if (sustituto) return sustituto(correo);
  const { para, asunto, texto, html, de = MARCA, responder, adjunto } = correo;
  if (!correoListo()) throw new Error('Falta configurar el correo (variables SMTP_*).');
  const { servidor, puerto, usuario, clave, remitente } = config.correo;
  const local = servidor === 'localhost' || servidor === '127.0.0.1';
  transporte ??= createTransport({
    host: servidor, port: puerto, secure: puerto === 465, requireTLS: puerto !== 465 && !local,
    auth: usuario ? { user: usuario, pass: clave } : undefined,
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  });
  await transporte.sendMail({ from: { name: de, address: remitente }, to: para, ...(responder ? { replyTo: responder } : {}), subject: asunto, text: texto, html, attachments: [
    { filename: 'quioro.png', content: LOGO, contentType: 'image/png', cid: 'marca', contentDisposition: 'inline' },
    ...(adjunto ? [{ filename: adjunto.nombre, content: adjunto.contenido, contentType: 'application/pdf' }] : []),
  ] });
};
