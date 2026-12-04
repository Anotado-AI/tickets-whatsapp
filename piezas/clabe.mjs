// Validación de la CLABE interbancaria de 18 dígitos (México).
// Estructura: 3 banco + 3 plaza + 11 cuenta + 1 dígito de control.
// Algoritmo del dígito de control: factores de peso cíclicos 3, 7, 1 sobre los primeros 17 dígitos,
// residuo módulo 10 de cada producto, suma módulo 10, y (10 - residuo) % 10.

const PESOS = [3, 7, 1];

/** Calcula el dígito de control (0 a 9) de los primeros 17 dígitos de una CLABE, o NaN si no son 17 dígitos. */
export function digitoControlClabe(primeros17) {
  const s = String(primeros17 == null ? "" : primeros17);
  if (!/^\d{17}$/.test(s)) return NaN;
  let suma = 0;
  for (let i = 0; i < 17; i++) suma += (Number(s[i]) * PESOS[i % 3]) % 10;
  return (10 - (suma % 10)) % 10;
}

/**
 * Revisa una CLABE escrita por la persona (acepta espacios o guiones al capturar).
 * Devuelve { clabe, motivo }:
 *   clabe:  los 18 dígitos sin espacios si es válida, o vacío si no.
 *   motivo: "" (válida), "vacia", "formato" (letras o símbolos), "largo" (no tiene 18 dígitos)
 *           o "digito" (el dígito de control no coincide).
 */
export function revisarClabe(valor) {
  const bruto = String(valor == null ? "" : valor).trim();
  if (!bruto) return { clabe: "", motivo: "vacia" };
  if (/[^\d\s-]/.test(bruto)) return { clabe: "", motivo: "formato" };
  const digitos = bruto.replace(/\D/g, "");
  if (digitos.length !== 18) return { clabe: "", motivo: "largo" };
  if (digitoControlClabe(digitos.slice(0, 17)) !== Number(digitos[17])) {
    return { clabe: "", motivo: "digito" };
  }
  return { clabe: digitos, motivo: "" };
}

/** CLABE válida de 18 dígitos sin espacios, o vacío. */
export function limpiarClabe(valor) {
  return revisarClabe(valor).clabe;
}

/** Formatea una CLABE de 18 dígitos para lectura en pantalla (banco · plaza · cuenta · control). */
export function formatoClabe(clabe) {
  const d = String(clabe == null ? "" : clabe).replace(/\D/g, "");
  if (d.length !== 18) return d;
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 17)} ${d.slice(17)}`;
}
