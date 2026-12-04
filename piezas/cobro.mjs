// Cobro en el ticket: dos estados («Ya pagó» con Efectivo, Tarjeta o Transferencia;
// «Por cobrar» con abono opcional, CLABE primero con concepto y liga fija con tarjeta después).
// PayPal.Me no forma parte de los ajustes de la app; PayPal entra como liga fija o vía conector de IA.

import { limpiarClabe } from "./clabe.mjs";
import { formatoFolio, formatoPesos, leerImporte, limpiarTexto } from "./formato.mjs";

export const LIMITE_LIGA_COBRO = 500;
export const LIMITE_TITULAR = 60;

export const FORMAS_PAGADO = [
  { id: "efectivo", etiqueta: "Efectivo" },
  { id: "tarjeta", etiqueta: "Tarjeta" },
  { id: "transferencia", etiqueta: "Transferencia" },
];

export const FORMAS_COBRO = [
  { id: "efectivo", etiqueta: "Efectivo", cobrado: true },
  { id: "tarjeta", etiqueta: "Tarjeta", cobrado: true },
  { id: "transferencia", etiqueta: "Transferencia", cobrado: true },
  { id: "liga", etiqueta: "Liga de pago", cobrado: true },
  { id: "por_cobrar", etiqueta: "Por cobrar", cobrado: false },
];

const IDS_FORMA = new Set(FORMAS_COBRO.map((f) => f.id));

/** ¿Es una forma de pago conocida? */
export function esFormaCobro(id) {
  return IDS_FORMA.has(id);
}

/** Etiqueta legible de la forma de pago. */
export function etiquetaForma(id) {
  const f = FORMAS_COBRO.find((x) => x.id === id);
  return f ? f.etiqueta : "Efectivo";
}

/**
 * Revisa la liga fija de cobro (Mercado Pago, Clip, Stripe o PayPal).
 * Solo https://, dominio con punto, sin espacios, sin credenciales, hasta 500 caracteres.
 */
export function revisarLigaCobro(valor) {
  const t = String(valor == null ? "" : valor).trim();
  if (!t) return { liga: "", motivo: "vacia" };
  if (t.length > LIMITE_LIGA_COBRO) return { liga: "", motivo: "larga" };
  if (/[\s<>"'`\\]/.test(t)) return { liga: "", motivo: "formato" };
  let u;
  try {
    u = new URL(t);
  } catch (e) {
    return { liga: "", motivo: "formato" };
  }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return { liga: "", motivo: "formato" };
  return { liga: u.href, motivo: "" };
}

/** Liga fija de cobro válida o vacío. */
export function limpiarLigaCobro(valor) {
  return revisarLigaCobro(valor).liga;
}

/**
 * Si la liga fija es un Stripe Payment Link (buy.stripe.com) y hay monto mayor a cero,
 * fija prefilled_amount=<centavos> con lo que resta (reemplazando cualquier valor previo;
 * funciona en ligas «Los clientes eligen qué pagar» y Stripe lo ignora en ligas de precio fijo).
 * Para cualquier otra plataforma, la liga sale intacta.
 */
export function prepararLigaFija(ligaCobro, montoCentavos) {
  const limpia = limpiarLigaCobro(ligaCobro);
  if (!limpia) return "";
  const c = Math.round(Number(montoCentavos) || 0);
  if (c <= 0) return limpia;
  try {
    const u = new URL(limpia);
    if (u.hostname.toLowerCase() === "buy.stripe.com") {
      u.searchParams.set("prefilled_amount", String(c));
      return u.href;
    }
  } catch (e) { /* ya validada */ }
  return limpia;
}

/**
 * Revisa el abono capturado en «Por cobrar» contra el total del ticket (en centavos).
 * Vacío o cero es válido (sin abono). Negativo, texto inválido o >= total detiene el ticket.
 */
export function revisarAbono(texto, totalCentavos) {
  const t = String(texto == null ? "" : texto).trim();
  if (!t) return { abono: 0, motivo: "" };
  const c = leerImporte(t);
  if (Number.isNaN(c) || c < 0) return { abono: NaN, motivo: "formato" };
  if (c === 0) return { abono: 0, motivo: "" };
  if (totalCentavos > 0 && c >= totalCentavos) return { abono: NaN, motivo: "excede" };
  return { abono: c, motivo: "" };
}

/**
 * Revisa un abono posterior sobre un ticket ya emitido contra su saldo pendiente (en centavos).
 * Exige 0 < monto <= saldo. Si monto === saldo, liquida el ticket.
 */
export function revisarMontoAbono(texto, saldoCentavos) {
  const t = String(texto == null ? "" : texto).trim();
  if (!t) return { monto: NaN, motivo: "vacio" };
  const c = leerImporte(t);
  if (Number.isNaN(c) || c <= 0) return { monto: NaN, motivo: "formato" };
  if (saldoCentavos > 0 && c > saldoCentavos) return { monto: NaN, motivo: "excede" };
  return { monto: c, motivo: "" };
}

/**
 * Arma las líneas del bloque de pago para el ticket de WhatsApp.
 * Solo agrega bloque cuando el ticket está «Por cobrar»; cuando «Ya pagó», devuelve [].
 * Orden: primero transferencia SPEI (CLABE, titular y Concepto: Ticket XXXX), luego liga fija
 * («O paga con tarjeta: <liga>», con prefilled_amount de lo que resta si es buy.stripe.com).
 */
export function lineasCobro({ estado, forma, folio, totalCentavos = 0, abonoCentavos = 0, clabe = "", titular = "", ligaCobro = "" } = {}) {
  const esPorCobrar = estado === "por_cobrar" || forma === "por_cobrar";
  if (!esPorCobrar) return [];
  const abono = Math.max(0, Math.round(Number(abonoCentavos) || 0));
  const resta = Math.max(0, Math.round(Number(totalCentavos) || 0) - abono);
  const clabeLimpia = limpiarClabe(clabe);
  const titularLimpio = limpiarTexto(titular, LIMITE_TITULAR);
  const ligaFija = prepararLigaFija(ligaCobro, resta > 0 ? resta : totalCentavos);

  const out = [];
  if (clabeLimpia) {
    out.push("Transferencia bancaria:", `CLABE: ${clabeLimpia}`);
    if (titularLimpio) out.push(`Titular: ${titularLimpio}`);
    if (folio != null) out.push(`Concepto: Ticket ${formatoFolio(folio)}`);
  }
  if (ligaFija) {
    if (out.length) out.push("", `O paga con tarjeta: ${ligaFija}`);
    else out.push(`Paga con tarjeta: ${ligaFija}`);
  }
  if (!out.length && abono === 0) {
    out.push("Pendiente por cobrar.");
  }
  return out;
}

/**
 * Arma el mensaje de WhatsApp para «Recordar saldo» desde Pendientes.
 * No incluye teléfono del cliente: se abre con wa.me/?text= para elegir el contacto en WhatsApp.
 */
export function armarRecordatorioSaldo({ negocio, folio, total = 0, abono = 0, clabe = "", titular = "", ligaCobro = "" } = {}) {
  const nombre = limpiarTexto(negocio, 40).replace(/\*/g, "") || "tu negocio";
  const folioTxt = formatoFolio(folio);
  const abonoLimpio = Math.max(0, Math.round(Number(abono) || 0));
  const resta = Math.max(0, Math.round(Number(total) || 0) - abonoLimpio);
  const lineas = [
    `Hola, te comparto el saldo pendiente de tu *Ticket ${folioTxt}* en *${nombre}*:`,
    "",
  ];
  if (abonoLimpio > 0) {
    lineas.push(`Total: ${formatoPesos(total)}`, `Abonó: ${formatoPesos(abonoLimpio)}`, `*Resta: ${formatoPesos(resta)}*`);
  } else {
    lineas.push(`*Resta: ${formatoPesos(resta)}*`);
  }
  const bloque = lineasCobro({ estado: "por_cobrar", folio, totalCentavos: total, abonoCentavos: abonoLimpio, clabe, titular, ligaCobro });
  if (bloque.length && !(bloque.length === 1 && bloque[0] === "Pendiente por cobrar.")) {
    lineas.push("", ...bloque);
  }
  return lineas.join("\n");
}
