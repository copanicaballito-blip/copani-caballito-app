import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EFECTIVO_APERTURA, esPagoEnEfectivo, validarMovimientoEfectivo, crearMovimientoEfectivo, editarMovimientoEfectivo,
  pagosEnEfectivo, resumenEfectivo, mesesDeEfectivo, totalesDeEfectivo, filasDePagos,
  agregarPago, quitarPago, marcarComoPagado, desmarcarPagado, crearRemito, repartirPago, remitosDe, pagosDelPlan,
} from "../docs/logica.js";

const HOY = "2026-12-22";
const g = (id, descripcion, monto, fechaPago, extra = {}) => ({ id, descripcion, monto, fechaPago, estado: "a_pagar", pagos: [], ...extra });
const mov = (id, fecha, tipo, monto, concepto = "x", extra = {}) => ({ id, fecha, tipo, monto, concepto, ...extra });

test("el saldo inicial es de $ 1.000.000 al 21/12/2026", () => {
  assert.deepEqual(EFECTIVO_APERTURA, { monto: 1000000, fecha: "2026-12-21" });
});

test("sin movimientos ni pagos, el efectivo disponible es el saldo inicial", () => {
  const r = resumenEfectivo([], []);
  assert.equal(r.saldo, 1000000);
  assert.equal(r.ingresos, 0);
  assert.equal(r.egresos, 0);
  assert.equal(r.filas.length, 1);
  assert.deepEqual(r.filas[0], { origen: "apertura", fecha: "2026-12-21", tipo: "ingreso", monto: 1000000, concepto: "Saldo inicial", saldo: 1000000 });
});

test("esPagoEnEfectivo: manda lo elegido al pagar, después el lugar del planificador y al final la forma de pago del gasto", () => {
  assert.equal(esPagoEnEfectivo({ forma: "efectivo" }, g("a", "A", 1, HOY, { formaPago: "manual_galicia" })), true);
  assert.equal(esPagoEnEfectivo({ forma: "transferencia" }, g("a", "A", 1, HOY, { formaPago: "efectivo" })), false);
  assert.equal(esPagoEnEfectivo({ fuente: "efectivo" }, g("a", "A", 1, HOY)), true);
  assert.equal(esPagoEnEfectivo({ fuente: "galicia" }, g("a", "A", 1, HOY, { formaPago: "efectivo" })), false);
  assert.equal(esPagoEnEfectivo({}, g("a", "A", 1, HOY, { formaPago: "efectivo" })), true);
  assert.equal(esPagoEnEfectivo({}, g("a", "A", 1, HOY, { formaPago: "debito_mp" })), false);
  assert.equal(esPagoEnEfectivo({}, g("a", "A", 1, HOY)), false);
  assert.equal(esPagoEnEfectivo(undefined, undefined), false);
});

test("los movimientos cargados suman y restan, y el saldo corre día por día", () => {
  const r = resumenEfectivo([
    mov("1", "2026-12-21", "ingreso", 200000, "Caja del sábado", { creadoEn: "2026-12-21T10:00:00Z" }),
    mov("2", "2026-12-22", "egreso", 50000, "Retiro del dueño"),
    mov("3", "2026-12-22", "ingreso", 30000, "Venta suelta", { por: "ana@x.com" }),
  ], []);
  assert.equal(r.saldo, 1000000 + 200000 - 50000 + 30000);
  assert.equal(r.ingresos, 230000);
  assert.equal(r.egresos, 50000);
  // más reciente primero; en un mismo día los ingresos se aplican antes que los egresos
  assert.deepEqual(r.filas.map((f) => [f.concepto, f.saldo]), [
    ["Retiro del dueño", 1180000],
    ["Venta suelta", 1230000],
    ["Caja del sábado", 1200000],
    ["Saldo inicial", 1000000],
  ]);
  assert.equal(r.filas[1].por, "ana@x.com");
});

test("un pago en efectivo de un gasto descuenta solo, y uno en otra forma de pago no", () => {
  const gastos = [
    g("luz", "Luz", 40000, "2026-12-22", { pagos: [{ fecha: "2026-12-22", monto: 15000.5, forma: "efectivo" }] }),
    g("gas", "Gas", 30000, "2026-12-22", { pagos: [{ fecha: "2026-12-22", monto: 30000, forma: "transferencia" }], estado: "pagado" }),
    g("alq", "Alquiler", 500000, "2026-12-22", { formaPago: "manual_galicia", pagos: [{ fecha: "2026-12-22", monto: 100000, fuente: "galicia" }] }),
    g("prov", "Proveedor", 90000, "2026-12-22", { pagos: [{ fecha: "2026-12-22", monto: 90000, fuente: "efectivo" }], estado: "pagado" }),
  ];
  const r = resumenEfectivo([], gastos);
  assert.equal(r.saldo, 1000000 - 15000.5 - 90000);
  assert.equal(r.egresos, 105000.5);
  const pagos = r.filas.filter((f) => f.origen === "pago");
  assert.deepEqual(pagos.map((f) => [f.concepto, f.monto]).sort(), [["Pago de Luz", 15000.5], ["Pago de Proveedor", 90000]]);
  assert.ok(pagos.every((f) => f.tipo === "egreso"));
});

test("un gasto con forma de pago Efectivo que se marca Pagado descuenta lo que faltaba, y al desmarcarlo vuelve", () => {
  const base = g("prov", "Proveedor", 80000, "2026-12-22", { formaPago: "efectivo", pagos: [{ fecha: "2026-12-22", monto: 20000 }] });
  assert.equal(resumenEfectivo([], [base]).saldo, 1000000 - 20000); // el pago parcial sin forma elegida toma la forma del gasto
  const pagado = marcarComoPagado(base, HOY);
  assert.equal(resumenEfectivo([], [pagado]).saldo, 1000000 - 80000);
  const vuelto = desmarcarPagado(pagado, "a_pagar");
  assert.equal(resumenEfectivo([], [vuelto]).saldo, 1000000 - 20000);
  // un gasto "A pagar" con forma Efectivo y sin pagos todavía no descuenta
  assert.equal(resumenEfectivo([], [g("x", "X", 5000, HOY, { formaPago: "efectivo" })]).saldo, 1000000);
});

test("quitar un pago en efectivo devuelve el efectivo", () => {
  let gasto = g("luz", "Luz", 40000, "2026-12-22");
  gasto = agregarPago(gasto, { fecha: "2026-12-22", monto: 40000, forma: "efectivo" });
  assert.equal(gasto.estado, "pagado");
  assert.equal(resumenEfectivo([], [gasto]).saldo, 960000);
  assert.equal(resumenEfectivo([], [quitarPago(gasto, 0)]).saldo, 1000000);
});

test("los pagos anteriores al saldo inicial no se cuentan (ya estaban dentro de esos $ 1.000.000)", () => {
  const gastos = [g("vieja", "Vieja", 10000, "2026-12-10", { pagos: [{ fecha: "2026-12-20", monto: 10000, forma: "efectivo" }], estado: "pagado" })];
  assert.equal(resumenEfectivo([], gastos).saldo, 1000000);
  const mismoDia = [g("hoy21", "Del día 21", 10000, "2026-12-21", { pagos: [{ fecha: "2026-12-21", monto: 10000, forma: "efectivo" }], estado: "pagado" })];
  assert.equal(resumenEfectivo([], mismoDia).saldo, 990000); // el día del saldo inicial sí cuenta
});

test("un gasto marcado Pagado ANTES de la 1.8.1 (sin pago guardado, fecha de vencimiento como aproximación) no mueve el efectivo", () => {
  const viejo = g("v", "Viejo", 30000, "2026-12-23", { formaPago: "efectivo", estado: "pagado" });
  const filas = filasDePagos([viejo]);
  assert.equal(filas[0].fechaEstimada, true);
  assert.equal(filas[0].efectivo, true);
  assert.deepEqual(pagosEnEfectivo([viejo]), []);
  assert.equal(resumenEfectivo([], [viejo]).saldo, 1000000);
});

test("pagos de remitos de Copani: UN pago repartido en varios remitos es un solo egreso, y lo que bajó la deuda también sale del efectivo", () => {
  const r1 = { id: "r1", ...crearRemito({ nro: "1", fecha: "2026-12-14", importe: 100000 }, "2026-12-14T10:00:00Z") };
  const r2 = { id: "r2", ...crearRemito({ nro: "2", fecha: "2026-12-15", importe: 50000 }, "2026-12-15T10:00:00Z") };
  const rep = repartirPago(remitosDe([r1, r2]), { monto: 170000, fecha: "2026-12-22", forma: "efectivo", pagoId: "P1" });
  const gastos = rep.partes.map((p) => p.gasto);
  const r = resumenEfectivo([], gastos);
  const egresos = r.filas.filter((f) => f.origen === "pago");
  assert.equal(egresos.length, 1);
  assert.equal(egresos[0].monto, 170000);
  assert.match(egresos[0].concepto, /^Pago de Remito 1 · Copani, Remito 2 · Copani, Deuda congelada$/);
  assert.equal(r.saldo, 830000);
  // el mismo pago hecho por transferencia no toca el efectivo
  const transf = repartirPago(remitosDe([r1, r2]), { monto: 170000, fecha: "2026-12-22", forma: "transferencia", pagoId: "P2" });
  assert.equal(resumenEfectivo([], transf.partes.map((p) => p.gasto)).saldo, 1000000);
});

test("pagos del planificador: los hechos con Efectivo descuentan; los de Galicia no", () => {
  const luz = g("luz", "Luz", 40000, HOY);
  const gas = g("gas", "Gas", 20000, HOY);
  const pagos = pagosDelPlan({ luz: { fuente: "efectivo", monto: 40000 }, gas: { fuente: "galicia", monto: 20000 } }, [luz, gas], HOY);
  assert.equal(resumenEfectivo([], pagos.map((p) => p.despues)).saldo, 960000);
});

test("un movimiento con datos raros se ignora en vez de romper la pantalla", () => {
  const r = resumenEfectivo([
    mov("ok", "2026-12-22", "ingreso", 1000),
    mov("malo1", "2026-12-22", "otro", 1000),
    mov("malo2", "no-es-fecha", "ingreso", 1000),
    mov("malo3", "2026-12-22", "egreso", "mucho"),
    null,
  ], []);
  assert.equal(r.saldo, 1001000);
});

test("el saldo puede quedar negativo (se pagó más efectivo del que había)", () => {
  const r = resumenEfectivo([mov("1", "2026-12-22", "egreso", 1200000, "Compra grande")], []);
  assert.equal(r.saldo, -200000);
  assert.equal(r.filas[0].saldo, -200000);
});

test("los centavos no se arrastran como 0,30000000000000004", () => {
  const r = resumenEfectivo([mov("1", "2026-12-22", "ingreso", 0.1), mov("2", "2026-12-22", "ingreso", 0.2)], []);
  assert.equal(r.saldo, 1000000.3);
  assert.equal(r.ingresos, 0.3);
});

test("validarMovimientoEfectivo: tipo, monto, fecha (desde el saldo inicial y no futura) y concepto", () => {
  const ok = { fecha: "2026-12-22", tipo: "ingreso", monto: 1500.5, concepto: "Caja" };
  assert.equal(validarMovimientoEfectivo(ok, HOY), null);
  assert.match(validarMovimientoEfectivo({ ...ok, tipo: "" }, HOY), /ingreso o un egreso/);
  assert.match(validarMovimientoEfectivo({ ...ok, monto: 0 }, HOY), /monto/);
  assert.match(validarMovimientoEfectivo({ ...ok, monto: -5 }, HOY), /monto/);
  assert.match(validarMovimientoEfectivo({ ...ok, monto: 1.234 }, HOY), /monto/);
  assert.match(validarMovimientoEfectivo({ ...ok, monto: 1e12 }, HOY), /demasiado grande/);
  assert.match(validarMovimientoEfectivo({ ...ok, fecha: "" }, HOY), /fecha/);
  assert.match(validarMovimientoEfectivo({ ...ok, fecha: "2026-12-20" }, HOY), /saldo inicial es del 21\/12\/2026/);
  assert.equal(validarMovimientoEfectivo({ ...ok, fecha: "2026-12-21" }, HOY), null);
  assert.match(validarMovimientoEfectivo({ ...ok, fecha: "2026-12-23" }, HOY), /futura/);
  assert.match(validarMovimientoEfectivo({ ...ok, concepto: "   " }, HOY), /concepto/);
  assert.match(validarMovimientoEfectivo({ ...ok, concepto: "a".repeat(121) }, HOY), /muy largo/);
});

test("crearMovimientoEfectivo y editarMovimientoEfectivo", () => {
  const m = crearMovimientoEfectivo({ fecha: "2026-12-22", tipo: "egreso", monto: 2500, concepto: "  Cadete  " }, { por: "ana@x.com", ahora: new Date("2026-12-22T15:00:00Z") });
  assert.deepEqual(m, { fecha: "2026-12-22", tipo: "egreso", monto: 2500, concepto: "Cadete", creadoEn: "2026-12-22T15:00:00.000Z", por: "ana@x.com" });
  assert.equal("por" in crearMovimientoEfectivo({ fecha: "2026-12-22", tipo: "ingreso", monto: 1, concepto: "x" }), false);
  const e = editarMovimientoEfectivo({ id: "abc", ...m }, { fecha: "2026-12-23", tipo: "ingreso", monto: 3000, concepto: " Vuelto " });
  assert.deepEqual(e, { id: "abc", fecha: "2026-12-23", tipo: "ingreso", monto: 3000, concepto: "Vuelto", creadoEn: "2026-12-22T15:00:00.000Z", por: "ana@x.com" });
});

test("meses y totales del Efectivo: el mes de hoy siempre figura y el saldo inicial no cuenta como ingreso", () => {
  const r = resumenEfectivo([
    mov("1", "2026-12-22", "ingreso", 100000),
    mov("2", "2027-01-05", "egreso", 30000),
    mov("3", "2027-01-06", "ingreso", 10000),
  ], []);
  assert.deepEqual(mesesDeEfectivo(r.filas, "2027-01-10"), ["2027-01", "2026-12"]);
  assert.deepEqual(mesesDeEfectivo([], "2026-12-22"), ["2026-12"]);
  assert.deepEqual(totalesDeEfectivo(r.filas, "2026-12"), { ingresos: 100000, egresos: 0, cantidad: 1 });
  assert.deepEqual(totalesDeEfectivo(r.filas, "2027-01"), { ingresos: 10000, egresos: 30000, cantidad: 2 });
  assert.deepEqual(totalesDeEfectivo(r.filas, "todos"), { ingresos: 110000, egresos: 30000, cantidad: 3 });
});
