import { test } from "node:test";
import assert from "node:assert/strict";
import { digitoControlClabe, formatoClabe, limpiarClabe, revisarClabe } from "./clabe.mjs";

test("dígito de control de CLABE con factores de peso 3, 7, 1 módulo 10", () => {
  // CLABE de prueba publicada del estándar ABM: 032180000118359719
  assert.equal(digitoControlClabe("03218000011835971"), 9);
  // Caso borde donde 10 - (suma % 10) = 10 -> dígito 0
  assert.equal(digitoControlClabe("00000000000000000"), 0);
  // Otra CLABE válida construida: 01218000123456789 + dígito
  const d = digitoControlClabe("01218000123456789");
  assert.equal(d, 9);
  assert.equal(Number.isNaN(digitoControlClabe("12345")), true);
  assert.equal(Number.isNaN(digitoControlClabe("0321800001183597a")), true);
});

test("revisarClabe acepta espacios o guiones y rechaza dígitos inválidos o formatos malos", () => {
  assert.deepEqual(revisarClabe("032180000118359719"), { clabe: "032180000118359719", motivo: "" });
  assert.deepEqual(revisarClabe("032 180 00011835971 9"), { clabe: "032180000118359719", motivo: "" });
  assert.deepEqual(revisarClabe("032-180-00011835971-9"), { clabe: "032180000118359719", motivo: "" });
  assert.deepEqual(revisarClabe("012180001234567899"), { clabe: "012180001234567899", motivo: "" });

  assert.deepEqual(revisarClabe(""), { clabe: "", motivo: "vacia" });
  assert.deepEqual(revisarClabe("   "), { clabe: "", motivo: "vacia" });
  assert.deepEqual(revisarClabe("03218000011835971"), { clabe: "", motivo: "largo" });
  assert.deepEqual(revisarClabe("0321800001183597190"), { clabe: "", motivo: "largo" });
  assert.deepEqual(revisarClabe("032180000118359718"), { clabe: "", motivo: "digito" });
  assert.deepEqual(revisarClabe("03218000011835971X"), { clabe: "", motivo: "formato" });
  assert.deepEqual(revisarClabe("<script>alert(1)</script>"), { clabe: "", motivo: "formato" });
  assert.equal(limpiarClabe("032 180 00011835971 9"), "032180000118359719");
  assert.equal(limpiarClabe("032180000118359710"), "");
});

test("formatoClabe agrupa en 3-3-11-1", () => {
  assert.equal(formatoClabe("032180000118359719"), "032 180 00011835971 9");
});
