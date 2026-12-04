import { test } from "node:test";
import assert from "node:assert/strict";
import { armarRecordatorioSaldo, lineasCobro, limpiarLigaCobro, prepararLigaFija, revisarAbono, revisarLigaCobro, revisarMontoAbono } from "./cobro.mjs";
import { armarLiga, cobroRecibidoInvalido, EJEMPLO, leerConfiguracion } from "./configuracion.mjs";
import { armarMensaje } from "./mensaje.mjs";

const FECHA = new Date(2026, 11, 3, 13, 5);
const ENCARGO = [{ cantidad: 1000, descripcion: "Pastel de tres leches (encargo sábado)", unitario: 48000 }];
const CLABE_EJEMPLO = "012180001234567899";

test("liga fija de cobro: solo https y prefilled_amount solo en buy.stripe.com con lo que resta", () => {
  assert.equal(limpiarLigaCobro("https://mpago.la/ejemplo"), "https://mpago.la/ejemplo");
  assert.equal(limpiarLigaCobro("https://pago.clip.mx/ejemplo"), "https://pago.clip.mx/ejemplo");
  assert.equal(limpiarLigaCobro("http://mpago.la/ejemplo"), "");
  assert.equal(limpiarLigaCobro("javascript:alert(1)"), "");
  assert.equal(revisarLigaCobro("https://mpago.la/" + "a".repeat(500)).motivo, "larga");

  assert.equal(prepararLigaFija("https://buy.stripe.com/test_abc123", 28000), "https://buy.stripe.com/test_abc123?prefilled_amount=28000");
  assert.equal(prepararLigaFija("https://buy.stripe.com/test_abc123?prefilled_amount=999", 28000), "https://buy.stripe.com/test_abc123?prefilled_amount=28000");
  assert.equal(prepararLigaFija("https://buy.stripe.com/test_abc123?prefilled_amount=48000", 28000), "https://buy.stripe.com/test_abc123?prefilled_amount=28000");
  assert.equal(
    prepararLigaFija("https://buy.stripe.com/test_abc123?prefilled_amount=48000&prefilled_amount=999&utm_source=wa", 28000),
    "https://buy.stripe.com/test_abc123?prefilled_amount=28000&utm_source=wa"
  );
  assert.equal(prepararLigaFija("https://mpago.la/ejemplo", 28000), "https://mpago.la/ejemplo");
});

test("revisarAbono valida monto opcional y rechaza negativos o abono >= total", () => {
  assert.deepEqual(revisarAbono("", 48000), { abono: 0, motivo: "" });
  assert.deepEqual(revisarAbono("0", 48000), { abono: 0, motivo: "" });
  assert.deepEqual(revisarAbono("200", 48000), { abono: 20000, motivo: "" });
  assert.equal(revisarAbono("480", 48000).motivo, "excede");
  assert.equal(revisarAbono("500", 48000).motivo, "excede");
  assert.equal(revisarAbono("-10", 48000).motivo, "formato");
  assert.equal(revisarAbono("12..5", 48000).motivo, "formato");
});

test("revisarMontoAbono valida abono posterior: 0 < monto <= saldo", () => {
  assert.equal(revisarMontoAbono("", 48000).motivo, "vacio");
  assert.equal(revisarMontoAbono("0", 48000).motivo, "formato");
  assert.equal(revisarMontoAbono("-50", 48000).motivo, "formato");
  assert.equal(revisarMontoAbono("200", 48000).monto, 20000);
  assert.equal(revisarMontoAbono("480", 48000).monto, 48000);
  assert.equal(revisarMontoAbono("480.01", 48000).motivo, "excede");
});

test("armarMensaje: Ya pagó queda idéntico; Por cobrar con abono muestra Abonó/Resta, CLABE primero con concepto y luego liga por lo que resta", () => {
  const base = {
    negocio: "Panadería San José",
    folio: 43,
    fecha: FECHA,
    conceptos: ENCARGO,
    pie: "Av. Juárez 120, Puebla",
    resena: "https://g.page/r/XXXX/review",
    factura: true,
  };
  const sinCobro = armarMensaje(base);
  for (const forma of ["efectivo", "tarjeta", "transferencia"]) {
    assert.equal(armarMensaje({ ...base, cobro: { estado: "pagado", forma, clabe: CLABE_EJEMPLO, ligaCobro: "https://buy.stripe.com/test_abc" } }), sinCobro);
  }

  const encargo = armarMensaje({
    ...base,
    cobro: {
      estado: "por_cobrar",
      abono: 20000,
      clabe: CLABE_EJEMPLO,
      titular: "Panadería San José",
      ligaCobro: "https://buy.stripe.com/test_abc",
    },
  });
  assert.ok(encargo.includes("*Total: $480.00*\nAbonó $200.00 · *Resta $280.00*\nAv. Juárez 120, Puebla"));
  assert.ok(encargo.includes("Transferencia bancaria:\nCLABE: 012180001234567899\nTitular: Panadería San José\nConcepto: Ticket 0043\n\nO paga con tarjeta: https://buy.stripe.com/test_abc?prefilled_amount=28000\n\nGracias por tu compra."));
  assert.equal(encargo.includes("sin comisión"), false, "no promete sin comisión a quien paga");
  assert.ok(encargo.indexOf("CLABE:") < encargo.indexOf("O paga con tarjeta:"), "CLABE va antes que la liga");
});

test("armarRecordatorioSaldo arma recordatorio con abono, resta, CLABE con concepto y liga", () => {
  const r = armarRecordatorioSaldo({
    negocio: "Panadería San José",
    folio: 43,
    total: 48000,
    abono: 20000,
    clabe: CLABE_EJEMPLO,
    titular: "Panadería San José",
    ligaCobro: "https://buy.stripe.com/test_abc",
  });
  assert.ok(r.includes("*Ticket 0043*"));
  assert.ok(r.includes("Total: $480.00\nAbonó: $200.00\n*Resta: $280.00*"));
  assert.ok(r.includes("Transferencia bancaria:\nCLABE: 012180001234567899"));
  assert.equal(r.includes("sin comisión"), false, "recordatorio no promete sin comisión a quien paga");
  assert.ok(r.includes("Concepto: Ticket 0043"));
  assert.ok(r.includes("O paga con tarjeta: https://buy.stripe.com/test_abc?prefilled_amount=28000"));
});

test("configuracion: viajan k, t, c; PayPal.Me (y) se ignora y no existe en la configuración", () => {
  const BASE = "https://anotado.ai/tickets/app/";
  const sin = armarLiga(BASE, EJEMPLO);
  assert.deepEqual(leerConfiguracion(new URL(sin).search), { ...EJEMPLO, l: "52" });

  const con = armarLiga(BASE, {
    ...EJEMPLO,
    f: true,
    k: CLABE_EJEMPLO,
    t: "Panadería San José",
    c: "https://buy.stripe.com/test_abc",
    y: "PanaderiaSanJose",
  });
  assert.equal(con.includes("y="), false, "y de PayPal.Me ya no se genera");
  const leida = leerConfiguracion(new URL(con).search + "&y=PanaderiaSanJose");
  assert.equal("y" in leida, false, "y de PayPal.Me se ignora");
  assert.deepEqual(leida, {
    ...EJEMPLO,
    l: "52",
    f: true,
    k: CLABE_EJEMPLO,
    t: "Panadería San José",
    c: "https://buy.stripe.com/test_abc",
  });
  assert.equal(armarLiga(BASE, leida), con);

  const inv = cobroRecibidoInvalido("?n=Tacos&k=012180001234567890&c=http://malo.com");
  assert.equal(inv.k, "012180001234567890");
  assert.equal(inv.c, "http://malo.com");
  assert.deepEqual(lineasCobro({ estado: "por_cobrar", totalCentavos: 48000 }), ["Pendiente por cobrar."]);
});
