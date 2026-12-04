import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agregarVenta,
  alternarFactura,
  claveDia,
  claveMes,
  crearVenta,
  desplazarDia,
  exportarRespaldoCompleto,
  formaPrincipal,
  formatoDiaCorto,
  formatoMes,
  historialLleno,
  LIMITE_HISTORIAL,
  limpiarVentasPagadas,
  marcarCobrada,
  MENSAJE_HISTORIAL_LLENO,
  pagadoVenta,
  pendientesAbiertos,
  registrarAbono,
  restaVenta,
  resumenDia,
  resumenMes,
  sanitizarHistorial,
  textoCorteDia,
  textoCorteMes,
} from "./corte.mjs";

test("crearVenta nunca guarda teléfono ni nombre y soporta abono, movimientos y venta rápida", () => {
  const v = crearVenta({
    folio: 43,
    fecha: new Date(2026, 11, 3, 13, 5),
    total: 48000,
    forma: "por_cobrar",
    abono: 20000,
    formaAbono: "transferencia",
    factura: true,
    telefono: "5512345678",
    cliente: "Juan Pérez",
  });
  assert.equal(v.cobrado, false);
  assert.equal(v.abono, 20000);
  assert.equal(v.formaAbono, "transferencia");
  assert.equal(v.movimientos.length, 1);
  assert.equal(v.movimientos[0].fecha, "2026-12-03 13:05");
  assert.equal(restaVenta(v), 28000);
  assert.equal(JSON.stringify(v).includes("5512345678"), false);
  assert.equal(JSON.stringify(v).includes("Juan"), false);

  const rap = crearVenta({ folio: 44, dia: "2026-12-03", hora: "14:00", total: 2400, forma: "efectivo", rapida: true });
  assert.equal(rap.rapida, true);
  assert.equal(rap.cobrado, true);
  assert.equal(rap.movimientos.length, 1);
});

test("encargo con abono de $200 por transferencia y saldo de $280 con tarjeta el mismo día cuadra la caja", () => {
  let h = [];
  h = agregarVenta(h, { folio: 42, dia: "2026-12-03", hora: "10:20", total: 35200, forma: "efectivo" });
  h = agregarVenta(h, { folio: 43, dia: "2026-12-03", hora: "13:05", total: 48000, forma: "por_cobrar", abono: 20000, formaAbono: "transferencia", factura: true });
  h = agregarVenta(h, { folio: 44, dia: "2026-12-03", hora: "14:15", total: 2400, forma: "efectivo", rapida: true });

  let d = resumenDia(h, "2026-12-03");
  assert.equal(d.totalCobrado, 57600, "$352 + $200 abono + $24 venta rápida");
  assert.equal(d.totalPendiente, 28000, "resta $280");
  assert.equal(d.porForma.efectivo.total, 37600);
  assert.equal(d.porForma.transferencia.total, 20000);
  assert.equal(pendientesAbiertos(h).length, 1);

  const tdAntes = textoCorteDia("Panadería San José", d);
  assert.ok(tdAntes.includes("Saldos abiertos (cualquier fecha, no se suman a lo cobrado del día): $280.00 (1)"));
  assert.ok(tdAntes.includes("- Ticket 0043 | Venta: 2026-12-03 | Total: $480.00 | Abonos: $200.00 | Saldo: $280.00"));

  const idEncargo = d.pendientes[0].id;
  h = marcarCobrada(h, idEncargo, "tarjeta", new Date(2026, 11, 3, 15, 0));
  const encargoLiquidado = h.find((x) => x.id === idEncargo);
  assert.equal(encargoLiquidado.cobrado, true);
  assert.equal(encargoLiquidado.formaSaldo, "tarjeta");
  assert.equal(formaPrincipal(encargoLiquidado), "tarjeta", "$280 tarjeta > $200 transferencia");

  d = resumenDia(h, "2026-12-03");
  assert.equal(d.totalPendiente, 0);
  assert.equal(d.totalCobrado, 85600, "$352 + $480 + $24");
  assert.equal(d.porForma.efectivo.total, 37600);
  assert.equal(d.porForma.transferencia.total, 20000);
  assert.equal(d.porForma.tarjeta.total, 28000);
});

test("Hallazgo 1: cobrar otro día y otro mes conserva la fecha de venta y suma cada movimiento en su periodo", () => {
  let h = agregarVenta([], { folio: 43, dia: "2026-12-03", hora: "13:05", total: 48000, forma: "por_cobrar", abono: 20000, formaAbono: "transferencia" });
  h = marcarCobrada(h, h[0].id, "tarjeta", new Date(2026, 11, 4, 10, 15));

  assert.equal(h[0].dia, "2026-12-03", "la fecha original de venta no cambia");
  assert.equal(h[0].movimientos.length, 2);
  assert.equal(h[0].movimientos[0].fecha, "2026-12-03 13:05");
  assert.equal(h[0].movimientos[1].fecha, "2026-12-04 10:15");
  assert.equal(h[0].movimientos[1].monto, 28000);

  const d3 = resumenDia(h, "2026-12-03");
  assert.equal(d3.totalCobrado, 20000);
  assert.equal(d3.porForma.transferencia.total, 20000);
  assert.equal(d3.porForma.tarjeta.total, 0);

  const d4 = resumenDia(h, "2026-12-04");
  assert.equal(d4.totalCobrado, 28000);
  assert.equal(d4.porForma.transferencia.total, 0);
  assert.equal(d4.porForma.tarjeta.total, 28000);

  // Cruce de mes: 30-nov -> 1-dic
  let hm = agregarVenta([], { folio: 99, dia: "2026-11-30", hora: "13:05", total: 48000, forma: "por_cobrar", abono: 20000, formaAbono: "transferencia" });
  hm = marcarCobrada(hm, hm[0].id, "tarjeta", new Date(2026, 11, 1, 9, 30));
  assert.equal(resumenMes(hm, "2026-11").totalCobrado, 20000);
  assert.equal(resumenMes(hm, "2026-12").totalCobrado, 28000);
  assert.equal(pendientesAbiertos(hm).length, 0);
});

test("Hallazgo 2: registrarAbono permite abono posterior sobre un ticket ya emitido sin duplicar venta", () => {
  let h = agregarVenta([], { folio: 43, dia: "2026-12-03", hora: "13:05", total: 48000, forma: "por_cobrar" });
  assert.equal(pagadoVenta(h[0]), 0);
  assert.equal(restaVenta(h[0]), 48000);

  // Abonos inválidos se ignoran (0, negativo o > saldo)
  assert.equal(registrarAbono(h, h[0].id, 0, "transferencia", new Date(2026, 11, 3, 14, 0))[0].movimientos.length, 0);
  assert.equal(registrarAbono(h, h[0].id, -100, "transferencia", new Date(2026, 11, 3, 14, 0))[0].movimientos.length, 0);
  assert.equal(registrarAbono(h, h[0].id, 48001, "transferencia", new Date(2026, 11, 3, 14, 0))[0].movimientos.length, 0);

  // Abono válido de $200 el mismo día
  h = registrarAbono(h, h[0].id, 20000, "transferencia", new Date(2026, 11, 3, 14, 0));
  assert.equal(h.length, 1, "misma venta, sin duplicar");
  assert.equal(h[0].folio, 43);
  assert.equal(h[0].dia, "2026-12-03");
  assert.equal(pagadoVenta(h[0]), 20000);
  assert.equal(restaVenta(h[0]), 28000);
  assert.equal(h[0].cobrado, false);

  // Segundo abono por el saldo restante liquida el ticket al día siguiente
  h = registrarAbono(h, h[0].id, 28000, "tarjeta", new Date(2026, 11, 4, 11, 0));
  assert.equal(h.length, 1);
  assert.equal(h[0].cobrado, true);
  assert.equal(restaVenta(h[0]), 0);
  assert.equal(formaPrincipal(h[0]), "tarjeta");
  assert.equal(resumenDia(h, "2026-12-03").totalCobrado, 20000);
  assert.equal(resumenDia(h, "2026-12-04").totalCobrado, 28000);
});

test("Hallazgo 3: agregarVenta con id de emisión explícito es idempotente y no duplica ventas", () => {
  const venta = { id: "em-0043-abc", folio: 43, dia: "2026-12-03", hora: "13:05", total: 48000, forma: "efectivo" };
  let h = agregarVenta([], venta);
  h = agregarVenta(h, venta);
  assert.equal(h.length, 1);
  assert.equal(resumenDia(h, "2026-12-03").totalCobrado, 48000);
});

test("Hallazgo 4: textoCorteDia incluye detalle por folio, movimiento estable y ventas rápidas para respaldo", () => {
  const hA = [
    crearVenta({ folio: 10, dia: "2026-12-03", hora: "12:00", total: 1000, forma: "efectivo", rapida: true }),
    crearVenta({ folio: 11, dia: "2026-12-03", hora: "12:05", total: 9000, forma: "efectivo", rapida: true }),
  ];
  const hB = [
    crearVenta({ folio: 20, dia: "2026-12-03", hora: "12:00", total: 4000, forma: "efectivo", rapida: true }),
    crearVenta({ folio: 21, dia: "2026-12-03", hora: "12:05", total: 6000, forma: "efectivo", rapida: true }),
  ];
  const tA = textoCorteDia("Panadería San José", resumenDia(hA, "2026-12-03"));
  const tB = textoCorteDia("Panadería San José", resumenDia(hB, "2026-12-03"));
  assert.notEqual(tA, tB, "dos historiales distintos producen respaldos distintos");
  assert.ok(tA.includes("Detalle de ventas y cobros para respaldo:"));
  assert.ok(tA.includes("Ticket 0010 | Venta: 2026-12-03 | Total: $10.00 | Venta rápida"));
  assert.ok(tA.includes("Ticket 0011 | Venta: 2026-12-03 | Total: $90.00 | Venta rápida"));
  assert.ok(tA.includes("Cobro: 2026-12-03-0010-1200-m1 | 2026-12-03 12:00 | $10.00 | Efectivo"));
  assert.ok(tA.includes("Saldo: $0.00 | Pidió factura: no"));
});

test("Hallazgo 5: sin recorte silencioso al llegar al límite; conserva pendientes abiertos y lanza error claro", () => {
  let h = agregarVenta([], { folio: 1, dia: "2026-12-01", hora: "09:00", total: 48000, forma: "por_cobrar", abono: 20000, formaAbono: "transferencia" });
  for (let i = 2; i <= LIMITE_HISTORIAL; i++) {
    h = agregarVenta(h, { folio: i, dia: "2026-12-03", hora: "12:00", total: 100, forma: "efectivo", rapida: true });
  }
  assert.equal(h.length, LIMITE_HISTORIAL);
  assert.equal(historialLleno(h), true);
  assert.throws(
    () => agregarVenta(h, { folio: LIMITE_HISTORIAL + 1, dia: "2026-12-03", hora: "12:01", total: 100, forma: "efectivo", rapida: true }),
    (err) => err.code === "HISTORIAL_LLENO" && err.message === MENSAJE_HISTORIAL_LLENO
  );
  // sanitizarHistorial tampoco recorta si ya hay registros
  assert.equal(sanitizarHistorial(h).length, LIMITE_HISTORIAL);
  assert.equal(pendientesAbiertos(h).length, 1);
  assert.equal(restaVenta(pendientesAbiertos(h)[0]), 28000);
});

test("Hallazgo 7: textoCorteMes separa solicitud de factura de factura emitida y exporta detalle completo", () => {
  assert.equal(desplazarDia("2026-12-01", -1), "2026-11-30");
  assert.equal(formatoDiaCorto("2026-12-03"), "3 dic 2026");
  assert.equal(formatoMes("2026-12"), "diciembre 2026");
  assert.equal(claveDia(new Date(2026, 11, 3, 9, 0)), "2026-12-03");
  assert.equal(claveMes(new Date(2026, 11, 3, 9, 0)), "2026-12");

  let h = [];
  h = agregarVenta(h, { folio: 42, dia: "2026-12-03", hora: "10:20", total: 35200, forma: "efectivo" });
  h = agregarVenta(h, { folio: 43, dia: "2026-12-03", hora: "13:05", total: 48000, forma: "tarjeta", factura: true });
  h = agregarVenta(h, { folio: 44, dia: "2026-12-03", hora: "14:15", total: 2400, forma: "efectivo", rapida: true });
  h = alternarFactura(h, h[0].id);
  h = alternarFactura(h, h[0].id);

  const m = resumenMes(h, "2026-12");
  assert.equal(m.sinFactura.length, 2);
  assert.equal(m.totalSinFactura, 37600);
  assert.equal(m.mayorSinFactura.folio, 42);
  const tm = textoCorteMes("Panadería San José", m);
  assert.equal(tm.includes("Con factura individual:"), false, "no convierte solicitud en factura emitida");
  assert.ok(tm.includes("Pidieron factura: 1 ($480.00). Confirma en tu proveedor cuáles ya se emitieron."));
  assert.ok(tm.includes("Ventas cobradas sin marca de solicitud: 2 ($376.00). Cruza todas las ventas con las facturas emitidas antes de preparar la global."));
  assert.ok(tm.includes("Ticket 0043 | Venta: 2026-12-03 | Total: $480.00"));
  assert.ok(tm.includes("Saldo: $0.00 | Pidió factura: sí"));
  assert.ok(tm.includes("Ticket 0044 | Venta: 2026-12-03 | Total: $24.00 | Venta rápida"));
});

test("sanitizarHistorial conserva saldos, importes y formas de pago de registros v3 y descarta registros dañados y datos personales", () => {
  const limpio = sanitizarHistorial([
    null,
    { dia: "mala", total: 100 },
    { dia: "2026-12-03", total: 0 },
    // Registro estilo v3 sin movimientos, con datos personales colados
    { folio: 43, dia: "2026-12-03", hora: "13:05", total: 48000, forma: "por_cobrar", cobrado: false, abono: 20000, formaAbono: "transferencia", factura: true, phone: "5555555555", nombre: "Cliente" },
    // Registro estilo v3 ya cobrado en dos partes
    { folio: 45, dia: "2026-12-03", hora: "15:00", total: 48000, forma: "tarjeta", cobrado: true, abono: 20000, formaAbono: "transferencia", formaSaldo: "tarjeta" },
  ]);
  assert.equal(limpio.length, 2);
  assert.equal("phone" in limpio[0], false);
  assert.equal("nombre" in limpio[0], false);
  assert.equal(limpio[0].movimientos.length, 1);
  assert.equal(limpio[0].movimientos[0].monto, 20000);
  assert.equal(restaVenta(limpio[0]), 28000);
  assert.equal(limpio[1].movimientos.length, 2);
  assert.equal(limpio[1].movimientos[0].monto, 20000);
  assert.equal(limpio[1].movimientos[1].monto, 28000);
  assert.equal(limpio[1].cobrado, true);
});

test("v5 Astra §2: respaldo completo JSON reconstruye 2,000 ventas en dos meses, limpiar pagadas conserva el saldo abierto y el corte del día lleva el pendiente antiguo", () => {
  let h = agregarVenta([], {
    folio: 1,
    dia: "2026-11-01",
    hora: "10:00",
    total: 48000,
    forma: "por_cobrar",
    abono: 20000,
    formaAbono: "transferencia",
    factura: true,
    telefono: "5512345678",
  });
  for (let i = 2; i <= LIMITE_HISTORIAL; i++) {
    h = agregarVenta(h, { folio: i, dia: "2026-12-03", hora: "12:00", total: 100, forma: "efectivo", rapida: true });
  }
  assert.equal(h.length, LIMITE_HISTORIAL);
  assert.equal(MENSAJE_HISTORIAL_LLENO, "El historial está lleno. Descarga el respaldo completo antes de limpiar ventas pagadas.");

  // 1. Exportación JSON completa sin filtro de fecha
  const respaldo = exportarRespaldoCompleto("Panadería San José", h, { ultimoFolio: 2000, fecha: "2026-12-03 21:00" });
  const json = JSON.stringify(respaldo);
  assert.equal(json.includes("5512345678"), false, "sin teléfonos en el respaldo");
  const parsed = JSON.parse(json);
  assert.equal(parsed.totalVentas, 2000);
  assert.equal(parsed.totalMovimientos, 2000);
  assert.equal(parsed.ultimoFolio, 2000);
  assert.equal(parsed.pendientesAbiertos, 1);
  assert.equal(parsed.totalSaldoPendiente, 28000);
  assert.equal(parsed.ventas[0].folio, 1);
  assert.equal(parsed.ventas[0].dia, "2026-11-01");
  assert.equal(parsed.ventas[0].saldo, 28000);
  assert.equal(parsed.ventas[0].factura, true);
  assert.equal(parsed.ventas[1].rapida, true);
  const reconstruido = sanitizarHistorial(parsed.ventas);
  assert.equal(reconstruido.length, 2000);
  assert.equal(reconstruido.reduce((s, v) => s + v.movimientos.length, 0), 2000);
  assert.equal(restaVenta(reconstruido[0]), 28000);
  assert.equal(resumenMes(reconstruido, "2026-11").totalCobrado, 20000);
  assert.equal(resumenMes(reconstruido, "2026-12").totalCobrado, 199900);

  // 2. El corte del día y del mes incluyen siempre todos los saldos abiertos en su bloque sin sumarlos a lo cobrado
  const rDia = resumenDia(h, "2026-12-03");
  assert.equal(rDia.totalCobrado, 199900, "no suma el saldo ni el abono de noviembre a lo cobrado hoy");
  const txtDia = textoCorteDia("Panadería San José", rDia);
  assert.ok(txtDia.includes("Total cobrado: $1,999.00"));
  assert.ok(txtDia.includes("Saldos abiertos (cualquier fecha, no se suman a lo cobrado del día): $280.00 (1)"));
  assert.ok(txtDia.includes("- Ticket 0001 | Venta: 2026-11-01 | Total: $480.00 | Abonos: $200.00 | Saldo: $280.00"));
  const txtMes = textoCorteMes("Panadería San José", resumenMes(h, "2026-12"));
  assert.ok(txtMes.includes("Saldos abiertos (cualquier fecha, no se suman a lo cobrado del mes): $280.00 (1)"));
  assert.ok(txtMes.includes("- Ticket 0001 | Venta: 2026-11-01 | Total: $480.00 | Abonos: $200.00 | Saldo: $280.00"));

  // 3. Limpiar ventas pagadas conserva el saldo abierto y permite registrar la venta siguiente
  const limpio = limpiarVentasPagadas(h);
  assert.equal(limpio.length, 1);
  assert.equal(limpio[0].folio, 1);
  assert.equal(limpio[0].dia, "2026-11-01");
  assert.equal(restaVenta(limpio[0]), 28000);
  assert.equal(historialLleno(limpio), false);
  const conNueva = agregarVenta(limpio, { folio: 2001, dia: "2026-12-03", hora: "21:05", total: 2500, forma: "efectivo", rapida: true });
  assert.equal(conNueva.length, 2);
  assert.equal(conNueva[1].folio, 2001);
});
