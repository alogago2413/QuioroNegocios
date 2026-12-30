// El usuario con que entra cada persona de una empresa: nombre.apellido.empresa, sin tildes ni espacios.
const limpiar = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** «De la O Mora» se toma como «delao»: la partícula sola no dice nada. */
const primerApellido = (t: string): string => limpiar(/^\s*(?:(?:de|del|la|las|los|san|y)\s+)*\S+/i.exec(t)?.[0] ?? '');
export const sufijoEmpresa = (empresa: string): string => limpiar(empresa).slice(0, 40) || 'empresa';
export function armarUsuario(nombre: string, apellidos: string, empresa: string, numero = 1): string {
  const persona = [limpiar(nombre.trim().split(/\s+/)[0] ?? ''), primerApellido(apellidos)].filter(Boolean).join('.') || 'persona';
  return `${persona}${numero > 1 ? numero : ''}.${sufijoEmpresa(empresa)}`;
}
export const USUARIO = /^[a-z0-9]+(\.[a-z0-9]+)+$/;
