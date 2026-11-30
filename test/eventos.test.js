import { test } from "node:test";
import assert from "node:assert/strict";
import { agregarPago, eventoDePago, montoAlMarcarPagado, saldoDe } from "../docs/logica.js";

const gasto = { id: "g", descripcion: "Alquiler", monto: 450000, fechaPago: "2026-11-28", estado: "a_pagar", rubro: "alquiler", formaPago: "manual_galicia", pagos: [{ fecha: "2026-11-29", monto: 150000 }] };
const AHORA = "2026-12-01T15:00:00.000Z";

test("un pago que deja saldo es un evento de 'pago', con quién, cuánto y cuánto queda", () => {
  const despues = agregarPago(gasto, { fecha: "2026-12-01", monto: 100000 });
  const e = eventoDePago(gasto, { monto: 100000, saldo: saldoDe(despues), ahora: AHORA, por: "ana@ejemplo.com" });
  assert.deepEqual(e, { tipo: "pago", creadoEn: AHORA, descripcion: "Alquiler", fechaPago: "2026-11-28", montoGasto: 450000, monto: 100000, saldo: 200000, enviado: false, por: "ana@ejemplo.com" });
});

test("el pago que completa el gasto es un evento de 'saldada'", () => {
  const despues = agregarPago(gasto, { fecha: "2026-12-01", monto: 300000 });
  assert.equal(despues.estado, "pagado");
  const e = eventoDePago(gasto, { monto: 300000, saldo: saldoDe(despues), ahora: AHORA, por: "ana@ejemplo.com" });
  assert.equal(e.tipo, "saldada");
  assert.equal(e.saldo, 0);
  assert.equal(e.enviado, false);
});

test("pasar a 'Pagado' a mano paga lo que faltaba y deja la cuenta saldada", () => {
  assert.equal(montoAlMarcarPagado(gasto), 300000);
  assert.equal(montoAlMarcarPagado({ ...gasto, pagos: [] }), 450000);
  assert.equal(montoAlMarcarPagado({ ...gasto, pagos: [{ fecha: "x", monto: 450000 }] }), 0, "ya estaba pagado: no hay evento");
  assert.equal(montoAlMarcarPagado({ ...gasto, pagos: [{ fecha: "x", monto: 999999 }] }), 0, "nunca negativo");
  assert.equal(eventoDePago(gasto, { monto: montoAlMarcarPagado(gasto), saldo: 0, ahora: AHORA }).tipo, "saldada");
});

test("sin dato de quién hizo el pago, el evento no lleva el campo `por` (Firestore no acepta undefined)", () => {
  const e = eventoDePago(gasto, { monto: 1, saldo: 5, ahora: AHORA });
  assert.ok(!("por" in e));
  assert.ok(Object.values(e).every((v) => v !== undefined));
});

test("un pago de más sobre una cuenta que ya estaba en 0 es un 'pago' (no vuelve a decir 'Cuenta saldada'), con centavos", () => {
  const e = eventoDePago(gasto, { monto: 5000.5, saldo: 0, saldoAntes: 0, ahora: AHORA });
  assert.equal(e.tipo, "pago");
  assert.equal(e.monto, 5000.5);
  assert.equal(eventoDePago(gasto, { monto: 300000, saldo: 0, saldoAntes: 300000, ahora: AHORA }).tipo, "saldada");
});
