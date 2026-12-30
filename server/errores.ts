import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { Context } from 'hono';
import { z } from 'zod';

export class ErrorApi extends Error {
  estado: ContentfulStatusCode;
  constructor(estado: ContentfulStatusCode, mensaje: string) {
    super(mensaje);
    this.estado = estado;
  }
}

z.config(z.locales.es());

export async function leerCuerpo<T extends z.ZodType>(c: Context, esquema: T): Promise<z.output<T>> {
  let datos: unknown;
  try { datos = await c.req.json(); } catch { throw new ErrorApi(400, 'El contenido enviado no es JSON válido.'); }
  const r = esquema.safeParse(datos);
  if (!r.success) {
    const p = r.error.issues[0];
    throw new ErrorApi(422, p ? `${p.path.join('.') || 'Datos'}: ${p.message}` : 'Datos inválidos.');
  }
  return r.data;
}
export function idDe(c: Context, nombre = 'id'): number {
  const id = Number(c.req.param(nombre));
  if (!Number.isSafeInteger(id) || id <= 0) throw new ErrorApi(404, 'No se encontró el registro.');
  return id;
}
