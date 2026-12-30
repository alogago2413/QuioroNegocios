/** Lo que debe llevar una contraseña nueva. La pantalla lo va marcando y el servidor revisa lo mismo. */
const COMUNES = /^(?:(.)\1+|0?123456789\d*|9876543210|qwerty(?:uiop)?\d*|contrase[ñn]a\d*|password\d*|administrador\d*|caudal\d*|quioro\d*|costarica\d*|teamo\d*)[.!*@#$%-]*\d*$/iu;
export const MINIMO = 10;
export const REQUISITOS: { texto: string; falta: string; cumple: (t: string) => boolean }[] = [
  { texto: `Al menos ${MINIMO} caracteres`, falta: `debe tener al menos ${MINIMO} caracteres`, cumple: (t) => t.length >= MINIMO },
  { texto: 'Una letra minúscula', falta: 'debe llevar una letra minúscula', cumple: (t) => /\p{Ll}/u.test(t) },
  { texto: 'Una letra mayúscula', falta: 'debe llevar una letra mayúscula', cumple: (t) => /\p{Lu}/u.test(t) },
  { texto: 'Un número', falta: 'debe llevar un número', cumple: (t) => /\d/.test(t) },
  { texto: 'Un símbolo, como . - ! o #', falta: 'debe llevar un símbolo, como . - ! o #', cumple: (t) => /[^\p{L}\p{N}\s]/u.test(t) },
  { texto: 'Que no sea fácil de adivinar', falta: 'es muy fácil de adivinar', cumple: (t) => t !== '' && !COMUNES.test(t.replace(/\s/g, '')) },
];
export type Fuerza = 'débil' | 'regular' | 'fuerte';
/** Débil si le falta algo. Lo que más la fortalece es que sea larga y variada. */
export function fuerzaDe(t: string): Fuerza {
  if (!REQUISITOS.every((r) => r.cumple(t))) return 'débil';
  return t.length >= 14 && new Set(t).size >= 9 ? 'fuerte' : 'regular';
}
