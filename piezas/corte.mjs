// Pendientes y corte del día (y del mes). Funciones puras sin DOM ni almacenamiento.
// Cada venta conserva su fecha original y guarda cada cobro como movimiento { id, fecha, monto, forma }.
// Nunca guarda el teléfono ni el nombre del cliente.

import { esFormaCobro, etiquetaForma } from "./cobro.mjs";
import { formatoFolio, formatoPesos, limpiarTexto } from "./formato.mjs";

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const FORMAS_COBRADAS = ["efectivo", "tarjeta", "transferencia", "liga"];

export const LIMITE_HISTORIAL = 2000;
export const MENSAJE_HISTORIAL_LLENO = "El historial está lleno. Descarga el respaldo completo antes de limpiar ventas pagadas.";

/** Clave local del día: "2026-12-03". */
export function claveDia(fecha) {
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Clave local del mes: "2026-12". */
export function claveMes(fecha) {
  return claveDia(fecha).slice(0, 7);
}

/** Hora local "HH:MM". */
export function claveHora(fecha) {
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Fecha y hora local "YYYY-MM-DD HH:MM". */
export function claveFechaHora(fecha) {
  if (typeof fecha === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(fecha.trim())) {
    return fecha.trim();
  }
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(d.getTime())) {
    const ahora = new Date();
    return `${claveDia(ahora)} ${claveHora(ahora)}`;
  }
  return `${claveDia(d)} ${claveHora(d)}`;
}

/** Día "YYYY-MM-DD" de un movimiento. */
export function diaMovimiento(m) {
  return String(m && m.fecha || "").slice(0, 10);
}

/** Hora "HH:MM" de un movimiento. */
export function horaMovimiento(m) {
  return String(m && m.fecha || "").slice(11, 16);
}

/** Suma o resta días a una clave "YYYY-MM-DD". */
export function desplazarDia(dia, delta) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dia || ""));
  if (!m) return claveDia(new Date());
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + delta);
  return claveDia(d);
}

/** "2026-12-03" -> "3 dic 2026". */
export function formatoDiaCorto(dia) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dia || ""));
  if (!m) return String(dia || "");
  return `${Number(m[3])} ${MESES_CORTOS[Number(m[2]) - 1]} ${m[1]}`;
}

/** "2026-12" -> "diciembre 2026". */
export function formatoMes(mes) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(mes || ""));
  if (!m) return String(mes || "");
  return `${MESES_LARGOS[Number(m[2]) - 1]} ${m[1]}`;
}

function crearMovimiento(m, idPorDefecto, fechaPorDefecto) {
  if (!m || typeof m !== "object") return null;
  const monto = Math.round(Number(m.monto));
  if (!Number.isFinite(monto) || monto <= 0) return null;
  const forma = FORMAS_COBRADAS.includes(m.forma) ? m.forma : "efectivo";
  const fecha = m.fecha ? claveFechaHora(m.fecha) : fechaPorDefecto;
  const id = limpiarTexto(m.id, 52) || idPorDefecto;
  return { id, fecha, monto, forma };
}

/** Total cobrado acumulado sobre una venta (suma de sus movimientos). */
export function pagadoVenta(v) {
  if (!v) return 0;
  if (Array.isArray(v.movimientos)) {
    return v.movimientos.reduce((s, m) => s + (Number(m.monto) || 0), 0);
  }
  if (v.cobrado) return Math.max(0, Number(v.total) || 0);
  return Math.max(0, Number(v.abono) || 0);
}

/** Lo que falta por cobrar de una venta (0 si ya está liquidada). */
export function restaVenta(v) {
  if (!v) return 0;
  const total = Math.max(0, Number(v.total) || 0);
  return Math.max(0, total - pagadoVenta(v));
}

/** Forma de pago dominante de una venta cobrada (Anexo 20, p. 6: con varias formas, manda la de mayor monto). */
export function formaPrincipal(v) {
  if (!v) return "efectivo";
  const movs = Array.isArray(v.movimientos) ? v.movimientos : [];
  if (movs.length) {
    const sumas = { efectivo: 0, tarjeta: 0, transferencia: 0, liga: 0 };
    const ultimoIdx = { efectivo: -1, tarjeta: -1, transferencia: -1, liga: -1 };
    movs.forEach((m, idx) => {
      if (m.monto > 0 && FORMAS_COBRADAS.includes(m.forma)) {
        sumas[m.forma] += m.monto;
        ultimoIdx[m.forma] = idx;
      }
    });
    let mejor = movs[movs.length - 1].forma;
    let max = -1;
    for (const f of FORMAS_COBRADAS) {
      if (sumas[f] > max || (sumas[f] === max && sumas[f] > 0 && ultimoIdx[f] > ultimoIdx[mejor])) {
        max = sumas[f];
        mejor = f;
      }
    }
    return mejor;
  }
  const abono = Math.max(0, Number(v.abono) || 0);
  if (v.cobrado && abono > 0 && v.formaAbono) {
    const saldo = Math.max(0, v.total - abono);
    const fSaldo = v.formaSaldo || v.forma;
    return saldo >= abono ? fSaldo : v.formaAbono;
  }
  return v.forma || "efectivo";
}

/**
 * Crea o normaliza un registro limpio de venta para el corte.
 * Conserva saldos, importes y formas de pago de registros v3 (sin `movimientos`) y descarta cualquier dato personal ajeno.
 */
export function crearVenta({
  id,
  emisionId,
  folio,
  fecha,
  dia,
  hora,
  total,
  forma = "efectivo",
  cobrado,
  abono = 0,
  formaAbono = "",
  formaSaldo = "",
  factura = false,
  rapida = false,
  movimientos,
}) {
  const f = fecha ? (fecha instanceof Date ? fecha : new Date(fecha)) : new Date();
  const diaLimpio = /^\d{4}-\d{2}-\d{2}$/.test(String(dia || "")) ? String(dia) : claveDia(f);
  const horaLimpia = /^\d{2}:\d{2}$/.test(String(hora || "")) ? String(hora) : claveHora(f);
  const fechaVenta = `${diaLimpio} ${horaLimpia}`;
  const folioLimpio = Math.max(0, Math.floor(Number(folio) || 0));
  const totalLimpio = Math.max(0, Math.round(Number(total) || 0));
  const formaLimpia = esFormaCobro(forma) ? forma : "efectivo";
  const idExplicito = limpiarTexto(emisionId || id, 40);
  const idLimpio = idExplicito || `${diaLimpio}-${formatoFolio(folioLimpio)}-${horaLimpia.replace(":", "")}`;

  let movs = [];
  if (Array.isArray(movimientos)) {
    const usados = new Set();
    movimientos.forEach((m, i) => {
      const limpio = crearMovimiento(m, `${idLimpio}-m${i + 1}`, fechaVenta);
      if (!limpio) return;
      let mid = limpio.id;
      let n = i + 2;
      while (usados.has(mid)) mid = `${idLimpio}-m${n++}`;
      usados.add(mid);
      movs.push({ ...limpio, id: mid });
    });
  } else {
    // Migración desde formato v3 o creación inicial con forma/abono
    const estaCobradoV3 = typeof cobrado === "boolean" ? (formaLimpia === "por_cobrar" ? false : cobrado) : formaLimpia !== "por_cobrar";
    const abonoBruto = Math.max(0, Math.round(Number(abono) || 0));
    const abonoLimpio = abonoBruto > 0 && abonoBruto < totalLimpio ? abonoBruto : 0;
    const formaAbonoLimpia = abonoLimpio > 0 ? (FORMAS_COBRADAS.includes(formaAbono) ? formaAbono : "efectivo") : "";
    const formaSaldoLimpia = estaCobradoV3 && abonoLimpio > 0
      ? (FORMAS_COBRADAS.includes(formaSaldo) ? formaSaldo : (FORMAS_COBRADAS.includes(formaLimpia) ? formaLimpia : "efectivo"))
      : "";
    if (estaCobradoV3) {
      if (abonoLimpio > 0 && formaAbonoLimpia) {
        movs.push({ id: `${idLimpio}-m1`, fecha: fechaVenta, monto: abonoLimpio, forma: formaAbonoLimpia });
        movs.push({ id: `${idLimpio}-m2`, fecha: fechaVenta, monto: totalLimpio - abonoLimpio, forma: formaSaldoLimpia });
      } else if (totalLimpio > 0) {
        const fCobro = FORMAS_COBRADAS.includes(formaLimpia) ? formaLimpia : "efectivo";
        movs.push({ id: `${idLimpio}-m1`, fecha: fechaVenta, monto: totalLimpio, forma: fCobro });
      }
    } else if (abonoLimpio > 0) {
      movs.push({ id: `${idLimpio}-m1`, fecha: fechaVenta, monto: abonoLimpio, forma: formaAbonoLimpia });
    }
  }

  const pagado = movs.reduce((s, m) => s + m.monto, 0);
  const estaCobrado = totalLimpio > 0 && pagado >= totalLimpio;
  const formaDerivada = estaCobrado
    ? formaPrincipal({ movimientos: movs, forma: formaLimpia })
    : "por_cobrar";
  const ultimoMov = movs.length ? movs[movs.length - 1] : null;
  const primerMov = movs.length ? movs[0] : null;
  const abonoDerivado = !estaCobrado
    ? pagado
    : (movs.length > 1 ? pagado - ultimoMov.monto : 0);
  const formaAbonoDerivada = abonoDerivado > 0 && primerMov ? primerMov.forma : "";
  const formaSaldoDerivada = estaCobrado && movs.length > 1 && ultimoMov ? ultimoMov.forma : "";

  return {
    id: idLimpio,
    folio: folioLimpio,
    dia: diaLimpio,
    hora: horaLimpia,
    total: totalLimpio,
    forma: formaDerivada,
    cobrado: estaCobrado,
    abono: abonoDerivado,
    formaAbono: formaAbonoDerivada,
    formaSaldo: formaSaldoDerivada,
    factura: factura === true,
    rapida: rapida === true,
    movimientos: movs,
  };
}

/** ¿El historial alcanzó el límite y requiere respaldo antes de agregar más ventas? */
export function historialLleno(historial) {
  return Array.isArray(historial) && historial.length >= LIMITE_HISTORIAL;
}

/**
 * Limpia una lista leída de localStorage, descartando registros dañados y campos no permitidos.
 * Nunca recorta ni borra ventas ni saldos abiertos en silencio.
 */
export function sanitizarHistorial(lista) {
  if (!Array.isArray(lista)) return [];
  const limpia = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(item.dia || ""))) continue;
    const total = Math.round(Number(item.total));
    if (!Number.isFinite(total) || total <= 0) continue;
    limpia.push(crearVenta(item));
  }
  return limpia;
}

/**
 * Agrega una venta al historial.
 * - Si viene con id/emisionId explícito y ya existe, no crea un segundo registro (idempotente).
 * - Si el historial llegó a LIMITE_HISTORIAL, detiene la escritura con error sin borrar nada.
 */
export function agregarVenta(historial, venta) {
  const base = Array.isArray(historial) ? historial.slice() : [];
  const tieneIdExplicito = Boolean(venta && limpiarTexto(venta.emisionId || venta.id, 40));
  const v = crearVenta(venta);
  if (tieneIdExplicito && base.some((x) => x.id === v.id)) {
    return base;
  }
  if (base.length >= LIMITE_HISTORIAL) {
    const err = new Error(MENSAJE_HISTORIAL_LLENO);
    err.code = "HISTORIAL_LLENO";
    throw err;
  }
  let id = v.id;
  let sufijo = 2;
  while (base.some((x) => x.id === id)) {
    id = `${v.id}-${sufijo++}`;
  }
  const final = id === v.id
    ? v
    : crearVenta({
      ...v,
      id,
      movimientos: v.movimientos.map((m, i) => ({ ...m, id: `${id}-m${i + 1}` })),
    });
  base.push(final);
  return base;
}

/**
 * Registra un abono o liquidación como movimiento con fecha propia sobre la misma venta,
 * sin cambiar su folio ni su fecha original. Valida 0 < monto <= saldo.
 */
export function registrarAbono(historial, id, montoCentavos, formaPago = "efectivo", fecha = new Date()) {
  const forma = FORMAS_COBRADAS.includes(formaPago) ? formaPago : "efectivo";
  const monto = Math.round(Number(montoCentavos));
  if (!Number.isFinite(monto) || monto <= 0) return Array.isArray(historial) ? historial.slice() : [];
  const fechaMov = claveFechaHora(fecha);
  return (historial || []).map((v) => {
    if (v.id !== id) return v;
    const saldo = restaVenta(v);
    if (saldo <= 0 || monto > saldo) return v;
    const movs = Array.isArray(v.movimientos) ? v.movimientos.slice() : [];
    const usados = new Set(movs.map((m) => m.id));
    let n = movs.length + 1;
    let mid = `${v.id}-m${n}`;
    while (usados.has(mid)) mid = `${v.id}-m${++n}`;
    movs.push({ id: mid, fecha: fechaMov, monto, forma });
    return crearVenta({ ...v, movimientos: movs });
  });
}

/**
 * Marca una venta pendiente como cobrada registrando únicamente el saldo restante
 * como movimiento con su propia fecha (por defecto ahora).
 */
export function marcarCobrada(historial, id, formaPago = "efectivo", fecha = new Date()) {
  const venta = (historial || []).find((v) => v.id === id);
  if (!venta) return Array.isArray(historial) ? historial.slice() : [];
  const saldo = restaVenta(venta);
  if (saldo <= 0) return Array.isArray(historial) ? historial.slice() : [];
  return registrarAbono(historial, id, saldo, formaPago, fecha);
}

/** Cambia la marca de si el cliente pidió factura en una venta. */
export function alternarFactura(historial, id) {
  return (historial || []).map((v) => (v.id === id ? { ...v, factura: !v.factura } : v));
}

/** Todas las ventas pendientes de cobro en cualquier fecha. */
export function pendientesAbiertos(historial) {
  return (historial || []).filter((v) => restaVenta(v) > 0);
}

/** Quita las ventas ya liquidadas y conserva únicamente los saldos abiertos, sin alterar fechas ni movimientos. */
export function limpiarVentasPagadas(historial) {
  return pendientesAbiertos(sanitizarHistorial(historial));
}

/**
 * Exporta todas las ventas y todos sus movimientos sin filtro de día o mes,
 * listos para descargarse como archivo JSON sin nombres ni teléfonos de clientes.
 */
export function exportarRespaldoCompleto(negocio, historial, { ultimoFolio = 0, fecha = new Date() } = {}) {
  const nombre = limpiarTexto(negocio, 40) || "Mi negocio";
  const limpias = sanitizarHistorial(historial);
  const maxFolio = limpias.reduce((m, v) => Math.max(m, v.folio), Math.max(0, Math.floor(Number(ultimoFolio) || 0)));
  let totalMovimientos = 0;
  let totalPendientes = 0;
  let totalSaldoPendiente = 0;
  const ventas = limpias.map((v) => {
    const saldo = restaVenta(v);
    totalMovimientos += v.movimientos.length;
    if (saldo > 0) {
      totalPendientes += 1;
      totalSaldoPendiente += saldo;
    }
    return {
      id: v.id,
      folio: v.folio,
      dia: v.dia,
      hora: v.hora,
      total: v.total,
      forma: v.forma,
      cobrado: v.cobrado,
      abono: v.abono,
      formaAbono: v.formaAbono,
      formaSaldo: v.formaSaldo,
      saldo,
      factura: v.factura,
      rapida: v.rapida,
      movimientos: v.movimientos.map((m) => ({
        id: m.id,
        fecha: m.fecha,
        monto: m.monto,
        forma: m.forma,
      })),
    };
  });
  return {
    version: 1,
    unidades: "centavos",
    negocio: nombre,
    generado: claveFechaHora(fecha),
    ultimoFolio: maxFolio,
    totalVentas: ventas.length,
    totalMovimientos,
    pendientesAbiertos: totalPendientes,
    totalSaldoPendiente,
    ventas,
  };
}

function acumularPeriodo(historial, esDelPeriodo) {
  const lista = Array.isArray(historial) ? historial : [];
  const porForma = {
    efectivo: { total: 0, cantidad: 0 },
    tarjeta: { total: 0, cantidad: 0 },
    transferencia: { total: 0, cantidad: 0 },
    liga: { total: 0, cantidad: 0 },
  };
  let totalCobrado = 0;
  let totalPendiente = 0;
  let ventasCobradas = 0;
  const ventas = [];
  const movimientos = [];
  const ventasInvolucradas = [];
  const vistas = new Set();
  const pendientes = [];
  const saldosAbiertos = [];
  let totalSaldosAbiertos = 0;
  const conFactura = [];
  const sinFactura = [];
  let totalConFactura = 0;
  let totalSinFactura = 0;
  let mayorSinFactura = null;

  for (const item of lista) {
    const v = Array.isArray(item.movimientos) ? item : crearVenta(item);
    const ventaEnPeriodo = esDelPeriodo(v.dia);
    const movsEnPeriodo = v.movimientos.filter((m) => esDelPeriodo(diaMovimiento(m)));
    const resta = restaVenta(v);

    if (resta > 0) {
      saldosAbiertos.push(v);
      totalSaldosAbiertos += resta;
    }

    if (ventaEnPeriodo) {
      ventas.push(v);
      if (resta > 0) {
        totalPendiente += resta;
        pendientes.push(v);
      }
      if (v.factura) {
        conFactura.push(v);
        totalConFactura += v.total;
      } else if (v.cobrado) {
        sinFactura.push(v);
        totalSinFactura += v.total;
        if (!mayorSinFactura || v.total > mayorSinFactura.total) mayorSinFactura = v;
      }
    }

    for (const m of movsEnPeriodo) {
      totalCobrado += m.monto;
      const bucket = porForma[m.forma] || porForma.efectivo;
      bucket.total += m.monto;
      bucket.cantidad += 1;
      movimientos.push({ venta: v, movimiento: m });
    }

    if (v.cobrado && v.movimientos.length) {
      const ultimoMov = v.movimientos[v.movimientos.length - 1];
      if (esDelPeriodo(diaMovimiento(ultimoMov))) ventasCobradas += 1;
    }

    if ((ventaEnPeriodo || movsEnPeriodo.length > 0) && !vistas.has(v.id)) {
      vistas.add(v.id);
      ventasInvolucradas.push(v);
    }
  }

  return {
    ventas,
    ventasInvolucradas,
    movimientos,
    cantidad: ventas.length,
    cantidadCobros: movimientos.length,
    ventasCobradas,
    totalVendido: ventas.reduce((s, v) => s + v.total, 0),
    totalCobrado,
    totalPendiente,
    porForma,
    pendientes,
    saldosAbiertos,
    totalSaldosAbiertos,
    conFactura,
    totalConFactura,
    sinFactura,
    totalSinFactura,
    mayorSinFactura,
  };
}

/** Resumen de un día ("YYYY-MM-DD"): suma únicamente los movimientos cobrados ese día. */
export function resumenDia(historial, dia) {
  return { dia, ...acumularPeriodo(historial, (d) => d === dia) };
}

/** Resumen de un mes ("YYYY-MM"): suma únicamente los movimientos cobrados ese mes. */
export function resumenMes(historial, mes) {
  return { mes, ...acumularPeriodo(historial, (d) => d.startsWith(mes + "-")) };
}

function pistaFormaSat(forma) {
  if (forma === "efectivo") return "01 Efectivo";
  if (forma === "transferencia") return "03 Transferencia electrónica";
  if (forma === "tarjeta") return "04 Tarjeta de crédito o 28 Tarjeta de débito";
  if (forma === "liga") return "revisar en tu plataforma si fue crédito (04), débito (28) o transferencia (03)";
  return "por confirmar";
}

function etiquetaConteoCobrado(r) {
  if (r.ventasCobradas > 0) {
    return `${r.ventasCobradas} ${r.ventasCobradas === 1 ? "venta cobrada" : "ventas cobradas"}`;
  }
  if (r.cantidadCobros > 0) {
    return `${r.cantidadCobros} ${r.cantidadCobros === 1 ? "cobro" : "cobros"}`;
  }
  return "0 ventas cobradas";
}

function lineasDetalleRespaldo(ventasInvolucradas, esDelPeriodo) {
  const lineas = [];
  for (const v of ventasInvolucradas) {
    const sufijo = v.rapida ? " | Venta rápida" : "";
    lineas.push(`Ticket ${formatoFolio(v.folio)} | Venta: ${v.dia} | Total: ${formatoPesos(v.total)}${sufijo}`);
    const movs = (v.movimientos || []).filter((m) => esDelPeriodo(diaMovimiento(m)));
    if (movs.length) {
      for (const m of movs) {
        lineas.push(`Cobro: ${m.id} | ${m.fecha} | ${formatoPesos(m.monto)} | ${etiquetaForma(m.forma)}`);
      }
    } else {
      lineas.push("Cobro: sin cobros en este periodo");
    }
    lineas.push(`Saldo: ${formatoPesos(restaVenta(v))} | Pidió factura: ${v.factura ? "sí" : "no"}`);
  }
  return lineas;
}

function lineasSaldosAbiertos(r, etiquetaPeriodo) {
  const abiertos = Array.isArray(r.saldosAbiertos) ? r.saldosAbiertos : (r.pendientes || []);
  if (!abiertos.length) return [];
  const totalAbiertos = typeof r.totalSaldosAbiertos === "number"
    ? r.totalSaldosAbiertos
    : abiertos.reduce((s, v) => s + restaVenta(v), 0);
  const lineas = [
    "",
    `Saldos abiertos (cualquier fecha, no se suman a lo cobrado ${etiquetaPeriodo}): ${formatoPesos(totalAbiertos)} (${abiertos.length})`,
  ];
  for (const v of abiertos) {
    const pagado = pagadoVenta(v);
    const saldo = restaVenta(v);
    lineas.push(`- Ticket ${formatoFolio(v.folio)} | Venta: ${v.dia} | Total: ${formatoPesos(v.total)} | Abonos: ${formatoPesos(pagado)} | Saldo: ${formatoPesos(saldo)}`);
  }
  return lineas;
}

/** Texto claro del corte del día para «Mandarme el corte» o «Copiar para tu IA», con saldos abiertos y detalle de respaldo. */
export function textoCorteDia(negocio, r) {
  const nombre = limpiarTexto(negocio, 40) || "Mi negocio";
  const lineas = [
    `Corte del día · ${nombre}`,
    `Fecha: ${formatoDiaCorto(r.dia)}`,
    "",
    `Total cobrado: ${formatoPesos(r.totalCobrado)} (${etiquetaConteoCobrado(r)})`,
  ];
  for (const id of FORMAS_COBRADAS) {
    const b = r.porForma[id];
    if (b.cantidad > 0) {
      lineas.push(`- ${etiquetaForma(id)}: ${formatoPesos(b.total)} (${b.cantidad})`);
    }
  }
  lineas.push(...lineasSaldosAbiertos(r, "del día"));
  if (r.conFactura.length) {
    lineas.push("", `Pidieron factura: ${r.conFactura.length} (${formatoPesos(r.totalConFactura)}). Confirma en tu proveedor cuáles ya se emitieron.`);
    lineas.push(`- Folios: ${r.conFactura.map((v) => formatoFolio(v.folio)).join(", ")}`);
  }
  if (r.sinFactura.length) {
    lineas.push("", `Ventas cobradas sin marca de solicitud: ${formatoPesos(r.totalSinFactura)} (${r.sinFactura.length})`);
  }
  const involucradas = r.ventasInvolucradas || r.ventas || [];
  if (involucradas.length) {
    lineas.push("", "Detalle de ventas y cobros para respaldo:");
    lineas.push(...lineasDetalleRespaldo(involucradas, (d) => d === r.dia));
  }
  return lineas.join("\n");
}

/** Texto claro del corte del mes, listo para conciliar por folio y movimiento y preparar la factura global. */
export function textoCorteMes(negocio, r) {
  const nombre = limpiarTexto(negocio, 40) || "Mi negocio";
  const lineas = [
    `Corte del mes · ${nombre}`,
    `Mes: ${formatoMes(r.mes)}`,
    "",
    `Total cobrado: ${formatoPesos(r.totalCobrado)} (${etiquetaConteoCobrado(r)})`,
  ];
  for (const id of FORMAS_COBRADAS) {
    const b = r.porForma[id];
    if (b.cantidad > 0) {
      lineas.push(`- ${etiquetaForma(id)}: ${formatoPesos(b.total)} (${b.cantidad})`);
    }
  }
  lineas.push(...lineasSaldosAbiertos(r, "del mes"));
  lineas.push(
    "",
    `Pidieron factura: ${r.conFactura.length} (${formatoPesos(r.totalConFactura)}). Confirma en tu proveedor cuáles ya se emitieron.`,
    `Ventas cobradas sin marca de solicitud: ${r.sinFactura.length} (${formatoPesos(r.totalSinFactura)}). Cruza todas las ventas con las facturas emitidas antes de preparar la global.`
  );
  if (r.mayorSinFactura) {
    const fp = formaPrincipal(r.mayorSinFactura);
    lineas.push(`Ticket de mayor monto sin marca de solicitud: ${formatoFolio(r.mayorSinFactura.folio)} (${formatoPesos(r.mayorSinFactura.total)}, ${etiquetaForma(fp)} -> SAT: ${pistaFormaSat(fp)})`);
  }
  const involucradas = r.ventasInvolucradas || r.ventas || [];
  if (involucradas.length) {
    lineas.push("", "Detalle de ventas y cobros para respaldo:");
    lineas.push(...lineasDetalleRespaldo(involucradas, (d) => d.startsWith(r.mes + "-")));
  }
  return lineas.join("\n");
}
