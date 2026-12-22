import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agregarPago, crearRemito, formaDelPago, filasDePagos, mesesDePagos, pagosDelMes, totalesDePagos, remitosDe, repartirPago,
  pagosDelPlan, gastosAPagar, validarPago, agruparRemitos, marcarComoPagado, desmarcarPagado, quitarPago, pagadoDe, saldoDe,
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
  const conId = repartirPago(detalles, { monto: 100, fecha: "2026-11-30", pagoId: "abc123" });
  assert.equal(conId.partes[0].gasto.pagos.at(-1).pagoId, "abc123", "el identificador del pago queda en cada parte");
  assert.ok(!("pagoId" in r.partes[0].gasto.pagos.at(-1)), "sin identificador no se agrega el campo");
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
  assert.deepEqual(f.map((x) => [x.fecha, x.monto, x.forma, x.destinos.map((d) => `${d.etiqueta}:${d.monto}`).join("+")]), [
    ["2026-12-01", 500, "Mercado Pago", "Luz:500"],
    ["2026-11-28", 130, "Transferencia", "Remito 207 · Copani:100"],
    ["2026-11-20", 200, "Efectivo", "Alquiler:200"],
    ["2026-11-05", 300, "Manual - Galicia (prevista)", "Alquiler:300"],
  ]);
  assert.equal(f[1].aDeuda, 30, "de los 130 pagados al remito de 100, 30 bajaron la deuda (y no figuran en los destinos)");
  assert.equal(f[2].nota, "en mano");
  assert.deepEqual(filasDePagos(lista, { soloRemitos: true }).map((x) => x.destinos[0].etiqueta), ["Remito 207 · Copani"], "solo los remitos de Copani");
  assert.deepEqual(totalesDePagos(f), { cantidad: 4, total: 1130, aDeuda: 30, devoluciones: 0, totalDevoluciones: 0 });
});

test("UN PAGO repartido entre varios remitos es UNA fila: una transferencia, varios remitos", () => {
  orden = 0;
  // Se pagan 1.323.381,60 de una vez (28/11, transferencia): el reparto guarda el mismo pagoId en cada remito
  const detalles = remitosDe([remito("a", "207", "2026-11-14", 98640), remito("b", "200", "2026-11-14", 941889.6), remito("c", "N/A", "2026-11-14", 282852)]);
  const r = repartirPago(detalles, { monto: 1323381.6, fecha: "2026-11-28", forma: "transferencia", pagoId: "p1" });
  const pagados = r.partes.map((p) => p.gasto);
  assert.equal(r.partes.length, 3);
  const f = filasDePagos(pagados);
  assert.equal(f.length, 1, "una sola transferencia");
  assert.deepEqual([f[0].fecha, f[0].monto, f[0].forma, f[0].aDeuda, f[0].juntados], ["2026-11-28", 1323381.6, "Transferencia", 0, false]);
  assert.deepEqual(f[0].destinos, [{ etiqueta: "Remito 207 · Copani", monto: 98640 }, { etiqueta: "Remito 200 · Copani", monto: 941889.6 }, { etiqueta: "Remito N/A · Copani", monto: 282852 }]);
  assert.deepEqual(totalesDePagos(f), { cantidad: 1, total: 1323381.6, aDeuda: 0, devoluciones: 0, totalDevoluciones: 0 });
  // y un pago en efectivo posterior, aparte
  orden = 0;
  const otros = remitosDe([remito("d", "300", "2026-11-30", 600000), remito("e", "301", "2026-11-30", 400000)]);
  const efectivo = repartirPago(otros, { monto: 550000, fecha: "2026-12-01", forma: "efectivo", pagoId: "p2" });
  const todas = filasDePagos([...pagados, ...efectivo.partes.map((p) => p.gasto)]);
  assert.deepEqual(todas.map((x) => [x.fecha, x.monto, x.forma, x.destinos.length]), [["2026-12-01", 550000, "Efectivo", 1], ["2026-11-28", 1323381.6, "Transferencia", 3]]);
  assert.equal(totalesDePagos(todas).cantidad, 2, "dos pagos, no cinco");
});

test("un pago repartido que sobra: los remitos van como destinos y el remanente como lo que bajó la deuda", () => {
  orden = 0;
  const detalles = remitosDe([remito("a", "1", "2026-11-10", 100), remito("b", "2", "2026-11-11", 200)]);
  const r = repartirPago(detalles, { monto: 450, fecha: "2026-12-01", forma: "efectivo", pagoId: "p3" }); // 300 a los remitos y 150 de más
  const [fila] = filasDePagos(r.partes.map((p) => p.gasto));
  assert.deepEqual([fila.monto, fila.aDeuda], [450, 150]);
  assert.deepEqual(fila.destinos.map((d) => [d.etiqueta, d.monto]), [["Remito 1 · Copani", 100], ["Remito 2 · Copani", 200]]);
  // un pago que es todo excedente (todos los remitos ya estaban pagados) no tiene remitos como destino
  const pagados = remitosDe(r.partes.map((p) => p.gasto));
  const solo = repartirPago(pagados, { monto: 50, fecha: "2026-12-02", pagoId: "p4" });
  const filas = filasDePagos(solo.partes.map((p) => p.gasto));
  const ultimo = filas.find((x) => x.fecha === "2026-12-02");
  assert.deepEqual([ultimo.monto, ultimo.aDeuda, ultimo.destinos.length], [50, 50, 0]);
});

test("pagos de remitos viejos (sin pagoId): se juntan los de la misma fecha, forma y nota; los distintos quedan aparte", () => {
  orden = 0;
  const lista = [
    remito("a", "207", "2026-11-14", 98640, [{ fecha: "2026-11-28", monto: 98640, forma: "transferencia" }]),
    remito("b", "200", "2026-11-14", 941889.6, [{ fecha: "2026-11-28", monto: 941889.6, forma: "transferencia" }]),
    remito("c", "189", "2026-11-02", 1000, [{ fecha: "2026-11-14", monto: 500, forma: "efectivo", nota: "Entregado" }, { fecha: "2026-11-15", monto: 500, forma: "transferencia", nota: "Informado" }]),
    remito("d", "195", "2026-11-03", 400, [{ fecha: "2026-11-15", monto: 400, forma: "transferencia", nota: "Otro aviso" }]),
  ];
  const f = filasDePagos(lista);
  assert.equal(f.length, 4, "28/11 junta 2; los otros tres son distintos por forma o nota");
  const del28 = f.find((x) => x.fecha === "2026-11-28");
  assert.deepEqual([del28.monto, del28.destinos.length, del28.juntados], [1040529.6, 2, true]);
  assert.ok(f.filter((x) => x.fecha !== "2026-11-28").every((x) => !x.juntados));
  // un pago con pagoId nunca se junta con otro que tenga el mismo día, forma y nota pero distinto pagoId
  const dos = filasDePagos([
    { ...remito("e", "1", "2026-11-01", 100), pagos: [{ fecha: "2026-12-01", monto: 100, forma: "efectivo", pagoId: "x" }], estado: "pagado" },
    { ...remito("f", "2", "2026-11-01", 100), pagos: [{ fecha: "2026-12-01", monto: 100, forma: "efectivo", pagoId: "y" }], estado: "pagado" },
  ]);
  assert.equal(dos.length, 2);
  // dos partes del mismo remito en un mismo pago se suman en un solo destino
  const mismo = filasDePagos([{ ...remito("g", "3", "2026-11-01", 300), pagos: [{ fecha: "2026-12-01", monto: 100, pagoId: "z" }, { fecha: "2026-12-01", monto: 50, pagoId: "z" }] }]);
  assert.deepEqual(mismo[0].destinos, [{ etiqueta: "Remito 3 · Copani", monto: 150 }]);
});

test("filasDePagos: lo marcado 'Pagado' a mano (antes de la 1.8.1) figura con su fecha de vencimiento como aproximación; los unificados no se cuentan dos veces", () => {
  orden = 0;
  const aMano = gasto("a", "Internet", 800, { estado: "pagado", pagos: [{ fecha: "2026-11-02", monto: 300 }] }); // vence 2026-11-10
  const rMano = { ...remito("r", "5", "2026-11-14", 100, [{ fecha: "2026-11-15", monto: 40 }]), estado: "pagado" }; // vence 2026-11-21
  const f = filasDePagos([aMano, rMano]);
  assert.deepEqual(f.map((x) => [x.fecha, x.monto, x.destinos[0].etiqueta, x.manual, x.fechaEstimada]), [
    ["2026-11-21", 60, "Remito 5 · Copani", true, true],
    ["2026-11-15", 40, "Remito 5 · Copani", false, false],
    ["2026-11-10", 500, "Internet", true, true],
    ["2026-11-02", 300, "Internet", false, false],
  ], "ordenados por fecha; los marcados a mano usan el vencimiento");
  assert.equal(f.filter((x) => x.manual).length, 2);
  assert.equal(f.find((x) => x.destinos[0].etiqueta === "Internet" && x.manual).nota, "Marcado como pagado");
  assert.equal(totalesDePagos(f).total, 900);
  assert.deepEqual(mesesDePagos(f), ["2026-11"], "y entran en el mes (antes quedaban afuera del filtro por mes)");
  assert.equal(totalesDePagos(pagosDelMes(f, "2026-11")).total, 900);
  // un gasto unificado ("Remitos Copani - fecha") es solo una vista: no genera filas propias
  assert.deepEqual(filasDePagos(agruparRemitos([rMano])), []);
  assert.deepEqual(filasDePagos([]), []);
  // sin fecha de vencimiento (no debería pasar) la fila queda sin fecha, al final
  const sinFecha = filasDePagos([{ id: "x", descripcion: "Raro", monto: 10, estado: "pagado", pagos: [] }, gasto("b", "B", 5, { pagos: [{ fecha: "2026-11-30", monto: 5 }] })]);
  assert.deepEqual(sinFecha.map((x) => [x.fecha, x.fechaEstimada]), [["2026-11-30", false], ["", false]]);
  assert.equal(sinFecha[1].nota, "Marcado como pagado");
});

test("el caso del dueño: gastos marcados Pagado a mano en diciembre aparecen en el detalle de diciembre, con el total completo", () => {
  const gs = [
    gasto("l", "Luces Led (x5)", 25982, { fechaPago: "2026-12-08", estado: "pagado", formaPago: "manual_mp", rubro: "compra_insumos" }),
    { ...gasto("i", "IVESS", 17127.27, { fechaPago: "2026-12-06", estado: "pagado", formaPago: "manual_mp" }), recurrente: true },
    { ...gasto("g", "Agustina Gagliardi", 597952.67, { fechaPago: "2026-12-05", estado: "pagado" }), recurrente: true },
    gasto("r", "Redes (Laura)", 250000, { fechaPago: "2026-12-02", estado: "pagado", pagos: [{ fecha: "2026-12-02", monto: 250000, forma: "transferencia" }] }),
  ];
  const f = filasDePagos(gs);
  assert.equal(f.length, 4, "los cuatro figuran");
  assert.deepEqual(mesesDePagos(f), ["2026-12"]);
  const dic = pagosDelMes(f, "2026-12");
  assert.equal(dic.length, 4, "con el filtro de diciembre también");
  assert.equal(totalesDePagos(dic).total, 891061.94);
  assert.deepEqual(dic.map((x) => x.destinos[0].etiqueta), ["Luces Led (x5)", "IVESS", "Agustina Gagliardi", "Redes (Laura)"], "del más reciente al más antiguo");
  assert.equal(dic[0].forma, "Manual - MP (prevista)");
  const html = htmlPagosRealizados({ filas: f, mes: "2026-12" });
  for (const texto of ["Luces Led (x5)", "IVESS", "Agustina Gagliardi", "4 pagos", "08/12/2026 <small class=\"aprox\">(vencimiento)</small>"]) assert.ok(html.includes(texto), `falta "${texto}"`);
  assert.match(html, /antes de la versión 1\.8\.1 no guardaron cuándo se pagaron/);
  assert.ok(!htmlPagosRealizados({ filas: filasDePagos([gs[3]]) }).includes("antes de la versión 1.8.1"), "sin fechas aproximadas no hay nota");
});

test("marcarComoPagado anota un pago de hoy por lo que faltaba; desmarcarPagado lo descarta y deja los pagos cargados a mano", () => {
  const g = gasto("a", "Internet", 800, { pagos: [{ fecha: "2026-11-02", monto: 300 }] });
  const m = marcarComoPagado(g, "2026-12-08");
  assert.equal(m.estado, "pagado");
  assert.deepEqual(m.pagos, [{ fecha: "2026-11-02", monto: 300 }, { fecha: "2026-12-08", monto: 500, manual: true }]);
  assert.equal(pagadoDe(m), 800);
  assert.equal(saldoDe(m), 0);
  assert.equal(g.pagos.length, 1, "no modifica el original");
  const f = filasDePagos([m]);
  assert.deepEqual(f.map((x) => [x.fecha, x.monto, x.manual, x.fechaEstimada, x.nota]), [
    ["2026-12-08", 500, true, false, "Marcado como pagado"],
    ["2026-11-02", 300, false, false, ""],
  ], "con fecha REAL y sin que haga falta una fila extra por lo que faltaba");
  const d = desmarcarPagado(m, "a_pagar");
  assert.equal(d.estado, "a_pagar");
  assert.deepEqual(d.pagos, [{ fecha: "2026-11-02", monto: 300 }], "el pago anotado al marcar se va; el cargado a mano queda");
  assert.equal(saldoDe(d), 500);
  // nada que anotar si ya no faltaba nada (monto 0 o todo pagado en parciales)
  assert.deepEqual(marcarComoPagado(gasto("c", "Cero", 0), "2026-12-08").pagos, []);
  assert.equal(marcarComoPagado(gasto("c", "Cero", 0), "2026-12-08").estado, "pagado");
  const completo = gasto("d", "D", 100, { pagos: [{ fecha: "2026-11-01", monto: 100 }] });
  assert.equal(marcarComoPagado(completo, "2026-12-08").pagos.length, 1);
  // quitar el pago anotado desde el detalle del gasto lo devuelve a "A pagar" (como con cualquier pago que lo completaba)
  const solo = marcarComoPagado(gasto("e", "E", 50), "2026-12-08");
  const quitado = quitarPago(solo, 0);
  assert.equal(quitado.estado, "a_pagar");
  assert.deepEqual(quitado.pagos, []);
  // un mes de gasto recurrente se guarda igual (estado y pagos)
  assert.deepEqual(desmarcarPagado({ pagos: marcarComoPagado({ monto: 10, pagos: [] }, "2026-12-08").pagos }, "estimado"), { estado: "estimado", pagos: [] });
});

test("meses con pagos y pagos de un mes", () => {
  const f = filasDePagos([gasto("a", "A", 100, { pagos: [{ fecha: "2026-12-01", monto: 10 }, { fecha: "2026-11-30", monto: 20 }, { fecha: "2026-11-02", monto: 30 }] })]);
  assert.deepEqual(mesesDePagos(f), ["2026-12", "2026-11"]);
  assert.equal(pagosDelMes(f, "2026-11").length, 2);
  assert.equal(totalesDePagos(pagosDelMes(f, "2026-11")).total, 50);
  assert.equal(pagosDelMes(f, "todos").length, 3);
  assert.deepEqual(pagosDelMes(f, "2025-01"), []);
});

test("vista de pagos realizados: un renglón por pago, con a qué se aplicó; filtro por mes; escapa lo escrito", () => {
  const MALO = `<img src=x onerror="alert(1)">`;
  orden = 0;
  const detalles = remitosDe([remito("a", "207", "2026-11-14", 100), remito("b", "200", "2026-11-14", 200)]);
  const rep = repartirPago(detalles, { monto: 350, fecha: "2026-11-28", forma: "transferencia", pagoId: "p1", nota: "Una sola transferencia" }); // 300 a los remitos + 50 a la deuda
  const f = filasDePagos([
    gasto("g", MALO, 1000, { formaPago: "efectivo", pagos: [{ fecha: "2026-11-05", monto: 300, nota: MALO }, { fecha: "2026-12-01", monto: 200, forma: "cheque" }] }),
    ...rep.partes.map((p) => p.gasto),
  ]);
  const html = htmlPagosRealizados({ filas: f });
  assert.ok(!html.includes("<img") && html.includes("&lt;img src=x"), "se escapa");
  for (const t of ["Pagos realizados", "01/12/2026", "28/11/2026", "05/11/2026", "$ 200", "$ 350", "Cheque", "Transferencia", "Efectivo (prevista)", "Forma de pago", "Total pagado", "$ 850", "3 pagos", "Una sola transferencia"]) {
    assert.ok(html.includes(t), `falta «${t}»`);
  }
  assert.equal((html.match(/<li>\s*<div class="fila">/g) ?? []).length, 3, "tres pagos (una transferencia, un cheque y uno de $ 300): un renglón por pago, no por remito");
  assert.ok(html.includes("Se aplicó a") && html.includes("<span>Remito 207 · Copani</span><b>$ 100</b>") && html.includes("<span>Remito 200 · Copani</span><b>$ 200</b>") && html.includes('<li class="verde"><span>Deuda congelada</span><b>$ 50</b></li>'), "la transferencia dice a qué remitos se aplicó y cuánto bajó la deuda");
  assert.ok(html.includes("<dt>Destino</dt>"), "los pagos de un solo destino siguen con su línea 'Destino'");
  assert.ok(html.includes('<option value="todos" selected>') && html.includes('<option value="2026-12">') && html.includes('<option value="2026-11">'));
  const noviembre = htmlPagosRealizados({ filas: f, mes: "2026-11" });
  assert.ok(noviembre.includes('<option value="2026-11" selected>') && noviembre.includes("2 pagos") && !noviembre.includes("01/12/2026"));
  assert.ok(htmlPagosRealizados({ filas: f, mes: "2020-01" }).includes("3 pagos"), "un mes que no existe cae en Todos");
  const deuda = htmlPagosRealizados({ filas: filasDePagos(rep.partes.map((p) => p.gasto), { soloRemitos: true }), ambito: "deuda" });
  assert.ok(deuda.includes("Pagos de remitos") && deuda.includes("Bajó la deuda") && deuda.includes("$ 50,00") && deuda.includes("$ 350,00") && deuda.includes("1 pago"));
  assert.ok(htmlPagosRealizados({ filas: [] }).includes("Todavía no hay pagos registrados.") && !htmlPagosRealizados({ filas: [] }).includes("sel-mes-pagos"));
  assert.ok(htmlPagosRealizados({ filas: [], ambito: "deuda" }).includes("Todavía no hay pagos de remitos."));
  assert.ok(htmlPagosRealizados({ filas: f }).includes('data-accion="cerrar-historial"'));
  assert.ok(!html.includes("cargados antes de la versión 1.6.1"), "sin pagos viejos juntados no hay aclaración");
  assert.ok(!/\bundefined\b|NaN|\[object/.test(html));
  // pagos viejos juntados por fecha/forma/nota: se aclara
  orden = 0;
  const viejos = filasDePagos([
    remito("v1", "1", "2026-11-14", 100, [{ fecha: "2026-11-28", monto: 100, forma: "transferencia" }]),
    remito("v2", "2", "2026-11-14", 100, [{ fecha: "2026-11-28", monto: 100, forma: "transferencia" }]),
  ]);
  const hv = htmlPagosRealizados({ filas: viejos, ambito: "deuda" });
  assert.ok(hv.includes("1 pago") && hv.includes("cargados antes de la versión 1.6.1 con la misma fecha, forma de pago y nota se muestran juntos"));
});
