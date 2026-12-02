import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agregarPago, crearRemito, formaDelPago, filasDePagos, mesesDePagos, pagosDelMes, totalesDePagos, remitosDe, repartirPago,
  pagosDelPlan, gastosAPagar, validarPago, agruparRemitos,
} from "../docs/logica.js";
import { htmlPagosRealizados } from "../docs/vista-pagos.js";

let orden = 0;
const remito = (id, nro, fecha, importe, pagos = []) => {
  orden += 1;
  const g = { id, ...crearRemito({ nro, fecha, importe }, `2026-11-20T10:00:0${orden}Z`) };
  return pagos.reduce((acc, p) => agregarPago(acc, p), g);
};
const gasto = (id, descripcion, monto, extra = {}) => ({ id, descripcion, monto, fechaPago: "2026-11-10", estado: "a_pagar", pagos: [], ...extra });

test("forma de un pago: la que se eligió, el lugar del planificador, o la prevista del gasto (aclarando que es prevista)", () => {
  const g = gasto("a", "Alquiler", 100, { formaPago: "manual_galicia" });
  assert.equal(formaDelPago({ forma: "efectivo", fuente: "mp" }, g), "Efectivo", "lo elegido manda");
  assert.equal(formaDelPago({ fuente: "mp" }, g), "Mercado Pago");
  assert.equal(formaDelPago({ fuente: "mp_futuro" }, g), "Mercado Pago Futuro");
  assert.equal(formaDelPago({}, g), "Manual - Galicia (prevista)");
  assert.equal(formaDelPago({}, gasto("b", "Luz", 5)), "", "sin ningún dato queda vacío");
  assert.equal(formaDelPago({ forma: "raro" }, gasto("b", "Luz", 5)), "");
});

test("agregarPago y el planificador guardan de dónde salió la plata; el reparto de remitos también", () => {
  const g = gasto("a", "Luz", 1000);
  assert.deepEqual(agregarPago(g, { fecha: "2026-11-11", monto: 100, fuente: "galicia" }).pagos, [{ fecha: "2026-11-11", monto: 100, fuente: "galicia" }]);
  assert.deepEqual(agregarPago(g, { fecha: "2026-11-11", monto: 100 }).pagos, [{ fecha: "2026-11-11", monto: 100 }], "sin fuente no se agrega el campo");
  const plan = { a: { fuente: "mp", monto: 400 } };
  const [p] = pagosDelPlan(plan, gastosAPagar([g], "2026-11-30"), "2026-11-30");
  assert.deepEqual(p.despues.pagos, [{ fecha: "2026-11-30", monto: 400, fuente: "mp" }]);
  orden = 0;
  const detalles = remitosDe([remito("r", "1", "2026-11-01", 500)]);
  const r = repartirPago(detalles, { monto: 200, fecha: "2026-11-30", fuente: "efectivo", forma: "transferencia" });
  assert.deepEqual(r.partes[0].gasto.pagos.at(-1), { fecha: "2026-11-30", monto: 200, forma: "transferencia", fuente: "efectivo" });
});

test("validarPago acepta una forma de pago de la lista y rechaza otra", () => {
  const g = gasto("a", "Luz", 1000);
  assert.equal(validarPago(g, { fecha: "2026-11-11", monto: 10, forma: "cheque" }), null);
  assert.equal(validarPago(g, { fecha: "2026-11-11", monto: 10, forma: "" }), null);
  assert.match(validarPago(g, { fecha: "2026-11-11", monto: 10, forma: "bitcoin" }), /cómo se pagó/);
});

test("filasDePagos: fecha, monto, forma y destino de cada pago, el más reciente primero", () => {
  orden = 0;
  const lista = [
    gasto("a", "Alquiler", 1000, { formaPago: "manual_galicia", pagos: [{ fecha: "2026-11-05", monto: 300 }, { fecha: "2026-11-20", monto: 200, forma: "efectivo", nota: "en mano" }] }),
    gasto("b", "Luz", 500, { pagos: [{ fecha: "2026-12-01", monto: 500, fuente: "mp" }], estado: "pagado" }),
    remito("r", "207", "2026-11-14", 100, [{ fecha: "2026-11-28", monto: 130, forma: "transferencia", nota: "Informado" }]),
  ];
  const f = filasDePagos(lista);
  assert.deepEqual(f.map((x) => [x.fecha, x.monto, x.forma, x.destino]), [
    ["2026-12-01", 500, "Mercado Pago", "Luz"],
    ["2026-11-28", 130, "Transferencia", "Remito 207 · Copani"],
    ["2026-11-20", 200, "Efectivo", "Alquiler"],
    ["2026-11-05", 300, "Manual - Galicia (prevista)", "Alquiler"],
  ]);
  assert.equal(f[1].aDeuda, 30, "de los 130 pagados al remito de 100, 30 bajaron la deuda");
  assert.equal(f[2].nota, "en mano");
  assert.deepEqual(filasDePagos(lista, { soloRemitos: true }).map((x) => x.destino), ["Remito 207 · Copani"], "solo los remitos de Copani");
  assert.deepEqual(totalesDePagos(f), { cantidad: 4, total: 1130, aDeuda: 30 });
});

test("filasDePagos: lo marcado 'Pagado' a mano figura sin fecha al final; los gastos unificados no se cuentan dos veces", () => {
  orden = 0;
  const aMano = gasto("a", "Internet", 800, { estado: "pagado", pagos: [{ fecha: "2026-11-02", monto: 300 }] });
  const rMano = { ...remito("r", "5", "2026-11-14", 100, [{ fecha: "2026-11-15", monto: 40 }]), estado: "pagado" };
  const f = filasDePagos([aMano, rMano]);
  assert.deepEqual(f.map((x) => [x.fecha, x.monto, x.destino, x.manual]), [
    ["2026-11-15", 40, "Remito 5 · Copani", false],
    ["2026-11-02", 300, "Internet", false],
    ["", 500, "Internet", true],
    ["", 60, "Remito 5 · Copani", true],
  ]);
  assert.equal(f.filter((x) => x.manual).length, 2);
  assert.ok(f.filter((x) => x.fecha).every((x, i, a) => i === 0 || a[i - 1].fecha >= x.fecha), "ordenados por fecha descendente");
  assert.ok(f.slice(-2).every((x) => !x.fecha), "los sin fecha, al final");
  assert.equal(f.find((x) => x.destino === "Internet" && x.manual).nota, "Marcado como pagado");
  assert.equal(totalesDePagos(f).total, 900);
  // un gasto unificado ("Remitos Copani - fecha") es solo una vista: no genera filas propias
  assert.deepEqual(filasDePagos(agruparRemitos([rMano])), []);
  assert.deepEqual(filasDePagos([]), []);
});

test("meses con pagos y pagos de un mes", () => {
  const f = filasDePagos([gasto("a", "A", 100, { pagos: [{ fecha: "2026-12-01", monto: 10 }, { fecha: "2026-11-30", monto: 20 }, { fecha: "2026-11-02", monto: 30 }] })]);
  assert.deepEqual(mesesDePagos(f), ["2026-12", "2026-11"]);
  assert.equal(pagosDelMes(f, "2026-11").length, 2);
  assert.equal(totalesDePagos(pagosDelMes(f, "2026-11")).total, 50);
  assert.equal(pagosDelMes(f, "todos").length, 3);
  assert.deepEqual(pagosDelMes(f, "2025-01"), []);
});

test("vista de pagos realizados: cada pago con fecha, monto, forma y destino; filtro por mes; escapa lo escrito", () => {
  const MALO = `<img src=x onerror="alert(1)">`;
  orden = 0;
  const f = filasDePagos([
    gasto("a", MALO, 1000, { formaPago: "efectivo", pagos: [{ fecha: "2026-11-05", monto: 300, nota: MALO }, { fecha: "2026-12-01", monto: 200, forma: "cheque" }] }),
    remito("r", "207", "2026-11-14", 100, [{ fecha: "2026-11-28", monto: 130, forma: "transferencia" }]),
  ]);
  const html = htmlPagosRealizados({ filas: f });
  assert.ok(!html.includes("<img") && html.includes("&lt;img src=x"), "se escapa");
  for (const t of ["Pagos realizados", "01/12/2026", "28/11/2026", "05/11/2026", "$ 200", "$ 130", "Cheque", "Transferencia", "Efectivo (prevista)", "Remito 207 · Copani", "Forma de pago", "Destino", "Total pagado", "$ 630", "3 pagos"]) {
    assert.ok(html.includes(t), `falta «${t}»`);
  }
  assert.ok(html.includes("Incluye $ 30 que bajaron la deuda congelada (al remito: $ 100)."));
  assert.ok(html.includes('<option value="todos" selected>') && html.includes('<option value="2026-12">') && html.includes('<option value="2026-11">'));
  const noviembre = htmlPagosRealizados({ filas: f, mes: "2026-11" });
  assert.ok(noviembre.includes('<option value="2026-11" selected>') && noviembre.includes("2 pagos") && !noviembre.includes("01/12/2026"));
  assert.ok(htmlPagosRealizados({ filas: f, mes: "2020-01" }).includes("3 pagos"), "un mes que no existe cae en Todos");
  const deuda = htmlPagosRealizados({ filas: filasDePagos([remito("r2", "9", "2026-11-14", 100, [{ fecha: "2026-11-28", monto: 130 }])], { soloRemitos: true }), ambito: "deuda" });
  assert.ok(deuda.includes("Pagos de remitos") && deuda.includes("Bajó la deuda") && deuda.includes("$ 30,00") && deuda.includes("$ 130,00"));
  assert.ok(htmlPagosRealizados({ filas: [] }).includes("Todavía no hay pagos registrados.") && !htmlPagosRealizados({ filas: [] }).includes("sel-mes-pagos"));
  assert.ok(htmlPagosRealizados({ filas: [], ambito: "deuda" }).includes("Todavía no hay pagos de remitos."));
  assert.ok(htmlPagosRealizados({ filas: f, mes: "todos" }).includes('data-accion="cerrar-historial"'));
  assert.ok(!/\bundefined\b|NaN|\[object/.test(html));
});
