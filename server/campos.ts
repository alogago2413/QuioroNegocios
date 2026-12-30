import { z } from 'zod';
import { REQUISITOS } from '../shared/clave.ts';
import { esFecha, hoy } from '../shared/fechas.ts';
import { MEDIOS, TASAS, type Medio } from '../shared/negocio.ts';

const TOPE = 1_000_000_000_00; // mil millones de colones, en céntimos
export const texto = (max = 120) => z.string().trim().min(1, 'es obligatorio').max(max);
export const opcional = (max = 500) => z.string().trim().max(max).default('');
export const monto = z.number().int().min(0, 'no puede ser negativo').max(TOPE);
export const montoPositivo = z.number().int().positive('debe ser mayor que cero').max(TOPE);
/** En milésimas: hasta un millón de unidades. */
export const cantidad = z.number().int().min(0, 'no puede ser negativa').max(1_000_000_000);
export const cantidadPositiva = z.number().int().positive('debe ser mayor que cero').max(1_000_000_000);
export const fecha = z.string().refine(esFecha, 'no es una fecha válida');
/** Lo que ya pasó: ventas, compras y pagos no se registran con fecha futura. */
export const fechaPasada = fecha.refine((f) => f <= hoy(), 'no puede ser una fecha futura');
export const fechaOpcional = z.union([z.literal(''), fecha]).default('');
export const ref = z.number().int().positive();
export const si = z.boolean().transform(Number);
export const medio = z.enum(Object.keys(MEDIOS) as [Medio, ...Medio[]]);
export const tasa = z.number().refine((t) => (TASAS as readonly number[]).includes(t), 'no es una tarifa de IVA válida');
/** La genera la pantalla al abrir el formulario: si la solicitud se repite, no se registra dos veces. */
export const llave = z.uuid('no es válida');
export const correo = z.string().trim().toLowerCase().pipe(z.email('no es un correo válido')).pipe(z.string().max(200));
export const correoOpcional = z.union([z.literal(''), correo]).default('');
/** Sin enlaces ni etiquetas: el nombre sale en correos y no debe servir para engaños. */
export const nombrePersona = z.string().trim().min(1, 'es obligatorio').max(80).refine((t) => !/[<>@/\\\p{Cc}]|:|www\.|\.(com|net|org|info|xyz|ru|cn|top)\b/iu.test(t), 'solo puede llevar el nombre, sin enlaces ni símbolos');
export const claveNueva = z.string().max(200).superRefine((t, c) => { const r = REQUISITOS.find((x) => !x.cumple(t)); if (r) c.addIssue({ code: 'custom', message: r.falta }); });
